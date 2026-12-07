import { describe, expect, it } from 'vitest';
import { THIS_PC_PATH } from '../../shared/format';
import {
  buildExplorerCommand,
  classifyExplorerStatus,
  parseLaunchArgs,
  parseRegQueryDefaultValue,
} from '../services/explorerIntegrationService';

describe('explorerIntegrationService helpers', () => {
  const expectedExe =
    'C:\\Users\\Andika\\AppData\\Local\\file-manager\\file-manager.exe';

  it('builds quoted command with --win-e flag', () => {
    expect(buildExplorerCommand(expectedExe)).toBe(`"${expectedExe}" --win-e`);
  });

  it('parses reg.exe query /ve output across locales', () => {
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

    expect(parseRegQueryDefaultValue('')).toBeNull();
  });

  it('classifies registry status accurately', () => {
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
