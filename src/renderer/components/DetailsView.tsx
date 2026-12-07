import React, { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CornerUpRight,
  Loader2,
  Lock,
} from 'lucide-react';
import { formatBytes, formatDate, formatExactBytes } from '../../shared/format';
import type {
  FileEntry,
  FolderSizeProgress,
  SortField,
} from '../../shared/types';
import {
  useFileManagerStore,
  type TabState,
} from '../store/useFileManagerStore';
import { InlineRenameInput } from './InlineRenameInput';
import { ObjectIcon } from './ObjectIcon';

interface DetailsViewProps {
  tab: TabState;
  entries: FileEntry[];
  onOpenEntry: (entry: FileEntry) => void;
  onDropFiles: (paths: string[], destDir: string, copy: boolean) => void;
}

const ROW_HEIGHT = 28;

interface RowProps {
  entry: FileEntry;
  top: number;
  selected: boolean;
  focused: boolean;
  isCut: boolean;
  isRenaming: boolean;
  isDragOver: boolean;
  folderSize?: FolderSizeProgress;
  colWidths: {
    name: number;
    size: number;
    type: number;
    modified: number;
    created: number;
  };
  onClick: (e: React.MouseEvent) => void;
  onDoubleClick: () => void;
  onMiddleClick: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onCommitRename: (newName: string) => void;
  onCancelRename: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
}

const DetailsRow: React.FC<RowProps> = React.memo(
  ({
    entry,
    top,
    selected,
    focused,
    isCut,
    isRenaming,
    isDragOver,
    folderSize,
    colWidths,
    onClick,
    onDoubleClick,
    onMiddleClick,
    onContextMenu,
    onCommitRename,
    onCancelRename,
    onDragStart,
    onDragOver,
    onDragLeave,
    onDrop,
  }) => {
    const renderSize = () => {
      if (!entry.isDirectory) {
        return (
          <span title={formatExactBytes(entry.size)}>
            {formatBytes(entry.size)}
          </span>
        );
      }
      if (entry.isReparsePoint) {
        return <span className="size-stale">—</span>;
      }
      if (!folderSize) {
        return (
          <span className="size-cell-content size-stale" title="Calculating...">
            <Loader2 size={12} className="spin" />
          </span>
        );
      }
      const tooltip = `${formatExactBytes(folderSize.bytes)} · ${folderSize.files.toLocaleString()} files, ${folderSize.dirs.toLocaleString()} folders${
        folderSize.accessDeniedCount > 0
          ? ` (${folderSize.accessDeniedCount} inaccessible)`
          : ''
      }`;
      return (
        <span
          className={`size-cell-content ${folderSize.stale ? 'size-stale' : ''}`}
          title={tooltip}
        >
          {!folderSize.done && <Loader2 size={11} className="spin" />}
          {folderSize.accessDeniedCount > 0 && (
            <AlertTriangle
              size={12}
              style={{ color: 'var(--warning)', flexShrink: 0 }}
            />
          )}
          <span>{formatBytes(folderSize.bytes)}</span>
        </span>
      );
    };

    const rowClasses = [
      'details-row',
      selected ? 'selected' : '',
      focused ? 'focused' : '',
      entry.isHidden ? 'hidden-entry' : '',
      isCut ? 'cut-entry' : '',
      isDragOver ? 'drag-over' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        className={rowClasses}
        style={{
          height: ROW_HEIGHT,
          transform: `translateY(${top}px)`,
        }}
        draggable={!isRenaming}
        onClick={onClick}
        onDoubleClick={onDoubleClick}
        onMouseDown={(e) => {
          if (e.button === 1) {
            e.preventDefault();
            onMiddleClick();
          }
        }}
        onContextMenu={onContextMenu}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        <div
          className="details-cell"
          style={{ flex: `1 1 ${colWidths.name}px`, minWidth: 160 }}
          title={entry.name}
        >
          <span className="entry-icon-wrap">
            <ObjectIcon
              path={entry.path}
              isDirectory={entry.isDirectory}
              extension={entry.extension}
              isAccessDenied={entry.isAccessDenied}
              size={18}
            />
            {entry.isReparsePoint && (
              <span className="symlink-badge" title="Link / Junction">
                <CornerUpRight size={9} />
              </span>
            )}
          </span>
          {isRenaming ? (
            <InlineRenameInput
              initialName={entry.name}
              isDirectory={entry.isDirectory}
              onCommit={onCommitRename}
              onCancel={onCancelRename}
            />
          ) : (
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {entry.name}
            </span>
          )}
        </div>

        <div
          className="details-cell align-right"
          style={{ width: colWidths.size, flexShrink: 0 }}
        >
          {renderSize()}
        </div>

        <div
          className="details-cell muted"
          style={{ width: colWidths.type, flexShrink: 0 }}
        >
          {entry.typeLabel}
        </div>

        <div
          className="details-cell muted"
          style={{ width: colWidths.modified, flexShrink: 0 }}
        >
          {formatDate(entry.modifiedAt)}
        </div>

        <div
          className="details-cell muted"
          style={{ width: colWidths.created, flexShrink: 0 }}
        >
          {formatDate(entry.createdAt)}
        </div>
      </div>
    );
  },
);

export const DetailsView: React.FC<DetailsViewProps> = ({
  tab,
  entries,
  onOpenEntry,
  onDropFiles,
}) => {
  const folderSizes = useFileManagerStore((s) => s.folderSizes);
  const cutPaths = useFileManagerStore((s) => s.cutPaths);
  const setSort = useFileManagerStore((s) => s.setSort);
  const setSelection = useFileManagerStore((s) => s.setSelection);
  const clearSelection = useFileManagerStore((s) => s.clearSelection);
  const createTab = useFileManagerStore((s) => s.createTab);
  const commitRename = useFileManagerStore((s) => s.commitRename);
  const cancelRename = useFileManagerStore((s) => s.cancelRename);
  const setContextMenu = useFileManagerStore((s) => s.setContextMenu);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [dragOverPath, setDragOverPath] = useState<string | null>(null);
  const [colWidths, setColWidths] = useState({
    name: 340,
    size: 115,
    type: 130,
    modified: 145,
    created: 145,
  });

  const selectedSet = useMemo(
    () => new Set(tab.selectedPaths.map((p) => p.toLowerCase())),
    [tab.selectedPaths],
  );
  const cutSet = useMemo(
    () => new Set(cutPaths.map((p) => p.toLowerCase())),
    [cutPaths],
  );

  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 15,
  });

  const startColResize = (e: React.MouseEvent, col: keyof typeof colWidths) => {
    e.stopPropagation();
    const startX = e.clientX;
    const startW = colWidths[col];
    const onMove = (ev: MouseEvent) => {
      const next = Math.max(70, startW + (ev.clientX - startX));
      setColWidths((prev) => ({ ...prev, [col]: next }));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleRowClick = (
    e: React.MouseEvent,
    entry: FileEntry,
    idx: number,
  ) => {
    e.stopPropagation();
    setContextMenu(null);
    const key = entry.path.toLowerCase();

    if (e.shiftKey && tab.anchorPath) {
      const anchorIdx = entries.findIndex(
        (it) => it.path.toLowerCase() === tab.anchorPath!.toLowerCase(),
      );
      if (anchorIdx >= 0) {
        const [lo, hi] = anchorIdx < idx ? [anchorIdx, idx] : [idx, anchorIdx];
        const range = entries.slice(lo, hi + 1).map((it) => it.path);
        setSelection(range, tab.anchorPath, entry.path);
        return;
      }
    }

    if (e.ctrlKey || e.metaKey) {
      const next = selectedSet.has(key)
        ? tab.selectedPaths.filter((p) => p.toLowerCase() !== key)
        : [...tab.selectedPaths, entry.path];
      setSelection(next, entry.path, entry.path);
      return;
    }

    setSelection([entry.path], entry.path, entry.path);
  };

  const handleRowDragStart = (e: React.DragEvent, entry: FileEntry) => {
    const key = entry.path.toLowerCase();
    const paths = selectedSet.has(key) ? tab.selectedPaths : [entry.path];
    e.dataTransfer.setData('application/x-fm-paths', JSON.stringify(paths));
    e.dataTransfer.effectAllowed = 'copyMove';
    // Also initiate native OS drag if Shift+Alt isn't blocking; wait:
    // Calling Electron startDrag inside HTML5 dragstart cancels HTML5 drop inside the same window.
    // So we use internal HTML5 drag inside the app, and trigger OS drag when Alt is held or via context/drag-out!
    if (e.altKey) {
      e.preventDefault();
      window.api.startDrag(paths);
    }
  };

  const extractDroppedPaths = (e: React.DragEvent): string[] => {
    const raw = e.dataTransfer.getData('application/x-fm-paths');
    if (raw) {
      try {
        return JSON.parse(raw) as string[];
      } catch {
        return [];
      }
    }
    if (e.dataTransfer.files.length > 0) {
      return Array.from(e.dataTransfer.files)
        .map((f) => window.api.getPathForFile(f))
        .filter(Boolean);
    }
    return [];
  };

  const renderSortArrow = (field: SortField) => {
    if (tab.sortField !== field) return null;
    return tab.sortDirection === 'asc' ? (
      <ArrowUp size={12} />
    ) : (
      <ArrowDown size={12} />
    );
  };

  return (
    <>
      <div className="details-header">
        <div
          className="details-col-hdr"
          style={{ flex: `1 1 ${colWidths.name}px`, minWidth: 160 }}
          onClick={() => setSort('name')}
        >
          <span>Name</span>
          {renderSortArrow('name')}
        </div>

        <div
          className="details-col-hdr align-right"
          style={{ width: colWidths.size, flexShrink: 0 }}
          onClick={() => setSort('size')}
        >
          {renderSortArrow('size')}
          <span>Size</span>
          <div
            className="col-resizer"
            onMouseDown={(e) => startColResize(e, 'size')}
          />
        </div>

        <div
          className="details-col-hdr"
          style={{ width: colWidths.type, flexShrink: 0 }}
          onClick={() => setSort('type')}
        >
          <span>Type</span>
          {renderSortArrow('type')}
          <div
            className="col-resizer"
            onMouseDown={(e) => startColResize(e, 'type')}
          />
        </div>

        <div
          className="details-col-hdr"
          style={{ width: colWidths.modified, flexShrink: 0 }}
          onClick={() => setSort('modifiedAt')}
        >
          <span>Date modified</span>
          {renderSortArrow('modifiedAt')}
          <div
            className="col-resizer"
            onMouseDown={(e) => startColResize(e, 'modified')}
          />
        </div>

        <div
          className="details-col-hdr"
          style={{
            width: colWidths.created,
            flexShrink: 0,
            borderRight: 'none',
          }}
          onClick={() => setSort('createdAt')}
        >
          <span>Date created</span>
          {renderSortArrow('createdAt')}
        </div>
      </div>

      <div
        ref={scrollRef}
        className="file-scroll-area"
        tabIndex={0}
        onClick={() => {
          clearSelection();
          setContextMenu(null);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setContextMenu({
            x: e.clientX,
            y: e.clientY,
            targetPaths: [tab.path],
            isBackground: true,
          });
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = e.ctrlKey ? 'copy' : 'move';
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragOverPath(null);
          const paths = extractDroppedPaths(e);
          if (paths.length > 0) {
            const sameDrive =
              paths[0].slice(0, 2).toLowerCase() ===
              tab.path.slice(0, 2).toLowerCase();
            onDropFiles(paths, tab.path, e.ctrlKey || !sameDrive);
          }
        }}
      >
        {tab.error ? (
          <div className="empty-state">
            <Lock size={28} />
            <div>{tab.error}</div>
          </div>
        ) : entries.length === 0 && !tab.loading ? (
          <div className="empty-state">
            {tab.filterText ? 'No matching items' : 'This folder is empty'}
          </div>
        ) : (
          <div
            style={{
              height: virtualizer.getTotalSize(),
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualizer.getVirtualItems().map((vRow) => {
              const entry = entries[vRow.index];
              const key = entry.path.toLowerCase();
              return (
                <DetailsRow
                  key={entry.path}
                  entry={entry}
                  top={vRow.start}
                  selected={selectedSet.has(key)}
                  focused={tab.focusedPath?.toLowerCase() === key}
                  isCut={cutSet.has(key)}
                  isRenaming={tab.renamingPath?.toLowerCase() === key}
                  isDragOver={dragOverPath === key}
                  folderSize={entry.isDirectory ? folderSizes[key] : undefined}
                  colWidths={colWidths}
                  onClick={(e) => handleRowClick(e, entry, vRow.index)}
                  onDoubleClick={() => onOpenEntry(entry)}
                  onMiddleClick={() => {
                    if (entry.isDirectory) void createTab(entry.path);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const targets = selectedSet.has(key)
                      ? tab.selectedPaths
                      : [entry.path];
                    if (!selectedSet.has(key)) {
                      setSelection([entry.path], entry.path, entry.path);
                    }
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      targetPaths: targets,
                      isBackground: false,
                    });
                  }}
                  onCommitRename={(newName) =>
                    void commitRename(entry.path, newName)
                  }
                  onCancelRename={cancelRename}
                  onDragStart={(e) => handleRowDragStart(e, entry)}
                  onDragOver={(e) => {
                    if (!entry.isDirectory) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setDragOverPath(key);
                  }}
                  onDragLeave={() => {
                    if (dragOverPath === key) setDragOverPath(null);
                  }}
                  onDrop={(e) => {
                    if (!entry.isDirectory) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setDragOverPath(null);
                    const paths = extractDroppedPaths(e);
                    if (paths.length > 0) {
                      const sameDrive =
                        paths[0].slice(0, 2).toLowerCase() ===
                        entry.path.slice(0, 2).toLowerCase();
                      onDropFiles(paths, entry.path, e.ctrlKey || !sameDrive);
                    }
                  }}
                />
              );
            })}
          </div>
        )}
      </div>
    </>
  );
};
