import { DriveFileItem } from '../types';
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
        reject(new Error('Google Picker script did not finish loading. Refresh the page and try again.'));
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

export async function listDrivePdfFiles(
  searchQuery = '',
  options: { interactive?: boolean } = { interactive: false }
): Promise<DriveFileItem[]> {
  const escaped = searchQuery.trim().replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const qParts = ["mimeType = 'application/pdf'", 'trashed = false'];
  if (escaped) {
    qParts.push(`name contains '${escaped}'`);
  }
  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '40',
  });

  const data = await fetchWorkspaceApi<{ files?: DriveFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {},
    options
  );
  return data.files || [];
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
      'This PDF needs per-file permission. Use "Pick PDF from Google Drive" to select it directly so Duet Scribe can open it.'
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
  const metadata = existingFileId
    ? { name: filename, mimeType: 'application/pdf' }
    : { name: filename, mimeType: 'application/pdf' };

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
    throw new Error(`Google Drive upload failed (${res.status}): ${(await res.text()) || res.statusText}`);
  }
  return (await res.json()) as DriveFileItem;
}

export async function openGoogleDrivePdfPicker(): Promise<DriveFileItem | null> {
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

    const pdfView = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
    pdfView.setMimeTypes('application/pdf');
    pdfView.setIncludeFolders(true);

    const builder = new pickerApi.PickerBuilder();
    builder.addView(pdfView);
    builder.setOAuthToken(accessToken);
    builder.setOrigin(pickerOrigin);
    builder.setTitle('Choose a PDF book from Google Drive');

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
        const doc = data.docs[0];
        resolve({
          id: doc.id,
          name: doc.name,
          mimeType: doc.mimeType || 'application/pdf',
          size: doc.sizeBytes ? String(doc.sizeBytes) : undefined,
        });
      } else if (data.action === pickerApi.Action.CANCEL) {
        resolve(null);
      }
    });

    builder.build().setVisible(true);
  });
}
