import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarEventItem, ConfirmDialogState } from '../types';
import { getAccessToken, hasValidAccessToken, initGoogleAuth } from '../services/googleAuth';
import {
  CalendarEventDraft,
  createCalendarEvent,
  deleteCalendarEvent,
  fetchCalendarEventsRange,
  updateCalendarEvent,
} from '../services/googleCalendar';
import { GoogleAuthorizeButton } from './GoogleAuthorizeButton';
import { TasksPanel } from './TasksPanel';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';

interface CalendarViewProps {
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onToast: (msg: string) => void;
}

function toLocalDateKey(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function toHHMM(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '09:00';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatEventTime(ev: CalendarEventItem): string {
  if (ev.isAllDay) return 'All day';
  const start = new Date(ev.startIso);
  const startStr = start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (!ev.endIso) return startStr;
  const end = new Date(ev.endIso);
  const endStr = end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `${startStr} – ${endStr}`;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CalendarView: React.FC<CalendarViewProps> = ({
  onRequestConfirm,
  onToast,
}) => {
  const today = useMemo(() => new Date(), []);
  const todayKey = toLocalDateKey(today);

  const [connected, setConnected] = useState<boolean>(hasValidAccessToken());
  const [viewYear, setViewYear] = useState<number>(today.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [showEventModal, setShowEventModal] = useState<boolean>(false);
  const [draft, setDraft] = useState<CalendarEventDraft>({
    summary: '',
    date: todayKey,
    isAllDay: false,
    startTime: '09:00',
    endTime: '10:00',
    location: '',
    description: '',
  });

  const loadMonthEvents = useCallback(
    async (year = viewYear, month = viewMonth, interactive = false) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const rangeStart = new Date(year, month, 1, 0, 0, 0);
        rangeStart.setDate(rangeStart.getDate() - 7);
        const rangeEnd = new Date(year, month + 1, 0, 23, 59, 59);
        rangeEnd.setDate(rangeEnd.getDate() + 7);

        const list = await fetchCalendarEventsRange(rangeStart, rangeEnd, { interactive });
        setEvents(list);
        setConnected(true);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Not authenticated') || msg.includes('401')) {
          setConnected(false);
          if (msg.includes('401')) setErrorMsg(msg);
        } else if (msg.includes('403') || msg.includes('insufficient')) {
          setConnected(false);
          setErrorMsg(
            'Calendar write permission is needed. Click "Connect Google Calendar" below to approve viewing and editing events.'
          );
        } else {
          setErrorMsg(msg);
        }
      } finally {
        setLoading(false);
      }
    },
    [viewMonth, viewYear]
  );

  useEffect(() => {
    initGoogleAuth();
    if (hasValidAccessToken()) {
      void loadMonthEvents(viewYear, viewMonth, false);
    }
  }, [loadMonthEvents, viewMonth, viewYear]);

  const handleAuthorize = async (forceConsent = true) => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await getAccessToken({
        interactive: true,
        prompt: forceConsent ? 'consent' : undefined,
      });
      setConnected(true);
      await loadMonthEvents(viewYear, viewMonth, false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Calendar authorization cancelled.');
      setConnected(false);
    } finally {
      setLoading(false);
    }
  };

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of events) {
      const key = ev.isAllDay ? ev.startIso.slice(0, 10) : toLocalDateKey(new Date(ev.startIso));
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(ev);
    }
    return map;
  }, [events]);

  const monthCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = firstDay.getDay();
    const gridStart = new Date(viewYear, viewMonth, 1 - startOffset);
    const cells: Array<{ date: Date; key: string; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      cells.push({
        date: d,
        key: toLocalDateKey(d),
        inMonth: d.getMonth() === viewMonth,
      });
    }
    return cells;
  }, [viewMonth, viewYear]);

  const selectedDayEvents = eventsByDay.get(selectedDateKey) || [];

  const openCreateModal = (dateKey = selectedDateKey) => {
    setEditingEventId(null);
    setDraft({
      summary: '',
      date: dateKey,
      isAllDay: false,
      startTime: '09:00',
      endTime: '10:00',
      location: '',
      description: '',
    });
    setShowEventModal(true);
  };

  const openEditModal = (ev: CalendarEventItem) => {
    setEditingEventId(ev.id);
    const dateKey = ev.isAllDay ? ev.startIso.slice(0, 10) : toLocalDateKey(new Date(ev.startIso));
    setDraft({
      summary: ev.summary,
      date: dateKey,
      isAllDay: ev.isAllDay,
      startTime: ev.isAllDay ? '09:00' : toHHMM(ev.startIso),
      endTime: ev.isAllDay || !ev.endIso ? '10:00' : toHHMM(ev.endIso),
      location: ev.location || '',
      description: ev.description || '',
    });
    setShowEventModal(true);
  };

  const handleSubmitDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.summary.trim()) return;
    const isEdit = Boolean(editingEventId);
    const timeSummary = draft.isAllDay
      ? `${draft.date} (All day)`
      : `${draft.date}, ${draft.startTime}–${draft.endTime}`;

    onRequestConfirm({
      title: isEdit ? 'Update Calendar Event?' : 'Add Event to Google Calendar?',
      actionLabel: isEdit ? 'Update Google Calendar event' : 'Create Google Calendar event',
      targetName: `${draft.summary.trim()} (${timeSummary})`,
      itemCount: 1,
      description: isEdit
        ? 'Confirm to save your changes to this event on your primary Google Calendar.'
        : 'Confirm to schedule this new event on your primary Google Calendar.',
      confirmText: isEdit ? 'Save Changes' : 'Add Event',
      onConfirm: async () => {
        try {
          if (isEdit && editingEventId) {
            await updateCalendarEvent(editingEventId, draft);
            onToast(`Updated "${draft.summary.trim()}".`);
          } else {
            await createCalendarEvent(draft);
            onToast(`Added "${draft.summary.trim()}" to your Google Calendar.`);
          }
          setShowEventModal(false);
          setSelectedDateKey(draft.date);
          await loadMonthEvents(viewYear, viewMonth, false);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Calendar update failed.';
          setErrorMsg(msg);
          onToast(msg);
        }
      },
    });
  };

  const requestDelete = (ev: CalendarEventItem) => {
    onRequestConfirm({
      title: 'Delete Calendar Event?',
      actionLabel: 'Delete Google Calendar event',
      targetName: ev.summary,
      itemCount: 1,
      description: `This removes "${ev.summary}" from your primary Google Calendar.`,
      confirmText: 'Delete Event',
      destructive: true,
      onConfirm: async () => {
        try {
          await deleteCalendarEvent(ev.id);
          onToast(`Deleted "${ev.summary}".`);
          await loadMonthEvents(viewYear, viewMonth, false);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Could not delete event.';
          setErrorMsg(msg);
          onToast(msg);
        }
      },
    });
  };

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString([], {
    month: 'long',
    year: 'numeric',
  });

  const selectedDateDisplay = (() => {
    const [y, m, d] = selectedDateKey.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString([], {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  })();

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <header
        className="border-b px-5 py-4 sm:px-8"
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif-scribe text-2xl font-medium tracking-tight sm:text-3xl">
              Calendar
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              View your monthly diary &amp; schedule, edit, or remove Google Calendar events
            </p>
          </div>

          {connected && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setViewYear(today.getFullYear());
                  setViewMonth(today.getMonth());
                  setSelectedDateKey(todayKey);
                }}
                className="rounded-xl border px-3 py-2 text-xs font-medium transition hover:bg-black/5"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => void loadMonthEvents(viewYear, viewMonth, false)}
                aria-label="Refresh Calendar"
                className="rounded-xl border p-2 transition hover:bg-black/5"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => openCreateModal(selectedDateKey)}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium shadow-sm transition hover:opacity-90"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                <Plus className="h-4 w-4" />
                <span>New Event</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {errorMsg && (
        <div
          role="alert"
          className="mx-5 mt-4 flex items-start gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs sm:mx-8"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div className="flex-1 text-red-700 dark:text-red-300">
            <p className="font-medium">{errorMsg}</p>
            {(errorMsg.includes('403') || errorMsg.includes('permission') || errorMsg.includes('401')) && (
              <button
                type="button"
                onClick={() => void handleAuthorize(true)}
                className="mt-2 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
              >
                Re-authorize Google Calendar
              </button>
            )}
          </div>
        </div>
      )}

      {!connected ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div
            className="w-full max-w-md rounded-2xl border p-8 text-center"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <CalendarIcon className="mx-auto h-11 w-11" style={{ color: 'var(--accent-warm)' }} />
            <h2 className="font-serif-scribe mt-3 text-2xl font-medium">
              Connect Google Calendar
            </h2>
            <p
              className="mt-2 text-sm leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              View your monthly calendar, add new engagements, edit times, and keep your Daily
              Papers diary synced automatically.
            </p>
            <div className="mt-6 flex justify-center">
              <GoogleAuthorizeButton
                onClick={() => void handleAuthorize(true)}
                disabled={loading}
                label={loading ? 'Connecting...' : 'Connect Google Calendar'}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          {/* Month Grid */}
          <div className="flex flex-1 flex-col p-4 sm:p-6 lg:overflow-y-auto">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-serif-scribe text-xl font-semibold sm:text-2xl">{monthLabel}</h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Previous month"
                  className="rounded-xl border p-2 hover:bg-black/5"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Next month"
                  className="rounded-xl border p-2 hover:bg-black/5"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-1.5">
                  {w}
                </div>
              ))}
            </div>

            <div className="mt-1 grid flex-1 grid-cols-7 gap-1.5">
              {monthCells.map((cell) => {
                const dayEvents = eventsByDay.get(cell.key) || [];
                const isToday = cell.key === todayKey;
                const isSelected = cell.key === selectedDateKey;

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => setSelectedDateKey(cell.key)}
                    className="flex min-h-[76px] flex-col rounded-xl border p-1.5 text-left transition sm:min-h-[92px] sm:p-2"
                    style={{
                      borderColor: isSelected
                        ? 'var(--accent-warm)'
                        : 'var(--border-hairline)',
                      backgroundColor: isSelected
                        ? 'var(--bg-subtle)'
                        : cell.inMonth
                          ? 'var(--bg-surface)'
                          : 'transparent',
                      opacity: cell.inMonth ? 1 : 0.45,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                          isToday ? 'text-white' : ''
                        }`}
                        style={{
                          backgroundColor: isToday ? '#6E1E24' : 'transparent',
                        }}
                      >
                        {cell.date.getDate()}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="text-[10px] font-medium" style={{ color: 'var(--accent-warm)' }}>
                          {dayEvents.length}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 space-y-0.5 overflow-hidden">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className="truncate rounded px-1 py-0.5 text-[10px] font-medium"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {ev.summary}
                        </div>
                      ))}
                      {dayEvents.length > 2 && (
                        <div className="px-1 text-[9px]" style={{ color: 'var(--text-muted)' }}>
                          +{dayEvents.length - 2} more
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Day Agenda */}
          <aside
            className="w-full shrink-0 border-t p-5 lg:w-96 lg:overflow-y-auto lg:border-t-0 lg:border-l"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                  Day Diary
                </div>
                <h3 className="font-serif-scribe mt-0.5 text-xl font-semibold">
                  {selectedDateDisplay}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => openCreateModal(selectedDateKey)}
                title="Add event on this day"
                className="rounded-xl border p-2 transition hover:bg-black/5"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {loading && selectedDayEvents.length === 0 ? (
              <div className="flex items-center gap-2 py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading events...</span>
              </div>
            ) : selectedDayEvents.length === 0 ? (
              <div
                className="mt-5 rounded-2xl border p-6 text-center"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-elevated)',
                }}
              >
                <p className="font-serif-scribe text-base italic" style={{ color: 'var(--text-secondary)' }}>
                  No engagements scheduled for this day.
                </p>
                <button
                  type="button"
                  onClick={() => openCreateModal(selectedDateKey)}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Schedule Event</span>
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {selectedDayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-2xl border p-4"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <Clock className="h-3 w-3" />
                        {formatEventTime(ev)}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(ev)}
                          aria-label={`Edit ${ev.summary}`}
                          className="rounded-lg p-1.5 hover:bg-black/5"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(ev)}
                          aria-label={`Delete ${ev.summary}`}
                          className="rounded-lg p-1.5 hover:bg-red-500/10 hover:text-red-600"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="font-serif-scribe mt-2 text-lg font-medium leading-snug">
                      {ev.summary}
                    </div>

                    {ev.location && (
                      <div className="mt-1 flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span>{ev.location}</span>
                      </div>
                    )}

                    {ev.description && (
                      <p
                        className="mt-2 whitespace-pre-line border-l-2 pl-2.5 text-xs leading-relaxed"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {ev.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="mt-6 border-t pt-5" style={{ borderColor: 'var(--border-hairline)' }}>
              <TasksPanel compact onRequestConfirm={onRequestConfirm} onToast={onToast} />
            </div>
          </aside>
        </div>
      )}

      {/* Create / Edit Calendar Event Modal */}
      {showEventModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setShowEventModal(false)}
        >
          <form
            onSubmit={handleSubmitDraft}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border p-6 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif-scribe text-2xl font-medium">
                {editingEventId ? 'Edit Event' : 'New Calendar Event'}
              </h2>
              <button
                type="button"
                onClick={() => setShowEventModal(false)}
                className="rounded-lg p-1.5 hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Event Title
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={draft.summary}
                  onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                  placeholder="e.g., Strategy Review, Dentist, Dinner..."
                  className="mt-1 w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={draft.date}
                    onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={draft.isAllDay}
                      onChange={(e) => setDraft({ ...draft, isAllDay: e.target.checked })}
                      className="h-4 w-4 rounded accent-amber-700"
                    />
                    <span>All-day event</span>
                  </label>
                </div>
              </div>

              {!draft.isAllDay && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Start Time
                    </label>
                    <input
                      type="time"
                      required
                      value={draft.startTime}
                      onChange={(e) => setDraft({ ...draft, startTime: e.target.value })}
                      className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      End Time
                    </label>
                    <input
                      type="time"
                      required
                      value={draft.endTime}
                      onChange={(e) => setDraft({ ...draft, endTime: e.target.value })}
                      className="mt-1 w-full rounded-xl border px-3 py-2 text-sm outline-none"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Location (optional)
                </label>
                <input
                  type="text"
                  value={draft.location}
                  onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                  placeholder="Room, address, or meeting link"
                  className="mt-1 w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div>
                <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Notes (optional)
                </label>
                <textarea
                  rows={3}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  placeholder="Agenda or briefing notes..."
                  className="mt-1 w-full rounded-xl border p-3 text-sm outline-none"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEventModal(false)}
                className="rounded-xl border px-4 py-2 text-sm font-medium"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl px-5 py-2 text-sm font-medium"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                {editingEventId ? 'Review & Update' : 'Review & Add'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
