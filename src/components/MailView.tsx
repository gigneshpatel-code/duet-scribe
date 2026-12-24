import React, { useCallback, useEffect, useState } from 'react';
import {
  ConfirmDialogState,
  GmailAttachment,
  GmailMessageDetail,
  GmailMessageSummary,
} from '../types';
import { getAccessToken, hasValidAccessToken, initGoogleAuth } from '../services/googleAuth';
import {
  downloadGmailAttachmentBytes,
  getGmailMessageDetail,
  listGmailMessages,
  MailFolderFilter,
  sendGmailMessage,
} from '../services/gmail';
import { GoogleAuthorizeButton } from './GoogleAuthorizeButton';
import {
  AlertCircle,
  ArrowLeft,
  BookDown,
  Loader2,
  Mail,
  Paperclip,
  PenSquare,
  RefreshCw,
  Reply,
  Search,
  Send,
  Star,
  X,
} from 'lucide-react';

interface MailViewProps {
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onImportPdfAttachment: (filename: string, bytes: ArrayBuffer) => Promise<void>;
  onToast: (msg: string) => void;
}

function formatSenderName(from: string): string {
  const match = from.match(/^"?([^"<]+)"?\s*</);
  if (match && match[1].trim()) return match[1].trim();
  return from.replace(/[<>]/g, '').trim();
}

function extractEmailAddress(from: string): string {
  const match = from.match(/<([^>]+)>/);
  return match ? match[1].trim() : from.trim();
}

function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export const MailView: React.FC<MailViewProps> = ({
  onRequestConfirm,
  onImportPdfAttachment,
  onToast,
}) => {
  const [connected, setConnected] = useState<boolean>(hasValidAccessToken());
  const [folder, setFolder] = useState<MailFolderFilter>('inbox');
  const [search, setSearch] = useState('');
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<GmailMessageDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [downloadingAttId, setDownloadingAttId] = useState<string | null>(null);

  const [replyText, setReplyText] = useState('');
  const [showCompose, setShowCompose] = useState(false);
  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMessages = useCallback(
    async (
      targetFolder: MailFolderFilter = folder,
      query = search,
      interactive = false
    ) => {
      setLoadingList(true);
      setErrorMsg(null);
      try {
        const list = await listGmailMessages(targetFolder, query, { interactive });
        setMessages(list);
        setConnected(true);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Not authenticated') || msg.includes('401')) {
          setConnected(false);
          if (msg.includes('401')) setErrorMsg(msg);
        } else if (msg.includes('403') || msg.includes('insufficient')) {
          setConnected(false);
          setErrorMsg(
            'Gmail permission is needed. Click "Connect Gmail" below to approve reading & sending email.'
          );
        } else {
          setErrorMsg(msg);
        }
      } finally {
        setLoadingList(false);
      }
    },
    [folder, search]
  );

  useEffect(() => {
    initGoogleAuth();
    if (hasValidAccessToken()) {
      void loadMessages('inbox', '', false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAuthorize = async (forceConsent = true) => {
    setErrorMsg(null);
    setLoadingList(true);
    try {
      await getAccessToken({
        interactive: true,
        prompt: forceConsent ? 'consent' : undefined,
      });
      setConnected(true);
      await loadMessages(folder, search, false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gmail authorization cancelled.');
      setConnected(false);
    } finally {
      setLoadingList(false);
    }
  };

  const openMessage = async (msg: GmailMessageSummary) => {
    setSelectedId(msg.id);
    setReplyText('');
    setLoadingDetail(true);
    setErrorMsg(null);
    try {
      const full = await getGmailMessageDetail(msg.id, { interactive: false });
      setDetail(full);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load email message.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSaveAttachmentToLibrary = async (att: GmailAttachment) => {
    if (!detail) return;
    setDownloadingAttId(att.attachmentId);
    try {
      const bytes = await downloadGmailAttachmentBytes(detail.id, att.attachmentId);
      await onImportPdfAttachment(att.filename, bytes);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not download PDF attachment.');
    } finally {
      setDownloadingAttId(null);
    }
  };

  const requestSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !replyText.trim()) return;
    const recipient = extractEmailAddress(detail.from);
    const subject = detail.subject.toLowerCase().startsWith('re:')
      ? detail.subject
      : `Re: ${detail.subject}`;
    const body = replyText.trim();

    onRequestConfirm({
      title: 'Send Email Reply?',
      actionLabel: 'Send Gmail reply',
      targetName: `${recipient} — ${subject}`,
      itemCount: 1,
      description: `Confirm to send your reply to ${recipient} from your Gmail account.`,
      confirmText: 'Send Reply',
      onConfirm: async () => {
        try {
          await sendGmailMessage({
            to: recipient,
            subject,
            bodyText: body,
            threadId: detail.threadId,
            inReplyTo: detail.messageIdHeader,
          });
          setReplyText('');
          onToast(`Reply sent to ${recipient}.`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to send reply.';
          setErrorMsg(msg);
          onToast(msg);
        }
      },
    });
  };

  const requestSendCompose = (e: React.FormEvent) => {
    e.preventDefault();
    const to = composeTo.trim();
    const subject = composeSubject.trim() || '(No subject)';
    const body = composeBody.trim();
    if (!to || !body) return;

    onRequestConfirm({
      title: 'Send New Email?',
      actionLabel: 'Send Gmail message',
      targetName: `${to} — ${subject}`,
      itemCount: 1,
      description: `Confirm to send this email to ${to} from your Gmail account.`,
      confirmText: 'Send Email',
      onConfirm: async () => {
        try {
          await sendGmailMessage({ to, subject, bodyText: body });
          setShowCompose(false);
          setComposeTo('');
          setComposeSubject('');
          setComposeBody('');
          onToast(`Email sent to ${to}.`);
          if (folder === 'sent') void loadMessages('sent', search, false);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to send email.';
          setErrorMsg(msg);
          onToast(msg);
        }
      },
    });
  };

  const pdfAttachments = (detail?.attachments || []).filter(
    (a) => a.mimeType === 'application/pdf' || a.filename.toLowerCase().endsWith('.pdf')
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <header
        className="border-b px-5 py-4 sm:px-8"
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif-scribe text-2xl font-medium tracking-tight sm:text-3xl">
              Mail
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              Calm paper inbox for Gmail — read, reply, compose &amp; send PDF attachments to your shelf
            </p>
          </div>

          {connected && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadMessages(folder, search, false)}
                aria-label="Refresh Gmail"
                className="rounded-xl border p-2 transition hover:bg-black/5"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <RefreshCw className={`h-4 w-4 ${loadingList ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setShowCompose(true)}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium shadow-sm transition hover:opacity-90"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                <PenSquare className="h-4 w-4" />
                <span>Compose</span>
              </button>
            </div>
          )}
        </div>

        {connected && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['inbox', 'Inbox'],
                  ['unread', 'Unread'],
                  ['starred', 'Starred'],
                  ['sent', 'Sent'],
                ] as Array<[MailFolderFilter, string]>
              ).map(([id, label]) => {
                const active = folder === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setFolder(id);
                      setSelectedId(null);
                      setDetail(null);
                      void loadMessages(id, search, false);
                    }}
                    className="rounded-full px-3.5 py-1.5 text-xs font-medium transition"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                      color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadMessages(folder, search, false);
              }}
              className="flex items-center gap-2 rounded-xl border px-3 py-1.5"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              <Search className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Gmail..."
                className="w-40 bg-transparent text-sm outline-none sm:w-56"
              />
            </form>
          </div>
        )}
      </header>

      {/* Error banner */}
      {errorMsg && (
        <div
          role="alert"
          className="mx-5 mt-4 flex items-start gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs sm:mx-8"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div className="flex-1 text-red-700 dark:text-red-300">
            <p className="font-medium">{errorMsg}</p>
            {(errorMsg.includes('403') || errorMsg.includes('permission') || errorMsg.includes('401')) && (
              <button
                type="button"
                onClick={() => void handleAuthorize(true)}
                className="mt-2 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
              >
                Connect Gmail Now
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      {!connected ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div
            className="w-full max-w-md rounded-2xl border p-8 text-center"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <Mail className="mx-auto h-11 w-11" style={{ color: 'var(--accent-warm)' }} />
            <h2 className="font-serif-scribe mt-3 text-2xl font-medium">Connect Your Gmail</h2>
            <p
              className="mt-2 text-sm leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              Read and reply to your emails in a distraction-free paper view, compose messages, and
              send PDF attachments straight onto your Duet Scribe bookshelf.
            </p>
            <div className="mt-6 flex justify-center">
              <GoogleAuthorizeButton
                onClick={() => void handleAuthorize(true)}
                disabled={loadingList}
                label={loadingList ? 'Connecting...' : 'Connect Gmail'}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 overflow-hidden">
          {/* Left Message List */}
          <div
            className={`w-full shrink-0 overflow-y-auto border-r md:w-80 lg:w-96 ${
              selectedId ? 'hidden md:block' : 'block'
            }`}
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            {loadingList && messages.length === 0 ? (
              <div className="flex items-center justify-center py-14 text-sm" style={{ color: 'var(--text-muted)' }}>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading messages...
              </div>
            ) : messages.length === 0 ? (
              <div className="p-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
                No emails found in this view.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                {messages.map((msg) => {
                  const active = selectedId === msg.id;
                  return (
                    <button
                      key={msg.id}
                      type="button"
                      onClick={() => void openMessage(msg)}
                      className="block w-full px-4 py-3.5 text-left transition hover:bg-black/[0.03]"
                      style={{
                        backgroundColor: active ? 'var(--bg-subtle)' : 'transparent',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          {msg.isUnread && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: 'var(--accent-warm)' }}
                            />
                          )}
                          <span
                            className={`truncate text-xs ${
                              msg.isUnread ? 'font-semibold' : 'font-medium'
                            }`}
                          >
                            {formatSenderName(msg.from)}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {msg.hasPdfAttachment && (
                            <Paperclip className="h-3 w-3" style={{ color: 'var(--accent-warm)' }} />
                          )}
                          {msg.isStarred && <Star className="h-3 w-3 fill-amber-500 text-amber-500" />}
                          <span>{formatShortDate(msg.date)}</span>
                        </div>
                      </div>
                      <div
                        className={`font-serif-scribe mt-1 line-clamp-1 text-sm ${
                          msg.isUnread ? 'font-semibold' : 'font-medium'
                        }`}
                      >
                        {msg.subject}
                      </div>
                      <p
                        className="mt-0.5 line-clamp-2 text-xs leading-relaxed"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {msg.snippet}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Paper Reading Pane */}
          <div
            className={`paper-surface flex-1 overflow-y-auto p-4 sm:p-8 ${
              selectedId ? 'block' : 'hidden md:block'
            }`}
          >
            {!selectedId ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <Mail className="h-10 w-10" style={{ color: 'var(--text-muted)' }} />
                <p className="font-serif-scribe mt-3 text-xl font-medium">
                  Select an email to read
                </p>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  PDF attachments can be sent straight to your Library bookshelf with one tap.
                </p>
              </div>
            ) : loadingDetail ? (
              <div className="flex h-full items-center justify-center gap-2 text-sm" style={{ color: 'var(--text-muted)' }}>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Opening message...</span>
              </div>
            ) : detail ? (
              <div
                className="mx-auto max-w-3xl rounded-2xl border p-5 sm:p-8"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  boxShadow: 'var(--shadow-soft)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(null);
                    setDetail(null);
                  }}
                  className="mb-3 inline-flex items-center gap-1 text-xs font-medium md:hidden"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to messages</span>
                </button>

                <h2 className="font-serif-scribe text-2xl font-semibold leading-snug">
                  {detail.subject}
                </h2>
                <div
                  className="mt-2 space-y-0.5 border-b pb-4 text-xs"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <div>
                    <strong>From:</strong> {detail.from}
                  </div>
                  {detail.to && (
                    <div>
                      <strong>To:</strong> {detail.to}
                    </div>
                  )}
                  <div style={{ color: 'var(--text-muted)' }}>{detail.date}</div>
                </div>

                {/* PDF Attachments Bar */}
                {pdfAttachments.length > 0 && (
                  <div
                    className="mt-4 rounded-xl border p-3.5"
                    style={{
                      borderColor: 'var(--accent-warm)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  >
                    <div className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: 'var(--accent-warm)' }}>
                      PDF Attachments ({pdfAttachments.length})
                    </div>
                    <div className="mt-2 space-y-2">
                      {pdfAttachments.map((att) => (
                        <div
                          key={att.attachmentId}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <span className="flex items-center gap-1.5 font-medium">
                            <Paperclip className="h-3.5 w-3.5" />
                            <span>{att.filename}</span>
                          </span>
                          <button
                            type="button"
                            disabled={downloadingAttId === att.attachmentId}
                            onClick={() => void handleSaveAttachmentToLibrary(att)}
                            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white transition hover:opacity-90 disabled:opacity-50"
                            style={{ backgroundColor: 'var(--accent-warm)' }}
                          >
                            {downloadingAttId === att.attachmentId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <BookDown className="h-3.5 w-3.5" />
                            )}
                            <span>Send PDF to Library</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Message Body */}
                <div className="mt-5 whitespace-pre-wrap text-sm leading-7" style={{ color: 'var(--text-primary)' }}>
                  {detail.bodyText}
                </div>

                {/* Quick Reply Box */}
                <form
                  onSubmit={requestSendReply}
                  className="mt-8 border-t pt-5"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    <Reply className="h-3.5 w-3.5" />
                    <span>Reply to {formatSenderName(detail.from)}</span>
                  </div>
                  <textarea
                    rows={4}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write your reply..."
                    className="mt-2 w-full rounded-xl border p-3.5 text-sm leading-relaxed outline-none"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <div className="mt-2.5 flex justify-end">
                    <button
                      type="submit"
                      disabled={!replyText.trim()}
                      className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition hover:opacity-90 disabled:opacity-45"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-contrast)',
                      }}
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Send Reply</span>
                    </button>
                  </div>
                </form>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Compose New Email Modal */}
      {showCompose && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setShowCompose(false)}
        >
          <form
            onSubmit={requestSendCompose}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border p-6 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif-scribe text-2xl font-medium">Compose Email</h2>
              <button
                type="button"
                onClick={() => setShowCompose(false)}
                className="rounded-lg p-1.5 hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  To
                </label>
                <input
                  type="email"
                  required
                  autoFocus
                  value={composeTo}
                  onChange={(e) => setComposeTo(e.target.value)}
                  placeholder="recipient@example.com"
                  className="mt-1 w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div>
                <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Subject
                </label>
                <input
                  type="text"
                  required
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder="Subject line"
                  className="mt-1 w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div>
                <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Message
                </label>
                <textarea
                  rows={6}
                  required
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  placeholder="Write your email..."
                  className="mt-1 w-full rounded-xl border p-3.5 text-sm leading-relaxed outline-none"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCompose(false)}
                className="rounded-xl border px-4 py-2 text-sm font-medium"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-medium"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                <Send className="h-3.5 w-3.5" />
                <span>Review &amp; Send</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
