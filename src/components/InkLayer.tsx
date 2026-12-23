import React, { useEffect, useRef, useState } from 'react';
import { InkStroke, StickyNote, StickyNoteColor, StrokePoint, WritingTool } from '../types';
import { drawInkStrokes } from '../services/pdfUtils';
import { StickyNote as StickyNoteIcon, Trash2, X } from 'lucide-react';

interface InkLayerProps {
  width: number;
  height: number;
  strokes: InkStroke[];
  notes: StickyNote[];
  tool: WritingTool;
  inkColor: string;
  highlightColor: string;
  strokeSize: number;
  stylusOnly: boolean;
  onStrokesChange: (next: InkStroke[]) => void;
  onNotesChange: (next: StickyNote[]) => void;
}

const NOTE_STYLES: Record<StickyNoteColor, { bg: string; border: string; pin: string }> = {
  amber: { bg: '#FDF3CC', border: '#D4B86A', pin: '#C6922B' },
  sage: { bg: '#E3F2E4', border: '#93BE97', pin: '#4F8A56' },
  sky: { bg: '#E1EFFD', border: '#8EB8E5', pin: '#3E7BB8' },
  rose: { bg: '#FDE5E8', border: '#DE9AA3', pin: '#B85160' },
};

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return (px - ax) ** 2 + (py - ay) ** 2;
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) ** 2 + (py - cy) ** 2;
}

export const InkLayer: React.FC<InkLayerProps> = ({
  width,
  height,
  strokes,
  notes,
  tool,
  inkColor,
  highlightColor,
  strokeSize,
  stylusOnly,
  onStrokesChange,
  onNotesChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<InkStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const isErasingRef = useRef(false);
  const strokesRef = useRef<InkStroke[]>(strokes);
  strokesRef.current = strokes;

  const [openNoteId, setOpenNoteId] = useState<string | null>(null);

  const redraw = (liveStroke?: InkStroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const list = liveStroke ? [...strokesRef.current, liveStroke] : strokesRef.current;
    drawInkStrokes(ctx, list, width, height);
    ctx.restore();
  };

  useEffect(() => {
    redraw(activeStrokeRef.current);
  }, [strokes, width, height]);

  const toNormPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    // Chromebook USI styluses send e.pressure in 0..1; mouse/touch often sends 0.5 or 0
    let p = e.pointerType === 'pen' ? e.pressure : 0.52;
    if (!Number.isFinite(p) || p <= 0) p = 0.5;
    return { x, y, p: Math.max(0.12, Math.min(1, p)) };
  };

  const eraseAt = (pt: StrokePoint) => {
    const threshold = 0.022;
    const threshSq = threshold * threshold;
    const prev = strokesRef.current;
    const filtered = prev.filter((s) => {
      if (s.points.length === 1) {
        const dx = s.points[0].x - pt.x;
        const dy = s.points[0].y - pt.y;
        return dx * dx + dy * dy > threshSq;
      }
      for (let i = 1; i < s.points.length; i++) {
        const dSq = pointToSegmentDistSq(
          pt.x,
          pt.y,
          s.points[i - 1].x,
          s.points[i - 1].y,
          s.points[i].x,
          s.points[i].y
        );
        if (dSq <= threshSq) return false;
      }
      return true;
    });
    if (filtered.length !== prev.length) {
      strokesRef.current = filtered;
      onStrokesChange(filtered);
      redraw();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'hand') return;
    // Palm rejection: when Stylus-Only is enabled, ignore finger touches so touch scrolls/pans naturally
    if (stylusOnly && e.pointerType === 'touch') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const pt = toNormPoint(e);

    if (tool === 'note') {
      e.preventDefault();
      const newNote: StickyNote = {
        id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        x: Math.min(0.86, Math.max(0.05, pt.x)),
        y: Math.min(0.88, Math.max(0.05, pt.y)),
        text: '',
        color: 'amber',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      onNotesChange([...notes, newNote]);
      setOpenNoteId(newNote.id);
      return;
    }

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;

    if (tool === 'eraser') {
      isErasingRef.current = true;
      eraseAt(pt);
      return;
    }

    const newStroke: InkStroke = {
      id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      tool,
      color: tool === 'highlighter' ? highlightColor : inkColor,
      size: strokeSize,
      points: [pt],
    };
    activeStrokeRef.current = newStroke;
    redraw(newStroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();

    const nativeEvents =
      typeof e.nativeEvent.getCoalescedEvents === 'function'
        ? e.nativeEvent.getCoalescedEvents()
        : [e.nativeEvent];

    const rect = e.currentTarget.getBoundingClientRect();

    if (isErasingRef.current) {
      eraseAt(toNormPoint(e));
      return;
    }

    const active = activeStrokeRef.current;
    if (!active) return;

    for (const ev of nativeEvents) {
      const x = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
      let p = ev.pointerType === 'pen' ? ev.pressure : 0.52;
      if (!Number.isFinite(p) || p <= 0) p = 0.5;
      const last = active.points[active.points.length - 1];
      const dx = x - last.x;
      const dy = y - last.y;
      if (dx * dx + dy * dy >= 0.0000015) {
        active.points.push({ x, y, p: Math.max(0.12, Math.min(1, p)) });
      }
    }

    redraw(active);
  };

  const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (isErasingRef.current) {
      isErasingRef.current = false;
      return;
    }

    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished && finished.points.length > 0) {
      const next = [...strokesRef.current, finished];
      strokesRef.current = next;
      onStrokesChange(next);
      redraw();
    }
  };

  const updateNote = (id: string, patch: Partial<StickyNote>) => {
    onNotesChange(
      notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n))
    );
  };

  const removeNote = (id: string) => {
    onNotesChange(notes.filter((n) => n.id !== id));
    if (openNoteId === id) setOpenNoteId(null);
  };

  const isPanMode = tool === 'hand' || stylusOnly;

  return (
    <div
      className="pointer-events-none absolute inset-0"
      style={{ width: `${width}px`, height: `${height}px` }}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        className={`pointer-events-auto absolute inset-0 h-full w-full ${
          isPanMode ? 'ink-canvas-pan' : 'ink-canvas-active'
        }`}
        style={{
          cursor:
            tool === 'hand'
              ? 'grab'
              : tool === 'eraser'
                ? 'cell'
                : tool === 'note'
                  ? 'copy'
                  : 'crosshair',
        }}
      />

      {/* Sticky Notes overlay */}
      {notes.map((note) => {
        const style = NOTE_STYLES[note.color] || NOTE_STYLES.amber;
        const isOpen = openNoteId === note.id;
        return (
          <div
            key={note.id}
            className="pointer-events-auto absolute z-20"
            style={{
              left: `${note.x * 100}%`,
              top: `${note.y * 100}%`,
            }}
          >
            {!isOpen ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenNoteId(note.id);
                }}
                title={note.text || 'Open sticky note'}
                className="group flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium text-neutral-900 shadow-md transition-transform hover:scale-105"
                style={{
                  backgroundColor: style.bg,
                  borderColor: style.border,
                }}
              >
                <StickyNoteIcon className="h-3.5 w-3.5 shrink-0" style={{ color: style.pin }} />
                {note.text && (
                  <span className="max-w-[110px] truncate">{note.text}</span>
                )}
              </button>
            ) : (
              <div
                className="w-60 -translate-x-4 -translate-y-2 rounded-xl border p-2.5 text-neutral-900 shadow-xl"
                style={{
                  backgroundColor: style.bg,
                  borderColor: style.border,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    {(['amber', 'sage', 'sky', 'rose'] as StickyNoteColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => updateNote(note.id, { color: c })}
                        aria-label={`Set note color ${c}`}
                        className="h-4 w-4 rounded-full border"
                        style={{
                          backgroundColor: NOTE_STYLES[c].pin,
                          borderColor: note.color === c ? '#111' : 'transparent',
                        }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => removeNote(note.id)}
                      title="Delete note"
                      className="rounded p-1 text-neutral-600 hover:bg-black/10 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenNoteId(null)}
                      title="Collapse note"
                      className="rounded p-1 text-neutral-700 hover:bg-black/10"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  autoFocus
                  rows={4}
                  value={note.text}
                  onChange={(e) => updateNote(note.id, { text: e.target.value })}
                  placeholder="Write a margin note..."
                  className="w-full resize-none rounded-lg bg-white/55 p-2 text-xs leading-relaxed text-neutral-900 outline-none placeholder:text-neutral-500"
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
