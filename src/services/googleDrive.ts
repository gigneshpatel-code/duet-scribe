import {
  DriveFileItem,
  DriveFolderItem,
  WorkspaceBackupPayload,
  WorkspaceFileItem,
} from '../types';
import { clearAccessToken, fetchWorkspaceApi, getAccessToken, resolveClientId } from './googleAuth';

let pickerLoaded = false;

function waitForGapi(timeoutMs = 6000): Promise<NonNullable<Window['gapi']>> {
  return new Promise((resolve, reject) => {
    if (window.gapi) {
      resolve(window.gapi);
      return;
    }
    const start = Date.now();
    const timer = window.setInterval(() => {
      if (window.gapi) {
        window.clearInterval(timer);
        resolve(window.gapi);
      } else if (Date.now() - start > timeoutMs) {
        window.clearInterval(timer);
        reject(
          new Error('Google Picker script did not finish loading. Refresh the page and try again.')
        );
      }
    }, 150);
  });
}

async function ensurePickerLoaded(): Promise<void> {
  if (pickerLoaded && window.google?.picker) return;
  const gapi = await waitForGapi();
  await new Promise<void>((resolve) => {
    gapi.load('picker', () => {
      pickerLoaded = true;
      resolve();
    });
  });
}

export async function listRecentWorkspaceFiles(
  options: { interactive?: boolean; pageSize?: number } = { interactive: false, pageSize: 10 }
): Promise<WorkspaceFileItem[]> {
  const q = [
    "(",
    "mimeType = 'application/vnd.google-apps.document'",
    "or mimeType = 'application/vnd.google-apps.spreadsheet'",
    "or mimeType = 'application/vnd.google-apps.presentation'",
    ") and trashed = false",
  ].join(' ');

  const params = new URLSearchParams({
    q,
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: String(options.pageSize || 10),
  });

  const data = await fetchWorkspaceApi<{ files?: WorkspaceFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {},
    { interactive: options.interactive }
  );
  return data.files || [];
}

export async function listDriveFolders(
  options: { interactive?: boolean } = { interactive: false }
): Promise<DriveFolderItem[]> {
  const params = new URLSearchParams({
    q: "mimeType = 'application/vnd.google-apps.folder' and trashed = false",
    fields: 'files(id,name,modifiedTime)',
    orderBy: 'name',
    pageSize: '60',
  });

  const data = await fetchWorkspaceApi<{ files?: DriveFolderItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {},
    options
  );
  return data.files || [];
}

export async function listDrivePdfFiles(
  searchQuery = '',
  options: { interactive?: boolean; folderId?: string } = { interactive: false }
): Promise<DriveFileItem[]> {
  const escaped = searchQuery.trim().replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const qParts = ["mimeType = 'application/pdf'", 'trashed = false'];
  if (options.folderId) {
    const safeFolder = options.folderId.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    qParts.push(`'${safeFolder}' in parents`);
  }
  if (escaped) {
    qParts.push(`name contains '${escaped}'`);
  }
  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink,parents)',
    orderBy: 'modifiedTime desc',
    pageSize: '60',
  });

  const data = await fetchWorkspaceApi<{ files?: DriveFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {},
    { interactive: options.interactive }
  );
  return data.files || [];
}

export async function findDriveFolderByName(
  name = 'Send to Duet Scribe',
  options: { interactive?: boolean } = { interactive: false }
): Promise<DriveFolderItem | null> {
  const escaped = name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `mimeType = 'application/vnd.google-apps.folder' and name = '${escaped}' and trashed = false`,
    fields: 'files(id,name,modifiedTime)',
    pageSize: '5',
  });
  const data = await fetchWorkspaceApi<{ files?: DriveFolderItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {},
    options
  );
  return data.files?.[0] || null;
}

export async function createDriveFolder(
  name = 'Send to Duet Scribe'
): Promise<DriveFolderItem> {
  return fetchWorkspaceApi<DriveFolderItem>(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,modifiedTime',
    {
      method: 'POST',
      body: JSON.stringify({
        name,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    },
    { interactive: true }
  );
}

export async function collectPdfsInFolderRecursive(
  rootFolderId: string,
  rootFolderName: string,
  maxDepth = 3
): Promise<Array<{ file: DriveFileItem; folderName: string }>> {
  const collected: Array<{ file: DriveFileItem; folderName: string }> = [];
  const seenFileIds = new Set<string>();

  const visit = async (folderId: string, folderLabel: string, depth: number) => {
    const safeId = folderId.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const params = new URLSearchParams({
      q: `'${safeId}' in parents and trashed = false`,
      fields: 'files(id,name,mimeType,modifiedTime,size,shortcutDetails)',
      orderBy: 'modifiedTime desc',
      pageSize: '100',
    });

    const data = await fetchWorkspaceApi<{ files?: DriveFileItem[] }>(
      `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
      {},
      { interactive: true }
    );

    const subfolders: DriveFileItem[] = [];

    for (const item of data.files || []) {
      if (item.mimeType === 'application/pdf') {
        if (!seenFileIds.has(item.id)) {
          seenFileIds.add(item.id);
          collected.push({ file: item, folderName: folderLabel });
        }
      } else if (
        item.mimeType === 'application/vnd.google-apps.shortcut' &&
        item.shortcutDetails?.targetMimeType === 'application/pdf' &&
        item.shortcutDetails.targetId
      ) {
        const targetId = item.shortcutDetails.targetId;
        if (!seenFileIds.has(targetId)) {
          seenFileIds.add(targetId);
          collected.push({
            file: {
              ...item,
              id: targetId,
              mimeType: 'application/pdf',
            },
            folderName: folderLabel,
          });
        }
      } else if (item.mimeType === 'application/vnd.google-apps.folder' && depth < maxDepth) {
        subfolders.push(item);
      }
    }

    for (const sub of subfolders) {
      await visit(sub.id, sub.name, depth + 1);
    }
  };

  await visit(rootFolderId, rootFolderName, 0);
  return collected;
}

export async function downloadDrivePdfBytes(fileId: string): Promise<ArrayBuffer> {
  const token = await getAccessToken({ interactive: true });
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );
  if (res.status === 401) {
    clearAccessToken();
    throw new Error('401 Unauthorized: Google Drive session expired. Please authorize again.');
  }
  if (res.status === 403 || res.status === 404) {
    throw new Error(
      'This PDF needs per-file permission. Use "Pick Multiple PDFs from Drive" to select one or more PDFs directly so Duet Scribe can open them.'
    );
  }
  if (!res.ok) {
    throw new Error(`Could not download PDF from Google Drive (${res.status}).`);
  }
  return res.arrayBuffer();
}

export async function uploadPdfToDrive(
  filename: string,
  pdfBytes: Uint8Array,
  existingFileId?: string
): Promise<DriveFileItem> {
  const token = await getAccessToken({ interactive: true });
  const boundary = `duet_scribe_${Date.now()}`;
  const metadata = { name: filename, mimeType: 'application/pdf' };

  const encoder = new TextEncoder();
  const part1 = encoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`
  );
  const part2 = encoder.encode(`\r\n--${boundary}--`);

  const body = new Uint8Array(part1.length + pdfBytes.length + part2.length);
  body.set(part1, 0);
  body.set(pdfBytes, part1.length);
  body.set(part2, part1.length + pdfBytes.length);

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size,webViewLink`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size,webViewLink';

  const res = await fetch(url, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (res.status === 401) {
    clearAccessToken();
    throw new Error('401 Unauthorized: Google Drive session expired. Please authorize again.');
  }
  if (!res.ok) {
    throw new Error(
      `Google Drive upload failed (${res.status}): ${(await res.text()) || res.statusText}`
    );
  }
  return (await res.json()) as DriveFileItem;
}

export async function openGoogleDrivePdfPicker(options?: {
  parentFolderId?: string;
  folderName?: string;
}): Promise<DriveFileItem[]> {
  const accessToken = await getAccessToken({ interactive: true });
  await ensurePickerLoaded();

  const pickerApi = window.google?.picker;
  if (!pickerApi) {
    throw new Error('Google Picker failed to initialize.');
  }

  return new Promise((resolve) => {
    const pickerOrigin =
      window.location.ancestorOrigins && window.location.ancestorOrigins.length
        ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
        : window.location.origin;

    // View 1: Folders + PDFs (opens directly inside the selected folder if provided)
    const folderView = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
    folderView.setMimeTypes('application/pdf');
    folderView.setIncludeFolders(true);
    folderView.setSelectFolderEnabled(false);
    if (options?.parentFolderId) {
      folderView.setParent(options.parentFolderId);
    }

    // View 2: Flat all-PDFs search across Drive
    const allPdfsView = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
    allPdfsView.setMimeTypes('application/pdf');
    allPdfsView.setIncludeFolders(false);

    const builder = new pickerApi.PickerBuilder();
    builder.enableFeature(pickerApi.Feature.MULTISELECT_ENABLED);
    builder.addView(folderView);
    builder.addView(allPdfsView);
    builder.setOAuthToken(accessToken);
    builder.setOrigin(pickerOrigin);
    builder.setTitle(
      options?.folderName
        ? `Select PDFs from "${options.folderName}" (multi-select enabled)`
        : 'Select one or more PDF books from Google Drive'
    );

    const apiKey = import.meta.env?.VITE_GOOGLE_API_KEY;
    if (apiKey && apiKey.trim()) {
      builder.setDeveloperKey(apiKey.trim());
    }

    const clientId = resolveClientId();
    const projectNumber = clientId.split('-')[0];
    if (projectNumber && /^\d+$/.test(projectNumber)) {
      builder.setAppId(projectNumber);
    }

    builder.setCallback((data) => {
      if (data.action === pickerApi.Action.PICKED && data.docs && data.docs.length > 0) {
        const pickedPdfs = data.docs
          .filter(
            (doc) =>
              doc.mimeType === 'application/pdf' || doc.name.toLowerCase().endsWith('.pdf')
          )
          .map((doc) => ({
            id: doc.id,
            name: doc.name,
            mimeType: doc.mimeType || 'application/pdf',
            size: doc.sizeBytes ? String(doc.sizeBytes) : undefined,
            parentId: doc.parentId,
          }));
        resolve(pickedPdfs);
      } else if (data.action === pickerApi.Action.CANCEL) {
        resolve([]);
      }
    });

    builder.build().setVisible(true);
  });
}

const WORKSPACE_BACKUP_FILENAME = 'duet-scribe-workspace-sync.json';

async function findWorkspaceBackupFile(): Promise<DriveFileItem | null> {
  const params = new URLSearchParams({
    q: `name = '${WORKSPACE_BACKUP_FILENAME}' and trashed = false`,
    fields: 'files(id,name,mimeType,modifiedTime,size)',
    orderBy: 'modifiedTime desc',
    pageSize: '3',
  });
  const data = await fetchWorkspaceApi<{ files?: DriveFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {},
    { interactive: true }
  );
  return data.files?.[0] || null;
}

export async function uploadWorkspaceBackupToDrive(
  payload: WorkspaceBackupPayload
): Promise<DriveFileItem> {
  const token = await getAccessToken({ interactive: true });
  const existing = await findWorkspaceBackupFile().catch(() => null);
  const boundary = `duet_sync_${Date.now()}`;
  const metadata = { name: WORKSPACE_BACKUP_FILENAME, mimeType: 'application/json' };
  const jsonText = JSON.stringify(payload);

  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${jsonText}\r\n` +
    `--${boundary}--`;

  const url = existing
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing.id)}?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size';

  const res = await fetch(url, {
    method: existing ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (res.status === 401) {
    clearAccessToken();
    throw new Error('401 Unauthorized: Google Drive session expired. Please authorize again.');
  }
  if (!res.ok) {
    throw new Error(`Workspace backup failed (${res.status}): ${(await res.text()) || res.statusText}`);
  }
  return (await res.json()) as DriveFileItem;
}

export async function downloadWorkspaceBackupFromDrive(): Promise<WorkspaceBackupPayload | null> {
  const existing = await findWorkspaceBackupFile();
  if (!existing) return null;
  const token = await getAccessToken({ interactive: true });
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existing.id)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (res.status === 401) {
    clearAccessToken();
    throw new Error('401 Unauthorized: Google Drive session expired. Please authorize again.');
  }
  if (!res.ok) {
    throw new Error(`Could not download workspace backup (${res.status}).`);
  }
  return (await res.json()) as WorkspaceBackupPayload;
}
