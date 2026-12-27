import React from 'react';
import { AmbientSoundMode, ThemeMode, WorkMode } from '../types';
import {
  BookOpen,
  Briefcase,
  CloudRain,
  CloudUpload,
  Columns2,
  Contrast,
  Feather,
  Hand,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Moon,
  Newspaper,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  Sunset,
  Timer,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';

interface OsControlCenterProps {
  open: boolean;
  theme: ThemeMode;
  workMode: WorkMode;
  stylusOnly: boolean;
  isFullscreen: boolean;
  splitScreen: boolean;
  focusSecondsLeft: number;
  focusRunning: boolean;
  focusPresetMinutes: number;
  ambientSound: AmbientSoundMode;
  onClose: () => void;
  onSelectTheme: (mode: ThemeMode) => void;
  onSelectWorkMode: (mode: WorkMode) => void;
  onToggleStylusOnly: () => void;
  onToggleFullscreen: () => void;
  onToggleSplitScreen: () => void;
  onSetFocusPreset: (minutes: number) => void;
  onToggleFocusRunning: () => void;
  onResetFocus: () => void;
  onSelectAmbient: (mode: AmbientSoundMode) => void;
  onOpenWorkspaceLauncher: () => void;
  onOpenTodaysPage: () => void;
  onBackupWorkspace: () => void;
}

export function formatTimerMMSS(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const OsControlCenter: React.FC<OsControlCenterProps> = ({
  open,
  theme,
  workMode,
  stylusOnly,
  isFullscreen,
  splitScreen,
  focusSecondsLeft,
  focusRunning,
  focusPresetMinutes,
  ambientSound,
  onClose,
  onSelectTheme,
  onSelectWorkMode,
  onToggleStylusOnly,
  onToggleFullscreen,
  onToggleSplitScreen,
  onSetFocusPreset,
  onToggleFocusRunning,
  onResetFocus,
  onSelectAmbient,
  onOpenWorkspaceLauncher,
  onOpenTodaysPage,
  onBackupWorkspace,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <aside
        role="dialog"
        aria-label="Tablet OS Control Center"
        onClick={(e) => e.stopPropagation()}
        className="fixed top-11 right-3 w-[332px] max-w-[92vw] rounded-3xl border p-4 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="text-xs font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
            Control Center
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Control Center"
            className="rounded-lg p-1 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Workspace Mode Switcher */}
        <div
          className="rounded-2xl border p-2.5"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          <div className="mb-2 text-[10px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
            OS Focus Mode
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                ['all', 'All OS', Sparkles],
                ['work', 'Work', Briefcase],
                ['reading', 'Reading', BookOpen],
                ['briefing', 'Papers', Newspaper],
              ] as Array<[WorkMode, string, React.FC<{ className?: string }>]>
            ).map(([mode, label, Icon]) => {
              const active = workMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onSelectWorkMode(mode)}
                  className="flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-medium transition"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'transparent',
                    color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Hardware & Layout Toggles */}
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onToggleSplitScreen}
            className="flex flex-col items-center gap-1 rounded-2xl border p-2.5 text-[11px] font-medium transition"
            style={{
              borderColor: splitScreen ? 'var(--accent-warm)' : 'var(--border-hairline)',
              backgroundColor: splitScreen ? 'var(--accent)' : 'var(--bg-surface)',
              color: splitScreen ? 'var(--accent-contrast)' : 'var(--text-primary)',
            }}
          >
            <Columns2 className="h-4 w-4" />
            <span>Split View</span>
          </button>

          <button
            type="button"
            onClick={onToggleStylusOnly}
            className="flex flex-col items-center gap-1 rounded-2xl border p-2.5 text-[11px] font-medium transition"
            style={{
              borderColor: stylusOnly ? 'var(--accent-warm)' : 'var(--border-hairline)',
              backgroundColor: stylusOnly ? 'var(--accent)' : 'var(--bg-surface)',
              color: stylusOnly ? 'var(--accent-contrast)' : 'var(--text-primary)',
            }}
          >
            <Hand className="h-4 w-4" />
            <span>Palm Reject</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="flex flex-col items-center gap-1 rounded-2xl border p-2.5 text-[11px] font-medium transition"
            style={{
              borderColor: isFullscreen ? 'var(--accent-warm)' : 'var(--border-hairline)',
              backgroundColor: isFullscreen ? 'var(--accent)' : 'var(--bg-surface)',
              color: isFullscreen ? 'var(--accent-contrast)' : 'var(--text-primary)',
            }}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span>Fullscreen</span>
          </button>
        </div>

        {/* Reading Light / Theme */}
        <div
          className="mt-2.5 rounded-2xl border p-2.5"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          <div className="mb-2 text-[10px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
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
              const selected = theme === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onSelectTheme(mode)}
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

        {/* Calm Focus Timer & Offline Ambient Sound */}
        <div
          className="mt-2.5 rounded-2xl border p-3"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
              <Timer className="h-3.5 w-3.5" />
              <span>Focus Timer</span>
            </span>
            <div className="flex items-center gap-1">
              {[15, 25, 50].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onSetFocusPreset(mins)}
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                  style={{
                    backgroundColor:
                      focusPresetMinutes === mins ? 'var(--accent)' : 'var(--bg-subtle)',
                    color:
                      focusPresetMinutes === mins
                        ? 'var(--accent-contrast)'
                        : 'var(--text-secondary)',
                  }}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between">
            <span className="font-serif-scribe text-2xl font-medium tabular-nums">
              {formatTimerMMSS(focusSecondsLeft)}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleFocusRunning}
                className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                {focusRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{focusRunning ? 'Pause' : 'Start'}</span>
              </button>
              <button
                type="button"
                onClick={onResetFocus}
                aria-label="Reset focus timer"
                className="rounded-xl border p-1.5 hover:bg-black/5"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Offline Ambient Soundscape */}
          <div
            className="mt-2.5 flex items-center justify-between border-t pt-2.5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {ambientSound === 'off' ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span>Ambient</span>
            </span>
            <div className="flex items-center gap-1">
              {(
                [
                  ['off', 'Off', VolumeX],
                  ['rain', 'Rain', CloudRain],
                  ['brown', 'Warm', Wind],
                ] as Array<[AmbientSoundMode, string, React.FC<{ className?: string }>]>
              ).map(([id, label, Icon]) => {
                const active = ambientSound === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectAmbient(id)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                      color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                    }}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quick OS Actions */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenWorkspaceLauncher();
            }}
            className="inline-flex items-center justify-center gap-1 rounded-xl border px-2 py-2 text-[11px] font-medium hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Suite</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenTodaysPage();
            }}
            className="inline-flex items-center justify-center gap-1 rounded-xl border px-2 py-2 text-[11px] font-medium hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <Feather className="h-3.5 w-3.5" />
            <span>Journal</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onBackupWorkspace();
            }}
            className="inline-flex items-center justify-center gap-1 rounded-xl border px-2 py-2 text-[11px] font-medium hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <CloudUpload className="h-3.5 w-3.5" />
            <span>Sync</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
