import {
  getParentPath,
  normalizeWindowsPath,
  THIS_PC_PATH,
} from '../shared/format';

export interface CachedFolderSize {
  path: string;
  bytes: number;
  files: number;
  dirs: number;
  accessDeniedCount: number;
  scannedAt: number;
}

export class SizeCache {
  private readonly map = new Map<string, CachedFolderSize>();
  private readonly maxEntries: number;

  constructor(maxEntries = 50000) {
    this.maxEntries = maxEntries;
  }

  private key(p: string): string {
    return normalizeWindowsPath(p).toLowerCase();
  }

  get(dirPath: string): CachedFolderSize | undefined {
    return this.map.get(this.key(dirPath));
  }

  set(entry: CachedFolderSize): void {
    const norm = normalizeWindowsPath(entry.path);
    const k = norm.toLowerCase();
    if (!this.map.has(k) && this.map.size >= this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest) this.map.delete(oldest);
    }
    this.map.set(k, { ...entry, path: norm });
  }

  /**
   * Updates a folder's cached size and propagates the delta up to any cached ancestors.
   * Returns all ancestor entries that were updated so callers can notify the UI.
   */
  updateAndPropagate(next: CachedFolderSize): CachedFolderSize[] {
    const norm = normalizeWindowsPath(next.path);
    const prev = this.get(norm);
    this.set({ ...next, path: norm });

    if (!prev) return [];

    const deltaBytes = next.bytes - prev.bytes;
    const deltaFiles = next.files - prev.files;
    const deltaDirs = next.dirs - prev.dirs;
    const deltaDenied = next.accessDeniedCount - prev.accessDeniedCount;

    if (
      deltaBytes === 0 &&
      deltaFiles === 0 &&
      deltaDirs === 0 &&
      deltaDenied === 0
    ) {
      return [];
    }

    const updatedAncestors: CachedFolderSize[] = [];
    let cur = getParentPath(norm);
    while (cur && cur !== THIS_PC_PATH) {
      const ancestor = this.get(cur);
      if (ancestor) {
        const updated: CachedFolderSize = {
          ...ancestor,
          bytes: Math.max(0, ancestor.bytes + deltaBytes),
          files: Math.max(0, ancestor.files + deltaFiles),
          dirs: Math.max(0, ancestor.dirs + deltaDirs),
          accessDeniedCount: Math.max(
            0,
            ancestor.accessDeniedCount + deltaDenied,
          ),
          scannedAt: next.scannedAt,
        };
        this.set(updated);
        updatedAncestors.push(updated);
      }
      const parent = getParentPath(cur);
      if (parent === cur) break;
      cur = parent;
    }

    return updatedAncestors;
  }

  delete(dirPath: string): void {
    this.map.delete(this.key(dirPath));
  }

  size(): number {
    return this.map.size;
  }

  serialize(): CachedFolderSize[] {
    return Array.from(this.map.values());
  }

  load(items: CachedFolderSize[]): void {
    this.map.clear();
    for (const item of items) {
      if (
        item &&
        typeof item.path === 'string' &&
        typeof item.bytes === 'number'
      ) {
        this.set(item);
      }
    }
  }
}
