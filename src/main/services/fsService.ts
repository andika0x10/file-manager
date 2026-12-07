import { app, nativeImage } from 'electron';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  THIS_PC_PATH,
  isDirectoryAttr,
  isHiddenFile,
  isProtectedOsFile,
  isReparsePoint,
  isSystemFile,
  normalizeWindowsPath,
} from '../../shared/format';
import type {
  DriveInfo,
  FileEntry,
  ListDirectoryResult,
} from '../../shared/types';
import { enumerateDirectoryWin32, listDrivesWin32 } from './win32';

const ICON_CACHE = new Map<string, string>();
const THUMB_CACHE = new Map<string, string>();
const MAX_THUMB_CACHE = 400;

const UNIQUE_ICON_EXTS = new Set([
  '.exe',
  '.ico',
  '.lnk',
  '.url',
  '.cur',
  '.msi',
]);

export function validateAbsolutePath(input: string): string {
  if (!input || input === THIS_PC_PATH) return THIS_PC_PATH;
  const resolved = path.resolve(input);
  return normalizeWindowsPath(resolved);
}

export function expandEnvVars(input: string): string {
  return input.replace(/%([^%]+)%/g, (match, name: string) => {
    const val = process.env[name] ?? process.env[name.toUpperCase()];
    return val !== undefined ? val : match;
  });
}

function getTypeLabel(isDirectory: boolean, ext: string): string {
  if (isDirectory) return 'File folder';
  if (!ext) return 'File';
  return `${ext.slice(1).toUpperCase()} File`;
}

export async function listDirectory(
  dirPath: string,
): Promise<ListDirectoryResult> {
  const normalized = validateAbsolutePath(dirPath);
  if (normalized === THIS_PC_PATH) {
    return { path: THIS_PC_PATH, entries: [] };
  }

  const res = enumerateDirectoryWin32(normalized);
  if (res.accessDenied) {
    return {
      path: normalized,
      entries: [],
      error: 'Access denied',
    };
  }
  if (res.errorCode && res.errorCode !== 2 && res.errorCode !== 18) {
    return {
      path: normalized,
      entries: [],
      error: `Unable to read folder (Win32 error ${res.errorCode})`,
    };
  }

  const base = normalized.endsWith('\\') ? normalized : `${normalized}\\`;
  const entries: FileEntry[] = [];

  for (const raw of res.entries) {
    if (isProtectedOsFile(raw.attributes)) {
      continue;
    }
    const isDir = isDirectoryAttr(raw.attributes);
    const fullPath = `${base}${raw.name}`;
    const ext = isDir ? '' : path.extname(raw.name);
    entries.push({
      name: raw.name,
      path: fullPath,
      isDirectory: isDir,
      isHidden: isHiddenFile(raw.attributes),
      isSystem: isSystemFile(raw.attributes),
      isReparsePoint: isReparsePoint(raw.attributes),
      isAccessDenied: false,
      size: isDir ? -1 : raw.size,
      modifiedAt: raw.modifiedAt,
      createdAt: raw.createdAt,
      extension: ext,
      typeLabel: getTypeLabel(isDir, ext),
    });
  }

  return { path: normalized, entries };
}

export async function listDrives(): Promise<DriveInfo[]> {
  return listDrivesWin32();
}

export async function resolvePathInput(
  rawInput: string,
): Promise<{ path: string; exists: boolean; isDirectory: boolean }> {
  const trimmed = rawInput.trim();
  if (
    !trimmed ||
    trimmed.toLowerCase() === 'this pc' ||
    trimmed === THIS_PC_PATH
  ) {
    return { path: THIS_PC_PATH, exists: true, isDirectory: true };
  }
  const expanded = expandEnvVars(trimmed);
  const normalized = normalizeWindowsPath(path.resolve(expanded));
  try {
    const stat = await fs.stat(normalized);
    return {
      path: normalized,
      exists: true,
      isDirectory: stat.isDirectory(),
    };
  } catch {
    return {
      path: normalized,
      exists: false,
      isDirectory: false,
    };
  }
}

export async function pathExists(targetPath: string): Promise<boolean> {
  if (targetPath === THIS_PC_PATH) return true;
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

export function getHomePath(): string {
  return normalizeWindowsPath(os.homedir());
}

export async function getFileIcon(
  targetPath: string,
  size: 'small' | 'normal' | 'large' = 'small',
): Promise<string | null> {
  try {
    const ext = path.extname(targetPath).toLowerCase();
    let cacheKey: string;
    let isDir = false;
    try {
      const st = await fs.lstat(targetPath);
      isDir = st.isDirectory();
    } catch {
      isDir = false;
    }

    if (isDir) {
      cacheKey = `dir:${size}`;
    } else if (ext && !UNIQUE_ICON_EXTS.has(ext)) {
      cacheKey = `ext:${ext}:${size}`;
    } else {
      cacheKey = `path:${targetPath.toLowerCase()}:${size}`;
    }

    const cached = ICON_CACHE.get(cacheKey);
    if (cached) return cached;

    const img = await app.getFileIcon(targetPath, { size });
    const dataUrl = img.toDataURL();
    if (ICON_CACHE.size > 1000) {
      const firstKey = ICON_CACHE.keys().next().value;
      if (firstKey) ICON_CACHE.delete(firstKey);
    }
    ICON_CACHE.set(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

export async function getThumbnail(
  targetPath: string,
  size = 128,
): Promise<string | null> {
  const key = `${targetPath.toLowerCase()}@${size}`;
  const cached = THUMB_CACHE.get(key);
  if (cached) {
    // Refresh LRU order
    THUMB_CACHE.delete(key);
    THUMB_CACHE.set(key, cached);
    return cached;
  }
  try {
    const img = await nativeImage.createThumbnailFromPath(targetPath, {
      width: size,
      height: size,
    });
    if (img.isEmpty()) return null;
    const dataUrl = img.toDataURL();
    if (THUMB_CACHE.size >= MAX_THUMB_CACHE) {
      const oldest = THUMB_CACHE.keys().next().value;
      if (oldest) THUMB_CACHE.delete(oldest);
    }
    THUMB_CACHE.set(key, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

export async function autocompletePath(
  rawInput: string,
  frequentPaths: string[],
): Promise<string[]> {
  const results: string[] = [];
  const seen = new Set<string>();
  const add = (p: string) => {
    const norm = normalizeWindowsPath(p);
    const key = norm.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      results.push(norm);
    }
  };

  const expanded = expandEnvVars(rawInput.trim());
  const lower = expanded.toLowerCase();

  // Match frequent folders first
  for (const fp of frequentPaths) {
    if (!lower || fp.toLowerCase().includes(lower)) {
      add(fp);
    }
    if (results.length >= 8) break;
  }

  // Match subfolders of typed directory
  if (expanded.length >= 2) {
    const normInput = expanded.replace(/\//g, '\\');
    const lastSlash = normInput.lastIndexOf('\\');
    if (lastSlash >= 2) {
      const parent = normInput.slice(0, lastSlash + 1);
      const prefix = normInput.slice(lastSlash + 1).toLowerCase();
      try {
        const res = enumerateDirectoryWin32(parent);
        if (!res.accessDenied) {
          for (const e of res.entries) {
            if (
              !isDirectoryAttr(e.attributes) ||
              isProtectedOsFile(e.attributes)
            ) {
              continue;
            }
            if (!prefix || e.name.toLowerCase().startsWith(prefix)) {
              add(`${parent}${e.name}`);
            }
            if (results.length >= 15) break;
          }
        }
      } catch {
        // Ignore invalid parent
      }
    }
  }

  return results;
}
