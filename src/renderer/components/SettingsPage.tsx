import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Info,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { useFileManagerStore } from '../store/useFileManagerStore';

export const SettingsPage: React.FC = () => {
  const explorerIntegration = useFileManagerStore((s) => s.explorerIntegration);
  const explorerBusy = useFileManagerStore((s) => s.explorerBusy);
  const appVersion = useFileManagerStore((s) => s.appVersion);
  const closeSettings = useFileManagerStore((s) => s.closeSettings);
  const setExplorerEnabled = useFileManagerStore((s) => s.setExplorerEnabled);
  const restartExplorer = useFileManagerStore((s) => s.restartExplorer);

  const { status, currentCommand, needsExplorerRestart } = explorerIntegration;
  const isEnabled = status === 'enabled' || status === 'pending-restart';
  const isUnsupported = status === 'unsupported';
  const toggleDisabled = isUnsupported || explorerBusy;

  const handleToggle = () => {
    if (toggleDisabled) return;
    void setExplorerEnabled(!isEnabled);
  };

  return (
    <div className="settings-page">
      <div className="settings-header">
        <button
          type="button"
          className="settings-back-btn"
          title="Back to files (Esc)"
          onClick={closeSettings}
        >
          <ArrowLeft size={16} />
          <span>Back</span>
        </button>
        <h1 className="settings-title">Settings</h1>
      </div>

      <div className="settings-content">
        <section className="settings-section">
          <h2 className="settings-section-title">Windows Integration</h2>

          <div className="settings-card">
            <div className="settings-row">
              <div className="settings-row-info">
                <div className="settings-row-label">
                  Open File Manager with Win + E
                </div>
                <div className="settings-row-desc">
                  Replace the default Windows Explorer shortcut (Win + E) for
                  your user account without requiring administrator permissions.
                  Keeps File Manager running in the system tray in the
                  background.
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={isEnabled}
                aria-label="Open File Manager with Win + E"
                disabled={toggleDisabled}
                className={`toggle-switch ${isEnabled ? 'checked' : ''}`}
                onClick={handleToggle}
              >
                <span className="toggle-thumb" />
              </button>
            </div>

            <div className={`settings-status settings-status-${status}`}>
              {status === 'enabled' && (
                <>
                  <CheckCircle2 size={15} className="settings-status-icon" />
                  <div className="settings-status-body">
                    <span>
                      Active — pressing Win + E opens File Manager. Closing the
                      window keeps it ready in the system tray.
                    </span>
                    <div className="settings-status-actions">
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={explorerBusy}
                        onClick={() => void setExplorerEnabled(false)}
                      >
                        <RotateCcw size={13} />
                        <span>Restore Windows Explorer</span>
                      </button>
                    </div>
                  </div>
                </>
              )}

              {status === 'pending-restart' && (
                <>
                  <AlertTriangle size={15} className="settings-status-icon" />
                  <div className="settings-status-body">
                    <span>
                      Restart Windows Explorer (or sign out and back in) so
                      Windows releases Win + E to File Manager.
                    </span>
                    <div className="settings-status-actions">
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={explorerBusy}
                        onClick={() => void restartExplorer()}
                      >
                        <RefreshCw size={13} />
                        <span>Restart Windows Explorer</span>
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={explorerBusy}
                        onClick={() => void setExplorerEnabled(false)}
                      >
                        <RotateCcw size={13} />
                        <span>Restore Windows Explorer</span>
                      </button>
                    </div>
                  </div>
                </>
              )}

              {status === 'disabled' && (
                <>
                  <Info size={15} className="settings-status-icon" />
                  <div className="settings-status-body">
                    <span>
                      {needsExplorerRestart
                        ? 'Restored — restart Windows Explorer so it reclaims Win + E.'
                        : 'Inactive — pressing Win + E opens Windows Explorer.'}
                    </span>
                    {needsExplorerRestart && (
                      <div className="settings-status-actions">
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={explorerBusy}
                          onClick={() => void restartExplorer()}
                        >
                          <RefreshCw size={13} />
                          <span>Restart Windows Explorer</span>
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}

              {status === 'other-app' && (
                <>
                  <AlertTriangle size={15} className="settings-status-icon" />
                  <div className="settings-status-body">
                    <span>
                      Win + E is currently handled by another application:
                    </span>
                    {currentCommand && (
                      <code className="settings-cmd">{currentCommand}</code>
                    )}
                    <div className="settings-status-actions">
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={explorerBusy}
                        onClick={() => void setExplorerEnabled(true)}
                      >
                        Take over Win + E
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={explorerBusy}
                        onClick={() => void setExplorerEnabled(false)}
                      >
                        <RotateCcw size={13} />
                        <span>Restore Windows Explorer</span>
                      </button>
                    </div>
                  </div>
                </>
              )}

              {status === 'stale' && (
                <>
                  <AlertTriangle size={15} className="settings-status-icon" />
                  <div className="settings-status-body">
                    <span>
                      Win + E integration needs to be updated for this version
                      of File Manager.
                    </span>
                    {currentCommand && (
                      <code className="settings-cmd">{currentCommand}</code>
                    )}
                    <div className="settings-status-actions">
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={explorerBusy}
                        onClick={() => void setExplorerEnabled(true)}
                      >
                        Repair integration
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={explorerBusy}
                        onClick={() => void setExplorerEnabled(false)}
                      >
                        <RotateCcw size={13} />
                        <span>Restore Windows Explorer</span>
                      </button>
                    </div>
                  </div>
                </>
              )}

              {status === 'unsupported' && (
                <>
                  <Info size={15} className="settings-status-icon" />
                  <div className="settings-status-body">
                    <span>
                      Only available in installed Windows builds (disabled in
                      development mode).
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        <section className="settings-section">
          <h2 className="settings-section-title">About</h2>
          <div className="settings-card">
            <div className="settings-row">
              <div className="settings-row-info">
                <div className="settings-row-label">File Manager</div>
                <div className="settings-row-desc">
                  Version {appVersion || '1.0.0'}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
