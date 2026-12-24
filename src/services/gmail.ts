import { GmailAttachment, GmailMessageDetail, GmailMessageSummary } from '../types';
import { fetchWorkspaceApi } from './googleAuth';

interface RawHeader {
  name: string;
  value: string;
}

interface RawPart {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: RawHeader[];
  body?: { size?: number; data?: string; attachmentId?: string };
  parts?: RawPart[];
}

interface RawGmailMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: RawPart;
}

function getHeader(headers: RawHeader[] | undefined, name: string): string {
  if (!headers) return '';
  const target = name.toLowerCase();
  return headers.find((h) => h.name.toLowerCase() === target)?.value || '';
}

function decodeBase64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function decodeBase64UrlToText(b64url: string): string {
  try {
    return new TextDecoder('utf-8').decode(decodeBase64UrlToBytes(b64url));
  } catch {
    return '';
  }
}

function stripHtmlToReadableText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function collectAttachments(part: RawPart | undefined, out: GmailAttachment[]): void {
  if (!part) return;
  if (part.filename && part.body?.attachmentId) {
    out.push({
      attachmentId: part.body.attachmentId,
      filename: part.filename,
      mimeType: part.mimeType || 'application/octet-stream',
      size: part.body.size || 0,
    });
  }
  if (part.parts) {
    for (const child of part.parts) collectAttachments(child, out);
  }
}

function extractBodyText(part: RawPart | undefined): string {
  if (!part) return '';
  let plain = '';
  let html = '';

  const walk = (p: RawPart) => {
    if (p.mimeType === 'text/plain' && p.body?.data && !plain) {
      plain = decodeBase64UrlToText(p.body.data);
    } else if (p.mimeType === 'text/html' && p.body?.data && !html) {
      html = decodeBase64UrlToText(p.body.data);
    }
    if (p.parts) {
      for (const child of p.parts) walk(child);
    }
  };
  walk(part);

  if (plain.trim()) return plain.trim();
  if (html.trim()) return stripHtmlToReadableText(html);
  return '';
}

function hasPdfPart(part: RawPart | undefined): boolean {
  if (!part) return false;
  if (
    part.body?.attachmentId &&
    (part.mimeType === 'application/pdf' ||
      (part.filename && part.filename.toLowerCase().endsWith('.pdf')))
  ) {
    return true;
  }
  return Boolean(part.parts?.some((p) => hasPdfPart(p)));
}

function parseSummary(msg: RawGmailMessage): GmailMessageSummary {
  const headers = msg.payload?.headers;
  const labels = msg.labelIds || [];
  return {
    id: msg.id,
    threadId: msg.threadId,
    subject: getHeader(headers, 'Subject') || '(No subject)',
    from: getHeader(headers, 'From') || 'Unknown sender',
    to: getHeader(headers, 'To') || '',
    date: getHeader(headers, 'Date') || (msg.internalDate ? new Date(Number(msg.internalDate)).toISOString() : ''),
    snippet: (msg.snippet || '')
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&'),
    isUnread: labels.includes('UNREAD'),
    isStarred: labels.includes('STARRED'),
    messageIdHeader: getHeader(headers, 'Message-ID') || undefined,
    hasPdfAttachment: hasPdfPart(msg.payload),
  };
}

export type MailFolderFilter = 'inbox' | 'unread' | 'starred' | 'sent';

export async function listGmailMessages(
  folder: MailFolderFilter = 'inbox',
  searchQuery = '',
  options: { interactive?: boolean } = { interactive: false }
): Promise<GmailMessageSummary[]> {
  const qParts: string[] = [];
  if (folder === 'inbox') qParts.push('in:inbox');
  else if (folder === 'unread') qParts.push('is:unread');
  else if (folder === 'starred') qParts.push('is:starred');
  else if (folder === 'sent') qParts.push('in:sent');

  if (searchQuery.trim()) {
    qParts.push(searchQuery.trim());
  }

  const params = new URLSearchParams({
    maxResults: '20',
    q: qParts.join(' '),
  });

  const list = await fetchWorkspaceApi<{ messages?: Array<{ id: string; threadId: string }> }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    {},
    options
  );

  const ids = (list.messages || []).slice(0, 20);
  if (ids.length === 0) return [];

  const details = await Promise.all(
    ids.map((m) =>
      fetchWorkspaceApi<RawGmailMessage>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(m.id)}?format=full`,
        {},
        { interactive: false }
      ).catch(() => null)
    )
  );

  return details.filter((d): d is RawGmailMessage => Boolean(d)).map(parseSummary);
}

export async function getGmailMessageDetail(
  messageId: string,
  options: { interactive?: boolean } = { interactive: true }
): Promise<GmailMessageDetail> {
  const msg = await fetchWorkspaceApi<RawGmailMessage>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}?format=full`,
    {},
    options
  );
  const summary = parseSummary(msg);
  const attachments: GmailAttachment[] = [];
  collectAttachments(msg.payload, attachments);
  const bodyText = extractBodyText(msg.payload) || summary.snippet;

  return {
    ...summary,
    bodyText,
    attachments,
  };
}

export async function downloadGmailAttachmentBytes(
  messageId: string,
  attachmentId: string
): Promise<ArrayBuffer> {
  const res = await fetchWorkspaceApi<{ data?: string }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`,
    {},
    { interactive: true }
  );
  if (!res.data) throw new Error('Attachment data was empty.');
  const bytes = decodeBase64UrlToBytes(res.data);
  const ab = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(ab).set(bytes);
  return ab;
}

export function encodeRfc2822ToBase64Url(params: {
  to: string;
  subject: string;
  bodyText: string;
  inReplyTo?: string;
}): string {
  const lines = [
    `To: ${params.to.trim()}`,
    `Subject: ${params.subject.trim()}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
  ];
  if (params.inReplyTo) {
    lines.push(`In-Reply-To: ${params.inReplyTo}`);
    lines.push(`References: ${params.inReplyTo}`);
  }
  lines.push('', params.bodyText);

  const mime = lines.join('\r\n');
  let bin = '';
  for (const b of new TextEncoder().encode(mime)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sendGmailMessage(params: {
  to: string;
  subject: string;
  bodyText: string;
  threadId?: string;
  inReplyTo?: string;
}): Promise<{ id: string; threadId: string }> {
  const raw = encodeRfc2822ToBase64Url(params);
  const payload: { raw: string; threadId?: string } = { raw };
  if (params.threadId) payload.threadId = params.threadId;

  return fetchWorkspaceApi<{ id: string; threadId: string }>(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    { interactive: true }
  );
}
