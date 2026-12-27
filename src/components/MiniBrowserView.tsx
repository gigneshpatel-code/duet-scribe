import React, { useState } from 'react';
import { BrowserBookmark, ThemeMode } from '../types';
import { normalizeExternalUrl } from '../services/workspaceCatalog';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  Home,
  Lock,
  Plus,
  RotateCw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';

interface BrowserTabState {
  id: string;
  title: string;
  url: string; // '' means Speed Dial start page
  history: string[];
  historyIndex: number;
  forceEmbed?: boolean;
}

interface MiniBrowserViewProps {
  theme: ThemeMode;
  bookmarks: BrowserBookmark[];
  compact?: boolean;
  onAddBookmark: (bm: BrowserBookmark) => void;
  onRemoveBookmark: (id: string) => void;
  onToast: (msg: string) => void;
}

const KNOWN_FRAME_BLOCKED_HOSTS = [
  'google.com',
  'www.google.com',
  'mail.google.com',
  'drive.google.com',
  'docs.google.com',
  'calendar.google.com',
  'gemini.google.com',
  'youtube.com',
  'www.youtube.com',
  'github.com',
  'www.linkedin.com',
  'linkedin.com',
  'x.com',
  'twitter.com',
  'notion.so',
  'www.notion.so',
  'app.slack.com',
  'slack.com',
  'teams.microsoft.com',
  'web.whatsapp.com',
  'chatgpt.com',
  'claude.ai',
  'reddit.com',
  'www.reddit.com',
  'ft.com',
  'www.ft.com',
  'bloomberg.com',
  'www.bloomberg.com',
  'bbc.com',
  'www.bbc.com',
  'bbc.co.uk',
  'www.bbc.co.uk',
  'reuters.com',
  'www.reuters.com',
];

const INLINE_FRIENDLY_SITES: Array<{ title: string; subtitle: string; url: string }> = [
  { title: 'Wikipedia', subtitle: 'Encyclopedia (inline)', url: 'https://en.m.wikipedia.org/wiki/Main_Page' },
  { title: 'OpenStreetMap', subtitle: 'World map (inline)', url: 'https://www.openstreetmap.org/export/embed.html?bbox=54.9%2C24.9%2C55.6%2C25.4&layer=mapnik' },
  { title: 'Archive.org', subtitle: 'Digital library (inline)', url: 'https://archive.org/' },
  { title: 'Wiktionary', subtitle: 'Dictionary (inline)', url: 'https://en.m.wiktionary.org/wiki/Wiktionary:Main_Page' },
  { title: 'Wikinews', subtitle: 'Open news (inline)', url: 'https://en.m.wikinews.org/wiki/Main_Page' },
  { title: 'DevDocs', subtitle: 'Reference docs (inline)', url: 'https://devdocs.io/' },
];

const QUICK_POPOUT_SITES: Array<{ title: string; url: string }> = [
  { title: 'Google Search', url: 'https://www.google.com/' },
  { title: 'YouTube', url: 'https://www.youtube.com/' },
  { title: 'BBC News', url: 'https://www.bbc.com/news' },
  { title: 'Financial Times', url: 'https://www.ft.com/' },
  { title: 'Google Maps', url: 'https://maps.google.com/' },
  { title: 'Google Translate', url: 'https://translate.google.com/' },
];

function extractHost(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function isLikelyFrameBlocked(url: string): boolean {
  const host = extractHost(url);
  if (!host) return false;
  return KNOWN_FRAME_BLOCKED_HOSTS.some(
    (blocked) => host === blocked || host.endsWith(`.${blocked}`)
  );
}

function isUrlLike(input: string): boolean {
  const t = input.trim();
  if (!t || /\s/.test(t)) return false;
  return /^https?:\/\//i.test(t) || /^[a-z0-9-]+(\.[a-z]{2,})+/i.test(t);
}

function friendlyTitleFromUrl(url: string): string {
  if (!url) return 'New Tab';
  const host = extractHost(url).replace(/^www\./, '').replace(/^en\.m\./, '');
  return host || 'Web Page';
}

export const MiniBrowserView: React.FC<MiniBrowserViewProps> = ({
  theme,
  bookmarks,
  compact = false,
  onAddBookmark,
  onRemoveBookmark,
  onToast,
}) => {
  const [tabs, setTabs] = useState<BrowserTabState[]>([
    { id: 'tab_1', title: 'New Tab', url: '', history: [''], historyIndex: 0 },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>('tab_1');
  const [addressInput, setAddressInput] = useState<string>('');
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const isEink = theme === 'eink';

  const openCleanChromeWindow = (url: string) => {
    window.open(
      url,
      'duet_scribe_chrome_window',
      'popup=yes,width=1080,height=760,noopener,noreferrer'
    );
  };

  const updateTab = (id: string, updater: (t: BrowserTabState) => BrowserTabState) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? updater(t) : t)));
  };

  const navigateActiveTab = (rawInput: string, options: { openSearchInPopup?: boolean } = {}) => {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      updateTab(activeTab.id, (t) => ({
        ...t,
        title: 'New Tab',
        url: '',
        forceEmbed: false,
        history: [...t.history.slice(0, t.historyIndex + 1), ''],
        historyIndex: t.historyIndex + 1,
      }));
      setAddressInput('');
      return;
    }

    if (!isUrlLike(trimmed)) {
      const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
      if (options.openSearchInPopup !== false) {
        openCleanChromeWindow(searchUrl);
        onToast(`Opened Google Search for "${trimmed}" in a clean Chrome window.`);
      }
      updateTab(activeTab.id, (t) => ({
        ...t,
        title: `Search: ${trimmed.slice(0, 18)}`,
        url: searchUrl,
        forceEmbed: false,
        history: [...t.history.slice(0, t.historyIndex + 1), searchUrl],
        historyIndex: t.historyIndex + 1,
      }));
      setAddressInput(searchUrl);
      return;
    }

    const finalUrl = normalizeExternalUrl(trimmed);
    updateTab(activeTab.id, (t) => ({
      ...t,
      title: friendlyTitleFromUrl(finalUrl),
      url: finalUrl,
      forceEmbed: false,
      history: [...t.history.slice(0, t.historyIndex + 1), finalUrl],
      historyIndex: t.historyIndex + 1,
    }));
    setAddressInput(finalUrl);
  };

  const switchTab = (tab: BrowserTabState) => {
    setActiveTabId(tab.id);
    setAddressInput(tab.url);
  };

  const createNewTab = () => {
    const id = `tab_${Date.now()}`;
    const created: BrowserTabState = {
      id,
      title: 'New Tab',
      url: '',
      history: [''],
      historyIndex: 0,
    };
    setTabs((prev) => [...prev, created]);
    setActiveTabId(id);
    setAddressInput('');
  };

  const closeTab = (id: string) => {
    if (tabs.length === 1) {
      navigateActiveTab('');
      return;
    }
    const idx = tabs.findIndex((t) => t.id === id);
    const nextTabs = tabs.filter((t) => t.id !== id);
    setTabs(nextTabs);
    if (activeTabId === id) {
      const fallback = nextTabs[Math.max(0, idx - 1)] || nextTabs[0];
      setActiveTabId(fallback.id);
      setAddressInput(fallback.url);
    }
  };

  const goBack = () => {
    if (activeTab.historyIndex <= 0) return;
    const nextIdx = activeTab.historyIndex - 1;
    const nextUrl = activeTab.history[nextIdx];
    updateTab(activeTab.id, (t) => ({
      ...t,
      url: nextUrl,
      title: friendlyTitleFromUrl(nextUrl),
      historyIndex: nextIdx,
      forceEmbed: false,
    }));
    setAddressInput(nextUrl);
  };

  const goForward = () => {
    if (activeTab.historyIndex >= activeTab.history.length - 1) return;
    const nextIdx = activeTab.historyIndex + 1;
    const nextUrl = activeTab.history[nextIdx];
    updateTab(activeTab.id, (t) => ({
      ...t,
      url: nextUrl,
      title: friendlyTitleFromUrl(nextUrl),
      historyIndex: nextIdx,
      forceEmbed: false,
    }));
    setAddressInput(nextUrl);
  };

  const isBookmarked = Boolean(
    activeTab.url && bookmarks.some((b) => b.url.toLowerCase() === activeTab.url.toLowerCase())
  );

  const toggleBookmark = () => {
    if (!activeTab.url) return;
    const existing = bookmarks.find((b) => b.url.toLowerCase() === activeTab.url.toLowerCase());
    if (existing) {
      onRemoveBookmark(existing.id);
      onToast('Removed bookmark.');
    } else {
      onAddBookmark({
        id: `bm_${Date.now()}`,
        title: activeTab.title || friendlyTitleFromUrl(activeTab.url),
        url: activeTab.url,
      });
      onToast(`Bookmarked "${activeTab.title}".`);
    }
  };

  const frameBlocked = Boolean(
    activeTab.url && !activeTab.forceEmbed && isLikelyFrameBlocked(activeTab.url)
  );

  return (
    <div
      className="flex h-full flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      {/* Minimalist Browser Tab Strip */}
      <div
        className="flex items-center gap-1 overflow-x-auto border-b px-2.5 pt-2 pb-0"
        style={{
          backgroundColor: 'var(--bg-app)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => switchTab(tab)}
              className="group flex max-w-[190px] min-w-[100px] cursor-pointer items-center justify-between gap-2 rounded-t-xl border border-b-0 px-3 py-1.5 text-xs transition"
              style={{
                backgroundColor: isActive ? 'var(--bg-surface)' : 'transparent',
                borderColor: isActive ? 'var(--border-hairline)' : 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <Globe className="h-3 w-3 shrink-0 opacity-70" />
                <span className="truncate font-medium">{tab.title}</span>
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tab.id);
                }}
                aria-label={`Close ${tab.title}`}
                className="rounded p-0.5 opacity-55 hover:bg-black/10 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={createNewTab}
          title="New browser tab"
          aria-label="New tab"
          className="mb-1 rounded-lg p-1.5 hover:bg-black/5"
          style={{ color: 'var(--text-muted)' }}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Minimalist Chrome Omnibox Toolbar */}
      <div
        className="flex flex-wrap items-center gap-1.5 border-b px-3 py-2"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={activeTab.historyIndex <= 0}
            onClick={goBack}
            aria-label="Back"
            className="rounded-lg p-1.5 hover:bg-black/5 disabled:opacity-30"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={activeTab.historyIndex >= activeTab.history.length - 1}
            onClick={goForward}
            aria-label="Forward"
            className="rounded-lg p-1.5 hover:bg-black/5 disabled:opacity-30"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            aria-label="Reload page"
            className="rounded-lg p-1.5 hover:bg-black/5"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => navigateActiveTab('')}
            title="Browser Home"
            aria-label="Browser Home"
            className="rounded-lg p-1.5 hover:bg-black/5"
          >
            <Home className="h-3.5 w-3.5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigateActiveTab(addressInput);
          }}
          className="flex min-w-[180px] flex-1 items-center gap-2 rounded-full border px-3 py-1.5"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          {activeTab.url ? (
            <Lock className="h-3.5 w-3.5 shrink-0 opacity-55" />
          ) : (
            <Search className="h-3.5 w-3.5 shrink-0 opacity-55" />
          )}
          <input
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            placeholder="Search Google or enter a web address..."
            className="w-full bg-transparent text-xs outline-none sm:text-sm"
            style={{ color: 'var(--text-primary)' }}
          />
          {activeTab.url && (
            <button
              type="button"
              onClick={toggleBookmark}
              title={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
              aria-label="Bookmark URL"
              className="rounded-full p-0.5 hover:bg-black/5"
              style={{ color: isBookmarked ? 'var(--accent-warm)' : 'var(--text-muted)' }}
            >
              <Star className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>
          )}
        </form>

        {activeTab.url && (
          <button
            type="button"
            onClick={() => openCleanChromeWindow(activeTab.url)}
            title="Open in a clean floating Chrome window"
            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Chrome Window</span>
          </button>
        )}
      </div>

      {/* Browser Viewport */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {!activeTab.url ? (
          /* Minimalist Speed-Dial Start Page */
          <div className="h-full overflow-y-auto px-4 py-8 sm:px-8">
            <div className={`mx-auto space-y-7 ${compact ? 'max-w-xl' : 'max-w-3xl'}`}>
              <div className="text-center">
                <h1 className="font-serif-scribe text-2xl font-medium sm:text-3xl">
                  Minimalist Web
                </h1>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Browse calm reference sites inline, or pop any site into a clean ChromeOS window
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    navigateActiveTab(addressInput);
                  }}
                  className="mx-auto mt-5 flex max-w-xl items-center gap-2 rounded-full border px-4 py-2.5 shadow-sm"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    value={addressInput}
                    onChange={(e) => setAddressInput(e.target.value)}
                    placeholder="Search Google or type a URL (e.g., wikipedia.org)..."
                    className="flex-1 bg-transparent text-sm outline-none"
                    style={{ color: 'var(--text-primary)' }}
                  />
                  <button
                    type="submit"
                    className="rounded-full px-3.5 py-1 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-contrast)',
                    }}
                  >
                    Go
                  </button>
                </form>
              </div>

              {/* Saved Bookmarks */}
              {bookmarks.length > 0 && (
                <section>
                  <div
                    className="mb-2 text-[10px] font-semibold tracking-[0.16em] uppercase"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Your Bookmarks
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {bookmarks.map((bm) => (
                      <div
                        key={bm.id}
                        className="inline-flex items-center gap-1.5 rounded-full border py-1 pr-2 pl-3 text-xs font-medium"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => navigateActiveTab(bm.url)}
                          className="hover:underline"
                        >
                          {bm.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveBookmark(bm.id)}
                          aria-label={`Remove ${bm.title}`}
                          className="rounded-full p-0.5 opacity-45 hover:text-red-600 hover:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Inline-Friendly Reference Sites */}
              <section>
                <div
                  className="mb-2.5 text-[10px] font-semibold tracking-[0.16em] uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Open Directly Inside Duet Scribe
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {INLINE_FRIENDLY_SITES.map((site) => (
                    <button
                      key={site.url}
                      type="button"
                      onClick={() => navigateActiveTab(site.url)}
                      className="rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <div className="text-xs font-semibold">{site.title}</div>
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {site.subtitle}
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Quick Clean Chrome Window Sites */}
              <section>
                <div
                  className="mb-2.5 text-[10px] font-semibold tracking-[0.16em] uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Launch in Clean Chrome Window
                </div>
                <div className="flex flex-wrap gap-2">
                  {QUICK_POPOUT_SITES.map((site) => (
                    <button
                      key={site.url}
                      type="button"
                      onClick={() => openCleanChromeWindow(site.url)}
                      className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition hover:bg-black/5"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <span>{site.title}</span>
                      <ExternalLink className="h-3 w-3 opacity-55" />
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </div>
        ) : frameBlocked ? (
          /* Seamless fallback card for sites that block in-app embedding */
          <div className="flex h-full items-center justify-center p-6">
            <div
              className="w-full max-w-md rounded-3xl border p-7 text-center shadow-sm"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <Globe
                className="mx-auto h-9 w-9"
                style={{ color: isEink ? '#000000' : 'var(--accent-warm)' }}
              />
              <h2 className="font-serif-scribe mt-3 text-xl font-medium">
                {friendlyTitleFromUrl(activeTab.url)}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                For your security, this website prevents embedding inside another app. Launch it in
                a clean, chromeless Chrome window on your Chromebook Duet instead.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openCleanChromeWindow(activeTab.url)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-sm transition hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Clean Chrome Window</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateTab(activeTab.id, (t) => ({ ...t, forceEmbed: true }))
                  }
                  className="rounded-xl border px-3 py-2 text-xs font-medium hover:bg-black/5"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                >
                  Try Inline Anyway
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Live Inline Web Frame */
          <div className="relative h-full w-full bg-white">
            <iframe
              key={`${activeTab.id}_${activeTab.url}_${reloadNonce}`}
              src={activeTab.url}
              title={activeTab.title}
              className="h-full w-full border-0"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
              referrerPolicy="no-referrer"
            />
          </div>
        )}
      </div>
    </div>
  );
};
