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

export async function fetchBriefingCalendarEvents(
  options: { interactive?: boolean } = { interactive: false }
): Promise<{ today: CalendarEventItem[]; tomorrow: CalendarEventItem[] }> {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 23, 59, 59, 999);

  const todayKey = getLocalDateKey(startOfToday);
  const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrowKey = getLocalDateKey(tomorrowDate);

  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: startOfToday.toISOString(),
    timeMax: endOfTomorrow.toISOString(),
    maxResults: '40',
  });

  const data = await fetchWorkspaceApi<{ items?: RawGoogleCalendarEvent[] }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {},
    options
  );

  const today: CalendarEventItem[] = [];
  const tomorrow: CalendarEventItem[] = [];

  for (const ev of data.items || []) {
    if (ev.status === 'cancelled') continue;
    const isAllDay = Boolean(ev.start?.date && !ev.start?.dateTime);
    const startIso = ev.start?.dateTime || ev.start?.date || '';
    if (!startIso) continue;

    const eventDateKey = isAllDay
      ? startIso.slice(0, 10)
      : getLocalDateKey(new Date(startIso));

    const item: CalendarEventItem = {
      id: ev.id,
      summary: ev.summary?.trim() || '(Untitled engagement)',
      startIso,
      endIso: ev.end?.dateTime || ev.end?.date,
      isAllDay,
      location: ev.location?.trim(),
      description: ev.description?.trim(),
      htmlLink: ev.htmlLink,
    };

    if (eventDateKey === todayKey) {
      today.push(item);
    } else if (eventDateKey === tomorrowKey) {
      tomorrow.push(item);
    }
  }

  return { today, tomorrow };
}
