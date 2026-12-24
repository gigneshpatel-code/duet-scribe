import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  InkStroke,
  Notebook,
  PdfBook,
  StickyNote,
  ThemeMode,
  WritingTool,
} from '../types';
import {
  exportAnnotatedPdf,
  pdfjsLib,
  triggerFileDownload,
} from '../services/pdfUtils';
import { InkLayer } from './InkLayer';
import { WritingToolbar } from './WritingToolbar';
import { SplitNotebookPane } from './SplitNotebookPane';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Columns2,
  Copy,
  Download,
  FilePlus2,
  Highlighter,
  Loader2,
  NotebookTabs,
  SplitSquareHorizontal,
  Square,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface PdfReaderViewProps {
  book: PdfBook;
  pdfBytes: ArrayBuffer;
  linkedNotebook: Notebook | null;
  theme: ThemeMode;
  stylusOnly: boolean;
  toolbarSide: 'left' | 'right';
  onEnsureBookNotebook: (book: PdfBook) => Notebook;
  onUpdateNotebook: (next: Notebook) => void;
  onToggleStylusOnly: () => void;
  onToggleToolbarSide: () => void;
  onUpdateBook: (next: PdfBook) => void;
  onBack: () => void;
  onSaveToDrive: (filename: string, bytes: Uint8Array) => void;
  onToast: (msg: string) => void;
}

interface PageSurfaceProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  theme: ThemeMode;
  strokes: InkStroke[];
  notes: StickyNote[];
  tool: WritingTool;
  inkColor: string;
  highlightColor: string;
  strokeSize: number;
  stylusOnly: boolean;
  onStrokesChange: (next: InkStroke[]) => void;
  onNotesChange: (next: StickyNote[]) => void;
  onUndo: () => void;
  onRedo: () => void;
}

const PdfPageSurface: React.FC<PageSurfaceProps> = ({
  pdfDoc,
  pageNumber,
  zoom,
  theme,
  strokes,
  notes,
  tool,
  inkColor,
  highlightColor,
  strokeSize,
  stylusOnly,
  onStrokesChange,
  onNotesChange,
  onUndo,
  onRedo,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dims, setDims] = useState<{ width: number; height: number }>({
    width: 640,
    height: 840,
  });
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    const renderPage = async () => {
      setRendering(true);
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const targetDisplayWidth = Math.min(760, Math.max(320, window.innerWidth - 96)) * zoom;
        const displayScale = targetDisplayWidth / baseViewport.width;
        const cssViewport = page.getViewport({ scale: displayScale });

        const w = Math.round(cssViewport.width);
        const h = Math.round(cssViewport.height);
        setDims({ width: w, height: h });

        const dpr = Math.min(window.devicePixelRatio || 1, 2.2);
        const renderViewport = page.getViewport({ scale: displayScale * dpr });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        canvas.width = Math.round(renderViewport.width);
        canvas.height = Math.round(renderViewport.height);

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({ canvasContext: ctx, viewport: renderViewport });
        renderTask = task;
        await task.promise;
      } catch (err) {
        if (!cancelled && !(err instanceof Error && err.name === 'RenderingCancelledException')) {
          console.error('PDF page render error:', err);
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, zoom]);

  const pdfFilter =
    theme === 'sepia'
      ? 'sepia(0.24) brightness(0.97) contrast(0.98)'
      : theme === 'dark'
        ? 'invert(0.89) hue-rotate(180deg) contrast(0.94)'
        : 'none';

  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-md border transition-shadow"
      style={{
        width: `${dims.width}px`,
        height: `${dims.height}px`,
        borderColor: 'var(--border-hairline)',
        boxShadow: 'var(--shadow-book)',
        backgroundColor: theme === 'dark' ? '#1E1D1A' : '#FFFFFF',
      }}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        style={{ filter: pdfFilter }}
      />
      {rendering && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/5">
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: 'var(--text-muted)' }} />
        </div>
      )}
      <InkLayer
        width={dims.width}
        height={dims.height}
        strokes={strokes}
        notes={notes}
        tool={tool}
        inkColor={inkColor}
        highlightColor={highlightColor}
        strokeSize={strokeSize}
        stylusOnly={stylusOnly}
        onStrokesChange={onStrokesChange}
        onNotesChange={onNotesChange}
        onUndo={onUndo}
        onRedo={onRedo}
      />
      <div
        className="pointer-events-none absolute right-2.5 bottom-2 rounded-full px-2 py-0.5 text-[10px] font-medium"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 84%, transparent)',
          color: 'var(--text-muted)',
        }}
      >
        {pageNumber}
      </div>
    </div>
  );
};

export const PdfReaderView: React.FC<PdfReaderViewProps> = ({
  book,
  pdfBytes,
  linkedNotebook,
  theme,
  stylusOnly,
  toolbarSide,
  onEnsureBookNotebook,
  onUpdateNotebook,
  onToggleStylusOnly,
  onToggleToolbarSide,
  onUpdateBook,
  onBack,
  onSaveToDrive,
  onToast,
}) => {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(book.currentPage || 1);
  const [spreadMode, setSpreadMode] = useState<boolean>(false);
  const [splitNotes, setSplitNotes] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [showDrawer, setShowDrawer] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);

  const [tool, setTool] = useState<WritingTool>('pen');
  const [inkColor, setInkColor] = useState<string>('#1A1917');
  const [highlightColor, setHighlightColor] = useState<string>('#F5C84B');
  const [strokeSize, setStrokeSize] = useState<number>(3.5);

  const [undoStacks, setUndoStacks] = useState<Record<number, InkStroke[][]>>({});
  const [redoStacks, setRedoStacks] = useState<Record<number, InkStroke[][]>>({});

  const bookRef = useRef(book);
  bookRef.current = book;

  useEffect(() => {
    let active = true;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;
    setLoadError(null);

    pdfjsLib
      .getDocument({ data: pdfBytes.slice(0) })
      .promise.then((doc) => {
        if (!active) {
          void doc.destroy();
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to open PDF document.');
      });

    return () => {
      active = false;
      void loadedDoc?.destroy();
    };
  }, [pdfBytes]);

  const totalPages = pdfDoc?.numPages || book.pageCount || 1;
  const step = spreadMode ? 2 : 1;

  const goToPage = useCallback(
    (page: number) => {
      const clamped = Math.max(1, Math.min(totalPages, page));
      setCurrentPage(clamped);
      onUpdateBook({
        ...bookRef.current,
        currentPage: clamped,
        lastOpenedAt: Date.now(),
        updatedAt: Date.now(),
      });
    },
    [onUpdateBook, totalPages]
  );

  const updatePageStrokes = useCallback(
    (pageNum: number, nextStrokes: InkStroke[], recordUndo = true) => {
      const b = bookRef.current;
      const existing = b.annotations[pageNum] || { strokes: [], notes: [] };
      if (recordUndo) {
        setUndoStacks((prev) => ({
          ...prev,
          [pageNum]: [...(prev[pageNum] || []).slice(-29), existing.strokes],
        }));
        setRedoStacks((prev) => ({ ...prev, [pageNum]: [] }));
      }
      onUpdateBook({
        ...b,
        updatedAt: Date.now(),
        annotations: {
          ...b.annotations,
          [pageNum]: { ...existing, strokes: nextStrokes },
        },
      });
    },
    [onUpdateBook]
  );

  const updatePageNotes = useCallback(
    (pageNum: number, nextNotes: StickyNote[]) => {
      const b = bookRef.current;
      const existing = b.annotations[pageNum] || { strokes: [], notes: [] };
      onUpdateBook({
        ...b,
        updatedAt: Date.now(),
        annotations: {
          ...b.annotations,
          [pageNum]: { ...existing, notes: nextNotes },
        },
      });
    },
    [onUpdateBook]
  );

  const handleUndoForPage = useCallback(
    (pageNum: number) => {
      const stack = undoStacks[pageNum] || [];
      if (stack.length === 0) return;
      const prevStrokes = stack[stack.length - 1];
      const currentStrokes = bookRef.current.annotations[pageNum]?.strokes || [];
      setUndoStacks((u) => ({ ...u, [pageNum]: stack.slice(0, -1) }));
      setRedoStacks((r) => ({
        ...r,
        [pageNum]: [...(r[pageNum] || []), currentStrokes],
      }));
      updatePageStrokes(pageNum, prevStrokes, false);
    },
    [undoStacks, updatePageStrokes]
  );

  const handleRedoForPage = useCallback(
    (pageNum: number) => {
      const stack = redoStacks[pageNum] || [];
      if (stack.length === 0) return;
      const nextStrokes = stack[stack.length - 1];
      const currentStrokes = bookRef.current.annotations[pageNum]?.strokes || [];
      setRedoStacks((r) => ({ ...r, [pageNum]: stack.slice(0, -1) }));
      setUndoStacks((u) => ({
        ...u,
        [pageNum]: [...(u[pageNum] || []), currentStrokes],
      }));
      updatePageStrokes(pageNum, nextStrokes, false);
    },
    [redoStacks, updatePageStrokes]
  );

  const handleUndo = useCallback(() => handleUndoForPage(currentPage), [currentPage, handleUndoForPage]);
  const handleRedo = useCallback(() => handleRedoForPage(currentPage), [currentPage, handleRedoForPage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goToPage(currentPage + step);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goToPage(currentPage - step);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPage, goToPage, handleRedo, handleUndo, step]);

  const isBookmarked = book.bookmarks.includes(currentPage);

  const toggleBookmark = () => {
    const next = isBookmarked
      ? book.bookmarks.filter((p) => p !== currentPage)
      : [...book.bookmarks, currentPage].sort((a, b) => a - b);
    onUpdateBook({ ...book, bookmarks: next, updatedAt: Date.now() });
    onToast(isBookmarked ? `Removed bookmark on page ${currentPage}` : `Bookmarked page ${currentPage}`);
  };

  const handleDownloadAnnotated = async () => {
    setExporting(true);
    try {
      const bytes = await exportAnnotatedPdf(pdfBytes, book);
      triggerFileDownload(bytes, `${book.title} (Annotated).pdf`);
      onToast('Downloaded annotated PDF to your device.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to export annotated PDF.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportDrive = async () => {
    setExporting(true);
    try {
      const bytes = await exportAnnotatedPdf(pdfBytes, book);
      onSaveToDrive(`${book.title} (Annotated).pdf`, bytes);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to prepare annotated PDF.');
    } finally {
      setExporting(false);
    }
  };

  const visiblePages =
    spreadMode && currentPage + 1 <= totalPages
      ? [currentPage, currentPage + 1]
      : [currentPage];

  const allStickyNotes = Object.entries(book.annotations || {})
    .flatMap(([pg, ann]) =>
      (ann.notes || []).map((n) => ({ page: Number(pg), note: n }))
    )
    .sort((a, b) => a.page - b.page);

  const annotatedPagesInfo = Object.entries(book.annotations || {})
    .map(([pg, ann]) => {
      const highlights = (ann.strokes || []).filter((s) => s.tool === 'highlighter').length;
      const penMarks = (ann.strokes || []).filter((s) => s.tool !== 'highlighter').length;
      const noteCount = (ann.notes || []).length;
      return { page: Number(pg), highlights, penMarks, noteCount };
    })
    .filter((p) => p.highlights > 0 || p.penMarks > 0 || p.noteCount > 0)
    .sort((a, b) => a.page - b.page);

  const buildHighlightsDigestText = (): string => {
    const lines: string[] = [];
    if (book.bookmarks.length > 0) {
      lines.push(`Bookmarked Pages: ${book.bookmarks.map((p) => `p. ${p}`).join(', ')}`);
      lines.push('');
    }
    if (allStickyNotes.length > 0) {
      allStickyNotes.forEach(({ page, note }) => {
        if (note.text.trim()) {
          lines.push(`• Page ${page}: ${note.text.trim()}`);
        }
      });
    }
    if (annotatedPagesInfo.length > 0 && lines.length === 0) {
      lines.push(
        `Highlighted & annotated pages: ${annotatedPagesInfo.map((p) => `p. ${p.page}`).join(', ')}`
      );
    }
    return lines.join('\n') || 'No sticky notes or bookmarks recorded yet.';
  };

  const handleCopyHighlightsMarkdown = async () => {
    const md = [
      `# ${book.title} — Reading Highlights`,
      book.author ? `*${book.author}*` : '',
      '',
      buildHighlightsDigestText(),
    ]
      .filter((l, i) => i !== 1 || l !== '')
      .join('\n');
    try {
      await navigator.clipboard.writeText(md);
      onToast('Copied highlights digest as Markdown.');
    } catch {
      onToast('Could not copy to clipboard.');
    }
  };

  const handleExportDigestToNotebook = () => {
    const nb = linkedNotebook || onEnsureBookNotebook(book);
    const now = Date.now();
    const digestPage = {
      id: `pg_digest_${now}`,
      template: 'lined' as const,
      heading: `Highlights — ${book.title}`,
      clipping: {
        title: `${book.title} — Highlights Digest`,
        source: 'READING HIGHLIGHTS',
        subtitle: `${allStickyNotes.length} notes · ${book.bookmarks.length} bookmarks · ${annotatedPagesInfo.length} annotated pages`,
        body: buildHighlightsDigestText(),
        accent: 'amber' as const,
      },
      strokes: [],
      notes: [],
    };
    const nextPages = [...nb.pages, digestPage];
    onUpdateNotebook({
      ...nb,
      pages: nextPages,
      currentPageIndex: nextPages.length - 1,
      updatedAt: now,
    });
    setSpreadMode(false);
    setSplitNotes(true);
    setShowDrawer(false);
    onToast(`Exported highlights digest into "${nb.title}".`);
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {/* Reader Top Bar */}
      <header
        className="z-20 flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2.5 sm:px-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-medium transition hover:bg-black/5"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Library</span>
          </button>
          <div className="h-5 w-px" style={{ backgroundColor: 'var(--border-hairline)' }} />
          <div className="min-w-0">
            <h1 className="font-serif-scribe truncate text-base font-medium sm:text-lg">
              {book.title}
            </h1>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Page {currentPage} of {totalPages}
              {stylusOnly ? ' • Palm Rejection ON' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5">
          {/* Zoom controls */}
          <div
            className="hidden items-center rounded-xl border p-0.5 sm:flex"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
              aria-label="Zoom out"
              className="rounded-lg p-1.5 hover:bg-black/5"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="px-2 text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoom in"
              className="rounded-lg p-1.5 hover:bg-black/5"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>

          {/* Single / Two-page spread */}
          <button
            type="button"
            onClick={() => setSpreadMode((s) => !s)}
            title={spreadMode ? 'Single page view' : 'Two-page spread (landscape)'}
            aria-label="Toggle two-page spread"
            className="rounded-xl border p-2 transition hover:bg-black/5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: spreadMode ? 'var(--bg-subtle)' : 'transparent',
            }}
          >
            {spreadMode ? <Square className="h-4 w-4" /> : <Columns2 className="h-4 w-4" />}
          </button>

          {/* Bookmark toggle */}
          <button
            type="button"
            onClick={toggleBookmark}
            title={isBookmarked ? 'Remove bookmark' : 'Bookmark page'}
            aria-label="Bookmark current page"
            className="rounded-xl border p-2 transition hover:bg-black/5"
            style={{
              borderColor: 'var(--border-hairline)',
              color: isBookmarked ? 'var(--accent-warm)' : 'var(--text-primary)',
            }}
          >
            <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
          </button>

          {/* Side-by-Side Split Notebook toggle */}
          <button
            type="button"
            onClick={() => {
              if (!splitNotes && !linkedNotebook) {
                onEnsureBookNotebook(book);
              }
              setSplitNotes((v) => {
                const next = !v;
                if (next) setSpreadMode(false);
                return next;
              });
            }}
            title="Read side-by-side with a linked notebook"
            aria-label="Toggle split notebook view"
            className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition hover:bg-black/5"
            style={{
              borderColor: splitNotes ? 'var(--accent-warm)' : 'var(--border-hairline)',
              backgroundColor: splitNotes ? 'var(--bg-subtle)' : 'transparent',
            }}
          >
            <SplitSquareHorizontal className="h-4 w-4" />
            <span className="hidden lg:inline">Split Notes</span>
          </button>

          {/* Highlights, Notes & Bookmarks Drawer */}
          <button
            type="button"
            onClick={() => setShowDrawer((d) => !d)}
            title="Highlights, Notes & Bookmarks"
            aria-label="Open highlights, notes and bookmarks"
            className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition hover:bg-black/5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: showDrawer ? 'var(--bg-subtle)' : 'transparent',
            }}
          >
            <NotebookTabs className="h-4 w-4" />
            <span className="hidden md:inline">Highlights</span>
          </button>

          {/* Download annotated PDF */}
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleDownloadAnnotated()}
            title="Download Annotated PDF"
            aria-label="Download annotated PDF"
            className="rounded-xl border p-2 transition hover:bg-black/5 disabled:opacity-50"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <Download className="h-4 w-4" />
          </button>

          {/* Save to Google Drive */}
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportDrive()}
            title="Save Annotated PDF to Google Drive"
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

      {/* Main Reading Stage (with optional Side-by-Side Split Notebook) */}
      <div className="relative flex flex-1 flex-col overflow-hidden lg:flex-row">
        <div className="paper-surface relative flex-1 overflow-auto px-4 py-6 sm:px-10">
          {loadError ? (
            <div
              role="alert"
              className="mx-auto mt-12 max-w-md rounded-2xl border p-6 text-center"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <BookOpen className="mx-auto h-8 w-8 text-red-600" />
              <p className="mt-3 text-sm font-medium">{loadError}</p>
            </div>
          ) : !pdfDoc ? (
            <div className="flex h-full items-center justify-center">
              <div className="flex items-center gap-2.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Opening book...</span>
              </div>
            </div>
          ) : (
            <div className="mx-auto flex min-h-full w-fit items-center justify-center gap-4 pb-16">
              {visiblePages.map((pg) => {
                const ann = book.annotations[pg] || { strokes: [], notes: [] };
                return (
                  <PdfPageSurface
                    key={`${book.id}-${pg}`}
                    pdfDoc={pdfDoc}
                    pageNumber={pg}
                    zoom={splitNotes ? Math.min(zoom, 0.72) : spreadMode ? Math.min(zoom, 0.72) : zoom}
                    theme={theme}
                    strokes={ann.strokes}
                    notes={ann.notes}
                    tool={tool}
                    inkColor={inkColor}
                    highlightColor={highlightColor}
                    strokeSize={strokeSize}
                    stylusOnly={stylusOnly}
                    onStrokesChange={(next) => updatePageStrokes(pg, next)}
                    onNotesChange={(next) => updatePageNotes(pg, next)}
                    onUndo={() => handleUndoForPage(pg)}
                    onRedo={() => handleRedoForPage(pg)}
                  />
                );
              })}
            </div>
          )}
        </div>

        {splitNotes && linkedNotebook && (
          <SplitNotebookPane
            notebook={linkedNotebook}
            theme={theme}
            tool={tool}
            inkColor={inkColor}
            highlightColor={highlightColor}
            strokeSize={strokeSize}
            stylusOnly={stylusOnly}
            onUpdateNotebook={onUpdateNotebook}
            onClose={() => setSplitNotes(false)}
          />
        )}
      </div>

      {/* Floating Kindle Scribe Writing Toolbar */}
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
        canUndo={(undoStacks[currentPage] || []).length > 0}
        canRedo={(redoStacks[currentPage] || []).length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onClearPage={() => updatePageStrokes(currentPage, [])}
      />

      {/* Bottom Page Navigation Bar */}
      <footer
        className="z-20 flex items-center justify-between gap-4 border-t px-4 py-2.5 sm:px-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => goToPage(currentPage - step)}
          className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition hover:bg-black/5 disabled:opacity-35"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Prev</span>
        </button>

        <div className="flex flex-1 items-center gap-3">
          <input
            type="range"
            min={1}
            max={totalPages}
            value={currentPage}
            onChange={(e) => goToPage(Number(e.target.value))}
            aria-label="Jump to page"
            className="h-1.5 flex-1 cursor-pointer accent-amber-700"
          />
          <span
            className="w-20 text-right text-xs font-medium tabular-nums"
            style={{ color: 'var(--text-secondary)' }}
          >
            {currentPage} / {totalPages}
          </span>
        </div>

        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => goToPage(currentPage + step)}
          className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition hover:bg-black/5 disabled:opacity-35"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <span>Next</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </footer>

      {/* Highlights, Margin Notes & Bookmarks Drawer */}
      {showDrawer && (
        <aside
          className="fixed top-14 right-0 bottom-12 z-30 flex w-80 max-w-[90vw] flex-col border-l shadow-2xl"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div
            className="flex items-center justify-between border-b px-4 py-3"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div>
              <h2 className="font-serif-scribe text-lg font-medium leading-none">
                Highlights &amp; Notes
              </h2>
              <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {allStickyNotes.length} notes · {book.bookmarks.length} bookmarks
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDrawer(false)}
              aria-label="Close drawer"
              className="rounded-lg p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            <div>
              <h3 className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                Bookmarks ({book.bookmarks.length})
              </h3>
              {book.bookmarks.length === 0 ? (
                <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Tap the bookmark icon on any page to save your place.
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {book.bookmarks.map((pg) => (
                    <button
                      key={pg}
                      type="button"
                      onClick={() => goToPage(pg)}
                      className="rounded-lg border px-2.5 py-1 text-xs font-medium transition hover:opacity-80"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: pg === currentPage ? 'var(--accent)' : 'var(--bg-surface)',
                        color: pg === currentPage ? 'var(--accent-contrast)' : 'var(--text-primary)',
                      }}
                    >
                      Page {pg}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                Sticky Notes ({allStickyNotes.length})
              </h3>
              {allStickyNotes.length === 0 ? (
                <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Choose the Sticky Note tool and tap any margin to attach a typed note.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {allStickyNotes.map(({ page, note }) => {
                    const dotColor =
                      note.color === 'sage'
                        ? '#4F8A56'
                        : note.color === 'sky'
                          ? '#3E7BB8'
                          : note.color === 'rose'
                            ? '#B85160'
                            : '#C6922B';
                    return (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => goToPage(page)}
                        className="block w-full rounded-xl border p-3 text-left transition hover:opacity-85"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          backgroundColor: 'var(--bg-surface)',
                        }}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--accent-warm)' }}>
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: dotColor }}
                          />
                          <span>Page {page}</span>
                        </div>
                        <p className="mt-1 line-clamp-3 text-xs leading-relaxed">
                          {note.text || '(Empty note)'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                Highlighted &amp; Marked Pages ({annotatedPagesInfo.length})
              </h3>
              {annotatedPagesInfo.length === 0 ? (
                <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  No handwritten ink or highlights on this book yet.
                </p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {annotatedPagesInfo.map((info) => (
                    <button
                      key={info.page}
                      type="button"
                      onClick={() => goToPage(info.page)}
                      className="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs transition hover:bg-black/5"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <span className="font-medium">Page {info.page}</span>
                      <span className="inline-flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {info.highlights > 0 && (
                          <span className="inline-flex items-center gap-0.5">
                            <Highlighter className="h-3 w-3 text-amber-600" />
                            {info.highlights}
                          </span>
                        )}
                        {info.penMarks > 0 && <span>{info.penMarks} ink</span>}
                        {info.noteCount > 0 && <span>{info.noteCount} notes</span>}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Export Highlights Footer */}
          <div
            className="flex items-center gap-2 border-t p-3"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <button
              type="button"
              onClick={handleExportDigestToNotebook}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>Export to Notebook</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyHighlightsMarkdown()}
              title="Copy Highlights as Markdown"
              aria-label="Copy highlights as Markdown"
              className="inline-flex items-center justify-center rounded-xl border p-2 transition hover:bg-black/5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </aside>
      )}
    </div>
  );
};
