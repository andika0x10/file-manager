import fs from 'node:fs/promises';
import path from 'node:path';
import {
  THIS_PC_PATH,
  isDirectoryAttr,
  isReparsePoint,
  normalizeWindowsPath,
} from '../shared/format';
import type { FolderSizeProgress } from '../shared/types';
import { enumerateDirectoryWin32 } from '../main/services/win32';
import { SizeCache, type CachedFolderSize } from './sizeCache';

export type ScannerInboundMsg =
  | { type: 'init'; cacheFile: string }
  | { type: 'watch-tabs'; activePath: string; openPaths: string[] }
  | { type: 'rescan'; dirPath: string; force?: boolean }
  | { type: 'invalidate-subtree'; dirPath: string }
  | { type: 'shutdown' };

export type ScannerOutboundMsg = {
  type: 'updates';
  items: FolderSizeProgress[];
};

const PROGRESS_INTERVAL_MS = 150;
const FRESH_MS = 60 * 1000;
const YIELD_EVERY_DIRS = 120;

const cache = new SizeCache();
let cacheFilePath = '';
let saveTimer: NodeJS.Timeout | null = null;
let outPort: Electron.MessagePortMain | null = null;

// Active watched directories
let activeTabPath = '';
let openTabPaths = new Set<string>();

// Scan queue & cancellation
interface ScanTask {
  path: string;
  force: boolean;
  priority: number; // higher = sooner
}

let queue: ScanTask[] = [];
let scanning = false;
let currentTaskPath = '';
let cancelCurrent = false;

// Pending throttled updates
const pendingUpdates = new Map<string, FolderSizeProgress>();
let flushTimer: NodeJS.Timeout | null = null;

function emitUpdate(update: FolderSizeProgress): void {
  pendingUpdates.set(update.path.toLowerCase(), update);
  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      if (pendingUpdates.size === 0 || !outPort) return;
      const items = Array.from(pendingUpdates.values());
      pendingUpdates.clear();
      outPort.postMessage({
        type: 'updates',
        items,
      } satisfies ScannerOutboundMsg);
    }, PROGRESS_INTERVAL_MS);
  }
}

function flushImmediate(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (pendingUpdates.size === 0 || !outPort) return;
  const items = Array.from(pendingUpdates.values());
  pendingUpdates.clear();
  outPort.postMessage({ type: 'updates', items } satisfies ScannerOutboundMsg);
}

function scheduleSaveCache(): void {
  if (!cacheFilePath) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    try {
      await fs.mkdir(path.dirname(cacheFilePath), { recursive: true });
      const tmp = `${cacheFilePath}.${process.pid}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(cache.serialize()), 'utf8');
      await fs.rename(tmp, cacheFilePath);
    } catch {
      // Ignore cache write errors
    }
  }, 4000);
}

async function loadCacheFromDisk(filePath: string): Promise<void> {
  cacheFilePath = filePath;
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as CachedFolderSize[];
    if (Array.isArray(parsed)) {
      cache.load(parsed);
    }
  } catch {
    // Fresh cache
  }
}

function isPathRelevant(dirPath: string): boolean {
  const lower = dirPath.toLowerCase();
  for (const open of openTabPaths) {
    if (lower === open) return true;
    const prefix = open.endsWith('\\') ? open : `${open}\\`;
    if (lower.startsWith(prefix)) {
      // Immediate child of an open tab
      const rest = lower.slice(prefix.length);
      if (!rest.includes('\\')) return true;
    }
  }
  return false;
}

function enqueue(dirPath: string, priority: number, force = false): void {
  const norm = normalizeWindowsPath(dirPath);
  if (!norm || norm === THIS_PC_PATH) return;
  const key = norm.toLowerCase();

  const existingIdx = queue.findIndex((t) => t.path.toLowerCase() === key);
  if (existingIdx >= 0) {
    queue[existingIdx].priority = Math.max(
      queue[existingIdx].priority,
      priority,
    );
    queue[existingIdx].force = queue[existingIdx].force || force;
  } else {
    queue.push({ path: norm, priority, force });
  }
  queue.sort((a, b) => b.priority - a.priority);
}

function queueWatchedFolders(active: string, allOpen: string[]): void {
  activeTabPath =
    active && active !== THIS_PC_PATH ? normalizeWindowsPath(active) : '';
  openTabPaths = new Set(
    allOpen
      .filter((p) => p && p !== THIS_PC_PATH)
      .map((p) => normalizeWindowsPath(p).toLowerCase()),
  );

  // Drop tasks that are no longer relevant
  queue = queue.filter((t) => isPathRelevant(t.path));
  if (currentTaskPath && !isPathRelevant(currentTaskPath)) {
    cancelCurrent = true;
  }

  const now = Date.now();

  const scheduleDir = (dirPath: string, isActive: boolean) => {
    const norm = normalizeWindowsPath(dirPath);
    const res = enumerateDirectoryWin32(norm);
    if (res.accessDenied) return;

    const base = norm.endsWith('\\') ? norm : `${norm}\\`;
    let directFileBytes = 0;
    let directFiles = 0;
    const subdirs: string[] = [];

    for (const entry of res.entries) {
      if (isDirectoryAttr(entry.attributes)) {
        if (!isReparsePoint(entry.attributes)) {
          subdirs.push(`${base}${entry.name}`);
        } else {
          // Reparse points are not traversed; report 0 immediately
          emitUpdate({
            path: `${base}${entry.name}`,
            bytes: 0,
            files: 0,
            dirs: 0,
            accessDeniedCount: 0,
            done: true,
          });
        }
      } else {
        directFileBytes += entry.size;
        directFiles += 1;
      }
    }

    // Emit cached values immediately for subdirs so UI is instant
    let allSubdirsFresh = true;
    let totalBytes = directFileBytes;
    let totalFiles = directFiles;
    let totalDirs = subdirs.length;
    let totalDenied = 0;

    for (const sub of subdirs) {
      const cached = cache.get(sub);
      if (cached) {
        const isFresh = now - cached.scannedAt < FRESH_MS;
        emitUpdate({
          path: cached.path,
          bytes: cached.bytes,
          files: cached.files,
          dirs: cached.dirs,
          accessDeniedCount: cached.accessDeniedCount,
          done: isFresh,
          stale: !isFresh,
        });
        totalBytes += cached.bytes;
        totalFiles += cached.files;
        totalDirs += cached.dirs;
        totalDenied += cached.accessDeniedCount;
        if (!isFresh) {
          allSubdirsFresh = false;
          enqueue(sub, isActive ? 10 : 2, false);
        }
      } else {
        allSubdirsFresh = false;
        enqueue(sub, isActive ? 10 : 2, false);
      }
    }

    // Emit parent folder summary (either final if all fresh, or interim)
    if (allSubdirsFresh) {
      const entry: CachedFolderSize = {
        path: norm,
        bytes: totalBytes,
        files: totalFiles,
        dirs: totalDirs,
        accessDeniedCount: totalDenied,
        scannedAt: now,
      };
      cache.set(entry);
      emitUpdate({
        ...entry,
        done: true,
      });
    } else {
      const cachedParent = cache.get(norm);
      if (cachedParent) {
        emitUpdate({
          path: cachedParent.path,
          bytes: cachedParent.bytes,
          files: cachedParent.files,
          dirs: cachedParent.dirs,
          accessDeniedCount: cachedParent.accessDeniedCount,
          done: false,
          stale: true,
        });
      }
      enqueue(norm, isActive ? 5 : 1, false);
    }
  };

  if (activeTabPath) {
    scheduleDir(activeTabPath, true);
  }
  for (const p of allOpen) {
    if (p && p !== THIS_PC_PATH) {
      const norm = normalizeWindowsPath(p);
      if (norm.toLowerCase() !== activeTabPath.toLowerCase()) {
        scheduleDir(norm, false);
      }
    }
  }

  flushImmediate();
  void processQueue();
}

function yieldToLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/**
 * Iteratively walks a directory without following reparse points.
 * Emits throttled live progress and populates intermediate subfolder caches.
 */
async function scanDirectory(rootPath: string): Promise<boolean> {
  const normRoot = normalizeWindowsPath(rootPath);
  const stack: string[] = [normRoot];

  let totalBytes = 0;
  let totalFiles = 0;
  let totalDirs = 0;
  let accessDeniedCount = 0;
  let dirsProcessed = 0;
  let lastEmit = Date.now();

  emitUpdate({
    path: normRoot,
    bytes: 0,
    files: 0,
    dirs: 0,
    accessDeniedCount: 0,
    done: false,
  });

  while (stack.length > 0) {
    if (cancelCurrent) {
      return false;
    }

    const current = stack.pop()!;
    const res = enumerateDirectoryWin32(current);
    if (res.accessDenied) {
      accessDeniedCount += 1;
    } else {
      const base = current.endsWith('\\') ? current : `${current}\\`;
      for (const entry of res.entries) {
        if (isDirectoryAttr(entry.attributes)) {
          totalDirs += 1;
          if (!isReparsePoint(entry.attributes)) {
            stack.push(`${base}${entry.name}`);
          }
        } else {
          totalFiles += 1;
          totalBytes += entry.size;
        }
      }
    }

    dirsProcessed += 1;
    const now = Date.now();
    if (now - lastEmit >= PROGRESS_INTERVAL_MS) {
      lastEmit = now;
      emitUpdate({
        path: normRoot,
        bytes: totalBytes,
        files: totalFiles,
        dirs: totalDirs,
        accessDeniedCount,
        done: false,
      });
    }

    if (dirsProcessed % YIELD_EVERY_DIRS === 0) {
      await yieldToLoop();
    }
  }

  const finalEntry: CachedFolderSize = {
    path: normRoot,
    bytes: totalBytes,
    files: totalFiles,
    dirs: totalDirs,
    accessDeniedCount,
    scannedAt: Date.now(),
  };

  const updatedAncestors = cache.updateAndPropagate(finalEntry);
  emitUpdate({
    ...finalEntry,
    done: true,
  });
  for (const anc of updatedAncestors) {
    if (isPathRelevant(anc.path)) {
      emitUpdate({
        ...anc,
        done: true,
      });
    }
  }
  return true;
}

async function processQueue(): Promise<void> {
  if (scanning) return;
  scanning = true;
  try {
    while (queue.length > 0) {
      const task = queue.shift()!;
      if (!task.force && !isPathRelevant(task.path)) {
        continue;
      }
      currentTaskPath = task.path;
      cancelCurrent = false;

      const completed = await scanDirectory(task.path);
      currentTaskPath = '';
      if (completed) {
        scheduleSaveCache();
      }
    }
    flushImmediate();
  } finally {
    scanning = false;
  }
}

function handleMessage(msg: ScannerInboundMsg): void {
  switch (msg.type) {
    case 'init': {
      void loadCacheFromDisk(msg.cacheFile);
      break;
    }
    case 'watch-tabs': {
      queueWatchedFolders(msg.activePath, msg.openPaths);
      break;
    }
    case 'rescan': {
      const norm = normalizeWindowsPath(msg.dirPath);
      if (norm && norm !== THIS_PC_PATH) {
        // Rescan subdirs + dir itself
        const res = enumerateDirectoryWin32(norm);
        const base = norm.endsWith('\\') ? norm : `${norm}\\`;
        if (!res.accessDenied) {
          for (const entry of res.entries) {
            if (
              isDirectoryAttr(entry.attributes) &&
              !isReparsePoint(entry.attributes)
            ) {
              enqueue(`${base}${entry.name}`, 15, true);
            }
          }
        }
        enqueue(norm, 12, true);
        void processQueue();
      }
      break;
    }
    case 'invalidate-subtree': {
      const norm = normalizeWindowsPath(msg.dirPath);
      if (norm && norm !== THIS_PC_PATH) {
        if (currentTaskPath.toLowerCase() === norm.toLowerCase()) {
          cancelCurrent = true;
        }
        enqueue(norm, 20, true);
        void processQueue();
      }
      break;
    }
    case 'shutdown': {
      cancelCurrent = true;
      queue = [];
      process.exit(0);
    }
  }
}

// Entry point for Electron utilityProcess
if (process.parentPort) {
  process.parentPort.on('message', (event) => {
    if (event.ports && event.ports.length > 0) {
      outPort = event.ports[0];
      outPort.on('message', (portEvent) => {
        handleMessage(portEvent.data as ScannerInboundMsg);
      });
      outPort.start();
    } else if (event.data) {
      handleMessage(event.data as ScannerInboundMsg);
    }
  });
}
