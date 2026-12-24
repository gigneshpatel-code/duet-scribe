import { GoogleTaskItem } from '../types';
import { fetchWorkspaceApi } from './googleAuth';

interface RawGoogleTask {
  id: string;
  title?: string;
  notes?: string;
  due?: string;
  status?: 'needsAction' | 'completed';
  updated?: string;
  deleted?: boolean;
}

export async function listGoogleTasks(
  options: { interactive?: boolean } = { interactive: false }
): Promise<GoogleTaskItem[]> {
  const data = await fetchWorkspaceApi<{ items?: RawGoogleTask[] }>(
    'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?showCompleted=true&showHidden=false&maxResults=50',
    {},
    options
  );
  return (data.items || [])
    .filter((t) => !t.deleted && Boolean(t.title?.trim()))
    .map((t) => ({
      id: t.id,
      title: t.title!.trim(),
      notes: t.notes?.trim(),
      due: t.due,
      status: t.status === 'completed' ? 'completed' : 'needsAction',
      updated: t.updated,
    }));
}

export async function createGoogleTask(params: {
  title: string;
  notes?: string;
  dueDate?: string; // YYYY-MM-DD
}): Promise<GoogleTaskItem> {
  const body: Record<string, unknown> = {
    title: params.title.trim(),
  };
  if (params.notes?.trim()) body.notes = params.notes.trim();
  if (params.dueDate) body.due = `${params.dueDate}T00:00:00.000Z`;

  const created = await fetchWorkspaceApi<RawGoogleTask>(
    'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    { interactive: true }
  );
  return {
    id: created.id,
    title: created.title || params.title.trim(),
    notes: created.notes,
    due: created.due,
    status: created.status === 'completed' ? 'completed' : 'needsAction',
    updated: created.updated,
  };
}

export async function updateGoogleTaskStatus(
  taskId: string,
  completed: boolean
): Promise<GoogleTaskItem> {
  const updated = await fetchWorkspaceApi<RawGoogleTask>(
    `https://tasks.googleapis.com/tasks/v1/lists/@default/tasks/${encodeURIComponent(taskId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: completed ? 'completed' : 'needsAction',
        completed: completed ? new Date().toISOString() : null,
      }),
    },
    { interactive: true }
  );
  return {
    id: updated.id,
    title: updated.title || '',
    notes: updated.notes,
    due: updated.due,
    status: updated.status === 'completed' ? 'completed' : 'needsAction',
    updated: updated.updated,
  };
}

export async function deleteGoogleTask(taskId: string): Promise<void> {
  await fetchWorkspaceApi<void>(
    `https://tasks.googleapis.com/tasks/v1/lists/@default/tasks/${encodeURIComponent(taskId)}`,
    { method: 'DELETE' },
    { interactive: true }
  );
}
