import React, { useEffect, useState } from 'react';
import { ActiveTab, BrowserBookmark, ThemeMode } from '../types';
import { normalizeExternalUrl } from '../services/workspaceCatalog';
import {
  ArrowLeft,
  ArrowRight,
  Columns2,
  ExternalLink,
  Globe,
  Home,
  Loader2,
  Lock,
  MapPin,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';

export interface BrowserTabState {
  id: string;
  title: string;
  url: string; // '' = Speed Dial, 'search:<query>' = In-App Search, 'https://...' = Webpage
  history: string[];
  historyIndex: number;
  forceEmbed?: boolean;
}

interface MiniBrowserViewProps {
  theme: ThemeMode;
  bookmarks: BrowserBookmark[];
  tabs: BrowserTabState[];
  activeTabId: string;
  compact?: boolean;
  onChangeTabs: React.Dispatch<React.SetStateAction<BrowserTabState[]>>;
  onChangeActiveTabId: (id: string) => void;
  onAddBookmark: (bm: BrowserBookmark) => void;
  onRemoveBookmark: (id: string) => void;
  onNavigateNativeTab?: (tab: ActiveTab) => void;
  onOpenSplitJournal?: () => void;
  onToast: (msg: string) => void;
}

interface WikiSearchResult {
  pageid: number;
  title: string;
  snippet: string;
}

interface ResolvedInlineView {
  kind: 'embed' | 'strict_blocked';
  embedUrl: string;
  originalUrl: string;
  badge?: string;
  nativeTab?: { tab: ActiveTab; label: string };
}

const STRICT_FRAME_BLOCKED_HOSTS: Array<{
  host: string;
  nativeTab?: { tab: ActiveTab; label: string };
}> = [
  { host: 'mail.google.com', nativeTab: { tab: 'mail', label: 'Open Built-In Mail' } },
  { host: 'calendar.google.com', nativeTab: { tab: 'calendar', label: 'Open Built-In Calendar' } },
  { host: 'gemini.google.com', nativeTab: { tab: 'gemini', label: 'Open Built-In Gemini' } },
  { host: 'drive.google.com', nativeTab: { tab: 'drive', label: 'Open Built-In Drive' } },
  { host: 'google.com' },
  { host: 'www.google.com' },
  { host: 'docs.google.com' },
  { host: 'sheets.google.com' },
  { host: 'slides.google.com' },
  { host: 'meet.google.com' },
  { host: 'keep.google.com' },
  { host: 'contacts.google.com' },
  { host: 'github.com' },
  { host: 'linkedin.com' },
  { host: 'www.linkedin.com' },
  { host: 'x.com' },
  { host: 'twitter.com' },
  { host: 'notion.so' },
  { host: 'www.notion.so' },
  { host: 'slack.com' },
  { host: 'app.slack.com' },
  { host: 'teams.microsoft.com' },
  { host: 'web.whatsapp.com' },
  { host: 'chatgpt.com' },
  { host: 'claude.ai' },
  { host: 'reddit.com' },
  { host: 'www.reddit.com' },
];

const INLINE_START_SITES: Array<{ title: string; subtitle: string; url: string }> = [
  {
    title: 'Wikipedia',
    subtitle: 'Encyclopedia (inline)',
    url: 'https://en.m.wikipedia.org/wiki/Main_Page',
  },
  {
    title: 'Google Maps',
    subtitle: 'Interactive map (inline)',
    url: 'https://maps.google.com/maps?q=Dubai&t=&z=11&ie=UTF8&iwloc=&output=embed',
  },
  {
    title: 'Archive.org',
    subtitle: 'Digital library (inline)',
    url: 'https://archive.org/',
  },
  {
    title: 'Wiktionary',
    subtitle: 'Dictionary (inline)',
    url: 'https://en.m.wiktionary.org/wiki/Wiktionary:Main_Page',
  },
  {
    title: 'Wikinews',
    subtitle: 'Global open news (inline)',
    url: 'https://en.m.wikinews.org/wiki/Main_Page',
  },
  {
    title: 'DevDocs',
    subtitle: 'Reference docs (inline)',
    url: 'https://devdocs.io/',
  },
];

export function isUrlLike(input: string): boolean {
  const t = input.trim();
  if (!t || /\s/.test(t)) return false;
  return /^https?:\/\//i.test(t) || /^[a-z0-9-]+(\.[a-z]{2,})+/i.test(t);
}

export function extractHost(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

export function friendlyTitleFromUrl(url: string): string {
  if (!url) return 'New Tab';
  if (url.startsWith('search:')) {
    const q = url.slice('search:'.length).trim();
    return q ? `Search: ${q.slice(0, 22)}` : 'Web Search';
  }
  const host = extractHost(url).replace(/^www\./, '').replace(/^en\.m\./, '');
  return host || 'Web Page';
}

function resolveInlineView(url: string, forceEmbed?: boolean): ResolvedInlineView {
  let parsed: URL | null = null;
  try {
    parsed = new URL(url);
  } catch {
    return { kind: 'embed', embedUrl: url, originalUrl: url };
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  // 1. Official YouTube inline video player
  if (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtu.be'
  ) {
    let videoId: string | null = null;
    if (host === 'youtu.be') {
      videoId = path.replace(/^\//, '').split('/')[0] || null;
    } else if (path === '/watch') {
      videoId = parsed.searchParams.get('v');
    } else if (path.startsWith('/shorts/')) {
      videoId = path.split('/')[2] || null;
    } else if (path.startsWith('/embed/')) {
      videoId = path.split('/')[2] || null;
    }
    if (videoId && /^[a-zA-Z0-9_-]{6,}$/.test(videoId)) {
      return {
        kind: 'embed',
        embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0`,
        originalUrl: url,
        badge: 'YouTube Inline Player',
      };
    }
    if (!forceEmbed) {
      return { kind: 'strict_blocked', embedUrl: url, originalUrl: url };
    }
  }

  // 2. Official Vimeo inline player
  if (host === 'vimeo.com' || host === 'www.vimeo.com') {
    const m = path.match(/^\/(\d+)/);
    if (m) {
      return {
        kind: 'embed',
        embedUrl: `https://player.vimeo.com/video/${m[1]}`,
        originalUrl: url,
        badge: 'Vimeo Inline Player',
      };
    }
  }

  // 3. Official Google Docs / Sheets / Slides / Forms inline preview
  if (host === 'docs.google.com') {
    const docMatch = path.match(/^\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/);
    if (docMatch) {
      const [, kind, docId] = docMatch;
      const label =
        kind === 'document'
          ? 'Google Doc Preview'
          : kind === 'spreadsheets'
            ? 'Google Sheet Preview'
            : 'Google Slides Preview';
      return {
        kind: 'embed',
        embedUrl: `https://docs.google.com/${kind}/d/${docId}/preview`,
        originalUrl: url,
        badge: label,
      };
    }
    if (path.includes('/forms/d/')) {
      const embedded = url.includes('embedded=true')
        ? url
        : `${url}${url.includes('?') ? '&' : '?'}embedded=true`;
      return {
        kind: 'embed',
        embedUrl: embedded,
        originalUrl: url,
        badge: 'Google Form',
      };
    }
  }

  // 4. Official Google Drive file preview
  if (host === 'drive.google.com') {
    const fileMatch = path.match(/^\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch) {
      return {
        kind: 'embed',
        embedUrl: `https://drive.google.com/file/d/${fileMatch[1]}/preview`,
        originalUrl: url,
        badge: 'Google Drive Preview',
      };
    }
  }

  // 5. Official Google Maps inline embed
  if (host === 'maps.google.com' || (host.endsWith('google.com') && path.startsWith('/maps'))) {
    if (parsed.searchParams.get('output') === 'embed') {
      return { kind: 'embed', embedUrl: url, originalUrl: url, badge: 'Google Maps' };
    }
    const q =
      parsed.searchParams.get('q') ||
      path.match(/\/maps\/place\/([^/]+)/)?.[1]?.replace(/\+/g, ' ') ||
      path.match(/\/maps\/search\/([^/]+)/)?.[1]?.replace(/\+/g, ' ') ||
      'Dubai';
    return {
      kind: 'embed',
      embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(decodeURIComponent(q))}&t=&z=12&ie=UTF8&iwloc=&output=embed`,
      originalUrl: url,
      badge: 'Google Maps',
    };
  }

  // 6. Strict auth/anti-iframe domains (only when not forced inline)
  if (!forceEmbed) {
    const blockedEntry = STRICT_FRAME_BLOCKED_HOSTS.find(
      (entry) => host === entry.host || host.endsWith(`.${entry.host}`)
    );
    if (blockedEntry) {
      return {
        kind: 'strict_blocked',
        embedUrl: url,
        originalUrl: url,
        nativeTab: blockedEntry.nativeTab,
      };
    }
  }

  // 7. Default: load directly inside Duet Scribe!
  return {
    kind: 'embed',
    embedUrl: url,
    originalUrl: url,
  };
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

export const MiniBrowserView: React.FC<MiniBrowserViewProps> = ({
  theme,
  bookmarks,
  tabs,
  activeTabId,
  compact = false,
  onChangeTabs,
  onChangeActiveTabId,
  onAddBookmark,
  onRemoveBookmark,
  onNavigateNativeTab,
  onOpenSplitJournal,
  onToast,
}) => {
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const [addressInput, setAddressInput] = useState<string>(() =>
    activeTab?.url.startsWith('search:')
      ? activeTab.url.slice('search:'.length)
      : activeTab?.url || ''
  );
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  // In-App Search results state
  const [searchResults, setSearchResults] = useState<WikiSearchResult[]>([]);
  const [searching, setSearching] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const isEink = theme === 'eink';
  const activeUrl = activeTab?.url || '';
  const searchQuery = activeUrl.startsWith('search:')
    ? activeUrl.slice('search:'.length).trim()
    : '';

  // Keep omnibox synced when activeTab changes (e.g. from external link routing)
  useEffect(() => {
    setAddressInput(
      activeUrl.startsWith('search:') ? activeUrl.slice('search:'.length) : activeUrl
    );
  }, [activeTab?.id, activeUrl]);

  // Run inline search when viewing a search:<query> tab
  useEffect(() => {
    if (!searchQuery) {
      setSearchResults([]);
      setSearchError(null);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    setSearchError(null);
    fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&utf8=&format=json&origin=*&srlimit=10&srsearch=${encodeURIComponent(
        searchQuery
      )}`
    )
      .then((res) => {
        if (!res.ok) throw new Error('Could not load search results.');
        return res.json();
      })
      .then((data: { query?: { search?: WikiSearchResult[] } }) => {
        if (cancelled) return;
        setSearchResults(data.query?.search || []);
      })
      .catch(() => {
        if (cancelled) return;
        setSearchError('Offline or unable to reach instant reference search right now.');
      })
      .finally(() => {
        if (!cancelled) setSearching(false);
      });

    return () => {
      cancelled = true;
    };
  }, [searchQuery, reloadNonce]);

  const openCleanChromeWindow = (url: string) => {
    window.open(
      url,
      'duet_scribe_chrome_window',
      'popup=yes,width=1080,height=760,noopener,noreferrer'
    );
  };

  const updateTab = (id: string, updater: (t: BrowserTabState) => BrowserTabState) => {
    onChangeTabs((prev) => prev.map((t) => (t.id === id ? updater(t) : t)));
  };

  const navigateActiveTab = (rawInput: string) => {
    if (!activeTab) return;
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

    if (!isUrlLike(trimmed) && !trimmed.startsWith('search:')) {
      const internalSearchUrl = `search:${trimmed}`;
      updateTab(activeTab.id, (t) => ({
        ...t,
        title: `Search: ${trimmed.slice(0, 20)}`,
        url: internalSearchUrl,
        forceEmbed: false,
        history: [...t.history.slice(0, t.historyIndex + 1), internalSearchUrl],
        historyIndex: t.historyIndex + 1,
      }));
      setAddressInput(trimmed);
      return;
    }

    const finalUrl = trimmed.startsWith('search:') ? trimmed : normalizeExternalUrl(trimmed);
    updateTab(activeTab.id, (t) => ({
      ...t,
      title: friendlyTitleFromUrl(finalUrl),
      url: finalUrl,
      forceEmbed: false,
      history: [...t.history.slice(0, t.historyIndex + 1), finalUrl],
      historyIndex: t.historyIndex + 1,
    }));
    setAddressInput(finalUrl.startsWith('search:') ? finalUrl.slice('search:'.length) : finalUrl);
  };

  const switchTab = (tab: BrowserTabState) => {
    onChangeActiveTabId(tab.id);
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
    onChangeTabs((prev) => [...prev, created]);
    onChangeActiveTabId(id);
    setAddressInput('');
  };

  const closeTab = (id: string) => {
    if (tabs.length === 1) {
      navigateActiveTab('');
      return;
    }
    const idx = tabs.findIndex((t) => t.id === id);
    const nextTabs = tabs.filter((t) => t.id !== id);
    onChangeTabs(nextTabs);
    if (activeTabId === id) {
      const fallback = nextTabs[Math.max(0, idx - 1)] || nextTabs[0];
      onChangeActiveTabId(fallback.id);
    }
  };

  const goBack = () => {
    if (!activeTab || activeTab.historyIndex <= 0) return;
    const nextIdx = activeTab.historyIndex - 1;
    const nextUrl = activeTab.history[nextIdx];
    updateTab(activeTab.id, (t) => ({
      ...t,
      url: nextUrl,
      title: friendlyTitleFromUrl(nextUrl),
      historyIndex: nextIdx,
      forceEmbed: false,
    }));
  };

  const goForward = () => {
    if (!activeTab || activeTab.historyIndex >= activeTab.history.length - 1) return;
    const nextIdx = activeTab.historyIndex + 1;
    const nextUrl = activeTab.history[nextIdx];
    updateTab(activeTab.id, (t) => ({
      ...t,
      url: nextUrl,
      title: friendlyTitleFromUrl(nextUrl),
      historyIndex: nextIdx,
      forceEmbed: false,
    }));
  };

  const isRealUrl = Boolean(activeUrl && !activeUrl.startsWith('search:'));
  const isBookmarked = Boolean(
    isRealUrl && bookmarks.some((b) => b.url.toLowerCase() === activeUrl.toLowerCase())
  );

  const toggleBookmark = () => {
    if (!isRealUrl || !activeTab) return;
    const existing = bookmarks.find((b) => b.url.toLowerCase() === activeUrl.toLowerCase());
    if (existing) {
      onRemoveBookmark(existing.id);
      onToast('Removed bookmark.');
    } else {
      onAddBookmark({
        id: `bm_${Date.now()}`,
        title: activeTab.title || friendlyTitleFromUrl(activeUrl),
        url: activeUrl,
      });
      onToast(`Bookmarked "${activeTab.title}".`);
    }
  };

  const resolvedView = isRealUrl ? resolveInlineView(activeUrl, activeTab?.forceEmbed) : null;

  return (
    <div
      className="flex h-full flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      {/* Persistent Minimalist Browser Tab Strip */}
      <div
        className="flex items-center gap-1 overflow-x-auto border-b px-2.5 pt-2 pb-0"
        style={{
          backgroundColor: 'var(--bg-app)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab?.id;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => switchTab(tab)}
              className="group flex max-w-[200px] min-w-[100px] cursor-pointer items-center justify-between gap-2 rounded-t-xl border border-b-0 px-3 py-1.5 text-xs transition"
              style={{
                backgroundColor: isActive ? 'var(--bg-surface)' : 'transparent',
                borderColor: isActive ? 'var(--border-hairline)' : 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                {tab.url.startsWith('search:') ? (
                  <Search className="h-3 w-3 shrink-0 opacity-70" />
                ) : (
                  <Globe className="h-3 w-3 shrink-0 opacity-70" />
                )}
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

      {/* Minimalist Omnibox Toolbar */}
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
            disabled={!activeTab || activeTab.historyIndex <= 0}
            onClick={goBack}
            aria-label="Back"
            className="rounded-lg p-1.5 hover:bg-black/5 disabled:opacity-30"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!activeTab || activeTab.historyIndex >= activeTab.history.length - 1}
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
          {isRealUrl ? (
            <Lock className="h-3.5 w-3.5 shrink-0 opacity-55" />
          ) : (
            <Search className="h-3.5 w-3.5 shrink-0 opacity-55" />
          )}
          <input
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            placeholder="Search or enter any web address to open inside Duet Scribe..."
            className="w-full bg-transparent text-xs outline-none sm:text-sm"
            style={{ color: 'var(--text-primary)' }}
          />
          {isRealUrl && (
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

        {!compact && onOpenSplitJournal && isRealUrl && (
          <button
            type="button"
            onClick={onOpenSplitJournal}
            title="Open Today's Journal side-by-side with this webpage"
            className="hidden items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium hover:bg-black/5 lg:inline-flex"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span>Notes Split</span>
          </button>
        )}

        {isRealUrl && (
          <button
            type="button"
            onClick={() => openCleanChromeWindow(activeUrl)}
            title="If this site restricts in-app embedding, pop it into a clean Chrome window"
            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Pop Out</span>
          </button>
        )}
      </div>

      {/* Browser Viewport */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {!activeUrl ? (
          /* Minimalist Speed-Dial Start Page */
          <div className="h-full overflow-y-auto px-4 py-8 sm:px-8">
            <div className={`mx-auto space-y-7 ${compact ? 'max-w-xl' : 'max-w-3xl'}`}>
              <div className="text-center">
                <h1 className="font-serif-scribe text-2xl font-medium sm:text-3xl">
                  Built-In Web
                </h1>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Webpages, YouTube videos, Google Maps, and Google Docs previews open right inside
                  Duet Scribe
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
                    placeholder="Search inside Duet Scribe or paste any URL..."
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
                    Open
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

              {/* Open Directly Inside Duet Scribe */}
              <section>
                <div
                  className="mb-2.5 text-[10px] font-semibold tracking-[0.16em] uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Open Directly Inside Duet Scribe
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {INLINE_START_SITES.map((site) => (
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
            </div>
          </div>
        ) : searchQuery ? (
          /* Built-In Search View (stays inside Duet Scribe!) */
          <div className="h-full overflow-y-auto px-4 py-6 sm:px-8">
            <div className={`mx-auto space-y-5 ${compact ? 'max-w-xl' : 'max-w-3xl'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div
                    className="text-[10px] font-semibold tracking-[0.16em] uppercase"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    In-App Search
                  </div>
                  <h2 className="font-serif-scribe mt-0.5 text-xl font-medium">
                    “{searchQuery}”
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {onNavigateNativeTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateNativeTab('gemini')}
                      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium hover:bg-black/5"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent-warm)' }} />
                      <span>Ask Gemini</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      navigateActiveTab(
                        `https://maps.google.com/maps?q=${encodeURIComponent(searchQuery)}&t=&z=12&ie=UTF8&iwloc=&output=embed`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium hover:bg-black/5"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Map Inline</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openCleanChromeWindow(
                        `https://www.google.com/search?q=${encodeURIComponent(searchQuery)}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-contrast)',
                    }}
                  >
                    <span>Google Results</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {searching ? (
                <div
                  className="flex items-center gap-2 py-8 text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Searching encyclopedia &amp; reference pages...</span>
                </div>
              ) : searchError ? (
                <div
                  className="rounded-2xl border p-4 text-xs"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {searchError}
                </div>
              ) : searchResults.length === 0 ? (
                <div
                  className="rounded-2xl border p-5 text-xs"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  No instant Wikipedia pages matched “{searchQuery}”. Tap{' '}
                  <strong>Google Results</strong> above for full web results or{' '}
                  <strong>Ask Gemini</strong> for an instant in-app answer.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {searchResults.map((res) => {
                    const articleUrl = `https://en.m.wikipedia.org/wiki/${encodeURIComponent(
                      res.title.replace(/ /g, '_')
                    )}`;
                    return (
                      <button
                        key={res.pageid}
                        type="button"
                        onClick={() => navigateActiveTab(articleUrl)}
                        className="block w-full rounded-2xl border p-4 text-left transition hover:-translate-y-0.5"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{res.title}</span>
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: 'var(--bg-subtle)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            Opens inline
                          </span>
                        </div>
                        <p
                          className="mt-1 line-clamp-2 text-xs leading-relaxed"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {stripHtmlTags(res.snippet)}…
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : resolvedView?.kind === 'strict_blocked' ? (
          /* Friendly card for sites whose server blocks iframe embedding */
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
                {activeTab?.title || friendlyTitleFromUrl(activeUrl)}
              </h2>
              <p
                className="mt-1.5 text-xs leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                This website’s own security header prevents browsers from loading it inside an
                embedded frame.
                {resolvedView.nativeTab
                  ? ' You can use Duet Scribe’s native built-in view or open it in a clean Chrome window.'
                  : ' Open it in a clean floating Chrome window or try loading inline anyway.'}
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {resolvedView.nativeTab && onNavigateNativeTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateNativeTab(resolvedView.nativeTab!.tab)}
                    className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-sm transition hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-contrast)',
                    }}
                  >
                    <span>{resolvedView.nativeTab.label}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openCleanChromeWindow(activeUrl)}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-semibold transition hover:bg-black/5"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: resolvedView.nativeTab ? 'transparent' : 'var(--accent)',
                    color: resolvedView.nativeTab ? 'var(--text-primary)' : 'var(--accent-contrast)',
                  }}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Chrome Window</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    activeTab && updateTab(activeTab.id, (t) => ({ ...t, forceEmbed: true }))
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
          /* Live Inline Web Frame inside Duet Scribe */
          <div className="flex h-full w-full flex-col">
            <div
              className="flex items-center justify-between gap-2 border-b px-3 py-1 text-[11px]"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-muted)',
              }}
            >
              <span className="truncate">
                {resolvedView?.badge ? (
                  <>
                    <strong style={{ color: 'var(--text-primary)' }}>{resolvedView.badge}</strong>
                    {' · '}Viewing inside Duet Scribe
                  </>
                ) : (
                  'Viewing inside Duet Scribe — if this site blocks embedding and looks blank, tap Pop Out.'
                )}
              </span>
              <button
                type="button"
                onClick={() => openCleanChromeWindow(activeUrl)}
                className="shrink-0 font-semibold hover:underline"
                style={{ color: 'var(--accent-warm)' }}
              >
                {resolvedView?.badge?.includes('Google') ? 'Edit in Chrome ↗' : 'Pop Out ↗'}
              </button>
            </div>
            <div className="relative min-h-0 flex-1 bg-white">
              <iframe
                key={`${activeTab?.id}_${resolvedView?.embedUrl || activeUrl}_${reloadNonce}`}
                src={resolvedView?.embedUrl || activeUrl}
                title={activeTab?.title || 'Web Page'}
                className="h-full w-full border-0"
                allow="autoplay; fullscreen; picture-in-picture; clipboard-write"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
