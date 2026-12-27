import React, { useEffect, useState } from 'react';
import {
  ActiveTab,
  CalendarEventItem,
  DailyPaperEdition,
  Notebook,
  PdfBook,
  PinnedWebApp,
  ThemeMode,
  WorkMode,
  WorkspaceFileItem,
} from '../types';
import { hasValidAccessToken, initGoogleAuth } from '../services/googleAuth';
import { fetchBriefingCalendarEvents } from '../services/googleCalendar';
import { listRecentWorkspaceFiles } from '../services/googleDrive';
import {
  describeWorkspaceMime,
  GOOGLE_WORKSPACE_APPS,
  WORKSPACE_QUICK_CREATE,
} from '../services/workspaceCatalog';
import { NotebookThumb } from './NotebookThumb';
import { SplitCompanionTab } from './SplitCompanionPane';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Clock,
  Cloud,
  CloudSun,
  Columns2,
  ExternalLink,
  Feather,
  FileText,
  Globe,
  LayoutGrid,
  Mail,
  Moon,
  Music2,
  Newspaper,
  NotebookPen,
  PenLine,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';

interface DeskHomeViewProps {
  books: PdfBook[];
  notebooks: Notebook[];
  latestEdition: DailyPaperEdition | null;
  theme: ThemeMode;
  workMode: WorkMode;
  pinnedApps: PinnedWebApp[];
  onNavigate: (tab: ActiveTab) => void;
  onOpenBook: (book: PdfBook) => void;
  onOpenNotebook: (id: string) => void;
  onOpenTodaysPage: () => void;
  onOpenQuickNote: () => void;
  onOpenSearch: () => void;
  onOpenWorkspaceLauncher: () => void;
  onToggleSpotify: () => void;
  onOpenSplitPreset: (primary: ActiveTab, companion: SplitCompanionTab) => void;
}

const COVER_TONES: Record<
  Notebook['coverTone'],
  { bg: string; spine: string; text: string; ribbon: string }
> = {
  charcoal: { bg: '#2C2B28', spine: '#1E1D1B', text: '#FAF6EE', ribbon: '#C9964C' },
  linen: { bg: '#ECE4D2', spine: '#D9CEB5', text: '#26221C', ribbon: '#9E3E2E' },
  sage: { bg: '#4B6A57', spine: '#385242', text: '#F4F8F5', ribbon: '#E2BD75' },
  terracotta: { bg: '#A05242', spine: '#803E31', text: '#FBF4F1', ribbon: '#E8CA8B' },
  slate: { bg: '#3E5972', spine: '#2E4458', text: '#F1F6FA', ribbon: '#DFAD62' },
};

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatEventTime(ev: CalendarEventItem): string {
  if (ev.isAllDay) return 'All day';
  return new Date(ev.startIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const DeskHomeView: React.FC<DeskHomeViewProps> = ({
  books,
  notebooks,
  latestEdition,
  theme,
  workMode,
  pinnedApps,
  onNavigate,
  onOpenBook,
  onOpenNotebook,
  onOpenTodaysPage,
  onOpenQuickNote,
  onOpenSearch,
  onOpenWorkspaceLauncher,
  onToggleSpotify,
  onOpenSplitPreset,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [todayEvents, setTodayEvents] = useState<CalendarEventItem[]>([]);
  const [recentDocs, setRecentDocs] = useState<WorkspaceFileItem[]>([]);
  const [calendarSignedIn, setCalendarSignedIn] = useState<boolean>(hasValidAccessToken());

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    initGoogleAuth();
    if (!hasValidAccessToken()) return;
    setCalendarSignedIn(true);
    fetchBriefingCalendarEvents({ interactive: false })
      .then((res) => setTodayEvents(res.today))
      .catch(() => {});
    listRecentWorkspaceFiles({ interactive: false, pageSize: 4 })
      .then((files) => setRecentDocs(files))
      .catch(() => {});
  }, []);

  const isEink = theme === 'eink';
  const isDark = theme === 'dark';
  const isLight = theme === 'paper';
  const isReadingMode = workMode === 'reading';
  const hour = now.getHours();
  const recentBooks = books.slice(0, 4);
  const recentNotebooks = notebooks.slice(0, 4);

  const dateLine = now.toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const timeLine = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // Bright, clean surface tokens for Paper mode while honouring Sepia / Dark / E-Ink
  const pageBg = isLight ? '#FAF9F6' : 'var(--bg-app)';
  const cardBg = isLight ? '#FFFFFF' : 'var(--bg-surface)';
  const softBorder = isEink
    ? '#000000'
    : isLight
      ? '#EAE5DC'
      : 'var(--border-hairline)';
  const softShadow = isEink
    ? 'none'
    : isLight
      ? '0 2px 14px rgba(34, 38, 30, 0.04)'
      : 'var(--shadow-soft)';

  const quickApps: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    dotColor: string;
    readingVisible?: boolean;
  }> = [
    {
      id: 'library',
      label: 'Library',
      icon: <BookOpen className="h-4 w-4" />,
      dotColor: isDark ? '#E3B06A' : '#A66B24',
      readingVisible: true,
    },
    {
      id: 'papers',
      label: 'Daily Papers',
      icon: <Newspaper className="h-4 w-4" />,
      dotColor: isDark ? '#E28A8A' : '#8C232B',
      readingVisible: true,
    },
    {
      id: 'calendar',
      label: 'Calendar',
      icon: <Calendar className="h-4 w-4" />,
      dotColor: isDark ? '#8BD0A5' : '#3A6F4F',
    },
    {
      id: 'mail',
      label: 'Mail',
      icon: <Mail className="h-4 w-4" />,
      dotColor: isDark ? '#8DBBF2' : '#2F5F98',
    },
    {
      id: 'notebooks',
      label: 'Notebooks',
      icon: <NotebookPen className="h-4 w-4" />,
      dotColor: isDark ? '#E39A88' : '#9E4B3B',
      readingVisible: true,
    },
    {
      id: 'gemini',
      label: 'Gemini',
      icon: <Sparkles className="h-4 w-4" />,
      dotColor: isDark ? '#93C5FD' : '#2563EB',
    },
    {
      id: 'browser',
      label: 'Web',
      icon: <Globe className="h-4 w-4" />,
      dotColor: isDark ? '#94A3B8' : '#475569',
    },
    {
      id: 'drive',
      label: 'Drive',
      icon: <Cloud className="h-4 w-4" />,
      dotColor: isDark ? '#82CFD8' : '#2C727B',
    },
  ];

  const visibleQuickApps = isReadingMode
    ? quickApps.filter((a) => a.readingVisible)
    : quickApps;

  const coreWorkspaceApps = GOOGLE_WORKSPACE_APPS.slice(0, 6);

  return (
    <div
      className="h-full overflow-y-auto px-4 py-5 sm:px-8 sm:py-8"
      style={{ backgroundColor: pageBg, color: 'var(--text-primary)' }}
    >
      <div className="mx-auto max-w-5xl space-y-7 pb-10">
        {/* Bright, Serene Rolling Hills & Wildflowers Launch Hero */}
        <header
          className="relative flex min-h-[245px] flex-col justify-between overflow-hidden rounded-[28px] border p-6 sm:min-h-[295px] sm:p-8"
          style={{
            borderColor: softBorder,
            backgroundColor: isEink ? '#FFFFFF' : isDark ? '#1D201D' : '#F4F7F3',
            boxShadow: softShadow,
          }}
        >
          {/* Full-bleed sunlit watercolor artwork (hidden in E-Ink mode) */}
          {!isEink && (
            <>
              <img
                src="./desk-hero.jpg"
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-bottom select-none"
                style={{
                  opacity: isDark ? 0.45 : 1,
                }}
              />
              {/* Soft upper-sky luminance scrim so greeting stays razor-sharp while hills & flowers shine unobstructed */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: isDark
                    ? 'linear-gradient(180deg, rgba(20, 23, 21, 0.72) 0%, rgba(20, 23, 21, 0.35) 55%, rgba(20, 23, 21, 0.25) 100%)'
                    : 'linear-gradient(180deg, rgba(255, 255, 255, 0.56) 0%, rgba(255, 255, 255, 0.16) 44%, rgba(255, 255, 255, 0) 72%)',
                }}
              />
            </>
          )}

          {/* Top bar inside open sky: Greeting on left, subtle frosted clock/weather/actions on right */}
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p
                className="text-[11px] font-medium tracking-[0.16em] uppercase"
                style={{
                  color: isEink ? '#000000' : isDark ? '#CBD5CE' : '#4B5B4E',
                }}
              >
                {dateLine}
                {workMode !== 'all' ? ` · ${workMode} mode` : ''}
              </p>
              <h1
                className="font-serif-scribe mt-1 text-3xl font-medium tracking-tight sm:text-5xl"
                style={{
                  color: isEink ? '#000000' : isDark ? '#F5F7F4' : '#1E2720',
                }}
              >
                {getGreeting(hour)}.
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {latestEdition?.weather && (
                <div
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs backdrop-blur-md"
                  style={{
                    borderColor: isEink
                      ? '#000000'
                      : isDark
                        ? 'rgba(255,255,255,0.16)'
                        : 'rgba(255,255,255,0.85)',
                    backgroundColor: isEink
                      ? '#FFFFFF'
                      : isDark
                        ? 'rgba(24, 28, 25, 0.65)'
                        : 'rgba(255, 255, 255, 0.76)',
                    color: isEink ? '#000000' : isDark ? '#EFF4F0' : '#273129',
                  }}
                >
                  <CloudSun
                    className="h-3.5 w-3.5"
                    style={{ color: isEink ? '#000000' : '#C28229' }}
                  />
                  <span className="font-semibold">{latestEdition.weather.tempC}°</span>
                  <span className="hidden opacity-75 sm:inline">
                    {latestEdition.weather.location}
                  </span>
                </div>
              )}

              <div
                className="rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums backdrop-blur-md"
                style={{
                  borderColor: isEink
                    ? '#000000'
                    : isDark
                      ? 'rgba(255,255,255,0.16)'
                      : 'rgba(255,255,255,0.85)',
                  backgroundColor: isEink
                    ? '#FFFFFF'
                    : isDark
                      ? 'rgba(24, 28, 25, 0.65)'
                      : 'rgba(255, 255, 255, 0.76)',
                  color: isEink ? '#000000' : isDark ? '#EFF4F0' : '#273129',
                }}
              >
                {timeLine}
              </div>

              <button
                type="button"
                onClick={onOpenSearch}
                title="Search Everything (Ctrl+K)"
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur-md transition hover:opacity-90"
                style={{
                  borderColor: isEink
                    ? '#000000'
                    : isDark
                      ? 'rgba(255,255,255,0.16)'
                      : 'rgba(255,255,255,0.85)',
                  backgroundColor: isEink
                    ? '#FFFFFF'
                    : isDark
                      ? 'rgba(24, 28, 25, 0.65)'
                      : 'rgba(255, 255, 255, 0.76)',
                  color: isEink ? '#000000' : isDark ? '#EFF4F0' : '#273129',
                }}
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Search</span>
              </button>

              <button
                type="button"
                onClick={onOpenTodaysPage}
                title="Open or create today's Daily Journal page"
                className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium backdrop-blur-md transition hover:opacity-92"
                style={{
                  borderColor: isEink
                    ? '#000000'
                    : isDark
                      ? 'rgba(139, 208, 165, 0.35)'
                      : 'rgba(255,255,255,0.9)',
                  backgroundColor: isEink
                    ? '#FFFFFF'
                    : isDark
                      ? 'rgba(46, 74, 57, 0.72)'
                      : 'rgba(255, 255, 255, 0.82)',
                  color: isEink ? '#000000' : isDark ? '#E8F4EC' : '#254331',
                }}
              >
                <Feather className="h-3.5 w-3.5" />
                <span>Today&rsquo;s Page</span>
              </button>

              <button
                type="button"
                onClick={onOpenQuickNote}
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium shadow-sm transition hover:opacity-92"
                style={{
                  backgroundColor: isEink ? '#000000' : isDark ? '#E8EFEA' : '#2E4A39',
                  color: isEink ? '#FFFFFF' : isDark ? '#18211B' : '#FFFFFF',
                }}
              >
                <PenLine className="h-3.5 w-3.5" />
                <span>Quick Note</span>
              </button>
            </div>
          </div>

          {/* Open lower meadow space so the rolling hills & wildflowers breathe completely unobstructed */}
          <div className="h-24 sm:h-32" aria-hidden="true" />
        </header>

        {/* Minimalist Calm Pill Navigation Strip */}
        <nav aria-label="Quick desk shortcuts" className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {visibleQuickApps.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => onNavigate(app.id)}
                className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition hover:-translate-y-0.5"
                style={{
                  backgroundColor: cardBg,
                  borderColor: softBorder,
                  color: 'var(--text-primary)',
                  boxShadow: softShadow,
                }}
              >
                <span style={{ color: isEink ? '#000000' : app.dotColor }}>{app.icon}</span>
                <span>{app.label}</span>
              </button>
            ))}

            {!isReadingMode && (
              <button
                type="button"
                onClick={onOpenWorkspaceLauncher}
                className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition hover:-translate-y-0.5"
                style={{
                  backgroundColor: cardBg,
                  borderColor: softBorder,
                  color: 'var(--text-primary)',
                  boxShadow: softShadow,
                }}
              >
                <LayoutGrid className="h-4 w-4" style={{ color: isEink ? '#000000' : '#2B6CB0' }} />
                <span>Workspace Suite</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleSpotify}
              className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition hover:-translate-y-0.5"
              style={{
                backgroundColor: cardBg,
                borderColor: softBorder,
                color: 'var(--text-primary)',
                boxShadow: softShadow,
              }}
            >
              <Music2 className="h-4 w-4" style={{ color: isEink ? '#000000' : '#1DB954' }} />
              <span>Spotify</span>
            </button>
          </div>

          {/* Subtle Split-Screen Quick Combos on desktop/landscape tablet */}
          {!isReadingMode && (
            <div className="hidden items-center gap-1.5 lg:flex">
              <button
                type="button"
                onClick={() => onOpenSplitPreset('mail', 'gemini')}
                title="Open Mail + Gemini side-by-side"
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition hover:bg-black/5"
                style={{ borderColor: softBorder, color: 'var(--text-muted)' }}
              >
                <Columns2 className="h-3 w-3" />
                <span>Mail + Gemini</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenSplitPreset('papers', 'journal')}
                title="Open Daily Papers + Today's Page side-by-side"
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition hover:bg-black/5"
                style={{ borderColor: softBorder, color: 'var(--text-muted)' }}
              >
                <Columns2 className="h-3 w-3" />
                <span>Papers + Journal</span>
              </button>
            </div>
          )}
        </nav>

        {/* Minimalist Google Workspace Suite & Pinned Work Apps Strip (hidden in Reading Mode) */}
        {!isReadingMode && (
          <section
            aria-label="Google Workspace Suite"
            className="rounded-3xl border p-5"
            style={{
              backgroundColor: cardBg,
              borderColor: softBorder,
              boxShadow: softShadow,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-serif-scribe text-lg font-medium">Google Workspace</h2>
                <span className="hidden text-xs sm:inline" style={{ color: 'var(--text-muted)' }}>
                  · Docs, Sheets, Slides, Meet &amp; Pinned Apps
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {WORKSPACE_QUICK_CREATE.slice(0, 3).map((item) => (
                  <a
                    key={item.id}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:bg-black/5"
                    style={{
                      borderColor: softBorder,
                      color: isEink ? '#000000' : isDark ? 'var(--text-primary)' : item.accent,
                    }}
                  >
                    {item.label}
                  </a>
                ))}
                <button
                  type="button"
                  onClick={onOpenWorkspaceLauncher}
                  className="ml-1 text-xs font-medium hover:underline"
                  style={{ color: 'var(--text-muted)' }}
                >
                  All Apps →
                </button>
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              {coreWorkspaceApps.map((app) => (
                <a
                  key={app.id}
                  href={app.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-medium transition hover:-translate-y-0.5"
                  style={{
                    borderColor: softBorder,
                    backgroundColor: isLight ? '#FAF9F6' : 'var(--bg-app)',
                  }}
                >
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-lg text-[10px] font-bold"
                    style={{
                      backgroundColor: isEink
                        ? '#EDEDED'
                        : isDark
                          ? 'rgba(255,255,255,0.1)'
                          : app.bgTint,
                      color: isEink ? '#000000' : isDark ? '#F2EFE9' : app.accent,
                    }}
                  >
                    {app.badge}
                  </span>
                  <span>{app.name.replace('Google ', '').replace(' Web', '')}</span>
                  <ExternalLink className="h-3 w-3 opacity-40" />
                </a>
              ))}

              {pinnedApps.map((pin) => (
                <a
                  key={pin.id}
                  href={pin.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-medium transition hover:-translate-y-0.5"
                  style={{
                    borderColor: softBorder,
                    backgroundColor: isLight ? '#FAF9F6' : 'var(--bg-app)',
                  }}
                >
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-lg text-[10px] font-bold text-white"
                    style={{ backgroundColor: isEink ? '#000000' : pin.color }}
                  >
                    {pin.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span>{pin.name}</span>
                  <ExternalLink className="h-3 w-3 opacity-40" />
                </a>
              ))}
            </div>

            {/* Live Recent Google Docs / Sheets / Slides when Drive is connected */}
            {recentDocs.length > 0 && (
              <div
                className="mt-3.5 flex flex-wrap items-center gap-2 border-t pt-3"
                style={{ borderColor: softBorder }}
              >
                <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  Recent:
                </span>
                {recentDocs.slice(0, 3).map((doc) => {
                  const info = describeWorkspaceMime(doc.mimeType);
                  return (
                    <a
                      key={doc.id}
                      href={doc.webViewLink || `https://drive.google.com/file/d/${doc.id}/view`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-[240px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition hover:bg-black/5"
                      style={{ borderColor: softBorder }}
                    >
                      <FileText
                        className="h-3 w-3 shrink-0"
                        style={{ color: isEink ? '#000000' : info.color }}
                      />
                      <span className="truncate font-medium">{doc.name}</span>
                    </a>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Bright Two-Column Focus Row: Today's Paper + Today's Diary */}
        <div className={`grid gap-6 ${isReadingMode ? '' : 'lg:grid-cols-12'}`}>
          {/* Bright Editorial Daily Papers Card */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('papers')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNavigate('papers');
              }
            }}
            className={`group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border p-6 transition hover:-translate-y-0.5 sm:p-7 ${
              isReadingMode ? '' : 'lg:col-span-7'
            }`}
            style={{
              backgroundColor: cardBg,
              borderColor: softBorder,
              boxShadow: softShadow,
            }}
          >
            {/* Slim signature Red-Box crimson ribbon along the top edge */}
            <div
              className="absolute inset-x-0 top-0 h-1"
              style={{ backgroundColor: isEink ? '#000000' : '#8C232B' }}
            />

            <div>
              <div className="flex items-center justify-between gap-2 text-[10px] font-semibold tracking-[0.18em] uppercase">
                <span
                  className="inline-flex items-center gap-1.5"
                  style={{ color: isEink ? '#000000' : isDark ? '#E8A5A5' : '#8C232B' }}
                >
                  {latestEdition?.period === 'evening' ? (
                    <Moon className="h-3.5 w-3.5" />
                  ) : (
                    <Sun className="h-3.5 w-3.5" />
                  )}
                  <span>{latestEdition?.editionLabel || 'Morning & Evening Editions'}</span>
                </span>
                <span style={{ color: 'var(--text-muted)' }}>
                  NO. {latestEdition?.editionNumber || 1}
                </span>
              </div>

              <h2 className="font-serif-scribe mt-3 text-2xl font-medium tracking-tight sm:text-3xl">
                The Daily Papers
              </h2>

              <p
                className="mt-2 line-clamp-2 text-sm leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                {latestEdition?.leadHeadline ||
                  'Your morning & evening briefing with global news, markets, calendar diary, and stylus notes.'}
              </p>

              {/* Quiet, clean market snapshot */}
              {latestEdition?.markets && latestEdition.markets.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs tabular-nums">
                  {latestEdition.markets.slice(0, 4).map((m) => (
                    <span key={m.label} className="inline-flex items-center gap-1.5">
                      <span style={{ color: 'var(--text-muted)' }}>{m.label}</span>
                      <span className="font-medium">{m.value}</span>
                      {m.changePct && (
                        <span
                          className="text-[11px] font-medium"
                          style={{
                            color: isEink
                              ? '#000000'
                              : m.direction === 'up'
                                ? '#2E7D4F'
                                : m.direction === 'down'
                                  ? '#B53838'
                                  : 'var(--text-muted)',
                          }}
                        >
                          {m.changePct}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div
              className="mt-6 flex items-center justify-between border-t pt-4 text-xs"
              style={{ borderColor: softBorder }}
            >
              <span className="font-serif-scribe italic" style={{ color: 'var(--text-muted)' }}>
                {latestEdition?.displayDate || dateLine}
              </span>
              <span
                className="inline-flex items-center gap-1 font-medium group-hover:underline"
                style={{ color: isEink ? '#000000' : isDark ? '#E8A5A5' : '#8C232B' }}
              >
                <span>Open Paper</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </div>

          {/* Minimalist Today's Diary Card (hidden in Reading Mode for distraction-free focus) */}
          {!isReadingMode && (
            <div
              className="flex flex-col justify-between rounded-3xl border p-6 lg:col-span-5 sm:p-7"
              style={{
                backgroundColor: cardBg,
                borderColor: softBorder,
                boxShadow: softShadow,
              }}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-serif-scribe text-xl font-medium">Today&rsquo;s Diary</h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('calendar')}
                    className="text-xs font-medium hover:underline"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Calendar →
                  </button>
                </div>

                {!calendarSignedIn ? (
                  <p
                    className="mt-4 text-xs leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Connect Google Calendar in the Calendar or Daily Papers tab to display your
                    schedule here.
                  </p>
                ) : todayEvents.length === 0 ? (
                  <p
                    className="font-serif-scribe mt-6 text-sm italic"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    A clear, unhurried day — no engagements scheduled.
                  </p>
                ) : (
                  <ul className="mt-4 divide-y" style={{ borderColor: softBorder }}>
                    {todayEvents.slice(0, 4).map((ev, i) => {
                      const dotColor = isEink
                        ? '#000000'
                        : ['#3A6F4F', '#A66B24', '#2F5F98', '#9E4B3B'][i % 4];
                      return (
                        <li
                          key={ev.id}
                          className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0"
                          style={{ borderColor: softBorder }}
                        >
                          <span
                            className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: dotColor }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">{ev.summary}</div>
                            <div
                              className="mt-0.5 flex items-center gap-1.5 text-[11px]"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <Clock className="h-3 w-3" />
                              <span>{formatEventTime(ev)}</span>
                              {ev.location && (
                                <>
                                  <span>·</span>
                                  <span className="truncate">{ev.location}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div
                className="mt-6 flex items-center justify-between border-t pt-4 text-xs"
                style={{ borderColor: softBorder }}
              >
                <button
                  type="button"
                  onClick={() => onNavigate('mail')}
                  className="font-medium hover:underline"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Open Mail
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('calendar')}
                  className="font-medium hover:underline"
                  style={{ color: isEink ? '#000000' : isDark ? '#8BD0A5' : '#3A6F4F' }}
                >
                  + New Event
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Minimalist Continue Reading Row */}
        <section>
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-serif-scribe text-xl font-medium">Continue Reading</h2>
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="text-xs font-medium hover:underline"
              style={{ color: 'var(--text-muted)' }}
            >
              Library ({books.length}) →
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentBooks.map((book) => {
              const progress = Math.max(
                1,
                Math.round((book.currentPage / Math.max(1, book.pageCount)) * 100)
              );
              const isEpub = book.format === 'epub';
              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => onOpenBook(book)}
                  className="group flex flex-col justify-between rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5"
                  style={{
                    backgroundColor: cardBg,
                    borderColor: softBorder,
                    boxShadow: softShadow,
                  }}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="relative h-20 w-14 shrink-0 overflow-hidden rounded-r-md rounded-l-[2px] border"
                      style={{
                        borderColor: softBorder,
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      {book.coverDataUrl ? (
                        <img
                          src={book.coverDataUrl}
                          alt={book.title}
                          className="h-full w-full object-cover object-top"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <BookOpen className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="font-serif-scribe line-clamp-2 text-sm font-medium leading-snug group-hover:underline">
                        {book.title}
                      </div>
                      <div
                        className="mt-1 truncate text-[11px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {book.author}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3.5">
                    <div
                      className="h-1 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: isLight ? '#EFECE6' : 'var(--bg-subtle)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${progress}%`,
                          backgroundColor: isEink ? '#000000' : isEpub ? '#3A6F4F' : '#A66B24',
                        }}
                      />
                    </div>
                    <div
                      className="mt-1.5 flex justify-between text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span>
                        {isEpub ? 'Ch.' : 'p.'} {book.currentPage}/{book.pageCount}
                      </span>
                      <span>{progress}%</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Minimalist Recent Notebooks Row */}
        <section>
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-serif-scribe text-xl font-medium">Notebooks</h2>
            <button
              type="button"
              onClick={() => onNavigate('notebooks')}
              className="text-xs font-medium hover:underline"
              style={{ color: 'var(--text-muted)' }}
            >
              All ({notebooks.length}) →
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {recentNotebooks.map((nb) => {
              const tone = COVER_TONES[nb.coverTone] || COVER_TONES.charcoal;
              return (
                <button
                  key={nb.id}
                  type="button"
                  onClick={() => onOpenNotebook(nb.id)}
                  className="group relative flex aspect-[3/4] flex-col justify-between overflow-hidden rounded-r-2xl rounded-l-[4px] border p-3.5 text-left transition hover:-translate-y-0.5"
                  style={{
                    backgroundColor: isEink ? '#FFFFFF' : tone.bg,
                    color: isEink ? '#000000' : tone.text,
                    borderColor: isEink ? '#000000' : 'rgba(0,0,0,0.08)',
                    boxShadow: softShadow,
                  }}
                >
                  {/* Cloth spine */}
                  <div
                    className="pointer-events-none absolute inset-y-0 left-0 w-3 border-r border-black/10"
                    style={{ backgroundColor: isEink ? '#EDEDED' : tone.spine }}
                  />
                  {/* Bookmark ribbon */}
                  {!isEink && (
                    <div
                      className="pointer-events-none absolute top-0 right-3.5 h-5 w-2"
                      style={{
                        backgroundColor: tone.ribbon,
                        clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 76%, 0 100%)',
                      }}
                    />
                  )}

                  <div className="pl-2.5">
                    <div className="font-serif-scribe line-clamp-2 text-sm font-medium leading-snug">
                      {nb.title}
                    </div>
                  </div>

                  <div className="ml-2.5 mt-2 flex-1 overflow-hidden rounded-md border border-black/15 bg-white">
                    <NotebookThumb page={nb.pages[0]} />
                  </div>

                  <div className="mt-2 pl-2.5 text-[10px] opacity-75">
                    {nb.pages.length} {nb.pages.length === 1 ? 'page' : 'pages'}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
