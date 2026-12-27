import React, { useEffect, useState } from 'react';
import { CalendarEventItem, DailyPaperEdition, ThemeMode } from '../types';
import { DailyRhythmDay } from '../services/dailyRhythm';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  Clock,
  Feather,
  Flame,
  Mail,
  Moon,
  Newspaper,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';

interface DailyRitualModalProps {
  open: boolean;
  initialMode: 'morning' | 'evening';
  theme: ThemeMode;
  rhythm: DailyRhythmDay;
  streak: number;
  dailyFocusText: string;
  dailyFocusDone: boolean;
  todayEvents: CalendarEventItem[];
  tomorrowEvents: CalendarEventItem[];
  latestEdition: DailyPaperEdition | null;
  onClose: () => void;
  onSetDailyFocus: (text: string) => void;
  onSaveWinOfDay: (winText: string) => void;
  onOpenPapers: () => void;
  onOpenTodaysPage: () => void;
  onOpenMail: () => void;
}

function formatTime(ev: CalendarEventItem): string {
  if (ev.isAllDay) return 'All day';
  return new Date(ev.startIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const DailyRitualModal: React.FC<DailyRitualModalProps> = ({
  open,
  initialMode,
  theme,
  rhythm,
  streak,
  dailyFocusText,
  dailyFocusDone,
  todayEvents,
  tomorrowEvents,
  latestEdition,
  onClose,
  onSetDailyFocus,
  onSaveWinOfDay,
  onOpenPapers,
  onOpenTodaysPage,
  onOpenMail,
}) => {
  const [mode, setMode] = useState<'morning' | 'evening'>(initialMode);
  const [focusDraft, setFocusDraft] = useState(dailyFocusText);
  const [winDraft, setWinDraft] = useState(rhythm.winOfTheDay || '');
  const [savedWin, setSavedWin] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setFocusDraft(dailyFocusText);
      setWinDraft(rhythm.winOfTheDay || '');
      setSavedWin(false);
    }
  }, [open, initialMode, dailyFocusText, rhythm.winOfTheDay]);

  if (!open) return null;

  const isEink = theme === 'eink';
  const ringsCompleted = [
    rhythm.focusDone || dailyFocusDone,
    rhythm.readingDone,
    rhythm.journalOrFocusDone,
  ].filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'morning' ? 'Start My Day' : 'Wrap Up Day'}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: isEink ? '#000000' : 'var(--border-hairline)',
        }}
      >
        {/* Header with Morning / Evening Switcher */}
        <div
          className="flex items-center justify-between border-b px-6 py-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-1 rounded-full p-1" style={{ backgroundColor: 'var(--bg-subtle)' }}>
            <button
              type="button"
              onClick={() => setMode('morning')}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition"
              style={{
                backgroundColor: mode === 'morning' ? 'var(--bg-elevated)' : 'transparent',
                color: mode === 'morning' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <Sun className="h-3.5 w-3.5" style={{ color: isEink ? '#000000' : '#C28229' }} />
              <span>Start My Day</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('evening')}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition"
              style={{
                backgroundColor: mode === 'evening' ? 'var(--bg-elevated)' : 'transparent',
                color: mode === 'evening' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <Moon className="h-3.5 w-3.5" style={{ color: isEink ? '#000000' : '#4C5FD5' }} />
              <span>Wrap Up Day</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close daily ritual"
            className="rounded-xl p-1.5 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {mode === 'morning' ? (
            <>
              <div>
                <h2 className="font-serif-scribe text-2xl font-medium">
                  Begin calmly &amp; intentionally.
                </h2>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Set your single most important priority, glance at your schedule, and step straight
                  into your morning briefing or journal.
                </p>
              </div>

              {/* Step 1: Main Focus */}
              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="text-[10px] font-semibold tracking-[0.16em] uppercase" style={{ color: 'var(--accent-warm)' }}>
                  1 · Today&rsquo;s Main Focus
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (focusDraft.trim()) onSetDailyFocus(focusDraft.trim());
                  }}
                  className="mt-2.5 flex gap-2"
                >
                  <input
                    type="text"
                    value={focusDraft}
                    onChange={(e) => setFocusDraft(e.target.value)}
                    placeholder="What is the one thing that will make today great?"
                    className="flex-1 rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    type="submit"
                    className="rounded-xl px-3.5 py-2 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-contrast)',
                    }}
                  >
                    Set
                  </button>
                </form>
              </div>

              {/* Step 2: Today's Schedule */}
              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
                    <Calendar className="h-3.5 w-3.5" />
                    <span>2 · Today&rsquo;s Diary ({todayEvents.length})</span>
                  </span>
                </div>
                {todayEvents.length === 0 ? (
                  <p className="font-serif-scribe mt-2.5 text-sm italic" style={{ color: 'var(--text-muted)' }}>
                    Open calendar today — generous room for deep work and reading.
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-2">
                    {todayEvents.slice(0, 4).map((ev) => (
                      <li key={ev.id} className="flex items-center gap-2.5 text-xs">
                        <span className="inline-flex items-center gap-1 font-semibold tabular-nums" style={{ color: 'var(--accent-warm)' }}>
                          <Clock className="h-3 w-3" />
                          {formatTime(ev)}
                        </span>
                        <span className="truncate font-medium">{ev.summary}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Step 3: Launch Actions */}
              <div className="grid gap-2.5 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPapers();
                  }}
                  className="flex flex-col justify-between rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <Newspaper className="h-4 w-4" style={{ color: isEink ? '#000000' : '#8C232B' }} />
                  <div className="mt-2.5">
                    <div className="text-xs font-semibold">Morning Paper</div>
                    <div className="mt-0.5 line-clamp-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {latestEdition?.leadHeadline || 'Global news & markets'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenTodaysPage();
                  }}
                  className="flex flex-col justify-between rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <Feather className="h-4 w-4" style={{ color: isEink ? '#000000' : '#2E6B47' }} />
                  <div className="mt-2.5">
                    <div className="text-xs font-semibold">Today&rsquo;s Page</div>
                    <div className="mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      Stylus daily journal
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMail();
                  }}
                  className="flex flex-col justify-between rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <Mail className="h-4 w-4" style={{ color: isEink ? '#000000' : '#25558F' }} />
                  <div className="mt-2.5">
                    <div className="text-xs font-semibold">Triage Mail</div>
                    <div className="mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      Clear key messages
                    </div>
                  </div>
                </button>
              </div>
            </>
          ) : (
            <>
              <div>
                <h2 className="font-serif-scribe text-2xl font-medium">
                  Close the day with clarity.
                </h2>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Review your quiet momentum from today, note one highlight, and glance gently at
                  tomorrow.
                </p>
              </div>

              {/* Today's Rhythm Summary */}
              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
                    Today&rsquo;s Rhythm · {ringsCompleted}/3 Complete
                  </span>
                  {streak > 0 && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: isEink ? '#000000' : '#B4691E',
                      }}
                    >
                      <Flame className="h-3 w-3" />
                      <span>{streak}-day streak</span>
                    </span>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    {
                      label: 'Main Focus',
                      done: rhythm.focusDone || dailyFocusDone,
                      icon: <Sparkles className="h-3.5 w-3.5" />,
                    },
                    {
                      label: 'Reading / Paper',
                      done: rhythm.readingDone,
                      icon: <BookOpen className="h-3.5 w-3.5" />,
                    },
                    {
                      label: 'Journal / Focus',
                      done: rhythm.journalOrFocusDone,
                      icon: <Feather className="h-3.5 w-3.5" />,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex flex-col items-center rounded-xl border p-2.5 text-center"
                      style={{
                        borderColor: item.done
                          ? isEink
                            ? '#000000'
                            : '#3A6F4F'
                          : 'var(--border-hairline)',
                        backgroundColor: item.done ? 'var(--bg-elevated)' : 'transparent',
                      }}
                    >
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: item.done
                            ? isEink
                              ? '#000000'
                              : '#2E6B47'
                            : 'var(--bg-subtle)',
                          color: item.done ? '#FFFFFF' : 'var(--text-muted)',
                        }}
                      >
                        {item.done ? <Check className="h-3.5 w-3.5" /> : item.icon}
                      </span>
                      <span className="mt-1.5 text-[11px] font-medium">{item.label}</span>
                    </div>
                  ))}
                </div>

                {(rhythm.focusMinutes > 0 || rhythm.tasksCompleted > 0) && (
                  <div className="mt-3 flex flex-wrap gap-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {rhythm.focusMinutes > 0 && (
                      <span>• {rhythm.focusMinutes} deep focus minutes</span>
                    )}
                    {rhythm.tasksCompleted > 0 && (
                      <span>• {rhythm.tasksCompleted} tasks checked off</span>
                    )}
                  </div>
                )}
              </div>

              {/* Win of the Day Reflection */}
              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="text-[10px] font-semibold tracking-[0.16em] uppercase" style={{ color: 'var(--accent-warm)' }}>
                  Win of the Day / Gratitude
                </div>
                <textarea
                  rows={2}
                  value={winDraft}
                  onChange={(e) => {
                    setWinDraft(e.target.value);
                    setSavedWin(false);
                  }}
                  placeholder="What went well today, or what are you grateful for?"
                  className="mt-2 w-full resize-none rounded-xl border p-3 text-sm outline-none"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                  }}
                />
                <div className="mt-2.5 flex items-center justify-between">
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {savedWin ? 'Saved to Today’s Daily Journal!' : 'Saves to Today’s Page in Daily Journal'}
                  </span>
                  <button
                    type="button"
                    disabled={!winDraft.trim()}
                    onClick={() => {
                      onSaveWinOfDay(winDraft.trim());
                      setSavedWin(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-medium disabled:opacity-40"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-contrast)',
                    }}
                  >
                    {savedWin ? <Check className="h-3.5 w-3.5" /> : <Feather className="h-3.5 w-3.5" />}
                    <span>{savedWin ? 'Saved' : 'Save Win'}</span>
                  </button>
                </div>
              </div>

              {/* Tomorrow's First Look */}
              <div
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
                    Tomorrow&rsquo;s First Look
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPapers();
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
                    style={{ color: 'var(--accent-warm)' }}
                  >
                    <span>Evening Paper</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
                {tomorrowEvents.length === 0 ? (
                  <p className="font-serif-scribe mt-2 text-sm italic" style={{ color: 'var(--text-muted)' }}>
                    No early engagements on tomorrow&rsquo;s calendar — rest easy.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {tomorrowEvents.slice(0, 3).map((ev) => (
                      <li key={ev.id} className="flex items-center gap-2 text-xs">
                        <span className="font-semibold tabular-nums" style={{ color: 'var(--accent-warm)' }}>
                          {formatTime(ev)}
                        </span>
                        <span className="truncate font-medium">{ev.summary}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
