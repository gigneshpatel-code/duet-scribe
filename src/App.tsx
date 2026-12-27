import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActiveTab,
  AmbientSoundMode,
  AppPreferences,
  BrowserBookmark,
  ConfirmDialogState,
  DailyPaperArticle,
  DailyPaperEdition,
  DailyPapersFeed,
  DriveFileItem,
  DriveFolderItem,
  InkStroke,
  LastActivityItem,
  Notebook,
  PdfBook,
  PinnedSpotifyItem,
  PinnedWebApp,
  StickyNote,
  ThemeMode,
  WorkMode,
} from './types';
import {
  deleteBook,
  deleteNotebook,
  getAllBooks,
  getAllNotebooks,
  getAllPaperNotes,
  getBookBytes,
  isSeeded,
  loadPreferences,
  markSeeded,
  saveBookMeta,
  saveBookWithBytes,
  saveNotebook,
  savePaperNotes,
  savePreferences,
} from './services/localStore';
import {
  exportNotebookToPdf,
  extractPdfMetadataAndCover,
  generateStarterPdfBooks,
} from './services/pdfUtils';
import { parseEpubBook } from './services/epubUtils';
import {
  createDriveFolder,
  downloadWorkspaceBackupFromDrive,
  uploadPdfToDrive,
  uploadWorkspaceBackupToDrive,
} from './services/googleDrive';
import { initGoogleAuth, setRuntimeClientId } from './services/googleAuth';
import { setAmbientSound, stopAmbientSound } from './services/ambientAudio';
import {
  computeQuietStreak,
  DailyRhythmDay,
  getLocalDateKey,
  getTodayRhythm,
  patchTodayRhythm,
} from './services/dailyRhythm';
import { DeskHomeView } from './components/DeskHomeView';
import { LibraryView } from './components/LibraryView';
import { PdfReaderView } from './components/PdfReaderView';
import { EpubReaderView } from './components/EpubReaderView';
import { NotebooksView } from './components/NotebooksView';
import { DriveView } from './components/DriveView';
import { DailyPapersView } from './components/DailyPapersView';
import { CalendarView } from './components/CalendarView';
import { MailView } from './components/MailView';
import { GeminiChatView } from './components/GeminiChatView';
import {
  BrowserTabState,
  friendlyTitleFromUrl,
  isUrlLike,
  MiniBrowserView,
} from './components/MiniBrowserView';
import { normalizeExternalUrl } from './services/workspaceCatalog';
import { DEFAULT_SPOTIFY_PRESETS, SpotifyDock } from './components/SpotifyDock';
import { QuickNoteModal } from './components/QuickNoteModal';
import { CommandSearchModal } from './components/CommandSearchModal';
import { ConfirmModal } from './components/ConfirmModal';
import { WorkspaceLauncherModal } from './components/WorkspaceLauncherModal';
import { formatTimerMMSS, OsControlCenter } from './components/OsControlCenter';
import { SplitCompanionPane, SplitCompanionTab } from './components/SplitCompanionPane';
import {
  Battery,
  BatteryCharging,
  BookOpen,
  Calendar,
  Cloud,
  Columns2,
  Contrast,
  Download,
  Globe,
  Home,
  LayoutGrid,
  Mail,
  Maximize2,
  Minimize2,
  Moon,
  Music2,
  Newspaper,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunset,
  Timer,
  Wifi,
  WifiOff,
} from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

const TAB_LABELS: Record<ActiveTab, string> = {
  desk: 'Desk',
  library: 'Library',
  papers: 'Daily Papers',
  calendar: 'Calendar',
  mail: 'Mail',
  notebooks: 'Notebooks',
  gemini: 'Gemini',
  browser: 'Web',
  drive: 'Drive',
};

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('desk');
  const [recentTabs, setRecentTabs] = useState<ActiveTab[]>([]);
  const [books, setBooks] = useState<PdfBook[]>([]);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [dailyFeed, setDailyFeed] = useState<DailyPapersFeed | null>(null);
  const [loadingFeed, setLoadingFeed] = useState<boolean>(true);
  const [selectedEditionId, setSelectedEditionId] = useState<string | null>(null);

  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [activeBookBytes, setActiveBookBytes] = useState<ArrayBuffer | null>(null);
  const [activeNotebookId, setActiveNotebookId] = useState<string | null>(null);

  const [showQuickNote, setShowQuickNote] = useState<boolean>(false);
  const [showCommandSearch, setShowCommandSearch] = useState<boolean>(false);
  const [showWorkspaceLauncher, setShowWorkspaceLauncher] = useState<boolean>(false);
  const [showControlCenter, setShowControlCenter] = useState<boolean>(false);
  const [spotifyMounted, setSpotifyMounted] = useState<boolean>(false);
  const [spotifyExpanded, setSpotifyExpanded] = useState<boolean>(false);

  // App-wide Split-Screen Multitasking
  const [splitScreen, setSplitScreen] = useState<boolean>(false);
  const [splitCompanionTab, setSplitCompanionTab] = useState<SplitCompanionTab>('gemini');
  const [splitRatio, setSplitRatio] = useState<number>(56);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  // Persistent Built-In Browser Tabs (stays alive when switching between Desk, Mail, Notes, etc.)
  const [browserTabs, setBrowserTabs] = useState<BrowserTabState[]>([
    { id: 'tab_home', title: 'New Tab', url: '', history: [''], historyIndex: 0 },
  ]);
  const [activeBrowserTabId, setActiveBrowserTabId] = useState<string>('tab_home');

  // Live hardware / OS status
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [clockText, setClockText] = useState<string>(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null);

  // Calm Focus Timer & Offline Ambient Sound
  const [focusPresetMinutes, setFocusPresetMinutes] = useState<number>(25);
  const [focusSecondsLeft, setFocusSecondsLeft] = useState<number>(25 * 60);
  const [focusRunning, setFocusRunning] = useState<boolean>(false);
  const [ambientSound, setAmbientSoundState] = useState<AmbientSoundMode>('off');

  const [prefs, setPrefs] = useState<AppPreferences>({
    theme: 'paper',
    stylusOnly: false,
    toolbarSide: 'right',
    workMode: 'all',
    pinnedApps: [],
  });

  const [rhythm, setRhythm] = useState<DailyRhythmDay>(() => getTodayRhythm());
  const [streak, setStreak] = useState<number>(() => computeQuietStreak());
  const [lastActivity, setLastActivity] = useState<LastActivityItem | null>(() => {
    try {
      const raw = localStorage.getItem('duet_scribe_last_activity_v1');
      if (raw) return JSON.parse(raw) as LastActivityItem;
    } catch {
      // Ignore storage read errors
    }
    return null;
  });

  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  const updateRhythm = useCallback((patch: Partial<DailyRhythmDay>) => {
    const next = patchTodayRhythm(patch);
    setRhythm(next);
    setStreak(computeQuietStreak());
  }, []);

  const recordLastActivity = useCallback((item: LastActivityItem) => {
    setLastActivity(item);
    try {
      localStorage.setItem('duet_scribe_last_activity_v1', JSON.stringify(item));
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const loadDailyPapers = useCallback(async () => {
    setLoadingFeed(true);
    try {
      const res = await fetch(`./daily-papers/latest.json?t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as DailyPapersFeed;
        setDailyFeed(data);
        setSelectedEditionId((prev) => prev || data.currentEditionId || data.editions?.[0]?.id || null);
      }
    } catch {
      // Offline or first load fallback handled by service worker cache
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    void loadDailyPapers();
  }, [loadDailyPapers]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Listen for ChromeOS / PWA install prompt (Lenovo Chromebook Duet 9)
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  // Sync theme attribute to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', prefs.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        prefs.theme === 'dark'
          ? '#151513'
          : prefs.theme === 'sepia'
            ? '#EFE5D1'
            : prefs.theme === 'eink'
              ? '#FFFFFF'
              : '#F5F3EE'
      );
    }
  }, [prefs.theme]);

  // Bootstrap local library & starter content
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const [loadedPrefs, alreadySeeded] = await Promise.all([
          loadPreferences(),
          isSeeded(),
        ]);
        if (!active) return;
        setPrefs(loadedPrefs);
        if (loadedPrefs.googleClientId) {
          setRuntimeClientId(loadedPrefs.googleClientId);
          initGoogleAuth(loadedPrefs.googleClientId);
        }

        if (!alreadySeeded) {
          const starterPdfs = await generateStarterPdfBooks();
          const now = Date.now();
          for (let i = 0; i < starterPdfs.length; i++) {
            const item = starterPdfs[i];
            const meta = await extractPdfMetadataAndCover(item.bytes);
            const book: PdfBook = {
              id: `book_starter_${i}_${now}`,
              title: item.title,
              author: item.author,
              source: 'starter',
              fileSize: item.bytes.byteLength,
              pageCount: meta.pageCount,
              currentPage: 1,
              bookmarks: [],
              annotations: {},
              coverDataUrl: meta.coverDataUrl,
              createdAt: now - i * 1000,
              updatedAt: now - i * 1000,
              lastOpenedAt: now - i * 1000,
            };
            await saveBookWithBytes(book, item.bytes);
          }

          const starterNotebook: Notebook = {
            id: `nb_starter_${now}`,
            title: 'Quick Scratchpad',
            folder: 'Quick Notes',
            coverTone: 'charcoal',
            pages: [
              { id: `pg_${now}_1`, template: 'lined', strokes: [], notes: [] },
              { id: `pg_${now}_2`, template: 'dot-grid', strokes: [], notes: [] },
              { id: `pg_${now}_3`, template: 'planner', strokes: [], notes: [] },
            ],
            currentPageIndex: 0,
            createdAt: now,
            updatedAt: now,
          };
          await saveNotebook(starterNotebook);
          await markSeeded();
        }

        const [allBooks, allNotebooks] = await Promise.all([
          getAllBooks(),
          getAllNotebooks(),
        ]);
        if (!active) return;
        setBooks(allBooks);
        setNotebooks(allNotebooks);
      } catch (err) {
        console.error('Initialization error:', err);
        showToast('Could not initialize local storage.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  const updatePrefs = (patch: Partial<AppPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      void savePreferences(next);
      return next;
    });
  };

  const handleOpenBook = async (book: PdfBook, targetPage?: number) => {
    const bytes = await getBookBytes(book.id);
    if (!bytes) {
      showToast('Book file data could not be loaded.');
      return;
    }
    const pageNum = targetPage || book.currentPage || 1;
    const updated: PdfBook = {
      ...book,
      currentPage: pageNum,
      lastOpenedAt: Date.now(),
    };
    await saveBookMeta(updated);
    setBooks((prev) =>
      prev.map((b) => (b.id === book.id ? updated : b)).sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
    );
    updateRhythm({ readingDone: true });
    recordLastActivity({
      kind: 'book',
      id: book.id,
      title: book.title,
      subtitle: `${book.format === 'epub' ? 'Ch.' : 'p.'} ${pageNum} of ${book.pageCount}`,
      page: pageNum,
      updatedAt: Date.now(),
    });
    setActiveBookBytes(bytes);
    setActiveBookId(book.id);
  };

  const handleUpdateBook = (next: PdfBook) => {
    setBooks((prev) => prev.map((b) => (b.id === next.id ? next : b)));
    void saveBookMeta(next);
    if (activeBookId === next.id) {
      recordLastActivity({
        kind: 'book',
        id: next.id,
        title: next.title,
        subtitle: `${next.format === 'epub' ? 'Ch.' : 'p.'} ${next.currentPage} of ${next.pageCount}`,
        page: next.currentPage,
        updatedAt: Date.now(),
      });
    }
  };

  const handleImportLocalFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => {
      const lower = f.name.toLowerCase();
      return (
        f.type === 'application/pdf' ||
        lower.endsWith('.pdf') ||
        f.type === 'application/epub+zip' ||
        lower.endsWith('.epub')
      );
    });
    if (list.length === 0) {
      showToast('Please choose one or more PDF or EPUB files.');
      return;
    }

    let importedCount = 0;
    let firstBook: PdfBook | null = null;
    let firstBytes: ArrayBuffer | null = null;

    for (const file of list) {
      try {
        const bytes = await file.arrayBuffer();
        const isEpub =
          file.type === 'application/epub+zip' || file.name.toLowerCase().endsWith('.epub');
        const now = Date.now();
        let book: PdfBook;

        if (isEpub) {
          const cleanTitle = file.name.replace(/\.epub$/i, '');
          const parsed = await parseEpubBook(bytes, cleanTitle);
          book = {
            id: `book_${now}_${Math.random().toString(36).slice(2, 7)}`,
            title: parsed.title,
            author: parsed.author,
            format: 'epub',
            source: 'local',
            fileSize: bytes.byteLength,
            pageCount: parsed.chapters.length,
            currentPage: 1,
            bookmarks: [],
            annotations: {},
            coverDataUrl: parsed.coverDataUrl,
            createdAt: now,
            updatedAt: now,
            lastOpenedAt: now,
          };
        } else {
          const meta = await extractPdfMetadataAndCover(bytes);
          const cleanTitle = file.name.replace(/\.pdf$/i, '');
          book = {
            id: `book_${now}_${Math.random().toString(36).slice(2, 7)}`,
            title: cleanTitle,
            author: 'Local PDF',
            format: 'pdf',
            source: 'local',
            fileSize: bytes.byteLength,
            pageCount: meta.pageCount,
            currentPage: 1,
            bookmarks: [],
            annotations: {},
            coverDataUrl: meta.coverDataUrl,
            createdAt: now,
            updatedAt: now,
            lastOpenedAt: now,
          };
        }

        await saveBookWithBytes(book, bytes);
        setBooks((prev) => [book, ...prev]);
        importedCount += 1;
        if (!firstBook) {
          firstBook = book;
          firstBytes = bytes;
        }
      } catch (err) {
        console.error('Import failed for', file.name, err);
        showToast(`Could not import ${file.name}`);
      }
    }

    if (importedCount === 1 && firstBook && firstBytes) {
      showToast(`Added "${firstBook.title}" to your shelf.`);
      setActiveBookBytes(firstBytes);
      setActiveBookId(firstBook.id);
    } else if (importedCount > 1) {
      showToast(`Imported ${importedCount} books to your shelf.`);
    }
  };

  const handleImportDrivePdf = async (
    file: DriveFileItem,
    bytes: ArrayBuffer,
    options: { folderName?: string; openAfter?: boolean } = { openAfter: true }
  ) => {
    const meta = await extractPdfMetadataAndCover(bytes);
    const now = Date.now();
    const cleanTitle = file.name.replace(/\.pdf$/i, '');
    const existing = books.find((b) => b.driveFileId === file.id);

    const book: PdfBook = existing
      ? {
          ...existing,
          title: cleanTitle,
          folder: options.folderName || existing.folder,
          fileSize: bytes.byteLength,
          pageCount: meta.pageCount,
          coverDataUrl: meta.coverDataUrl || existing.coverDataUrl,
          updatedAt: now,
          lastOpenedAt: now,
        }
      : {
          id: `book_drive_${now}_${Math.random().toString(36).slice(2, 6)}`,
          title: cleanTitle,
          author: options.folderName || 'Google Drive',
          folder: options.folderName,
          source: 'drive',
          driveFileId: file.id,
          fileSize: bytes.byteLength,
          pageCount: meta.pageCount,
          currentPage: 1,
          bookmarks: [],
          annotations: {},
          coverDataUrl: meta.coverDataUrl,
          createdAt: now,
          updatedAt: now,
          lastOpenedAt: now,
        };

    await saveBookWithBytes(book, bytes);
    setBooks((prev) => {
      const filtered = prev.filter((b) => b.id !== book.id);
      return [book, ...filtered];
    });
    if (options.openAfter !== false) {
      setActiveTab('library');
      setActiveBookBytes(bytes);
      setActiveBookId(book.id);
      showToast(`Opened "${cleanTitle}" from Google Drive.`);
    }
  };

  const handleBatchImportComplete = (count: number, folderName?: string) => {
    setActiveBookId(null);
    setActiveBookBytes(null);
    setActiveTab('library');
    showToast(
      folderName
        ? `Added ${count} PDF ${count === 1 ? 'book' : 'books'} from "${folderName}" to your shelf.`
        : `Added ${count} PDF ${count === 1 ? 'book' : 'books'} from Google Drive to your shelf.`
    );
  };

  const requestDeleteBook = (book: PdfBook) => {
    setConfirmDialog({
      title: 'Remove PDF Book?',
      actionLabel: 'Delete from local library',
      targetName: book.title,
      itemCount: 1,
      description:
        'This removes the book copy and its handwritten annotations from this device. Your original file in Google Drive or Chromebook Files is untouched.',
      confirmText: 'Remove Book',
      destructive: true,
      onConfirm: async () => {
        await deleteBook(book.id);
        setBooks((prev) => prev.filter((b) => b.id !== book.id));
        if (activeBookId === book.id) {
          setActiveBookId(null);
          setActiveBookBytes(null);
        }
        showToast(`Removed "${book.title}".`);
      },
    });
  };

  const handleCreateNotebook = (nb: Notebook) => {
    setNotebooks((prev) => [nb, ...prev]);
    void saveNotebook(nb);
  };

  const handleUpdateNotebook = (nb: Notebook) => {
    setNotebooks((prev) => prev.map((n) => (n.id === nb.id ? nb : n)));
    void saveNotebook(nb);
  };

  const requestDeleteNotebook = (nb: Notebook) => {
    setConfirmDialog({
      title: 'Delete Notebook?',
      actionLabel: 'Delete notebook locally',
      targetName: nb.title,
      itemCount: nb.pages.length,
      description: `This permanently deletes "${nb.title}" and all ${nb.pages.length} page(s) stored on this device.`,
      confirmText: 'Delete Notebook',
      destructive: true,
      onConfirm: async () => {
        await deleteNotebook(nb.id);
        setNotebooks((prev) => prev.filter((n) => n.id !== nb.id));
        if (activeNotebookId === nb.id) setActiveNotebookId(null);
        showToast(`Deleted "${nb.title}".`);
      },
    });
  };

  const requestSavePdfToDrive = (
    filename: string,
    bytes: Uint8Array,
    notebookToLink?: Notebook
  ) => {
    setConfirmDialog({
      title: 'Save PDF to Google Drive',
      actionLabel: notebookToLink?.driveFileId
        ? 'Update PDF in Google Drive'
        : 'Upload PDF to Google Drive',
      targetName: filename,
      itemCount: 1,
      description:
        'Confirm to upload this PDF file to your Google Drive. You will be prompted to authorize Google Drive if not already signed in.',
      confirmText: 'Save to Drive',
      onConfirm: async () => {
        try {
          const uploaded = await uploadPdfToDrive(
            filename,
            bytes,
            notebookToLink?.driveFileId
          );
          if (notebookToLink) {
            handleUpdateNotebook({
              ...notebookToLink,
              driveFileId: uploaded.id,
              driveSyncedAt: Date.now(),
            });
          }
          showToast(`Saved "${uploaded.name}" to Google Drive.`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Google Drive upload failed.';
          showToast(msg);
          if (msg.includes('Client ID is not configured')) {
            setActiveBookId(null);
            setActiveNotebookId(null);
            setActiveTab('drive');
          }
        }
      },
    });
  };

  const handleExportNotebookFromDriveTab = async (nb: Notebook) => {
    const bytes = await exportNotebookToPdf(nb, prefs.theme);
    requestSavePdfToDrive(`${nb.title}.pdf`, bytes, nb);
  };

  const handleImportEmailPdfAttachment = async (filename: string, bytes: ArrayBuffer) => {
    const meta = await extractPdfMetadataAndCover(bytes);
    const now = Date.now();
    const cleanTitle = filename.replace(/\.pdf$/i, '');
    const book: PdfBook = {
      id: `book_mail_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      author: 'From Gmail',
      folder: 'From Gmail',
      source: 'local',
      fileSize: bytes.byteLength,
      pageCount: meta.pageCount,
      currentPage: 1,
      bookmarks: [],
      annotations: {},
      coverDataUrl: meta.coverDataUrl,
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: now,
    };
    await saveBookWithBytes(book, bytes);
    setBooks((prev) => [book, ...prev]);
    setActiveTab('library');
    setActiveBookBytes(bytes);
    setActiveBookId(book.id);
    showToast(`Saved "${cleanTitle}" from Gmail onto your Library shelf.`);
  };

  const ensureBookNotebook = (book: PdfBook): Notebook => {
    const linkedId = `nb_book_${book.id}`;
    const existing = notebooks.find(
      (n) => n.id === linkedId || n.title === `Notes — ${book.title}`
    );
    if (existing) return existing;
    const now = Date.now();
    const created: Notebook = {
      id: linkedId,
      title: `Notes — ${book.title}`,
      folder: 'Reading Journal',
      coverTone: 'linen',
      pages: [
        {
          id: `pg_${now}`,
          template: 'lined',
          strokes: [],
          notes: [],
        },
      ],
      currentPageIndex: 0,
      createdAt: now,
      updatedAt: now,
    };
    setNotebooks((prev) => [created, ...prev]);
    void saveNotebook(created);
    return created;
  };

  const requestBackupWorkspaceToDrive = () => {
    setConfirmDialog({
      title: 'Back Up Workspace to Google Drive?',
      actionLabel: 'Save workspace sync file to Google Drive',
      targetName: 'duet-scribe-workspace-sync.json',
      itemCount: notebooks.length + books.length,
      description:
        'Confirm to save your notebooks, Daily Papers notes, bookmarks, and PDF annotations to Google Drive so you can restore and merge them on your Chromebook or E-Ink tablet.',
      confirmText: 'Back Up Now',
      onConfirm: async () => {
        try {
          const allPaperNotes = await getAllPaperNotes();
          await uploadWorkspaceBackupToDrive({
            version: 1,
            exportedAt: new Date().toISOString(),
            notebooks,
            paperNotes: allPaperNotes,
            pinnedApps: prefs.pinnedApps || [],
            spotifyItems: prefs.spotifyItems || [],
            browserBookmarks: prefs.browserBookmarks || [],
            bookMeta: books.map((b) => ({
              title: b.title,
              driveFileId: b.driveFileId,
              folder: b.folder,
              currentPage: b.currentPage,
              bookmarks: b.bookmarks,
              annotations: b.annotations,
              updatedAt: b.updatedAt,
            })),
          });
          showToast('Workspace backed up to Google Drive.');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Workspace backup failed.');
        }
      },
    });
  };

  const handleRestoreWorkspaceFromDrive = async () => {
    try {
      const backup = await downloadWorkspaceBackupFromDrive();
      if (!backup) {
        showToast('No workspace backup file found in Google Drive yet.');
        return;
      }

      // Merge pinned work apps, Spotify items, and browser bookmarks if present
      const prefPatch: Partial<AppPreferences> = {};
      if (backup.pinnedApps && backup.pinnedApps.length > 0) {
        const existingUrls = new Set((prefs.pinnedApps || []).map((p) => p.url.toLowerCase()));
        prefPatch.pinnedApps = [
          ...(prefs.pinnedApps || []),
          ...backup.pinnedApps.filter((p) => !existingUrls.has(p.url.toLowerCase())),
        ];
      }
      if (backup.spotifyItems && backup.spotifyItems.length > 0) {
        const existingUrls = new Set((prefs.spotifyItems || []).map((s) => s.embedUrl));
        prefPatch.spotifyItems = [
          ...(prefs.spotifyItems || []),
          ...backup.spotifyItems.filter((s) => !existingUrls.has(s.embedUrl)),
        ];
      }
      if (backup.browserBookmarks && backup.browserBookmarks.length > 0) {
        const existingUrls = new Set(
          (prefs.browserBookmarks || []).map((b) => b.url.toLowerCase())
        );
        prefPatch.browserBookmarks = [
          ...(prefs.browserBookmarks || []),
          ...backup.browserBookmarks.filter((b) => !existingUrls.has(b.url.toLowerCase())),
        ];
      }
      if (Object.keys(prefPatch).length > 0) {
        updatePrefs(prefPatch);
      }

      // Merge notebooks keeping newer updatedAt
      const nbMap = new Map<string, Notebook>();
      notebooks.forEach((n) => nbMap.set(n.id, n));
      let mergedNotebooksCount = 0;
      for (const remoteNb of backup.notebooks || []) {
        const localNb = nbMap.get(remoteNb.id);
        if (!localNb || remoteNb.updatedAt > localNb.updatedAt) {
          nbMap.set(remoteNb.id, remoteNb);
          await saveNotebook(remoteNb);
          mergedNotebooksCount += 1;
        }
      }
      setNotebooks(Array.from(nbMap.values()).sort((a, b) => b.updatedAt - a.updatedAt));

      // Merge Daily Papers notes
      const localPaperNotes = await getAllPaperNotes();
      const paperMap = new Map(localPaperNotes.map((p) => [p.editionId, p]));
      let mergedPapersCount = 0;
      for (const remotePn of backup.paperNotes || []) {
        const localPn = paperMap.get(remotePn.editionId);
        if (!localPn || remotePn.updatedAt > localPn.updatedAt) {
          await savePaperNotes(remotePn);
          mergedPapersCount += 1;
        }
      }

      // Merge PDF book annotations/bookmarks by driveFileId or title
      let mergedBooksCount = 0;
      const updatedBooks = books.map((localBook) => {
        const remoteMeta = (backup.bookMeta || []).find(
          (m) =>
            (m.driveFileId && localBook.driveFileId && m.driveFileId === localBook.driveFileId) ||
            m.title.toLowerCase() === localBook.title.toLowerCase()
        );
        if (!remoteMeta || remoteMeta.updatedAt <= localBook.updatedAt) return localBook;
        mergedBooksCount += 1;
        const merged: PdfBook = {
          ...localBook,
          currentPage: remoteMeta.currentPage || localBook.currentPage,
          bookmarks: remoteMeta.bookmarks || localBook.bookmarks,
          annotations: remoteMeta.annotations || localBook.annotations,
          updatedAt: remoteMeta.updatedAt,
        };
        void saveBookMeta(merged);
        return merged;
      });
      setBooks(updatedBooks);

      showToast(
        `Restored from Drive: ${mergedNotebooksCount} notebooks, ${mergedPapersCount} Daily Papers notes, ${mergedBooksCount} books updated.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Workspace restore failed.');
    }
  };

  const requestCreateSendToFolder = (onCreated: (folder: DriveFolderItem) => void) => {
    setConfirmDialog({
      title: 'Create "Send to Duet Scribe" Folder',
      actionLabel: 'Create folder in Google Drive',
      targetName: 'Send to Duet Scribe',
      itemCount: 1,
      description:
        'Confirm to create a "Send to Duet Scribe" folder in your Google Drive. You can move PDFs or add shortcuts into it anytime and sync them into Duet Scribe with one tap.',
      confirmText: 'Create Folder',
      onConfirm: async () => {
        try {
          const created = await createDriveFolder('Send to Duet Scribe');
          onCreated(created);
          showToast('Created "Send to Duet Scribe" folder in your Google Drive.');
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'Could not create folder in Google Drive.'
          );
        }
      },
    });
  };

  // Native ChromeOS "Open with -> Duet Scribe" file handler (Files app & Google Drive mount)
  useEffect(() => {
    if (!window.launchQueue) return;
    window.launchQueue.setConsumer(async (launchParams) => {
      if (!launchParams.files || launchParams.files.length === 0) return;
      const incomingFiles: File[] = [];
      for (const handle of launchParams.files) {
        if (handle.kind === 'file' && typeof handle.getFile === 'function') {
          try {
            const file = await handle.getFile();
            incomingFiles.push(file);
          } catch (err) {
            console.error('Failed reading launched file:', err);
          }
        }
      }
      if (incomingFiles.length > 0) {
        setActiveTab('library');
        await handleImportLocalFiles(incomingFiles);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tablet OS status listeners: live clock, online/offline, fullscreen, and Ctrl+K search
  useEffect(() => {
    const tick = window.setInterval(() => {
      setClockText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 30_000);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandSearch((v) => !v);
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleSaveQuickNotePage = (
    strokes: InkStroke[],
    notes: StickyNote[],
    label: string
  ) => {
    const now = Date.now();
    const extraNotes: StickyNote[] = label
      ? [
          {
            id: `qn_lbl_${now}`,
            x: 0.06,
            y: 0.04,
            text: label,
            color: 'amber',
            createdAt: now,
            updatedAt: now,
          },
          ...notes,
        ]
      : notes;

    const existing = notebooks.find(
      (n) => n.title.toLowerCase() === 'quick scratchpad' || n.folder === 'Quick Notes'
    );
    const newPage = {
      id: `pg_qn_${now}`,
      template: 'lined' as const,
      strokes,
      notes: extraNotes,
    };

    if (existing) {
      const updated: Notebook = {
        ...existing,
        pages: [...existing.pages, newPage],
        currentPageIndex: existing.pages.length,
        updatedAt: now,
      };
      handleUpdateNotebook(updated);
      showToast(`Saved Quick Note to "${existing.title}" (Page ${updated.pages.length}).`);
    } else {
      const created: Notebook = {
        id: `nb_qn_${now}`,
        title: 'Quick Scratchpad',
        folder: 'Quick Notes',
        coverTone: 'charcoal',
        pages: [newPage],
        currentPageIndex: 0,
        createdAt: now,
        updatedAt: now,
      };
      handleCreateNotebook(created);
      showToast('Saved Quick Note into a new Quick Scratchpad notebook.');
    }
  };

  const handleOpenNotebookAtPage = (id: string, pageIndex?: number) => {
    const target = notebooks.find((n) => n.id === id);
    let resolvedPageIdx = target?.currentPageIndex || 0;
    if (typeof pageIndex === 'number' && target) {
      const clamped = Math.max(0, Math.min(target.pages.length - 1, pageIndex));
      resolvedPageIdx = clamped;
      if (target.currentPageIndex !== clamped) {
        handleUpdateNotebook({ ...target, currentPageIndex: clamped });
      }
    }
    updateRhythm({ journalOrFocusDone: true });
    if (target) {
      recordLastActivity({
        kind: 'notebook',
        id: target.id,
        title: target.title,
        subtitle: `Page ${resolvedPageIdx + 1}`,
        page: resolvedPageIdx,
        updatedAt: Date.now(),
      });
    }
    setActiveBookId(null);
    setActiveBookBytes(null);
    setActiveNotebookId(id);
    setActiveTab('notebooks');
  };

  const handleOpenTodaysPage = () => {
    const nowDate = new Date();
    const dateKey = getLocalDateKey(nowDate);
    const heading = nowDate.toLocaleDateString([], {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const now = Date.now();

    const existing = notebooks.find(
      (n) => n.id === 'nb_daily_journal' || n.title.toLowerCase() === 'daily journal'
    );

    updateRhythm({ journalOrFocusDone: true });

    if (existing) {
      const idx = existing.pages.findIndex((p) => p.dateKey === dateKey);
      if (idx >= 0) {
        handleUpdateNotebook({ ...existing, currentPageIndex: idx, updatedAt: now });
        recordLastActivity({
          kind: 'notebook',
          id: existing.id,
          title: existing.title,
          subtitle: `Today · Page ${idx + 1}`,
          page: idx,
          updatedAt: now,
        });
        setActiveBookId(null);
        setActiveBookBytes(null);
        setActiveNotebookId(existing.id);
        setActiveTab('notebooks');
        return;
      }
      const newPage = {
        id: `pg_journal_${dateKey}_${now}`,
        template: 'daily-journal' as const,
        dateKey,
        heading,
        strokes: [],
        notes: [],
      };
      const updated: Notebook = {
        ...existing,
        pages: [...existing.pages, newPage],
        currentPageIndex: existing.pages.length,
        updatedAt: now,
      };
      handleUpdateNotebook(updated);
      recordLastActivity({
        kind: 'notebook',
        id: updated.id,
        title: updated.title,
        subtitle: `Today · Page ${updated.pages.length}`,
        page: updated.pages.length - 1,
        updatedAt: now,
      });
      setActiveBookId(null);
      setActiveBookBytes(null);
      setActiveNotebookId(updated.id);
      setActiveTab('notebooks');
      showToast(`Created Today's Page — ${heading}`);
    } else {
      const created: Notebook = {
        id: 'nb_daily_journal',
        title: 'Daily Journal',
        folder: 'Personal',
        coverTone: 'sage',
        pages: [
          {
            id: `pg_journal_${dateKey}_${now}`,
            template: 'daily-journal',
            dateKey,
            heading,
            strokes: [],
            notes: [],
          },
        ],
        currentPageIndex: 0,
        createdAt: now,
        updatedAt: now,
      };
      handleCreateNotebook(created);
      recordLastActivity({
        kind: 'notebook',
        id: created.id,
        title: created.title,
        subtitle: 'Today · Page 1',
        page: 0,
        updatedAt: now,
      });
      setActiveBookId(null);
      setActiveBookBytes(null);
      setActiveNotebookId(created.id);
      setActiveTab('notebooks');
      showToast(`Opened your Daily Journal — ${heading}`);
    }
  };

  const handleClipDailyPaperArticle = (
    article: DailyPaperArticle,
    edition: DailyPaperEdition
  ): string => {
    const now = Date.now();
    const existing = notebooks.find(
      (n) =>
        n.id === 'nb_daily_papers_clippings' ||
        n.title.toLowerCase() === 'daily papers clippings'
    );

    const newPage = {
      id: `pg_clip_${now}_${Math.random().toString(36).slice(2, 6)}`,
      template: 'lined' as const,
      heading: `${edition.displayDate} · ${article.source}`,
      clipping: {
        title: article.title,
        source: article.source,
        subtitle: `${edition.displayDate} · ${edition.editionLabel}`,
        body: article.expanded || article.summary,
        url: article.url,
        accent: 'crimson' as const,
      },
      strokes: [],
      notes: [],
    };

    if (existing) {
      const dupIdx = existing.pages.findIndex((p) => p.clipping?.title === article.title);
      if (dupIdx >= 0) {
        handleUpdateNotebook({ ...existing, currentPageIndex: dupIdx, updatedAt: now });
        showToast('Already clipped to Daily Papers Clippings — tap "Clipped · Open" to view.');
        return existing.id;
      }
      const updated: Notebook = {
        ...existing,
        pages: [...existing.pages, newPage],
        currentPageIndex: existing.pages.length,
        updatedAt: now,
      };
      handleUpdateNotebook(updated);
      showToast(`Clipped "${article.title.slice(0, 42)}..." to Daily Papers Clippings.`);
      return updated.id;
    }

    const created: Notebook = {
      id: 'nb_daily_papers_clippings',
      title: 'Daily Papers Clippings',
      folder: 'Reading Journal',
      coverTone: 'terracotta',
      pages: [newPage],
      currentPageIndex: 0,
      createdAt: now,
      updatedAt: now,
    };
    handleCreateNotebook(created);
    showToast('Clipped story to a new "Daily Papers Clippings" notebook.');
    return created.id;
  };

  const workMode: WorkMode = prefs.workMode || 'all';
  const pinnedApps: PinnedWebApp[] = prefs.pinnedApps || [];
  const isReadingMode = workMode === 'reading';

  // Live Chromebook / Tablet Battery status (Web Battery API when supported)
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    if (typeof nav.getBattery !== 'function') return;
    let mgr: BatteryManagerLike | null = null;
    let active = true;
    const sync = () => {
      if (!active || !mgr) return;
      setBattery({ level: Math.round(mgr.level * 100), charging: mgr.charging });
    };
    nav
      .getBattery()
      .then((b) => {
        if (!active) return;
        mgr = b;
        sync();
        b.addEventListener('levelchange', sync);
        b.addEventListener('chargingchange', sync);
      })
      .catch(() => {});
    return () => {
      active = false;
      if (mgr) {
        mgr.removeEventListener('levelchange', sync);
        mgr.removeEventListener('chargingchange', sync);
      }
    };
  }, []);

  // Calm Focus Timer countdown
  useEffect(() => {
    if (!focusRunning) return;
    const id = window.setInterval(() => {
      setFocusSecondsLeft((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          stopAmbientSound();
          setAmbientSoundState('off');
          updateRhythm({
            journalOrFocusDone: true,
            focusMinutes: (getTodayRhythm().focusMinutes || 0) + focusPresetMinutes,
          });
          showToast('Focus session complete — well done!');
          return focusPresetMinutes * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusPresetMinutes, focusRunning, updateRhythm]);

  useEffect(() => {
    return () => {
      stopAmbientSound();
    };
  }, []);

  const navigateTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setActiveBookId(null);
    setActiveBookBytes(null);
    setActiveNotebookId(null);
    if (tab === 'papers') {
      updateRhythm({ readingDone: true });
      const latest = dailyFeed?.editions?.[0];
      recordLastActivity({
        kind: 'papers',
        id: selectedEditionId || latest?.id || 'latest',
        title: 'The Daily Papers',
        subtitle: latest?.editionLabel || 'Personal Daily Edition',
        updatedAt: Date.now(),
      });
    }
    if (tab !== 'desk') {
      setRecentTabs((prev) => [tab, ...prev.filter((t) => t !== tab)].slice(0, 3));
    }
  };

  const handleSelectWorkMode = (mode: WorkMode) => {
    updatePrefs({ workMode: mode });
    if (mode === 'briefing') {
      navigateTab('papers');
      if (window.innerWidth >= 1024) {
        setSplitCompanionTab('journal');
        setSplitScreen(true);
      }
      showToast('Briefing Mode — Daily Papers & Today’s Journal ready.');
    } else if (mode === 'reading') {
      setSplitScreen(false);
      if (activeTab === 'mail' || activeTab === 'calendar' || activeTab === 'drive') {
        navigateTab('desk');
      }
      showToast('Reading Sanctuary Mode — distraction-free Kindle focus.');
    } else if (mode === 'work') {
      showToast('Work Mode — Mail, Calendar & Google Workspace ready.');
    } else {
      showToast('Full Tablet Paper OS Mode active.');
    }
  };

  const handleAddPinnedApp = (app: PinnedWebApp) => {
    const next = [...pinnedApps, app];
    updatePrefs({ pinnedApps: next });
    showToast(`Pinned "${app.name}" to your OS Desk & Workspace launcher.`);
  };

  const handleRemovePinnedApp = (id: string) => {
    updatePrefs({ pinnedApps: pinnedApps.filter((a) => a.id !== id) });
  };

  const spotifyItems: PinnedSpotifyItem[] = prefs.spotifyItems || [];
  const browserBookmarks: BrowserBookmark[] = prefs.browserBookmarks || [];
  const geminiApiKey = prefs.geminiApiKey || '';
  const geminiModel: 'gemini-2.5-flash' | 'gemini-2.5-pro' =
    prefs.geminiModel || 'gemini-2.5-flash';
  const activeSpotifyEmbedUrl =
    prefs.activeSpotifyEmbedUrl || DEFAULT_SPOTIFY_PRESETS[0].embedUrl;

  const handleToggleSpotify = () => {
    if (!spotifyMounted) {
      setSpotifyMounted(true);
      setSpotifyExpanded(true);
    } else {
      setSpotifyExpanded((v) => !v);
    }
  };

  const handleAddSpotifyItem = (item: PinnedSpotifyItem) => {
    updatePrefs({ spotifyItems: [item, ...spotifyItems] });
  };

  const handleRemoveSpotifyItem = (id: string) => {
    updatePrefs({ spotifyItems: spotifyItems.filter((s) => s.id !== id) });
  };

  const handleAddBrowserBookmark = (bm: BrowserBookmark) => {
    updatePrefs({ browserBookmarks: [bm, ...browserBookmarks] });
  };

  const handleRemoveBrowserBookmark = (id: string) => {
    updatePrefs({ browserBookmarks: browserBookmarks.filter((b) => b.id !== id) });
  };

  const handleClipGeminiReplyToNotebook = (title: string, body: string) => {
    const now = Date.now();
    const existing = notebooks.find(
      (n) => n.id === 'nb_gemini_notes' || n.title.toLowerCase() === 'gemini notes'
    );
    const newPage = {
      id: `pg_gem_${now}`,
      template: 'lined' as const,
      heading: title,
      clipping: {
        title,
        source: 'GEMINI ASSISTANT',
        subtitle: new Date().toLocaleDateString([], {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        body,
        accent: 'sage' as const,
      },
      strokes: [],
      notes: [],
    };
    if (existing) {
      const updated: Notebook = {
        ...existing,
        pages: [...existing.pages, newPage],
        currentPageIndex: existing.pages.length,
        updatedAt: now,
      };
      handleUpdateNotebook(updated);
      showToast(`Saved Gemini reply to "${existing.title}" (Page ${updated.pages.length}).`);
    } else {
      const created: Notebook = {
        id: 'nb_gemini_notes',
        title: 'Gemini Notes',
        folder: 'Quick Notes',
        coverTone: 'slate',
        pages: [newPage],
        currentPageIndex: 0,
        createdAt: now,
        updatedAt: now,
      };
      handleCreateNotebook(created);
      showToast('Saved Gemini reply into a new "Gemini Notes" notebook.');
    }
  };

  const handleOpenSplitPreset = (primary: ActiveTab, companion: SplitCompanionTab) => {
    navigateTab(primary);
    setSplitCompanionTab(companion);
    setSplitScreen(true);
  };

  const handleSelectAmbient = (mode: AmbientSoundMode) => {
    setAmbientSoundState(mode);
    setAmbientSound(mode);
  };

  const ensureDailyJournalNotebook = (): Notebook => {
    const nowDate = new Date();
    const y = nowDate.getFullYear();
    const m = String(nowDate.getMonth() + 1).padStart(2, '0');
    const d = String(nowDate.getDate()).padStart(2, '0');
    const dateKey = `${y}-${m}-${d}`;
    const heading = nowDate.toLocaleDateString([], {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const now = Date.now();
    const existing = notebooks.find(
      (n) => n.id === 'nb_daily_journal' || n.title.toLowerCase() === 'daily journal'
    );
    if (existing) {
      const idx = existing.pages.findIndex((p) => p.dateKey === dateKey);
      if (idx >= 0) return existing;
      const newPage = {
        id: `pg_journal_${dateKey}_${now}`,
        template: 'daily-journal' as const,
        dateKey,
        heading,
        strokes: [],
        notes: [],
      };
      const updated: Notebook = {
        ...existing,
        pages: [...existing.pages, newPage],
        currentPageIndex: existing.pages.length,
        updatedAt: now,
      };
      handleUpdateNotebook(updated);
      return updated;
    }
    const created: Notebook = {
      id: 'nb_daily_journal',
      title: 'Daily Journal',
      folder: 'Personal',
      coverTone: 'sage',
      pages: [
        {
          id: `pg_journal_${dateKey}_${now}`,
          template: 'daily-journal',
          dateKey,
          heading,
          strokes: [],
          notes: [],
        },
      ],
      currentPageIndex: 0,
      createdAt: now,
      updatedAt: now,
    };
    handleCreateNotebook(created);
    return created;
  };

  const handleResumeLastActivity = () => {
    if (!lastActivity) {
      navigateTab('library');
      return;
    }
    if (lastActivity.kind === 'book') {
      const target = books.find((b) => b.id === lastActivity.id);
      if (target) {
        void handleOpenBook(target, lastActivity.page);
      } else {
        navigateTab('library');
        showToast('That book is no longer on your shelf.');
      }
      return;
    }
    if (lastActivity.kind === 'notebook') {
      const target = notebooks.find((n) => n.id === lastActivity.id);
      if (target) {
        handleOpenNotebookAtPage(target.id, lastActivity.page);
      } else {
        navigateTab('notebooks');
        showToast('That notebook is no longer on your shelf.');
      }
      return;
    }
    if (lastActivity.kind === 'papers') {
      if (lastActivity.id && lastActivity.id !== 'latest') {
        setSelectedEditionId(lastActivity.id);
      }
      navigateTab('papers');
    }
  };

  const handleSaveWinOfDay = (winText: string) => {
    const trimmed = winText.trim();
    if (!trimmed) return;
    updateRhythm({ winOfTheDay: trimmed, journalOrFocusDone: true });

    const journal = ensureDailyJournalNotebook();
    const todayKey = getLocalDateKey();
    const pageIdx = journal.pages.findIndex((p) => p.dateKey === todayKey);
    const targetIdx = pageIdx >= 0 ? pageIdx : journal.pages.length - 1;
    const targetPage = journal.pages[targetIdx];
    if (!targetPage) {
      showToast('Saved your Win of the Day.');
      return;
    }

    const now = Date.now();
    const noteText = `Win of the Day: ${trimmed}`;
    const existingWinIdx = targetPage.notes.findIndex((n) =>
      n.text.startsWith('Win of the Day:')
    );
    const updatedNotes: StickyNote[] =
      existingWinIdx >= 0
        ? targetPage.notes.map((n, i) =>
            i === existingWinIdx ? { ...n, text: noteText, updatedAt: now } : n
          )
        : [
            ...targetPage.notes,
            {
              id: `win_${todayKey}_${now}`,
              x: 0.08,
              y: 0.72,
              text: noteText,
              color: 'sage',
              createdAt: now,
              updatedAt: now,
            },
          ];

    const updatedPages = journal.pages.map((p, i) =>
      i === targetIdx ? { ...p, notes: updatedNotes } : p
    );
    handleUpdateNotebook({ ...journal, pages: updatedPages, updatedAt: now });
    showToast('Saved your Win of the Day to Today’s Journal.');
  };

  const handleOpenUrlInApp = (urlOrQuery: string, customTitle?: string) => {
    const trimmed = urlOrQuery.trim();
    if (!trimmed) {
      navigateTab('browser');
      return;
    }

    // Smart native routing for Google apps that already have built-in native views in Duet Scribe
    if (/^https?:\/\/mail\.google\.com/i.test(trimmed)) {
      navigateTab('mail');
      return;
    }
    if (/^https?:\/\/calendar\.google\.com/i.test(trimmed)) {
      navigateTab('calendar');
      return;
    }
    if (/^https?:\/\/gemini\.google\.com/i.test(trimmed)) {
      navigateTab('gemini');
      return;
    }
    if (/^https?:\/\/drive\.google\.com\/(drive|$|\?)/i.test(trimmed)) {
      navigateTab('drive');
      return;
    }

    const finalUrl = isUrlLike(trimmed)
      ? normalizeExternalUrl(trimmed)
      : `search:${trimmed}`;
    const resolvedTitle = customTitle?.trim() || friendlyTitleFromUrl(finalUrl);

    setBrowserTabs((prev) => {
      const existing = prev.find((t) => t.url === finalUrl);
      if (existing) {
        setActiveBrowserTabId(existing.id);
        return prev;
      }
      const blank = prev.find((t) => !t.url);
      if (blank) {
        setActiveBrowserTabId(blank.id);
        return prev.map((t) =>
          t.id === blank.id
            ? {
                ...t,
                title: resolvedTitle,
                url: finalUrl,
                forceEmbed: false,
                history: [...t.history.slice(0, t.historyIndex + 1), finalUrl],
                historyIndex: t.historyIndex + 1,
              }
            : t
        );
      }
      const newId = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      setActiveBrowserTabId(newId);
      return [
        ...prev,
        {
          id: newId,
          title: resolvedTitle,
          url: finalUrl,
          history: [finalUrl],
          historyIndex: 0,
        },
      ];
    });

    if (splitScreen && splitCompanionTab === 'browser' && !isFullscreenWorkspace) {
      return;
    }
    navigateTab('browser');
  };

  const startSplitResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    const onMove = (ev: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setSplitRatio(Math.max(35, Math.min(68, Math.round(pct))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const activeBook = books.find((b) => b.id === activeBookId) || null;
  const isFullscreenWorkspace = Boolean(
    (activeBook && activeBookBytes) || (activeTab === 'notebooks' && activeNotebookId)
  );
  const dailyJournalNotebook =
    notebooks.find(
      (n) => n.id === 'nb_daily_journal' || n.title.toLowerCase() === 'daily journal'
    ) || null;

  const cycleTheme = (mode: ThemeMode) => updatePrefs({ theme: mode });
  const sidebarCollapsed = Boolean(prefs.sidebarCollapsed);
  const THEME_ORDER: ThemeMode[] = ['paper', 'sepia', 'dark', 'eink'];
  const cycleNextTheme = () => {
    const idx = THEME_ORDER.indexOf(prefs.theme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    cycleTheme(next);
  };
  const ActiveThemeIcon =
    prefs.theme === 'sepia'
      ? Sunset
      : prefs.theme === 'dark'
        ? Moon
        : prefs.theme === 'eink'
          ? Contrast
          : Sun;

  const openWebPagesCount = browserTabs.filter((t) => Boolean(t.url)).length;

  const allNavItems: Array<{
    id: ActiveTab;
    label: string;
    shortLabel: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
    readingVisible?: boolean;
  }> = [
    { id: 'desk', label: 'Desk', shortLabel: 'Desk', icon: Home, readingVisible: true },
    {
      id: 'library',
      label: 'Library',
      shortLabel: 'Shelf',
      icon: BookOpen,
      badge: books.length,
      readingVisible: true,
    },
    {
      id: 'papers',
      label: 'Daily Papers',
      shortLabel: 'Papers',
      icon: Newspaper,
      badge: dailyFeed?.editions?.length || undefined,
      readingVisible: true,
    },
    { id: 'calendar', label: 'Calendar', shortLabel: 'Cal', icon: Calendar },
    { id: 'mail', label: 'Mail', shortLabel: 'Mail', icon: Mail },
    {
      id: 'notebooks',
      label: 'Notebooks',
      shortLabel: 'Notes',
      icon: NotebookPen,
      badge: notebooks.length,
      readingVisible: true,
    },
    { id: 'gemini', label: 'Gemini', shortLabel: 'AI', icon: Sparkles },
    {
      id: 'browser',
      label: 'Web Browser',
      shortLabel: 'Web',
      icon: Globe,
      badge: openWebPagesCount || undefined,
    },
    { id: 'drive', label: 'Google Drive', shortLabel: 'Drive', icon: Cloud },
  ];

  const visibleNavItems = isReadingMode
    ? allNavItems.filter((item) => item.readingVisible)
    : allNavItems;

  return (
    <div
      className="flex h-full w-full flex-col sm:flex-row"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      {/* Left Navigation Rail (Collapsible Slim Zen Rail on Tablet/Desktop) */}
      {!isFullscreenWorkspace && (
        <aside
          className={`hidden shrink-0 flex-col justify-between border-r sm:flex ${
            prefs.theme === 'eink' ? '' : 'transition-all duration-200'
          } ${sidebarCollapsed ? 'w-[68px] items-center px-2 py-3.5' : 'w-60 p-4'}`}
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className={sidebarCollapsed ? 'flex w-full flex-col items-center' : 'w-full'}>
            {/* Brand Wordmark + Zen Rail Collapse Toggle */}
            {sidebarCollapsed ? (
              <div className="flex flex-col items-center gap-2 py-1">
                <button
                  type="button"
                  onClick={() => navigateTab('desk')}
                  title="Duet Scribe — Home"
                  className="flex h-9 w-9 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  <NotebookPen className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => updatePrefs({ sidebarCollapsed: false })}
                  title="Expand Sidebar"
                  aria-label="Expand Sidebar"
                  className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-black/5"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 px-1.5 py-1.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-contrast)',
                    }}
                  >
                    <NotebookPen className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-serif-scribe truncate text-lg font-semibold leading-none">
                      Duet Scribe
                    </div>
                    <div className="mt-1 truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {workMode === 'reading'
                        ? 'Reading Sanctuary'
                        : workMode === 'work'
                          ? 'Work OS Mode'
                          : 'Tablet Paper OS'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => updatePrefs({ sidebarCollapsed: true })}
                  title="Collapse to Zen Rail"
                  aria-label="Collapse to Zen Rail"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Primary Nav */}
            <nav
              className={sidebarCollapsed ? 'mt-3 flex w-full flex-col items-center gap-1.5' : 'mt-5 space-y-1'}
              aria-label="Main navigation"
            >
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                if (sidebarCollapsed) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTab(item.id)}
                      title={item.label}
                      aria-label={item.label}
                      className="relative flex h-10 w-10 items-center justify-center rounded-xl transition"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'transparent',
                        color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                      }}
                    >
                      <Icon className="h-[19px] w-[19px]" />
                    </button>
                  );
                }
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTab(item.id)}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'transparent',
                      color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                    }}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-[18px] w-[18px]" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px]"
                        style={{
                          backgroundColor: active
                            ? 'rgba(255,255,255,0.18)'
                            : 'var(--bg-subtle)',
                        }}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              {!isReadingMode &&
                (sidebarCollapsed ? (
                  <button
                    type="button"
                    onClick={() => setShowWorkspaceLauncher(true)}
                    title="Workspace Suite & Links"
                    aria-label="Workspace Suite & Links"
                    className="mt-1 flex h-10 w-10 items-center justify-center rounded-xl border transition hover:bg-black/5"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--accent-warm)',
                    }}
                  >
                    <LayoutGrid className="h-[18px] w-[18px]" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowWorkspaceLauncher(true)}
                    className="mt-2 flex w-full items-center justify-between rounded-xl border px-3 py-2 text-sm font-medium transition hover:bg-black/5"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span className="flex items-center gap-3">
                      <LayoutGrid className="h-[18px] w-[18px]" style={{ color: 'var(--accent-warm)' }} />
                      <span>Workspace Suite</span>
                    </span>
                  </button>
                ))}
            </nav>
          </div>

          {/* Bottom Controls: Paper Mode + ChromeOS Install */}
          <div className={sidebarCollapsed ? 'flex flex-col items-center gap-2' : 'space-y-3'}>
            {installPrompt && (
              <button
                type="button"
                onClick={async () => {
                  await installPrompt.prompt();
                  setInstallPrompt(null);
                }}
                title="Install on Chromebook"
                className={
                  sidebarCollapsed
                    ? 'flex h-10 w-10 items-center justify-center rounded-xl border transition hover:bg-black/5'
                    : 'flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition hover:bg-black/5'
                }
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <Download className="h-3.5 w-3.5" />
                {!sidebarCollapsed && <span>Install on Chromebook</span>}
              </button>
            )}

            {sidebarCollapsed ? (
              <button
                type="button"
                onClick={cycleNextTheme}
                title={`Reading Light: ${prefs.theme} (tap to cycle)`}
                aria-label="Cycle Reading Light theme"
                className="flex h-10 w-10 items-center justify-center rounded-xl border transition hover:bg-black/5"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-app)',
                  color: 'var(--text-primary)',
                }}
              >
                <ActiveThemeIcon className="h-4 w-4" />
              </button>
            ) : (
              <div
                className="rounded-2xl border p-2.5"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-app)',
                }}
              >
                <div
                  className="mb-2 px-1 text-[10px] font-semibold tracking-wider uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Reading Light
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      ['paper', 'Paper', Sun],
                      ['sepia', 'Warm', Sunset],
                      ['dark', 'Dark', Moon],
                      ['eink', 'E-Ink', Contrast],
                    ] as Array<[ThemeMode, string, React.FC<{ className?: string }>]>
                  ).map(([mode, label, Icon]) => {
                    const selected = prefs.theme === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => cycleTheme(mode)}
                        className="flex flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition"
                        style={{
                          backgroundColor: selected ? 'var(--bg-elevated)' : 'transparent',
                          color: selected ? 'var(--text-primary)' : 'var(--text-muted)',
                          boxShadow: selected ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                        }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Main Content Column (Tablet Status Bar + Active View / Split Screen) */}
      <main className="relative flex flex-1 flex-col overflow-hidden">
        {/* Tablet OS Status Bar & Control Center Trigger */}
        {!isFullscreenWorkspace && (
          <div
            className="flex h-10 shrink-0 items-center justify-between gap-2 border-b px-3.5 text-[11px] sm:px-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-muted)',
            }}
          >
            {/* Left Hardware Status + Focus Mode Pill */}
            <div className="flex items-center gap-2.5">
              <span className="font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {clockText}
              </span>
              {battery && (
                <span className="inline-flex items-center gap-1 tabular-nums" title={`Battery ${battery.level}%`}>
                  {battery.charging ? (
                    <BatteryCharging className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Battery className="h-3.5 w-3.5" />
                  )}
                  <span>{battery.level}%</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3 text-amber-600" />}
                <span className="hidden md:inline">{isOnline ? 'Online' : 'Offline'}</span>
              </span>

              <button
                type="button"
                onClick={() => setShowControlCenter(true)}
                className="hidden rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize hover:bg-black/5 sm:inline-flex"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
              >
                {workMode === 'all' ? 'All OS' : `${workMode} Mode`}
              </button>
            </div>

            {/* Center: Recent Apps Quick-Switcher (wide tablets) */}
            {recentTabs.length > 0 && (
              <div className="hidden items-center gap-1 xl:flex">
                <span className="mr-1 text-[10px] opacity-65">Recent:</span>
                {recentTabs.map((rt) => (
                  <button
                    key={rt}
                    type="button"
                    onClick={() => navigateTab(rt)}
                    className="rounded-md px-2 py-0.5 text-[11px] font-medium transition hover:bg-black/5"
                    style={{
                      backgroundColor: activeTab === rt ? 'var(--bg-subtle)' : 'transparent',
                      color: activeTab === rt ? 'var(--text-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {TAB_LABELS[rt]}
                  </button>
                ))}
              </div>
            )}

            {/* Right OS Controls */}
            <div className="flex items-center gap-1.5">
              {(focusRunning || focusSecondsLeft < focusPresetMinutes * 60) && (
                <button
                  type="button"
                  onClick={() => setShowControlCenter(true)}
                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold tabular-nums"
                  style={{
                    borderColor: 'var(--accent-warm)',
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Timer className="h-3 w-3" style={{ color: 'var(--accent-warm)' }} />
                  <span>{formatTimerMMSS(focusSecondsLeft)}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleSpotify}
                title={spotifyExpanded ? 'Minimize Spotify (keeps playing)' : 'Open Spotify Player'}
                aria-label="Toggle Spotify Player"
                className="relative inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-black/5"
                style={{
                  borderColor: spotifyExpanded
                    ? prefs.theme === 'eink'
                      ? '#000000'
                      : '#1DB954'
                    : 'var(--border-hairline)',
                  backgroundColor: spotifyExpanded ? 'var(--bg-subtle)' : 'transparent',
                  color: 'var(--text-primary)',
                }}
              >
                <Music2
                  className="h-3.5 w-3.5"
                  style={{ color: prefs.theme === 'eink' ? '#000000' : '#1DB954' }}
                />
                <span className="hidden md:inline">Spotify</span>
                {spotifyMounted && !spotifyExpanded && (
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: prefs.theme === 'eink' ? '#000000' : '#1DB954' }}
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => setSplitScreen((v) => !v)}
                title={splitScreen ? 'Close Split-Screen' : 'Split-Screen Multitasking'}
                aria-label="Toggle Split Screen"
                className="hidden items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-black/5 lg:inline-flex"
                style={{
                  borderColor: splitScreen ? 'var(--accent-warm)' : 'var(--border-hairline)',
                  backgroundColor: splitScreen ? 'var(--bg-subtle)' : 'transparent',
                  color: splitScreen ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <Columns2 className="h-3.5 w-3.5" />
                <span>Split</span>
              </button>

              {!isReadingMode && (
                <button
                  type="button"
                  onClick={() => setShowWorkspaceLauncher(true)}
                  title="Google Workspace Suite & Pinned Work Apps"
                  aria-label="Open Google Workspace Suite"
                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-black/5"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Suite</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowCommandSearch(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] hover:bg-black/5"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
              >
                <Search className="h-3 w-3" />
                <span className="hidden sm:inline">Search</span>
                <kbd className="hidden text-[9px] opacity-70 md:inline">Ctrl+K</kbd>
              </button>

              <button
                type="button"
                onClick={() => setShowQuickNote(true)}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:bg-black/5"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              >
                <PenLine className="h-3 w-3" />
                <span className="hidden sm:inline">Pad</span>
              </button>

              <button
                type="button"
                onClick={() => setShowControlCenter((v) => !v)}
                title="OS Control Center (Focus Modes, Timer, Sound, Display)"
                aria-label="Open Control Center"
                className="rounded-lg border p-1.5 hover:bg-black/5"
                style={{
                  borderColor: showControlCenter ? 'var(--accent-warm)' : 'var(--border-hairline)',
                  backgroundColor: showControlCenter ? 'var(--bg-subtle)' : 'transparent',
                  color: 'var(--text-primary)',
                }}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Focus Mode'}
                aria-label="Toggle Fullscreen"
                className="hidden rounded-lg border p-1.5 hover:bg-black/5 sm:inline-flex"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        )}

        <div ref={splitContainerRef} className="relative flex flex-1 overflow-hidden">
          <div
            className="relative h-full min-w-0 flex-1 overflow-hidden"
            style={
              splitScreen && !isFullscreenWorkspace
                ? { flex: `0 0 ${splitRatio}%` }
                : undefined
            }
          >
            {activeBook && activeBookBytes ? (
              activeBook.format === 'epub' ? (
                <EpubReaderView
                  book={activeBook}
                  epubBytes={activeBookBytes}
                  theme={prefs.theme}
                  onUpdateBook={handleUpdateBook}
                  onBack={() => {
                    setActiveBookId(null);
                    setActiveBookBytes(null);
                  }}
                  onToast={showToast}
                />
              ) : (
                <PdfReaderView
                  book={activeBook}
                  pdfBytes={activeBookBytes}
                  linkedNotebook={
                    notebooks.find(
                      (n) =>
                        n.id === `nb_book_${activeBook.id}` ||
                        n.title === `Notes — ${activeBook.title}`
                    ) || null
                  }
                  theme={prefs.theme}
                  stylusOnly={prefs.stylusOnly}
                  toolbarSide={prefs.toolbarSide}
                  onEnsureBookNotebook={ensureBookNotebook}
                  onUpdateNotebook={handleUpdateNotebook}
                  onToggleStylusOnly={() => updatePrefs({ stylusOnly: !prefs.stylusOnly })}
                  onToggleToolbarSide={() =>
                    updatePrefs({ toolbarSide: prefs.toolbarSide === 'right' ? 'left' : 'right' })
                  }
                  onUpdateBook={handleUpdateBook}
                  onBack={() => {
                    setActiveBookId(null);
                    setActiveBookBytes(null);
                  }}
                  onSaveToDrive={(filename, bytes) => requestSavePdfToDrive(filename, bytes)}
                  onToast={showToast}
                />
              )
            ) : activeTab === 'desk' ? (
              <DeskHomeView
                books={books}
                notebooks={notebooks}
                latestEdition={dailyFeed?.editions?.[0] || null}
                theme={prefs.theme}
                workMode={workMode}
                pinnedApps={pinnedApps}
                rhythm={rhythm}
                streak={streak}
                lastActivity={lastActivity}
                onNavigate={navigateTab}
                onOpenBook={(b) => void handleOpenBook(b)}
                onOpenNotebook={(id) => handleOpenNotebookAtPage(id)}
                onResumeLastActivity={handleResumeLastActivity}
                onOpenTodaysPage={handleOpenTodaysPage}
                onOpenQuickNote={() => setShowQuickNote(true)}
                onOpenSearch={() => setShowCommandSearch(true)}
                onOpenWorkspaceLauncher={() => setShowWorkspaceLauncher(true)}
                onOpenUrlInApp={handleOpenUrlInApp}
                onToggleSpotify={handleToggleSpotify}
                onOpenSplitPreset={handleOpenSplitPreset}
                onUpdateRhythm={updateRhythm}
                onSaveWinOfDay={handleSaveWinOfDay}
                onRequestConfirm={setConfirmDialog}
                onToast={showToast}
              />
            ) : activeTab === 'library' ? (
              <LibraryView
                books={books}
                loading={loading}
                latestEdition={dailyFeed?.editions?.[0] || null}
                onOpenDailyPaper={(editionId) => {
                  if (editionId) setSelectedEditionId(editionId);
                  navigateTab('papers');
                }}
                onOpenBook={(b, pg) => void handleOpenBook(b, pg)}
                onImportLocalFiles={handleImportLocalFiles}
                onOpenDriveTab={() => navigateTab('drive')}
                onDeleteBook={requestDeleteBook}
              />
            ) : activeTab === 'papers' ? (
              <DailyPapersView
                feed={dailyFeed}
                loadingFeed={loadingFeed}
                selectedEditionId={selectedEditionId}
                theme={prefs.theme}
                stylusOnly={prefs.stylusOnly}
                toolbarSide={prefs.toolbarSide}
                onSelectEditionId={setSelectedEditionId}
                onRefreshFeed={loadDailyPapers}
                onToggleStylusOnly={() => updatePrefs({ stylusOnly: !prefs.stylusOnly })}
                onToggleToolbarSide={() =>
                  updatePrefs({ toolbarSide: prefs.toolbarSide === 'right' ? 'left' : 'right' })
                }
                onSavePaperToDrive={(filename, bytes) => requestSavePdfToDrive(filename, bytes)}
                onClipArticle={handleClipDailyPaperArticle}
                onOpenNotebook={(id) => handleOpenNotebookAtPage(id)}
                onOpenUrlInApp={handleOpenUrlInApp}
                onRequestConfirm={setConfirmDialog}
                onToast={showToast}
              />
            ) : activeTab === 'calendar' ? (
              <CalendarView onRequestConfirm={setConfirmDialog} onToast={showToast} />
            ) : activeTab === 'mail' ? (
              <MailView
                onRequestConfirm={setConfirmDialog}
                onImportPdfAttachment={handleImportEmailPdfAttachment}
                onToast={showToast}
              />
            ) : activeTab === 'notebooks' ? (
              <NotebooksView
                notebooks={notebooks}
                activeNotebookId={activeNotebookId}
                theme={prefs.theme}
                stylusOnly={prefs.stylusOnly}
                toolbarSide={prefs.toolbarSide}
                onSelectNotebook={(id) => {
                  setActiveNotebookId(id);
                  if (id) {
                    const target = notebooks.find((n) => n.id === id);
                    updateRhythm({ journalOrFocusDone: true });
                    if (target) {
                      recordLastActivity({
                        kind: 'notebook',
                        id: target.id,
                        title: target.title,
                        subtitle: `Page ${(target.currentPageIndex || 0) + 1}`,
                        page: target.currentPageIndex || 0,
                        updatedAt: Date.now(),
                      });
                    }
                  }
                }}
                onOpenTodaysPage={handleOpenTodaysPage}
                onCreateNotebook={handleCreateNotebook}
                onUpdateNotebook={handleUpdateNotebook}
                onDeleteNotebook={requestDeleteNotebook}
                onToggleStylusOnly={() => updatePrefs({ stylusOnly: !prefs.stylusOnly })}
                onToggleToolbarSide={() =>
                  updatePrefs({ toolbarSide: prefs.toolbarSide === 'right' ? 'left' : 'right' })
                }
                onSaveNotebookToDrive={(nb, bytes) =>
                  requestSavePdfToDrive(`${nb.title}.pdf`, bytes, nb)
                }
                onOpenUrlInApp={handleOpenUrlInApp}
                onToast={showToast}
              />
            ) : activeTab === 'gemini' ? (
              <GeminiChatView
                apiKey={geminiApiKey}
                model={geminiModel}
                theme={prefs.theme}
                latestEdition={dailyFeed?.editions?.[0] || null}
                onSaveApiKey={(k) => updatePrefs({ geminiApiKey: k })}
                onSelectModel={(m) => updatePrefs({ geminiModel: m })}
                onClipReplyToNotebook={handleClipGeminiReplyToNotebook}
                onToast={showToast}
              />
            ) : activeTab === 'browser' ? (
              <MiniBrowserView
                theme={prefs.theme}
                bookmarks={browserBookmarks}
                tabs={browserTabs}
                activeTabId={activeBrowserTabId}
                onChangeTabs={setBrowserTabs}
                onChangeActiveTabId={setActiveBrowserTabId}
                onAddBookmark={handleAddBrowserBookmark}
                onRemoveBookmark={handleRemoveBrowserBookmark}
                onNavigateNativeTab={navigateTab}
                onOpenSplitJournal={() => handleOpenSplitPreset('browser', 'journal')}
                onToast={showToast}
              />
            ) : (
              <DriveView
                notebooks={notebooks}
                existingDriveFileIds={books
                  .map((b) => b.driveFileId)
                  .filter((id): id is string => Boolean(id))}
                savedClientId={prefs.googleClientId}
                sendToFolderId={prefs.sendToFolderId}
                sendToFolderName={prefs.sendToFolderName}
                onSaveClientId={(clientId) => updatePrefs({ googleClientId: clientId })}
                onSetSendToFolder={(folder) =>
                  updatePrefs({ sendToFolderId: folder.id, sendToFolderName: folder.name })
                }
                onRequestCreateSendToFolder={requestCreateSendToFolder}
                onBackupWorkspaceToDrive={requestBackupWorkspaceToDrive}
                onRestoreWorkspaceFromDrive={handleRestoreWorkspaceFromDrive}
                onImportDrivePdf={handleImportDrivePdf}
                onBatchImportComplete={handleBatchImportComplete}
                onExportNotebookToDrive={handleExportNotebookFromDriveTab}
                onToast={showToast}
              />
            )}
          </div>

          {/* Draggable Split-Screen Divider & Companion Pane */}
          {splitScreen && !isFullscreenWorkspace && (
            <>
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize split screen panes"
                onPointerDown={startSplitResize}
                className="hidden w-1.5 shrink-0 cursor-col-resize items-center justify-center transition hover:bg-amber-600/30 lg:flex"
                style={{ backgroundColor: 'var(--border-hairline)' }}
              />
              <div className="hidden min-w-0 flex-1 overflow-hidden lg:block">
                <SplitCompanionPane
                  companionTab={splitCompanionTab}
                  theme={prefs.theme}
                  stylusOnly={prefs.stylusOnly}
                  journalNotebook={dailyJournalNotebook}
                  pinnedApps={pinnedApps}
                  latestEdition={dailyFeed?.editions?.[0] || null}
                  geminiApiKey={geminiApiKey}
                  geminiModel={geminiModel}
                  browserBookmarks={browserBookmarks}
                  browserTabs={browserTabs}
                  activeBrowserTabId={activeBrowserTabId}
                  onChangeBrowserTabs={setBrowserTabs}
                  onChangeActiveBrowserTabId={setActiveBrowserTabId}
                  onNavigateNativeTab={navigateTab}
                  onOpenUrlInApp={handleOpenUrlInApp}
                  onChangeCompanionTab={setSplitCompanionTab}
                  onEnsureJournalNotebook={ensureDailyJournalNotebook}
                  onUpdateNotebook={handleUpdateNotebook}
                  onAddPinnedApp={handleAddPinnedApp}
                  onRemovePinnedApp={handleRemovePinnedApp}
                  onSaveGeminiKey={(k) => updatePrefs({ geminiApiKey: k })}
                  onSelectGeminiModel={(m) => updatePrefs({ geminiModel: m })}
                  onClipGeminiReply={handleClipGeminiReplyToNotebook}
                  onAddBookmark={handleAddBrowserBookmark}
                  onRemoveBookmark={handleRemoveBrowserBookmark}
                  onImportPdfAttachment={handleImportEmailPdfAttachment}
                  onRequestConfirm={setConfirmDialog}
                  onToast={showToast}
                  onClose={() => setSplitScreen(false)}
                />
              </div>
            </>
          )}
        </div>
      </main>

      {/* Mobile / Portrait Bottom Navigation Bar */}
      {!isFullscreenWorkspace && (
        <nav
          className="flex items-center justify-around overflow-x-auto border-t px-1 py-2 sm:hidden"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className="flex shrink-0 flex-col items-center gap-0.5 rounded-xl px-1.5 py-1 text-[9px] font-medium"
                style={{
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                <Icon className="h-4 w-4" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Fullscreen Reader/Notebook Floating Spotify Pill (when Spotify is playing in background) */}
      {isFullscreenWorkspace && spotifyMounted && !spotifyExpanded && (
        <button
          type="button"
          onClick={() => setSpotifyExpanded(true)}
          title="Open Spotify Player"
          className="fixed bottom-16 left-4 z-40 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-lg"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: prefs.theme === 'eink' ? '#000000' : '#1DB954',
            color: 'var(--text-primary)',
          }}
        >
          <Music2
            className="h-3.5 w-3.5"
            style={{ color: prefs.theme === 'eink' ? '#000000' : '#1DB954' }}
          />
          <span>Spotify</span>
        </button>
      )}

      {/* Persistent Spotify Music Player Dock (stays mounted when minimized so audio never stops) */}
      <SpotifyDock
        mounted={spotifyMounted}
        expanded={spotifyExpanded}
        theme={prefs.theme}
        activeEmbedUrl={activeSpotifyEmbedUrl}
        userItems={spotifyItems}
        onCollapse={() => setSpotifyExpanded(false)}
        onCloseCompletely={() => {
          setSpotifyExpanded(false);
          setSpotifyMounted(false);
        }}
        onSelectEmbedUrl={(url) => updatePrefs({ activeSpotifyEmbedUrl: url })}
        onAddSpotifyItem={handleAddSpotifyItem}
        onRemoveSpotifyItem={handleRemoveSpotifyItem}
        onToast={showToast}
      />

      {/* Global Minimizable Floating Scratchpad */}
      <QuickNoteModal
        open={showQuickNote}
        theme={prefs.theme}
        stylusOnly={prefs.stylusOnly}
        onClose={() => setShowQuickNote(false)}
        onSavePage={handleSaveQuickNotePage}
      />

      {/* Google Workspace Suite & Pinned Work Apps Launcher */}
      <WorkspaceLauncherModal
        open={showWorkspaceLauncher}
        theme={prefs.theme}
        pinnedApps={pinnedApps}
        onClose={() => setShowWorkspaceLauncher(false)}
        onAddPinnedApp={handleAddPinnedApp}
        onRemovePinnedApp={handleRemovePinnedApp}
        onOpenUrlInApp={handleOpenUrlInApp}
      />

      {/* Tablet OS Control Center */}
      <OsControlCenter
        open={showControlCenter}
        theme={prefs.theme}
        workMode={workMode}
        stylusOnly={prefs.stylusOnly}
        isFullscreen={isFullscreen}
        splitScreen={splitScreen}
        focusSecondsLeft={focusSecondsLeft}
        focusRunning={focusRunning}
        focusPresetMinutes={focusPresetMinutes}
        ambientSound={ambientSound}
        onClose={() => setShowControlCenter(false)}
        onSelectTheme={cycleTheme}
        onSelectWorkMode={handleSelectWorkMode}
        onToggleStylusOnly={() => updatePrefs({ stylusOnly: !prefs.stylusOnly })}
        onToggleFullscreen={toggleFullscreen}
        onToggleSplitScreen={() => setSplitScreen((v) => !v)}
        onSetFocusPreset={(mins) => {
          setFocusPresetMinutes(mins);
          setFocusSecondsLeft(mins * 60);
          setFocusRunning(false);
        }}
        onToggleFocusRunning={() => setFocusRunning((r) => !r)}
        onResetFocus={() => {
          setFocusRunning(false);
          setFocusSecondsLeft(focusPresetMinutes * 60);
        }}
        onSelectAmbient={handleSelectAmbient}
        onOpenWorkspaceLauncher={() => setShowWorkspaceLauncher(true)}
        onOpenTodaysPage={handleOpenTodaysPage}
        onBackupWorkspace={requestBackupWorkspaceToDrive}
      />

      {/* Global Ctrl+K Command & Search Palette */}
      <CommandSearchModal
        open={showCommandSearch}
        books={books}
        notebooks={notebooks}
        dailyFeed={dailyFeed}
        pinnedApps={pinnedApps}
        onClose={() => setShowCommandSearch(false)}
        onOpenBook={(book, pg) => void handleOpenBook(book, pg)}
        onOpenNotebook={(id, pgIdx) => handleOpenNotebookAtPage(id, pgIdx)}
        onOpenTodaysPage={handleOpenTodaysPage}
        onOpenDailyPaper={(editionId) => {
          if (editionId) setSelectedEditionId(editionId);
          navigateTab('papers');
        }}
        onOpenWorkspaceLauncher={() => setShowWorkspaceLauncher(true)}
        onOpenUrlInApp={handleOpenUrlInApp}
        onToggleSpotify={handleToggleSpotify}
        onSelectWorkMode={handleSelectWorkMode}
        onToggleSplitScreen={() => setSplitScreen((v) => !v)}
        onNavigate={navigateTab}
        onSelectTheme={cycleTheme}
        onToggleFullscreen={toggleFullscreen}
      />

      {/* Confirmation Dialog */}
      <ConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />

      {/* Toast feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-full border px-4 py-2 text-xs font-medium shadow-xl sm:bottom-6"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-contrast)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
