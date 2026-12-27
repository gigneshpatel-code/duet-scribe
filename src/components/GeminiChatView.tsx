import React, { useEffect, useRef, useState } from 'react';
import { DailyPaperEdition, GeminiChatMessage, ThemeMode } from '../types';
import { sendGeminiChatMessage } from '../services/geminiClient';
import {
  AlertCircle,
  BookMarked,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  Newspaper,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';

const STORAGE_KEY = 'duet_scribe_gemini_chat_v1';

interface GeminiChatViewProps {
  apiKey: string;
  model: 'gemini-2.5-flash' | 'gemini-2.5-pro';
  theme: ThemeMode;
  latestEdition: DailyPaperEdition | null;
  compact?: boolean;
  onSaveApiKey: (key: string) => void;
  onSelectModel: (model: 'gemini-2.5-flash' | 'gemini-2.5-pro') => void;
  onClipReplyToNotebook: (title: string, body: string) => void;
  onToast: (msg: string) => void;
}

const STARTER_PROMPTS = [
  'Draft a concise, polite executive email reply',
  'Help me plan my top 3 priorities for today',
  'Summarize and extract key takeaways from text I paste',
  'Explain a financial or news topic in 3 short paragraphs',
];

export const GeminiChatView: React.FC<GeminiChatViewProps> = ({
  apiKey,
  model,
  theme,
  latestEdition,
  compact = false,
  onSaveApiKey,
  onSelectModel,
  onClipReplyToNotebook,
  onToast,
}) => {
  const [messages, setMessages] = useState<GeminiChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as GeminiChatMessage[];
    } catch {
      // Ignore storage error
    }
    return [];
  });
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showKeySetup, setShowKeySetup] = useState<boolean>(!apiKey);
  const [keyDraft, setKeyDraft] = useState(apiKey);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [includeBriefingContext, setIncludeBriefingContext] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setKeyDraft(apiKey);
    if (apiKey) setShowKeySetup(false);
  }, [apiKey]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // Ignore quota errors
    }
  }, [messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: theme === 'eink' ? 'auto' : 'smooth' });
  }, [messages.length, sending, theme]);

  const isEink = theme === 'eink';

  const openGeminiPopup = () => {
    window.open(
      'https://gemini.google.com/',
      'duet_scribe_gemini_web',
      'popup=yes,width=980,height=740,noopener,noreferrer'
    );
  };

  const handleSend = async (customText?: string) => {
    const text = (customText ?? input).trim();
    if (!text || sending) return;
    if (!apiKey.trim()) {
      setShowKeySetup(true);
      setError('Add a free Gemini API key below (takes 10 seconds) or tap "Gemini Web".');
      return;
    }

    setError(null);
    setInput('');
    const userMsg: GeminiChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now(),
    };
    const prevHistory = messages;
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      let systemContext: string | undefined;
      if (includeBriefingContext && latestEdition) {
        const headlines = latestEdition.sections
          .flatMap((s) => s.articles.slice(0, 3).map((a) => `- [${a.source}] ${a.title}: ${a.summary}`))
          .join('\n');
        systemContext = `Today's Daily Papers (${latestEdition.displayDate} — ${latestEdition.editionLabel}):\n${headlines}`;
      }

      const replyText = await sendGeminiChatMessage({
        apiKey,
        model,
        history: prevHistory,
        userText: text,
        systemContext,
      });

      const modelMsg: GeminiChatMessage = {
        id: `m_${Date.now()}`,
        role: 'model',
        text: replyText,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach Gemini.');
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      onToast('Could not copy text.');
    }
  };

  const handleClear = () => {
    setMessages([]);
    setError(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    onToast('Started a fresh Gemini conversation.');
  };

  return (
    <div
      className="flex h-full flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      {/* Top Gemini Header */}
      <header
        className={`flex flex-wrap items-center justify-between gap-2 border-b ${
          compact ? 'px-3.5 py-2.5' : 'px-5 py-3.5 sm:px-8'
        }`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-xl"
            style={{
              backgroundColor: isEink ? '#000000' : '#2563EB',
              color: '#FFFFFF',
            }}
          >
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h1 className={`font-serif-scribe font-medium leading-none ${compact ? 'text-base' : 'text-xl sm:text-2xl'}`}>
              Gemini
            </h1>
            {!compact && (
              <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                Direct AI assistant for work, writing &amp; research
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={model}
            onChange={(e) => onSelectModel(e.target.value as 'gemini-2.5-flash' | 'gemini-2.5-pro')}
            aria-label="Gemini model"
            className="rounded-xl border px-2.5 py-1.5 text-xs font-medium outline-none"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
          >
            <option value="gemini-2.5-flash">Gemini 2.5 Flash (Fast)</option>
            <option value="gemini-2.5-pro">Gemini 2.5 Pro (Deep)</option>
          </select>

          <button
            type="button"
            onClick={() => setShowKeySetup((v) => !v)}
            title="Configure Gemini API key"
            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium hover:bg-black/5"
            style={{
              borderColor: !apiKey ? 'var(--accent-warm)' : 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{apiKey ? 'API Key' : 'Set Key'}</span>
          </button>

          <button
            type="button"
            onClick={openGeminiPopup}
            title="Open Gemini Web in a clean window"
            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Gemini Web</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              title="New conversation"
              aria-label="Clear conversation"
              className="rounded-xl border p-1.5 hover:bg-black/5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Local API Key Configuration Card */}
      {showKeySetup && (
        <div
          className="border-b px-4 py-4 sm:px-8"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="mx-auto max-w-3xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold">Connect Direct In-App Gemini Chat</div>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
                style={{ color: isEink ? '#000000' : '#2563EB' }}
              >
                <span>Get a free Gemini API key in Google AI Studio</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Your key stays saved privately on this Chromebook only and talks directly to Google&rsquo;s
              Gemini API — or tap <strong>Gemini Web</strong> above to open your Gemini account in a
              clean window without a key.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSaveApiKey(keyDraft.trim());
                setShowKeySetup(false);
                onToast(keyDraft.trim() ? 'Gemini API key saved locally.' : 'Cleared Gemini API key.');
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="Paste your Gemini API key (AIza...)"
                className="min-w-[220px] flex-1 rounded-xl border px-3.5 py-2 text-xs outline-none"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                className="rounded-xl px-4 py-2 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                Save Key
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Conversation Thread */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-8">
        <div className="mx-auto max-w-3xl space-y-4">
          {messages.length === 0 ? (
            <div className="py-8 text-center">
              <div
                className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
                style={{
                  backgroundColor: isEink ? '#EDEDED' : 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <Sparkles className="h-5 w-5" style={{ color: isEink ? '#000000' : '#2563EB' }} />
              </div>
              <h2 className="font-serif-scribe mt-3 text-2xl font-medium">
                How can I help with your work today?
              </h2>
              <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                Ask questions, draft emails, summarize readings, or clip replies straight into your
                Notebooks.
              </p>

              <div className="mt-6 grid gap-2 sm:grid-cols-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void handleSend(prompt)}
                    className="rounded-2xl border p-3.5 text-left text-xs leading-relaxed transition hover:-translate-y-0.5"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl border px-4 py-3 text-sm leading-relaxed ${
                      isUser ? '' : 'w-full sm:w-auto'
                    }`}
                    style={{
                      backgroundColor: isUser ? 'var(--accent)' : 'var(--bg-surface)',
                      color: isUser ? 'var(--accent-contrast)' : 'var(--text-primary)',
                      borderColor: isUser ? 'transparent' : 'var(--border-hairline)',
                    }}
                  >
                    <div className="whitespace-pre-wrap break-words">{msg.text}</div>

                    {!isUser && (
                      <div
                        className="mt-2.5 flex flex-wrap items-center gap-2 border-t pt-2 text-[11px]"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                      >
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.text)}
                          className="inline-flex items-center gap-1 hover:underline"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>
                        <span>·</span>
                        <button
                          type="button"
                          onClick={() =>
                            onClipReplyToNotebook(
                              msg.text.split('\n')[0].replace(/^#+\s*/, '').slice(0, 65) ||
                                'Gemini Note',
                              msg.text
                            )
                          }
                          className="inline-flex items-center gap-1 hover:underline"
                        >
                          <BookMarked className="h-3 w-3" />
                          <span>Save to Notebook</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Gemini is thinking...</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* Bottom Composer */}
      <div
        className="border-t px-4 py-3 sm:px-8"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="mx-auto max-w-3xl">
          {latestEdition && (
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIncludeBriefingContext((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition"
                style={{
                  borderColor: includeBriefingContext ? 'var(--accent-warm)' : 'var(--border-hairline)',
                  backgroundColor: includeBriefingContext ? 'var(--bg-subtle)' : 'transparent',
                  color: includeBriefingContext ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                <Newspaper className="h-3 w-3" />
                <span>
                  {includeBriefingContext
                    ? 'Daily Papers context attached'
                    : "Attach today's Daily Papers context"}
                </span>
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex items-end gap-2"
          >
            <textarea
              rows={compact ? 1 : 2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Ask Gemini anything... (Enter to send, Shift+Enter for new line)"
              className="max-h-36 flex-1 resize-none rounded-2xl border px-3.5 py-2.5 text-sm outline-none"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message to Gemini"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition hover:opacity-90 disabled:opacity-40"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
