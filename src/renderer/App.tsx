import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { THIS_PC_PATH } from '../shared/format';
import type { FileEntry } from '../shared/types';
import { ContextMenu } from './components/ContextMenu';
import { DetailsView } from './components/DetailsView';
import { Dialogs } from './components/Dialogs';
import { GridView } from './components/GridView';
import { PreviewPane } from './components/PreviewPane';
import { ProgressPanel } from './components/ProgressPanel';
import { SettingsPage } from './components/SettingsPage';
import { Sidebar } from './components/Sidebar';
import { StatusBar } from './components/StatusBar';
import { TabBar } from './components/TabBar';
import { ThisPcView } from './components/ThisPcView';
import { Toolbar } from './components/Toolbar';
import {
  getSortedFilteredEntries,
  useFileManagerStore,
} from './store/useFileManagerStore';

export const App: React.FC = () => {
  const initialized = useFileManagerStore((s) => s.initialized);
  const tabs = useFileManagerStore((s) => s.tabs);
  const activeTabId = useFileManagerStore((s) => s.activeTabId);
  const folderSizes = useFileManagerStore((s) => s.folderSizes);
  const previewOpen = useFileManagerStore((s) => s.previewOpen);
  const settingsOpen = useFileManagerStore((s) => s.settingsOpen);
  const sidebarWidth = useFileManagerStore((s) => s.sidebarWidth);
  const previewWidth = useFileManagerStore((s) => s.previewWidth);
  const toast = useFileManagerStore((s) => s.toast);

  const init = useFileManagerStore((s) => s.init);
  const navigate = useFileManagerStore((s) => s.navigate);
  const createTab = useFileManagerStore((s) => s.createTab);
  const closeTab = useFileManagerStore((s) => s.closeTab);
  const cycleTab = useFileManagerStore((s) => s.cycleTab);
  const goBack = useFileManagerStore((s) => s.goBack);
  const goForward = useFileManagerStore((s) => s.goForward);
  const goUp = useFileManagerStore((s) => s.goUp);
  const refreshTab = useFileManagerStore((s) => s.refreshTab);
  const setViewMode = useFileManagerStore((s) => s.setViewMode);
  const togglePreview = useFileManagerStore((s) => s.togglePreview);
  const setSidebarWidth = useFileManagerStore((s) => s.setSidebarWidth);
  const setPreviewWidth = useFileManagerStore((s) => s.setPreviewWidth);
  const setSelection = useFileManagerStore((s) => s.setSelection);
  const startRename = useFileManagerStore((s) => s.startRename);
  const setCutPaths = useFileManagerStore((s) => s.setCutPaths);
  const pushUndo = useFileManagerStore((s) => s.pushUndo);
  const performUndo = useFileManagerStore((s) => s.performUndo);
  const setConfirmDeletePaths = useFileManagerStore(
    (s) => s.setConfirmDeletePaths,
  );
  const showToast = useFileManagerStore((s) => s.showToast);
  const applySizeUpdates = useFileManagerStore((s) => s.applySizeUpdates);
  const handleDirChanged = useFileManagerStore((s) => s.handleDirChanged);
  const handleOpProgress = useFileManagerStore((s) => s.handleOpProgress);
  const setConflictPrompt = useFileManagerStore((s) => s.setConflictPrompt);
  const toggleSettings = useFileManagerStore((s) => s.toggleSettings);
  const closeSettings = useFileManagerStore((s) => s.closeSettings);
  const handleOpenRequest = useFileManagerStore((s) => s.handleOpenRequest);

  const addressInputRef = useRef<HTMLInputElement | null>(null);
  const filterInputRef = useRef<HTMLInputElement | null>(null);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId),
    [tabs, activeTabId],
  );

  const sortedEntries = useMemo(
    () => (activeTab ? getSortedFilteredEntries(activeTab, folderSizes) : []),
    [activeTab, folderSizes],
  );

  const previewEntry = useMemo(() => {
    if (!activeTab || activeTab.selectedPaths.length === 0) return null;
    const target = (
      activeTab.focusedPath ??
      activeTab.selectedPaths[activeTab.selectedPaths.length - 1]
    ).toLowerCase();
    return sortedEntries.find((e) => e.path.toLowerCase() === target) ?? null;
  }, [activeTab, sortedEntries]);

  useEffect(() => {
    void init();
    const unsubSize = window.api.onSizeUpdate(applySizeUpdates);
    const unsubDir = window.api.onDirChanged(handleDirChanged);
    const unsubProgress = window.api.onOpProgress(handleOpProgress);
    const unsubConflict = window.api.onOpConflict(setConflictPrompt);
    const unsubOpenReq = window.api.onOpenRequest((req) => {
      void handleOpenRequest(req);
    });
    return () => {
      unsubSize();
      unsubDir();
      unsubProgress();
      unsubConflict();
      unsubOpenReq();
    };
  }, [
    init,
    applySizeUpdates,
    handleDirChanged,
    handleOpProgress,
    setConflictPrompt,
    handleOpenRequest,
  ]);

  const handleOpenEntry = useCallback(
    async (entry: FileEntry) => {
      if (entry.isDirectory) {
        await navigate(entry.path);
      } else {
        const res = await window.api.openPath(entry.path);
        if (res.error) showToast(res.error, 'error');
      }
    },
    [navigate, showToast],
  );

  const handleCopy = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;
      setCutPaths([]);
      await window.api.setClipboard({ mode: 'copy', paths });
      showToast(`Copied ${paths.length} item(s)`);
    },
    [setCutPaths, showToast],
  );

  const handleCut = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;
      setCutPaths(paths);
      await window.api.setClipboard({ mode: 'cut', paths });
      showToast(`Cut ${paths.length} item(s)`);
    },
    [setCutPaths, showToast],
  );

  const handlePaste = useCallback(async () => {
    if (!activeTab || activeTab.path === THIS_PC_PATH) return;
    const res = await window.api.paste(activeTab.path);
    setCutPaths([]);
    if (res.error) {
      showToast(res.error, 'error');
    } else if (res.undo) {
      pushUndo(res.undo);
    }
    await refreshTab();
  }, [activeTab, pushUndo, refreshTab, setCutPaths, showToast]);

  const handleDropFiles = useCallback(
    async (paths: string[], destDir: string, copy: boolean) => {
      if (paths.length === 0 || destDir === THIS_PC_PATH) return;
      const res = await window.api.transferFiles(
        paths,
        destDir,
        copy ? 'copy' : 'move',
      );
      if (res.error) {
        showToast(res.error, 'error');
      } else if (res.undo) {
        pushUndo(res.undo);
      }
      await refreshTab();
    },
    [pushUndo, refreshTab, showToast],
  );

  const handleTrash = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;
      const res = await window.api.trashItems(paths);
      if (res.error) {
        showToast(res.error, 'error');
        return;
      }
      await refreshTab();
    },
    [refreshTab, showToast],
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      // Settings shortcuts
      if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key === ',') {
        e.preventDefault();
        void toggleSettings();
        return;
      }
      if (settingsOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeSettings();
        }
        return;
      }

      // Tab shortcuts work everywhere
      if (
        e.ctrlKey &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === 't'
      ) {
        e.preventDefault();
        void createTab();
        return;
      }
      if (
        e.ctrlKey &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'w'
      ) {
        e.preventDefault();
        if (activeTab) closeTab(activeTab.id);
        return;
      }
      if (e.ctrlKey && e.key === 'Tab') {
        e.preventDefault();
        cycleTab(e.shiftKey ? -1 : 1);
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        filterInputRef.current?.focus();
        filterInputRef.current?.select();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        const bar = document.querySelector<HTMLElement>('.address-bar');
        bar?.click();
        return;
      }
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        void goBack();
        return;
      }
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        void goForward();
        return;
      }
      if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault();
        void goUp();
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        togglePreview();
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        void refreshTab(undefined, true);
        return;
      }
      if (e.ctrlKey && !e.altKey && e.key === '1') {
        e.preventDefault();
        setViewMode('details');
        return;
      }
      if (e.ctrlKey && !e.altKey && e.key === '2') {
        e.preventDefault();
        setViewMode('grid');
        return;
      }

      if (isEditingText || !activeTab) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        void goUp();
        return;
      }
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        if (activeTab.path !== THIS_PC_PATH) {
          void window.api.createFolder(activeTab.path).then(async (res) => {
            if (res.error) {
              showToast(res.error, 'error');
              return;
            }
            await refreshTab();
            if (res.path) {
              setSelection([res.path], res.path, res.path);
              startRename(res.path);
            }
          });
        }
        return;
      }
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        const targets =
          activeTab.selectedPaths.length > 0
            ? activeTab.selectedPaths
            : activeTab.path !== THIS_PC_PATH
              ? [activeTab.path]
              : [];
        if (targets.length > 0) {
          void window.api.copyPathsAsText(targets);
          showToast('Path copied to clipboard');
        }
        return;
      }
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelection(sortedEntries.map((it) => it.path));
        return;
      }
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        void handleCopy(activeTab.selectedPaths);
        return;
      }
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        void handleCut(activeTab.selectedPaths);
        return;
      }
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        void handlePaste();
        return;
      }
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        void performUndo();
        return;
      }
      if (e.key === 'F2' && activeTab.selectedPaths.length === 1) {
        e.preventDefault();
        startRename(activeTab.selectedPaths[0]);
        return;
      }
      if (e.altKey && e.key === 'Enter') {
        e.preventDefault();
        const targetPath =
          activeTab.selectedPaths[0] ??
          (activeTab.path !== THIS_PC_PATH ? activeTab.path : null);
        if (targetPath) void window.api.showProperties(targetPath);
        return;
      }
      if (e.key === 'Delete' && activeTab.selectedPaths.length > 0) {
        e.preventDefault();
        if (e.shiftKey) {
          setConfirmDeletePaths(activeTab.selectedPaths);
        } else {
          void handleTrash(activeTab.selectedPaths);
        }
        return;
      }
      if (e.key === 'Enter' && activeTab.selectedPaths.length === 1) {
        e.preventDefault();
        const entry = sortedEntries.find(
          (it) =>
            it.path.toLowerCase() === activeTab.selectedPaths[0].toLowerCase(),
        );
        if (entry) void handleOpenEntry(entry);
        return;
      }
      if (
        (e.key === 'ArrowDown' || e.key === 'ArrowUp') &&
        sortedEntries.length > 0
      ) {
        e.preventDefault();
        const curIdx = activeTab.focusedPath
          ? sortedEntries.findIndex(
              (it) =>
                it.path.toLowerCase() === activeTab.focusedPath!.toLowerCase(),
            )
          : -1;
        const nextIdx =
          e.key === 'ArrowDown'
            ? Math.min(sortedEntries.length - 1, curIdx + 1)
            : Math.max(0, curIdx < 0 ? 0 : curIdx - 1);
        const nextEntry = sortedEntries[nextIdx];
        if (nextEntry) {
          if (e.shiftKey && activeTab.anchorPath) {
            const anchorIdx = sortedEntries.findIndex(
              (it) =>
                it.path.toLowerCase() === activeTab.anchorPath!.toLowerCase(),
            );
            const [lo, hi] =
              anchorIdx < nextIdx ? [anchorIdx, nextIdx] : [nextIdx, anchorIdx];
            setSelection(
              sortedEntries.slice(lo, hi + 1).map((it) => it.path),
              activeTab.anchorPath,
              nextEntry.path,
            );
          } else {
            setSelection([nextEntry.path], nextEntry.path, nextEntry.path);
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    closeTab,
    createTab,
    cycleTab,
    goBack,
    goForward,
    goUp,
    handleCopy,
    handleCut,
    handleOpenEntry,
    handlePaste,
    handleTrash,
    performUndo,
    refreshTab,
    setConfirmDeletePaths,
    setSelection,
    setViewMode,
    showToast,
    sortedEntries,
    startRename,
    togglePreview,
    settingsOpen,
    toggleSettings,
    closeSettings,
  ]);

  const startSidebarResize = (e: React.MouseEvent) => {
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: MouseEvent) =>
      setSidebarWidth(startW + (ev.clientX - startX));
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startPreviewResize = (e: React.MouseEvent) => {
    const startX = e.clientX;
    const startW = previewWidth;
    const onMove = (ev: MouseEvent) =>
      setPreviewWidth(startW - (ev.clientX - startX));
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  if (!initialized) {
    return <div className="app-shell" />;
  }

  return (
    <div className="app-shell">
      <TabBar />
      <Toolbar
        addressInputRef={addressInputRef}
        filterInputRef={filterInputRef}
      />

      {settingsOpen ? (
        <SettingsPage />
      ) : (
        <>
          <div className="workspace">
            <Sidebar />
            <div className="resizer" onMouseDown={startSidebarResize} />

            <main className="content-pane">
              {!activeTab ? null : activeTab.path === THIS_PC_PATH ? (
                <ThisPcView />
              ) : activeTab.viewMode === 'details' ? (
                <DetailsView
                  tab={activeTab}
                  entries={sortedEntries}
                  onOpenEntry={(entry) => void handleOpenEntry(entry)}
                  onDropFiles={(paths, dest, copy) =>
                    void handleDropFiles(paths, dest, copy)
                  }
                />
              ) : (
                <GridView
                  tab={activeTab}
                  entries={sortedEntries}
                  onOpenEntry={(entry) => void handleOpenEntry(entry)}
                  onDropFiles={(paths, dest, copy) =>
                    void handleDropFiles(paths, dest, copy)
                  }
                />
              )}
            </main>

            {previewOpen && (
              <>
                <div className="resizer" onMouseDown={startPreviewResize} />
                <PreviewPane entry={previewEntry} />
              </>
            )}
          </div>

          <StatusBar tab={activeTab} entries={sortedEntries} />
        </>
      )}

      {activeTab && (
        <ContextMenu
          currentPath={activeTab.path}
          entries={sortedEntries}
          onCopy={(paths) => void handleCopy(paths)}
          onCut={(paths) => void handleCut(paths)}
          onPaste={() => void handlePaste()}
          onTrash={(paths) => void handleTrash(paths)}
        />
      )}

      <ProgressPanel />
      <Dialogs />

      {toast && (
        <div className={`toast ${toast.type === 'error' ? 'error' : ''}`}>
          {toast.message}
        </div>
      )}
    </div>
  );
};
