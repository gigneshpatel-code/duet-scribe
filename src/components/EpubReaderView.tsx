import React, { useEffect, useState } from 'react';
import { PdfBook, ThemeMode } from '../types';
import { parseEpubBook, ParsedEpub } from '../services/epubUtils';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  List,
  Loader2,
  Type,
  X,
} from 'lucide-react';

interface EpubReaderViewProps {
  book: PdfBook;
  epubBytes: ArrayBuffer;
  theme: ThemeMode;
  onUpdateBook: (next: PdfBook) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export const EpubReaderView: React.FC<EpubReaderViewProps> = ({
  book,
  epubBytes,
  onUpdateBook,
  onBack,
  onToast,
}) => {
  const [parsed, setParsed] = useState<ParsedEpub | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chapterIndex, setChapterIndex] = useState<number>(Math.max(0, (book.currentPage || 1) - 1));
  const [showToc, setShowToc] = useState(false);
  const [showTypography, setShowTypography] = useState(false);

  const [fontSize, setFontSize] = useState<number>(19);
  const [lineHeight, setLineHeight] = useState<number>(1.8);
  const [fontFamily, setFontFamily] = useState<'serif' | 'sans'>('serif');
  const [maxWidth, setMaxWidth] = useState<'narrow' | 'medium' | 'wide'>('medium');

  useEffect(() => {
    let active = true;
    setError(null);
    parseEpubBook(epubBytes, book.title)
      .then((res) => {
        if (!active) return;
        setParsed(res);
        setChapterIndex((prev) => Math.min(prev, res.chapters.length - 1));
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to open EPUB book.');
      });
    return () => {
      active = false;
    };
  }, [epubBytes, book.title]);

  const totalChapters = parsed?.chapters.length || book.pageCount || 1;
  const currentChapter = parsed?.chapters[chapterIndex] || null;
  const pageNum = chapterIndex + 1;

  const goChapter = (idx: number) => {
    const clamped = Math.max(0, Math.min(totalChapters - 1, idx));
    setChapterIndex(clamped);
    onUpdateBook({
      ...book,
      currentPage: clamped + 1,
      pageCount: totalChapters,
      lastOpenedAt: Date.now(),
      updatedAt: Date.now(),
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') goChapter(chapterIndex + 1);
      else if (e.key === 'ArrowLeft') goChapter(chapterIndex - 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterIndex, totalChapters]);

  const isBookmarked = book.bookmarks.includes(pageNum);
  const toggleBookmark = () => {
    const next = isBookmarked
      ? book.bookmarks.filter((p) => p !== pageNum)
      : [...book.bookmarks, pageNum].sort((a, b) => a - b);
    onUpdateBook({ ...book, bookmarks: next, updatedAt: Date.now() });
    onToast(isBookmarked ? `Removed bookmark on chapter ${pageNum}` : `Bookmarked chapter ${pageNum}`);
  };

  const widthClass =
    maxWidth === 'narrow' ? 'max-w-xl' : maxWidth === 'wide' ? 'max-w-4xl' : 'max-w-2xl';

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {/* Top Reader Bar */}
      <header
        className="z-20 flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2.5 sm:px-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-medium transition hover:bg-black/5"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Library</span>
          </button>
          <div className="h-5 w-px" style={{ backgroundColor: 'var(--border-hairline)' }} />
          <div className="min-w-0">
            <h1 className="font-serif-scribe truncate text-base font-medium sm:text-lg">
              {book.title}
            </h1>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Chapter {pageNum} of {totalChapters} • EPUB
            </p>
          </div>
        </div>

        <div className="relative flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowTypography((v) => !v)}
            title="Reading typography"
            className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium hover:bg-black/5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: showTypography ? 'var(--bg-subtle)' : 'transparent',
            }}
          >
            <Type className="h-4 w-4" />
            <span className="hidden sm:inline">Aa</span>
          </button>

          <button
            type="button"
            onClick={toggleBookmark}
            title={isBookmarked ? 'Remove bookmark' : 'Bookmark chapter'}
            className="rounded-xl border p-2 hover:bg-black/5"
            style={{
              borderColor: 'var(--border-hairline)',
              color: isBookmarked ? 'var(--accent-warm)' : 'var(--text-primary)',
            }}
          >
            <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setShowToc((v) => !v)}
            title="Table of contents"
            className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium hover:bg-black/5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: showToc ? 'var(--bg-subtle)' : 'transparent',
            }}
          >
            <List className="h-4 w-4" />
            <span className="hidden sm:inline">Chapters</span>
          </button>

          {/* Typography Popover */}
          {showTypography && (
            <div
              className="absolute top-12 right-0 z-40 w-64 space-y-3.5 rounded-2xl border p-4 shadow-2xl"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div>
                <div className="text-[10px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                  Font Size ({fontSize}px)
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFontSize((s) => Math.max(14, s - 2))}
                    className="flex-1 rounded-lg border py-1 text-xs font-semibold"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontSize((s) => Math.min(30, s + 2))}
                    className="flex-1 rounded-lg border py-1 text-sm font-semibold"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    A+
                  </button>
                </div>
              </div>

              <div>
                <div className="text-[10px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                  Typeface
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFontFamily('serif')}
                    className="font-serif-scribe rounded-lg border py-1.5 text-xs font-medium"
                    style={{
                      borderColor: fontFamily === 'serif' ? 'var(--accent)' : 'var(--border-hairline)',
                      backgroundColor: fontFamily === 'serif' ? 'var(--bg-subtle)' : 'transparent',
                    }}
                  >
                    Literary Serif
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontFamily('sans')}
                    className="rounded-lg border py-1.5 text-xs font-medium"
                    style={{
                      borderColor: fontFamily === 'sans' ? 'var(--accent)' : 'var(--border-hairline)',
                      backgroundColor: fontFamily === 'sans' ? 'var(--bg-subtle)' : 'transparent',
                    }}
                  >
                    Clean Sans
                  </button>
                </div>
              </div>

              <div>
                <div className="text-[10px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                  Line Spacing &amp; Width
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-1">
                  {(['narrow', 'medium', 'wide'] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setMaxWidth(w)}
                      className="rounded-lg border py-1 text-[11px] capitalize"
                      style={{
                        borderColor: maxWidth === w ? 'var(--accent)' : 'var(--border-hairline)',
                        backgroundColor: maxWidth === w ? 'var(--bg-subtle)' : 'transparent',
                      }}
                    >
                      {w}
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={1.4}
                  max={2.2}
                  step={0.1}
                  value={lineHeight}
                  onChange={(e) => setLineHeight(Number(e.target.value))}
                  aria-label="Line height"
                  className="mt-2 w-full accent-amber-700"
                />
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Reading Canvas */}
      <div className="paper-surface flex-1 overflow-y-auto px-5 py-8 sm:px-10">
        {error ? (
          <div
            role="alert"
            className="mx-auto mt-10 max-w-md rounded-2xl border p-6 text-center"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <BookOpen className="mx-auto h-8 w-8 text-red-600" />
            <p className="mt-2 text-sm font-medium">{error}</p>
          </div>
        ) : !currentChapter ? (
          <div className="flex h-full items-center justify-center gap-2 text-sm" style={{ color: 'var(--text-muted)' }}>
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Opening EPUB book...</span>
          </div>
        ) : (
          <article
            className={`mx-auto rounded-2xl border px-6 py-8 sm:px-12 sm:py-12 ${widthClass} ${
              fontFamily === 'serif' ? 'font-serif-scribe' : ''
            }`}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-book)',
              fontSize: `${fontSize}px`,
              lineHeight,
            }}
          >
            <div className="mb-6 border-b pb-3 text-center text-xs tracking-widest uppercase" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
              {currentChapter.title}
            </div>
            <div className="space-y-4">
              {currentChapter.blocks.map((b, i) => {
                if (b.type === 'h1') {
                  return (
                    <h1 key={i} className="mt-4 text-[1.6em] font-semibold leading-tight">
                      {b.text}
                    </h1>
                  );
                }
                if (b.type === 'h2') {
                  return (
                    <h2 key={i} className="mt-4 text-[1.3em] font-semibold leading-snug">
                      {b.text}
                    </h2>
                  );
                }
                if (b.type === 'h3') {
                  return (
                    <h3 key={i} className="mt-3 text-[1.12em] font-semibold">
                      {b.text}
                    </h3>
                  );
                }
                if (b.type === 'blockquote') {
                  return (
                    <blockquote
                      key={i}
                      className="border-l-2 pl-4 italic"
                      style={{ borderColor: 'var(--accent-warm)', color: 'var(--text-secondary)' }}
                    >
                      {b.text}
                    </blockquote>
                  );
                }
                if (b.type === 'li') {
                  return (
                    <p key={i} className="pl-5">
                      • {b.text}
                    </p>
                  );
                }
                return (
                  <p key={i} className="text-justify">
                    {b.text}
                  </p>
                );
              })}
            </div>
          </article>
        )}
      </div>

      {/* Chapter Navigation Footer */}
      <footer
        className="z-20 flex items-center justify-between gap-4 border-t px-4 py-2.5 sm:px-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <button
          type="button"
          disabled={chapterIndex <= 0}
          onClick={() => goChapter(chapterIndex - 1)}
          className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium disabled:opacity-35"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Prev Chapter</span>
        </button>

        <span className="text-xs font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>
          Chapter {pageNum} / {totalChapters}
        </span>

        <button
          type="button"
          disabled={chapterIndex >= totalChapters - 1}
          onClick={() => goChapter(chapterIndex + 1)}
          className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium disabled:opacity-35"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <span>Next Chapter</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </footer>

      {/* Table of Contents Drawer */}
      {showToc && parsed && (
        <aside
          className="fixed top-14 right-0 bottom-12 z-30 flex w-80 max-w-[90vw] flex-col border-l shadow-2xl"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div
            className="flex items-center justify-between border-b px-4 py-3"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <h2 className="font-serif-scribe text-lg font-medium">Table of Contents</h2>
            <button type="button" onClick={() => setShowToc(false)} className="rounded-lg p-1 hover:bg-black/5">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 divide-y overflow-y-auto" style={{ borderColor: 'var(--border-hairline)' }}>
            {parsed.chapters.map((ch, idx) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  goChapter(idx);
                  setShowToc(false);
                }}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs transition hover:bg-black/5"
                style={{
                  backgroundColor: idx === chapterIndex ? 'var(--bg-subtle)' : 'transparent',
                }}
              >
                <span className="line-clamp-1 font-medium">
                  {idx + 1}. {ch.title}
                </span>
                {book.bookmarks.includes(idx + 1) && (
                  <Bookmark className="h-3.5 w-3.5 shrink-0 fill-current" style={{ color: 'var(--accent-warm)' }} />
                )}
              </button>
            ))}
          </div>
        </aside>
      )}
    </div>
  );
};
