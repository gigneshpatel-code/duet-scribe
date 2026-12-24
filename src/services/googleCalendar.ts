import { CalendarEventItem } from '../types';
import { fetchWorkspaceApi } from './googleAuth';

interface RawGoogleCalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  status?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

function getLocalDateKey(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function parseRawEvent(ev: RawGoogleCalendarEvent): CalendarEventItem | null {
  if (ev.status === 'cancelled') return null;
  const isAllDay = Boolean(ev.start?.date && !ev.start?.dateTime);
  const startIso = ev.start?.dateTime || ev.start?.date || '';
  if (!startIso) return null;

  return {
    id: ev.id,
    summary: ev.summary?.trim() || '(Untitled engagement)',
    startIso,
    endIso: ev.end?.dateTime || ev.end?.date,
    isAllDay,
    location: ev.location?.trim(),
    description: ev.description?.trim(),
    htmlLink: ev.htmlLink,
  };
}

export async function fetchCalendarEventsRange(
  timeMin: Date,
  timeMax: Date,
  options: { interactive?: boolean } = { interactive: false }
): Promise<CalendarEventItem[]> {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    maxResults: '120',
  });

  const data = await fetchWorkspaceApi<{ items?: RawGoogleCalendarEvent[] }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {},
    options
  );

  return (data.items || [])
    .map(parseRawEvent)
    .filter((item): item is CalendarEventItem => Boolean(item));
}

export async function fetchBriefingCalendarEvents(
  options: { interactive?: boolean } = { interactive: false }
): Promise<{ today: CalendarEventItem[]; tomorrow: CalendarEventItem[] }> {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfTomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    23,
    59,
    59,
    999
  );

  const todayKey = getLocalDateKey(startOfToday);
  const tomorrowKey = getLocalDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));

  const items = await fetchCalendarEventsRange(startOfToday, endOfTomorrow, options);
  const today: CalendarEventItem[] = [];
  const tomorrow: CalendarEventItem[] = [];

  for (const item of items) {
    const eventDateKey = item.isAllDay
      ? item.startIso.slice(0, 10)
      : getLocalDateKey(new Date(item.startIso));
    if (eventDateKey === todayKey) today.push(item);
    else if (eventDateKey === tomorrowKey) tomorrow.push(item);
  }

  return { today, tomorrow };
}

export interface CalendarEventDraft {
  summary: string;
  date: string; // YYYY-MM-DD
  isAllDay: boolean;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  location?: string;
  description?: string;
}

function buildEventPayload(draft: CalendarEventDraft): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    summary: draft.summary.trim(),
  };
  if (draft.location?.trim()) payload.location = draft.location.trim();
  if (draft.description?.trim()) payload.description = draft.description.trim();

  if (draft.isAllDay) {
    const [y, m, d] = draft.date.split('-').map(Number);
    const nextDay = new Date(y, (m || 1) - 1, (d || 1) + 1);
    payload.start = { date: draft.date };
    payload.end = { date: getLocalDateKey(nextDay) };
  } else {
    const startDt = new Date(`${draft.date}T${draft.startTime || '09:00'}:00`);
    let endDt = new Date(`${draft.date}T${draft.endTime || '10:00'}:00`);
    if (endDt.getTime() <= startDt.getTime()) {
      endDt = new Date(startDt.getTime() + 60 * 60 * 1000);
    }
    payload.start = { dateTime: startDt.toISOString() };
    payload.end = { dateTime: endDt.toISOString() };
  }

  return payload;
}

export async function createCalendarEvent(
  draft: CalendarEventDraft
): Promise<CalendarEventItem> {
  const raw = await fetchWorkspaceApi<RawGoogleCalendarEvent>(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      body: JSON.stringify(buildEventPayload(draft)),
    },
    { interactive: true }
  );
  const parsed = parseRawEvent(raw);
  if (!parsed) throw new Error('Calendar event could not be read back after creation.');
  return parsed;
}

export async function updateCalendarEvent(
  eventId: string,
  draft: CalendarEventDraft
): Promise<CalendarEventItem> {
  const raw = await fetchWorkspaceApi<RawGoogleCalendarEvent>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(buildEventPayload(draft)),
    },
    { interactive: true }
  );
  const parsed = parseRawEvent(raw);
  if (!parsed) throw new Error('Calendar event could not be read back after update.');
  return parsed;
}

export async function deleteCalendarEvent(eventId: string): Promise<void> {
  await fetchWorkspaceApi<void>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    { method: 'DELETE' },
    { interactive: true }
  );
}
