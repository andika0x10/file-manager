import React from 'react';
import { formatBytes } from '../../shared/format';
import { useFileManagerStore } from '../store/useFileManagerStore';
import { DriveIcon } from './ObjectIcon';

export const ThisPcView: React.FC = () => {
  const drives = useFileManagerStore((s) => s.drives);
  const navigate = useFileManagerStore((s) => s.navigate);
  const createTab = useFileManagerStore((s) => s.createTab);

  return (
    <div className="this-pc-grid">
      {drives.map((d) => {
        const pct = d.totalBytes > 0 ? (d.usedBytes / d.totalBytes) * 100 : 0;
        return (
          <div
            key={d.path}
            className="drive-card"
            onClick={() => void navigate(d.path)}
            onMouseDown={(e) => {
              if (e.button === 1) {
                e.preventDefault();
                void createTab(d.path);
              }
            }}
          >
            <span style={{ flexShrink: 0, display: 'inline-flex' }}>
              <DriveIcon size={36} isOsDrive={d.letter === 'C'} />
            </span>
            <div className="drive-card-body">
              <div className="drive-card-title">
                {d.label} ({d.letter}:)
              </div>
              {d.totalBytes > 0 && (
                <>
                  <div className="drive-bar" style={{ height: 7 }}>
                    <div
                      className={`drive-bar-fill ${pct >= 90 ? 'high' : ''}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="drive-meta">
                    {formatBytes(d.freeBytes)} free of{' '}
                    {formatBytes(d.totalBytes)} ({pct.toFixed(0)}% used)
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
