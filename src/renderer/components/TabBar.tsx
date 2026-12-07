import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { THIS_PC_PATH, getBaseName } from '../../shared/format';
import { useFileManagerStore } from '../store/useFileManagerStore';
import { LocationIcon } from './ObjectIcon';

export const TabBar: React.FC = () => {
  const tabs = useFileManagerStore((s) => s.tabs);
  const activeTabId = useFileManagerStore((s) => s.activeTabId);
  const setActiveTab = useFileManagerStore((s) => s.setActiveTab);
  const createTab = useFileManagerStore((s) => s.createTab);
  const closeTab = useFileManagerStore((s) => s.closeTab);
  const reorderTabs = useFileManagerStore((s) => s.reorderTabs);
  const showToast = useFileManagerStore((s) => s.showToast);

  const [dragTabId, setDragTabId] = useState<string | null>(null);
  const [overTabId, setOverTabId] = useState<string | null>(null);

  const handleDropOnTab = async (
    e: React.DragEvent,
    targetTabId: string,
    targetPath: string,
  ) => {
    e.preventDefault();
    setOverTabId(null);

    if (dragTabId && dragTabId !== targetTabId) {
      reorderTabs(dragTabId, targetTabId);
      setDragTabId(null);
      return;
    }

    // Drop files onto a tab to move/copy them to that tab's directory
    if (targetPath === THIS_PC_PATH) return;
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
        targetPath.slice(0, 2).toLowerCase();
      const mode = e.ctrlKey || !sameDrive ? 'copy' : 'move';
      const res = await window.api.transferFiles(paths, targetPath, mode);
      if (res.error) showToast(res.error, 'error');
    }
  };

  return (
    <div className="tabbar">
      {tabs.map((tab) => {
        const isActive = tab.id === activeTabId;
        const title = getBaseName(tab.path);
        const isThisPc = tab.path === THIS_PC_PATH;

        return (
          <div
            key={tab.id}
            className={`tab ${isActive ? 'active' : ''} ${overTabId === tab.id ? 'drag-over' : ''}`}
            draggable
            title={isThisPc ? 'This PC' : tab.path}
            onClick={() => setActiveTab(tab.id)}
            onMouseDown={(e) => {
              if (e.button === 1) {
                e.preventDefault();
                closeTab(tab.id);
              }
            }}
            onDragStart={() => setDragTabId(tab.id)}
            onDragEnd={() => {
              setDragTabId(null);
              setOverTabId(null);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setOverTabId(tab.id);
            }}
            onDragLeave={() => {
              if (overTabId === tab.id) setOverTabId(null);
            }}
            onDrop={(e) => void handleDropOnTab(e, tab.id, tab.path)}
          >
            <span style={{ flexShrink: 0, display: 'inline-flex' }}>
              <LocationIcon path={tab.path} size={15} />
            </span>
            <span className="tab-title">{title}</span>
            {tabs.length > 1 && (
              <button
                type="button"
                className="tab-close"
                title="Close tab (Ctrl+W)"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tab.id);
                }}
              >
                <X size={12} />
              </button>
            )}
          </div>
        );
      })}
      <button
        type="button"
        className="tab-add"
        title="New tab (Ctrl+T)"
        onClick={() => void createTab()}
      >
        <Plus size={15} />
      </button>
    </div>
  );
};
