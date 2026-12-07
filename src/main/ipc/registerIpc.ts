import { app, ipcMain, nativeImage, type BrowserWindow } from 'electron';
import path from 'node:path';
import { IPC } from '../../shared/ipc';
import type {
  AppSession,
  AppSettings,
  ClipboardState,
  ConflictReply,
  OpenRequest,
  UndoAction,
} from '../../shared/types';
import type { ExplorerIntegrationService } from '../services/explorerIntegrationService';
import {
  autocompletePath,
  getFileIcon,
  getHomePath,
  getThumbnail,
  listDirectory,
  listDrives,
  pathExists,
  resolvePathInput,
} from '../services/fsService';
import type { FileOpsService } from '../services/fileOpsService';
import { showNativeWindowsContextMenu } from '../services/nativeContextMenu';
import type { SizeService } from '../services/sizeService';
import type { StorageService } from '../services/storageService';

export function registerIpcHandlers(
  getWindow: () => BrowserWindow | null,
  storage: StorageService,
  sizeService: SizeService,
  fileOps: FileOpsService,
  explorerIntegration: ExplorerIntegrationService,
  consumeLaunchRequest: () => OpenRequest | null,
): void {
  // Filesystem & Navigation
  ipcMain.handle(IPC.FS_LIST_DIR, (_e, dirPath: string) =>
    listDirectory(dirPath),
  );
  ipcMain.handle(IPC.FS_LIST_DRIVES, () => listDrives());
  ipcMain.handle(IPC.FS_RESOLVE_PATH, (_e, rawInput: string) =>
    resolvePathInput(rawInput),
  );
  ipcMain.handle(IPC.FS_EXISTS, (_e, targetPath: string) =>
    pathExists(targetPath),
  );
  ipcMain.handle(IPC.FS_GET_HOME, () => getHomePath());
  ipcMain.handle(
    IPC.FS_GET_ICON,
    (_e, targetPath: string, size?: 'small' | 'normal' | 'large') =>
      getFileIcon(targetPath, size),
  );
  ipcMain.handle(
    IPC.FS_GET_THUMBNAIL,
    (_e, targetPath: string, size?: number) => getThumbnail(targetPath, size),
  );
  ipcMain.handle(IPC.FS_AUTOCOMPLETE, async (_e, input: string) => {
    const frequent = await storage.getAllFrequentPaths();
    return autocompletePath(input, frequent);
  });

  // Size scanner & watcher
  ipcMain.handle(
    IPC.SIZE_WATCH_TABS,
    (_e, activePath: string, allOpenPaths: string[]) => {
      sizeService.watchTabs(activePath, allOpenPaths);
    },
  );
  ipcMain.handle(IPC.SIZE_RESCAN, (_e, dirPath: string) => {
    sizeService.rescan(dirPath);
  });

  // History, pins, session
  ipcMain.handle(IPC.HISTORY_RECORD, (_e, dirPath: string) =>
    storage.recordVisit(dirPath),
  );
  ipcMain.handle(IPC.HISTORY_GET_FREQUENT, () => storage.getFrequent(10));
  ipcMain.handle(IPC.HISTORY_REMOVE, (_e, dirPath: string) =>
    storage.removeFrequent(dirPath),
  );
  ipcMain.handle(IPC.PINS_GET, () => storage.getPins());
  ipcMain.handle(IPC.PINS_ADD, (_e, dirPath: string) =>
    storage.addPin(dirPath),
  );
  ipcMain.handle(IPC.PINS_REMOVE, (_e, dirPath: string) =>
    storage.removePin(dirPath),
  );
  ipcMain.handle(IPC.PINS_REORDER, (_e, paths: string[]) =>
    storage.reorderPins(paths),
  );
  ipcMain.handle(IPC.SESSION_LOAD, () => storage.loadSession());
  ipcMain.handle(IPC.SESSION_SAVE, (_e, session: AppSession) => {
    const win = getWindow();
    if (win && !win.isDestroyed()) {
      const bounds = win.getNormalBounds();
      session.windowBounds = {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        maximized: win.isMaximized(),
      };
    }
    return storage.saveSession(session);
  });

  // File operations
  ipcMain.handle(IPC.OP_OPEN, (_e, targetPath: string) =>
    fileOps.openPath(targetPath),
  );
  ipcMain.handle(IPC.OP_OPEN_WITH, (_e, targetPath: string) =>
    fileOps.openWith(targetPath),
  );
  ipcMain.handle(IPC.OP_PROPERTIES, (_e, targetPath: string) =>
    fileOps.showProperties(targetPath),
  );
  ipcMain.handle(IPC.OP_OPEN_TERMINAL, (_e, dirPath: string) =>
    fileOps.openInTerminal(dirPath),
  );
  ipcMain.handle(IPC.OP_COPY_PATHS_TEXT, (_e, paths: string[]) =>
    fileOps.copyPathsAsText(paths),
  );
  ipcMain.handle(IPC.OP_CLIPBOARD_SET, (_e, state: ClipboardState) =>
    fileOps.setClipboard(state),
  );
  ipcMain.handle(IPC.OP_CLIPBOARD_GET, () => fileOps.getClipboard());
  ipcMain.handle(IPC.OP_PASTE, (_e, destDir: string) => fileOps.paste(destDir));
  ipcMain.handle(
    IPC.OP_TRANSFER,
    (_e, paths: string[], destDir: string, mode: 'copy' | 'move') =>
      fileOps.transferFiles(paths, destDir, mode),
  );
  ipcMain.handle(IPC.OP_RENAME, (_e, oldPath: string, newName: string) =>
    fileOps.renameItem(oldPath, newName),
  );
  ipcMain.handle(IPC.OP_TRASH, (_e, paths: string[]) =>
    fileOps.trashItems(paths),
  );
  ipcMain.handle(IPC.OP_DELETE_PERMANENT, (_e, paths: string[]) =>
    fileOps.deletePermanent(paths),
  );
  ipcMain.handle(IPC.OP_CREATE_FOLDER, (_e, parentDir: string, name?: string) =>
    fileOps.createFolder(parentDir, name),
  );
  ipcMain.handle(IPC.OP_CREATE_FILE, (_e, parentDir: string, name?: string) =>
    fileOps.createFile(parentDir, name),
  );
  ipcMain.handle(IPC.OP_ZIP, (_e, paths: string[], destZipPath?: string) =>
    fileOps.zipItems(paths, destZipPath),
  );
  ipcMain.handle(IPC.OP_UNZIP, (_e, zipPath: string, destDir: string) =>
    fileOps.unzipItem(zipPath, destDir),
  );
  ipcMain.handle(IPC.OP_CANCEL, (_e, opId: string) => fileOps.cancelOp(opId));
  ipcMain.handle(IPC.OP_UNDO, (_e, action: UndoAction) =>
    fileOps.undoAction(action),
  );
  ipcMain.handle(IPC.OP_CONFLICT_REPLY, (_e, reply: ConflictReply) =>
    fileOps.replyConflict(reply),
  );

  // Drag out to other Windows applications
  ipcMain.on(IPC.SHELL_START_DRAG, async (event, paths: string[]) => {
    if (!Array.isArray(paths) || paths.length === 0) return;
    const resolved = paths.map((p) => path.resolve(p));
    let icon = nativeImage.createEmpty();
    try {
      icon = await app.getFileIcon(resolved[0], { size: 'normal' });
    } catch {
      // Fallback empty icon
    }
    event.sender.startDrag({
      file: resolved[0],
      files: resolved,
      icon,
    });
  });

  // Native Windows Shell context menu ("Show more options")
  ipcMain.handle(
    IPC.SHELL_NATIVE_CONTEXT_MENU,
    (_e, paths: string[], x: number, y: number, isBackground = false) => {
      const win = getWindow();
      let screenX = x;
      let screenY = y;
      if (win && !win.isDestroyed()) {
        const bounds = win.getContentBounds();
        screenX = bounds.x + x;
        screenY = bounds.y + y;
      }
      return showNativeWindowsContextMenu(
        paths,
        screenX,
        screenY,
        isBackground,
      );
    },
  );

  // Settings & Windows Explorer integration
  ipcMain.handle(IPC.SETTINGS_GET, () => storage.loadSettings());
  ipcMain.handle(IPC.SETTINGS_SET, (_e, patch: Partial<AppSettings>) =>
    storage.saveSettings(patch),
  );
  ipcMain.handle(IPC.EXPLORER_GET_STATUS, () =>
    explorerIntegration.getStatus(),
  );
  ipcMain.handle(IPC.EXPLORER_SET_ENABLED, async (_e, enabled: boolean) => {
    if (enabled) {
      const res = await explorerIntegration.enable();
      if (res.status === 'enabled' || res.status === 'pending-restart') {
        await storage.saveSettings({ replaceExplorerWinE: true });
      }
      return res;
    }
    const res = await explorerIntegration.disable();
    if (res.status === 'disabled') {
      await storage.saveSettings({ replaceExplorerWinE: false });
    }
    return res;
  });
  ipcMain.handle(IPC.EXPLORER_RESTART, () =>
    explorerIntegration.restartExplorer(),
  );
  ipcMain.handle(IPC.APP_CONSUME_LAUNCH_REQUEST, () => consumeLaunchRequest());
  ipcMain.handle(IPC.APP_GET_VERSION, () => app.getVersion());
}
