import React, { useState } from 'react';
import { Pin, PinOff, X } from 'lucide-react';
import { THIS_PC_PATH, formatBytes } from '../../shared/format';
import { useFileManagerStore } from '../store/useFileManagerStore';
import { DriveIcon, LocationIcon, ThisPcIcon } from './ObjectIcon';

export const Sidebar: React.FC = () => {
  const sidebarWidth = useFileManagerStore((s) => s.sidebarWidth);
  const pins = useFileManagerStore((s) => s.pins);
  const frequent = useFileManagerStore((s) => s.frequent);
  const drives = useFileManagerStore((s) => s.drives);
  const tabs = useFileManagerStore((s) => s.tabs);
  const activeTabId = useFileManagerStore((s) => s.activeTabId);
  const navigate = useFileManagerStore((s) => s.navigate);
  const createTab = useFileManagerStore((s) => s.createTab);
  const addPin = useFileManagerStore((s) => s.addPin);
  const removePin = useFileManagerStore((s) => s.removePin);
  const reorderPins = useFileManagerStore((s) => s.reorderPins);
  const removeFrequent = useFileManagerStore((s) => s.removeFrequent);
  const showToast = useFileManagerStore((s) => s.showToast);

  const activePath =
    tabs.find((t) => t.id === activeTabId)?.path.toLowerCase() ?? '';

  const [dragPinPath, setDragPinPath] = useState<string | null>(null);
  const [overTarget, setOverTarget] = useState<string | null>(null);

  const handleDropOnFolder = async (e: React.DragEvent, destPath: string) => {
    e.preventDefault();
    setOverTarget(null);

    // Reordering pins
    if (dragPinPath) {
      const fromIdx = pins.findIndex(
        (p) => p.path.toLowerCase() === dragPinPath.toLowerCase(),
      );
      const toIdx = pins.findIndex(
        (p) => p.path.toLowerCase() === destPath.toLowerCase(),
      );
      if (fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
        const list = pins.map((p) => p.path);
        const [moved] = list.splice(fromIdx, 1);
        list.splice(toIdx, 0, moved);
        await reorderPins(list);
      }
      setDragPinPath(null);
      return;
    }

    const rawInternal = e.dataTransfer.getData('application/x-fm-paths');
    let paths: string[] = [];
    if (rawInternal) {
      try {
        paths = JSON.parse(rawInternal) as string[];
      } catch {
        paths = [];
      }
    } else if (e.dataTransfer.files.length > 0) {
      paths = Array.from(e.dataTransfer.files)
        .map((f) => window.api.getPathForFile(f))
        .filter(Boolean);
    }

    if (paths.length > 0) {
      const sameDrive =
        paths[0].slice(0, 2).toLowerCase() ===
        destPath.slice(0, 2).toLowerCase();
      const mode = e.ctrlKey || !sameDrive ? 'copy' : 'move';
      const res = await window.api.transferFiles(paths, destPath, mode);
      if (res.error) showToast(res.error, 'error');
    }
  };

  const handleDropOnPinnedSection = async (e: React.DragEvent) => {
    e.preventDefault();
    setOverTarget(null);
    if (dragPinPath) return;
    const rawInternal = e.dataTransfer.getData('application/x-fm-paths');
    if (rawInternal) {
      try {
        const paths = JSON.parse(rawInternal) as string[];
        for (const p of paths) {
          const resolved = await window.api.resolvePath(p);
          if (resolved.exists && resolved.isDirectory) {
            await addPin(resolved.path);
          }
        }
      } catch {
        // Ignore
      }
    }
  };

  return (
    <aside className="sidebar" style={{ width: sidebarWidth }}>
      {/* Pinned */}
      <div
        className="sidebar-section"
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragPinPath) setOverTarget('__PIN_DROP__');
        }}
        onDragLeave={() => {
          if (overTarget === '__PIN_DROP__') setOverTarget(null);
        }}
        onDrop={(e) => void handleDropOnPinnedSection(e)}
      >
        <div className="sidebar-heading">Pinned</div>
        {pins.length === 0 && (
          <div
            style={{
              padding: '4px 8px',
              fontSize: 12,
              color: 'var(--text-muted)',
            }}
          >
            Drag folders here to pin
          </div>
        )}
        {pins.map((item) => {
          const isActive = activePath === item.path.toLowerCase();
          return (
            <div
              key={item.path}
              className={`sidebar-item ${isActive ? 'active' : ''} ${overTarget === item.path ? 'drag-over' : ''}`}
              title={item.path}
              draggable
              onClick={() => void navigate(item.path)}
              onMouseDown={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  void createTab(item.path);
                }
              }}
              onDragStart={() => setDragPinPath(item.path)}
              onDragEnd={() => {
                setDragPinPath(null);
                setOverTarget(null);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setOverTarget(item.path);
              }}
              onDragLeave={() => {
                if (overTarget === item.path) setOverTarget(null);
              }}
              onDrop={(e) => {
                e.stopPropagation();
                void handleDropOnFolder(e, item.path);
              }}
            >
              <span style={{ flexShrink: 0, display: 'inline-flex' }}>
                <LocationIcon path={item.path} size={16} />
              </span>
              <span className="sidebar-item-label">{item.name}</span>
              <button
                type="button"
                className="sidebar-item-action"
                title="Unpin"
                onClick={(e) => {
                  e.stopPropagation();
                  void removePin(item.path);
                }}
              >
                <PinOff size={12} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Frequent (Frecency) */}
      <div className="sidebar-section">
        <div className="sidebar-heading">Frequent</div>
        {frequent.length === 0 && (
          <div
            style={{
              padding: '4px 8px',
              fontSize: 12,
              color: 'var(--text-muted)',
            }}
          >
            Folders you visit appear here
          </div>
        )}
        {frequent.map((item) => {
          const isActive = activePath === item.path.toLowerCase();
          return (
            <div
              key={item.path}
              className={`sidebar-item ${isActive ? 'active' : ''} ${overTarget === item.path ? 'drag-over' : ''}`}
              title={`${item.path} (${item.visitCount} visits)`}
              onClick={() => void navigate(item.path)}
              onMouseDown={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  void createTab(item.path);
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setOverTarget(item.path);
              }}
              onDragLeave={() => {
                if (overTarget === item.path) setOverTarget(null);
              }}
              onDrop={(e) => void handleDropOnFolder(e, item.path)}
            >
              <span style={{ flexShrink: 0, display: 'inline-flex' }}>
                <LocationIcon path={item.path} size={16} />
              </span>
              <span className="sidebar-item-label">{item.name}</span>
              <button
                type="button"
                className="sidebar-item-action"
                title="Pin folder"
                onClick={(e) => {
                  e.stopPropagation();
                  void addPin(item.path);
                }}
              >
                <Pin size={12} />
              </button>
              <button
                type="button"
                className="sidebar-item-action"
                title="Remove from list"
                onClick={(e) => {
                  e.stopPropagation();
                  void removeFrequent(item.path);
                }}
              >
                <X size={12} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Drives */}
      <div className="sidebar-section">
        <div className="sidebar-heading">Drives</div>
        <div
          className={`sidebar-item ${activePath === THIS_PC_PATH.toLowerCase() ? 'active' : ''}`}
          onClick={() => void navigate(THIS_PC_PATH)}
        >
          <span style={{ flexShrink: 0, display: 'inline-flex' }}>
            <ThisPcIcon size={16} />
          </span>
          <span className="sidebar-item-label">This PC</span>
        </div>

        {drives.map((d) => {
          const pct = d.totalBytes > 0 ? (d.usedBytes / d.totalBytes) * 100 : 0;
          const isActive = activePath === d.path.toLowerCase();
          return (
            <div
              key={d.path}
              className={`drive-item ${isActive ? 'active' : ''} ${overTarget === d.path ? 'drag-over' : ''}`}
              title={`${d.label} (${d.letter}:) — ${formatBytes(d.freeBytes)} free of ${formatBytes(d.totalBytes)}`}
              onClick={() => void navigate(d.path)}
              onMouseDown={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  void createTab(d.path);
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setOverTarget(d.path);
              }}
              onDragLeave={() => {
                if (overTarget === d.path) setOverTarget(null);
              }}
              onDrop={(e) => void handleDropOnFolder(e, d.path)}
            >
              <div className="drive-item-top">
                <span style={{ flexShrink: 0, display: 'inline-flex' }}>
                  <DriveIcon size={16} isOsDrive={d.letter === 'C'} />
                </span>
                <span className="sidebar-item-label">
                  {d.label} ({d.letter}:)
                </span>
              </div>
              {d.totalBytes > 0 && (
                <>
                  <div className="drive-bar">
                    <div
                      className={`drive-bar-fill ${pct >= 90 ? 'high' : ''}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="drive-meta">
                    {formatBytes(d.freeBytes)} free of{' '}
                    {formatBytes(d.totalBytes)}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
