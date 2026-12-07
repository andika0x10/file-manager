import { describe, expect, it } from 'vitest';
import { THIS_PC_PATH } from '../../shared/format';
import {
  addDisabledHotkey,
  buildExplorerCommand,
  classifyExplorerStatus,
  hasDisabledHotkey,
  parseLaunchArgs,
  parseRegQueryDefaultValue,
  removeDisabledHotkey,
} from '../services/explorerIntegrationService';

describe('explorerIntegrationService helpers', () => {
  const expectedExe =
    'C:\\Users\\Andika\\AppData\\Local\\file-manager\\file-manager.exe';

  it('builds quoted command with --win-e flag', () => {
    expect(buildExplorerCommand(expectedExe)).toBe(`"${expectedExe}" --win-e`);
  });

  it('parses reg.exe query /ve and /v output across locales', () => {
    const enOut = [
      '',
      'HKEY_CURRENT_USER\\Software\\Classes\\CLSID\\{52205fd8-5dfb-447d-801a-d0b52f2e83e1}\\shell\\opennewwindow\\command',
      `    (Default)    REG_SZ    "${expectedExe}" --win-e`,
      '',
    ].join('\r\n');
    expect(parseRegQueryDefaultValue(enOut)).toBe(`"${expectedExe}" --win-e`);

    const localizedOut = [
      'HKEY_CURRENT_USER\\Software\\Classes\\CLSID\\{52205fd8-5dfb-447d-801a-d0b52f2e83e1}\\shell\\opennewwindow\\command',
      '    (Standar)    REG_EXPAND_SZ    "C:\\Apps\\Files.exe" --win-e',
    ].join('\r\n');
    expect(parseRegQueryDefaultValue(localizedOut)).toBe(
      '"C:\\Apps\\Files.exe" --win-e',
    );

    const disabledHotkeysOut = [
      'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced',
      '    DisabledHotkeys    REG_SZ    XE',
    ].join('\r\n');
    expect(parseRegQueryDefaultValue(disabledHotkeysOut)).toBe('XE');

    const emptyValOut = [
      'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced',
      '    DisabledHotkeys    REG_SZ    ',
    ].join('\r\n');
    expect(parseRegQueryDefaultValue(emptyValOut)).toBe('');

    expect(parseRegQueryDefaultValue('')).toBeNull();
  });

  it('merges and unmerges DisabledHotkeys string safely', () => {
    expect(hasDisabledHotkey(null, 'E')).toBe(false);
    expect(hasDisabledHotkey('', 'E')).toBe(false);
    expect(hasDisabledHotkey('X', 'E')).toBe(false);
    expect(hasDisabledHotkey('e', 'E')).toBe(true);
    expect(hasDisabledHotkey('XE', 'E')).toBe(true);

    expect(addDisabledHotkey(null, 'E')).toBe('E');
    expect(addDisabledHotkey('', 'E')).toBe('E');
    expect(addDisabledHotkey('x', 'E')).toBe('xE');
    expect(addDisabledHotkey('XE', 'E')).toBe('XE');
    expect(addDisabledHotkey('xe', 'E')).toBe('xe');

    expect(removeDisabledHotkey(null, 'E')).toBe('');
    expect(removeDisabledHotkey('', 'E')).toBe('');
    expect(removeDisabledHotkey('E', 'E')).toBe('');
    expect(removeDisabledHotkey('XE', 'E')).toBe('X');
    expect(removeDisabledHotkey('xEeR', 'E')).toBe('xR');
    expect(removeDisabledHotkey('x', 'E')).toBe('x');
  });

  it('classifies registry status accurately without runtime signals', () => {
    expect(classifyExplorerStatus(null, expectedExe)).toBe('disabled');
    expect(classifyExplorerStatus('   ', expectedExe)).toBe('disabled');

    expect(
      classifyExplorerStatus(`"${expectedExe}" --win-e`, expectedExe),
    ).toBe('enabled');
    expect(
      classifyExplorerStatus(
        `"${expectedExe.toLowerCase()}" --WIN-E`,
        expectedExe,
      ),
    ).toBe('enabled');

    expect(
      classifyExplorerStatus(
        '"C:\\Users\\Andika\\AppData\\Local\\file-manager\\app-0.9.0\\file-manager.exe" --win-e',
        expectedExe,
      ),
    ).toBe('stale');

    expect(
      classifyExplorerStatus(
        '"C:\\Program Files\\Files\\Files.exe"',
        expectedExe,
      ),
    ).toBe('other-app');
  });

  it('classifies runtime status accurately with hotkey and DisabledHotkeys signals', () => {
    expect(
      classifyExplorerStatus(`"${expectedExe}" --win-e`, expectedExe, {
        disabledHotkeysHasE: true,
        hotkeyRegistered: true,
      }),
    ).toBe('enabled');

    expect(
      classifyExplorerStatus(`"${expectedExe}" --win-e`, expectedExe, {
        disabledHotkeysHasE: true,
        hotkeyRegistered: false,
      }),
    ).toBe('pending-restart');

    // Legacy CLSID-only setup without DisabledHotkeys should report stale so it upgrades
    expect(
      classifyExplorerStatus(`"${expectedExe}" --win-e`, expectedExe, {
        disabledHotkeysHasE: false,
        hotkeyRegistered: false,
      }),
    ).toBe('stale');

    expect(
      classifyExplorerStatus(null, expectedExe, {
        disabledHotkeysHasE: false,
        hotkeyRegistered: false,
      }),
    ).toBe('disabled');

    expect(
      classifyExplorerStatus(
        '"C:\\Program Files\\Files\\Files.exe"',
        expectedExe,
        {
          disabledHotkeysHasE: false,
          hotkeyRegistered: false,
        },
      ),
    ).toBe('other-app');
  });

  it('parses --win-e launch arguments', () => {
    expect(parseLaunchArgs(['file-manager.exe', '--win-e'])).toEqual({
      path: THIS_PC_PATH,
    });
    expect(parseLaunchArgs(['file-manager.exe', '--WIN-E'])).toEqual({
      path: THIS_PC_PATH,
    });
    expect(parseLaunchArgs(['file-manager.exe'])).toBeNull();
  });
});
