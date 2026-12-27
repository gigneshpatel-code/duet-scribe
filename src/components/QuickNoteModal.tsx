import React, { useEffect, useRef, useState } from 'react';
import { InkStroke, StickyNote, ThemeMode, WritingTool } from '../types';
import { drawPaperTemplate } from '../services/pdfUtils';
import { InkLayer } from './InkLayer';
import { Check, Eraser, Maximize2, Minimize2, PenLine, PenTool, Trash2, X } from 'lucide-react';

interface QuickNoteModalProps {
  open: boolean;
  theme: ThemeMode;
  stylusOnly: boolean;
  onClose: () => void;
  onSavePage: (strokes: InkStroke[], notes: StickyNote[], label: string) => void;
}

export const QuickNoteModal: React.FC<QuickNoteModalProps> = ({
  open,
  theme,
  stylusOnly,
  onClose,
  onSavePage,
}) => {
  const bgRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState({ width: 560, height: 380 });
  const [strokes, setStrokes] = useState<InkStroke[]>([]);
  const [undoStack, setUndoStack] = useState<InkStroke[][]>([]);
  const [redoStack, setRedoStack] = useState<InkStroke[][]>([]);
  const [notes, setNotes] = useState<StickyNote[]>([]);
  const [label, setLabel] = useState('');
  const [tool, setTool] = useState<WritingTool>('pen');
  const [minimized, setMinimized] = useState(false);

  // If user re-opens via Quick Note button while minimized, expand smoothly
  useEffect(() => {
    if (open) setMinimized(false);
  }, [open]);

  const handleStrokesChange = (next: InkStroke[], recordUndo = true) => {
    if (recordUndo) {
      setUndoStack((prev) => [...prev.slice(-24), strokes]);
      setRedoStack([]);
    }
    setStrokes(next);
  };

  const handleUndo = () => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, strokes]);
    handleStrokesChange(prev, false);
  };

  const handleRedo = () => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((u) => [...u, strokes]);
    handleStrokesChange(next, false);
  };

  useEffect(() => {
    if (!open || minimized) return;
    const measure = () => {
      const el = wrapRef.current;
      if (!el) return;
      setDims({ width: Math.max(260, Math.round(el.clientWidth)), height: 360 });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open, minimized]);

  useEffect(() => {
    if (!open || minimized) return;
    const canvas = bgRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(dims.width * dpr);
    canvas.height = Math.round(dims.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPaperTemplate(ctx, dims.width, dims.height, 'lined', theme === 'eink' ? 'paper' : theme);
    ctx.restore();
  }, [dims.height, dims.width, minimized, open, theme]);

  if (!open) return null;

  const handleSave = () => {
    onSavePage(strokes, notes, label.trim());
    setStrokes([]);
    setUndoStack([]);
    setRedoStack([]);
    setNotes([]);
    setLabel('');
    setMinimized(false);
    onClose();
  };

  // Persistent floating pill when minimized so you can switch Mail / Calendar / Library while keeping notes live
  if (minimized) {
    return (
      <div className="fixed right-4 bottom-16 z-40 sm:right-5 sm:bottom-5">
        <div
          className="flex items-center gap-2 rounded-full border py-2 pr-2 pl-3.5 shadow-2xl"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--accent-warm)',
            color: 'var(--text-primary)',
          }}
        >
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="inline-flex items-center gap-2 text-xs font-medium hover:underline"
          >
            <PenLine className="h-3.5 w-3.5" style={{ color: 'var(--accent-warm)' }} />
            <span className="max-w-[140px] truncate">
              {label.trim() || `Floating Pad${strokes.length > 0 ? ` (${strokes.length})` : ''}`}
            </span>
            <Maximize2 className="h-3 w-3 opacity-60" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close floating pad"
            className="rounded-full p-1 hover:bg-black/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      onClick={() => setMinimized(true)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Floating Quick Note scratchpad"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border p-5 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif-scribe text-xl font-semibold">Floating Scratchpad</h2>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Minimize to keep this pad floating as you switch apps · 2-finger tap to undo
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTool('pen')}
              className="rounded-lg border p-2"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: tool === 'pen' ? 'var(--accent)' : 'transparent',
                color: tool === 'pen' ? 'var(--accent-contrast)' : 'var(--text-primary)',
              }}
              aria-label="Pen"
            >
              <PenTool className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setTool('eraser')}
              className="rounded-lg border p-2"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: tool === 'eraser' ? 'var(--accent)' : 'transparent',
                color: tool === 'eraser' ? 'var(--accent-contrast)' : 'var(--text-primary)',
              }}
              aria-label="Eraser"
            >
              <Eraser className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleStrokesChange([])}
              className="rounded-lg border p-2 hover:bg-red-500/10"
              style={{ borderColor: 'var(--border-hairline)' }}
              aria-label="Clear scratchpad"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMinimized(true)}
              title="Minimize to floating bubble"
              aria-label="Minimize scratchpad"
              className="rounded-lg border p-2 hover:bg-black/5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <Minimize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 hover:bg-black/5"
              aria-label="Close quick note"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Optional note title or summary..."
          className="mt-3 w-full rounded-xl border px-3.5 py-2 text-xs outline-none"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-primary)',
          }}
        />

        <div
          ref={wrapRef}
          className="relative mt-3 w-full overflow-hidden rounded-xl border"
          style={{ height: `${dims.height}px`, borderColor: 'var(--border-hairline)' }}
        >
          <canvas ref={bgRef} className="block h-full w-full" />
          <InkLayer
            width={dims.width}
            height={dims.height}
            strokes={strokes}
            notes={notes}
            tool={tool}
            inkColor={theme === 'dark' ? '#EAE6DD' : '#1A1917'}
            highlightColor="#F5C84B"
            strokeSize={3.5}
            stylusOnly={stylusOnly}
            onStrokesChange={(next) => handleStrokesChange(next)}
            onNotesChange={setNotes}
            onUndo={handleUndo}
            onRedo={handleRedo}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Keep Floating</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border px-4 py-2 text-xs font-medium"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              Close
            </button>
            <button
              type="button"
              disabled={strokes.length === 0 && !label.trim()}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium disabled:opacity-45"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              <Check className="h-3.5 w-3.5" />
              <span>Save to Quick Scratchpad</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
