import React, { useState } from 'react';
import type { ConflictAction } from '../../shared/types';
import { useFileManagerStore } from '../store/useFileManagerStore';

export const Dialogs: React.FC = () => {
  const conflict = useFileManagerStore((s) => s.conflictPrompt);
  const setConflictPrompt = useFileManagerStore((s) => s.setConflictPrompt);
  const confirmDeletePaths = useFileManagerStore((s) => s.confirmDeletePaths);
  const setConfirmDeletePaths = useFileManagerStore(
    (s) => s.setConfirmDeletePaths,
  );
  const showToast = useFileManagerStore((s) => s.showToast);

  const [applyToAll, setApplyToAll] = useState(false);

  const replyConflict = (action: ConflictAction) => {
    if (!conflict) return;
    void window.api.replyConflict({
      conflictId: conflict.conflictId,
      action,
      applyToAll,
    });
    setConflictPrompt(null);
    setApplyToAll(false);
  };

  const confirmPermanentDelete = async () => {
    if (!confirmDeletePaths) return;
    const targets = confirmDeletePaths;
    setConfirmDeletePaths(null);
    const res = await window.api.deletePermanent(targets);
    if (res.error) showToast(res.error, 'error');
  };

  return (
    <>
      {conflict && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-title">File already exists</div>
            <div className="modal-body">
              <strong>{conflict.fileName}</strong> already exists in the
              destination folder. What would you like to do?
            </div>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 14,
                fontSize: 12.5,
              }}
            >
              <input
                type="checkbox"
                checked={applyToAll}
                onChange={(e) => setApplyToAll(e.target.checked)}
              />
              Apply to all remaining conflicts
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="btn"
                onClick={() => replyConflict('cancel')}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => replyConflict('skip')}
              >
                Skip
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => replyConflict('keepBoth')}
              >
                Keep both
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => replyConflict('replace')}
              >
                Replace
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeletePaths && confirmDeletePaths.length > 0 && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-title">Permanently delete?</div>
            <div className="modal-body">
              Are you sure you want to permanently delete{' '}
              <strong>
                {confirmDeletePaths.length === 1
                  ? confirmDeletePaths[0]
                  : `${confirmDeletePaths.length} items`}
              </strong>
              ? This cannot be undone and will bypass the Recycle Bin.
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setConfirmDeletePaths(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void confirmPermanentDelete()}
              >
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
