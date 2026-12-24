import React, { useEffect, useRef, useState } from 'react';
import {
  InkStroke,
  Notebook,
  PaperTemplate,
  StickyNote,
  ThemeMode,
  WritingTool,
} from '../types';
import { drawPaperTemplate } from '../services/pdfUtils';
import { InkLayer } from './InkLayer';
import { ChevronLeft, ChevronRight, FilePlus2, X } from 'lucide-react';

interface SplitNotebookPaneProps {
  notebook: Notebook;
  theme: ThemeMode;
  tool: WritingTool;
  inkColor: string;
  highlightColor: string;
  strokeSize: number;
  stylusOnly: boolean;
  onUpdateNotebook: (next: Notebook) => void;
  onClose: () => void;
}

const SPLIT_TEMPLATES: Array<{ id: PaperTemplate; label: string }> = [
  { id: 'lined', label: 'Lined' },
  { id: 'cornell', label: 'Cornell' },
  { id: 'dot-grid', label: 'Dot Grid' },
  { id: 'grid', label: 'Grid' },
  { id: 'blank', label: 'Blank' },
];

export const SplitNotebookPane: React.FC<SplitNotebookPaneProps> = ({
  notebook,
  theme,
  tool,
  inkColor,
  highlightColor,
  strokeSize,
  stylusOnly,
  onUpdateNotebook,
  onClose,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const bgRef = useRef<HTMLCanvasElement | null>(null);
  const [dims, setDims] = useState<{ width: number; height: number }>({ width: 420, height: 640 });
  const [undoStacks, setUndoStacks] = useState<Record<string, InkStroke[][]>>({});
  const [redoStacks, setRedoStacks] = useState<Record<string, InkStroke[][]>>({});

  const pageIndex = Math.min(notebook.currentPageIndex, notebook.pages.length - 1);
  const currentPage = notebook.pages[pageIndex] || notebook.pages[0];

  useEffect(() => {
    const measure = () => {
      const el = wrapRef.current;
      if (!el) return;
      const w = Math.max(260, Math.round(el.clientWidth - 24));
      const h = Math.round(w * 1.32);
      setDims({ width: w, height: h });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  useEffect(() => {
    const canvas = bgRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(dims.width * dpr);
    canvas.height = Math.round(dims.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPaperTemplate(
      ctx,
      dims.width,
      dims.height,
      currentPage.template,
      theme === 'eink' ? 'paper' : theme,
      { heading: currentPage.heading, clipping: currentPage.clipping }
    );
    ctx.restore();
  }, [currentPage.clipping, currentPage.heading, currentPage.template, dims.height, dims.width, theme]);

  const updateCurrentPage = (patch: Partial<typeof currentPage>) => {
    const pages = notebook.pages.map((p, i) => (i === pageIndex ? { ...p, ...patch } : p));
    onUpdateNotebook({ ...notebook, pages, updatedAt: Date.now() });
  };

  const handleStrokesChange = (next: InkStroke[], recordUndo = true) => {
    const pid = currentPage.id;
    if (recordUndo) {
      setUndoStacks((u) => ({ ...u, [pid]: [...(u[pid] || []).slice(-29), currentPage.strokes] }));
      setRedoStacks((r) => ({ ...r, [pid]: [] }));
    }
    updateCurrentPage({ strokes: next });
  };

  const handleUndo = () => {
    const pid = currentPage.id;
    const stack = undoStacks[pid] || [];
    if (!stack.length) return;
    const prev = stack[stack.length - 1];
    setUndoStacks((u) => ({ ...u, [pid]: stack.slice(0, -1) }));
    setRedoStacks((r) => ({ ...r, [pid]: [...(r[pid] || []), currentPage.strokes] }));
    handleStrokesChange(prev, false);
  };

  const handleRedo = () => {
    const pid = currentPage.id;
    const stack = redoStacks[pid] || [];
    if (!stack.length) return;
    const next = stack[stack.length - 1];
    setRedoStacks((r) => ({ ...r, [pid]: stack.slice(0, -1) }));
    setUndoStacks((u) => ({ ...u, [pid]: [...(u[pid] || []), currentPage.strokes] }));
    handleStrokesChange(next, false);
  };

  const addPage = () => {
    const nextPages = [
      ...notebook.pages,
      {
        id: `pg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        template: currentPage.template,
        strokes: [],
        notes: [],
      },
    ];
    onUpdateNotebook({
      ...notebook,
      pages: nextPages,
      currentPageIndex: nextPages.length - 1,
      updatedAt: Date.now(),
    });
  };

  return (
    <section
      className="flex h-full w-full flex-col border-t lg:w-[44%] lg:min-w-[360px] lg:border-t-0 lg:border-l"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-surface)',
      }}
    >
      {/* Split Notebook Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="min-w-0">
          <div className="truncate font-serif-scribe text-sm font-semibold">
            {notebook.title}
          </div>
          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            Reading Journal • Page {pageIndex + 1} of {notebook.pages.length}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            value={currentPage.template}
            onChange={(e) => updateCurrentPage({ template: e.target.value as PaperTemplate })}
            aria-label="Split notebook paper template"
            className="rounded-lg border px-2 py-1 text-[11px] font-medium outline-none"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
          >
            {SPLIT_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={addPage}
            title="Add notebook page"
            aria-label="Add notebook page"
            className="rounded-lg border p-1.5 hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <FilePlus2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close split notebook"
            aria-label="Close split notebook"
            className="rounded-lg p-1.5 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Ruled Canvas Stage */}
      <div ref={wrapRef} className="paper-surface flex-1 overflow-y-auto p-3">
        <div
          className="relative mx-auto overflow-hidden rounded-lg border"
          style={{
            width: `${dims.width}px`,
            height: `${dims.height}px`,
            borderColor: 'var(--border-hairline)',
            boxShadow: 'var(--shadow-book)',
          }}
        >
          <canvas ref={bgRef} className="block h-full w-full" />
          <InkLayer
            width={dims.width}
            height={dims.height}
            strokes={currentPage.strokes}
            notes={currentPage.notes}
            tool={tool}
            inkColor={inkColor}
            highlightColor={highlightColor}
            strokeSize={strokeSize}
            stylusOnly={stylusOnly}
            onStrokesChange={(next: InkStroke[]) => handleStrokesChange(next)}
            onNotesChange={(next: StickyNote[]) => updateCurrentPage({ notes: next })}
            onUndo={handleUndo}
            onRedo={handleRedo}
          />
        </div>
      </div>

      {/* Mini Page Footer */}
      <div
        className="flex items-center justify-between border-t px-3.5 py-2 text-xs"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <button
          type="button"
          disabled={pageIndex <= 0}
          onClick={() => onUpdateNotebook({ ...notebook, currentPageIndex: pageIndex - 1 })}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 disabled:opacity-35"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Prev</span>
        </button>

        <span style={{ color: 'var(--text-muted)' }}>
          {pageIndex + 1} / {notebook.pages.length}
        </span>

        <button
          type="button"
          onClick={() => {
            if (pageIndex < notebook.pages.length - 1) {
              onUpdateNotebook({ ...notebook, currentPageIndex: pageIndex + 1 });
            } else {
              addPage();
            }
          }}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <span>{pageIndex < notebook.pages.length - 1 ? 'Next' : 'New Page'}</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
};
