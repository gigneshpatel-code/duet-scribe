import React, { useCallback, useEffect, useState } from 'react';
import { PinnedWebApp, ThemeMode, WorkspaceFileItem } from '../types';
import {
  describeWorkspaceMime,
  GOOGLE_WORKSPACE_APPS,
  normalizeExternalUrl,
  SUGGESTED_WORK_APPS,
  WORKSPACE_QUICK_CREATE,
} from '../services/workspaceCatalog';
import { listRecentWorkspaceFiles } from '../services/googleDrive';
import { getAccessToken, hasValidAccessToken, initGoogleAuth } from '../services/googleAuth';
import { GoogleAuthorizeButton } from './GoogleAuthorizeButton';
import {
  ExternalLink,
  FileText,
  Globe,
  LayoutGrid,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';

const PIN_COLORS = ['#2E4A39', '#2B6CB0', '#8C232B', '#A66B24', '#6B46C1', '#0F766E', '#262522'];

interface WorkspaceHubContentProps {
  theme: ThemeMode;
  pinnedApps: PinnedWebApp[];
  onAddPinnedApp: (app: PinnedWebApp) => void;
  onRemovePinnedApp: (id: string) => void;
  onOpenUrlInApp: (url: string, title?: string) => void;
  onAfterOpen?: () => void;
  compact?: boolean;
}

export const WorkspaceHubContent: React.FC<WorkspaceHubContentProps> = ({
  theme,
  pinnedApps,
  onAddPinnedApp,
  onRemovePinnedApp,
  onOpenUrlInApp,
  onAfterOpen,
  compact = false,
}) => {
  const [recentFiles, setRecentFiles] = useState<WorkspaceFileItem[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean>(hasValidAccessToken());
  const [filesError, setFilesError] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newColor, setNewColor] = useState(PIN_COLORS[0]);

  const isEink = theme === 'eink';
  const isDark = theme === 'dark';

  const openLink = (url: string, title?: string) => {
    onOpenUrlInApp(url, title);
    onAfterOpen?.();
  };

  const loadRecent = useCallback(async (interactive = false) => {
    setLoadingFiles(true);
    setFilesError(null);
    try {
      if (interactive) {
        await getAccessToken({ interactive: true, prompt: 'consent' });
      }
      const files = await listRecentWorkspaceFiles({ interactive: false, pageSize: 8 });
      setRecentFiles(files);
      setSignedIn(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Not authenticated') || msg.includes('401')) {
        setSignedIn(false);
      } else {
        setFilesError(msg);
      }
    } finally {
      setLoadingFiles(false);
    }
  }, []);

  useEffect(() => {
    initGoogleAuth();
    if (hasValidAccessToken()) {
      void loadRecent(false);
    }
  }, [loadRecent]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUrl = normalizeExternalUrl(newUrl);
    if (!newName.trim() || !cleanedUrl) return;
    onAddPinnedApp({
      id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: newName.trim(),
      url: cleanedUrl,
      color: newColor,
    });
    setNewName('');
    setNewUrl('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Instant Create Shortcuts */}
      <section>
        <div
          className="mb-2 text-[10px] font-semibold tracking-[0.16em] uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Instant Create
        </div>
        <div className="flex flex-wrap gap-2">
          {WORKSPACE_QUICK_CREATE.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openLink(item.url, item.label)}
              className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition hover:-translate-y-0.5"
              style={{
                borderColor: isEink ? '#000000' : 'var(--border-hairline)',
                backgroundColor: 'var(--bg-surface)',
                color: isEink ? '#000000' : isDark ? 'var(--text-primary)' : item.accent,
              }}
            >
              <span>{item.label}</span>
              <ExternalLink className="h-3 w-3 opacity-60" />
            </button>
          ))}
        </div>
      </section>

      {/* Google Workspace Suite Grid */}
      <section>
        <div
          className="mb-2.5 text-[10px] font-semibold tracking-[0.16em] uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Google Workspace Suite
        </div>
        <div
          className={`grid gap-2.5 ${
            compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
          }`}
        >
          {GOOGLE_WORKSPACE_APPS.map((app) => (
            <button
              key={app.id}
              type="button"
              onClick={() => openLink(app.url, app.name)}
              className="group flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition hover:-translate-y-0.5"
              style={{
                borderColor: isEink ? '#000000' : 'var(--border-hairline)',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold tracking-tight"
                style={{
                  backgroundColor: isEink
                    ? '#EDEDED'
                    : isDark
                      ? 'rgba(255,255,255,0.08)'
                      : app.bgTint,
                  color: isEink ? '#000000' : isDark ? '#F2EFE9' : app.accent,
                }}
              >
                {app.badge}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-semibold">{app.name}</span>
                  <Globe className="h-3 w-3 shrink-0 opacity-0 transition group-hover:opacity-60" />
                </div>
                <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {app.shortDesc}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Google Docs, Sheets & Slides */}
      <section>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div
            className="text-[10px] font-semibold tracking-[0.16em] uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Recent Docs, Sheets &amp; Slides
          </div>
          {signedIn && (
            <button
              type="button"
              onClick={() => void loadRecent(false)}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] hover:bg-black/5"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
            >
              <RefreshCw className={`h-3 w-3 ${loadingFiles ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}
        </div>

        {!signedIn ? (
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium">Show your active Google Docs, Sheets &amp; Slides</div>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Connect Google Drive once to jump straight back into your recently edited work files.
              </p>
            </div>
            <GoogleAuthorizeButton
              onClick={() => void loadRecent(true)}
              disabled={loadingFiles}
              label={loadingFiles ? 'Connecting...' : 'Connect Drive'}
            />
          </div>
        ) : filesError ? (
          <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700">
            {filesError}
          </div>
        ) : loadingFiles && recentFiles.length === 0 ? (
          <div className="flex items-center gap-2 py-4 text-xs" style={{ color: 'var(--text-muted)' }}>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading recent Google Workspace files...</span>
          </div>
        ) : recentFiles.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            No recent Google Docs, Sheets, or Slides found in Drive.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {recentFiles.map((file) => {
              const info = describeWorkspaceMime(file.mimeType);
              const fileUrl = file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`;
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => openLink(fileUrl, file.name)}
                  className="group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition hover:bg-black/5"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                  }}
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold"
                    style={{
                      backgroundColor: isEink ? '#EDEDED' : isDark ? 'rgba(255,255,255,0.1)' : info.bg,
                      color: isEink ? '#000000' : isDark ? '#F2EFE9' : info.color,
                    }}
                  >
                    <FileText className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium group-hover:underline">
                      {file.name}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {info.label}
                      {file.modifiedTime
                        ? ` · ${new Date(file.modifiedTime).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                          })}`
                        : ''}
                    </div>
                  </div>
                  <Globe className="h-3.5 w-3.5 shrink-0 opacity-45 group-hover:opacity-90" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Custom Pinned Work Apps */}
      <section>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div
            className="text-[10px] font-semibold tracking-[0.16em] uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Pinned Work Apps ({pinnedApps.length})
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <Plus className="h-3 w-3" />
            <span>Pin App</span>
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleAddSubmit}
            className="mb-3 space-y-2.5 rounded-2xl border p-3.5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="App name (e.g., Slack, Banking, Portal)"
                className="rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                }}
              />
              <input
                type="text"
                required
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="URL (e.g., app.slack.com)"
                className="rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {PIN_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewColor(c)}
                    aria-label={`Accent color ${c}`}
                    className="h-5 w-5 rounded-full border-2"
                    style={{
                      backgroundColor: c,
                      borderColor: newColor === c ? 'var(--text-primary)' : 'transparent',
                    }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded-lg px-2.5 py-1 text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg px-3 py-1 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  Save Pin
                </button>
              </div>
            </div>

            {/* 1-tap suggested work apps */}
            <div className="flex flex-wrap items-center gap-1.5 border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
              <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Quick add:
              </span>
              {SUGGESTED_WORK_APPS.filter(
                (s) => !pinnedApps.some((p) => p.url.toLowerCase() === s.url.toLowerCase())
              ).map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() =>
                    onAddPinnedApp({
                      id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                      ...preset,
                    })
                  }
                  className="rounded-full border px-2.5 py-0.5 text-[11px] hover:bg-black/5"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                >
                  + {preset.name}
                </button>
              ))}
            </div>
          </form>
        )}

        {pinnedApps.length === 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Pin your daily work sites:
            </span>
            {SUGGESTED_WORK_APPS.slice(0, 4).map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() =>
                  onAddPinnedApp({
                    id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    ...preset,
                  })
                }
                className="rounded-full border px-2.5 py-1 text-[11px] font-medium hover:bg-black/5"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
              >
                + {preset.name}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {pinnedApps.map((app) => (
              <div
                key={app.id}
                className="group inline-flex items-center gap-1.5 rounded-full border py-1 pr-2 pl-2.5 text-xs font-medium"
                style={{
                  borderColor: isEink ? '#000000' : 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <button
                  key={app.id}
                  type="button"
                  onClick={() => openLink(app.url, app.name)}
                  className="inline-flex items-center gap-1.5 hover:underline"
                >
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white"
                    style={{ backgroundColor: isEink ? '#000000' : app.color }}
                  >
                    {app.name.slice(0, 1).toUpperCase() || <Globe className="h-3 w-3" />}
                  </span>
                  <span>{app.name}</span>
                  <Globe className="h-3 w-3 opacity-50" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemovePinnedApp(app.id)}
                  aria-label={`Unpin ${app.name}`}
                  className="rounded-full p-0.5 opacity-40 transition hover:bg-red-500/15 hover:text-red-600 hover:opacity-100"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

interface WorkspaceLauncherModalProps {
  open: boolean;
  theme: ThemeMode;
  pinnedApps: PinnedWebApp[];
  onClose: () => void;
  onAddPinnedApp: (app: PinnedWebApp) => void;
  onRemovePinnedApp: (id: string) => void;
  onOpenUrlInApp: (url: string, title?: string) => void;
}

export const WorkspaceLauncherModal: React.FC<WorkspaceLauncherModalProps> = ({
  open,
  theme,
  pinnedApps,
  onClose,
  onAddPinnedApp,
  onRemovePinnedApp,
  onOpenUrlInApp,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Google Workspace & Work Apps"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div
          className="flex items-center justify-between border-b px-6 py-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              <LayoutGrid className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-serif-scribe text-xl font-medium leading-none">
                Workspace Suite &amp; Work Apps
              </h2>
              <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                Launch Google Docs, Sheets, Slides, Meet, recent work files &amp; pinned web apps
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace launcher"
            className="rounded-xl p-2 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <WorkspaceHubContent
            theme={theme}
            pinnedApps={pinnedApps}
            onAddPinnedApp={onAddPinnedApp}
            onRemovePinnedApp={onRemovePinnedApp}
            onOpenUrlInApp={onOpenUrlInApp}
            onAfterOpen={onClose}
          />
        </div>
      </div>
    </div>
  );
};
