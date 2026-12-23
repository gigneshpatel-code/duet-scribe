import React, { useEffect, useState } from 'react';
import { DriveFileItem, Notebook } from '../types';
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
  downloadDrivePdfBytes,
  listDrivePdfFiles,
  openGoogleDrivePdfPicker,
} from '../services/googleDrive';
import { GoogleAuthorizeButton } from './GoogleAuthorizeButton';
import {
  AlertCircle,
  BookDown,
  Cloud,
  CloudOff,
  CloudUpload,
  FolderSearch,
  Loader2,
  RefreshCw,
  Search,
  Settings2,
} from 'lucide-react';

interface DriveViewProps {
  notebooks: Notebook[];
  savedClientId?: string;
  onSaveClientId: (clientId: string) => void;
  onImportDrivePdf: (file: DriveFileItem, bytes: ArrayBuffer) => Promise<void>;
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
  savedClientId,
  onSaveClientId,
  onImportDrivePdf,
  onExportNotebookToDrive,
  onToast,
}) => {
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

  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyFileId, setBusyFileId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadFiles = async (query = '', interactive = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await listDrivePdfFiles(query, { interactive });
      setFiles(list);
      setConnected(true);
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
      void loadFiles('', false);
    }
  }, [savedClientId]);

  const handleAuthorize = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await getAccessToken({ interactive: true });
      setConnected(true);
      await loadFiles(search, false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Drive authorization was cancelled.';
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

  const handleOpenPicker = async () => {
    setErrorMsg(null);
    try {
      const picked = await openGoogleDrivePdfPicker();
      if (!picked) return;
      setBusyFileId(picked.id);
      const bytes = await downloadDrivePdfBytes(picked.id);
      await onImportDrivePdf(picked, bytes);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not import PDF from Google Picker.';
      setErrorMsg(msg);
      if (msg.includes('401')) setConnected(false);
    } finally {
      setBusyFileId(null);
    }
  };

  const handleDownloadFromList = async (file: DriveFileItem) => {
    setErrorMsg(null);
    setBusyFileId(file.id);
    try {
      const bytes = await downloadDrivePdfBytes(file.id);
      await onImportDrivePdf(file, bytes);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not open PDF from Google Drive.';
      setErrorMsg(msg);
      if (msg.includes('401')) setConnected(false);
    } finally {
      setBusyFileId(null);
    }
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
              Import PDF books straight to your shelf &amp; save annotated notebooks back to Drive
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
                  onClick={() => void handleOpenPicker()}
                  className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium shadow-sm transition hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  <FolderSearch className="h-4 w-4" />
                  <span>Pick PDF from Drive</span>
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
          {/* Error Banner */}
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-sm"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div className="flex-1">
                <p className="font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
                {errorMsg.includes('per-file permission') && connected && (
                  <button
                    type="button"
                    onClick={() => void handleOpenPicker()}
                    className="mt-2 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
                  >
                    Open Google Picker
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
              <p className="mt-1 text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                Duet Scribe connects directly from your browser using a public Google OAuth 2.0 Web
                Client ID (no client secret needed). Add your origin (
                <code>{typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8080'}</code>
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
                Sign in with Google to pick PDF books from your Drive, read and annotate them on
                your Chromebook Duet, and export your notebooks straight back to Google Drive.
                Access tokens stay strictly in memory for this session.
              </p>
              <div className="mt-6 flex flex-col items-center gap-3">
                <GoogleAuthorizeButton
                  onClick={() => void handleAuthorize()}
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
              {/* Connected Drive PDF Browser */}
              <section
                className="rounded-2xl border p-5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif-scribe text-xl font-medium">PDFs in Google Drive</h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Use &ldquo;Pick PDF from Drive&rdquo; to open any PDF securely, or browse recent PDFs below
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void loadFiles(search, false);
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
                        placeholder="Filter Drive PDFs..."
                        className="w-36 bg-transparent text-sm outline-none sm:w-48"
                      />
                    </form>
                    <button
                      type="button"
                      onClick={() => void loadFiles(search, false)}
                      aria-label="Refresh Drive files"
                      className="rounded-xl border p-2 hover:bg-black/5"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {loading && files.length === 0 ? (
                  <div className="flex items-center justify-center py-10 text-sm" style={{ color: 'var(--text-muted)' }}>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Loading Drive PDFs...
                  </div>
                ) : files.length === 0 ? (
                  <div className="py-10 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
                    No PDF files matched. Click <strong>Pick PDF from Drive</strong> to choose any
                    PDF from your folders.
                  </div>
                ) : (
                  <div
                    className="mt-4 divide-y overflow-hidden rounded-xl border"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  >
                    {files.map((file) => (
                      <div
                        key={file.id}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{file.name}</div>
                          <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                            {file.modifiedTime
                              ? `Updated ${new Date(file.modifiedTime).toLocaleDateString()}`
                              : 'PDF Document'}
                            {file.size ? ` • ${formatFileSize(file.size)}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyFileId === file.id}
                          onClick={() => void handleDownloadFromList(file)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition hover:bg-black/5 disabled:opacity-50"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        >
                          {busyFileId === file.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <BookDown className="h-3.5 w-3.5" />
                          )}
                          <span>Open as Book</span>
                        </button>
                      </div>
                    ))}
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
