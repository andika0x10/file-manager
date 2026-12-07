import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Archive,
  Clipboard,
  Copy,
  Edit3,
  ExternalLink,
  FilePlus,
  FolderOpen,
  FolderPlus,
  Info,
  MoreHorizontal,
  Pin,
  PinOff,
  RotateCw,
  Scissors,
  Terminal,
  Trash2,
} from 'lucide-react';
import { THIS_PC_PATH, isZipExtension } from '../../shared/format';
import type { FileEntry } from '../../shared/types';
import { useFileManagerStore } from '../store/useFileManagerStore';

interface ContextMenuProps {
  currentPath: string;
  entries: FileEntry[];
  onCopy: (paths: string[]) => void;
  onCut: (paths: string[]) => void;
  onPaste: () => void;
  onTrash: (paths: string[]) => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  currentPath,
  entries,
  onCopy,
  onCut,
  onPaste,
  onTrash,
}) => {
  const menu = useFileManagerStore((s) => s.contextMenu);
  const pins = useFileManagerStore((s) => s.pins);
  const setContextMenu = useFileManagerStore((s) => s.setContextMenu);
  const navigate = useFileManagerStore((s) => s.navigate);
  const createTab = useFileManagerStore((s) => s.createTab);
  const startRename = useFileManagerStore((s) => s.startRename);
  const addPin = useFileManagerStore((s) => s.addPin);
  const removePin = useFileManagerStore((s) => s.removePin);
  const refreshTab = useFileManagerStore((s) => s.refreshTab);
  const setSelection = useFileManagerStore((s) => s.setSelection);
  const showToast = useFileManagerStore((s) => s.showToast);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  useLayoutEffect(() => {
    if (!menu) return;
    const el = menuRef.current;
    const w = el?.offsetWidth ?? 230;
    const h = el?.offsetHeight ?? 360;
    const x = Math.min(menu.x, window.innerWidth - w - 8);
    const y = Math.min(menu.y, window.innerHeight - h - 8);
    setPos({ x: Math.max(4, x), y: Math.max(4, y) });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu, setContextMenu]);

  if (!menu) return null;

  const close = () => setContextMenu(null);

  const entryMap = new Map(entries.map((e) => [e.path.toLowerCase(), e]));
  const selectedEntries = menu.targetPaths
    .map((p) => entryMap.get(p.toLowerCase()))
    .filter((e): e is FileEntry => Boolean(e));

  const single = selectedEntries.length === 1 ? selectedEntries[0] : null;
  const isSingleDir = single?.isDirectory ?? false;
  const isSingleZip =
    single !== null && !single.isDirectory && isZipExtension(single.extension);
  const isPinned =
    single !== null &&
    pins.some((p) => p.path.toLowerCase() === single.path.toLowerCase());

  const runNewFolder = async () => {
    close();
    if (currentPath === THIS_PC_PATH) return;
    const res = await window.api.createFolder(currentPath);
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

  const runNewFile = async () => {
    close();
    if (currentPath === THIS_PC_PATH) return;
    const res = await window.api.createFile(currentPath);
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

  const openNativeMenu = () => {
    const { x, y, targetPaths, isBackground } = menu;
    close();
    void window.api
      .showNativeContextMenu(targetPaths, x, y, isBackground)
      .then((res) => {
        if (res.error) showToast(res.error, 'error');
      });
  };

  return (
    <div
      ref={menuRef}
      className="context-menu"
      style={{ left: pos.x, top: pos.y }}
      onMouseDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {menu.isBackground ? (
        <>
          <button
            type="button"
            className="context-menu-item"
            onClick={() => void runNewFolder()}
          >
            <span className="context-menu-left">
              <FolderPlus size={14} /> New folder
            </span>
            <span className="context-menu-shortcut">Ctrl+Shift+N</span>
          </button>
          <button
            type="button"
            className="context-menu-item"
            onClick={() => void runNewFile()}
          >
            <span className="context-menu-left">
              <FilePlus size={14} /> New text file
            </span>
          </button>
          <div className="context-menu-sep" />
          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              close();
              onPaste();
            }}
          >
            <span className="context-menu-left">
              <Clipboard size={14} /> Paste
            </span>
            <span className="context-menu-shortcut">Ctrl+V</span>
          </button>
          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              close();
              void refreshTab(undefined, true);
            }}
          >
            <span className="context-menu-left">
              <RotateCw size={14} /> Refresh
            </span>
            <span className="context-menu-shortcut">F5</span>
          </button>
          <div className="context-menu-sep" />
          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              close();
              void window.api.openInTerminal(currentPath);
            }}
          >
            <span className="context-menu-left">
              <Terminal size={14} /> Open in Terminal
            </span>
          </button>
          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              close();
              void window.api.showProperties(currentPath);
            }}
          >
            <span className="context-menu-left">
              <Info size={14} /> Properties
            </span>
            <span className="context-menu-shortcut">Alt+Enter</span>
          </button>
          <div className="context-menu-sep" />
          <button
            type="button"
            className="context-menu-item"
            onClick={openNativeMenu}
          >
            <span className="context-menu-left">
              <MoreHorizontal size={14} /> Show more options
            </span>
          </button>
        </>
      ) : (
        <>
          {single && (
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                close();
                if (single.isDirectory) {
                  void navigate(single.path);
                } else {
                  void window.api.openPath(single.path);
                }
              }}
            >
              <span className="context-menu-left">
                <FolderOpen size={14} /> Open
              </span>
              <span className="context-menu-shortcut">Enter</span>
            </button>
          )}

          {isSingleDir && single && (
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                close();
                void createTab(single.path);
              }}
            >
              <span className="context-menu-left">
                <ExternalLink size={14} /> Open in new tab
              </span>
            </button>
          )}

          {single && !single.isDirectory && (
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                close();
                void window.api.openWith(single.path);
              }}
            >
              <span className="context-menu-left">
                <ExternalLink size={14} /> Open with…
              </span>
            </button>
          )}

          <div className="context-menu-sep" />

          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              const targets = menu.targetPaths;
              close();
              onCut(targets);
            }}
          >
            <span className="context-menu-left">
              <Scissors size={14} /> Cut
            </span>
            <span className="context-menu-shortcut">Ctrl+X</span>
          </button>
          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              const targets = menu.targetPaths;
              close();
              onCopy(targets);
            }}
          >
            <span className="context-menu-left">
              <Copy size={14} /> Copy
            </span>
            <span className="context-menu-shortcut">Ctrl+C</span>
          </button>
          {single && (
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                const target = single.path;
                close();
                startRename(target);
              }}
            >
              <span className="context-menu-left">
                <Edit3 size={14} /> Rename
              </span>
              <span className="context-menu-shortcut">F2</span>
            </button>
          )}
          <button
            type="button"
            className="context-menu-item danger"
            onClick={() => {
              const targets = menu.targetPaths;
              close();
              onTrash(targets);
            }}
          >
            <span className="context-menu-left">
              <Trash2 size={14} /> Delete
            </span>
            <span className="context-menu-shortcut">Del</span>
          </button>

          <div className="context-menu-sep" />

          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              const targets = menu.targetPaths;
              close();
              void window.api.zipItems(targets).then((res) => {
                if (res.error) showToast(res.error, 'error');
              });
            }}
          >
            <span className="context-menu-left">
              <Archive size={14} /> Compress to ZIP
            </span>
          </button>

          {isSingleZip && single && (
            <>
              <button
                type="button"
                className="context-menu-item"
                onClick={() => {
                  const zipPath = single.path;
                  close();
                  void window.api
                    .unzipItem(zipPath, currentPath)
                    .then((res) => {
                      if (res.error) showToast(res.error, 'error');
                    });
                }}
              >
                <span className="context-menu-left">
                  <Archive size={14} /> Extract here
                </span>
              </button>
              <button
                type="button"
                className="context-menu-item"
                onClick={() => {
                  const zipPath = single.path;
                  const folderName = single.name.replace(/\.zip$/i, '');
                  const dest = currentPath.endsWith('\\')
                    ? `${currentPath}${folderName}`
                    : `${currentPath}\\${folderName}`;
                  close();
                  void window.api.unzipItem(zipPath, dest).then((res) => {
                    if (res.error) showToast(res.error, 'error');
                  });
                }}
              >
                <span className="context-menu-left">
                  <Archive size={14} /> Extract to &ldquo;
                  {single.name.replace(/\.zip$/i, '')}\&rdquo;
                </span>
              </button>
            </>
          )}

          {isSingleDir && single && (
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                const target = single.path;
                close();
                if (isPinned) {
                  void removePin(target);
                } else {
                  void addPin(target);
                }
              }}
            >
              <span className="context-menu-left">
                {isPinned ? <PinOff size={14} /> : <Pin size={14} />}
                {isPinned ? 'Unpin from sidebar' : 'Pin to sidebar'}
              </span>
            </button>
          )}

          <div className="context-menu-sep" />

          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              const targets = menu.targetPaths;
              close();
              void window.api.copyPathsAsText(targets);
              showToast('Path copied to clipboard');
            }}
          >
            <span className="context-menu-left">
              <Copy size={14} /> Copy path
            </span>
            <span className="context-menu-shortcut">Ctrl+Shift+C</span>
          </button>

          {isSingleDir && single && (
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                const target = single.path;
                close();
                void window.api.openInTerminal(target);
              }}
            >
              <span className="context-menu-left">
                <Terminal size={14} /> Open in Terminal
              </span>
            </button>
          )}

          {single && (
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                const target = single.path;
                close();
                void window.api.showProperties(target);
              }}
            >
              <span className="context-menu-left">
                <Info size={14} /> Properties
              </span>
              <span className="context-menu-shortcut">Alt+Enter</span>
            </button>
          )}

          <div className="context-menu-sep" />

          <button
            type="button"
            className="context-menu-item"
            onClick={openNativeMenu}
          >
            <span className="context-menu-left">
              <MoreHorizontal size={14} /> Show more options
            </span>
          </button>
        </>
      )}
    </div>
  );
};
