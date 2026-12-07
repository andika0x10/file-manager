import type {
  AppSession,
  AppSettings,
  ClipboardState,
  ConflictPrompt,
  ConflictReply,
  DriveInfo,
  ExplorerIntegrationState,
  FileOpProgress,
  FolderSizeProgress,
  FrecencyItem,
  ListDirectoryResult,
  OpenRequest,
  PinnedItem,
  UndoAction,
} from './types';

export const IPC = {
  // Filesystem & Navigation
  FS_LIST_DIR: 'fs:list-dir',
  FS_LIST_DRIVES: 'fs:list-drives',
  FS_RESOLVE_PATH: 'fs:resolve-path',
  FS_EXISTS: 'fs:exists',
  FS_GET_ICON: 'fs:get-icon',
  FS_GET_THUMBNAIL: 'fs:get-thumbnail',
  FS_GET_HOME: 'fs:get-home',
  FS_AUTOCOMPLETE: 'fs:autocomplete',

  // Size scanner & watcher
  SIZE_WATCH_TABS: 'size:watch-tabs',
  SIZE_RESCAN: 'size:rescan',
  SIZE_UPDATE: 'size:update',
  DIR_CHANGED: 'fs:dir-changed',

  // History, pins, session
  HISTORY_RECORD: 'history:record',
  HISTORY_GET_FREQUENT: 'history:get-frequent',
  HISTORY_REMOVE: 'history:remove',
  PINS_GET: 'pins:get',
  PINS_ADD: 'pins:add',
  PINS_REMOVE: 'pins:remove',
  PINS_REORDER: 'pins:reorder',
  SESSION_LOAD: 'session:load',
  SESSION_SAVE: 'session:save',

  // File operations
  OP_OPEN: 'op:open',
  OP_OPEN_WITH: 'op:open-with',
  OP_PROPERTIES: 'op:properties',
  OP_OPEN_TERMINAL: 'op:open-terminal',
  OP_COPY_PATHS_TEXT: 'op:copy-paths-text',
  OP_CLIPBOARD_SET: 'op:clipboard-set',
  OP_CLIPBOARD_GET: 'op:clipboard-get',
  OP_PASTE: 'op:paste',
  OP_TRANSFER: 'op:transfer',
  OP_RENAME: 'op:rename',
  OP_TRASH: 'op:trash',
  OP_DELETE_PERMANENT: 'op:delete-permanent',
  OP_CREATE_FOLDER: 'op:create-folder',
  OP_CREATE_FILE: 'op:create-file',
  OP_ZIP: 'op:zip',
  OP_UNZIP: 'op:unzip',
  OP_CANCEL: 'op:cancel',
  OP_PROGRESS: 'op:progress',
  OP_CONFLICT: 'op:conflict',
  OP_CONFLICT_REPLY: 'op:conflict-reply',
  OP_UNDO: 'op:undo',

  // Drag & drop + native shell context menu
  SHELL_START_DRAG: 'shell:start-drag',
  SHELL_NATIVE_CONTEXT_MENU: 'shell:native-context-menu',

  // Settings & Windows Explorer integration
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',
  EXPLORER_GET_STATUS: 'explorer:get-status',
  EXPLORER_SET_ENABLED: 'explorer:set-enabled',
  EXPLORER_RESTART: 'explorer:restart',
  APP_OPEN_REQUEST: 'app:open-request',
  APP_CONSUME_LAUNCH_REQUEST: 'app:consume-launch-request',
  APP_GET_VERSION: 'app:get-version',
} as const;

export interface FileManagerAPI {
  // Filesystem
  listDir(dirPath: string): Promise<ListDirectoryResult>;
  listDrives(): Promise<DriveInfo[]>;
  resolvePath(
    rawInput: string,
  ): Promise<{ path: string; exists: boolean; isDirectory: boolean }>;
  exists(targetPath: string): Promise<boolean>;
  getHomePath(): Promise<string>;
  getFileIcon(
    targetPath: string,
    size?: 'small' | 'normal' | 'large',
  ): Promise<string | null>;
  getThumbnail(targetPath: string, size?: number): Promise<string | null>;
  autocomplete(input: string): Promise<string[]>;
  getPathForFile(file: File): string;
  toFileUrl(targetPath: string): string;

  // Size scanner & watcher
  watchTabPaths(activePath: string, allOpenPaths: string[]): Promise<void>;
  rescanPath(dirPath: string): Promise<void>;
  onSizeUpdate(callback: (updates: FolderSizeProgress[]) => void): () => void;
  onDirChanged(callback: (dirPath: string) => void): () => void;

  // History, pins, session
  recordVisit(dirPath: string): Promise<void>;
  getFrequent(): Promise<FrecencyItem[]>;
  removeFrequent(dirPath: string): Promise<void>;
  getPins(): Promise<PinnedItem[]>;
  addPin(dirPath: string): Promise<PinnedItem[]>;
  removePin(dirPath: string): Promise<PinnedItem[]>;
  reorderPins(paths: string[]): Promise<PinnedItem[]>;
  loadSession(): Promise<AppSession | null>;
  saveSession(session: AppSession): Promise<void>;

  // File operations
  openPath(targetPath: string): Promise<{ error?: string }>;
  openWith(targetPath: string): Promise<void>;
  showProperties(targetPath: string): Promise<void>;
  openInTerminal(dirPath: string): Promise<void>;
  copyPathsAsText(paths: string[]): Promise<void>;
  setClipboard(state: ClipboardState): Promise<void>;
  getClipboard(): Promise<ClipboardState | null>;
  paste(
    destDir: string,
  ): Promise<{ opId?: string; error?: string; undo?: UndoAction }>;
  transferFiles(
    paths: string[],
    destDir: string,
    mode: 'copy' | 'move',
  ): Promise<{ opId?: string; error?: string; undo?: UndoAction }>;
  rename(
    oldPath: string,
    newName: string,
  ): Promise<{ newPath?: string; error?: string }>;
  trashItems(paths: string[]): Promise<{ error?: string }>;
  deletePermanent(paths: string[]): Promise<{ opId?: string; error?: string }>;
  createFolder(
    parentDir: string,
    name?: string,
  ): Promise<{ path?: string; name?: string; error?: string }>;
  createFile(
    parentDir: string,
    name?: string,
  ): Promise<{ path?: string; name?: string; error?: string }>;
  zipItems(
    paths: string[],
    destZipPath?: string,
  ): Promise<{ opId?: string; error?: string }>;
  unzipItem(
    zipPath: string,
    destDir: string,
  ): Promise<{ opId?: string; error?: string }>;
  cancelOp(opId: string): Promise<void>;
  undoAction(action: UndoAction): Promise<{ error?: string }>;
  onOpProgress(callback: (progress: FileOpProgress) => void): () => void;
  onOpConflict(callback: (conflict: ConflictPrompt) => void): () => void;
  replyConflict(reply: ConflictReply): Promise<void>;

  // Drag & native context menu
  startDrag(paths: string[]): void;
  showNativeContextMenu(
    paths: string[],
    x: number,
    y: number,
    isBackground?: boolean,
  ): Promise<{ error?: string }>;

  // Settings & Windows Explorer integration
  getSettings(): Promise<AppSettings>;
  setSettings(settings: Partial<AppSettings>): Promise<AppSettings>;
  getExplorerStatus(): Promise<ExplorerIntegrationState>;
  setExplorerEnabled(enabled: boolean): Promise<ExplorerIntegrationState>;
  restartExplorer(): Promise<ExplorerIntegrationState>;
  onOpenRequest(callback: (request: OpenRequest) => void): () => void;
  consumeLaunchRequest(): Promise<OpenRequest | null>;
  getAppVersion(): Promise<string>;
}

declare global {
  interface Window {
    api: FileManagerAPI;
  }
}
