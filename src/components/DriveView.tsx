import React, { useEffect, useMemo, useState } from 'react';
import { DriveFileItem, DriveFolderItem, Notebook } from '../types';
import {
  clearAccessToken,
  getAccessToken,
  hasValidAccessToken,
  initGoogleAuth,
  isClientIdConfigured,
  resolveClientId,
  revokeAccessToken,
  setRuntimeClientId,
} from '../services/googleAuth';
import {
  collectPdfsInFolderRecursive,
  downloadDrivePdfBytes,
  findDriveFolderByName,
  listDriveFolders,
  listDrivePdfFiles,
  openGoogleDrivePdfPicker,
} from '../services/googleDrive';
import { GoogleAuthorizeButton } from './GoogleAuthorizeButton';
import {
  AlertCircle,
  BookDown,
  CheckSquare,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Folder,
  FolderOpen,
  FolderPlus,
  FolderSearch,
  Inbox,
  Laptop,
  Loader2,
  RefreshCw,
  Search,
  Settings2,
  Square,
} from 'lucide-react';

interface DriveViewProps {
  notebooks: Notebook[];
  existingDriveFileIds: string[];
  savedClientId?: string;
  sendToFolderId?: string;
  sendToFolderName?: string;
  onSaveClientId: (clientId: string) => void;
  onSetSendToFolder: (folder: { id: string; name: string }) => void;
  onRequestCreateSendToFolder: (onCreated: (folder: DriveFolderItem) => void) => void;
  onBackupWorkspaceToDrive: () => void;
  onRestoreWorkspaceFromDrive: () => Promise<void>;
  onImportDrivePdf: (
    file: DriveFileItem,
    bytes: ArrayBuffer,
    options?: { folderName?: string; openAfter?: boolean }
  ) => Promise<void>;
  onBatchImportComplete: (count: number, folderName?: string) => void;
  onExportNotebookToDrive: (notebook: Notebook) => Promise<void>;
  onToast: (msg: string) => void;
}

function formatFileSize(sizeStr?: string): string {
  if (!sizeStr) return '';
  const n = Number(sizeStr);
  if (!Number.isFinite(n)) return '';
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export const DriveView: React.FC<DriveViewProps> = ({
  notebooks,
  existingDriveFileIds,
  savedClientId,
  sendToFolderId,
  sendToFolderName,
  onSaveClientId,
  onSetSendToFolder,
  onRequestCreateSendToFolder,
  onBackupWorkspaceToDrive,
  onRestoreWorkspaceFromDrive,
  onImportDrivePdf,
  onBatchImportComplete,
  onExportNotebookToDrive,
  onToast,
}) => {
  const [restoringSync, setRestoringSync] = useState(false);
  const [connected, setConnected] = useState<boolean>(hasValidAccessToken());
  const [configured, setConfigured] = useState<boolean>(
    isClientIdConfigured() || Boolean(savedClientId)
  );
  const [clientIdInput, setClientIdInput] = useState<string>(
    savedClientId || (isClientIdConfigured() ? resolveClientId() : '')
  );
  const [showConfig, setShowConfig] = useState<boolean>(
    !isClientIdConfigured() && !savedClientId
  );

  const [folders, setFolders] = useState<DriveFolderItem[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<DriveFolderItem | null>(null);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [syncingInbox, setSyncingInbox] = useState(false);
  const [busyFileId, setBusyFileId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
    currentName: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const existingDriveSet = useMemo(
    () => new Set(existingDriveFileIds),
    [existingDriveFileIds]
  );

  const folderNameById = useMemo(() => {
    const map = new Map<string, string>();
    folders.forEach((f) => map.set(f.id, f.name));
    return map;
  }, [folders]);

  const loadDriveContents = async (
    query = '',
    folder: DriveFolderItem | null = selectedFolder,
    interactive = false,
    refreshFolders = false
  ) => {
    setLoading(true);
    setErrorMsg(null);
    setSelectedIds(new Set());
    try {
      const [fileList, folderList] = await Promise.all([
        listDrivePdfFiles(query, { interactive, folderId: folder?.id }),
        refreshFolders || folders.length === 0
          ? listDriveFolders({ interactive })
          : Promise.resolve(folders),
      ]);
      setFiles(fileList);
      setFolders(folderList);
      setConnected(true);

      // Auto-discover an existing "Send to Duet Scribe" folder if not set yet
      if (!sendToFolderId) {
        const match =
          folderList.find((f) => f.name.toLowerCase() === 'send to duet scribe') ||
          (await findDriveFolderByName('Send to Duet Scribe', { interactive: false }).catch(
            () => null
          ));
        if (match) {
          onSetSendToFolder({ id: match.id, name: match.name });
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Not authenticated') || msg.includes('401 Unauthorized')) {
        setConnected(false);
        if (msg.includes('401')) setErrorMsg(msg);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (savedClientId) {
      setRuntimeClientId(savedClientId);
      setConfigured(true);
      setShowConfig(false);
    }
    initGoogleAuth();
    if (hasValidAccessToken()) {
      void loadDriveContents('', null, false, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedClientId]);

  const handleAuthorize = async (forceConsent = false) => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await getAccessToken({
        interactive: true,
        prompt: forceConsent ? 'consent' : undefined,
      });
      setConnected(true);
      await loadDriveContents(search, selectedFolder, false, true);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google Drive authorization was cancelled.';
      setErrorMsg(msg);
      setConnected(false);
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = () => {
    revokeAccessToken();
    clearAccessToken();
    setConnected(false);
    setFiles([]);
    setFolders([]);
    setSelectedFolder(null);
    setSelectedIds(new Set());
    setErrorMsg(null);
    onToast('Disconnected Google Drive session.');
  };

  const handleSaveClientId = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = clientIdInput.trim();
    if (!cleaned || !cleaned.includes('.apps.googleusercontent.com')) {
      setErrorMsg(
        'Enter a valid Google OAuth Web Client ID ending in .apps.googleusercontent.com'
      );
      return;
    }
    setRuntimeClientId(cleaned);
    initGoogleAuth(cleaned);
    onSaveClientId(cleaned);
    setConfigured(true);
    setShowConfig(false);
    setErrorMsg(null);
    onToast('Google Client ID saved. Click Connect Google Drive to sign in.');
  };

  const importBatch = async (
    entries: Array<{ file: DriveFileItem; folderName?: string }>,
    summaryFolderName?: string
  ) => {
    if (entries.length === 0) return;
    setErrorMsg(null);
    const isSingle = entries.length === 1;
    let importedCount = 0;
    let permissionErrorCount = 0;
    let lastError: string | null = null;

    setBatchProgress({ current: 0, total: entries.length, currentName: entries[0].file.name });

    try {
      for (let i = 0; i < entries.length; i++) {
        const { file, folderName } = entries[i];
        setBatchProgress({ current: i + 1, total: entries.length, currentName: file.name });
        setBusyFileId(file.id);
        try {
          const bytes = await downloadDrivePdfBytes(file.id);
          const resolvedFolder =
            folderName ||
            (file.parentId ? folderNameById.get(file.parentId) : undefined) ||
            (file.parents && file.parents[0] ? folderNameById.get(file.parents[0]) : undefined);
          await onImportDrivePdf(file, bytes, {
            folderName: resolvedFolder,
            openAfter: isSingle,
          });
          importedCount += 1;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('401')) {
            setConnected(false);
            setErrorMsg(msg);
            break;
          }
          if (msg.includes('per-file permission') || msg.includes('403')) {
            permissionErrorCount += 1;
          }
          lastError = msg;
        }
      }
    } finally {
      setBusyFileId(null);
      setBatchProgress(null);
      setSelectedIds(new Set());
    }

    if (permissionErrorCount > 0) {
      setErrorMsg(
        `Google Drive read permission is needed to download ${permissionErrorCount} PDF(s) directly. Click "Re-authorize Drive Access" below once so Send-to-Folder sync can download PDFs without Picker.`
      );
    } else if (lastError && importedCount === 0) {
      setErrorMsg(lastError);
    }

    if (importedCount > 1 || (importedCount === 1 && !isSingle)) {
      onBatchImportComplete(importedCount, summaryFolderName);
    }
  };

  const handleSyncSendToInbox = async () => {
    if (!sendToFolderId) return;
    setSyncingInbox(true);
    setErrorMsg(null);
    const targetName = sendToFolderName || 'Send to Duet Scribe';

    try {
      const found = await collectPdfsInFolderRecursive(sendToFolderId, targetName, 3);
      if (found.length === 0) {
        onToast(`No PDFs found in "${targetName}" yet — drop or shortcut PDFs there in Google Drive.`);
        return;
      }

      const freshItems = found.filter((entry) => !existingDriveSet.has(entry.file.id));
      const skippedCount = found.length - freshItems.length;

      if (freshItems.length === 0) {
        onToast(`All caught up — all ${found.length} PDFs in "${targetName}" are already on your shelf.`);
        return;
      }

      await importBatch(freshItems, targetName);
      if (skippedCount > 0) {
        onToast(`Synced ${freshItems.length} new PDFs (skipped ${skippedCount} already on shelf).`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('401')) setConnected(false);
      setErrorMsg(msg);
    } finally {
      setSyncingInbox(false);
    }
  };

  const handleOpenPicker = async (folder?: DriveFolderItem | null) => {
    setErrorMsg(null);
    try {
      const picked = await openGoogleDrivePdfPicker(
        folder ? { parentFolderId: folder.id, folderName: folder.name } : undefined
      );
      if (picked.length === 0) return;
      await importBatch(
        picked.map((file) => ({ file, folderName: folder?.name })),
        folder?.name
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not import PDFs from Google Picker.';
      setErrorMsg(msg);
      if (msg.includes('401')) setConnected(false);
    }
  };

  const toggleSelectFile = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === files.length && files.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(files.map((f) => f.id)));
    }
  };

  const handleImportChecked = async () => {
    const chosen = files
      .filter((f) => selectedIds.has(f.id))
      .map((file) => ({
        file,
        folderName:
          selectedFolder?.name ||
          (file.parents && file.parents[0] ? folderNameById.get(file.parents[0]) : undefined),
      }));
    await importBatch(chosen, selectedFolder?.name);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div
        className="border-b px-5 py-4 sm:px-8"
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif-scribe text-2xl font-medium tracking-tight sm:text-3xl">
              Google Drive
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              Send PDFs from Google Drive straight to your shelf &amp; save annotated notebooks back to Drive
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowConfig((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition hover:bg-black/5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <Settings2 className="h-4 w-4" />
              <span>Drive Settings</span>
            </button>

            {connected && (
              <>
                <button
                  type="button"
                  disabled={Boolean(batchProgress)}
                  onClick={() => void handleOpenPicker(selectedFolder)}
                  className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium shadow-sm transition hover:opacity-90 disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  <FolderSearch className="h-4 w-4" />
                  <span>
                    {selectedFolder
                      ? `Pick Multiple in ${selectedFolder.name}`
                      : 'Pick Multiple PDFs'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  title="Disconnect Google Drive"
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition hover:bg-red-500/10 hover:text-red-600"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <CloudOff className="h-4 w-4" />
                  <span className="hidden sm:inline">Disconnect</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8">
        <div className="mx-auto max-w-4xl space-y-6">
          {/* Batch Import Progress Banner */}
          {batchProgress && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl border p-4 shadow-sm"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--accent-warm)',
              }}
            >
              <div className="flex items-center justify-between gap-3 text-sm font-medium">
                <span className="flex items-center gap-2 truncate">
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin"
                    style={{ color: 'var(--accent-warm)' }}
                  />
                  <span className="truncate">
                    Importing {batchProgress.current} of {batchProgress.total}:{' '}
                    {batchProgress.currentName}
                  </span>
                </span>
                <span className="shrink-0 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {Math.round((batchProgress.current / Math.max(1, batchProgress.total)) * 100)}%
                </span>
              </div>
              <div
                className="mt-2.5 h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.round((batchProgress.current / Math.max(1, batchProgress.total)) * 100)}%`,
                    backgroundColor: 'var(--accent-warm)',
                  }}
                />
              </div>
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-sm"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div className="flex-1">
                <p className="font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
                {errorMsg.includes('Re-authorize') && (
                  <button
                    type="button"
                    onClick={() => void handleAuthorize(true)}
                    className="mt-2 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
                  >
                    Re-authorize Drive Access
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Client ID Configuration Card */}
          {showConfig && (
            <div
              className="rounded-2xl border p-5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <h2 className="font-serif-scribe text-lg font-medium">
                Google Drive Connection Setup
              </h2>
              <p
                className="mt-1 text-xs leading-relaxed sm:text-sm"
                style={{ color: 'var(--text-secondary)' }}
              >
                Duet Scribe connects directly from your browser using a public Google OAuth 2.0 Web
                Client ID (no client secret needed). Add your origin (
                <code>
                  {typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8080'}
                </code>
                ) under Authorized JavaScript origins in Google Auth Clients, then paste the Client
                ID below or set <code>VITE_GOOGLE_CLIENT_ID</code> in <code>.env</code>.
              </p>

              <form onSubmit={handleSaveClientId} className="mt-3.5 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={clientIdInput}
                  onChange={(e) => setClientIdInput(e.target.value)}
                  placeholder="1234567890-abcdef.apps.googleusercontent.com"
                  className="min-w-[240px] flex-1 rounded-xl border px-3.5 py-2 text-sm outline-none"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  className="rounded-xl px-4 py-2 text-sm font-medium"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  Apply Client ID
                </button>
              </form>
            </div>
          )}

          {/* ChromeOS Native "Open With -> Duet Scribe" Tip */}
          <div
            className="flex items-start gap-3 rounded-2xl border p-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <Laptop className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--accent-warm)' }} />
            <div className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                Chromebook Duet 9 Fast Send:
              </span>{' '}
              Once installed as a ChromeOS app, open your Chromebook <strong>Files app → Google Drive</strong>, select any number of PDFs, and tap <strong>Open with → Duet Scribe</strong> to send all of them straight onto your bookshelf!
            </div>
          </div>

          {/* Unauthenticated Connect State */}
          {!connected ? (
            <div
              className="rounded-2xl border p-8 text-center"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <Cloud className="mx-auto h-11 w-11" style={{ color: 'var(--accent-warm)' }} />
              <h2 className="font-serif-scribe mt-3 text-2xl font-medium">
                Access Your Google Drive PDFs
              </h2>
              <p
                className="mx-auto mt-2 max-w-md text-sm leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                Sign in with Google to sync your <strong>Send to Duet Scribe</strong> Drive folder
                with one tap, check multiple PDFs across your folders, and save annotated notebooks
                back to Drive.
              </p>
              <div className="mt-6 flex flex-col items-center gap-3">
                <GoogleAuthorizeButton
                  onClick={() => void handleAuthorize(false)}
                  disabled={loading}
                  label={loading ? 'Authorizing...' : 'Connect Google Drive'}
                />
                {!configured && (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Enter your Google OAuth Web Client ID in Drive Settings above first to enable
                    live Drive sign-in.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* "Send to Duet Scribe" Inbox Folder Card */}
              <section
                className="rounded-2xl border p-5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--accent-warm)',
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Inbox className="h-5 w-5" style={{ color: 'var(--accent-warm)' }} />
                      <h2 className="font-serif-scribe text-xl font-medium">
                        &ldquo;Send to Duet Scribe&rdquo; Inbox Folder
                      </h2>
                    </div>
                    <p
                      className="mt-1 text-xs leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      In Google Drive (on your phone, browser, or Chromebook), move PDFs—or use{' '}
                      <strong>Organize → Add shortcut</strong>—into your inbox folder below. Tap{' '}
                      <strong>Sync Inbox Now</strong> to pull all new PDFs (including shortcuts &amp;
                      subfolders) straight onto your shelf.
                    </p>
                  </div>

                  {sendToFolderId ? (
                    <button
                      type="button"
                      disabled={syncingInbox || Boolean(batchProgress)}
                      onClick={() => void handleSyncSendToInbox()}
                      className="inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:opacity-90 disabled:opacity-60"
                      style={{ backgroundColor: 'var(--accent-warm)' }}
                    >
                      {syncingInbox ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="h-4 w-4" />
                      )}
                      <span>
                        {syncingInbox
                          ? 'Syncing...'
                          : `Sync "${sendToFolderName || 'Send to Duet Scribe'}"`}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onRequestCreateSendToFolder((created) => {
                          setFolders((prev) =>
                            [created, ...prev.filter((f) => f.id !== created.id)].sort((a, b) =>
                              a.name.localeCompare(b.name)
                            )
                          );
                          onSetSendToFolder({ id: created.id, name: created.name });
                        })
                      }
                      className="inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:opacity-90"
                      style={{ backgroundColor: 'var(--accent-warm)' }}
                    >
                      <FolderPlus className="h-4 w-4" />
                      <span>Create &ldquo;Send to Duet Scribe&rdquo; Folder</span>
                    </button>
                  )}
                </div>

                {/* Choose any existing Drive folder as Send-to Inbox */}
                {folders.length > 0 && (
                  <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t pt-3 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Active inbox folder:</span>
                    <select
                      value={sendToFolderId || ''}
                      onChange={(e) => {
                        const chosen = folders.find((f) => f.id === e.target.value);
                        if (chosen) onSetSendToFolder({ id: chosen.id, name: chosen.name });
                      }}
                      aria-label="Choose Send to Duet Scribe folder"
                      className="rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <option value="">Choose an existing Drive folder...</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </section>

              {/* Cross-Device Workspace Sync (Chromebook <-> E-Ink Tablet) */}
              <section
                className="rounded-2xl border p-5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-serif-scribe text-xl font-medium">
                      Cross-Device Sync (Chromebook ↔ E-Ink Tablet)
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Back up and merge all of your handwritten notebooks, Daily Papers notes,
                      bookmarks, and PDF annotations through a single sync file in your Google Drive
                      (<code>duet-scribe-workspace-sync.json</code>).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onBackupWorkspaceToDrive}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition hover:opacity-90"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-contrast)',
                      }}
                    >
                      <CloudUpload className="h-4 w-4" />
                      <span>Back Up to Drive</span>
                    </button>
                    <button
                      type="button"
                      disabled={restoringSync}
                      onClick={async () => {
                        setRestoringSync(true);
                        try {
                          await onRestoreWorkspaceFromDrive();
                        } finally {
                          setRestoringSync(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition hover:bg-black/5 disabled:opacity-50"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      {restoringSync ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CloudDownload className="h-4 w-4" />
                      )}
                      <span>Restore &amp; Merge</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* Drive Folders Browser & Checkbox Batch Import */}
              <section
                className="rounded-2xl border p-5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div>
                  <h2 className="font-serif-scribe text-xl font-medium">
                    Browse Folders &amp; Select Multiple PDFs
                  </h2>
                  <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    Pick a Drive folder below, check as many PDFs as you want (or click Select All), and tap <strong>Import Selected</strong> to send them straight to your bookshelf.
                  </p>
                </div>

                {/* Folder Pills */}
                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFolder(null);
                      void loadDriveContents(search, null, false, false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition"
                    style={{
                      backgroundColor: !selectedFolder ? 'var(--accent)' : 'var(--bg-subtle)',
                      color: !selectedFolder ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                    }}
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>All PDFs</span>
                  </button>

                  {folders.map((folder) => {
                    const active = selectedFolder?.id === folder.id;
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => {
                          setSelectedFolder(folder);
                          void loadDriveContents(search, folder, false, false);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition"
                        style={{
                          backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                          color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                        }}
                      >
                        {active ? (
                          <FolderOpen className="h-3.5 w-3.5" />
                        ) : (
                          <Folder className="h-3.5 w-3.5" />
                        )}
                        <span className="max-w-[160px] truncate">{folder.name}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Search + Bulk Actions Toolbar */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {files.length > 0 && (
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition hover:bg-black/5"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        {selectedIds.size === files.length ? (
                          <CheckSquare className="h-3.5 w-3.5" />
                        ) : (
                          <Square className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {selectedIds.size === files.length ? 'Clear Selection' : 'Select All'}
                        </span>
                      </button>
                    )}

                    {selectedIds.size > 0 && (
                      <button
                        type="button"
                        disabled={Boolean(batchProgress)}
                        onClick={() => void handleImportChecked()}
                        className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium transition hover:opacity-90 disabled:opacity-50"
                        style={{
                          backgroundColor: 'var(--accent-warm)',
                          color: '#FFFFFF',
                        }}
                      >
                        <BookDown className="h-3.5 w-3.5" />
                        <span>Send Selected to Shelf ({selectedIds.size})</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void loadDriveContents(search, selectedFolder, false, false);
                      }}
                      className="flex items-center gap-2 rounded-xl border px-3 py-1.5"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      <Search className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={
                          selectedFolder
                            ? `Filter in ${selectedFolder.name}...`
                            : 'Filter Drive PDFs...'
                        }
                        className="w-36 bg-transparent text-sm outline-none sm:w-48"
                      />
                    </form>
                    <button
                      type="button"
                      onClick={() => void loadDriveContents(search, selectedFolder, false, true)}
                      aria-label="Refresh Drive files"
                      className="rounded-xl border p-2 hover:bg-black/5"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {loading && files.length === 0 ? (
                  <div
                    className="flex items-center justify-center py-10 text-sm"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Loading Drive PDFs...
                  </div>
                ) : files.length === 0 ? (
                  <div
                    className="py-10 text-center text-sm"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    No PDFs directly in{' '}
                    <strong>{selectedFolder ? selectedFolder.name : 'this view'}</strong>.
                  </div>
                ) : (
                  <div
                    className="mt-4 divide-y overflow-hidden rounded-xl border"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  >
                    {files.map((file) => {
                      const checked = selectedIds.has(file.id);
                      const alreadyOnShelf = existingDriveSet.has(file.id);
                      const parentFolderName =
                        selectedFolder?.name ||
                        (file.parents && file.parents[0]
                          ? folderNameById.get(file.parents[0])
                          : undefined);

                      return (
                        <div
                          key={file.id}
                          className="flex items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <button
                              type="button"
                              onClick={() => toggleSelectFile(file.id)}
                              aria-label={`Select ${file.name}`}
                              className="shrink-0 rounded p-0.5 transition hover:bg-black/5"
                              style={{
                                color: checked ? 'var(--accent-warm)' : 'var(--text-muted)',
                              }}
                            >
                              {checked ? (
                                <CheckSquare className="h-4 w-4" />
                              ) : (
                                <Square className="h-4 w-4" />
                              )}
                            </button>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-sm font-medium">{file.name}</span>
                                {alreadyOnShelf && (
                                  <span
                                    className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
                                    style={{
                                      backgroundColor: 'var(--bg-subtle)',
                                      color: 'var(--text-secondary)',
                                    }}
                                  >
                                    On Shelf
                                  </span>
                                )}
                              </div>
                              <div
                                className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                {parentFolderName && (
                                  <span
                                    className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                                    style={{
                                      backgroundColor: 'var(--bg-subtle)',
                                      color: 'var(--text-secondary)',
                                    }}
                                  >
                                    {parentFolderName}
                                  </span>
                                )}
                                <span>
                                  {file.modifiedTime
                                    ? `Updated ${new Date(file.modifiedTime).toLocaleDateString()}`
                                    : 'PDF Document'}
                                </span>
                                {file.size && <span>• {formatFileSize(file.size)}</span>}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={busyFileId === file.id || Boolean(batchProgress)}
                            onClick={() =>
                              void importBatch([{ file, folderName: parentFolderName }], parentFolderName)
                            }
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition hover:bg-black/5 disabled:opacity-50"
                            style={{ borderColor: 'var(--border-hairline)' }}
                          >
                            {busyFileId === file.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <BookDown className="h-3.5 w-3.5" />
                            )}
                            <span>{alreadyOnShelf ? 'Refresh' : 'Open as Book'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Export Notebooks to Drive */}
              <section
                className="rounded-2xl border p-5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <h2 className="font-serif-scribe text-xl font-medium">
                  Save Notebooks to Google Drive
                </h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Export any handwritten notebook as a searchable-ready PDF to your Drive
                </p>

                {notebooks.length === 0 ? (
                  <p className="mt-4 text-sm" style={{ color: 'var(--text-secondary)' }}>
                    Create a notebook first to back it up to Google Drive.
                  </p>
                ) : (
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    {notebooks.map((nb) => (
                      <div
                        key={nb.id}
                        className="flex items-center justify-between gap-3 rounded-xl border p-3.5"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          backgroundColor: 'var(--bg-elevated)',
                        }}
                      >
                        <div className="min-w-0">
                          <div className="font-serif-scribe truncate text-base font-medium">
                            {nb.title}
                          </div>
                          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            {nb.pages.length} {nb.pages.length === 1 ? 'page' : 'pages'} •{' '}
                            {nb.folder}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onExportNotebookToDrive(nb)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium"
                          style={{
                            backgroundColor: 'var(--accent)',
                            color: 'var(--accent-contrast)',
                          }}
                        >
                          <CloudUpload className="h-3.5 w-3.5" />
                          <span>Save PDF</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
