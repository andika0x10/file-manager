import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { IPC, type FileManagerAPI } from '../shared/ipc';
import type {
  AppSession,
  AppSettings,
  ClipboardState,
  ConflictPrompt,
  ConflictReply,
  FileOpProgress,
  FolderSizeProgress,
  OpenRequest,
  UndoAction,
} from '../shared/types';

const api: FileManagerAPI = {
  // Filesystem
  listDir: (dirPath: string) => ipcRenderer.invoke(IPC.FS_LIST_DIR, dirPath),
  listDrives: () => ipcRenderer.invoke(IPC.FS_LIST_DRIVES),
  resolvePath: (rawInput: string) =>
    ipcRenderer.invoke(IPC.FS_RESOLVE_PATH, rawInput),
  exists: (targetPath: string) => ipcRenderer.invoke(IPC.FS_EXISTS, targetPath),
  getHomePath: () => ipcRenderer.invoke(IPC.FS_GET_HOME),
  getFileIcon: (targetPath: string, size?: 'small' | 'normal' | 'large') =>
    ipcRenderer.invoke(IPC.FS_GET_ICON, targetPath, size),
  getThumbnail: (targetPath: string, size?: number) =>
    ipcRenderer.invoke(IPC.FS_GET_THUMBNAIL, targetPath, size),
  autocomplete: (input: string) =>
    ipcRenderer.invoke(IPC.FS_AUTOCOMPLETE, input),
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  toFileUrl: (targetPath: string) =>
    `fm-file://local?path=${encodeURIComponent(targetPath)}`,

  // Size scanner & watcher
  watchTabPaths: (activePath: string, allOpenPaths: string[]) =>
    ipcRenderer.invoke(IPC.SIZE_WATCH_TABS, activePath, allOpenPaths),
  rescanPath: (dirPath: string) => ipcRenderer.invoke(IPC.SIZE_RESCAN, dirPath),
  onSizeUpdate: (callback: (updates: FolderSizeProgress[]) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      updates: FolderSizeProgress[],
    ) => callback(updates);
    ipcRenderer.on(IPC.SIZE_UPDATE, listener);
    return () => ipcRenderer.removeListener(IPC.SIZE_UPDATE, listener);
  },
  onDirChanged: (callback: (dirPath: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, dirPath: string) =>
      callback(dirPath);
    ipcRenderer.on(IPC.DIR_CHANGED, listener);
    return () => ipcRenderer.removeListener(IPC.DIR_CHANGED, listener);
  },

  // History, pins, session
  recordVisit: (dirPath: string) =>
    ipcRenderer.invoke(IPC.HISTORY_RECORD, dirPath),
  getFrequent: () => ipcRenderer.invoke(IPC.HISTORY_GET_FREQUENT),
  removeFrequent: (dirPath: string) =>
    ipcRenderer.invoke(IPC.HISTORY_REMOVE, dirPath),
  getPins: () => ipcRenderer.invoke(IPC.PINS_GET),
  addPin: (dirPath: string) => ipcRenderer.invoke(IPC.PINS_ADD, dirPath),
  removePin: (dirPath: string) => ipcRenderer.invoke(IPC.PINS_REMOVE, dirPath),
  reorderPins: (paths: string[]) => ipcRenderer.invoke(IPC.PINS_REORDER, paths),
  loadSession: () => ipcRenderer.invoke(IPC.SESSION_LOAD),
  saveSession: (session: AppSession) =>
    ipcRenderer.invoke(IPC.SESSION_SAVE, session),

  // File operations
  openPath: (targetPath: string) => ipcRenderer.invoke(IPC.OP_OPEN, targetPath),
  openWith: (targetPath: string) =>
    ipcRenderer.invoke(IPC.OP_OPEN_WITH, targetPath),
  showProperties: (targetPath: string) =>
    ipcRenderer.invoke(IPC.OP_PROPERTIES, targetPath),
  openInTerminal: (dirPath: string) =>
    ipcRenderer.invoke(IPC.OP_OPEN_TERMINAL, dirPath),
  copyPathsAsText: (paths: string[]) =>
    ipcRenderer.invoke(IPC.OP_COPY_PATHS_TEXT, paths),
  setClipboard: (state: ClipboardState) =>
    ipcRenderer.invoke(IPC.OP_CLIPBOARD_SET, state),
  getClipboard: () => ipcRenderer.invoke(IPC.OP_CLIPBOARD_GET),
  paste: (destDir: string) => ipcRenderer.invoke(IPC.OP_PASTE, destDir),
  transferFiles: (paths: string[], destDir: string, mode: 'copy' | 'move') =>
    ipcRenderer.invoke(IPC.OP_TRANSFER, paths, destDir, mode),
  rename: (oldPath: string, newName: string) =>
    ipcRenderer.invoke(IPC.OP_RENAME, oldPath, newName),
  trashItems: (paths: string[]) => ipcRenderer.invoke(IPC.OP_TRASH, paths),
  deletePermanent: (paths: string[]) =>
    ipcRenderer.invoke(IPC.OP_DELETE_PERMANENT, paths),
  createFolder: (parentDir: string, name?: string) =>
    ipcRenderer.invoke(IPC.OP_CREATE_FOLDER, parentDir, name),
  createFile: (parentDir: string, name?: string) =>
    ipcRenderer.invoke(IPC.OP_CREATE_FILE, parentDir, name),
  zipItems: (paths: string[], destZipPath?: string) =>
    ipcRenderer.invoke(IPC.OP_ZIP, paths, destZipPath),
  unzipItem: (zipPath: string, destDir: string) =>
    ipcRenderer.invoke(IPC.OP_UNZIP, zipPath, destDir),
  cancelOp: (opId: string) => ipcRenderer.invoke(IPC.OP_CANCEL, opId),
  undoAction: (action: UndoAction) => ipcRenderer.invoke(IPC.OP_UNDO, action),
  onOpProgress: (callback: (progress: FileOpProgress) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      progress: FileOpProgress,
    ) => callback(progress);
    ipcRenderer.on(IPC.OP_PROGRESS, listener);
    return () => ipcRenderer.removeListener(IPC.OP_PROGRESS, listener);
  },
  onOpConflict: (callback: (conflict: ConflictPrompt) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      conflict: ConflictPrompt,
    ) => callback(conflict);
    ipcRenderer.on(IPC.OP_CONFLICT, listener);
    return () => ipcRenderer.removeListener(IPC.OP_CONFLICT, listener);
  },
  replyConflict: (reply: ConflictReply) =>
    ipcRenderer.invoke(IPC.OP_CONFLICT_REPLY, reply),

  // Drag & native context menu
  startDrag: (paths: string[]) => ipcRenderer.send(IPC.SHELL_START_DRAG, paths),
  showNativeContextMenu: (
    paths: string[],
    x: number,
    y: number,
    isBackground?: boolean,
  ) =>
    ipcRenderer.invoke(
      IPC.SHELL_NATIVE_CONTEXT_MENU,
      paths,
      x,
      y,
      isBackground,
    ),

  // Settings & Windows Explorer integration
  getSettings: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
  setSettings: (settings: Partial<AppSettings>) =>
    ipcRenderer.invoke(IPC.SETTINGS_SET, settings),
  getExplorerStatus: () => ipcRenderer.invoke(IPC.EXPLORER_GET_STATUS),
  setExplorerEnabled: (enabled: boolean) =>
    ipcRenderer.invoke(IPC.EXPLORER_SET_ENABLED, enabled),
  restartExplorer: () => ipcRenderer.invoke(IPC.EXPLORER_RESTART),
  onOpenRequest: (callback: (request: OpenRequest) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      request: OpenRequest,
    ) => callback(request);
    ipcRenderer.on(IPC.APP_OPEN_REQUEST, listener);
    return () => ipcRenderer.removeListener(IPC.APP_OPEN_REQUEST, listener);
  },
  consumeLaunchRequest: () =>
    ipcRenderer.invoke(IPC.APP_CONSUME_LAUNCH_REQUEST),
  getAppVersion: () => ipcRenderer.invoke(IPC.APP_GET_VERSION),
};

contextBridge.exposeInMainWorld('api', api);
