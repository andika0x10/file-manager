import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isHiddenFile, isProtectedOsFile } from '../../shared/format';
import { enumerateDirectoryWin32, listDrivesWin32 } from '../services/win32';

describe('Win32 FFI integration', () => {
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fm-win32-test-'));
    const normalFile = path.join(tmpDir, 'normal.txt');
    const hiddenFile = path.join(tmpDir, 'secret.env');
    const sysHiddenFile = path.join(tmpDir, 'protected.sys');

    await fs.writeFile(normalFile, 'hello');
    await fs.writeFile(hiddenFile, 'KEY=123');
    await fs.writeFile(sysHiddenFile, 'os-data');

    execFileSync('attrib', ['+h', hiddenFile]);
    execFileSync('attrib', ['+h', '+s', sysHiddenFile]);
  });

  afterAll(async () => {
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('enumerates directory entries with accurate Windows attributes', () => {
    const res = enumerateDirectoryWin32(tmpDir);
    expect(res.accessDenied).toBe(false);

    const byName = new Map(res.entries.map((e) => [e.name, e]));
    const normal = byName.get('normal.txt');
    const hidden = byName.get('secret.env');
    const sysHidden = byName.get('protected.sys');

    expect(normal).toBeDefined();
    expect(normal?.size).toBe(5);
    expect(isHiddenFile(normal!.attributes)).toBe(false);
    expect(isProtectedOsFile(normal!.attributes)).toBe(false);

    expect(hidden).toBeDefined();
    expect(isHiddenFile(hidden!.attributes)).toBe(true);
    expect(isProtectedOsFile(hidden!.attributes)).toBe(false);

    expect(sysHidden).toBeDefined();
    expect(isHiddenFile(sysHidden!.attributes)).toBe(true);
    expect(isProtectedOsFile(sysHidden!.attributes)).toBe(true);
  });

  it('lists local Windows drives with capacity metadata', () => {
    const drives = listDrivesWin32();
    expect(drives.length).toBeGreaterThan(0);
    const cDrive = drives.find((d) => d.letter === 'C');
    expect(cDrive).toBeDefined();
    expect(cDrive!.totalBytes).toBeGreaterThan(0);
  });
});
