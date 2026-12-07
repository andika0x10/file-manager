import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Lock } from 'lucide-react';
import { formatBytes } from '../../shared/format';
import type { FileEntry, FolderSizeProgress } from '../../shared/types';
import { useThumbnail } from '../hooks/useFileIcon';
import {
  useFileManagerStore,
  type TabState,
} from '../store/useFileManagerStore';
import { InlineRenameInput } from './InlineRenameInput';
import { ObjectIcon } from './ObjectIcon';

interface GridViewProps {
  tab: TabState;
  entries: FileEntry[];
  onOpenEntry: (entry: FileEntry) => void;
  onDropFiles: (paths: string[], destDir: string, copy: boolean) => void;
}

interface TileProps {
  entry: FileEntry;
  tileWidth: number;
  thumbSize: number;
  selected: boolean;
  isCut: boolean;
  isRenaming: boolean;
  isDragOver: boolean;
  folderSize?: FolderSizeProgress;
  onClick: (e: React.MouseEvent) => void;
  onDoubleClick: () => void;
  onMiddleClick: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onCommitRename: (name: string) => void;
  onCancelRename: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
}

const GridTile: React.FC<TileProps> = React.memo(
  ({
    entry,
    tileWidth,
    thumbSize,
    selected,
    isCut,
    isRenaming,
    isDragOver,
    folderSize,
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
    const thumb = useThumbnail(
      entry.path,
      entry.extension,
      !entry.isDirectory,
      thumbSize,
    );

    const sizeLabel = entry.isDirectory
      ? folderSize
        ? formatBytes(folderSize.bytes)
        : ''
      : formatBytes(entry.size);

    const classes = [
      'grid-tile',
      selected ? 'selected' : '',
      entry.isHidden ? 'hidden-entry' : '',
      isCut ? 'cut-entry' : '',
      isDragOver ? 'drag-over' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        className={classes}
        style={{ width: tileWidth, flexShrink: 0 }}
        title={entry.name}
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
          className="grid-thumb-box"
          style={{ width: thumbSize, height: thumbSize }}
        >
          {thumb ? (
            <img
              src={thumb}
              alt=""
              className="grid-thumb-img"
              draggable={false}
            />
          ) : (
            <ObjectIcon
              path={entry.path}
              isDirectory={entry.isDirectory}
              extension={entry.extension}
              isAccessDenied={entry.isAccessDenied}
              size={Math.min(52, thumbSize)}
            />
          )}
        </div>
        {isRenaming ? (
          <InlineRenameInput
            initialName={entry.name}
            isDirectory={entry.isDirectory}
            onCommit={onCommitRename}
            onCancel={onCancelRename}
          />
        ) : (
          <div className="grid-name">{entry.name}</div>
        )}
        {sizeLabel && <div className="grid-size-sub">{sizeLabel}</div>}
      </div>
    );
  },
);

export const GridView: React.FC<GridViewProps> = ({
  tab,
  entries,
  onOpenEntry,
  onDropFiles,
}) => {
  const folderSizes = useFileManagerStore((s) => s.folderSizes);
  const cutPaths = useFileManagerStore((s) => s.cutPaths);
  const setSelection = useFileManagerStore((s) => s.setSelection);
  const clearSelection = useFileManagerStore((s) => s.clearSelection);
  const createTab = useFileManagerStore((s) => s.createTab);
  const commitRename = useFileManagerStore((s) => s.commitRename);
  const cancelRename = useFileManagerStore((s) => s.cancelRename);
  const setContextMenu = useFileManagerStore((s) => s.setContextMenu);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(800);
  const [dragOverPath, setDragOverPath] = useState<string | null>(null);

  const tileWidth = tab.gridSize === 'large' ? 148 : 112;
  const thumbSize = tab.gridSize === 'large' ? 104 : 68;
  const rowHeight = tab.gridSize === 'large' ? 176 : 136;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver((items) => {
      const w = items[0]?.contentRect.width;
      if (w) setContainerWidth(w);
    });
    ro.observe(el);
    setContainerWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const columns = Math.max(
    1,
    Math.floor((containerWidth - 24) / (tileWidth + 8)),
  );
  const rowCount = Math.ceil(entries.length / columns);

  const selectedSet = useMemo(
    () => new Set(tab.selectedPaths.map((p) => p.toLowerCase())),
    [tab.selectedPaths],
  );
  const cutSet = useMemo(
    () => new Set(cutPaths.map((p) => p.toLowerCase())),
    [cutPaths],
  );

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: 5,
  });

  const handleTileClick = (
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
        setSelection(
          entries.slice(lo, hi + 1).map((it) => it.path),
          tab.anchorPath,
          entry.path,
        );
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

  return (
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
      onDragOver={(e) => e.preventDefault()}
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
            const start = vRow.index * columns;
            const rowItems = entries.slice(start, start + columns);
            return (
              <div
                key={vRow.index}
                className="grid-row"
                style={{
                  height: rowHeight,
                  transform: `translateY(${vRow.start}px)`,
                }}
              >
                {rowItems.map((entry, offset) => {
                  const idx = start + offset;
                  const key = entry.path.toLowerCase();
                  return (
                    <GridTile
                      key={entry.path}
                      entry={entry}
                      tileWidth={tileWidth}
                      thumbSize={thumbSize}
                      selected={selectedSet.has(key)}
                      isCut={cutSet.has(key)}
                      isRenaming={tab.renamingPath?.toLowerCase() === key}
                      isDragOver={dragOverPath === key}
                      folderSize={
                        entry.isDirectory ? folderSizes[key] : undefined
                      }
                      onClick={(e) => handleTileClick(e, entry, idx)}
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
                      onCommitRename={(name) =>
                        void commitRename(entry.path, name)
                      }
                      onCancelRename={cancelRename}
                      onDragStart={(e) => {
                        const paths = selectedSet.has(key)
                          ? tab.selectedPaths
                          : [entry.path];
                        e.dataTransfer.setData(
                          'application/x-fm-paths',
                          JSON.stringify(paths),
                        );
                        e.dataTransfer.effectAllowed = 'copyMove';
                        if (e.altKey) {
                          e.preventDefault();
                          window.api.startDrag(paths);
                        }
                      }}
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
                          onDropFiles(
                            paths,
                            entry.path,
                            e.ctrlKey || !sameDrive,
                          );
                        }
                      }}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
