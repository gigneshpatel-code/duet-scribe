import React, { useCallback, useEffect, useState } from 'react';
import { ConfirmDialogState, GoogleTaskItem } from '../types';
import { getAccessToken, hasValidAccessToken, initGoogleAuth } from '../services/googleAuth';
import {
  createGoogleTask,
  deleteGoogleTask,
  listGoogleTasks,
  updateGoogleTaskStatus,
} from '../services/googleTasks';
import { GoogleAuthorizeButton } from './GoogleAuthorizeButton';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  ListTodo,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';

interface TasksPanelProps {
  compact?: boolean;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onToast: (msg: string) => void;
}

export const TasksPanel: React.FC<TasksPanelProps> = ({
  compact = false,
  onRequestConfirm,
  onToast,
}) => {
  const [connected, setConnected] = useState<boolean>(hasValidAccessToken());
  const [tasks, setTasks] = useState<GoogleTaskItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newDue, setNewDue] = useState('');

  const loadTasks = useCallback(async (interactive = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (interactive) {
        await getAccessToken({ interactive: true, prompt: 'consent' });
      }
      const list = await listGoogleTasks({ interactive: false });
      setTasks(list);
      setConnected(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Not authenticated') || msg.includes('401')) {
        setConnected(false);
        if (msg.includes('401')) setErrorMsg(msg);
      } else if (msg.includes('403') || msg.includes('insufficient') || msg.includes('not been used')) {
        setConnected(false);
        setErrorMsg(
          'Google Tasks access needs the Tasks API enabled and permission approved. Click Connect Google Tasks once ready.'
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    initGoogleAuth();
    if (hasValidAccessToken()) {
      void loadTasks(false);
    }
  }, [loadTasks]);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    onRequestConfirm({
      title: 'Add Task to Google Tasks?',
      actionLabel: 'Create Google Task',
      targetName: newDue ? `${title} (Due ${newDue})` : title,
      itemCount: 1,
      description: 'Confirm to add this action item to your default Google Tasks list.',
      confirmText: 'Add Task',
      onConfirm: async () => {
        try {
          await createGoogleTask({ title, dueDate: newDue || undefined });
          setNewTitle('');
          setNewDue('');
          onToast(`Added task "${title}".`);
          await loadTasks(false);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Could not add Google Task.';
          setErrorMsg(msg);
          onToast(msg);
        }
      },
    });
  };

  const handleToggleTask = (task: GoogleTaskItem) => {
    const nextDone = task.status !== 'completed';
    onRequestConfirm({
      title: nextDone ? 'Mark Task Completed?' : 'Reopen Task?',
      actionLabel: nextDone ? 'Complete Google Task' : 'Reopen Google Task',
      targetName: task.title,
      itemCount: 1,
      description: nextDone
        ? `Confirm to mark "${task.title}" as completed in Google Tasks.`
        : `Confirm to move "${task.title}" back to active in Google Tasks.`,
      confirmText: nextDone ? 'Mark Done' : 'Reopen',
      onConfirm: async () => {
        try {
          await updateGoogleTaskStatus(task.id, nextDone);
          onToast(nextDone ? `Completed "${task.title}".` : `Reopened "${task.title}".`);
          await loadTasks(false);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Could not update task.';
          setErrorMsg(msg);
          onToast(msg);
        }
      },
    });
  };

  const handleDeleteTask = (task: GoogleTaskItem) => {
    onRequestConfirm({
      title: 'Delete Google Task?',
      actionLabel: 'Delete Google Task',
      targetName: task.title,
      itemCount: 1,
      description: `This permanently deletes "${task.title}" from your Google Tasks list.`,
      confirmText: 'Delete Task',
      destructive: true,
      onConfirm: async () => {
        try {
          await deleteGoogleTask(task.id);
          onToast(`Deleted "${task.title}".`);
          await loadTasks(false);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Could not delete task.';
          setErrorMsg(msg);
          onToast(msg);
        }
      },
    });
  };

  const pendingTasks = tasks.filter((t) => t.status !== 'completed');
  const doneTasks = tasks.filter((t) => t.status === 'completed');

  return (
    <div
      className={`rounded-2xl border ${compact ? 'p-4' : 'p-5'}`}
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-elevated)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListTodo className="h-4 w-4" style={{ color: 'var(--accent-warm)' }} />
          <h3 className="font-serif-scribe text-base font-semibold sm:text-lg">
            Action Items (Google Tasks)
          </h3>
        </div>
        {connected && (
          <button
            type="button"
            onClick={() => void loadTasks(false)}
            aria-label="Refresh Google Tasks"
            className="rounded-lg border p-1.5 hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-2.5 text-xs text-red-700 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!connected ? (
        <div className="mt-3 space-y-2.5">
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Connect Google Tasks to keep your daily action list synced across your Chromebook, E-Ink
            tablet, and phone.
          </p>
          <GoogleAuthorizeButton
            onClick={() => void loadTasks(true)}
            disabled={loading}
            label={loading ? 'Connecting...' : 'Connect Google Tasks'}
          />
        </div>
      ) : (
        <>
          <form onSubmit={handleAddTask} className="mt-3 flex flex-wrap gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Add an action item..."
              className="min-w-[160px] flex-1 rounded-xl border px-3 py-1.5 text-xs outline-none"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            />
            <input
              type="date"
              value={newDue}
              onChange={(e) => setNewDue(e.target.value)}
              aria-label="Due date"
              className="rounded-xl border px-2 py-1.5 text-xs outline-none"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              disabled={!newTitle.trim()}
              className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium disabled:opacity-45"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </form>

          {loading && tasks.length === 0 ? (
            <div className="flex items-center gap-2 py-5 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Loading tasks...</span>
            </div>
          ) : tasks.length === 0 ? (
            <p className="mt-3 text-xs italic" style={{ color: 'var(--text-muted)' }}>
              No tasks in your Google Tasks list yet.
            </p>
          ) : (
            <div className="mt-3 space-y-1.5">
              {pendingTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleTask(task)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <Circle className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-warm)' }} />
                    <span className="truncate font-medium">{task.title}</span>
                    {task.due && (
                      <span
                        className="shrink-0 rounded px-1.5 py-0.5 text-[10px]"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                      >
                        {task.due.slice(0, 10)}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task)}
                    aria-label={`Delete ${task.title}`}
                    className="rounded p-1 hover:bg-red-500/10 hover:text-red-600"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

              {doneTasks.slice(0, 5).map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs opacity-60"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleTask(task)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span className="truncate line-through">{task.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task)}
                    aria-label={`Delete ${task.title}`}
                    className="rounded p-1 hover:bg-red-500/10 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
