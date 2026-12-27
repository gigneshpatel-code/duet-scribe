import React, { useCallback, useEffect, useState } from 'react';
import { ConfirmDialogState, GoogleTaskItem, ThemeMode } from '../types';
import { getAccessToken, hasValidAccessToken, initGoogleAuth } from '../services/googleAuth';
import {
  createGoogleTask,
  listGoogleTasks,
  updateGoogleTaskStatus,
} from '../services/googleTasks';
import { GoogleAuthorizeButton } from './GoogleAuthorizeButton';
import {
  Check,
  CheckSquare,
  Circle,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';

interface LocalQuickTask {
  id: string;
  text: string;
  done: boolean;
  createdAt: number;
}

const LOCAL_TASKS_KEY = 'duet_scribe_welcome_tasks_v1';

interface WelcomeTasksPopoverProps {
  theme: ThemeMode;
  useWhiteButtonText: boolean;
  onTaskCompletedDelta: (delta: number) => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onToast: (msg: string) => void;
}

export const WelcomeTasksPopover: React.FC<WelcomeTasksPopoverProps> = ({
  theme,
  useWhiteButtonText,
  onTaskCompletedDelta,
  onRequestConfirm,
  onToast,
}) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'local' | 'google'>('local');

  const [localTasks, setLocalTasks] = useState<LocalQuickTask[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_TASKS_KEY);
      if (raw) return JSON.parse(raw) as LocalQuickTask[];
    } catch {
      // Ignore storage error
    }
    return [];
  });
  const [draft, setDraft] = useState('');

  // Live Google Tasks state
  const [gSignedIn, setGSignedIn] = useState<boolean>(hasValidAccessToken());
  const [gTasks, setGTasks] = useState<GoogleTaskItem[]>([]);
  const [gLoading, setGLoading] = useState(false);
  const [gError, setGError] = useState<string | null>(null);
  const [gDraft, setGDraft] = useState('');

  const persistLocal = (next: LocalQuickTask[]) => {
    setLocalTasks(next);
    try {
      localStorage.setItem(LOCAL_TASKS_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const loadGoogleTasks = useCallback(async (interactive = false) => {
    setGLoading(true);
    setGError(null);
    try {
      if (interactive) {
        await getAccessToken({ interactive: true, prompt: 'consent' });
      }
      const list = await listGoogleTasks({ interactive: false });
      setGTasks(list);
      setGSignedIn(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Not authenticated') || msg.includes('401')) {
        setGSignedIn(false);
      } else {
        setGError(msg);
      }
    } finally {
      setGLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    initGoogleAuth();
    if (hasValidAccessToken()) {
      void loadGoogleTasks(false);
    }
  }, [open, loadGoogleTasks]);

  const openLocalCount = localTasks.filter((t) => !t.done).length;
  const openGoogleCount = gTasks.filter((t) => t.status !== 'completed').length;
  const totalOpen = openLocalCount + openGoogleCount;

  const handleAddLocal = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    persistLocal([
      { id: `lt_${Date.now()}`, text: clean, done: false, createdAt: Date.now() },
      ...localTasks,
    ]);
    setDraft('');
  };

  const toggleLocal = (task: LocalQuickTask) => {
    const nextDone = !task.done;
    persistLocal(localTasks.map((t) => (t.id === task.id ? { ...t, done: nextDone } : t)));
    onTaskCompletedDelta(nextDone ? 1 : -1);
  };

  const removeLocal = (id: string) => {
    persistLocal(localTasks.filter((t) => t.id !== id));
  };

  const clearDoneLocal = () => {
    persistLocal(localTasks.filter((t) => !t.done));
  };

  const handleAddGoogleTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = gDraft.trim();
    if (!clean) return;
    onRequestConfirm({
      title: 'Add to Google Tasks?',
      actionLabel: 'Create task in Google Tasks',
      targetName: clean,
      itemCount: 1,
      description: `Confirm to add "${clean}" to your Google Tasks list.`,
      confirmText: 'Add Task',
      onConfirm: async () => {
        const created = await createGoogleTask({ title: clean });
        setGTasks((prev) => [created, ...prev]);
        setGDraft('');
        onToast('Added to Google Tasks.');
      },
    });
  };

  const handleToggleGoogleTask = (task: GoogleTaskItem) => {
    const nextCompleted = task.status !== 'completed';
    onRequestConfirm({
      title: nextCompleted ? 'Complete Google Task?' : 'Reopen Google Task?',
      actionLabel: nextCompleted ? 'Mark task completed' : 'Mark task open',
      targetName: task.title,
      itemCount: 1,
      description: `Confirm to update "${task.title}" in Google Tasks.`,
      confirmText: nextCompleted ? 'Mark Done' : 'Reopen',
      onConfirm: async () => {
        const updated = await updateGoogleTaskStatus(task.id, nextCompleted);
        setGTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
        onTaskCompletedDelta(nextCompleted ? 1 : -1);
      },
    });
  };

  const isEink = theme === 'eink';

  return (
    <div className="relative">
      {/* Popover Panel */}
      {open && (
        <div
          role="dialog"
          aria-label="Quick Tasks"
          className="absolute right-0 bottom-12 z-40 w-[330px] max-w-[90vw] overflow-hidden rounded-3xl border shadow-2xl"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: isEink ? '#000000' : 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        >
          <div
            className="flex items-center justify-between border-b px-4 py-3"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-1 rounded-full p-0.5" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              <button
                type="button"
                onClick={() => setTab('local')}
                className="rounded-full px-3 py-1 text-[11px] font-medium transition"
                style={{
                  backgroundColor: tab === 'local' ? 'var(--bg-elevated)' : 'transparent',
                  color: tab === 'local' ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                Today ({openLocalCount})
              </button>
              <button
                type="button"
                onClick={() => setTab('google')}
                className="rounded-full px-3 py-1 text-[11px] font-medium transition"
                style={{
                  backgroundColor: tab === 'google' ? 'var(--bg-elevated)' : 'transparent',
                  color: tab === 'google' ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                Google Tasks{gSignedIn ? ` (${openGoogleCount})` : ''}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close tasks"
              className="rounded-lg p-1 hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {tab === 'local' ? (
            <div className="p-3.5">
              <div className="max-h-56 space-y-1.5 overflow-y-auto">
                {localTasks.length === 0 ? (
                  <p className="py-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Add quick to-dos for today — works offline and stays right on your welcome page.
                  </p>
                ) : (
                  localTasks.map((t) => (
                    <div
                      key={t.id}
                      className="group flex items-start gap-2 rounded-xl px-2 py-1.5 hover:bg-black/5"
                    >
                      <button
                        type="button"
                        onClick={() => toggleLocal(t)}
                        aria-label={`Toggle ${t.text}`}
                        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition"
                        style={{
                          borderColor: t.done ? 'var(--accent)' : 'var(--border-hairline)',
                          backgroundColor: t.done ? 'var(--accent)' : 'transparent',
                          color: 'var(--accent-contrast)',
                        }}
                      >
                        {t.done && <Check className="h-3 w-3" />}
                      </button>
                      <span
                        className={`flex-1 text-xs leading-relaxed ${
                          t.done ? 'line-through opacity-50' : ''
                        }`}
                      >
                        {t.text}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeLocal(t.id)}
                        aria-label="Delete task"
                        className="rounded p-0.5 opacity-0 transition group-hover:opacity-60 hover:text-red-600 hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleAddLocal} className="mt-3 flex items-center gap-1.5">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="New task..."
                  className="flex-1 rounded-xl border px-3 py-1.5 text-xs outline-none"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  aria-label="Add task"
                  className="flex h-7 w-7 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </form>

              {localTasks.some((t) => t.done) && (
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={clearDoneLocal}
                    className="text-[10px] font-medium hover:underline"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Clear completed
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="p-3.5">
              {!gSignedIn ? (
                <div className="space-y-2.5 py-3 text-center">
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Connect once to view and check off your live Google Tasks right from your welcome
                    screen.
                  </p>
                  <div className="flex justify-center">
                    <GoogleAuthorizeButton
                      onClick={() => void loadGoogleTasks(true)}
                      disabled={gLoading}
                      label={gLoading ? 'Connecting...' : 'Connect Google Tasks'}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="mb-2 flex items-center justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    <span>Synced with Google Tasks</span>
                    <button
                      type="button"
                      onClick={() => void loadGoogleTasks(false)}
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      <RefreshCw className={`h-3 w-3 ${gLoading ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {gError && (
                    <div role="alert" className="mb-2 rounded-xl bg-red-500/10 p-2 text-[11px] text-red-700">
                      {gError}
                    </div>
                  )}

                  <div className="max-h-52 space-y-1 overflow-y-auto">
                    {gLoading && gTasks.length === 0 ? (
                      <div className="flex items-center justify-center gap-2 py-6 text-xs" style={{ color: 'var(--text-muted)' }}>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Loading Google Tasks...</span>
                      </div>
                    ) : gTasks.length === 0 ? (
                      <p className="py-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                        All clear in Google Tasks.
                      </p>
                    ) : (
                      gTasks.slice(0, 12).map((t) => {
                        const done = t.status === 'completed';
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleToggleGoogleTask(t)}
                            className="flex w-full items-start gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-black/5"
                          >
                            {done ? (
                              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            ) : (
                              <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-50" />
                            )}
                            <span
                              className={`flex-1 text-xs leading-relaxed ${
                                done ? 'line-through opacity-50' : ''
                              }`}
                            >
                              {t.title}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>

                  <form onSubmit={handleAddGoogleTask} className="mt-3 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={gDraft}
                      onChange={(e) => setGDraft(e.target.value)}
                      placeholder="Add to Google Tasks..."
                      className="flex-1 rounded-xl border px-3 py-1.5 text-xs outline-none"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button
                      type="submit"
                      aria-label="Add Google Task"
                      className="flex h-7 w-7 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-contrast)',
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Trigger Pill (Momentum signature bottom-right Tasks trigger) */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium backdrop-blur-md transition hover:scale-[1.02]"
        style={{
          borderColor: isEink
            ? '#000000'
            : useWhiteButtonText
              ? 'rgba(255,255,255,0.34)'
              : '#EAE5DC',
          backgroundColor: isEink
            ? '#FFFFFF'
            : useWhiteButtonText
              ? 'rgba(0,0,0,0.26)'
              : 'rgba(255,255,255,0.86)',
          color: isEink ? '#000000' : useWhiteButtonText ? '#FFFFFF' : '#1E2720',
        }}
      >
        <CheckSquare className="h-3.5 w-3.5" />
        <span>Tasks</span>
        {totalOpen > 0 && (
          <span
            className="rounded-full px-1.5 py-0.2 text-[10px] font-semibold"
            style={{
              backgroundColor: useWhiteButtonText ? 'rgba(255,255,255,0.24)' : 'rgba(0,0,0,0.08)',
            }}
          >
            {totalOpen}
          </span>
        )}
      </button>
    </div>
  );
};
