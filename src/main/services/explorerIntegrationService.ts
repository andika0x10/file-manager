import { execFile, execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { THIS_PC_PATH } from '../../shared/format';
import type {
  ExplorerIntegrationState,
  ExplorerIntegrationStatus,
  OpenRequest,
} from '../../shared/types';

const execFileAsync = promisify(execFile);

export const EXPLORER_CLSID_KEY =
  'HKCU\\Software\\Classes\\CLSID\\{52205fd8-5dfb-447d-801a-d0b52f2e83e1}';
export const EXPLORER_SHELL_KEY = `${EXPLORER_CLSID_KEY}\\shell`;
export const EXPLORER_VERB_KEY = `${EXPLORER_SHELL_KEY}\\opennewwindow`;
export const EXPLORER_COMMAND_KEY = `${EXPLORER_VERB_KEY}\\command`;

export const EXPLORER_ADVANCED_KEY =
  'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced';
export const DISABLED_HOTKEYS_VALUE = 'DisabledHotkeys';
export const WIN_E_ACCELERATOR = 'Super+E';

const WIN_E_FLAG = '--win-e';
const WIN_E_HOTKEY_LETTER = 'E';

export interface ExplorerStatusSignals {
  disabledHotkeysHasE?: boolean;
  hotkeyRegistered?: boolean;
}

export interface WinEHotkeyAdapter {
  register: () => boolean;
  unregister: () => void;
  isRegistered: () => boolean;
  setLoginItem: (enabled: boolean) => void;
  onStateChanged?: (active: boolean) => void;
}

export function buildExplorerCommand(exePath: string): string {
  return `"${exePath}" ${WIN_E_FLAG}`;
}

export function getLauncherPath(execPath: string = process.execPath): string {
  const exeName = path.basename(execPath);
  const parentDir = path.dirname(execPath);
  const grandParentDir = path.dirname(parentDir);

  // Squirrel installs place the versioned exe in ...\app-X.Y.Z\<app>.exe
  // and a stable stub launcher one level up in ...\<app>.exe.
  if (grandParentDir && grandParentDir !== parentDir) {
    const stubCandidate = path.join(grandParentDir, exeName);
    if (
      stubCandidate.toLowerCase() !== execPath.toLowerCase() &&
      fs.existsSync(stubCandidate)
    ) {
      return stubCandidate;
    }
  }

  return execPath;
}

export function parseRegQueryDefaultValue(stdout: string): string | null {
  const lines = stdout.split(/\r?\n/);
  for (const line of lines) {
    const match = /^\s+\S+\s+REG_(?:SZ|EXPAND_SZ)(?:\s+(.*))?$/i.exec(line);
    if (match) {
      return (match[1] ?? '').trim();
    }
  }
  return null;
}

export function hasDisabledHotkey(
  raw: string | null | undefined,
  key: string,
): boolean {
  if (!raw || !key) return false;
  return raw.toUpperCase().includes(key.toUpperCase());
}

export function addDisabledHotkey(
  raw: string | null | undefined,
  key: string,
): string {
  const current = (raw ?? '').trim();
  const upperKey = key.toUpperCase();
  if (hasDisabledHotkey(current, upperKey)) {
    return current;
  }
  return `${current}${upperKey}`;
}

export function removeDisabledHotkey(
  raw: string | null | undefined,
  key: string,
): string {
  const current = (raw ?? '').trim();
  if (!current || !key) return current;
  const target = key.toUpperCase();
  return current
    .split('')
    .filter((ch) => ch.toUpperCase() !== target)
    .join('');
}

function extractExeFromCommand(command: string): string {
  const trimmed = command.trim();
  if (trimmed.startsWith('"')) {
    const endQuote = trimmed.indexOf('"', 1);
    if (endQuote > 1) {
      return trimmed.slice(1, endQuote);
    }
  }
  const firstSpace = trimmed.indexOf(' ');
  return firstSpace > 0 ? trimmed.slice(0, firstSpace) : trimmed;
}

export function classifyExplorerStatus(
  currentCommand: string | null,
  expectedExePath: string,
  signals?: ExplorerStatusSignals,
): ExplorerIntegrationStatus {
  if (signals) {
    if (signals.disabledHotkeysHasE && signals.hotkeyRegistered) {
      return 'enabled';
    }
    if (signals.disabledHotkeysHasE && !signals.hotkeyRegistered) {
      return 'pending-restart';
    }
  }

  if (!currentCommand || !currentCommand.trim()) {
    return 'disabled';
  }

  const normalizedCurrent = currentCommand.trim().toLowerCase();
  const expectedCommand = buildExplorerCommand(expectedExePath).toLowerCase();
  if (normalizedCurrent === expectedCommand) {
    // Legacy CLSID-only setup without DisabledHotkeys + active hotkey:
    // mark as stale so it can be upgraded to the reliable hotkey path.
    return signals ? 'stale' : 'enabled';
  }

  const currentExe = extractExeFromCommand(currentCommand);
  const currentBase = path.win32.basename(currentExe).toLowerCase();
  const expectedBase = path.win32.basename(expectedExePath).toLowerCase();
  if (
    currentBase === expectedBase &&
    normalizedCurrent.includes(WIN_E_FLAG.toLowerCase())
  ) {
    return 'stale';
  }

  return 'other-app';
}

export function parseLaunchArgs(argv: string[]): OpenRequest | null {
  if (argv.some((arg) => arg.toLowerCase() === WIN_E_FLAG)) {
    return { path: THIS_PC_PATH };
  }
  return null;
}

function isRegKeyEmptyOutput(stdout: string): boolean {
  const lines = stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  // reg query prints the queried key name as the first line; any additional
  // line indicates either a value or a subkey.
  return lines.length <= 1;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runReg(
  args: string[],
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync('reg.exe', args, {
      windowsHide: true,
    });
    return { ok: true, stdout, stderr };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; message?: string };
    return {
      ok: false,
      stdout: e.stdout ?? '',
      stderr: e.stderr ?? e.message ?? '',
    };
  }
}

function runRegSync(args: string[]): { ok: boolean; stdout: string } {
  try {
    const stdout = execFileSync('reg.exe', args, {
      windowsHide: true,
      encoding: 'utf8',
    });
    return { ok: true, stdout };
  } catch {
    return { ok: false, stdout: '' };
  }
}

async function cleanupEmptyParentKeys(): Promise<void> {
  for (const key of [EXPLORER_SHELL_KEY, EXPLORER_CLSID_KEY]) {
    const q = await runReg(['query', key]);
    if (q.ok && isRegKeyEmptyOutput(q.stdout)) {
      await runReg(['delete', key, '/f']);
    }
  }
}

function cleanupEmptyParentKeysSync(): void {
  for (const key of [EXPLORER_SHELL_KEY, EXPLORER_CLSID_KEY]) {
    const q = runRegSync(['query', key]);
    if (q.ok && isRegKeyEmptyOutput(q.stdout)) {
      runRegSync(['delete', key, '/f']);
    }
  }
}

async function readDisabledHotkeys(): Promise<string | null> {
  const q = await runReg([
    'query',
    EXPLORER_ADVANCED_KEY,
    '/v',
    DISABLED_HOTKEYS_VALUE,
  ]);
  if (!q.ok) return null;
  return parseRegQueryDefaultValue(q.stdout);
}

function readDisabledHotkeysSync(): string | null {
  const q = runRegSync([
    'query',
    EXPLORER_ADVANCED_KEY,
    '/v',
    DISABLED_HOTKEYS_VALUE,
  ]);
  if (!q.ok) return null;
  return parseRegQueryDefaultValue(q.stdout);
}

async function addWinEToDisabledHotkeys(): Promise<{
  ok: boolean;
  stderr: string;
}> {
  const current = await readDisabledHotkeys();
  const next = addDisabledHotkey(current, WIN_E_HOTKEY_LETTER);
  if (current !== null && next === current.trim()) {
    return { ok: true, stderr: '' };
  }
  const res = await runReg([
    'add',
    EXPLORER_ADVANCED_KEY,
    '/v',
    DISABLED_HOTKEYS_VALUE,
    '/t',
    'REG_SZ',
    '/d',
    next,
    '/f',
  ]);
  return { ok: res.ok, stderr: res.stderr };
}

function addWinEToDisabledHotkeysSync(): void {
  const current = readDisabledHotkeysSync();
  const next = addDisabledHotkey(current, WIN_E_HOTKEY_LETTER);
  if (current !== null && next === current.trim()) return;
  runRegSync([
    'add',
    EXPLORER_ADVANCED_KEY,
    '/v',
    DISABLED_HOTKEYS_VALUE,
    '/t',
    'REG_SZ',
    '/d',
    next,
    '/f',
  ]);
}

async function removeWinEFromDisabledHotkeys(): Promise<{ changed: boolean }> {
  const current = await readDisabledHotkeys();
  if (!hasDisabledHotkey(current, WIN_E_HOTKEY_LETTER)) {
    return { changed: false };
  }
  const next = removeDisabledHotkey(current, WIN_E_HOTKEY_LETTER);
  if (!next) {
    await runReg([
      'delete',
      EXPLORER_ADVANCED_KEY,
      '/v',
      DISABLED_HOTKEYS_VALUE,
      '/f',
    ]);
  } else {
    await runReg([
      'add',
      EXPLORER_ADVANCED_KEY,
      '/v',
      DISABLED_HOTKEYS_VALUE,
      '/t',
      'REG_SZ',
      '/d',
      next,
      '/f',
    ]);
  }
  return { changed: true };
}

function removeWinEFromDisabledHotkeysSync(): void {
  const current = readDisabledHotkeysSync();
  if (!hasDisabledHotkey(current, WIN_E_HOTKEY_LETTER)) return;
  const next = removeDisabledHotkey(current, WIN_E_HOTKEY_LETTER);
  if (!next) {
    runRegSync([
      'delete',
      EXPLORER_ADVANCED_KEY,
      '/v',
      DISABLED_HOTKEYS_VALUE,
      '/f',
    ]);
  } else {
    runRegSync([
      'add',
      EXPLORER_ADVANCED_KEY,
      '/v',
      DISABLED_HOTKEYS_VALUE,
      '/t',
      'REG_SZ',
      '/d',
      next,
      '/f',
    ]);
  }
}

export class ExplorerIntegrationService {
  private readonly isPackaged: boolean;
  private readonly execPath: string;
  private readonly hotkeyAdapter?: WinEHotkeyAdapter;
  private needsRestartAfterDisable = false;

  constructor(
    isPackaged: boolean,
    execPath: string = process.execPath,
    hotkeyAdapter?: WinEHotkeyAdapter,
  ) {
    this.isPackaged = isPackaged;
    this.execPath = execPath;
    this.hotkeyAdapter = hotkeyAdapter;
  }

  isSupported(): boolean {
    return process.platform === 'win32' && this.isPackaged;
  }

  getExpectedExePath(): string {
    return getLauncherPath(this.execPath);
  }

  async getStatus(): Promise<ExplorerIntegrationState> {
    if (!this.isSupported()) {
      return { status: 'unsupported' };
    }

    const expectedExe = this.getExpectedExePath();
    const expectedCommand = buildExplorerCommand(expectedExe);
    const [query, disabledHotkeysRaw] = await Promise.all([
      runReg(['query', EXPLORER_COMMAND_KEY, '/ve']),
      readDisabledHotkeys(),
    ]);

    const currentCommand = query.ok
      ? parseRegQueryDefaultValue(query.stdout)
      : null;
    const disabledHotkeysHasE = hasDisabledHotkey(
      disabledHotkeysRaw,
      WIN_E_HOTKEY_LETTER,
    );
    const hotkeyRegistered = this.hotkeyAdapter?.isRegistered() ?? false;

    const status = classifyExplorerStatus(currentCommand, expectedExe, {
      disabledHotkeysHasE,
      hotkeyRegistered,
    });

    return {
      status,
      currentCommand: currentCommand ?? undefined,
      expectedCommand,
      hotkeyRegistered,
      disabledHotkeysHasE,
      needsExplorerRestart:
        status === 'pending-restart' ||
        (status === 'disabled' && this.needsRestartAfterDisable),
    };
  }

  async enable(): Promise<ExplorerIntegrationState> {
    if (!this.isSupported()) {
      return {
        status: 'unsupported',
        error: 'Only available in installed Windows builds.',
      };
    }

    this.needsRestartAfterDisable = false;

    const expectedExe = this.getExpectedExePath();
    const expectedCommand = buildExplorerCommand(expectedExe);

    // 1. Keep CLSID override as fallback for Windows builds that still honor it.
    const addCmd = await runReg([
      'add',
      EXPLORER_COMMAND_KEY,
      '/ve',
      '/t',
      'REG_SZ',
      '/d',
      expectedCommand,
      '/f',
    ]);
    if (!addCmd.ok) {
      return {
        ...(await this.getStatus()),
        error: addCmd.stderr.trim() || 'Failed to write registry command.',
      };
    }

    const addDelegate = await runReg([
      'add',
      EXPLORER_COMMAND_KEY,
      '/v',
      'DelegateExecute',
      '/t',
      'REG_SZ',
      '/d',
      '',
      '/f',
    ]);
    if (!addDelegate.ok) {
      return {
        ...(await this.getStatus()),
        error:
          addDelegate.stderr.trim() ||
          'Failed to write DelegateExecute registry value.',
      };
    }

    // 2. Disable Explorer's built-in Win+E via DisabledHotkeys so our app can register it.
    const disabledRes = await addWinEToDisabledHotkeys();
    if (!disabledRes.ok) {
      return {
        ...(await this.getStatus()),
        error:
          disabledRes.stderr.trim() ||
          'Failed to update Explorer DisabledHotkeys registry value.',
      };
    }

    // 3. Configure background auto-start and attempt to register Win+E now.
    this.hotkeyAdapter?.setLoginItem(true);
    this.hotkeyAdapter?.register();
    this.hotkeyAdapter?.onStateChanged?.(true);

    return this.getStatus();
  }

  async disable(): Promise<ExplorerIntegrationState> {
    if (process.platform !== 'win32') {
      return { status: 'unsupported' };
    }

    this.hotkeyAdapter?.unregister();
    this.hotkeyAdapter?.setLoginItem(false);
    this.hotkeyAdapter?.onStateChanged?.(false);

    const { changed } = await removeWinEFromDisabledHotkeys();
    if (changed) {
      this.needsRestartAfterDisable = true;
    }

    await runReg(['delete', EXPLORER_VERB_KEY, '/f']);
    await cleanupEmptyParentKeys();
    return this.getStatus();
  }

  async restartExplorer(): Promise<ExplorerIntegrationState> {
    if (!this.isSupported()) {
      return {
        status: 'unsupported',
        error: 'Only available in installed Windows builds.',
      };
    }

    try {
      await execFileAsync('taskkill.exe', ['/f', '/im', 'explorer.exe'], {
        windowsHide: true,
      });
    } catch {
      // explorer.exe may already be stopped
    }

    await sleep(400);

    try {
      const child = spawn('explorer.exe', [], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to restart explorer.exe';
      return {
        ...(await this.getStatus()),
        error: msg,
      };
    }

    this.needsRestartAfterDisable = false;

    const disabledHotkeysRaw = await readDisabledHotkeys();
    const shouldRegister = hasDisabledHotkey(
      disabledHotkeysRaw,
      WIN_E_HOTKEY_LETTER,
    );

    if (shouldRegister && this.hotkeyAdapter) {
      // Wait briefly and retry registering Win+E while Explorer initializes.
      for (let attempt = 0; attempt < 6; attempt++) {
        await sleep(350);
        if (this.hotkeyAdapter.register()) {
          break;
        }
      }
      this.hotkeyAdapter.onStateChanged?.(true);
    }

    return this.getStatus();
  }

  enableSync(): void {
    if (!this.isSupported()) return;
    const expectedCommand = buildExplorerCommand(this.getExpectedExePath());
    runRegSync([
      'add',
      EXPLORER_COMMAND_KEY,
      '/ve',
      '/t',
      'REG_SZ',
      '/d',
      expectedCommand,
      '/f',
    ]);
    runRegSync([
      'add',
      EXPLORER_COMMAND_KEY,
      '/v',
      'DelegateExecute',
      '/t',
      'REG_SZ',
      '/d',
      '',
      '/f',
    ]);
    addWinEToDisabledHotkeysSync();
  }

  disableSync(): void {
    if (process.platform !== 'win32') return;
    removeWinEFromDisabledHotkeysSync();
    runRegSync(['delete', EXPLORER_VERB_KEY, '/f']);
    cleanupEmptyParentKeysSync();
  }
}
