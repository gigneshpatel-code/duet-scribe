import React, { useEffect, useRef, useState } from 'react';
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
  Check,
  ChevronDown,
  Clock,
  Cloud,
  CloudSun,
  Columns2,
  ExternalLink,
  Feather,
  FileText,
  Globe,
  Image as ImageIcon,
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
  Upload,
  X,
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

type WelcomeSceneId = 'vibrant' | 'coast' | 'watercolor' | 'custom';

const WELCOME_SCENES: Array<{
  id: Exclude<WelcomeSceneId, 'custom'>;
  label: string;
  src: string;
  lightText: boolean;
}> = [
  { id: 'vibrant', label: 'Wildflower Meadow', src: './desk-vibrant.jpg', lightText: true },
  { id: 'coast', label: 'Sunlit Coast', src: './desk-coast.jpg', lightText: true },
  { id: 'watercolor', label: 'Soft Hills', src: './desk-hero.jpg', lightText: false },
];

const DAILY_QUOTES: Array<{ text: string; author: string }> = [
  { text: 'Simplicity is the ultimate sophistication.', author: 'Leonardo da Vinci' },
  { text: 'Well begun is half done.', author: 'Aristotle' },
  { text: 'Focus on being productive instead of busy.', author: 'Tim Ferriss' },
  { text: 'Calm mind brings inner strength and self-confidence.', author: 'Dalai Lama' },
  { text: 'A room without books is like a body without a soul.', author: 'Marcus Tullius Cicero' },
  { text: 'How we spend our days is, of course, how we spend our lives.', author: 'Annie Dillard' },
  { text: 'Small daily improvements over time lead to stunning results.', author: 'Robin Sharma' },
  { text: 'Clarity precedes mastery.', author: 'Robin Sharma' },
  { text: 'Wherever you are, be all there.', author: 'Jim Elliot' },
  { text: 'Do less, with greater intention.', author: 'Greg McKeown' },
];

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

const STORAGE_NAME_KEY = 'duet_scribe_welcome_name';
const STORAGE_SCENE_KEY = 'duet_scribe_welcome_scene';
const STORAGE_CUSTOM_BG_KEY = 'duet_scribe_welcome_custom_bg';
const STORAGE_FOCUS_KEY = 'duet_scribe_daily_focus_v1';

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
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

interface DailyFocusState {
  dateKey: string;
  text: string;
  done: boolean;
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
  const workspaceSectionRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [now, setNow] = useState<Date>(() => new Date());
  const [todayEvents, setTodayEvents] = useState<CalendarEventItem[]>([]);
  const [recentDocs, setRecentDocs] = useState<WorkspaceFileItem[]>([]);
  const [calendarSignedIn, setCalendarSignedIn] = useState<boolean>(hasValidAccessToken());

  // Momentum Welcome state: editable name, daily main focus, quick search, scene picker
  const [userName, setUserName] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_NAME_KEY) || '';
    } catch {
      return '';
    }
  });
  const [editingName, setEditingName] = useState(false);

  const [sceneId, setSceneId] = useState<WelcomeSceneId>(() => {
    try {
      return (localStorage.getItem(STORAGE_SCENE_KEY) as WelcomeSceneId) || 'vibrant';
    } catch {
      return 'vibrant';
    }
  });
  const [customBgUrl, setCustomBgUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_CUSTOM_BG_KEY) || '';
    } catch {
      return '';
    }
  });

  const [dailyFocus, setDailyFocus] = useState<DailyFocusState>(() => {
    const today = getTodayKey();
    try {
      const raw = localStorage.getItem(STORAGE_FOCUS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DailyFocusState;
        if (parsed.dateKey === today) return parsed;
      }
    } catch {
      // Ignore storage error
    }
    return { dateKey: today, text: '', done: false };
  });
  const [focusDraft, setFocusDraft] = useState('');
  const [searchDraft, setSearchDraft] = useState('');

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15_000);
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

  const persistFocus = (next: DailyFocusState) => {
    setDailyFocus(next);
    try {
      localStorage.setItem(STORAGE_FOCUS_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const selectScene = (id: WelcomeSceneId) => {
    setSceneId(id);
    try {
      localStorage.setItem(STORAGE_SCENE_KEY, id);
    } catch {
      // Ignore
    }
  };

  const cycleScene = () => {
    const order: WelcomeSceneId[] = customBgUrl
      ? ['vibrant', 'coast', 'watercolor', 'custom']
      : ['vibrant', 'coast', 'watercolor'];
    const nextIdx = (order.indexOf(sceneId) + 1) % order.length;
    selectScene(order[nextIdx]);
  };

  const handleUploadCustomPhoto = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomBgUrl(reader.result);
        try {
          localStorage.setItem(STORAGE_CUSTOM_BG_KEY, reader.result);
        } catch {
          // Ignore if image is very large
        }
        selectScene('custom');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveName = (val: string) => {
    const clean = val.trim();
    setUserName(clean);
    setEditingName(false);
    try {
      localStorage.setItem(STORAGE_NAME_KEY, clean);
    } catch {
      // Ignore
    }
  };

  const handleQuickWebSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchDraft.trim();
    if (!q) {
      onOpenSearch();
      return;
    }
    const url = /^https?:\/\//i.test(q)
      ? q
      : /^[a-z0-9-]+(\.[a-z]{2,})+/i.test(q) && !/\s/.test(q)
        ? `https://${q}`
        : `https://www.google.com/search?q=${encodeURIComponent(q)}`;
    window.open(url, 'duet_scribe_chrome_window', 'popup=yes,width=1080,height=760,noopener,noreferrer');
    setSearchDraft('');
  };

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
  const timeLine = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

  const dayOfYear = Math.floor(
    (now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86_400_000
  );
  const dailyQuote = DAILY_QUOTES[dayOfYear % DAILY_QUOTES.length];

  const activeSceneMeta =
    sceneId === 'custom' && customBgUrl
      ? { label: 'My Photo', src: customBgUrl, lightText: true }
      : WELCOME_SCENES.find((s) => s.id === sceneId) || WELCOME_SCENES[0];

  const useWhiteWelcomeText = !isEink && (activeSceneMeta.lightText || isDark);

  // Bright, clean surface tokens for Desk section below the Momentum welcome screen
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
      className="h-full overflow-y-auto scroll-smooth"
      style={{ backgroundColor: pageBg, color: 'var(--text-primary)' }}
    >
      {/* FULL-SCREEN MOMENTUM-STYLE BRIGHT OPENING WELCOME PAGE */}
      <section
        aria-label="Welcome Home"
        className="relative flex min-h-[calc(100vh-44px)] w-full flex-col justify-between overflow-hidden px-5 py-6 sm:px-9 sm:py-7"
        style={{
          backgroundColor: isEink ? '#FFFFFF' : isDark ? '#181C1F' : '#87B7DE',
        }}
      >
        {/* Vibrant Full-Bleed Scenic Photograph (hidden in E-Ink mode) */}
        {!isEink && (
          <>
            <img
              src={activeSceneMeta.src}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center select-none"
              style={{
                opacity: isDark ? 0.58 : 1,
              }}
            />
            {/* Balanced luminous veil so white Momentum typography shines crisply while keeping the scene vibrant */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background: activeSceneMeta.lightText
                  ? isDark
                    ? 'linear-gradient(180deg, rgba(12,18,26,0.52) 0%, rgba(12,18,26,0.36) 50%, rgba(12,18,26,0.58) 100%)'
                    : 'linear-gradient(180deg, rgba(18,38,62,0.18) 0%, rgba(18,38,62,0.24) 48%, rgba(18,32,24,0.34) 100%)'
                  : 'linear-gradient(180deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.14) 52%, rgba(255,255,255,0.18) 100%)',
              }}
            />
          </>
        )}

        {/* Momentum Top Bar: Quick Links (Left) + Weather (Right) */}
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {!isReadingMode && (
              <button
                type="button"
                onClick={onOpenWorkspaceLauncher}
                className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium backdrop-blur-md transition hover:scale-[1.02]"
                style={{
                  borderColor: useWhiteWelcomeText ? 'rgba(255,255,255,0.32)' : softBorder,
                  backgroundColor: useWhiteWelcomeText
                    ? 'rgba(255,255,255,0.18)'
                    : 'rgba(255,255,255,0.82)',
                  color: useWhiteWelcomeText ? '#FFFFFF' : '#1E2720',
                }}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Links &amp; Suite</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenTodaysPage}
              className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium backdrop-blur-md transition hover:scale-[1.02]"
              style={{
                borderColor: useWhiteWelcomeText ? 'rgba(255,255,255,0.32)' : softBorder,
                backgroundColor: useWhiteWelcomeText
                  ? 'rgba(255,255,255,0.18)'
                  : 'rgba(255,255,255,0.82)',
                color: useWhiteWelcomeText ? '#FFFFFF' : '#1E2720',
              }}
            >
              <Feather className="h-3.5 w-3.5" />
              <span>Today&rsquo;s Page</span>
            </button>

            <button
              type="button"
              onClick={onToggleSpotify}
              className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium backdrop-blur-md transition hover:scale-[1.02]"
              style={{
                borderColor: useWhiteWelcomeText ? 'rgba(255,255,255,0.32)' : softBorder,
                backgroundColor: useWhiteWelcomeText
                  ? 'rgba(255,255,255,0.18)'
                  : 'rgba(255,255,255,0.82)',
                color: useWhiteWelcomeText ? '#FFFFFF' : '#1E2720',
              }}
            >
              <Music2 className="h-3.5 w-3.5" />
              <span>Spotify</span>
            </button>
          </div>

          {/* Right: Momentum-style Weather Widget */}
          <div className="flex items-center gap-3">
            {latestEdition?.weather && (
              <div
                className="flex items-center gap-2 rounded-2xl border px-3.5 py-2 backdrop-blur-md"
                style={{
                  borderColor: useWhiteWelcomeText ? 'rgba(255,255,255,0.28)' : softBorder,
                  backgroundColor: useWhiteWelcomeText
                    ? 'rgba(255,255,255,0.16)'
                    : 'rgba(255,255,255,0.82)',
                  color: useWhiteWelcomeText ? '#FFFFFF' : '#1E2720',
                }}
              >
                <CloudSun className="h-5 w-5" />
                <div className="text-right leading-tight">
                  <div className="text-base font-semibold tabular-nums">
                    {latestEdition.weather.tempC}°
                  </div>
                  <div className="text-[10px] opacity-90">
                    {latestEdition.weather.location} · {latestEdition.weather.condition}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* MOMENTUM CENTER FOCAL HERO: Clock + Personal Greeting + Main Focus + Search */}
        <div
          className="relative z-10 mx-auto my-auto flex w-full max-w-2xl flex-col items-center py-8 text-center"
          style={{
            color: useWhiteWelcomeText ? '#FFFFFF' : '#1E2720',
            textShadow: useWhiteWelcomeText ? '0 2px 24px rgba(10, 22, 34, 0.32)' : 'none',
          }}
        >
          <div className="text-xs font-medium tracking-[0.22em] uppercase opacity-90">
            {dateLine}
            {workMode !== 'all' ? ` · ${workMode} mode` : ''}
          </div>

          {/* Giant Crisp Momentum Live Clock */}
          <div className="mt-2 text-7xl font-light tracking-tight tabular-nums sm:text-[104px] sm:leading-none">
            {timeLine}
          </div>

          {/* Personal Greeting with Click-to-Personalize Name */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-2xl font-medium tracking-tight sm:text-4xl">
            <span>{getGreeting(hour)}</span>
            {editingName ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSaveName(userName);
                }}
                className="inline-flex items-center"
              >
                <span>,&nbsp;</span>
                <input
                  type="text"
                  autoFocus
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  onBlur={() => handleSaveName(userName)}
                  placeholder="Your name"
                  className="w-40 border-b-2 bg-transparent text-center outline-none"
                  style={{
                    borderColor: useWhiteWelcomeText ? 'rgba(255,255,255,0.85)' : '#1E2720',
                  }}
                />
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setEditingName(true)}
                title="Click to personalize your welcome name"
                className="transition hover:opacity-85"
              >
                {userName ? `, ${userName}.` : '.'}
              </button>
            )}
          </div>

          {/* Momentum Signature: "What is your main focus for today?" */}
          <div className="mt-7 w-full max-w-lg">
            {!dailyFocus.text ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!focusDraft.trim()) return;
                  persistFocus({ dateKey: getTodayKey(), text: focusDraft.trim(), done: false });
                  setFocusDraft('');
                }}
                className="flex flex-col items-center"
              >
                <label
                  htmlFor="momentum-main-focus"
                  className="text-base font-normal opacity-95 sm:text-xl"
                >
                  What is your main focus for today?
                </label>
                <input
                  id="momentum-main-focus"
                  type="text"
                  value={focusDraft}
                  onChange={(e) => setFocusDraft(e.target.value)}
                  placeholder="Type your #1 goal and press Enter..."
                  className="mt-2.5 w-full max-w-md border-b-2 bg-transparent pb-1.5 text-center text-lg font-medium outline-none placeholder:opacity-65 sm:text-xl"
                  style={{
                    borderColor: useWhiteWelcomeText
                      ? 'rgba(255,255,255,0.72)'
                      : 'rgba(30,39,32,0.45)',
                    color: useWhiteWelcomeText ? '#FFFFFF' : '#1E2720',
                  }}
                />
              </form>
            ) : (
              <div className="flex flex-col items-center">
                <span className="text-[11px] font-semibold tracking-[0.22em] uppercase opacity-85">
                  TODAY&rsquo;S MAIN FOCUS
                </span>
                <div className="group mt-2 inline-flex items-center gap-3 rounded-2xl border px-4 py-2 backdrop-blur-md"
                  style={{
                    borderColor: useWhiteWelcomeText ? 'rgba(255,255,255,0.3)' : softBorder,
                    backgroundColor: useWhiteWelcomeText
                      ? 'rgba(255,255,255,0.16)'
                      : 'rgba(255,255,255,0.76)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => persistFocus({ ...dailyFocus, done: !dailyFocus.done })}
                    aria-label="Toggle main focus complete"
                    className="flex h-5 w-5 items-center justify-center rounded-md border-2 transition"
                    style={{
                      borderColor: useWhiteWelcomeText ? '#FFFFFF' : '#2E4A39',
                      backgroundColor: dailyFocus.done
                        ? useWhiteWelcomeText
                          ? '#FFFFFF'
                          : '#2E4A39'
                        : 'transparent',
                      color: dailyFocus.done
                        ? useWhiteWelcomeText
                          ? '#1E2720'
                          : '#FFFFFF'
                        : 'transparent',
                    }}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <span
                    className={`text-lg font-medium sm:text-xl ${
                      dailyFocus.done ? 'line-through opacity-75' : ''
                    }`}
                  >
                    {dailyFocus.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => persistFocus({ dateKey: getTodayKey(), text: '', done: false })}
                    aria-label="Clear today's focus"
                    className="rounded-full p-1 opacity-60 transition hover:bg-black/15 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {dailyFocus.done && (
                  <span className="mt-1.5 text-xs font-medium opacity-95">
                    Nice work — focus complete!
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Bright Translucent Momentum Search Bar (Google Web + App Search) */}
          <form
            onSubmit={handleQuickWebSearch}
            className="mt-7 flex w-full max-w-md items-center gap-2 rounded-full border px-4 py-2.5 shadow-lg backdrop-blur-md"
            style={{
              borderColor: isEink
                ? '#000000'
                : useWhiteWelcomeText
                  ? 'rgba(255,255,255,0.45)'
                  : softBorder,
              backgroundColor: isEink
                ? '#FFFFFF'
                : useWhiteWelcomeText
                  ? 'rgba(255,255,255,0.92)'
                  : 'rgba(255,255,255,0.94)',
              color: '#1F2421',
              textShadow: 'none',
            }}
          >
            <Search className="h-4 w-4 shrink-0 text-neutral-500" />
            <input
              type="text"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Search Google, type a URL, or press Ctrl+K..."
              className="w-full bg-transparent text-sm text-neutral-900 outline-none placeholder:text-neutral-500"
            />
            <button
              type="button"
              onClick={onOpenSearch}
              title="Search Books, Notes & OS Commands (Ctrl+K)"
              className="shrink-0 rounded-full border border-neutral-300 px-2 py-0.5 text-[10px] font-semibold text-neutral-600 hover:bg-neutral-100"
            >
              Ctrl K
            </button>
          </form>
        </div>

        {/* Momentum Bottom Footer: Scene Switcher (Left) + Daily Quote & Scroll to Desk (Center) + Quick Pad (Right) */}
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-3">
          {/* Scene Switcher + Custom Photo Upload */}
          {!isEink ? (
            <div className="flex items-center gap-1.5">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleUploadCustomPhoto(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={cycleScene}
                title="Switch welcome wallpaper scene"
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium backdrop-blur-md transition hover:opacity-95"
                style={{
                  borderColor: useWhiteWelcomeText ? 'rgba(255,255,255,0.3)' : softBorder,
                  backgroundColor: useWhiteWelcomeText
                    ? 'rgba(0,0,0,0.22)'
                    : 'rgba(255,255,255,0.8)',
                  color: useWhiteWelcomeText ? '#FFFFFF' : '#1E2720',
                }}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>{activeSceneMeta.label}</span>
              </button>
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                title="Upload your own welcome background photo"
                aria-label="Upload welcome background photo"
                className="rounded-full border p-1.5 backdrop-blur-md transition hover:opacity-95"
                style={{
                  borderColor: useWhiteWelcomeText ? 'rgba(255,255,255,0.3)' : softBorder,
                  backgroundColor: useWhiteWelcomeText
                    ? 'rgba(0,0,0,0.22)'
                    : 'rgba(255,255,255,0.8)',
                  color: useWhiteWelcomeText ? '#FFFFFF' : '#1E2720',
                }}
              >
                <Upload className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div />
          )}

          {/* Center: Daily Quote + Smooth Jump to Desk Workspace */}
          <div className="mx-auto flex flex-col items-center text-center">
            <p
              className="font-serif-scribe max-w-md text-xs italic sm:text-sm"
              style={{
                color: useWhiteWelcomeText ? 'rgba(255,255,255,0.94)' : '#2B352D',
                textShadow: useWhiteWelcomeText ? '0 1px 12px rgba(0,0,0,0.45)' : 'none',
              }}
            >
              &ldquo;{dailyQuote.text}&rdquo; — {dailyQuote.author}
            </p>
            <button
              type="button"
              onClick={() =>
                workspaceSectionRef.current?.scrollIntoView({
                  behavior: isEink ? 'auto' : 'smooth',
                })
              }
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium backdrop-blur-md transition hover:translate-y-0.5"
              style={{
                borderColor: useWhiteWelcomeText ? 'rgba(255,255,255,0.38)' : softBorder,
                backgroundColor: useWhiteWelcomeText
                  ? 'rgba(255,255,255,0.2)'
                  : 'rgba(255,255,255,0.86)',
                color: useWhiteWelcomeText ? '#FFFFFF' : '#1E2720',
              }}
            >
              <span>Your Desk, Papers &amp; Books</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Right: Quick Scratchpad */}
          <button
            type="button"
            onClick={onOpenQuickNote}
            className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium backdrop-blur-md transition hover:scale-[1.02]"
            style={{
              borderColor: useWhiteWelcomeText ? 'rgba(255,255,255,0.34)' : softBorder,
              backgroundColor: useWhiteWelcomeText
                ? 'rgba(0,0,0,0.24)'
                : 'rgba(255,255,255,0.85)',
              color: useWhiteWelcomeText ? '#FFFFFF' : '#1E2720',
            }}
          >
            <PenLine className="h-3.5 w-3.5" />
            <span>Quick Pad</span>
          </button>
        </div>
      </section>

      {/* BRIGHT, CLEAN DESK WORKSPACE BELOW THE WELCOME PAGE */}
      <div ref={workspaceSectionRef} className="px-4 py-7 sm:px-8 sm:py-10">
        <div className="mx-auto max-w-5xl space-y-7 pb-10">
          {/* Minimalist Calm Pill Navigation Strip */}
          <nav
            aria-label="Quick desk shortcuts"
            className="flex flex-wrap items-center justify-between gap-2"
          >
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
              {/* Slim signature editorial crimson ribbon along the top edge */}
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

            {/* Minimalist Today's Diary Card (hidden in Reading Mode) */}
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
    </div>
  );
};
