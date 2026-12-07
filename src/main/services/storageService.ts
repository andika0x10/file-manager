import { app } from 'electron';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  THIS_PC_PATH,
  computeFrecencyScore,
  getBaseName,
  getParentPath,
  normalizeWindowsPath,
} from '../../shared/format';
import type {
  AppSession,
  AppSettings,
  FrecencyItem,
  PinnedItem,
} from '../../shared/types';
import { pathExists } from './fsService';

const MAX_VISITS_PER_FOLDER = 100;

interface HistoryRecord {
  path: string;
  visits: number[];
  totalCount: number;
}

interface HistoryFile {
  entries: Record<string, HistoryRecord>;
}

interface PinsFile {
  paths: string[];
}

async function readJsonSafe<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmpPath, filePath);
}

export class StorageService {
  private readonly userDataDir: string;
  private history: HistoryFile = { entries: {} };
  private pins: string[] = [];
  private loaded = false;

  constructor(userDataDir?: string) {
    this.userDataDir = userDataDir ?? app.getPath('userData');
  }

  private get historyFile(): string {
    return path.join(this.userDataDir, 'history.json');
  }

  private get pinsFile(): string {
    return path.join(this.userDataDir, 'pins.json');
  }

  private get sessionFile(): string {
    return path.join(this.userDataDir, 'session.json');
  }

  private get settingsFile(): string {
    return path.join(this.userDataDir, 'settings.json');
  }

  async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;

    const hist = await readJsonSafe<HistoryFile>(this.historyFile);
    if (hist && hist.entries && typeof hist.entries === 'object') {
      this.history = hist;
    }

    const pinsData = await readJsonSafe<PinsFile>(this.pinsFile);
    if (pinsData && Array.isArray(pinsData.paths)) {
      this.pins = pinsData.paths.map(normalizeWindowsPath);
    } else {
      // Seed sensible Windows defaults on first launch
      const home = os.homedir();
      const candidates = [
        path.join(home, 'Desktop'),
        path.join(home, 'Downloads'),
        path.join(home, 'Documents'),
      ];
      const existing: string[] = [];
      for (const c of candidates) {
        if (await pathExists(c)) {
          existing.push(normalizeWindowsPath(c));
        }
      }
      this.pins = existing;
      await writeJsonAtomic(this.pinsFile, { paths: this.pins });
    }
  }

  async recordVisit(dirPath: string): Promise<void> {
    await this.ensureLoaded();
    if (!dirPath || dirPath === THIS_PC_PATH) return;
    const norm = normalizeWindowsPath(dirPath);
    const key = norm.toLowerCase();
    const now = Date.now();
    const existing = this.history.entries[key];
    if (existing) {
      existing.path = norm;
      existing.visits.push(now);
      if (existing.visits.length > MAX_VISITS_PER_FOLDER) {
        existing.visits = existing.visits.slice(-MAX_VISITS_PER_FOLDER);
      }
      existing.totalCount += 1;
    } else {
      this.history.entries[key] = {
        path: norm,
        visits: [now],
        totalCount: 1,
      };
    }
    await writeJsonAtomic(this.historyFile, this.history);
  }

  async getFrequent(limit = 10): Promise<FrecencyItem[]> {
    await this.ensureLoaded();
    const pinnedSet = new Set(this.pins.map((p) => p.toLowerCase()));
    const now = Date.now();

    const scored = Object.values(this.history.entries)
      .filter((r) => !pinnedSet.has(r.path.toLowerCase()))
      .map((r) => ({
        path: r.path,
        name: getBaseName(r.path),
        score: computeFrecencyScore(r.visits, now),
        lastVisited: r.visits[r.visits.length - 1] ?? 0,
        visitCount: r.totalCount,
      }))
      .sort((a, b) => b.score - a.score || b.lastVisited - a.lastVisited);

    const existing: FrecencyItem[] = [];
    for (const item of scored) {
      if (await pathExists(item.path)) {
        existing.push(item);
        if (existing.length >= limit) break;
      }
    }
    return existing;
  }

  async getAllFrequentPaths(): Promise<string[]> {
    const items = await this.getFrequent(30);
    return items.map((i) => i.path);
  }

  async removeFrequent(dirPath: string): Promise<void> {
    await this.ensureLoaded();
    const key = normalizeWindowsPath(dirPath).toLowerCase();
    if (key in this.history.entries) {
      delete this.history.entries[key];
      await writeJsonAtomic(this.historyFile, this.history);
    }
  }

  async getPins(): Promise<PinnedItem[]> {
    await this.ensureLoaded();
    const valid: PinnedItem[] = [];
    for (const p of this.pins) {
      if (await pathExists(p)) {
        valid.push({ path: p, name: getBaseName(p) });
      }
    }
    return valid;
  }

  async addPin(dirPath: string): Promise<PinnedItem[]> {
    await this.ensureLoaded();
    if (!dirPath || dirPath === THIS_PC_PATH) return this.getPins();
    const norm = normalizeWindowsPath(dirPath);
    const key = norm.toLowerCase();
    if (!this.pins.some((p) => p.toLowerCase() === key)) {
      this.pins.push(norm);
      await writeJsonAtomic(this.pinsFile, { paths: this.pins });
    }
    return this.getPins();
  }

  async removePin(dirPath: string): Promise<PinnedItem[]> {
    await this.ensureLoaded();
    const key = normalizeWindowsPath(dirPath).toLowerCase();
    this.pins = this.pins.filter((p) => p.toLowerCase() !== key);
    await writeJsonAtomic(this.pinsFile, { paths: this.pins });
    return this.getPins();
  }

  async reorderPins(paths: string[]): Promise<PinnedItem[]> {
    await this.ensureLoaded();
    this.pins = paths.map(normalizeWindowsPath);
    await writeJsonAtomic(this.pinsFile, { paths: this.pins });
    return this.getPins();
  }

  async loadSession(): Promise<AppSession | null> {
    const session = await readJsonSafe<AppSession>(this.sessionFile);
    if (!session || !Array.isArray(session.tabs) || session.tabs.length === 0) {
      return null;
    }

    // Validate each tab's path; fallback to nearest existing parent
    for (const tab of session.tabs) {
      let cur = tab.path;
      while (cur !== THIS_PC_PATH && !(await pathExists(cur))) {
        const parent = getParentPath(cur);
        if (parent === cur) {
          cur = THIS_PC_PATH;
          break;
        }
        cur = parent;
      }
      tab.path = cur;
    }

    return session;
  }

  async saveSession(session: AppSession): Promise<void> {
    await writeJsonAtomic(this.sessionFile, session);
  }

  async loadSettings(): Promise<AppSettings> {
    const raw = await readJsonSafe<Partial<AppSettings>>(this.settingsFile);
    return {
      replaceExplorerWinE: Boolean(raw?.replaceExplorerWinE),
    };
  }

  async saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.loadSettings();
    const next: AppSettings = {
      ...current,
      ...patch,
    };
    await writeJsonAtomic(this.settingsFile, next);
    return next;
  }
}
