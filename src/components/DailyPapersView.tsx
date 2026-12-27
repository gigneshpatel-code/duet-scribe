import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarEventItem,
  ConfirmDialogState,
  DailyPaperArticle,
  DailyPaperEdition,
  DailyPaperUserNotes,
  DailyPapersFeed,
  InkStroke,
  StickyNote,
  ThemeMode,
  WritingTool,
} from '../types';
import {
  getAccessToken,
  hasValidAccessToken,
  initGoogleAuth,
} from '../services/googleAuth';
import { fetchBriefingCalendarEvents } from '../services/googleCalendar';
import { loadPaperNotes, savePaperNotes } from '../services/localStore';
import {
  drawPaperTemplate,
  exportDailyPaperToPdf,
  triggerFileDownload,
} from '../services/pdfUtils';
import { GoogleAuthorizeButton } from './GoogleAuthorizeButton';
import { InkLayer } from './InkLayer';
import { WritingToolbar } from './WritingToolbar';
import { TasksPanel } from './TasksPanel';
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudSun,
  CloudUpload,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  Moon,
  Newspaper,
  PenTool,
  RefreshCw,
  Scissors,
  Sun,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

interface DailyPapersViewProps {
  feed: DailyPapersFeed | null;
  loadingFeed: boolean;
  selectedEditionId: string | null;
  theme: ThemeMode;
  stylusOnly: boolean;
  toolbarSide: 'left' | 'right';
  onSelectEditionId: (id: string) => void;
  onRefreshFeed: () => Promise<void>;
  onToggleStylusOnly: () => void;
  onToggleToolbarSide: () => void;
  onSavePaperToDrive: (filename: string, bytes: Uint8Array) => void;
  onClipArticle: (article: DailyPaperArticle, edition: DailyPaperEdition) => string;
  onOpenNotebook: (notebookId: string) => void;
  onOpenUrlInApp: (url: string, title?: string) => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onToast: (msg: string) => void;
}

function formatEventTime(ev: CalendarEventItem): string {
  if (ev.isAllDay) return 'ALL DAY';
  const start = new Date(ev.startIso);
  const startStr = start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (!ev.endIso) return startStr;
  const end = new Date(ev.endIso);
  const endStr = end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `${startStr} – ${endStr}`;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'Just now';
  const mins = Math.round(diffMs / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export const DailyPapersView: React.FC<DailyPapersViewProps> = ({
  feed,
  loadingFeed,
  selectedEditionId,
  theme,
  stylusOnly,
  toolbarSide,
  onSelectEditionId,
  onRefreshFeed,
  onToggleStylusOnly,
  onToggleToolbarSide,
  onSavePaperToDrive,
  onClipArticle,
  onOpenNotebook,
  onOpenUrlInApp,
  onRequestConfirm,
  onToast,
}) => {
  const editions = feed?.editions || [];
  const activeEdition: DailyPaperEdition | null =
    editions.find((e) => e.id === selectedEditionId) || editions[0] || null;

  const [expandedArticles, setExpandedArticles] = useState<Set<string>>(new Set());
  const [clippedArticles, setClippedArticles] = useState<Record<string, string>>({});
  const [expandedEvents, setExpandedEvents] = useState<Set<string>>(new Set());
  const [calendarConnected, setCalendarConnected] = useState<boolean>(hasValidAccessToken());
  const [calendarLoading, setCalendarLoading] = useState<boolean>(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [calendarEvents, setCalendarEvents] = useState<{
    today: CalendarEventItem[];
    tomorrow: CalendarEventItem[];
  }>({ today: [], tomorrow: [] });

  const [userNotes, setUserNotes] = useState<DailyPaperUserNotes>({
    editionId: activeEdition?.id || 'default',
    typedNotes: '',
    strokes: [],
    notes: [],
    updatedAt: Date.now(),
  });
  const [showWritingDock, setShowWritingDock] = useState<boolean>(false);
  const [tool, setTool] = useState<WritingTool>('pen');
  const [inkColor, setInkColor] = useState<string>(theme === 'dark' ? '#EAE6DD' : '#1A1917');
  const [highlightColor, setHighlightColor] = useState<string>('#F5C84B');
  const [strokeSize, setStrokeSize] = useState<number>(3.5);
  const [undoStack, setUndoStack] = useState<InkStroke[][]>([]);
  const [redoStack, setRedoStack] = useState<InkStroke[][]>([]);
  const [exporting, setExporting] = useState<boolean>(false);

  const notesBgRef = useRef<HTMLCanvasElement | null>(null);
  const notesWrapRef = useRef<HTMLDivElement | null>(null);
  const [notesPadDims, setNotesPadDims] = useState<{ width: number; height: number }>({
    width: 760,
    height: 440,
  });

  useEffect(() => {
    if (theme === 'dark' && inkColor === '#1A1917') setInkColor('#EAE6DD');
    else if (theme !== 'dark' && inkColor === '#EAE6DD') setInkColor('#1A1917');
  }, [theme, inkColor]);

  // Load saved handwriting & typed notes whenever edition changes
  useEffect(() => {
    if (!activeEdition) return;
    let active = true;
    setUndoStack([]);
    setRedoStack([]);
    loadPaperNotes(activeEdition.id).then((loaded) => {
      if (active) setUserNotes(loaded);
    });
    return () => {
      active = false;
    };
  }, [activeEdition?.id]);

  // Resize lined stylus notes pad responsively
  useEffect(() => {
    const measure = () => {
      const el = notesWrapRef.current;
      if (!el) return;
      const w = Math.max(280, Math.round(el.clientWidth));
      setNotesPadDims({ width: w, height: 460 });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [activeEdition?.id]);

  // Paint ruled paper template onto notes pad
  useEffect(() => {
    const canvas = notesBgRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(notesPadDims.width * dpr);
    canvas.height = Math.round(notesPadDims.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPaperTemplate(ctx, notesPadDims.width, notesPadDims.height, 'lined', theme);
    ctx.restore();
  }, [notesPadDims.height, notesPadDims.width, theme]);

  const loadCalendar = useCallback(async (interactive = false) => {
    setCalendarLoading(true);
    setCalendarError(null);
    try {
      if (interactive) {
        await getAccessToken({ interactive: true, prompt: 'consent' });
      }
      const events = await fetchBriefingCalendarEvents({ interactive: false });
      setCalendarEvents(events);
      setCalendarConnected(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Not authenticated') || msg.includes('401')) {
        setCalendarConnected(false);
        if (msg.includes('401')) setCalendarError(msg);
      } else if (msg.includes('403') || msg.includes('insufficient')) {
        setCalendarConnected(false);
        setCalendarError(
          'Calendar permission is needed. Click "Connect Google Calendar" below to grant read-only access to your daily diary.'
        );
      } else {
        setCalendarError(msg);
      }
    } finally {
      setCalendarLoading(false);
    }
  }, []);

  useEffect(() => {
    initGoogleAuth();
    if (hasValidAccessToken()) {
      void loadCalendar(false);
    }
  }, [loadCalendar]);

  const persistNotes = (next: DailyPaperUserNotes) => {
    setUserNotes(next);
    void savePaperNotes(next);
  };

  const handleStrokesChange = (nextStrokes: InkStroke[], recordUndo = true) => {
    if (recordUndo) {
      setUndoStack((prev) => [...prev.slice(-29), userNotes.strokes]);
      setRedoStack([]);
    }
    persistNotes({ ...userNotes, strokes: nextStrokes, updatedAt: Date.now() });
  };

  const handleUndo = () => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, userNotes.strokes]);
    handleStrokesChange(prev, false);
  };

  const handleRedo = () => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((u) => [...u, userNotes.strokes]);
    handleStrokesChange(next, false);
  };

  const toggleArticle = (id: string) => {
    setExpandedArticles((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleEvent = (id: string) => {
    setExpandedEvents((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDownloadPdf = async () => {
    if (!activeEdition) return;
    setExporting(true);
    try {
      const bytes = await exportDailyPaperToPdf(activeEdition, calendarEvents, userNotes);
      triggerFileDownload(
        bytes,
        `Daily Papers - ${activeEdition.dateKey} (${activeEdition.period}).pdf`
      );
      onToast('Downloaded Daily Papers PDF to your device.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleSaveToDrive = async () => {
    if (!activeEdition) return;
    setExporting(true);
    try {
      const bytes = await exportDailyPaperToPdf(activeEdition, calendarEvents, userNotes);
      onSavePaperToDrive(
        `Daily Papers - ${activeEdition.dateKey} (${activeEdition.period}).pdf`,
        bytes
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not prepare Daily Paper PDF.');
    } finally {
      setExporting(false);
    }
  };

  const isEvening = activeEdition?.period === 'evening';
  const primaryDiary = isEvening ? calendarEvents.tomorrow : calendarEvents.today;
  const secondaryDiary = isEvening ? calendarEvents.today : calendarEvents.tomorrow;

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {/* Top Briefing Controls */}
      <header
        className="z-20 flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 sm:px-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-lg text-white"
              style={{ backgroundColor: '#6E1E24' }}
            >
              <Newspaper className="h-4 w-4" />
            </span>
            <span className="font-serif-scribe text-base font-semibold sm:text-lg">
              The Daily Papers
            </span>
          </div>

          {editions.length > 0 && (
            <select
              value={activeEdition?.id || ''}
              onChange={(e) => onSelectEditionId(e.target.value)}
              aria-label="Select Daily Papers edition"
              className="rounded-xl border px-2.5 py-1.5 text-xs font-medium outline-none"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            >
              {editions.map((ed) => (
                <option key={ed.id} value={ed.id}>
                  {ed.displayDate} — {ed.period === 'morning' ? '7:00 AM Morning' : '9:00 PM Evening'}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void onRefreshFeed()}
            title="Check for latest edition"
            aria-label="Refresh Daily Papers"
            className="rounded-xl border p-2 transition hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <RefreshCw className={`h-4 w-4 ${loadingFeed ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setShowWritingDock((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition"
            style={{
              borderColor: showWritingDock ? '#6E1E24' : 'var(--border-hairline)',
              backgroundColor: showWritingDock ? '#6E1E24' : 'transparent',
              color: showWritingDock ? '#FFFFFF' : 'var(--text-primary)',
            }}
          >
            <PenTool className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Pen Dock</span>
          </button>

          <button
            type="button"
            disabled={exporting || !activeEdition}
            onClick={() => void handleDownloadPdf()}
            title="Download Briefing as PDF"
            aria-label="Download Briefing PDF"
            className="rounded-xl border p-2 transition hover:bg-black/5 disabled:opacity-50"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <Download className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={exporting || !activeEdition}
            onClick={() => void handleSaveToDrive()}
            title="Save Daily Paper to Google Drive"
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
            }}
          >
            <CloudUpload className="h-4 w-4" />
            <span className="hidden md:inline">Save to Drive</span>
          </button>
        </div>
      </header>

      {/* Main Broadsheet Stage */}
      <div className="paper-surface flex-1 overflow-y-auto px-3 py-6 sm:px-8">
        {loadingFeed && !activeEdition ? (
          <div className="flex h-64 items-center justify-center gap-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Delivering today&rsquo;s edition...</span>
          </div>
        ) : !activeEdition ? (
          <div
            className="mx-auto mt-10 max-w-md rounded-2xl border p-8 text-center"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <Newspaper className="mx-auto h-10 w-10" style={{ color: 'var(--text-muted)' }} />
            <h2 className="font-serif-scribe mt-3 text-xl font-medium">
              No Edition Delivered Yet
            </h2>
            <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
              Editions publish automatically at 7:00 AM and 9:00 PM. Tap refresh to check now.
            </p>
          </div>
        ) : (
          <article
            className="mx-auto max-w-4xl rounded-xl border px-5 py-7 sm:px-11 sm:py-10"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-book)',
            }}
          >
            {/* Editorial Top Banner */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-4 py-2 text-[11px] font-semibold tracking-[0.18em] uppercase text-[#FAF6EE]"
              style={{ backgroundColor: theme === 'eink' ? '#000000' : '#6E1E24' }}
            >
              <span className="flex items-center gap-2">
                <span>DAILY BRIEFING</span>
                <span className="opacity-50">•</span>
                <span>PERSONAL DISPATCH</span>
              </span>
              <span className="flex items-center gap-1.5">
                {isEvening ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                <span>{activeEdition.editionLabel}</span>
              </span>
            </div>

            {/* Broadsheet Masthead */}
            <div className="mt-6 text-center">
              <div className="mx-auto mb-2 flex items-center justify-center gap-3 text-[11px] tracking-[0.22em] uppercase" style={{ color: 'var(--text-muted)' }}>
                <span className="h-px w-10" style={{ backgroundColor: 'var(--border-hairline)' }} />
                <span>PERSONAL DAILY EDITION</span>
                <span className="h-px w-10" style={{ backgroundColor: 'var(--border-hairline)' }} />
              </div>

              <h1 className="font-serif-scribe text-4xl font-semibold tracking-tight sm:text-5xl">
                THE DAILY PAPERS
              </h1>

              <p className="font-serif-scribe mt-1.5 text-sm italic" style={{ color: 'var(--text-secondary)' }}>
                Daily Diary, Global Headlines, Financial Markets &amp; World Dispatch
              </p>

              {/* Double broadsheet rule */}
              <div
                className="mt-5 flex flex-wrap items-center justify-between gap-2 border-y-2 py-2 text-xs font-medium"
                style={{
                  borderColor: 'var(--text-primary)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span>NO. {activeEdition.editionNumber}</span>
                <span className="font-serif-scribe text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {activeEdition.displayDate}
                </span>
                <span>DELIVERED 7:00 AM &amp; 9:00 PM</span>
              </div>

              {/* Weather & Markets Ticker Strip */}
              {(activeEdition.weather || (activeEdition.markets && activeEdition.markets.length > 0)) && (
                <div
                  className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-elevated)',
                  }}
                >
                  {activeEdition.weather && (
                    <div className="flex items-center gap-2 pr-2">
                      <CloudSun className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-warm)' }} />
                      <div>
                        <span className="font-semibold">{activeEdition.weather.location}:</span>{' '}
                        <span>
                          {activeEdition.weather.tempC}°C {activeEdition.weather.condition}
                        </span>{' '}
                        <span style={{ color: 'var(--text-muted)' }}>
                          (H {activeEdition.weather.highC}° / L {activeEdition.weather.lowC}°)
                        </span>
                      </div>
                    </div>
                  )}

                  {activeEdition.markets && activeEdition.markets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      {activeEdition.markets.map((m) => (
                        <div key={m.label} className="flex items-center gap-1 tabular-nums">
                          <span className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                            {m.label}
                          </span>
                          <span className="font-semibold">{m.value}</span>
                          {m.changePct && (
                            <span
                              className="inline-flex items-center text-[11px] font-medium"
                              style={{
                                color:
                                  theme === 'eink'
                                    ? '#000000'
                                    : m.direction === 'up'
                                      ? '#237A4B'
                                      : m.direction === 'down'
                                        ? '#B43E32'
                                        : 'var(--text-muted)',
                              }}
                            >
                              {m.direction === 'up' && <TrendingUp className="mr-0.5 h-3 w-3" />}
                              {m.direction === 'down' && <TrendingDown className="mr-0.5 h-3 w-3" />}
                              {m.changePct}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* SECTION I — THE DIARY (GOOGLE CALENDAR) */}
            <section className="mt-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-hairline)' }}>
                <div>
                  <h2
                    className="font-serif-scribe text-xl font-semibold tracking-wide uppercase"
                    style={{ color: theme === 'dark' ? '#E3A4A8' : '#6E1E24' }}
                  >
                    I. {isEvening ? "Tomorrow's Diary" : "Today's Diary"}
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {isEvening
                      ? 'Scheduled engagements for tomorrow morning & day ahead from Google Calendar'
                      : 'Scheduled engagements and briefings for today from Google Calendar'}
                  </p>
                </div>

                {calendarConnected && (
                  <button
                    type="button"
                    onClick={() => void loadCalendar(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium hover:bg-black/5"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <RefreshCw className={`h-3 w-3 ${calendarLoading ? 'animate-spin' : ''}`} />
                    <span>Sync Diary</span>
                  </button>
                )}
              </div>

              {calendarError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span className="text-red-700 dark:text-red-300">{calendarError}</span>
                </div>
              )}

              {!calendarConnected ? (
                <div
                  className="mt-4 flex flex-col items-start justify-between gap-4 rounded-xl border p-4 sm:flex-row sm:items-center"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <Calendar className="h-4 w-4" style={{ color: '#6E1E24' }} />
                      <span>Connect your Google Calendar to populate The Diary</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Your calendar is read privately inside your browser using read-only access
                      and is never uploaded anywhere.
                    </p>
                  </div>
                  <GoogleAuthorizeButton
                    onClick={() => void loadCalendar(true)}
                    disabled={calendarLoading}
                    label={calendarLoading ? 'Connecting...' : 'Connect Google Calendar'}
                  />
                </div>
              ) : calendarLoading && primaryDiary.length === 0 ? (
                <div className="flex items-center gap-2 py-6 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Retrieving your schedule...</span>
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  {primaryDiary.length === 0 ? (
                    <p className="font-serif-scribe py-2 text-sm italic" style={{ color: 'var(--text-secondary)' }}>
                      No engagements scheduled on your primary Google Calendar for{' '}
                      {isEvening ? 'tomorrow' : 'today'}.
                    </p>
                  ) : (
                    <div
                      className="divide-y rounded-xl border"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      {primaryDiary.map((ev) => {
                        const isExpanded = expandedEvents.has(ev.id);
                        const hasDetail = Boolean(ev.description || ev.location);
                        return (
                          <div key={ev.id} className="px-4 py-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex min-w-0 flex-1 items-start gap-3">
                                <span
                                  className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                                  style={{
                                    backgroundColor: 'var(--bg-subtle)',
                                    color: 'var(--text-primary)',
                                  }}
                                >
                                  <Clock className="h-3 w-3" />
                                  {formatEventTime(ev)}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-serif-scribe text-base font-medium leading-snug">
                                    {ev.summary}
                                  </div>
                                  {ev.location && (
                                    <div className="mt-0.5 flex items-center gap-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                                      <MapPin className="h-3 w-3 shrink-0" />
                                      <span className="truncate">{ev.location}</span>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {hasDetail && (
                                <button
                                  type="button"
                                  onClick={() => toggleEvent(ev.id)}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium hover:bg-black/5"
                                  style={{ color: 'var(--text-secondary)' }}
                                >
                                  <span>{isExpanded ? 'Hide' : 'Details'}</span>
                                  {isExpanded ? (
                                    <ChevronUp className="h-3.5 w-3.5" />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                            </div>

                            {isExpanded && ev.description && (
                              <p
                                className="mt-2 whitespace-pre-line border-l-2 pl-3 text-xs leading-relaxed"
                                style={{
                                  borderColor: 'var(--border-hairline)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                {ev.description}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Secondary preview (Tomorrow for Morning paper, Today recap for Evening paper) */}
                  {secondaryDiary.length > 0 && (
                    <div
                      className="rounded-xl border px-4 py-3"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-app)',
                      }}
                    >
                      <div
                        className="text-[11px] font-semibold tracking-wider uppercase"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {isEvening ? "Today's Earlier Diary" : "Looking Ahead — Tomorrow"}
                      </div>
                      <ul className="mt-1.5 space-y-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {secondaryDiary.slice(0, 4).map((ev) => (
                          <li key={ev.id} className="flex items-center gap-2">
                            <span className="font-medium tabular-nums">{formatEventTime(ev)}</span>
                            <span>—</span>
                            <span className="truncate">{ev.summary}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* SECTIONS II, III, IV — GLOBAL HEADLINES, FINANCIAL & WORLD */}
            {activeEdition.sections.map((section) => (
              <section key={section.id} className="mt-9">
                <div className="border-b pb-2" style={{ borderColor: 'var(--border-hairline)' }}>
                  <h2
                    className="font-serif-scribe text-xl font-semibold tracking-wide uppercase"
                    style={{ color: theme === 'dark' ? '#E3A4A8' : '#6E1E24' }}
                  >
                    {section.roman}. {section.title}
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {section.subtitle}
                  </p>
                </div>

                {section.articles.length === 0 ? (
                  <p className="mt-3 text-sm italic" style={{ color: 'var(--text-secondary)' }}>
                    No dispatches collected for this section in this edition.
                  </p>
                ) : (
                  <div className="mt-4 grid gap-5 md:grid-cols-2">
                    {section.articles.map((art, idx) => {
                      const isExpanded = expandedArticles.has(art.id);
                      const isLead = idx === 0;

                      return (
                        <div
                          key={art.id}
                          className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                            isLead ? 'md:col-span-2' : ''
                          }`}
                          style={{
                            borderColor: 'var(--border-hairline)',
                            backgroundColor: 'var(--bg-elevated)',
                          }}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 text-[10px] font-semibold tracking-widest uppercase" style={{ color: 'var(--text-muted)' }}>
                              <span>
                                {String(idx + 1).padStart(2, '0')} • {art.source}
                              </span>
                              <span>{formatRelativeTime(art.publishedAt)}</span>
                            </div>

                            <h3
                              className={`font-serif-scribe mt-1.5 font-semibold leading-snug ${
                                isLead ? 'text-xl sm:text-2xl' : 'text-lg'
                              }`}
                            >
                              {art.title}
                            </h3>

                            <p
                              className="mt-2 text-sm leading-relaxed"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {isExpanded ? art.expanded : art.summary}
                            </p>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                            <div className="flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                onClick={() => toggleArticle(art.id)}
                                className="inline-flex items-center gap-1 text-xs font-semibold transition hover:underline"
                                style={{ color: theme === 'dark' ? '#E3A4A8' : '#6E1E24' }}
                              >
                                <span>{isExpanded ? 'Collapse Summary' : 'Expand Briefing'}</span>
                                {isExpanded ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                              </button>

                              {clippedArticles[art.id] ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenNotebook(clippedArticles[art.id])}
                                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition hover:opacity-85"
                                  style={{
                                    borderColor: 'var(--border-hairline)',
                                    backgroundColor: 'var(--bg-subtle)',
                                    color: 'var(--text-primary)',
                                  }}
                                >
                                  <Check className="h-3 w-3 text-emerald-700" />
                                  <span>Clipped · Open</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nbId = onClipArticle(art, activeEdition);
                                    setClippedArticles((prev) => ({ ...prev, [art.id]: nbId }));
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-medium transition hover:underline"
                                  style={{ color: 'var(--text-secondary)' }}
                                >
                                  <Scissors className="h-3 w-3" />
                                  <span>Clip to Notebook</span>
                                </button>
                              )}
                            </div>

                            {art.url && (
                              <button
                                type="button"
                                onClick={() => onOpenUrlInApp(art.url!, art.title)}
                                className="inline-flex items-center gap-1 text-xs font-medium transition hover:underline"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                <span>Read Full Story</span>
                                <ExternalLink className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            ))}

            {/* SECTION V — MINISTER'S MARGIN & DAILY NOTES (HANDWRITING + TYPED) */}
            <section className="mt-10">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-hairline)' }}>
                <div>
                  <h2
                    className="font-serif-scribe text-xl font-semibold tracking-wide uppercase"
                    style={{ color: theme === 'dark' ? '#E3A4A8' : '#6E1E24' }}
                  >
                    V. Daily Notes &amp; Reflections
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Jot thoughts with your USI stylus on the ruled pad below or type action items — saved automatically with this edition
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowWritingDock((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-black/5"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <PenTool className="h-3.5 w-3.5" />
                  <span>{showWritingDock ? 'Hide Pen Tools' : 'Show Pen Tools'}</span>
                </button>
              </div>

              {/* Google Tasks Action Checklist */}
              <div className="mt-4">
                <TasksPanel
                  compact
                  onRequestConfirm={onRequestConfirm}
                  onToast={onToast}
                />
              </div>

              {/* Quick Typed Notes Box */}
              <div className="mt-4">
                <label className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                  Key Takeaways &amp; Action Items (Keyboard)
                </label>
                <textarea
                  rows={3}
                  value={userNotes.typedNotes}
                  onChange={(e) =>
                    persistNotes({
                      ...userNotes,
                      typedNotes: e.target.value,
                      updatedAt: Date.now(),
                    })
                  }
                  placeholder="Write follow-ups from today's diary, market observations, or questions to revisit..."
                  className="mt-1.5 w-full rounded-xl border p-3.5 text-sm leading-relaxed outline-none"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              {/* Ruled Digital Paper Stylus Pad */}
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                  <span>Handwritten Margin Pad (USI Stylus / Touch)</span>
                  <span>{stylusOnly ? 'Palm Rejection ON' : 'Stylus & Touch Active'}</span>
                </div>
                <div
                  ref={notesWrapRef}
                  className="relative w-full overflow-hidden rounded-xl border"
                  style={{
                    height: `${notesPadDims.height}px`,
                    borderColor: 'var(--border-hairline)',
                    boxShadow: 'inset 0 1px 4px rgba(0,0,0,0.05)',
                  }}
                >
                  <canvas ref={notesBgRef} className="block h-full w-full" />
                  <InkLayer
                    width={notesPadDims.width}
                    height={notesPadDims.height}
                    strokes={userNotes.strokes}
                    notes={userNotes.notes}
                    tool={tool}
                    inkColor={inkColor}
                    highlightColor={highlightColor}
                    strokeSize={strokeSize}
                    stylusOnly={stylusOnly}
                    onStrokesChange={(next) => handleStrokesChange(next)}
                    onNotesChange={(next: StickyNote[]) =>
                      persistNotes({ ...userNotes, notes: next, updatedAt: Date.now() })
                    }
                    onUndo={handleUndo}
                    onRedo={handleRedo}
                  />
                </div>
              </div>
            </section>
          </article>
        )}
      </div>

      {/* Floating Kindle Scribe Writing Toolbar (for the Notes Pad) */}
      {showWritingDock && (
        <WritingToolbar
          tool={tool}
          onToolChange={setTool}
          inkColor={inkColor}
          onInkColorChange={setInkColor}
          highlightColor={highlightColor}
          onHighlightColorChange={setHighlightColor}
          strokeSize={strokeSize}
          onStrokeSizeChange={setStrokeSize}
          stylusOnly={stylusOnly}
          onToggleStylusOnly={onToggleStylusOnly}
          toolbarSide={toolbarSide}
          onToggleToolbarSide={onToggleToolbarSide}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onClearPage={() => handleStrokesChange([])}
        />
      )}
    </div>
  );
};
