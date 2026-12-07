export const THIS_PC_PATH = '__THIS_PC__';

export const FILE_ATTRIBUTE_HIDDEN = 0x2;
export const FILE_ATTRIBUTE_SYSTEM = 0x4;
export const FILE_ATTRIBUTE_DIRECTORY = 0x10;
export const FILE_ATTRIBUTE_REPARSE_POINT = 0x400;

export function isProtectedOsFile(attributes: number): boolean {
  return (
    (attributes & FILE_ATTRIBUTE_HIDDEN) !== 0 &&
    (attributes & FILE_ATTRIBUTE_SYSTEM) !== 0
  );
}

export function isHiddenFile(attributes: number): boolean {
  return (attributes & FILE_ATTRIBUTE_HIDDEN) !== 0;
}

export function isSystemFile(attributes: number): boolean {
  return (attributes & FILE_ATTRIBUTE_SYSTEM) !== 0;
}

export function isDirectoryAttr(attributes: number): boolean {
  return (attributes & FILE_ATTRIBUTE_DIRECTORY) !== 0;
}

export function isReparsePoint(attributes: number): boolean {
  return (attributes & FILE_ATTRIBUTE_REPARSE_POINT) !== 0;
}

const IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.bmp',
  '.ico',
  '.svg',
]);

export function isImageExtension(ext: string): boolean {
  return IMAGE_EXTENSIONS.has(ext.toLowerCase());
}

export function isZipExtension(ext: string): boolean {
  return ext.toLowerCase() === '.zip';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB', 'PB'];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx++;
  }
  const decimals = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${units[unitIdx]}`;
}

export function formatExactBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 bytes';
  return `${Math.round(bytes).toLocaleString('en-US')} bytes`;
}

export function formatDate(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${mins}`;
}

export function getRenameSelectionRange(
  name: string,
  isDirectory: boolean,
): [number, number] {
  if (isDirectory) return [0, name.length];
  const lastDot = name.lastIndexOf('.');
  if (lastDot <= 0) return [0, name.length];
  return [0, lastDot];
}

export function resolveConflictName(
  existingNamesLower: Set<string>,
  fileName: string,
  isDirectory: boolean,
): string {
  if (!existingNamesLower.has(fileName.toLowerCase())) {
    return fileName;
  }
  let base = fileName;
  let ext = '';
  if (!isDirectory) {
    const dot = fileName.lastIndexOf('.');
    if (dot > 0) {
      base = fileName.slice(0, dot);
      ext = fileName.slice(dot);
    }
  }
  let n = 2;
  while (true) {
    const candidate = `${base} (${n})${ext}`;
    if (!existingNamesLower.has(candidate.toLowerCase())) {
      return candidate;
    }
    n++;
  }
}

export function normalizeWindowsPath(input: string): string {
  const trimmed = input.trim().replace(/\//g, '\\');
  if (!trimmed || trimmed === THIS_PC_PATH) return THIS_PC_PATH;
  if (/^[a-zA-Z]:$/.test(trimmed)) {
    return `${trimmed.toUpperCase()}\\`;
  }
  if (/^[a-zA-Z]:\\$/.test(trimmed)) {
    return `${trimmed[0].toUpperCase()}:\\`;
  }
  // Remove trailing backslashes except root
  const cleaned = trimmed.replace(/\\+$/, '');
  if (/^[a-zA-Z]:/.test(cleaned)) {
    return `${cleaned[0].toUpperCase()}${cleaned.slice(1)}`;
  }
  return cleaned;
}

export function getParentPath(p: string): string {
  if (!p || p === THIS_PC_PATH) return THIS_PC_PATH;
  const norm = normalizeWindowsPath(p);
  if (/^[A-Z]:\\$/.test(norm)) return THIS_PC_PATH;
  const idx = norm.lastIndexOf('\\');
  if (idx <= 2) {
    return `${norm.slice(0, 2)}\\`;
  }
  return norm.slice(0, idx);
}

export function getBaseName(p: string): string {
  if (!p || p === THIS_PC_PATH) return 'This PC';
  const norm = normalizeWindowsPath(p);
  if (/^[A-Z]:\\$/.test(norm)) return norm;
  const idx = norm.lastIndexOf('\\');
  return idx >= 0 ? norm.slice(idx + 1) : norm;
}

export function getBreadcrumbSegments(
  p: string,
): Array<{ label: string; path: string }> {
  if (!p || p === THIS_PC_PATH) {
    return [{ label: 'This PC', path: THIS_PC_PATH }];
  }
  const norm = normalizeWindowsPath(p);
  const segments: Array<{ label: string; path: string }> = [
    { label: 'This PC', path: THIS_PC_PATH },
  ];
  const match = /^([A-Z]:)\\?(.*)$/.exec(norm);
  if (!match) {
    segments.push({ label: norm, path: norm });
    return segments;
  }
  const drive = `${match[1]}\\`;
  segments.push({ label: match[1], path: drive });
  const rest = match[2];
  if (rest) {
    const parts = rest.split('\\').filter(Boolean);
    let current = drive;
    for (const part of parts) {
      current = current.endsWith('\\')
        ? `${current}${part}`
        : `${current}\\${part}`;
      segments.push({ label: part, path: current });
    }
  }
  return segments;
}

const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;

export function computeFrecencyScore(
  visits: number[],
  now = Date.now(),
): number {
  let score = 0;
  for (const ts of visits) {
    const age = Math.max(0, now - ts);
    if (age <= 4 * HOUR_MS) {
      score += 4;
    } else if (age <= DAY_MS) {
      score += 2;
    } else if (age <= WEEK_MS) {
      score += 1;
    } else {
      score += 0.25;
    }
  }
  return score;
}
