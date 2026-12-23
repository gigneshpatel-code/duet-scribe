import React, { useState } from 'react';
import { WritingTool } from '../types';
import {
  PenTool,
  Feather,
  Pencil,
  Highlighter,
  Eraser,
  StickyNote,
  Hand,
  Undo2,
  Redo2,
  Trash2,
  PanelLeft,
  PanelRight,
  ChevronUp,
  ChevronDown,
  Fingerprint,
} from 'lucide-react';

export const INK_COLORS = [
  { name: 'E-Ink Black', value: '#1A1917' },
  { name: 'Slate Graphite', value: '#4A4E57' },
  { name: 'Midnight Navy', value: '#1E3A5F' },
  { name: 'Forest Ink', value: '#274C3A' },
  { name: 'Terracotta', value: '#9E3E2E' },
  { name: 'Warm Sepia', value: '#6E4A2E' },
];

export const HIGHLIGHT_COLORS = [
  { name: 'Warm Amber', value: '#F5C84B' },
  { name: 'Soft Mint', value: '#7FD19E' },
  { name: 'Sky Tint', value: '#7BB8F2' },
  { name: 'Blush Rose', value: '#F192A3' },
  { name: 'Lavender', value: '#BBA1F2' },
];

export const STROKE_SIZES = [2, 3.5, 5.5, 8.5, 13];

interface WritingToolbarProps {
  tool: WritingTool;
  onToolChange: (tool: WritingTool) => void;
  inkColor: string;
  onInkColorChange: (color: string) => void;
  highlightColor: string;
  onHighlightColorChange: (color: string) => void;
  strokeSize: number;
  onStrokeSizeChange: (size: number) => void;
  stylusOnly: boolean;
  onToggleStylusOnly: () => void;
  toolbarSide: 'left' | 'right';
  onToggleToolbarSide: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClearPage: () => void;
}

export const WritingToolbar: React.FC<WritingToolbarProps> = ({
  tool,
  onToolChange,
  inkColor,
  onInkColorChange,
  highlightColor,
  onHighlightColorChange,
  strokeSize,
  onStrokeSizeChange,
  stylusOnly,
  onToggleStylusOnly,
  toolbarSide,
  onToggleToolbarSide,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClearPage,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [showPalette, setShowPalette] = useState(false);

  const activeColors = tool === 'highlighter' ? HIGHLIGHT_COLORS : INK_COLORS;
  const currentColor = tool === 'highlighter' ? highlightColor : inkColor;
  const setCurrentColor = tool === 'highlighter' ? onHighlightColorChange : onInkColorChange;

  const tools: Array<{ id: WritingTool; label: string; icon: React.ReactNode }> = [
    { id: 'pen', label: 'Pen', icon: <PenTool className="h-[18px] w-[18px]" /> },
    { id: 'fountain', label: 'Fountain Pen', icon: <Feather className="h-[18px] w-[18px]" /> },
    { id: 'pencil', label: 'Pencil', icon: <Pencil className="h-[18px] w-[18px]" /> },
    { id: 'highlighter', label: 'Highlighter', icon: <Highlighter className="h-[18px] w-[18px]" /> },
    { id: 'eraser', label: 'Stroke Eraser', icon: <Eraser className="h-[18px] w-[18px]" /> },
    { id: 'note', label: 'Sticky Note', icon: <StickyNote className="h-[18px] w-[18px]" /> },
    { id: 'hand', label: 'Pan / Read', icon: <Hand className="h-[18px] w-[18px]" /> },
  ];

  const sideClass = toolbarSide === 'left' ? 'left-3 sm:left-4' : 'right-3 sm:right-4';
  const popoverClass =
    toolbarSide === 'left' ? 'left-[calc(100%+10px)]' : 'right-[calc(100%+10px)]';

  return (
    <div
      className={`fixed top-1/2 z-30 -translate-y-1/2 select-none ${sideClass}`}
      aria-label="Writing tools"
    >
      <div
        className="relative flex flex-col items-center gap-1 rounded-2xl border p-1.5 backdrop-blur-md transition-all"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 92%, transparent)',
          borderColor: 'var(--border-hairline)',
          boxShadow: 'var(--shadow-soft)',
        }}
      >
        {/* Collapse / expand handle */}
        <button
          type="button"
          onClick={() => {
            setCollapsed((c) => !c);
            setShowPalette(false);
          }}
          title={collapsed ? 'Expand writing dock' : 'Minimize writing dock'}
          className="flex h-8 w-10 items-center justify-center rounded-xl transition hover:bg-black/5"
          style={{ color: 'var(--text-secondary)' }}
        >
          {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>

        {!collapsed && (
          <>
            <div className="my-0.5 h-px w-7" style={{ backgroundColor: 'var(--border-hairline)' }} />

            {tools.map((item) => {
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onToolChange(item.id);
                    if (
                      item.id === 'eraser' ||
                      item.id === 'note' ||
                      item.id === 'hand'
                    ) {
                      setShowPalette(false);
                    }
                  }}
                  title={item.label}
                  aria-label={item.label}
                  aria-pressed={active}
                  className="flex h-10 w-10 items-center justify-center rounded-xl transition"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'transparent',
                    color: active ? 'var(--accent-contrast)' : 'var(--text-primary)',
                  }}
                >
                  {item.icon}
                </button>
              );
            })}

            {/* Ink color & thickness trigger */}
            {(tool === 'pen' ||
              tool === 'fountain' ||
              tool === 'pencil' ||
              tool === 'highlighter') && (
              <button
                type="button"
                onClick={() => setShowPalette((p) => !p)}
                title="Ink color & stroke width"
                aria-label="Ink color and stroke width"
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border transition hover:bg-black/5"
                style={{ borderColor: showPalette ? 'var(--accent)' : 'var(--border-hairline)' }}
              >
                <span
                  className="rounded-full border border-black/15"
                  style={{
                    backgroundColor: currentColor,
                    width: `${Math.min(20, Math.max(9, strokeSize + 6))}px`,
                    height: `${Math.min(20, Math.max(9, strokeSize + 6))}px`,
                  }}
                />
              </button>
            )}

            <div className="my-0.5 h-px w-7" style={{ backgroundColor: 'var(--border-hairline)' }} />

            {/* Palm rejection / Stylus-Only toggle */}
            <button
              type="button"
              onClick={onToggleStylusOnly}
              title={
                stylusOnly
                  ? 'Palm Rejection ON (Stylus draws, finger pans)'
                  : 'Palm Rejection OFF (Stylus, touch & mouse draw)'
              }
              aria-label="Toggle stylus-only palm rejection"
              aria-pressed={stylusOnly}
              className="flex h-10 w-10 items-center justify-center rounded-xl transition"
              style={{
                backgroundColor: stylusOnly ? 'var(--accent-warm)' : 'transparent',
                color: stylusOnly ? '#FFFFFF' : 'var(--text-secondary)',
              }}
            >
              <Fingerprint className="h-[18px] w-[18px]" />
            </button>

            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="flex h-9 w-10 items-center justify-center rounded-xl transition hover:bg-black/5 disabled:opacity-30"
              style={{ color: 'var(--text-primary)' }}
            >
              <Undo2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              className="flex h-9 w-10 items-center justify-center rounded-xl transition hover:bg-black/5 disabled:opacity-30"
              style={{ color: 'var(--text-primary)' }}
            >
              <Redo2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onClearPage}
              title="Clear page ink"
              aria-label="Clear page ink"
              className="flex h-9 w-10 items-center justify-center rounded-xl transition hover:bg-red-500/10"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Trash2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleToolbarSide}
              title={toolbarSide === 'right' ? 'Dock toolbar on left' : 'Dock toolbar on right'}
              aria-label="Switch toolbar side"
              className="flex h-8 w-10 items-center justify-center rounded-xl transition hover:bg-black/5"
              style={{ color: 'var(--text-muted)' }}
            >
              {toolbarSide === 'right' ? (
                <PanelLeft className="h-4 w-4" />
              ) : (
                <PanelRight className="h-4 w-4" />
              )}
            </button>
          </>
        )}

        {/* Color & width popover */}
        {!collapsed && showPalette && (
          <div
            className={`absolute top-1/2 -translate-y-1/2 w-52 rounded-2xl border p-3.5 ${popoverClass}`}
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-soft)',
            }}
          >
            <div className="text-[11px] font-medium tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
              {tool === 'highlighter' ? 'Highlight Tint' : 'Ink Tone'}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {activeColors.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCurrentColor(c.value)}
                  title={c.name}
                  aria-label={c.name}
                  className="h-7 w-7 rounded-full border-2 transition-transform hover:scale-110"
                  style={{
                    backgroundColor: c.value,
                    borderColor: currentColor === c.value ? 'var(--accent-warm)' : 'rgba(0,0,0,0.15)',
                  }}
                />
              ))}
            </div>

            <div className="mt-4 text-[11px] font-medium tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
              Nib Width
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-1">
              {STROKE_SIZES.map((sz) => {
                const selected = strokeSize === sz;
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onStrokeSizeChange(sz)}
                    title={`Size ${sz}`}
                    aria-label={`Stroke size ${sz}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border transition"
                    style={{
                      borderColor: selected ? 'var(--accent)' : 'transparent',
                      backgroundColor: selected ? 'var(--bg-subtle)' : 'transparent',
                    }}
                  >
                    <span
                      className="rounded-full"
                      style={{
                        backgroundColor: 'var(--text-primary)',
                        width: `${Math.min(18, Math.max(4, sz + 2))}px`,
                        height: `${Math.min(18, Math.max(4, sz + 2))}px`,
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
