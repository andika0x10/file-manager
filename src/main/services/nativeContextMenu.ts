import { app } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function findHelperExe(): string | null {
  const candidates = [
    path.join(process.resourcesPath, 'shell-context-menu.exe'),
    path.join(app.getAppPath(), 'resources', 'shell-context-menu.exe'),
    path.resolve(process.cwd(), 'resources', 'shell-context-menu.exe'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

export function showNativeWindowsContextMenu(
  paths: string[],
  x: number,
  y: number,
  isBackground = false,
): Promise<{ error?: string }> {
  const exe = findHelperExe();
  if (!exe) {
    return Promise.resolve({ error: 'Native context menu helper not found' });
  }
  if (paths.length === 0) {
    return Promise.resolve({ error: 'No target paths' });
  }

  const args = ['--x', String(Math.round(x)), '--y', String(Math.round(y))];
  if (isBackground) {
    args.push('--bg');
  }
  for (const p of paths) {
    args.push(path.resolve(p));
  }

  return new Promise((resolve) => {
    const child = spawn(exe, args, {
      windowsHide: true,
      stdio: 'ignore',
    });
    child.on('error', (err) => {
      resolve({ error: err.message });
    });
    child.on('exit', () => {
      resolve({});
    });
  });
}
