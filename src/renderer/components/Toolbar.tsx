import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  FolderPlus,
  LayoutGrid,
  List,
  PanelRight,
  RotateCw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { THIS_PC_PATH, getBreadcrumbSegments } from '../../shared/format';
import { useFileManagerStore } from '../store/useFileManagerStore';

interface ToolbarProps {
  addressInputRef: React.RefObject<HTMLInputElement | null>;
  filterInputRef: React.RefObject<HTMLInputElement | null>;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  addressInputRef,
  filterInputRef,
}) => {
  const tabs = useFileManagerStore((s) => s.tabs);
  const activeTabId = useFileManagerStore((s) => s.activeTabId);
  const previewOpen = useFileManagerStore((s) => s.previewOpen);
  const settingsOpen = useFileManagerStore((s) => s.settingsOpen);
  const navigate = useFileManagerStore((s) => s.navigate);
  const goBack = useFileManagerStore((s) => s.goBack);
  const goForward = useFileManagerStore((s) => s.goForward);
  const goUp = useFileManagerStore((s) => s.goUp);
  const refreshTab = useFileManagerStore((s) => s.refreshTab);
  const setViewMode = useFileManagerStore((s) => s.setViewMode);
  const setGridSize = useFileManagerStore((s) => s.setGridSize);
  const setFilterText = useFileManagerStore((s) => s.setFilterText);
  const togglePreview = useFileManagerStore((s) => s.togglePreview);
  const toggleSettings = useFileManagerStore((s) => s.toggleSettings);
  const showToast = useFileManagerStore((s) => s.showToast);
  const startRename = useFileManagerStore((s) => s.startRename);
  const setSelection = useFileManagerStore((s) => s.setSelection);

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const currentPath = activeTab?.path ?? THIS_PC_PATH;

  const [editingAddress, setEditingAddress] = useState(false);
  const [addressDraft, setAddressDraft] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const acTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setEditingAddress(false);
    setSuggestions([]);
  }, [currentPath, activeTabId]);

  const enterAddressEdit = () => {
    setAddressDraft(currentPath === THIS_PC_PATH ? '' : currentPath);
    setEditingAddress(true);
    setActiveSuggestion(-1);
    setTimeout(() => {
      addressInputRef.current?.focus();
      addressInputRef.current?.select();
    }, 0);
    void window.api
      .autocomplete(currentPath === THIS_PC_PATH ? '' : currentPath)
      .then(setSuggestions);
  };

  const handleAddressChange = (value: string) => {
    setAddressDraft(value);
    setActiveSuggestion(-1);
    if (acTimerRef.current) clearTimeout(acTimerRef.current);
    acTimerRef.current = setTimeout(() => {
      void window.api.autocomplete(value).then(setSuggestions);
    }, 80);
  };

  const submitAddress = async (rawValue: string) => {
    setEditingAddress(false);
    setSuggestions([]);
    const res = await window.api.resolvePath(rawValue);
    if (!res.exists) {
      showToast(`Path not found: ${rawValue}`, 'error');
      return;
    }
    if (res.isDirectory) {
      await navigate(res.path);
    } else {
      await window.api.openPath(res.path);
    }
  };

  const handleNewFolder = async () => {
    if (!activeTab || activeTab.path === THIS_PC_PATH) return;
    const res = await window.api.createFolder(activeTab.path);
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    await refreshTab();
    if (res.path) {
      setSelection([res.path], res.path, res.path);
      startRename(res.path);
    }
  };

  const canBack = (activeTab?.historyIndex ?? 0) > 0;
  const canForward =
    activeTab !== undefined &&
    activeTab.historyIndex < activeTab.history.length - 1;
  const canUp = currentPath !== THIS_PC_PATH;
  const segments = getBreadcrumbSegments(currentPath);

  return (
    <div className="toolbar">
      <button
        type="button"
        className="icon-btn"
        disabled={!canBack}
        title="Back (Alt+Left)"
        onClick={() => void goBack()}
      >
        <ArrowLeft size={16} />
      </button>
      <button
        type="button"
        className="icon-btn"
        disabled={!canForward}
        title="Forward (Alt+Right)"
        onClick={() => void goForward()}
      >
        <ArrowRight size={16} />
      </button>
      <button
        type="button"
        className="icon-btn"
        disabled={!canUp}
        title="Up (Alt+Up)"
        onClick={() => void goUp()}
      >
        <ArrowUp size={16} />
      </button>
      <button
        type="button"
        className="icon-btn"
        title="Refresh & rescan sizes (F5)"
        onClick={() => void refreshTab(undefined, true)}
      >
        <RotateCw size={15} />
      </button>

      <div className="address-wrapper">
        <div
          className="address-bar"
          onClick={(e) => {
            if (!editingAddress && e.target === e.currentTarget) {
              enterAddressEdit();
            }
          }}
        >
          {editingAddress ? (
            <input
              ref={addressInputRef}
              className="address-input"
              value={addressDraft}
              placeholder="Enter path (e.g. C:\Users or %USERPROFILE%)"
              onChange={(e) => handleAddressChange(e.target.value)}
              onBlur={() => {
                setTimeout(() => {
                  setEditingAddress(false);
                  setSuggestions([]);
                }, 150);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setEditingAddress(false);
                  setSuggestions([]);
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActiveSuggestion((i) =>
                    Math.min(suggestions.length - 1, i + 1),
                  );
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActiveSuggestion((i) => Math.max(-1, i - 1));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  const chosen =
                    activeSuggestion >= 0
                      ? suggestions[activeSuggestion]
                      : addressDraft;
                  void submitAddress(chosen);
                }
              }}
            />
          ) : (
            <div
              className="breadcrumbs"
              onClick={(e) => {
                if (e.target === e.currentTarget) enterAddressEdit();
              }}
            >
              {segments.map((seg, idx) => (
                <React.Fragment key={seg.path}>
                  {idx > 0 && (
                    <span className="crumb-sep">
                      <ChevronRight size={13} />
                    </span>
                  )}
                  <button
                    type="button"
                    className="crumb-btn"
                    onClick={() => void navigate(seg.path)}
                  >
                    {seg.label}
                  </button>
                </React.Fragment>
              ))}
            </div>
          )}
        </div>

        {editingAddress && suggestions.length > 0 && (
          <div className="autocomplete-list">
            {suggestions.map((item, idx) => (
              <div
                key={item}
                className={`autocomplete-item ${idx === activeSuggestion ? 'active' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  void submitAddress(item);
                }}
              >
                {item}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="filter-box">
        <Search
          size={14}
          style={{ color: 'var(--text-muted)', flexShrink: 0 }}
        />
        <input
          ref={filterInputRef}
          className="filter-input"
          placeholder="Filter folder (Ctrl+F)"
          value={activeTab?.filterText ?? ''}
          onChange={(e) => setFilterText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setFilterText('');
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
        {activeTab?.filterText && (
          <button
            type="button"
            className="tab-close"
            onClick={() => setFilterText('')}
          >
            <X size={12} />
          </button>
        )}
      </div>

      <div className="toolbar-sep" />

      <button
        type="button"
        className="icon-btn"
        disabled={currentPath === THIS_PC_PATH}
        title="New folder (Ctrl+Shift+N)"
        onClick={() => void handleNewFolder()}
      >
        <FolderPlus size={16} />
      </button>

      <button
        type="button"
        className={`icon-btn ${activeTab?.viewMode === 'details' ? 'active' : ''}`}
        title="Details view (Ctrl+1)"
        onClick={() => setViewMode('details')}
      >
        <List size={16} />
      </button>

      <button
        type="button"
        className={`icon-btn ${activeTab?.viewMode === 'grid' ? 'active' : ''}`}
        title="Grid view (Ctrl+2 — click again to toggle Medium/Large)"
        onClick={() => {
          if (activeTab?.viewMode === 'grid') {
            setGridSize(activeTab.gridSize === 'medium' ? 'large' : 'medium');
          } else {
            setViewMode('grid');
          }
        }}
      >
        <LayoutGrid size={16} />
      </button>

      <button
        type="button"
        className={`icon-btn ${previewOpen ? 'active' : ''}`}
        title="Toggle image preview pane (Alt+P)"
        onClick={togglePreview}
      >
        <PanelRight size={16} />
      </button>

      <button
        type="button"
        className={`icon-btn ${settingsOpen ? 'active' : ''}`}
        title="Settings (Ctrl+,)"
        onClick={() => void toggleSettings()}
      >
        <Settings size={16} />
      </button>
    </div>
  );
};
