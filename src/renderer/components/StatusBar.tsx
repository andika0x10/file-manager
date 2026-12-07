import React, { useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { THIS_PC_PATH, formatBytes } from '../../shared/format';
import type { FileEntry } from '../../shared/types';
import {
  useFileManagerStore,
  type TabState,
} from '../store/useFileManagerStore';

interface StatusBarProps {
  tab: TabState | undefined;
  entries: FileEntry[];
}

export const StatusBar: React.FC<StatusBarProps> = ({ tab, entries }) => {
  const folderSizes = useFileManagerStore((s) => s.folderSizes);
  const drives = useFileManagerStore((s) => s.drives);

  const selectedBytes = useMemo(() => {
    if (!tab || tab.selectedPaths.length === 0) return 0;
    const selSet = new Set(tab.selectedPaths.map((p) => p.toLowerCase()));
    let sum = 0;
    for (const e of entries) {
      const k = e.path.toLowerCase();
      if (!selSet.has(k)) continue;
      if (e.isDirectory) {
        sum += folderSizes[k]?.bytes ?? 0;
      } else {
        sum += e.size;
      }
    }
    return sum;
  }, [tab, entries, folderSizes]);

  if (!tab) return <footer className="statusbar" />;

  if (tab.path === THIS_PC_PATH) {
    return (
      <footer className="statusbar">
        <div className="statusbar-left">
          <span>{drives.length} drives</span>
        </div>
        <div>This PC</div>
      </footer>
    );
  }

  const folderTotal = folderSizes[tab.path.toLowerCase()];

  return (
    <footer className="statusbar">
      <div className="statusbar-left">
        <span>{entries.length.toLocaleString()} items</span>
        {tab.selectedPaths.length > 0 && (
          <span>
            · {tab.selectedPaths.length.toLocaleString()} selected (
            {formatBytes(selectedBytes)})
          </span>
        )}
        {folderTotal && (
          <span
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            · Folder total: {formatBytes(folderTotal.bytes)}
            {!folderTotal.done && <Loader2 size={11} className="spin" />}
          </span>
        )}
      </div>
      <div>
        {tab.viewMode === 'details' ? 'Details' : `Grid (${tab.gridSize})`}
      </div>
    </footer>
  );
};
