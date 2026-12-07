export interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  isHidden: boolean;
  isSystem: boolean;
  isReparsePoint: boolean;
  isAccessDenied: boolean;
  size: number;
  modifiedAt: number;
  createdAt: number;
  extension: string;
  typeLabel: string;
}

export interface ListDirectoryResult {
  path: string;
  entries: FileEntry[];
  error?: string;
}

export interface DriveInfo {
  letter: string;
  path: string;
  label: string;
  totalBytes: number;
  freeBytes: number;
  usedBytes: number;
}

export interface FolderSizeProgress {
  path: string;
  bytes: number;
  files: number;
  dirs: number;
  accessDeniedCount: number;
  done: boolean;
  stale?: boolean;
}

export interface FrecencyItem {
  path: string;
  name: string;
  score: number;
  lastVisited: number;
  visitCount: number;
}

export interface PinnedItem {
  path: string;
  name: string;
}

export type SortField = 'name' | 'size' | 'type' | 'modifiedAt' | 'createdAt';
export type SortDirection = 'asc' | 'desc';
export type ViewMode = 'details' | 'grid';
export type GridSize = 'medium' | 'large';

export interface TabSession {
  id: string;
  path: string;
  viewMode: ViewMode;
  gridSize: GridSize;
  sortField: SortField;
  sortDirection: SortDirection;
  history: string[];
  historyIndex: number;
}

export interface WindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
  maximized?: boolean;
}

export interface AppSession {
  tabs: TabSession[];
  activeTabId: string;
  windowBounds?: WindowBounds;
  previewOpen?: boolean;
  sidebarWidth?: number;
  previewWidth?: number;
}

export type FileOpType = 'copy' | 'move' | 'delete' | 'zip' | 'unzip';

export interface FileOpProgress {
  id: string;
  type: FileOpType;
  currentItem: string;
  completedItems: number;
  totalItems: number;
  bytesDone: number;
  bytesTotal: number;
  done: boolean;
  error?: string;
  cancelled?: boolean;
}

export type ConflictAction = 'replace' | 'skip' | 'keepBoth' | 'cancel';

export interface ConflictPrompt {
  opId: string;
  conflictId: string;
  sourcePath: string;
  destPath: string;
  fileName: string;
  isDirectory: boolean;
}

export interface ConflictReply {
  conflictId: string;
  action: ConflictAction;
  applyToAll: boolean;
}

export interface ClipboardState {
  mode: 'copy' | 'cut';
  paths: string[];
}

export interface ImagePreviewInfo {
  path: string;
  url: string;
  width: number;
  height: number;
  size: number;
}

export interface UndoAction {
  type: 'rename' | 'move';
  description: string;
  items: Array<{ from: string; to: string }>;
}

export interface AppSettings {
  replaceExplorerWinE: boolean;
}

export type ExplorerIntegrationStatus =
  | 'enabled'
  | 'pending-restart'
  | 'disabled'
  | 'other-app'
  | 'stale'
  | 'unsupported';

export interface ExplorerIntegrationState {
  status: ExplorerIntegrationStatus;
  currentCommand?: string;
  expectedCommand?: string;
  hotkeyRegistered?: boolean;
  disabledHotkeysHasE?: boolean;
  needsExplorerRestart?: boolean;
  error?: string;
}

export interface OpenRequest {
  path: string;
}
