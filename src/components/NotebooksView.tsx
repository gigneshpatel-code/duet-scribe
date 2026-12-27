import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  InkStroke,
  Notebook,
  NotebookPage,
  PaperTemplate,
  StickyNote,
  ThemeMode,
  WritingTool,
} from '../types';
import {
  drawPaperTemplate,
  exportNotebookToPdf,
  triggerFileDownload,
} from '../services/pdfUtils';
import { InkLayer } from './InkLayer';
import { WritingToolbar } from './WritingToolbar';
import { NotebookThumb } from './NotebookThumb';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  CopyPlus,
  Download,
  ExternalLink,
  Feather,
  FilePlus2,
  FolderOpen,
  LayoutTemplate,
  NotebookPen,
  Plus,
  Trash2,
  X,
} from 'lucide-react';

const TEMPLATES: Array<{ id: PaperTemplate; name: string; desc: string }> = [
  { id: 'lined', name: 'College Ruled', desc: 'Classic writing lines with margin' },
  { id: 'wide-lined', name: 'Wide Ruled', desc: 'Generous spacing for relaxed handwriting' },
  { id: 'dot-grid', name: 'Dot Grid', desc: 'Bullet journals, diagrams & layouts' },
  { id: 'grid', name: 'Square Grid', desc: 'Engineering, math & wireframes' },
  { id: 'cornell', name: 'Cornell Notes', desc: 'Cues, detailed notes & summary' },
  { id: 'planner', name: 'Daily Planner', desc: 'Priorities checklist & schedule' },
  { id: 'daily-journal', name: 'Daily Journal', desc: 'Top 3 priorities, notes & evening reflection' },
  { id: 'blank', name: 'Blank Paper', desc: 'Open canvas for sketching' },
  { id: 'music', name: 'Music Staff', desc: 'Five-line staves for notation' },
];

const FOLDERS = ['All Notebooks', 'Quick Notes', 'Reading Journal', 'Work', 'Personal'];

const COVER_STYLES: Record<Notebook['coverTone'], { bg: string; stripe: string; text: string }> = {
  charcoal: { bg: '#262522', stripe: '#3A3833', text: '#F5F3EE' },
  linen: { bg: '#EAE3D2', stripe: '#D6CCBA', text: '#26231F' },
  sage: { bg: '#45594B', stripe: '#344539', text: '#F4F6F2' },
  terracotta: { bg: '#8C4B3B', stripe: '#70392C', text: '#FAF4F0' },
  slate: { bg: '#3B4A5B', stripe: '#2D3947', text: '#F2F5F8' },
};

interface NotebooksViewProps {
  notebooks: Notebook[];
  activeNotebookId: string | null;
  theme: ThemeMode;
  stylusOnly: boolean;
  toolbarSide: 'left' | 'right';
  onSelectNotebook: (id: string | null) => void;
  onOpenTodaysPage: () => void;
  onCreateNotebook: (nb: Notebook) => void;
  onUpdateNotebook: (nb: Notebook) => void;
  onDeleteNotebook: (nb: Notebook) => void;
  onToggleStylusOnly: () => void;
  onToggleToolbarSide: () => void;
  onSaveNotebookToDrive: (nb: Notebook, bytes: Uint8Array) => void;
  onOpenUrlInApp: (url: string, title?: string) => void;
  onToast: (msg: string) => void;
}

export const NotebooksView: React.FC<NotebooksViewProps> = ({
  notebooks,
  activeNotebookId,
  theme,
  stylusOnly,
  toolbarSide,
  onSelectNotebook,
  onOpenTodaysPage,
  onCreateNotebook,
  onUpdateNotebook,
  onDeleteNotebook,
  onToggleStylusOnly,
  onToggleToolbarSide,
  onSaveNotebookToDrive,
  onOpenUrlInApp,
  onToast,
}) => {
  const [selectedFolder, setSelectedFolder] = useState<string>('All Notebooks');
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState('');
  const [newFolder, setNewFolder] = useState('Quick Notes');
  const [newTemplate, setNewTemplate] = useState<PaperTemplate>('lined');
  const [newCoverTone, setNewCoverTone] = useState<Notebook['coverTone']>('charcoal');

  const activeNotebook = notebooks.find((n) => n.id === activeNotebookId) || null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim() || `Untitled Notebook`;
    const now = Date.now();
    const nb: Notebook = {
      id: `nb_${now}_${Math.random().toString(36).slice(2, 7)}`,
      title,
      folder: newFolder,
      coverTone: newCoverTone,
      pages: [
        {
          id: `pg_${now}`,
          template: newTemplate,
          strokes: [],
          notes: [],
        },
      ],
      currentPageIndex: 0,
      createdAt: now,
      updatedAt: now,
    };
    onCreateNotebook(nb);
    onSelectNotebook(nb.id);
    setNewTitle('');
    setShowCreateModal(false);
  };

  if (activeNotebook) {
    return (
      <NotebookEditor
        notebook={activeNotebook}
        theme={theme}
        stylusOnly={stylusOnly}
        toolbarSide={toolbarSide}
        onToggleStylusOnly={onToggleStylusOnly}
        onToggleToolbarSide={onToggleToolbarSide}
        onUpdateNotebook={onUpdateNotebook}
        onBack={() => onSelectNotebook(null)}
        onSaveToDrive={onSaveNotebookToDrive}
        onOpenUrlInApp={onOpenUrlInApp}
        onToast={onToast}
      />
    );
  }

  const visibleNotebooks =
    selectedFolder === 'All Notebooks'
      ? notebooks
      : notebooks.filter((n) => n.folder === selectedFolder);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div
        className="border-b px-5 py-4 sm:px-8"
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif-scribe text-2xl font-medium tracking-tight sm:text-3xl">
              Notebooks
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              Digital paper with templates, USI pen pressure &amp; PDF export
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenTodaysPage}
              className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition hover:bg-black/5"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            >
              <Feather className="h-4 w-4" style={{ color: 'var(--accent-warm)' }} />
              <span>Today&rsquo;s Page</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium shadow-sm transition hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              <Plus className="h-4 w-4" />
              <span>New Notebook</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {FOLDERS.map((folder) => {
            const active = selectedFolder === folder;
            return (
              <button
                key={folder}
                type="button"
                onClick={() => setSelectedFolder(folder)}
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                  color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                }}
              >
                {folder !== 'All Notebooks' && <FolderOpen className="h-3.5 w-3.5" />}
                <span>{folder}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8">
        {visibleNotebooks.length === 0 ? (
          <div
            className="mx-auto mt-10 max-w-md rounded-2xl border p-8 text-center"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <NotebookPen className="mx-auto h-10 w-10" style={{ color: 'var(--text-muted)' }} />
            <h2 className="font-serif-scribe mt-3 text-xl font-medium">No notebooks in this folder</h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
              Start a fresh notebook with lined, dot-grid, Cornell, or daily planner paper.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="mt-5 rounded-xl px-4 py-2 text-sm font-medium"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              Create Notebook
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {visibleNotebooks.map((nb) => {
              const cover = COVER_STYLES[nb.coverTone] || COVER_STYLES.charcoal;
              const tpl = TEMPLATES.find((t) => t.id === nb.pages[0]?.template)?.name || 'Lined';
              return (
                <div key={nb.id} className="group flex flex-col">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectNotebook(nb.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectNotebook(nb.id);
                      }
                    }}
                    className="relative flex aspect-[3/4] cursor-pointer flex-col justify-between overflow-hidden rounded-r-2xl rounded-l-[5px] p-4 transition-transform duration-200 group-hover:-translate-y-1"
                    style={{
                      backgroundColor: cover.bg,
                      backgroundImage:
                        'repeating-linear-gradient(45deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 4px)',
                      color: cover.text,
                      boxShadow: 'var(--shadow-book)',
                    }}
                  >
                    {/* Notebook cloth spine with subtle stitched crease */}
                    <div
                      className="pointer-events-none absolute inset-y-0 left-0 w-4 border-r border-black/15"
                      style={{ backgroundColor: cover.stripe }}
                    />
                    {/* Bookmark ribbon */}
                    <div
                      className="pointer-events-none absolute top-0 right-4 h-7 w-2.5 shadow-sm"
                      style={{
                        backgroundColor: nb.coverTone === 'terracotta' ? '#E5C998' : '#A94438',
                        clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)',
                      }}
                    />

                    <div className="pl-3.5">
                      <span className="text-[9px] font-semibold tracking-[0.18em] uppercase opacity-75">
                        {nb.folder}
                      </span>
                      <div className="font-serif-scribe mt-1 line-clamp-2 text-base font-semibold leading-snug">
                        {nb.title}
                      </div>
                    </div>

                    {/* Live Page 1 Handwritten Preview Window */}
                    <div className="ml-3.5 mt-2 flex-1 overflow-hidden rounded-md border border-black/20 bg-white/95 shadow-inner">
                      <NotebookThumb page={nb.pages[0]} />
                    </div>

                    <div className="mt-2 pl-3.5 text-[10px] opacity-80">
                      {nb.pages.length} {nb.pages.length === 1 ? 'page' : 'pages'} • {tpl}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteNotebook(nb);
                      }}
                      title="Delete notebook"
                      aria-label={`Delete ${nb.title}`}
                      className="absolute right-2.5 bottom-2.5 rounded-lg bg-black/45 p-1.5 text-white opacity-0 transition group-hover:opacity-100 hover:bg-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2 px-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Updated {new Date(nb.updatedAt).toLocaleDateString()}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Notebook Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setShowCreateModal(false)}
        >
          <form
            onSubmit={handleCreate}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border p-6 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif-scribe text-2xl font-medium">Create Notebook</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1.5 hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Notebook Title
                </label>
                <input
                  type="text"
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Reading Reflections, Meeting Notes..."
                  className="mt-1 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none"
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
                    Folder
                  </label>
                  <select
                    value={newFolder}
                    onChange={(e) => setNewFolder(e.target.value)}
                    className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {FOLDERS.filter((f) => f !== 'All Notebooks').map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Cover Binding
                  </label>
                  <div className="mt-2 flex items-center gap-2">
                    {(Object.keys(COVER_STYLES) as Array<Notebook['coverTone']>).map((tone) => (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => setNewCoverTone(tone)}
                        aria-label={`Cover ${tone}`}
                        className="h-7 w-7 rounded-full border-2 transition-transform hover:scale-110"
                        style={{
                          backgroundColor: COVER_STYLES[tone].bg,
                          borderColor:
                            newCoverTone === tone ? 'var(--accent-warm)' : 'var(--border-hairline)',
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Paper Template
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {TEMPLATES.map((tpl) => {
                    const selected = newTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setNewTemplate(tpl.id)}
                        className="rounded-xl border p-2.5 text-left transition"
                        style={{
                          borderColor: selected ? 'var(--accent-warm)' : 'var(--border-hairline)',
                          backgroundColor: selected ? 'var(--bg-subtle)' : 'var(--bg-surface)',
                        }}
                      >
                        <div className="text-xs font-semibold">{tpl.name}</div>
                        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {tpl.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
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
                Open Notebook
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

interface NotebookEditorProps {
  notebook: Notebook;
  theme: ThemeMode;
  stylusOnly: boolean;
  toolbarSide: 'left' | 'right';
  onToggleStylusOnly: () => void;
  onToggleToolbarSide: () => void;
  onUpdateNotebook: (nb: Notebook) => void;
  onBack: () => void;
  onSaveToDrive: (nb: Notebook, bytes: Uint8Array) => void;
  onOpenUrlInApp: (url: string, title?: string) => void;
  onToast: (msg: string) => void;
}

const NotebookEditor: React.FC<NotebookEditorProps> = ({
  notebook,
  theme,
  stylusOnly,
  toolbarSide,
  onToggleStylusOnly,
  onToggleToolbarSide,
  onUpdateNotebook,
  onBack,
  onSaveToDrive,
  onOpenUrlInApp,
  onToast,
}) => {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [pageSize, setPageSize] = useState<{ width: number; height: number }>({
    width: 720,
    height: 932,
  });

  const [tool, setTool] = useState<WritingTool>('pen');
  const [inkColor, setInkColor] = useState<string>(theme === 'dark' ? '#EAE6DD' : '#1A1917');
  const [highlightColor, setHighlightColor] = useState<string>('#F5C84B');
  const [strokeSize, setStrokeSize] = useState<number>(3.5);
  const [showTemplates, setShowTemplates] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [undoStacks, setUndoStacks] = useState<Record<string, InkStroke[][]>>({});
  const [redoStacks, setRedoStacks] = useState<Record<string, InkStroke[][]>>({});

  const nbRef = useRef(notebook);
  nbRef.current = notebook;

  const pageIndex = Math.min(notebook.currentPageIndex, notebook.pages.length - 1);
  const currentPage: NotebookPage = notebook.pages[pageIndex] || notebook.pages[0];

  // Auto-adapt default ink contrast if switching into/out of Dark Ink theme
  useEffect(() => {
    if (theme === 'dark' && inkColor === '#1A1917') {
      setInkColor('#EAE6DD');
    } else if (theme !== 'dark' && inkColor === '#EAE6DD') {
      setInkColor('#1A1917');
    }
  }, [theme, inkColor]);

  // Responsive letter-proportion paper sheet sized for Chromebook Duet 9 portrait & landscape
  useEffect(() => {
    const updateSize = () => {
      const availW = Math.min(820, Math.max(320, window.innerWidth - 96));
      const w = Math.round(availW);
      const h = Math.round(w * 1.294);
      setPageSize({ width: w, height: h });
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Draw crisp paper template on background canvas
  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.2);
    canvas.width = Math.round(pageSize.width * dpr);
    canvas.height = Math.round(pageSize.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPaperTemplate(ctx, pageSize.width, pageSize.height, currentPage.template, theme, {
      heading: currentPage.heading,
      clipping: currentPage.clipping,
    });
    ctx.restore();
  }, [currentPage.clipping, currentPage.heading, currentPage.template, pageSize.height, pageSize.width, theme]);

  const mutateCurrentPage = useCallback(
    (updater: (pg: NotebookPage) => NotebookPage) => {
      const nb = nbRef.current;
      const idx = Math.min(nb.currentPageIndex, nb.pages.length - 1);
      const pages = nb.pages.map((p, i) => (i === idx ? updater(p) : p));
      onUpdateNotebook({ ...nb, pages, updatedAt: Date.now() });
    },
    [onUpdateNotebook]
  );

  const handleStrokesChange = useCallback(
    (nextStrokes: InkStroke[], recordUndo = true) => {
      const pid = currentPage.id;
      if (recordUndo) {
        setUndoStacks((u) => ({
          ...u,
          [pid]: [...(u[pid] || []).slice(-29), currentPage.strokes],
        }));
        setRedoStacks((r) => ({ ...r, [pid]: [] }));
      }
      mutateCurrentPage((pg) => ({ ...pg, strokes: nextStrokes }));
    },
    [currentPage.id, currentPage.strokes, mutateCurrentPage]
  );

  const handleUndo = useCallback(() => {
    const pid = currentPage.id;
    const stack = undoStacks[pid] || [];
    if (!stack.length) return;
    const prevStrokes = stack[stack.length - 1];
    setUndoStacks((u) => ({ ...u, [pid]: stack.slice(0, -1) }));
    setRedoStacks((r) => ({ ...r, [pid]: [...(r[pid] || []), currentPage.strokes] }));
    handleStrokesChange(prevStrokes, false);
  }, [currentPage.id, currentPage.strokes, handleStrokesChange, undoStacks]);

  const handleRedo = useCallback(() => {
    const pid = currentPage.id;
    const stack = redoStacks[pid] || [];
    if (!stack.length) return;
    const nextStrokes = stack[stack.length - 1];
    setRedoStacks((r) => ({ ...r, [pid]: stack.slice(0, -1) }));
    setUndoStacks((u) => ({ ...u, [pid]: [...(u[pid] || []), currentPage.strokes] }));
    handleStrokesChange(nextStrokes, false);
  }, [currentPage.id, currentPage.strokes, handleStrokesChange, redoStacks]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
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
  }, [handleRedo, handleUndo]);

  const addPage = () => {
    const newPg: NotebookPage = {
      id: `pg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      template: currentPage.template,
      strokes: [],
      notes: [],
    };
    const nextPages = [...notebook.pages, newPg];
    onUpdateNotebook({
      ...notebook,
      pages: nextPages,
      currentPageIndex: nextPages.length - 1,
      updatedAt: Date.now(),
    });
    onToast(`Added page ${nextPages.length}`);
  };

  const duplicatePage = () => {
    const copy: NotebookPage = {
      id: `pg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      template: currentPage.template,
      strokes: currentPage.strokes.map((s) => ({ ...s, id: `${s.id}_c` })),
      notes: currentPage.notes.map((n) => ({ ...n, id: `${n.id}_c` })),
    };
    const nextPages = [
      ...notebook.pages.slice(0, pageIndex + 1),
      copy,
      ...notebook.pages.slice(pageIndex + 1),
    ];
    onUpdateNotebook({
      ...notebook,
      pages: nextPages,
      currentPageIndex: pageIndex + 1,
      updatedAt: Date.now(),
    });
    onToast('Duplicated current page');
  };

  const goPage = (idx: number) => {
    const clamped = Math.max(0, Math.min(notebook.pages.length - 1, idx));
    onUpdateNotebook({ ...notebook, currentPageIndex: clamped });
  };

  const handleDownloadPdf = async () => {
    setExporting(true);
    try {
      const bytes = await exportNotebookToPdf(notebook, theme);
      triggerFileDownload(bytes, `${notebook.title}.pdf`);
      onToast('Exported notebook as PDF.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleDriveExport = async () => {
    setExporting(true);
    try {
      const bytes = await exportNotebookToPdf(notebook, theme);
      onSaveToDrive(notebook, bytes);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not build notebook PDF.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {/* Notebook Top Bar */}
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
            <span className="hidden sm:inline">Notebooks</span>
          </button>
          <div className="h-5 w-px" style={{ backgroundColor: 'var(--border-hairline)' }} />
          <input
            type="text"
            value={notebook.title}
            onChange={(e) =>
              onUpdateNotebook({ ...notebook, title: e.target.value, updatedAt: Date.now() })
            }
            aria-label="Notebook title"
            className="font-serif-scribe min-w-[120px] max-w-[260px] truncate rounded-lg bg-transparent px-1.5 py-0.5 text-base font-medium outline-none focus:ring-1 sm:text-lg"
          />
        </div>

        <div className="relative flex items-center gap-1.5">
          {/* Paper template switcher */}
          <button
            type="button"
            onClick={() => setShowTemplates((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition hover:bg-black/5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: showTemplates ? 'var(--bg-subtle)' : 'transparent',
            }}
          >
            <LayoutTemplate className="h-4 w-4" />
            <span className="hidden md:inline">
              {TEMPLATES.find((t) => t.id === currentPage.template)?.name || 'Template'}
            </span>
          </button>

          <button
            type="button"
            onClick={duplicatePage}
            title="Duplicate page"
            aria-label="Duplicate page"
            className="rounded-xl border p-2 transition hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <CopyPlus className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={addPage}
            title="Add new page"
            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium transition hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <FilePlus2 className="h-4 w-4" />
            <span className="hidden sm:inline">Add Page</span>
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleDownloadPdf()}
            title="Download Notebook as PDF"
            aria-label="Download PDF"
            className="rounded-xl border p-2 transition hover:bg-black/5 disabled:opacity-50"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <Download className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleDriveExport()}
            title="Save Notebook PDF to Google Drive"
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
            }}
          >
            <CloudUpload className="h-4 w-4" />
            <span className="hidden md:inline">Save to Drive</span>
          </button>

          {showTemplates && (
            <div
              className="absolute top-12 right-0 z-40 w-64 rounded-2xl border p-2.5 shadow-2xl"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="px-2 py-1 text-[11px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                Page Paper Template
              </div>
              <div className="mt-1 space-y-1">
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      mutateCurrentPage((pg) => ({ ...pg, template: tpl.id }));
                      setShowTemplates(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition hover:bg-black/5"
                    style={{
                      backgroundColor:
                        currentPage.template === tpl.id ? 'var(--bg-subtle)' : 'transparent',
                    }}
                  >
                    <div>
                      <div className="font-medium">{tpl.name}</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {tpl.desc}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Paper Canvas Stage */}
      <div
        ref={stageRef}
        className="paper-surface relative flex-1 overflow-auto px-4 py-6 sm:px-14"
      >
        <div className="mx-auto flex min-h-full w-fit items-start justify-center pb-14">
          <div
            className="relative overflow-hidden rounded-lg border"
            style={{
              width: `${pageSize.width}px`,
              height: `${pageSize.height}px`,
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-book)',
            }}
          >
            <canvas ref={bgCanvasRef} className="block h-full w-full" />
            <InkLayer
              width={pageSize.width}
              height={pageSize.height}
              strokes={currentPage.strokes}
              notes={currentPage.notes}
              tool={tool}
              inkColor={inkColor}
              highlightColor={highlightColor}
              strokeSize={strokeSize}
              stylusOnly={stylusOnly}
              onStrokesChange={(next) => handleStrokesChange(next)}
              onNotesChange={(next: StickyNote[]) =>
                mutateCurrentPage((pg) => ({ ...pg, notes: next }))
              }
              onUndo={handleUndo}
              onRedo={handleRedo}
            />
          </div>
        </div>
      </div>

      {/* Floating Writing Toolbar */}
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
        canUndo={(undoStacks[currentPage.id] || []).length > 0}
        canRedo={(redoStacks[currentPage.id] || []).length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onClearPage={() => handleStrokesChange([])}
      />

      {/* Bottom Page Bar */}
      <footer
        className="z-20 flex items-center justify-between border-t px-4 py-2.5 sm:px-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <button
          type="button"
          disabled={pageIndex <= 0}
          onClick={() => goPage(pageIndex - 1)}
          className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition hover:bg-black/5 disabled:opacity-35"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Prev Page</span>
        </button>

        <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
          <span>
            Page {pageIndex + 1} of {notebook.pages.length}
          </span>
          {currentPage.heading && (
            <span className="hidden opacity-75 sm:inline">• {currentPage.heading}</span>
          )}
          {currentPage.clipping?.url && (
            <button
              type="button"
              onClick={() => onOpenUrlInApp(currentPage.clipping!.url!, currentPage.clipping!.title)}
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] hover:underline"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--accent-warm)' }}
            >
              <span>Original Story</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </button>
          )}
          {stylusOnly && (
            <span
              className="rounded-full px-2 py-0.5 text-[10px]"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--accent-warm)' }}
            >
              Palm Rejection ON
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            if (pageIndex < notebook.pages.length - 1) goPage(pageIndex + 1);
            else addPage();
          }}
          className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition hover:bg-black/5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <span>{pageIndex < notebook.pages.length - 1 ? 'Next Page' : 'New Page'}</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </footer>
    </div>
  );
};
