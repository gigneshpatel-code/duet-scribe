import React, { useEffect, useState } from 'react';
import {
  ActiveTab,
  CalendarEventItem,
  DailyPaperEdition,
  Notebook,
  PdfBook,
  ThemeMode,
} from '../types';
import { hasValidAccessToken, initGoogleAuth } from '../services/googleAuth';
import { fetchBriefingCalendarEvents } from '../services/googleCalendar';
import { NotebookThumb } from './NotebookThumb';
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  Clock,
  Cloud,
  CloudSun,
  Mail,
  Moon,
  Newspaper,
  NotebookPen,
  PenLine,
  Search,
  Sparkles,
  Sun,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

interface DeskHomeViewProps {
  books: PdfBook[];
  notebooks: Notebook[];
  latestEdition: DailyPaperEdition | null;
  theme: ThemeMode;
  onNavigate: (tab: ActiveTab) => void;
  onOpenBook: (book: PdfBook) => void;
  onOpenNotebook: (id: string) => void;
  onOpenQuickNote: () => void;
  onOpenSearch: () => void;
}

const COVER_TONES: Record<
  Notebook['coverTone'],
  { bg: string; spine: string; text: string; ribbon: string }
> = {
  charcoal: { bg: '#262522', spine: '#191816', text: '#FAF6EE', ribbon: '#C9964C' },
  linen: { bg: '#E7DEC8', spine: '#D2C5A7', text: '#26221C', ribbon: '#9E3E2E' },
  sage: { bg: '#3E5A49', spine: '#2D4436', text: '#F3F7F4', ribbon: '#E2BD75' },
  terracotta: { bg: '#924637', spine: '#733428', text: '#FBF4F1', ribbon: '#E8CA8B' },
  slate: { bg: '#324A60', spine: '#243749', text: '#F1F6FA', ribbon: '#DFAD62' },
};

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function getHeroGradient(hour: number, theme: ThemeMode): string {
  if (theme === 'eink') return '#FFFFFF';
  if (theme === 'dark') {
    return 'linear-gradient(135deg, #24211D 0%, #1C222B 55%, #271E1C 100%)';
  }
  if (hour < 12) {
    // Warm sunlit desert morning
    return 'linear-gradient(135deg, #FFF8EA 0%, #F7EAD2 52%, #EEDCC0 100%)';
  }
  if (hour < 17) {
    // Crisp afternoon sky & linen
    return 'linear-gradient(135deg, #F6F9FC 0%, #EFE9DC 55%, #E7DFCF 100%)';
  }
  // Golden evening twilight
  return 'linear-gradient(135deg, #F7ECE2 0%, #EBDDD3 50%, #E0D5DE 100%)';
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
  onNavigate,
  onOpenBook,
  onOpenNotebook,
  onOpenQuickNote,
  onOpenSearch,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [todayEvents, setTodayEvents] = useState<CalendarEventItem[]>([]);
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
  }, []);

  const isEink = theme === 'eink';
  const isDark = theme === 'dark';
  const hour = now.getHours();
  const recentBooks = books.slice(0, 4);
  const recentNotebooks = notebooks.slice(0, 4);

  const dateLine = now.toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const timeLine = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const osApps: Array<{
    id: ActiveTab;
    label: string;
    meta: string;
    icon: React.ReactNode;
    tintBg: string;
    tintIcon: string;
    borderTint: string;
  }> = [
    {
      id: 'library',
      label: 'Library',
      meta: `${books.length} ${books.length === 1 ? 'book' : 'books'}`,
      icon: <BookOpen className="h-5 w-5" />,
      tintBg: isDark ? 'rgba(186, 128, 58, 0.2)' : '#FBF1DF',
      tintIcon: isDark ? '#E7B46E' : '#9B5F1C',
      borderTint: isDark ? 'rgba(231, 180, 110, 0.25)' : '#E8D2AB',
    },
    {
      id: 'calendar',
      label: 'Calendar',
      meta: calendarSignedIn
        ? `${todayEvents.length} today`
        : 'Diary & Tasks',
      icon: <Calendar className="h-5 w-5" />,
      tintBg: isDark ? 'rgba(78, 138, 102, 0.22)' : '#E7F3EC',
      tintIcon: isDark ? '#8BD0A5' : '#2E6B47',
      borderTint: isDark ? 'rgba(139, 208, 165, 0.25)' : '#BFE0CC',
    },
    {
      id: 'mail',
      label: 'Mail',
      meta: 'Gmail Inbox',
      icon: <Mail className="h-5 w-5" />,
      tintBg: isDark ? 'rgba(72, 122, 186, 0.22)' : '#E8F0FA',
      tintIcon: isDark ? '#8DBBF2' : '#25558F',
      borderTint: isDark ? 'rgba(141, 187, 242, 0.25)' : '#C0D6F0',
    },
    {
      id: 'notebooks',
      label: 'Notebooks',
      meta: `${notebooks.length} ${notebooks.length === 1 ? 'journal' : 'journals'}`,
      icon: <NotebookPen className="h-5 w-5" />,
      tintBg: isDark ? 'rgba(182, 92, 74, 0.22)' : '#FBECE8',
      tintIcon: isDark ? '#E89B8B' : '#9D3E2D',
      borderTint: isDark ? 'rgba(232, 155, 139, 0.25)' : '#EAC6BC',
    },
    {
      id: 'drive',
      label: 'Google Drive',
      meta: 'Sync & Inbox',
      icon: <Cloud className="h-5 w-5" />,
      tintBg: isDark ? 'rgba(66, 138, 148, 0.22)' : '#E6F4F5',
      tintIcon: isDark ? '#82CFD8' : '#226973',
      borderTint: isDark ? 'rgba(130, 207, 216, 0.25)' : '#BBE0E4',
    },
  ];

  return (
    <div className="paper-surface h-full overflow-y-auto px-4 py-5 sm:px-8 sm:py-7">
      <div className="mx-auto max-w-6xl space-y-6 pb-8">
        {/* Atmospheric Colour Editorial Hero Header */}
        <header
          className="relative overflow-hidden rounded-3xl border px-6 py-6 sm:px-8 sm:py-7"
          style={{
            background: getHeroGradient(hour, theme),
            borderColor: 'var(--border-hairline)',
            boxShadow: 'var(--shadow-soft)',
          }}
        >
          {/* Decorative subtle ambient colour orb (hidden in E-Ink) */}
          {!isEink && (
            <div
              className="pointer-events-none absolute -top-16 -right-12 h-56 w-56 rounded-full opacity-35 blur-3xl"
              style={{
                background: isDark
                  ? 'radial-gradient(circle, #9E5E24 0%, transparent 70%)'
                  : 'radial-gradient(circle, #E2A958 0%, transparent 70%)',
              }}
            />
          )}

          <div className="relative flex flex-wrap items-center justify-between gap-5">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[10px] font-semibold tracking-[0.18em] uppercase" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 75%, transparent)', color: 'var(--text-secondary)' }}>
                <Sparkles className="h-3 w-3" style={{ color: 'var(--accent-warm)' }} />
                <span>{dateLine}</span>
              </div>

              <h1 className="font-serif-scribe mt-2.5 text-3xl font-semibold tracking-tight sm:text-5xl">
                {getGreeting(hour)}.
              </h1>
              <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                Your calm reading desk, daily dispatches, calendar &amp; studio — ready for stylus or keyboard.
              </p>
            </div>

            {/* Right Weather + Clock + Primary Desk Actions */}
            <div className="flex flex-col items-start gap-2.5 sm:items-end">
              <div className="flex flex-wrap items-center gap-2">
                {latestEdition?.weather && (
                  <div
                    className="inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs backdrop-blur-sm"
                    style={{
                      borderColor: isEink ? '#000000' : isDark ? 'rgba(231,180,110,0.3)' : '#E5CCA0',
                      backgroundColor: isEink
                        ? '#FFFFFF'
                        : isDark
                          ? 'rgba(37, 34, 30, 0.85)'
                          : 'rgba(255, 252, 245, 0.85)',
                    }}
                  >
                    <CloudSun
                      className="h-4 w-4"
                      style={{ color: isEink ? '#000000' : '#C67B22' }}
                    />
                    <span className="font-semibold">
                      {latestEdition.weather.tempC}°C
                    </span>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {latestEdition.weather.location} • {latestEdition.weather.condition}
                    </span>
                  </div>
                )}

                <div
                  className="rounded-2xl border px-3.5 py-2 text-sm font-semibold tabular-nums backdrop-blur-sm"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 84%, transparent)',
                  }}
                >
                  {timeLine}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenSearch}
                  className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium backdrop-blur-sm transition hover:bg-black/5"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 84%, transparent)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>Search Everything</span>
                  <kbd
                    className="hidden rounded border px-1 text-[10px] sm:inline"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                  >
                    Ctrl K
                  </kbd>
                </button>

                <button
                  type="button"
                  onClick={onOpenQuickNote}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition hover:opacity-90"
                  style={{
                    backgroundColor: isEink ? '#000000' : '#7B1E26',
                    color: '#FAF6EE',
                  }}
                >
                  <PenLine className="h-3.5 w-3.5" />
                  <span>Quick Note</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Colour-Accented Tablet Mini-OS App Launcher Strip */}
        <section aria-label="Quick app launcher" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {osApps.map((app) => (
            <button
              key={app.id}
              type="button"
              onClick={() => onNavigate(app.id)}
              className="group flex items-center gap-3 rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: isEink ? '#000000' : app.borderTint,
                boxShadow: 'var(--shadow-soft)',
              }}
            >
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105"
                style={{
                  backgroundColor: isEink ? '#EDEDED' : app.tintBg,
                  color: isEink ? '#000000' : app.tintIcon,
                }}
              >
                {app.icon}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="truncate text-sm font-semibold">{app.label}</span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 shrink-0 opacity-0 transition group-hover:opacity-70"
                    style={{ color: 'var(--text-muted)' }}
                  />
                </div>
                <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {app.meta}
                </div>
              </div>
            </button>
          ))}
        </section>

        {/* Row 2: Iconic British Red-Box Daily Papers + Today's Diary */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Prime Minister's Red-Box Daily Papers Card */}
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
            className="relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border p-6 text-[#FAF6EE] transition-transform hover:-translate-y-0.5 lg:col-span-7 sm:p-7"
            style={{
              background: isEink
                ? '#000000'
                : 'linear-gradient(145deg, #84222A 0%, #65171E 54%, #460E13 100%)',
              borderColor: isEink ? '#000000' : '#C9A461',
              boxShadow: 'var(--shadow-book)',
            }}
          >
            {/* Subtle gold-foil inner border frame */}
            {!isEink && (
              <div
                className="pointer-events-none absolute inset-2.5 rounded-2xl border"
                style={{ borderColor: 'rgba(229, 201, 152, 0.25)' }}
              />
            )}

            <div className="relative">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold tracking-[0.22em] uppercase text-[#E8CD9A]">
                <span className="inline-flex items-center gap-1.5">
                  {latestEdition?.period === 'evening' ? (
                    <Moon className="h-3.5 w-3.5" />
                  ) : (
                    <Sun className="h-3.5 w-3.5" />
                  )}
                  <span>{latestEdition?.editionLabel || 'Morning & Evening Editions'}</span>
                </span>
                <span className="rounded-full border border-[#E8CD9A]/35 px-2.5 py-0.5 text-[9px]">
                  RED BOX • NO. {latestEdition?.editionNumber || 1}
                </span>
              </div>

              <h2 className="font-serif-scribe mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                THE DAILY PAPERS
              </h2>

              <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-[#F7EFE2]/92 sm:text-[15px]">
                {latestEdition?.leadHeadline ||
                  'Your daily Red-Box briefing with live calendar diary, global headlines, financial markets, and stylus notes.'}
              </p>

              {/* Colourful Live Market Snapshot Pills */}
              {latestEdition?.markets && latestEdition.markets.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {latestEdition.markets.slice(0, 5).map((m) => (
                    <span
                      key={m.label}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] tabular-nums"
                      style={{
                        borderColor: 'rgba(232, 205, 154, 0.24)',
                        backgroundColor: 'rgba(0, 0, 0, 0.22)',
                      }}
                    >
                      <span className="text-[#E8CD9A]/85">{m.label}</span>
                      <span className="font-semibold text-white">{m.value}</span>
                      {m.changePct && (
                        <span
                          className="inline-flex items-center font-semibold"
                          style={{
                            color: isEink
                              ? '#FFFFFF'
                              : m.direction === 'up'
                                ? '#86EFAC'
                                : m.direction === 'down'
                                  ? '#FCA5A5'
                                  : '#E8CD9A',
                          }}
                        >
                          {m.direction === 'up' && <TrendingUp className="mr-0.5 h-3 w-3" />}
                          {m.direction === 'down' && <TrendingDown className="mr-0.5 h-3 w-3" />}
                          {m.changePct}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="relative mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8CD9A]/20 pt-4">
              <span className="font-serif-scribe text-xs italic text-[#F2E7D5]/80">
                {latestEdition?.displayDate || dateLine}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAF4E8] px-4 py-2 text-xs font-semibold text-[#541318] shadow-sm">
                <Newspaper className="h-3.5 w-3.5" />
                <span>Open Today&rsquo;s Paper</span>
              </span>
            </div>
          </div>

          {/* Today's Diary & Schedule Card */}
          <div
            className="flex flex-col justify-between rounded-3xl border p-5 lg:col-span-5 sm:p-6"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-soft)',
            }}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: isEink ? '#EDEDED' : isDark ? 'rgba(78,138,102,0.22)' : '#E7F3EC',
                      color: isEink ? '#000000' : isDark ? '#8BD0A5' : '#2E6B47',
                    }}
                  >
                    <Calendar className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="font-serif-scribe text-lg font-semibold leading-none">
                      Today&rsquo;s Diary
                    </h2>
                    <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Google Calendar schedule
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('calendar')}
                  className="rounded-lg border px-2.5 py-1 text-[11px] font-medium hover:bg-black/5"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                >
                  Full Planner →
                </button>
              </div>

              {!calendarSignedIn ? (
                <div
                  className="mt-4 rounded-2xl border p-4"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-app)',
                  }}
                >
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Connect your Google Calendar once in the <strong>Calendar</strong> or{' '}
                    <strong>Daily Papers</strong> tab to see your live engagements right on your
                    Desk.
                  </p>
                </div>
              ) : todayEvents.length === 0 ? (
                <div
                  className="mt-4 rounded-2xl border p-5 text-center"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-app)',
                  }}
                >
                  <p className="font-serif-scribe text-sm italic" style={{ color: 'var(--text-secondary)' }}>
                    A clear day — no engagements scheduled on your calendar.
                  </p>
                </div>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {todayEvents.slice(0, 4).map((ev, i) => {
                    const stripeColor = isEink
                      ? '#000000'
                      : ['#2E6B47', '#9B5F1C', '#25558F', '#9D3E2D'][i % 4];
                    return (
                      <li
                        key={ev.id}
                        className="flex items-stretch gap-3 overflow-hidden rounded-xl border pr-3"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          backgroundColor: 'var(--bg-elevated)',
                        }}
                      >
                        <div className="w-1.5 shrink-0" style={{ backgroundColor: stripeColor }} />
                        <div className="min-w-0 flex-1 py-2.5">
                          <div className="truncate text-sm font-medium">{ev.summary}</div>
                          <div
                            className="mt-0.5 flex items-center gap-1.5 text-[11px]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <Clock className="h-3 w-3" />
                            <span>{formatEventTime(ev)}</span>
                            {ev.location && (
                              <>
                                <span>•</span>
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

            <div className="mt-5 flex items-center justify-between border-t pt-3.5 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
              <button
                type="button"
                onClick={() => onNavigate('mail')}
                className="inline-flex items-center gap-1.5 font-medium hover:underline"
                style={{ color: isEink ? '#000000' : isDark ? '#8DBBF2' : '#25558F' }}
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Check Gmail Inbox</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="font-medium hover:underline"
                style={{ color: isEink ? '#000000' : isDark ? '#8BD0A5' : '#2E6B47' }}
              >
                + Add Event
              </button>
            </div>
          </div>
        </div>

        {/* Row 3: Continue Reading — Tactile Bookshelf Ledge */}
        <section>
          <div className="mb-3.5 flex items-center justify-between">
            <div>
              <h2 className="font-serif-scribe text-2xl font-semibold">Continue Reading</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Pick up right where your stylus or bookmark left off
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="rounded-xl border px-3 py-1.5 text-xs font-medium hover:bg-black/5"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
            >
              All Books ({books.length}) →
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
                  className="group flex flex-col rounded-2xl border p-3.5 text-left transition hover:-translate-y-1"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    boxShadow: 'var(--shadow-soft)',
                  }}
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className="relative h-24 w-16 shrink-0 overflow-hidden rounded-r-lg rounded-l-[3px] border"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-elevated)',
                        boxShadow: 'var(--shadow-book)',
                      }}
                    >
                      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-2 bg-gradient-to-r from-black/20 to-transparent" />
                      {book.coverDataUrl ? (
                        <img
                          src={book.coverDataUrl}
                          alt={book.title}
                          className="h-full w-full object-cover object-top"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <BookOpen className="h-5 w-5" style={{ color: 'var(--text-muted)' }} />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <span
                        className="inline-block rounded-full px-2 py-0.5 text-[9px] font-semibold tracking-wider uppercase"
                        style={{
                          backgroundColor: isEink
                            ? '#EDEDED'
                            : isEpub
                              ? isDark
                                ? 'rgba(78, 138, 102, 0.25)'
                                : '#E6F3EB'
                              : isDark
                                ? 'rgba(186, 128, 58, 0.25)'
                                : '#FBF0DC',
                          color: isEink
                            ? '#000000'
                            : isEpub
                              ? isDark
                                ? '#8BD0A5'
                                : '#2B6443'
                              : isDark
                                ? '#E8B872'
                                : '#935818',
                        }}
                      >
                        {isEpub ? 'EPUB' : 'PDF'}
                      </span>

                      <div className="font-serif-scribe mt-1.5 line-clamp-2 text-[15px] font-semibold leading-snug group-hover:underline">
                        {book.title}
                      </div>
                      <div className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {book.author}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3.5">
                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--bg-subtle)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${progress}%`,
                          backgroundColor: isEink ? '#000000' : isEpub ? '#2E6B47' : '#A66323',
                        }}
                      />
                    </div>
                    <div
                      className="mt-1 flex justify-between text-[10px] font-medium"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span>
                        {isEpub ? 'Chapter' : 'Page'} {book.currentPage} of {book.pageCount}
                      </span>
                      <span>{progress}%</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Row 4: Tactile Colourful Notebooks Studio */}
        <section>
          <div className="mb-3.5 flex items-center justify-between">
            <div>
              <h2 className="font-serif-scribe text-2xl font-semibold">Recent Notebooks</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Cloth-bound journals with live Page 1 previews
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('notebooks')}
              className="rounded-xl border px-3 py-1.5 text-xs font-medium hover:bg-black/5"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
            >
              All Notebooks ({notebooks.length}) →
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
                  className="group relative flex aspect-[3/4] flex-col justify-between overflow-hidden rounded-r-2xl rounded-l-[5px] border p-3.5 text-left transition hover:-translate-y-1"
                  style={{
                    backgroundColor: isEink ? '#FFFFFF' : tone.bg,
                    backgroundImage: isEink
                      ? 'none'
                      : 'repeating-linear-gradient(45deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 4px)',
                    color: isEink ? '#000000' : tone.text,
                    borderColor: isEink ? '#000000' : 'rgba(0,0,0,0.14)',
                    boxShadow: 'var(--shadow-book)',
                  }}
                >
                  {/* Cloth spine */}
                  <div
                    className="pointer-events-none absolute inset-y-0 left-0 w-3.5 border-r border-black/15"
                    style={{ backgroundColor: isEink ? '#EDEDED' : tone.spine }}
                  />
                  {/* Ribbon */}
                  {!isEink && (
                    <div
                      className="pointer-events-none absolute top-0 right-3.5 h-6 w-2.5"
                      style={{
                        backgroundColor: tone.ribbon,
                        clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)',
                      }}
                    />
                  )}

                  <div className="pl-3">
                    <div className="text-[9px] font-semibold tracking-[0.16em] uppercase opacity-75">
                      {nb.folder}
                    </div>
                    <div className="font-serif-scribe mt-0.5 line-clamp-2 text-sm font-semibold leading-snug">
                      {nb.title}
                    </div>
                  </div>

                  <div className="ml-3 mt-2 flex-1 overflow-hidden rounded-md border border-black/20 bg-white">
                    <NotebookThumb page={nb.pages[0]} />
                  </div>

                  <div className="mt-2 pl-3 text-[10px] opacity-80">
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
