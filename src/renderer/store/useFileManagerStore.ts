import { create } from 'zustand';
import {
  THIS_PC_PATH,
  getBaseName,
  getParentPath,
  normalizeWindowsPath,
} from '../../shared/format';
import type {
  AppSession,
  AppSettings,
  ConflictPrompt,
  DriveInfo,
  ExplorerIntegrationState,
  FileEntry,
  FileOpProgress,
  FolderSizeProgress,
  FrecencyItem,
  GridSize,
  OpenRequest,
  PinnedItem,
  SortDirection,
  SortField,
  TabSession,
  UndoAction,
  ViewMode,
} from '../../shared/types';

export interface TabState extends TabSession {
  entries: FileEntry[];
  loading: boolean;
  error?: string;
  selectedPaths: string[];
  anchorPath: string | null;
  focusedPath: string | null;
  filterText: string;
  renamingPath: string | null;
}

export interface ContextMenuState {
  x: number;
  y: number;
  targetPaths: string[];
  isBackground: boolean;
}

export interface ToastMessage {
  id: number;
  message: string;
  type: 'info' | 'error';
}

interface FileManagerStore {
  initialized: boolean;
  homePath: string;
  tabs: TabState[];
  activeTabId: string;
  drives: DriveInfo[];
  pins: PinnedItem[];
  frequent: FrecencyItem[];
  folderSizes: Record<string, FolderSizeProgress>;
  previewOpen: boolean;
  sidebarWidth: number;
  previewWidth: number;
  activeOps: FileOpProgress[];
  conflictPrompt: ConflictPrompt | null;
  confirmDeletePaths: string[] | null;
  contextMenu: ContextMenuState | null;
  toast: ToastMessage | null;
  undoStack: UndoAction[];
  cutPaths: string[];
  settingsOpen: boolean;
  settings: AppSettings;
  explorerIntegration: ExplorerIntegrationState;
  explorerBusy: boolean;
  appVersion: string;

  // Lifecycle
  init: () => Promise<void>;
  refreshSidebar: () => Promise<void>;

  // Tabs
  createTab: (initialPath?: string) => Promise<void>;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  cycleTab: (delta: number) => void;
  reorderTabs: (fromId: string, toId: string) => void;

  // Navigation
  navigate: (
    dirPath: string,
    tabId?: string,
    pushHistory?: boolean,
  ) => Promise<void>;
  goBack: (tabId?: string) => Promise<void>;
  goForward: (tabId?: string) => Promise<void>;
  goUp: (tabId?: string) => Promise<void>;
  refreshTab: (tabId?: string, rescanSizes?: boolean) => Promise<void>;

  // View & Sort
  setViewMode: (mode: ViewMode) => void;
  setGridSize: (size: GridSize) => void;
  setSort: (field: SortField) => void;
  setFilterText: (text: string) => void;
  togglePreview: () => void;
  setSidebarWidth: (w: number) => void;
  setPreviewWidth: (w: number) => void;

  // Selection & Rename
  setSelection: (
    paths: string[],
    anchor?: string | null,
    focused?: string | null,
  ) => void;
  clearSelection: () => void;
  startRename: (targetPath: string) => void;
  cancelRename: () => void;
  commitRename: (oldPath: string, newName: string) => Promise<void>;

  // Sidebar actions
  addPin: (dirPath: string) => Promise<void>;
  removePin: (dirPath: string) => Promise<void>;
  reorderPins: (paths: string[]) => Promise<void>;
  removeFrequent: (dirPath: string) => Promise<void>;

  // File ops helpers
  setCutPaths: (paths: string[]) => void;
  pushUndo: (action: UndoAction) => void;
  performUndo: () => Promise<void>;
  setConfirmDeletePaths: (paths: string[] | null) => void;
  setContextMenu: (menu: ContextMenuState | null) => void;
  showToast: (message: string, type?: 'info' | 'error') => void;

  // Settings & Explorer integration
  openSettings: () => Promise<void>;
  closeSettings: () => void;
  toggleSettings: () => Promise<void>;
  refreshExplorerStatus: () => Promise<void>;
  setExplorerEnabled: (enabled: boolean) => Promise<void>;
  restartExplorer: () => Promise<void>;

  // Events from main
  applySizeUpdates: (updates: FolderSizeProgress[]) => void;
  handleDirChanged: (dirPath: string) => void;
  handleOpProgress: (progress: FileOpProgress) => void;
  setConflictPrompt: (prompt: ConflictPrompt | null) => void;
  handleOpenRequest: (request: OpenRequest) => Promise<void>;
}

let visitTimer: ReturnType<typeof setTimeout> | null = null;
let saveSessionTimer: ReturnType<typeof setTimeout> | null = null;
let toastSeq = 0;

function makeTabId(): string {
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeTabState(session: TabSession): TabState {
  return {
    ...session,
    entries: [],
    loading: false,
    selectedPaths: [],
    anchorPath: null,
    focusedPath: null,
    filterText: '',
    renamingPath: null,
  };
}

export function getSortedFilteredEntries(
  tab: TabState,
  folderSizes: Record<string, FolderSizeProgress>,
): FileEntry[] {
  const filter = tab.filterText.trim().toLowerCase();
  const list = filter
    ? tab.entries.filter((e) => e.name.toLowerCase().includes(filter))
    : [...tab.entries];

  const dir = tab.sortDirection === 'asc' ? 1 : -1;
  const field = tab.sortField;

  list.sort((a, b) => {
    // Always keep folders above files unless sorting specifically by size?
    // Keeping folders grouped above files is standard Windows Explorer behavior.
    if (a.isDirectory !== b.isDirectory) {
      return a.isDirectory ? -1 : 1;
    }

    switch (field) {
      case 'name':
        return (
          a.name.localeCompare(b.name, undefined, {
            numeric: true,
            sensitivity: 'base',
          }) * dir
        );
      case 'size': {
        const sizeA = a.isDirectory
          ? (folderSizes[a.path.toLowerCase()]?.bytes ?? -1)
          : a.size;
        const sizeB = b.isDirectory
          ? (folderSizes[b.path.toLowerCase()]?.bytes ?? -1)
          : b.size;
        if (sizeA !== sizeB) return (sizeA - sizeB) * dir;
        return a.name.localeCompare(b.name, undefined, { numeric: true });
      }
      case 'type': {
        const cmp = a.typeLabel.localeCompare(b.typeLabel, undefined, {
          sensitivity: 'base',
        });
        if (cmp !== 0) return cmp * dir;
        return a.name.localeCompare(b.name, undefined, { numeric: true });
      }
      case 'modifiedAt': {
        if (a.modifiedAt !== b.modifiedAt)
          return (a.modifiedAt - b.modifiedAt) * dir;
        return a.name.localeCompare(b.name, undefined, { numeric: true });
      }
      case 'createdAt': {
        if (a.createdAt !== b.createdAt)
          return (a.createdAt - b.createdAt) * dir;
        return a.name.localeCompare(b.name, undefined, { numeric: true });
      }
    }
  });

  return list;
}

export const useFileManagerStore = create<FileManagerStore>((set, get) => {
  const scheduleSessionSave = () => {
    if (saveSessionTimer) clearTimeout(saveSessionTimer);
    saveSessionTimer = setTimeout(() => {
      saveSessionTimer = null;
      const s = get();
      if (!s.initialized) return;
      const session: AppSession = {
        activeTabId: s.activeTabId,
        previewOpen: s.previewOpen,
        sidebarWidth: s.sidebarWidth,
        previewWidth: s.previewWidth,
        tabs: s.tabs.map((t) => ({
          id: t.id,
          path: t.path,
          viewMode: t.viewMode,
          gridSize: t.gridSize,
          sortField: t.sortField,
          sortDirection: t.sortDirection,
          history: t.history.slice(-50),
          historyIndex: Math.min(t.historyIndex, 49),
        })),
      };
      void window.api.saveSession(session);
    }, 400);
  };

  const syncScannerWatchers = () => {
    const s = get();
    const active = s.tabs.find((t) => t.id === s.activeTabId);
    const activePath = active?.path ?? THIS_PC_PATH;
    const allOpenPaths = s.tabs.map((t) => t.path);
    void window.api.watchTabPaths(activePath, allOpenPaths);
  };

  const scheduleVisitRecord = (dirPath: string) => {
    if (visitTimer) clearTimeout(visitTimer);
    if (!dirPath || dirPath === THIS_PC_PATH) return;
    // Record visit only if user stays in folder >= 1.5s (ignores fast breadcrumb hopping)
    visitTimer = setTimeout(async () => {
      visitTimer = null;
      const s = get();
      const active = s.tabs.find((t) => t.id === s.activeTabId);
      if (active && active.path.toLowerCase() === dirPath.toLowerCase()) {
        await window.api.recordVisit(dirPath);
        const frequent = await window.api.getFrequent();
        set({ frequent });
      }
    }, 1500);
  };

  const loadTabDir = async (tabId: string, dirPath: string) => {
    if (dirPath === THIS_PC_PATH) {
      const drives = await window.api.listDrives();
      set((state) => ({
        drives,
        tabs: state.tabs.map((t) =>
          t.id === tabId
            ? { ...t, entries: [], loading: false, error: undefined }
            : t,
        ),
      }));
      return;
    }

    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, loading: true, error: undefined } : t,
      ),
    }));

    const result = await window.api.listDir(dirPath);
    set((state) => ({
      tabs: state.tabs.map((t) => {
        if (t.id !== tabId || t.path.toLowerCase() !== dirPath.toLowerCase()) {
          return t;
        }
        // Preserve selection for paths that still exist
        const entryMap = new Set(
          result.entries.map((e) => e.path.toLowerCase()),
        );
        const keptSelection = t.selectedPaths.filter((p) =>
          entryMap.has(p.toLowerCase()),
        );
        return {
          ...t,
          entries: result.entries,
          loading: false,
          error: result.error,
          selectedPaths: keptSelection,
        };
      }),
    }));
  };

  return {
    initialized: false,
    homePath: THIS_PC_PATH,
    tabs: [],
    activeTabId: '',
    drives: [],
    pins: [],
    frequent: [],
    folderSizes: {},
    previewOpen: false,
    sidebarWidth: 230,
    previewWidth: 290,
    activeOps: [],
    conflictPrompt: null,
    confirmDeletePaths: null,
    contextMenu: null,
    toast: null,
    undoStack: [],
    cutPaths: [],
    settingsOpen: false,
    settings: { replaceExplorerWinE: false },
    explorerIntegration: { status: 'unsupported' },
    explorerBusy: false,
    appVersion: '',

    init: async () => {
      const [
        homePath,
        drives,
        pins,
        frequent,
        session,
        settings,
        explorerIntegration,
        appVersion,
        launchRequest,
      ] = await Promise.all([
        window.api.getHomePath(),
        window.api.listDrives(),
        window.api.getPins(),
        window.api.getFrequent(),
        window.api.loadSession(),
        window.api.getSettings(),
        window.api.getExplorerStatus(),
        window.api.getAppVersion(),
        window.api.consumeLaunchRequest(),
      ]);

      let tabs: TabState[];
      let activeTabId: string;

      if (session && session.tabs.length > 0) {
        tabs = session.tabs.map(makeTabState);
        activeTabId = tabs.some((t) => t.id === session.activeTabId)
          ? session.activeTabId
          : tabs[0].id;
      } else {
        const firstId = makeTabId();
        tabs = [
          makeTabState({
            id: firstId,
            path: homePath,
            viewMode: 'details',
            gridSize: 'medium',
            sortField: 'name',
            sortDirection: 'asc',
            history: [homePath],
            historyIndex: 0,
          }),
        ];
        activeTabId = firstId;
      }

      if (launchRequest) {
        const targetPath = normalizeWindowsPath(launchRequest.path);
        const active = tabs.find((t) => t.id === activeTabId);
        if (!active || active.path.toLowerCase() !== targetPath.toLowerCase()) {
          const newId = makeTabId();
          tabs.push(
            makeTabState({
              id: newId,
              path: targetPath,
              viewMode: active?.viewMode ?? 'details',
              gridSize: active?.gridSize ?? 'medium',
              sortField: active?.sortField ?? 'name',
              sortDirection: active?.sortDirection ?? 'asc',
              history: [targetPath],
              historyIndex: 0,
            }),
          );
          activeTabId = newId;
        }
      }

      set({
        initialized: true,
        homePath,
        drives,
        pins,
        frequent,
        tabs,
        activeTabId,
        previewOpen: session?.previewOpen ?? false,
        sidebarWidth: session?.sidebarWidth ?? 230,
        previewWidth: session?.previewWidth ?? 290,
        settings,
        explorerIntegration,
        appVersion,
      });

      // Load active tab immediately, then background tabs
      const activeTab = tabs.find((t) => t.id === activeTabId);
      if (activeTab) {
        await loadTabDir(activeTab.id, activeTab.path);
      }
      for (const tab of tabs) {
        if (tab.id !== activeTabId) {
          void loadTabDir(tab.id, tab.path);
        }
      }
      syncScannerWatchers();
    },

    refreshSidebar: async () => {
      const [drives, pins, frequent] = await Promise.all([
        window.api.listDrives(),
        window.api.getPins(),
        window.api.getFrequent(),
      ]);
      set({ drives, pins, frequent });
    },

    createTab: async (initialPath?: string) => {
      const s = get();
      const active = s.tabs.find((t) => t.id === s.activeTabId);
      const target = initialPath
        ? normalizeWindowsPath(initialPath)
        : (active?.path ?? s.homePath);
      const id = makeTabId();
      const newTab = makeTabState({
        id,
        path: target,
        viewMode: active?.viewMode ?? 'details',
        gridSize: active?.gridSize ?? 'medium',
        sortField: active?.sortField ?? 'name',
        sortDirection: active?.sortDirection ?? 'asc',
        history: [target],
        historyIndex: 0,
      });
      set((state) => ({
        tabs: [...state.tabs, newTab],
        activeTabId: id,
        settingsOpen: false,
      }));
      await loadTabDir(id, target);
      syncScannerWatchers();
      scheduleSessionSave();
      scheduleVisitRecord(target);
    },

    closeTab: (tabId: string) => {
      const s = get();
      if (s.tabs.length <= 1) return;
      const idx = s.tabs.findIndex((t) => t.id === tabId);
      if (idx < 0) return;
      const nextTabs = s.tabs.filter((t) => t.id !== tabId);
      let nextActive = s.activeTabId;
      if (tabId === s.activeTabId) {
        const fallback = nextTabs[Math.min(idx, nextTabs.length - 1)];
        nextActive = fallback.id;
      }
      set({ tabs: nextTabs, activeTabId: nextActive });
      syncScannerWatchers();
      scheduleSessionSave();
    },

    setActiveTab: (tabId: string) => {
      const s = get();
      const target = s.tabs.find((t) => t.id === tabId);
      if (!target) return;
      if (s.activeTabId === tabId) {
        if (s.settingsOpen) set({ settingsOpen: false });
        return;
      }
      set({ activeTabId: tabId, contextMenu: null, settingsOpen: false });
      syncScannerWatchers();
      scheduleSessionSave();
      if (
        target.entries.length === 0 &&
        target.path !== THIS_PC_PATH &&
        !target.error
      ) {
        void loadTabDir(tabId, target.path);
      }
    },

    cycleTab: (delta: number) => {
      const s = get();
      if (s.tabs.length <= 1) return;
      const idx = s.tabs.findIndex((t) => t.id === s.activeTabId);
      const nextIdx = (idx + delta + s.tabs.length) % s.tabs.length;
      s.setActiveTab(s.tabs[nextIdx].id);
    },

    reorderTabs: (fromId: string, toId: string) => {
      if (fromId === toId) return;
      set((state) => {
        const fromIdx = state.tabs.findIndex((t) => t.id === fromId);
        const toIdx = state.tabs.findIndex((t) => t.id === toId);
        if (fromIdx < 0 || toIdx < 0) return state;
        const copy = [...state.tabs];
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, moved);
        return { tabs: copy };
      });
      scheduleSessionSave();
    },

    navigate: async (dirPath: string, tabId?: string, pushHistory = true) => {
      const s = get();
      const targetTabId = tabId ?? s.activeTabId;
      const norm = normalizeWindowsPath(dirPath);

      set((state) => ({
        contextMenu: null,
        tabs: state.tabs.map((t) => {
          if (t.id !== targetTabId) return t;
          if (t.path.toLowerCase() === norm.toLowerCase()) return t;
          let nextHistory = t.history;
          let nextIndex = t.historyIndex;
          if (pushHistory) {
            nextHistory = [...t.history.slice(0, t.historyIndex + 1), norm];
            nextIndex = nextHistory.length - 1;
          }
          return {
            ...t,
            path: norm,
            history: nextHistory,
            historyIndex: nextIndex,
            selectedPaths: [],
            anchorPath: null,
            focusedPath: null,
            filterText: '',
            renamingPath: null,
          };
        }),
      }));

      await loadTabDir(targetTabId, norm);
      syncScannerWatchers();
      scheduleSessionSave();
      if (targetTabId === get().activeTabId) {
        scheduleVisitRecord(norm);
      }
    },

    goBack: async (tabId?: string) => {
      const s = get();
      const targetTabId = tabId ?? s.activeTabId;
      const tab = s.tabs.find((t) => t.id === targetTabId);
      if (!tab || tab.historyIndex <= 0) return;
      const nextIndex = tab.historyIndex - 1;
      const nextPath = tab.history[nextIndex];
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === targetTabId
            ? {
                ...t,
                path: nextPath,
                historyIndex: nextIndex,
                selectedPaths: [],
                filterText: '',
                renamingPath: null,
              }
            : t,
        ),
      }));
      await loadTabDir(targetTabId, nextPath);
      syncScannerWatchers();
      scheduleSessionSave();
    },

    goForward: async (tabId?: string) => {
      const s = get();
      const targetTabId = tabId ?? s.activeTabId;
      const tab = s.tabs.find((t) => t.id === targetTabId);
      if (!tab || tab.historyIndex >= tab.history.length - 1) return;
      const nextIndex = tab.historyIndex + 1;
      const nextPath = tab.history[nextIndex];
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === targetTabId
            ? {
                ...t,
                path: nextPath,
                historyIndex: nextIndex,
                selectedPaths: [],
                filterText: '',
                renamingPath: null,
              }
            : t,
        ),
      }));
      await loadTabDir(targetTabId, nextPath);
      syncScannerWatchers();
      scheduleSessionSave();
    },

    goUp: async (tabId?: string) => {
      const s = get();
      const targetTabId = tabId ?? s.activeTabId;
      const tab = s.tabs.find((t) => t.id === targetTabId);
      if (!tab || tab.path === THIS_PC_PATH) return;
      const parent = getParentPath(tab.path);
      await s.navigate(parent, targetTabId, true);
    },

    refreshTab: async (tabId?: string, rescanSizes = false) => {
      const s = get();
      const targetTabId = tabId ?? s.activeTabId;
      const tab = s.tabs.find((t) => t.id === targetTabId);
      if (!tab) return;
      await loadTabDir(targetTabId, tab.path);
      if (rescanSizes && tab.path !== THIS_PC_PATH) {
        void window.api.rescanPath(tab.path);
      }
      if (tab.path === THIS_PC_PATH) {
        const drives = await window.api.listDrives();
        set({ drives });
      }
    },

    setViewMode: (mode: ViewMode) => {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === state.activeTabId ? { ...t, viewMode: mode } : t,
        ),
      }));
      scheduleSessionSave();
    },

    setGridSize: (size: GridSize) => {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === state.activeTabId ? { ...t, gridSize: size } : t,
        ),
      }));
      scheduleSessionSave();
    },

    setSort: (field: SortField) => {
      set((state) => ({
        tabs: state.tabs.map((t) => {
          if (t.id !== state.activeTabId) return t;
          const nextDir: SortDirection =
            t.sortField === field
              ? t.sortDirection === 'asc'
                ? 'desc'
                : 'asc'
              : field === 'size' ||
                  field === 'modifiedAt' ||
                  field === 'createdAt'
                ? 'desc'
                : 'asc';
          return { ...t, sortField: field, sortDirection: nextDir };
        }),
      }));
      scheduleSessionSave();
    },

    setFilterText: (text: string) => {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === state.activeTabId ? { ...t, filterText: text } : t,
        ),
      }));
    },

    togglePreview: () => {
      set((state) => ({ previewOpen: !state.previewOpen }));
      scheduleSessionSave();
    },

    setSidebarWidth: (w: number) => {
      set({ sidebarWidth: Math.max(170, Math.min(420, w)) });
      scheduleSessionSave();
    },

    setPreviewWidth: (w: number) => {
      set({ previewWidth: Math.max(200, Math.min(560, w)) });
      scheduleSessionSave();
    },

    setSelection: (paths, anchor, focused) => {
      set((state) => ({
        tabs: state.tabs.map((t) => {
          if (t.id !== state.activeTabId) return t;
          return {
            ...t,
            selectedPaths: paths,
            anchorPath: anchor !== undefined ? anchor : t.anchorPath,
            focusedPath: focused !== undefined ? focused : t.focusedPath,
          };
        }),
      }));
    },

    clearSelection: () => {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === state.activeTabId
            ? { ...t, selectedPaths: [], anchorPath: null, focusedPath: null }
            : t,
        ),
      }));
    },

    startRename: (targetPath: string) => {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === state.activeTabId ? { ...t, renamingPath: targetPath } : t,
        ),
      }));
    },

    cancelRename: () => {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === state.activeTabId ? { ...t, renamingPath: null } : t,
        ),
      }));
    },

    commitRename: async (oldPath: string, newName: string) => {
      const s = get();
      s.cancelRename();
      const trimmed = newName.trim();
      if (!trimmed || trimmed === getBaseName(oldPath)) return;
      const res = await window.api.rename(oldPath, trimmed);
      if (res.error) {
        s.showToast(res.error, 'error');
        return;
      }
      if (res.newPath) {
        s.pushUndo({
          type: 'rename',
          description: `Rename to ${trimmed}`,
          items: [{ from: oldPath, to: res.newPath }],
        });
        await s.refreshTab();
        s.setSelection([res.newPath], res.newPath, res.newPath);
      }
    },

    addPin: async (dirPath: string) => {
      const pins = await window.api.addPin(dirPath);
      const frequent = await window.api.getFrequent();
      set({ pins, frequent });
    },

    removePin: async (dirPath: string) => {
      const pins = await window.api.removePin(dirPath);
      const frequent = await window.api.getFrequent();
      set({ pins, frequent });
    },

    reorderPins: async (paths: string[]) => {
      const pins = await window.api.reorderPins(paths);
      set({ pins });
    },

    removeFrequent: async (dirPath: string) => {
      await window.api.removeFrequent(dirPath);
      const frequent = await window.api.getFrequent();
      set({ frequent });
    },

    setCutPaths: (paths: string[]) => set({ cutPaths: paths }),

    pushUndo: (action: UndoAction) =>
      set((state) => ({ undoStack: [...state.undoStack.slice(-19), action] })),

    performUndo: async () => {
      const s = get();
      if (s.undoStack.length === 0) return;
      const last = s.undoStack[s.undoStack.length - 1];
      const res = await window.api.undoAction(last);
      if (res.error) {
        s.showToast(`Undo failed: ${res.error}`, 'error');
        return;
      }
      set((state) => ({ undoStack: state.undoStack.slice(0, -1) }));
      s.showToast(`Undid: ${last.description}`);
      await s.refreshTab();
    },

    setConfirmDeletePaths: (paths) => set({ confirmDeletePaths: paths }),

    setContextMenu: (menu) => set({ contextMenu: menu }),

    showToast: (message: string, type: 'info' | 'error' = 'info') => {
      const id = ++toastSeq;
      set({ toast: { id, message, type } });
      setTimeout(() => {
        if (get().toast?.id === id) {
          set({ toast: null });
        }
      }, 3500);
    },

    applySizeUpdates: (updates: FolderSizeProgress[]) => {
      set((state) => {
        const next = { ...state.folderSizes };
        for (const u of updates) {
          next[u.path.toLowerCase()] = u;
        }
        return { folderSizes: next };
      });
    },

    handleDirChanged: (dirPath: string) => {
      const normLower = normalizeWindowsPath(dirPath).toLowerCase();
      const s = get();
      for (const tab of s.tabs) {
        if (tab.path.toLowerCase() === normLower) {
          void loadTabDir(tab.id, tab.path);
        }
      }
    },

    handleOpProgress: (progress: FileOpProgress) => {
      set((state) => {
        const exists = state.activeOps.some((o) => o.id === progress.id);
        const nextOps = exists
          ? state.activeOps.map((o) => (o.id === progress.id ? progress : o))
          : [...state.activeOps, progress];
        return { activeOps: nextOps };
      });
      if (progress.done) {
        if (progress.error) {
          get().showToast(progress.error, 'error');
        }
        setTimeout(() => {
          set((state) => ({
            activeOps: state.activeOps.filter((o) => o.id !== progress.id),
          }));
        }, 1800);
        void get().refreshTab();
      }
    },

    setConflictPrompt: (prompt) => set({ conflictPrompt: prompt }),

    openSettings: async () => {
      set({ settingsOpen: true, contextMenu: null });
      const [settings, explorerIntegration] = await Promise.all([
        window.api.getSettings(),
        window.api.getExplorerStatus(),
      ]);
      set({ settings, explorerIntegration });
    },

    closeSettings: () => set({ settingsOpen: false }),

    toggleSettings: async () => {
      if (get().settingsOpen) {
        get().closeSettings();
      } else {
        await get().openSettings();
      }
    },

    refreshExplorerStatus: async () => {
      const explorerIntegration = await window.api.getExplorerStatus();
      set({ explorerIntegration });
    },

    setExplorerEnabled: async (enabled: boolean) => {
      set({ explorerBusy: true });
      try {
        const result = await window.api.setExplorerEnabled(enabled);
        const settings = await window.api.getSettings();
        set({ explorerIntegration: result, settings });
        if (result.error) {
          get().showToast(result.error, 'error');
        } else if (enabled && result.status === 'enabled') {
          get().showToast('Win + E now opens File Manager');
        } else if (enabled && result.status === 'pending-restart') {
          get().showToast('Restart Windows Explorer to activate Win + E');
        } else if (!enabled && result.status === 'disabled') {
          get().showToast(
            result.needsExplorerRestart
              ? 'Restart Windows Explorer to restore Win + E'
              : 'Restored Windows Explorer for Win + E',
          );
        }
      } finally {
        set({ explorerBusy: false });
      }
    },

    restartExplorer: async () => {
      set({ explorerBusy: true });
      try {
        const result = await window.api.restartExplorer();
        set({ explorerIntegration: result });
        if (result.error) {
          get().showToast(result.error, 'error');
        } else if (result.status === 'enabled') {
          get().showToast(
            'Windows Explorer restarted — Win + E now opens File Manager',
          );
        } else if (result.status === 'disabled') {
          get().showToast(
            'Windows Explorer restarted — Win + E restored to Windows Explorer',
          );
        } else if (result.status === 'pending-restart') {
          get().showToast(
            'Win + E is still held by another app or Windows Explorer',
            'error',
          );
        }
      } finally {
        set({ explorerBusy: false });
      }
    },

    handleOpenRequest: async (request: OpenRequest) => {
      set({ settingsOpen: false });
      await get().createTab(request.path);
    },
  };
});
