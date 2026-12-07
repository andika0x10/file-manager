import type { ForgeConfig } from '@electron-forge/shared-types';
import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { MakerZIP } from '@electron-forge/maker-zip';
import { PublisherGitHub } from '@electron-forge/publisher-github';
import { VitePlugin } from '@electron-forge/plugin-vite';
import { FusesPlugin } from '@electron-forge/plugin-fuses';
import { FuseV1Options, FuseVersion } from '@electron/fuses';

const config: ForgeConfig = {
  packagerConfig: {
    icon: './resources/app-icon',
    asar: {
      unpack: '**/node_modules/{koffi,@koromix}/**',
    },
    extraResource: [
      './resources/shell-context-menu.exe',
      './resources/app-icon.ico',
    ],
    ignore: (file: string) => {
      if (!file) return false;
      if (file === '/package.json') return false;
      if (file.startsWith('/.vite')) return false;
      if (
        file === '/node_modules' ||
        file.startsWith('/node_modules/koffi') ||
        file === '/node_modules/@koromix' ||
        file.startsWith('/node_modules/@koromix/')
      ) {
        return false;
      }
      return true;
    },
  },
  rebuildConfig: {},
  makers: [
    new MakerSquirrel({
      name: 'file_manager',
      authors: 'Andika Dinata',
      description:
        'Fast Windows File Manager with live folder sizes, tabs, and frecency sidebar',
      setupExe: 'FileManager-Setup.exe',
      setupIcon: './resources/app-icon.ico',
      iconUrl:
        'https://raw.githubusercontent.com/andika0x10/file-manager/master/resources/app-icon.ico',
    }),
    new MakerZIP({}, ['win32']),
  ],
  publishers: [
    new PublisherGitHub({
      repository: {
        owner: 'andika0x10',
        name: 'file-manager',
      },
      draft: true,
      prerelease: false,
      generateReleaseNotes: true,
    }),
  ],
  plugins: [
    new VitePlugin({
      build: [
        {
          entry: 'src/main/main.ts',
          config: 'vite.main.config.mts',
          target: 'main',
        },
        {
          entry: 'src/preload/preload.ts',
          config: 'vite.preload.config.mts',
          target: 'preload',
        },
        {
          entry: 'src/scanner/scanner.ts',
          config: 'vite.scanner.config.mts',
          target: 'main',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.renderer.config.mts',
        },
      ],
    }),
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};

export default config;
