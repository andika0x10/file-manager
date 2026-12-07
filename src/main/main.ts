import { app, BrowserWindow, net, protocol } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import started from 'electron-squirrel-startup';
import { updateElectronApp, UpdateSourceType } from 'update-electron-app';
import { IPC } from '../shared/ipc';
import type { OpenRequest } from '../shared/types';
import {
  ExplorerIntegrationService,
  parseLaunchArgs,
} from './services/explorerIntegrationService';
import { FileOpsService } from './services/fileOpsService';
import { SizeService } from './services/sizeService';
import { StorageService } from './services/storageService';
import { registerIpcHandlers } from './ipc/registerIpc';

function handleSquirrelExplorerHooks(): void {
  if (process.platform !== 'win32') return;
  const explorer = new ExplorerIntegrationService(app.isPackaged);
  if (process.argv.includes('--squirrel-uninstall')) {
    explorer.disableSync();
  } else if (process.argv.includes('--squirrel-updated')) {
    try {
      const settingsPath = path.join(app.getPath('userData'), 'settings.json');
      if (fs.existsSync(settingsPath)) {
        const raw = JSON.parse(fs.readFileSync(settingsPath, 'utf8')) as {
          replaceExplorerWinE?: boolean;
        };
        if (raw.replaceExplorerWinE) {
          explorer.enableSync();
        }
      }
    } catch {
      // Never block Squirrel update lifecycle
    }
  }
}

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (started) {
  handleSquirrelExplorerHooks();
  app.quit();
}

// Register custom protocol before app is ready for secure local image previews
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'fm-file',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      bypassCSP: false,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;
let sizeService: SizeService | null = null;
let pendingLaunchRequest: OpenRequest | null = parseLaunchArgs(process.argv);

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    const req = parseLaunchArgs(commandLine);
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      // Briefly toggle always-on-top so Windows allows bringing the window forward
      mainWindow.setAlwaysOnTop(true);
      mainWindow.focus();
      mainWindow.setAlwaysOnTop(false);
      if (req) {
        mainWindow.webContents.send(IPC.APP_OPEN_REQUEST, req);
      }
    } else if (req) {
      pendingLaunchRequest = req;
    }
  });
}

function findAppIcon(): string | undefined {
  const candidates = [
    path.join(process.resourcesPath, 'app-icon.ico'),
    path.join(app.getAppPath(), 'resources', 'app-icon.ico'),
    path.resolve(process.cwd(), 'resources', 'app-icon.ico'),
  ];
  return candidates.find((c) => fs.existsSync(c));
}

async function createWindow(storage: StorageService): Promise<void> {
  const session = await storage.loadSession();
  const savedBounds = session?.windowBounds;

  mainWindow = new BrowserWindow({
    width: savedBounds?.width ?? 1280,
    height: savedBounds?.height ?? 800,
    x: savedBounds?.x,
    y: savedBounds?.y,
    minWidth: 720,
    minHeight: 480,
    backgroundColor: '#FFFFFF',
    autoHideMenuBar: true,
    title: 'File Manager',
    icon: findAppIcon(),
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#F3F3F3',
      symbolColor: '#1F1F1F',
      height: 38,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (savedBounds?.maximized) {
    mainWindow.maximize();
  }

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    await mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    await mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
    );
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  if (app.isPackaged) {
    updateElectronApp({
      updateSource: {
        type: UpdateSourceType.ElectronPublicUpdateService,
        repo: 'andika0x10/file-manager',
      },
      updateInterval: '1 hour',
      notifyUser: true,
    });
  }

  // Secure local file protocol for image preview pane
  protocol.handle('fm-file', (request) => {
    const url = new URL(request.url);
    const targetPath = url.searchParams.get('path');
    if (!targetPath) {
      return new Response('Missing path', { status: 400 });
    }
    const resolved = path.resolve(targetPath);
    return net.fetch(pathToFileURL(resolved).toString());
  });

  const storage = new StorageService();
  await storage.ensureLoaded();

  const explorerIntegration = new ExplorerIntegrationService(app.isPackaged);
  const settings = await storage.loadSettings();
  if (settings.replaceExplorerWinE && explorerIntegration.isSupported()) {
    const status = await explorerIntegration.getStatus();
    if (status.status === 'stale') {
      await explorerIntegration.enable();
    }
  }

  sizeService = new SizeService(
    (updates) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC.SIZE_UPDATE, updates);
      }
    },
    (dirPath) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC.DIR_CHANGED, dirPath);
      }
    },
  );
  sizeService.start();

  const fileOps = new FileOpsService(
    (progress) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC.OP_PROGRESS, progress);
      }
    },
    (conflict) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC.OP_CONFLICT, conflict);
      }
    },
  );

  registerIpcHandlers(
    () => mainWindow,
    storage,
    sizeService,
    fileOps,
    explorerIntegration,
    () => {
      const req = pendingLaunchRequest;
      pendingLaunchRequest = null;
      return req;
    },
  );
  await createWindow(storage);
});

app.on('before-quit', () => {
  sizeService?.dispose();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
