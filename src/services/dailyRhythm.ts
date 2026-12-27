export interface DailyRhythmDay {
  dateKey: string;
  focusDone: boolean;
  readingDone: boolean;
  journalOrFocusDone: boolean;
  focusMinutes: number;
  tasksCompleted: number;
  winOfTheDay?: string;
}

const RHYTHM_STORAGE_KEY = 'duet_scribe_daily_rhythm_v1';

export function getLocalDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

function readAllRhythm(): Record<string, DailyRhythmDay> {
  try {
    const raw = localStorage.getItem(RHYTHM_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Record<string, DailyRhythmDay>;
  } catch {
    // Ignore storage read error
  }
  return {};
}

function writeAllRhythm(map: Record<string, DailyRhythmDay>): void {
  try {
    // Keep last 90 days cleanly
    const keys = Object.keys(map).sort().slice(-90);
    const trimmed: Record<string, DailyRhythmDay> = {};
    keys.forEach((k) => {
      trimmed[k] = map[k];
    });
    localStorage.setItem(RHYTHM_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage write error
  }
}

export function getTodayRhythm(): DailyRhythmDay {
  const key = getLocalDateKey();
  const all = readAllRhythm();
  return (
    all[key] || {
      dateKey: key,
      focusDone: false,
      readingDone: false,
      journalOrFocusDone: false,
      focusMinutes: 0,
      tasksCompleted: 0,
    }
  );
}

export function patchTodayRhythm(patch: Partial<DailyRhythmDay>): DailyRhythmDay {
  const key = getLocalDateKey();
  const all = readAllRhythm();
  const current = all[key] || {
    dateKey: key,
    focusDone: false,
    readingDone: false,
    journalOrFocusDone: false,
    focusMinutes: 0,
    tasksCompleted: 0,
  };
  const next: DailyRhythmDay = { ...current, ...patch, dateKey: key };
  all[key] = next;
  writeAllRhythm(all);
  return next;
}

export function hasAnyProgress(day?: DailyRhythmDay): boolean {
  if (!day) return false;
  return Boolean(day.focusDone || day.readingDone || day.journalOrFocusDone || day.winOfTheDay);
}

export function computeQuietStreak(): number {
  const all = readAllRhythm();
  const today = new Date();
  let streak = 0;

  // Start from today; if today has no activity yet, check starting from yesterday so streak doesn't prematurely show 0 in the morning
  const todayKey = getLocalDateKey(today);
  const startOffset = hasAnyProgress(all[todayKey]) ? 0 : 1;

  for (let i = startOffset; i < 90; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const k = getLocalDateKey(d);
    if (hasAnyProgress(all[k])) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}
