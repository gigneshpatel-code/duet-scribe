import React, { useEffect, useMemo, useState } from 'react';
import {
  ActiveTab,
  DailyPapersFeed,
  Notebook,
  PdfBook,
  PinnedWebApp,
  ThemeMode,
  WorkMode,
} from '../types';
import { GOOGLE_WORKSPACE_APPS, WORKSPACE_QUICK_CREATE } from '../services/workspaceCatalog';
import {
  BookOpen,
  Briefcase,
  Calendar,
  Cloud,
  Columns2,
  Contrast,
  ExternalLink,
  Feather,
  Globe,
  LayoutGrid,
  Mail,
  Maximize2,
  Music2,
  Newspaper,
  NotebookPen,
  Scissors,
  Search,
  Sparkles,
  StickyNote,
  X,
} from 'lucide-react';

interface CommandSearchModalProps {
  open: boolean;
  books: PdfBook[];
  notebooks: Notebook[];
  dailyFeed: DailyPapersFeed | null;
  pinnedApps: PinnedWebApp[];
  onClose: () => void;
  onOpenBook: (book: PdfBook, targetPage?: number) => void;
  onOpenNotebook: (id: string, pageIndex?: number) => void;
  onOpenTodaysPage: () => void;
  onOpenDailyPaper: (editionId?: string) => void;
  onOpenWorkspaceLauncher: () => void;
  onOpenUrlInApp: (urlOrQuery: string, title?: string) => void;
  onToggleSpotify: () => void;
  onSelectWorkMode: (mode: WorkMode) => void;
  onToggleSplitScreen: () => void;
  onNavigate: (tab: ActiveTab) => void;
  onSelectTheme: (theme: ThemeMode) => void;
  onToggleFullscreen: () => void;
}

interface SearchHit {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandSearchModal: React.FC<CommandSearchModalProps> = ({
  open,
  books,
  notebooks,
  dailyFeed,
  pinnedApps,
  onClose,
  onOpenBook,
  onOpenNotebook,
  onOpenTodaysPage,
  onOpenDailyPaper,
  onOpenWorkspaceLauncher,
  onOpenUrlInApp,
  onToggleSpotify,
  onSelectWorkMode,
  onToggleSplitScreen,
  onNavigate,
  onSelectTheme,
  onToggleFullscreen,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const results: SearchHit[] = [];

    // 1. Books (PDF & EPUB) + Sticky notes inside books
    for (const book of books) {
      const hay = `${book.title} ${book.author} ${book.folder || ''}`.toLowerCase();
      if (!q || hay.includes(q)) {
        results.push({
          id: `book_${book.id}`,
          category: book.format === 'epub' ? 'EPUB Book' : 'PDF Book',
          title: book.title,
          subtitle: `${book.author}${book.folder ? ` • ${book.folder}` : ''} • Page ${book.currentPage}/${book.pageCount}`,
          icon: <BookOpen className="h-4 w-4" />,
          run: () => onOpenBook(book),
        });
      }

      if (q) {
        for (const [pgStr, ann] of Object.entries(book.annotations || {})) {
          for (const note of ann.notes || []) {
            if (note.text.toLowerCase().includes(q)) {
              const pg = Number(pgStr);
              results.push({
                id: `sn_${book.id}_${note.id}`,
                category: 'Highlight Note',
                title: note.text.slice(0, 80),
                subtitle: `${book.title} — Page ${pg}`,
                icon: <StickyNote className="h-4 w-4" />,
                run: () => onOpenBook(book, pg),
              });
            }
          }
        }
      }
    }

    // 2. Notebooks + Clipped Daily Papers stories + Daily Journal pages + Notebook notes
    for (const nb of notebooks) {
      const hay = `${nb.title} ${nb.folder}`.toLowerCase();
      if (!q || hay.includes(q)) {
        results.push({
          id: `nb_${nb.id}`,
          category: 'Notebook',
          title: nb.title,
          subtitle: `${nb.folder} • ${nb.pages.length} ${nb.pages.length === 1 ? 'page' : 'pages'}`,
          icon: <NotebookPen className="h-4 w-4" />,
          run: () => onOpenNotebook(nb.id),
        });
      }

      if (q) {
        nb.pages.forEach((pg, idx) => {
          if (
            pg.clipping &&
            `${pg.clipping.title} ${pg.clipping.body} ${pg.clipping.source}`.toLowerCase().includes(q)
          ) {
            results.push({
              id: `clip_${nb.id}_${pg.id}`,
              category: 'Clipping',
              title: pg.clipping.title,
              subtitle: `${nb.title} • Page ${idx + 1} (${pg.clipping.source})`,
              icon: <Scissors className="h-4 w-4" />,
              run: () => onOpenNotebook(nb.id, idx),
            });
          } else if (pg.heading && pg.heading.toLowerCase().includes(q)) {
            results.push({
              id: `hd_${nb.id}_${pg.id}`,
              category: 'Journal Page',
              title: pg.heading,
              subtitle: `${nb.title} • Page ${idx + 1}`,
              icon: <Feather className="h-4 w-4" />,
              run: () => onOpenNotebook(nb.id, idx),
            });
          }
          for (const note of pg.notes || []) {
            if (note.text.toLowerCase().includes(q)) {
              results.push({
                id: `nbn_${nb.id}_${note.id}`,
                category: 'Notebook Note',
                title: note.text.slice(0, 80),
                subtitle: `${nb.title} • Page ${idx + 1}`,
                icon: <StickyNote className="h-4 w-4" />,
                run: () => onOpenNotebook(nb.id, idx),
              });
            }
          }
        });
      }
    }

    // 3. Google Workspace Suite + Instant Create + Pinned Work Apps
    if (q) {
      for (const item of WORKSPACE_QUICK_CREATE) {
        if (`${item.label} google workspace create`.toLowerCase().includes(q)) {
          results.push({
            id: `ws_new_${item.id}`,
            category: 'Workspace',
            title: item.label,
            subtitle: `Open inside Duet Scribe (${item.url.replace('https://', '')})`,
            icon: <ExternalLink className="h-4 w-4" />,
            run: () => onOpenUrlInApp(item.url, item.label),
          });
        }
      }
      for (const app of GOOGLE_WORKSPACE_APPS) {
        if (`${app.name} ${app.shortDesc} workspace`.toLowerCase().includes(q)) {
          results.push({
            id: `ws_${app.id}`,
            category: 'Workspace',
            title: app.name,
            subtitle: app.shortDesc,
            icon: <LayoutGrid className="h-4 w-4" />,
            run: () => onOpenUrlInApp(app.url, app.name),
          });
        }
      }
      for (const pin of pinnedApps) {
        if (`${pin.name} ${pin.url}`.toLowerCase().includes(q)) {
          results.push({
            id: `pin_${pin.id}`,
            category: 'Pinned App',
            title: pin.name,
            subtitle: pin.url.replace(/^https?:\/\//, ''),
            icon: <Globe className="h-4 w-4" />,
            run: () => onOpenUrlInApp(pin.url, pin.name),
          });
        }
      }
    }

    // 4. Daily Papers stories
    for (const ed of (dailyFeed?.editions || []).slice(0, 4)) {
      for (const sec of ed.sections) {
        for (const art of sec.articles) {
          if (
            q &&
            (art.title.toLowerCase().includes(q) ||
              art.summary.toLowerCase().includes(q) ||
              art.source.toLowerCase().includes(q))
          ) {
            results.push({
              id: `art_${ed.id}_${art.id}`,
              category: 'Daily Papers',
              title: art.title,
              subtitle: `${art.source} • ${ed.displayDate} (${ed.period})`,
              icon: <Newspaper className="h-4 w-4" />,
              run: () => onOpenDailyPaper(ed.id),
            });
          }
        }
      }
    }

    // 5. Quick OS Actions
    const actions: SearchHit[] = [
      {
        id: 'act_today_page',
        category: 'Journal',
        title: "Open Today's Daily Journal Page",
        subtitle: 'Top 3 priorities, freehand notes & evening reflection',
        icon: <Feather className="h-4 w-4" />,
        run: onOpenTodaysPage,
      },
      {
        id: 'act_gemini',
        category: 'AI Assistant',
        title: 'Open Direct Gemini Chat',
        subtitle: 'Ask Gemini, draft emails, summarize briefings & save replies to Notebooks',
        icon: <Sparkles className="h-4 w-4" />,
        run: () => onNavigate('gemini'),
      },
      {
        id: 'act_browser',
        category: 'Browser',
        title: 'Open Minimalist Web Browser',
        subtitle: 'Calm multi-tab browser, bookmarks & ChromeOS pop-out windows',
        icon: <Globe className="h-4 w-4" />,
        run: () => onNavigate('browser'),
      },
      {
        id: 'act_spotify',
        category: 'Music',
        title: 'Open Spotify Player',
        subtitle: 'Focus playlists & pinned Spotify albums/podcasts (plays in background)',
        icon: <Music2 className="h-4 w-4" />,
        run: onToggleSpotify,
      },
      {
        id: 'act_workspace',
        category: 'Workspace',
        title: 'Open Google Workspace Suite & Recent Docs',
        subtitle: 'Docs, Sheets, Slides, Meet, Keep & pinned work apps',
        icon: <LayoutGrid className="h-4 w-4" />,
        run: onOpenWorkspaceLauncher,
      },
      {
        id: 'act_split',
        category: 'OS Layout',
        title: 'Toggle Split-Screen Multitasking',
        subtitle: 'Run Gemini, Web, Calendar, Mail, Journal, or Workspace side-by-side',
        icon: <Columns2 className="h-4 w-4" />,
        run: onToggleSplitScreen,
      },
      {
        id: 'act_mode_work',
        category: 'Focus Mode',
        title: 'Switch to Work Mode',
        subtitle: 'Highlight Mail, Calendar, Google Workspace & pinned apps',
        icon: <Briefcase className="h-4 w-4" />,
        run: () => onSelectWorkMode('work'),
      },
      {
        id: 'act_mode_reading',
        category: 'Focus Mode',
        title: 'Switch to Reading Sanctuary Mode',
        subtitle: 'Hide Mail & Calendar for pure distraction-free Kindle reading',
        icon: <BookOpen className="h-4 w-4" />,
        run: () => onSelectWorkMode('reading'),
      },
      {
        id: 'act_papers',
        category: 'Navigate',
        title: 'Open The Daily Papers',
        subtitle: 'Morning & Evening Global News, Markets & Diary',
        icon: <Newspaper className="h-4 w-4" />,
        run: () => onNavigate('papers'),
      },
      {
        id: 'act_cal',
        category: 'Navigate',
        title: 'Open Calendar & Tasks',
        subtitle: 'Monthly planner & Google Tasks',
        icon: <Calendar className="h-4 w-4" />,
        run: () => onNavigate('calendar'),
      },
      {
        id: 'act_mail',
        category: 'Navigate',
        title: 'Open Mail (Gmail)',
        subtitle: 'Read, reply, compose & import PDF attachments',
        icon: <Mail className="h-4 w-4" />,
        run: () => onNavigate('mail'),
      },
      {
        id: 'act_drive',
        category: 'Navigate',
        title: 'Open Google Drive & Sync',
        subtitle: 'Send to Duet Scribe inbox & cross-device backup',
        icon: <Cloud className="h-4 w-4" />,
        run: () => onNavigate('drive'),
      },
      {
        id: 'act_eink',
        category: 'Display',
        title: 'Switch to True E-Ink Mode',
        subtitle: 'Pure monochrome high-contrast mode with zero animations',
        icon: <Contrast className="h-4 w-4" />,
        run: () => onSelectTheme('eink'),
      },
      {
        id: 'act_fs',
        category: 'Display',
        title: 'Toggle Fullscreen Focus Mode',
        subtitle: 'Distraction-free full-tablet view',
        icon: <Maximize2 className="h-4 w-4" />,
        run: onToggleFullscreen,
      },
    ];

    for (const act of actions) {
      if (!q || `${act.title} ${act.subtitle}`.toLowerCase().includes(q)) {
        results.push(act);
      }
    }

    return results.slice(0, 16);
  }, [
    books,
    dailyFeed,
    notebooks,
    onNavigate,
    onOpenBook,
    onOpenDailyPaper,
    onOpenNotebook,
    onOpenTodaysPage,
    onOpenWorkspaceLauncher,
    onSelectTheme,
    onSelectWorkMode,
    onToggleFullscreen,
    onToggleSplitScreen,
    onToggleSpotify,
    pinnedApps,
    query,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const execute = (hit: SearchHit) => {
    hit.run();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-16 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Universal Search"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div
          className="flex items-center gap-3 border-b px-4 py-3"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => Math.min(hits.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && hits[activeIndex]) {
                e.preventDefault();
                execute(hits[activeIndex]);
              }
            }}
            placeholder="Search books, notebooks, sticky notes, Daily Papers, or commands..."
            className="flex-1 bg-transparent text-sm outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          <button type="button" onClick={onClose} className="rounded-lg p-1 hover:bg-black/5">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {hits.length === 0 ? (
            <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              No matching books, notes, or stories found.
            </div>
          ) : (
            hits.map((hit, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={hit.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => execute(hit)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition"
                  style={{
                    backgroundColor: selected ? 'var(--bg-subtle)' : 'transparent',
                  }}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span style={{ color: 'var(--accent-warm)' }}>{hit.icon}</span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{hit.title}</div>
                      <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                        {hit.subtitle}
                      </div>
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {hit.category}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
