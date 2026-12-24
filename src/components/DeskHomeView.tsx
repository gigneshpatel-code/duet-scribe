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
  BookOpen,
  Calendar,
  Clock,
  CloudSun,
  Mail,
  Moon,
  Newspaper,
  NotebookPen,
  PenLine,
  Search,
  Sun,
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

  const recentBooks = books.slice(0, 3);
  const recentNotebooks = notebooks.slice(0, 4);

  const dateLine = now.toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const timeLine = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="paper-surface h-full overflow-y-auto px-5 py-6 sm:px-9 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-7">
        {/* Editorial Greeting Header */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b pb-5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div>
            <div className="text-xs font-medium tracking-widest uppercase" style={{ color: 'var(--text-muted)' }}>
              {dateLine}
            </div>
            <h1 className="font-serif-scribe mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
              {getGreeting(now.getHours())}.
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {latestEdition?.weather && (
              <div
                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <CloudSun className="h-4 w-4" style={{ color: 'var(--accent-warm)' }} />
                <span className="font-medium">
                  {latestEdition.weather.location} {latestEdition.weather.tempC}°C
                </span>
                <span style={{ color: 'var(--text-muted)' }}>
                  {latestEdition.weather.condition}
                </span>
              </div>
            )}

            <div
              className="rounded-xl border px-3 py-2 text-xs font-semibold tabular-nums"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              {timeLine}
            </div>

            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition hover:bg-black/5"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-secondary)',
              }}
            >
              <Search className="h-3.5 w-3.5" />
              <span>Search</span>
              <kbd className="hidden rounded border px-1 text-[10px] sm:inline" style={{ borderColor: 'var(--border-hairline)' }}>
                Ctrl K
              </kbd>
            </button>

            <button
              type="button"
              onClick={onOpenQuickNote}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium shadow-sm transition hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              <PenLine className="h-3.5 w-3.5" />
              <span>Quick Note</span>
            </button>
          </div>
        </header>

        {/* Row 1: Red-Box Daily Paper + Today's Diary */}
        <div className="grid gap-5 lg:grid-cols-3">
          {/* Prime Minister's Daily Papers Card */}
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
            className="flex cursor-pointer flex-col justify-between rounded-2xl border p-6 text-[#FAF6EE] transition-transform hover:-translate-y-0.5 lg:col-span-2"
            style={{
              background:
                theme === 'eink'
                  ? '#000000'
                  : 'linear-gradient(135deg, #6E1E24 0%, #4E1217 100%)',
              borderColor: theme === 'eink' ? '#000000' : 'rgba(222, 189, 133, 0.42)',
              boxShadow: 'var(--shadow-book)',
            }}
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold tracking-[0.2em] uppercase text-[#E5C998]">
                <span className="inline-flex items-center gap-1.5">
                  {latestEdition?.period === 'evening' ? (
                    <Moon className="h-3.5 w-3.5" />
                  ) : (
                    <Sun className="h-3.5 w-3.5" />
                  )}
                  <span>{latestEdition?.editionLabel || 'Morning & Evening Editions'}</span>
                </span>
                <span>NO. {latestEdition?.editionNumber || 1}</span>
              </div>

              <h2 className="font-serif-scribe mt-2.5 text-3xl font-semibold tracking-tight">
                THE DAILY PAPERS
              </h2>

              <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#F2E9DB]/90">
                {latestEdition?.leadHeadline ||
                  'Your daily Red-Box briefing with live calendar diary, global headlines, financial markets, and stylus notes.'}
              </p>

              {latestEdition?.markets && latestEdition.markets.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-3 border-t border-white/15 pt-3 text-[11px] text-[#E5C998] tabular-nums">
                  {latestEdition.markets.slice(0, 4).map((m) => (
                    <span key={m.label}>
                      <strong>{m.label}</strong> {m.value} {m.changePct || ''}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-between">
              <span className="text-xs text-[#F2E9DB]/75">
                {latestEdition?.displayDate || dateLine}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAF6EE] px-4 py-2 text-xs font-semibold text-[#4E1217]">
                <Newspaper className="h-3.5 w-3.5" />
                <span>Open Edition</span>
              </span>
            </div>
          </div>

          {/* Today's Diary & Shortcuts Card */}
          <div
            className="flex flex-col justify-between rounded-2xl border p-5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-soft)',
            }}
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4" style={{ color: 'var(--accent-warm)' }} />
                  <h2 className="font-serif-scribe text-lg font-semibold">Today&rsquo;s Diary</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('calendar')}
                  className="text-xs font-medium hover:underline"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Open Calendar →
                </button>
              </div>

              {!calendarSignedIn ? (
                <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Open <strong>Calendar</strong> or <strong>Daily Papers</strong> to connect your
                  Google Calendar and see today&rsquo;s schedule here.
                </p>
              ) : todayEvents.length === 0 ? (
                <p className="font-serif-scribe mt-3 text-sm italic" style={{ color: 'var(--text-secondary)' }}>
                  No engagements on your calendar for today.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {todayEvents.slice(0, 4).map((ev) => (
                    <li
                      key={ev.id}
                      className="flex items-start gap-2 rounded-xl border px-3 py-2 text-xs"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-warm)' }} />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{ev.summary}</div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {formatEventTime(ev)}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t pt-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
              <button
                type="button"
                onClick={() => onNavigate('mail')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium hover:bg-black/5"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Open Mail</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('drive')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium hover:bg-black/5"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Sync Drive</span>
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Continue Reading */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif-scribe text-xl font-semibold">Continue Reading</h2>
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="text-xs font-medium hover:underline"
              style={{ color: 'var(--text-muted)' }}
            >
              All Books ({books.length}) →
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {recentBooks.map((book) => {
              const progress = Math.max(
                1,
                Math.round((book.currentPage / Math.max(1, book.pageCount)) * 100)
              );
              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => onOpenBook(book)}
                  className="flex items-center gap-3.5 rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    boxShadow: 'var(--shadow-soft)',
                  }}
                >
                  <div
                    className="h-20 w-14 shrink-0 overflow-hidden rounded-r-md rounded-l-[3px] border"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  >
                    {book.coverDataUrl ? (
                      <img
                        src={book.coverDataUrl}
                        alt={book.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <BookOpen className="h-5 w-5" style={{ color: 'var(--text-muted)' }} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                      >
                        {book.format === 'epub' ? 'EPUB' : 'PDF'}
                      </span>
                    </div>
                    <div className="font-serif-scribe mt-1 line-clamp-2 text-sm font-semibold leading-snug">
                      {book.title}
                    </div>
                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${progress}%`, backgroundColor: 'var(--accent-warm)' }}
                      />
                    </div>
                    <div className="mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {progress}% • {book.format === 'epub' ? 'Ch.' : 'Page'} {book.currentPage}/{book.pageCount}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Row 3: Recent Notebooks with Handwritten Previews */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif-scribe text-xl font-semibold">Recent Notebooks</h2>
            <button
              type="button"
              onClick={() => onNavigate('notebooks')}
              className="text-xs font-medium hover:underline"
              style={{ color: 'var(--text-muted)' }}
            >
              All Notebooks ({notebooks.length}) →
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {recentNotebooks.map((nb) => (
              <button
                key={nb.id}
                type="button"
                onClick={() => onOpenNotebook(nb.id)}
                className="group flex flex-col overflow-hidden rounded-2xl border p-3 text-left transition hover:-translate-y-0.5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  boxShadow: 'var(--shadow-soft)',
                }}
              >
                <div
                  className="aspect-[3/4] w-full overflow-hidden rounded-lg border"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <NotebookThumb page={nb.pages[0]} />
                </div>
                <div className="font-serif-scribe mt-2.5 truncate text-sm font-semibold">
                  {nb.title}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {nb.pages.length} {nb.pages.length === 1 ? 'page' : 'pages'} • {nb.folder}
                </div>
              </button>
            ))}

            {recentNotebooks.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('notebooks')}
                className="flex aspect-[3/4] flex-col items-center justify-center rounded-2xl border border-dashed p-4 text-center"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <NotebookPen className="h-6 w-6" style={{ color: 'var(--text-muted)' }} />
                <span className="mt-2 text-xs font-medium">Start a Notebook</span>
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
