import React, { useEffect, useState } from 'react';
import { formatBytes, formatDate, isImageExtension } from '../../shared/format';
import type { FileEntry } from '../../shared/types';
import { useFileManagerStore } from '../store/useFileManagerStore';
import { ObjectIcon } from './ObjectIcon';

interface PreviewPaneProps {
  entry: FileEntry | null;
}

export const PreviewPane: React.FC<PreviewPaneProps> = ({ entry }) => {
  const previewWidth = useFileManagerStore((s) => s.previewWidth);
  const folderSizes = useFileManagerStore((s) => s.folderSizes);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);

  const isImage =
    entry !== null && !entry.isDirectory && isImageExtension(entry.extension);

  useEffect(() => {
    setDims(null);
  }, [entry?.path]);

  if (!entry) {
    return (
      <aside className="preview-pane" style={{ width: previewWidth }}>
        <div className="empty-state">Select a file to preview</div>
      </aside>
    );
  }

  const folderSize = entry.isDirectory
    ? folderSizes[entry.path.toLowerCase()]
    : undefined;

  return (
    <aside className="preview-pane" style={{ width: previewWidth }}>
      <div className="preview-image-box">
        {isImage ? (
          <img
            src={window.api.toFileUrl(entry.path)}
            alt={entry.name}
            onLoad={(e) => {
              const img = e.currentTarget;
              setDims({ w: img.naturalWidth, h: img.naturalHeight });
            }}
          />
        ) : (
          <ObjectIcon
            path={entry.path}
            isDirectory={entry.isDirectory}
            extension={entry.extension}
            isAccessDenied={entry.isAccessDenied}
            size={64}
          />
        )}
      </div>

      <div className="preview-title">{entry.name}</div>

      <div className="preview-meta-row">
        <span className="preview-meta-label">Type</span>
        <span>{entry.typeLabel}</span>
      </div>

      <div className="preview-meta-row">
        <span className="preview-meta-label">Size</span>
        <span>
          {entry.isDirectory
            ? folderSize
              ? formatBytes(folderSize.bytes)
              : 'Calculating...'
            : formatBytes(entry.size)}
        </span>
      </div>

      {dims && (
        <div className="preview-meta-row">
          <span className="preview-meta-label">Dimensions</span>
          <span>
            {dims.w} × {dims.h}
          </span>
        </div>
      )}

      <div className="preview-meta-row">
        <span className="preview-meta-label">Modified</span>
        <span>{formatDate(entry.modifiedAt)}</span>
      </div>

      <div className="preview-meta-row">
        <span className="preview-meta-label">Created</span>
        <span>{formatDate(entry.createdAt)}</span>
      </div>
    </aside>
  );
};
