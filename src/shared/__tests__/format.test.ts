import { describe, expect, it } from 'vitest';
import {
  FILE_ATTRIBUTE_DIRECTORY,
  FILE_ATTRIBUTE_HIDDEN,
  FILE_ATTRIBUTE_REPARSE_POINT,
  FILE_ATTRIBUTE_SYSTEM,
  THIS_PC_PATH,
  computeFrecencyScore,
  formatBytes,
  getBreadcrumbSegments,
  getParentPath,
  getRenameSelectionRange,
  isHiddenFile,
  isProtectedOsFile,
  isReparsePoint,
  normalizeWindowsPath,
  resolveConflictName,
} from '../format';

describe('format & path utilities', () => {
  it('formats bytes in base-1024 units', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1.00 KB');
    expect(formatBytes(1536)).toBe('1.50 KB');
    expect(formatBytes(1024 * 1024 * 12.5)).toBe('12.5 MB');
    expect(formatBytes(1024 * 1024 * 1024 * 1.2)).toBe('1.20 GB');
  });

  it('distinguishes hidden files from protected OS files', () => {
    expect(isHiddenFile(FILE_ATTRIBUTE_HIDDEN)).toBe(true);
    expect(isProtectedOsFile(FILE_ATTRIBUTE_HIDDEN)).toBe(false);
    expect(isProtectedOsFile(FILE_ATTRIBUTE_SYSTEM)).toBe(false);
    expect(
      isProtectedOsFile(FILE_ATTRIBUTE_HIDDEN | FILE_ATTRIBUTE_SYSTEM),
    ).toBe(true);
    expect(
      isReparsePoint(FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT),
    ).toBe(true);
  });

  it('selects name without extension for files on rename', () => {
    expect(getRenameSelectionRange('report.final.pdf', false)).toEqual([0, 12]);
    expect(getRenameSelectionRange('.gitignore', false)).toEqual([0, 10]);
    expect(getRenameSelectionRange('README', false)).toEqual([0, 6]);
    expect(getRenameSelectionRange('v1.2.3', true)).toEqual([0, 6]);
  });

  it('resolves duplicate file and folder names', () => {
    const existing = new Set(['report.pdf', 'report (2).pdf', 'docs']);
    expect(resolveConflictName(existing, 'report.pdf', false)).toBe(
      'report (3).pdf',
    );
    expect(resolveConflictName(existing, 'docs', true)).toBe('docs (2)');
    expect(resolveConflictName(existing, 'fresh.txt', false)).toBe('fresh.txt');
  });

  it('normalizes Windows paths and builds breadcrumbs', () => {
    expect(normalizeWindowsPath('c:/users/andika/')).toBe('C:\\users\\andika');
    expect(normalizeWindowsPath('c:')).toBe('C:\\');
    expect(getParentPath('C:\\Users\\Andika')).toBe('C:\\Users');
    expect(getParentPath('C:\\Users')).toBe('C:\\');
    expect(getParentPath('C:\\')).toBe(THIS_PC_PATH);
    expect(getBreadcrumbSegments('C:\\Users\\Andika')).toEqual([
      { label: 'This PC', path: THIS_PC_PATH },
      { label: 'C:', path: 'C:\\' },
      { label: 'Users', path: 'C:\\Users' },
      { label: 'Andika', path: 'C:\\Users\\Andika' },
    ]);
  });

  it('computes frecency scores with time decay buckets', () => {
    const now = 1_700_000_000_000;
    const hour = 3600 * 1000;
    const day = 24 * hour;
    const score = computeFrecencyScore(
      [
        now - 1 * hour, // <=4h: +4
        now - 10 * hour, // <=1d: +2
        now - 3 * day, // <=1w: +1
        now - 14 * day, // >1w: +0.25
      ],
      now,
    );
    expect(score).toBe(7.25);
  });
});
