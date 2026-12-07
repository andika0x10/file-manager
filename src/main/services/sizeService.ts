import { app, MessageChannelMain, utilityProcess } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeWindowsPath, THIS_PC_PATH } from '../../shared/format';
import type { FolderSizeProgress } from '../../shared/types';
import type {
  ScannerInboundMsg,
  ScannerOutboundMsg,
} from '../../scanner/scanner';

interface ActiveWatcher {
  watcher: fs.FSWatcher;
  dirPath: string;
  debounceTimer: NodeJS.Timeout | null;
  pendingSubtrees: Set<string>;
  isRootDrive: boolean;
}

export class SizeService {
  private child: Electron.UtilityProcess | null = null;
  private port: Electron.MessagePortMain | null = null;
  private readonly watchers = new Map<string, ActiveWatcher>();
  private readonly onUpdates: (items: FolderSizeProgress[]) => void;
  private readonly onDirChanged: (dirPath: string) => void;

  constructor(
    onUpdates: (items: FolderSizeProgress[]) => void,
    onDirChanged: (dirPath: string) => void,
  ) {
    this.onUpdates = onUpdates;
    this.onDirChanged = onDirChanged;
  }

  start(): void {
    if (this.child) return;

    const scannerEntry = path.join(__dirname, 'scanner.cjs');
    const child = utilityProcess.fork(scannerEntry, [], {
      serviceName: 'folder-size-scanner',
    });

    const { port1, port2 } = new MessageChannelMain();
    port1.on('message', (event) => {
      const msg = event.data as ScannerOutboundMsg;
      if (msg && msg.type === 'updates') {
        this.onUpdates(msg.items);
      }
    });
    port1.start();

    child.postMessage({ type: 'connect' }, [port2]);
    this.child = child;
    this.port = port1;

    const cacheFile = path.join(app.getPath('userData'), 'size-cache.json');
    this.send({ type: 'init', cacheFile });

    child.on('exit', () => {
      this.child = null;
      this.port = null;
    });
  }

  private send(msg: ScannerInboundMsg): void {
    if (!this.port) {
      this.start();
    }
    this.port?.postMessage(msg);
  }

  watchTabs(activePath: string, allOpenPaths: string[]): void {
    this.send({
      type: 'watch-tabs',
      activePath,
      openPaths: allOpenPaths,
    });
    this.syncWatchers(allOpenPaths);
  }

  rescan(dirPath: string): void {
    this.send({ type: 'rescan', dirPath, force: true });
  }

  private syncWatchers(openPaths: string[]): void {
    const desired = new Map<string, string>();
    for (const raw of openPaths) {
      if (!raw || raw === THIS_PC_PATH) continue;
      const norm = normalizeWindowsPath(raw);
      desired.set(norm.toLowerCase(), norm);
    }

    // Close watchers no longer needed
    for (const [key, entry] of this.watchers.entries()) {
      if (!desired.has(key)) {
        if (entry.debounceTimer) clearTimeout(entry.debounceTimer);
        entry.watcher.close();
        this.watchers.delete(key);
      }
    }

    // Open new watchers
    for (const [key, dirPath] of desired.entries()) {
      if (this.watchers.has(key)) continue;
      const isRootDrive = /^[A-Z]:\\$/.test(dirPath);
      try {
        const watcher = fs.watch(
          dirPath,
          { recursive: true, persistent: false },
          (_eventType, filename) => {
            this.handleWatchEvent(key, filename ? String(filename) : null);
          },
        );
        watcher.on('error', () => {
          // Ignore watcher errors on unmounted/removed dirs
          const existing = this.watchers.get(key);
          if (existing) {
            if (existing.debounceTimer) clearTimeout(existing.debounceTimer);
            existing.watcher.close();
            this.watchers.delete(key);
          }
        });
        this.watchers.set(key, {
          watcher,
          dirPath,
          debounceTimer: null,
          pendingSubtrees: new Set(),
          isRootDrive,
        });
      } catch {
        // Directory may not support watching or be access denied
      }
    }
  }

  private handleWatchEvent(key: string, filename: string | null): void {
    const entry = this.watchers.get(key);
    if (!entry) return;

    const base = entry.dirPath.endsWith('\\')
      ? entry.dirPath
      : `${entry.dirPath}\\`;

    if (filename) {
      const normalizedRel = filename.replace(/\//g, '\\');
      const firstSep = normalizedRel.indexOf('\\');
      if (firstSep > 0) {
        // Change happened inside a direct child subfolder
        const childFolder = `${base}${normalizedRel.slice(0, firstSep)}`;
        entry.pendingSubtrees.add(childFolder);
      } else {
        // Direct child of watched dir changed
        entry.pendingSubtrees.add(entry.dirPath);
      }
    } else {
      entry.pendingSubtrees.add(entry.dirPath);
    }

    if (entry.debounceTimer) {
      clearTimeout(entry.debounceTimer);
    }
    const delay = entry.isRootDrive ? 2000 : 500;
    entry.debounceTimer = setTimeout(() => {
      entry.debounceTimer = null;
      const targets = Array.from(entry.pendingSubtrees);
      entry.pendingSubtrees.clear();

      // Notify renderer to refresh directory listing if direct children changed
      this.onDirChanged(entry.dirPath);

      for (const target of targets) {
        this.send({ type: 'invalidate-subtree', dirPath: target });
      }
    }, delay);
  }

  dispose(): void {
    for (const entry of this.watchers.values()) {
      if (entry.debounceTimer) clearTimeout(entry.debounceTimer);
      entry.watcher.close();
    }
    this.watchers.clear();
    if (this.port) {
      this.port.postMessage({ type: 'shutdown' } satisfies ScannerInboundMsg);
      this.port.close();
      this.port = null;
    }
    if (this.child) {
      this.child.kill();
      this.child = null;
    }
  }
}
