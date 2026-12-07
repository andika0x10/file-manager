import { execFile, execFileSync } from 'node:child_process';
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

const WIN_E_FLAG = '--win-e';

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
    const match = /^\s+\S+\s+REG_(?:SZ|EXPAND_SZ)\s+(.*)$/i.exec(line);
    if (match) {
      return match[1].trim();
    }
  }
  return null;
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
): ExplorerIntegrationStatus {
  if (!currentCommand || !currentCommand.trim()) {
    return 'disabled';
  }

  const normalizedCurrent = currentCommand.trim().toLowerCase();
  const expectedCommand = buildExplorerCommand(expectedExePath).toLowerCase();
  if (normalizedCurrent === expectedCommand) {
    return 'enabled';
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

export class ExplorerIntegrationService {
  private readonly isPackaged: boolean;
  private readonly execPath: string;

  constructor(isPackaged: boolean, execPath: string = process.execPath) {
    this.isPackaged = isPackaged;
    this.execPath = execPath;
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
    const query = await runReg(['query', EXPLORER_COMMAND_KEY, '/ve']);
    if (!query.ok) {
      return { status: 'disabled', expectedCommand };
    }

    const currentCommand = parseRegQueryDefaultValue(query.stdout);
    const status = classifyExplorerStatus(currentCommand, expectedExe);
    return {
      status,
      currentCommand: currentCommand ?? undefined,
      expectedCommand,
    };
  }

  async enable(): Promise<ExplorerIntegrationState> {
    if (!this.isSupported()) {
      return {
        status: 'unsupported',
        error: 'Only available in installed Windows builds.',
      };
    }

    const expectedExe = this.getExpectedExePath();
    const expectedCommand = buildExplorerCommand(expectedExe);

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

    return this.getStatus();
  }

  async disable(): Promise<ExplorerIntegrationState> {
    if (process.platform !== 'win32') {
      return { status: 'unsupported' };
    }

    await runReg(['delete', EXPLORER_VERB_KEY, '/f']);
    await cleanupEmptyParentKeys();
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
  }

  disableSync(): void {
    if (process.platform !== 'win32') return;
    runRegSync(['delete', EXPLORER_VERB_KEY, '/f']);
    cleanupEmptyParentKeysSync();
  }
}
