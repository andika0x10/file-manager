import React from 'react';
import { X } from 'lucide-react';
import { useFileManagerStore } from '../store/useFileManagerStore';

const OP_LABELS: Record<string, string> = {
  copy: 'Copying',
  move: 'Moving',
  delete: 'Deleting',
  zip: 'Compressing',
  unzip: 'Extracting',
};

export const ProgressPanel: React.FC = () => {
  const activeOps = useFileManagerStore((s) => s.activeOps);

  if (activeOps.length === 0) return null;

  return (
    <div className="progress-stack">
      {activeOps.map((op) => {
        const pct =
          op.totalItems > 0
            ? Math.min(
                100,
                Math.round((op.completedItems / op.totalItems) * 100),
              )
            : 0;
        return (
          <div key={op.id} className="progress-card">
            <div className="progress-top">
              <span>
                {OP_LABELS[op.type] ?? op.type} ({op.completedItems}/
                {op.totalItems})
              </span>
              {!op.done && (
                <button
                  type="button"
                  className="tab-close"
                  title="Cancel"
                  onClick={() => void window.api.cancelOp(op.id)}
                >
                  <X size={13} />
                </button>
              )}
            </div>
            <div className="progress-bar">
              <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
            </div>
            <div className="progress-sub">
              {op.error
                ? op.error
                : op.cancelled
                  ? 'Cancelled'
                  : op.done
                    ? 'Done'
                    : op.currentItem || 'Working...'}
            </div>
          </div>
        );
      })}
    </div>
  );
};
