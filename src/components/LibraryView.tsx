import React, { useRef, useState } from 'react';
import { DailyPaperEdition, PdfBook } from '../types';
import {
  BookOpen,
  Bookmark,
  Cloud,
  FileUp,
  Grid2X2,
  Highlighter,
  List,
  Moon,
  Newspaper,
  PenLine,
  Search,
  StickyNote as StickyNoteIcon,
  Sun,
  Trash2,
} from 'lucide-react';

interface LibraryViewProps {
  books: PdfBook[];
  loading: boolean;
  latestEdition: DailyPaperEdition | null;
  onOpenDailyPaper: (editionId?: string) => void;
  onOpenBook: (book: PdfBook, targetPage?: number) => void;
  onImportLocalFiles: (files: FileList | File[]) => Promise<void>;
  onOpenDriveTab: () => void;
  onDeleteBook: (book: PdfBook) => void;
}

type FilterMode = 'all' | 'annotated' | 'highlights' | 'drive' | 'local';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function countBookAnnotations(book: PdfBook): number {
  return Object.values(book.annotations || {}).reduce(
    (acc, a) => acc + (a.strokes?.length || 0) + (a.notes?.length || 0),
    0
  );
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  books,
  loading,
  latestEdition,
  onOpenDailyPaper,
  onOpenBook,
  onImportLocalFiles,
  onOpenDriveTab,
  onDeleteBook,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [isDragging, setIsDragging] = useState(false);
  const [importing, setImporting] = useState(false);

  const folders = Array.from(
    new Set(books.map((b) => b.folder?.trim()).filter((f): f is string => Boolean(f)))
  ).sort((a, b) => a.localeCompare(b));

  const handleFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setImporting(true);
    try {
      await onImportLocalFiles(files);
    } finally {
      setImporting(false);
    }
  };

  const filteredBooks = books.filter((b) => {
    const q = search.trim().toLowerCase();
    if (
      q &&
      !b.title.toLowerCase().includes(q) &&
      !b.author.toLowerCase().includes(q) &&
      !(b.folder && b.folder.toLowerCase().includes(q))
    ) {
      return false;
    }
    if (selectedFolder !== 'all' && b.folder !== selectedFolder) return false;
    if (filter === 'annotated') return countBookAnnotations(b) > 0 || b.bookmarks.length > 0;
    if (filter === 'drive') return b.source === 'drive';
    if (filter === 'local') return b.source === 'local' || b.source === 'starter';
    return true;
  });

  // Aggregate Reading Highlights & Notes across all books for the Highlights digest view
  const allHighlights = books.flatMap((book) => {
    const items: Array<{
      id: string;
      book: PdfBook;
      page: number;
      kind: 'note' | 'bookmark' | 'highlight';
      text: string;
      color?: string;
      updatedAt: number;
    }> = [];

    for (const [pgStr, ann] of Object.entries(book.annotations || {})) {
      const page = Number(pgStr);
      for (const note of ann.notes || []) {
        items.push({
          id: `n_${book.id}_${note.id}`,
          book,
          page,
          kind: 'note',
          text: note.text.trim() || '(Sticky note)',
          color: note.color,
          updatedAt: note.updatedAt || book.updatedAt,
        });
      }
      const highlightCount = (ann.strokes || []).filter((s) => s.tool === 'highlighter').length;
      if (highlightCount > 0) {
        items.push({
          id: `h_${book.id}_${page}`,
          book,
          page,
          kind: 'highlight',
          text: `${highlightCount} highlighted ${highlightCount === 1 ? 'passage' : 'passages'} on page ${page}`,
          updatedAt: book.updatedAt,
        });
      }
    }

    for (const pg of book.bookmarks || []) {
      items.push({
        id: `bm_${book.id}_${pg}`,
        book,
        page: pg,
        kind: 'bookmark',
        text: `Bookmarked ${book.format === 'epub' ? 'Chapter' : 'Page'} ${pg}`,
        updatedAt: book.updatedAt,
      });
    }

    return items;
  }).filter((item) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.text.toLowerCase().includes(q) ||
      item.book.title.toLowerCase().includes(q) ||
      item.book.author.toLowerCase().includes(q)
    );
  }).sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div
      className="flex h-full flex-col overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        void handleFiles(e.dataTransfer.files);
      }}
    >
      {/* Top Library Header */}
      <div
        className="border-b px-5 py-4 sm:px-8"
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif-scribe text-2xl font-medium tracking-tight sm:text-3xl">
              Your Library
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              {books.length} {books.length === 1 ? 'book' : 'books'} (PDF &amp; EPUB) ready for reading &amp; stylus markup
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf,application/epub+zip,.epub"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={onOpenDriveTab}
              className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition hover:opacity-85"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            >
              <Cloud className="h-4 w-4" style={{ color: 'var(--accent-warm)' }} />
              <span>Google Drive</span>
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium shadow-sm transition hover:opacity-90 disabled:opacity-60"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              <FileUp className="h-4 w-4" />
              <span>{importing ? 'Importing...' : 'Import PDF / EPUB'}</span>
            </button>
          </div>
        </div>

        {/* Search & filters */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'All Books'],
                ['highlights', `Highlights (${allHighlights.length})`],
                ['annotated', 'Annotated'],
                ['drive', 'Google Drive'],
                ['local', 'On Device'],
              ] as Array<[FilterMode, string]>
            ).map(([key, label]) => {
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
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

          <div className="flex items-center gap-2">
            <div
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
                placeholder="Search titles..."
                className="w-36 bg-transparent text-sm outline-none sm:w-48"
                style={{ color: 'var(--text-primary)' }}
              />
            </div>

            <div
              className="flex rounded-xl border p-0.5"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid bookshelf view"
                className="rounded-lg p-1.5 transition"
                style={{
                  backgroundColor: viewMode === 'grid' ? 'var(--bg-subtle)' : 'transparent',
                }}
              >
                <Grid2X2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List bookshelf view"
                className="rounded-lg p-1.5 transition"
                style={{
                  backgroundColor: viewMode === 'list' ? 'var(--bg-subtle)' : 'transparent',
                }}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Folder / Collection shelves (shown when books have Drive folders) */}
        {folders.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <span className="mr-1 text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              Folders:
            </span>
            <button
              type="button"
              onClick={() => setSelectedFolder('all')}
              className="rounded-full px-3 py-1 text-[11px] font-medium transition"
              style={{
                backgroundColor: selectedFolder === 'all' ? 'var(--accent-warm)' : 'var(--bg-subtle)',
                color: selectedFolder === 'all' ? '#FFFFFF' : 'var(--text-secondary)',
              }}
            >
              All Folders
            </button>
            {folders.map((folderName) => {
              const active = selectedFolder === folderName;
              return (
                <button
                  key={folderName}
                  type="button"
                  onClick={() => setSelectedFolder(folderName)}
                  className="rounded-full px-3 py-1 text-[11px] font-medium transition"
                  style={{
                    backgroundColor: active ? 'var(--accent-warm)' : 'var(--bg-subtle)',
                    color: active ? '#FFFFFF' : 'var(--text-secondary)',
                  }}
                >
                  {folderName}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Drag & drop overlay */}
      {isDragging && (
        <div
          className="pointer-events-none fixed inset-4 z-40 flex items-center justify-center rounded-3xl border-2 border-dashed backdrop-blur-sm"
          style={{
            borderColor: 'var(--accent-warm)',
            backgroundColor: 'color-mix(in srgb, var(--bg-app) 88%, transparent)',
          }}
        >
          <div className="text-center">
            <FileUp className="mx-auto h-10 w-10" style={{ color: 'var(--accent-warm)' }} />
            <p className="font-serif-scribe mt-2 text-2xl font-medium">
              Drop PDF files onto your shelf
            </p>
          </div>
        </div>
      )}

      {/* Bookshelf Content */}
      <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8">
        {/* Prime Minister's Daily Papers Red-Box Card pinned to the shelf */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onOpenDailyPaper(latestEdition?.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenDailyPaper(latestEdition?.id);
            }
          }}
          className="mb-7 flex cursor-pointer flex-col justify-between gap-4 rounded-2xl border p-5 text-[#FAF6EE] transition-transform duration-200 hover:-translate-y-0.5 sm:flex-row sm:items-center"
          style={{
            background: 'linear-gradient(135deg, #6E1E24 0%, #521419 100%)',
            borderColor: 'rgba(222, 189, 133, 0.4)',
            boxShadow: 'var(--shadow-book)',
          }}
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold tracking-[0.2em] uppercase text-[#E5C998]">
              <span className="inline-flex items-center gap-1">
                {latestEdition?.period === 'evening' ? (
                  <Moon className="h-3 w-3" />
                ) : (
                  <Sun className="h-3 w-3" />
                )}
                <span>{latestEdition?.editionLabel || 'Morning & Evening Editions'}</span>
              </span>
              <span className="opacity-50">•</span>
              <span>{latestEdition?.displayDate || 'Delivered 7:00 AM & 9:00 PM'}</span>
            </div>

            <h2 className="font-serif-scribe mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
              THE DAILY PAPERS
            </h2>
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#F2E9DB]/85 sm:text-sm">
              {latestEdition?.leadHeadline
                ? `Lead Dispatch: ${latestEdition.leadHeadline}`
                : 'Your daily Red-Box briefing: Google Calendar diary, global headlines, financial markets, and stylus notes.'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-xl border border-[#E5C998]/45 bg-[#FAF6EE] px-4 py-2.5 text-xs font-semibold text-[#521419] shadow-sm">
              <Newspaper className="h-4 w-4" />
              <span>Open Today&rsquo;s Paper</span>
            </span>
          </div>
        </div>

        {filter === 'highlights' ? (
          allHighlights.length === 0 ? (
            <div
              className="mx-auto mt-10 max-w-md rounded-2xl border p-8 text-center"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <Highlighter className="mx-auto h-10 w-10" style={{ color: 'var(--text-muted)' }} />
              <h2 className="font-serif-scribe mt-3 text-xl font-medium">
                No reading highlights yet
              </h2>
              <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
                Highlight passages, drop margin sticky notes, or bookmark pages in any PDF or EPUB
                book — they&rsquo;ll gather here automatically.
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-4xl space-y-3">
              {allHighlights.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenBook(item.book, item.page)}
                  className="flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition hover:-translate-y-0.5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    boxShadow: 'var(--shadow-soft)',
                  }}
                >
                  <div
                    className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color:
                        item.kind === 'bookmark'
                          ? 'var(--accent-warm)'
                          : item.kind === 'highlight'
                            ? '#B87A14'
                            : 'var(--text-primary)',
                    }}
                  >
                    {item.kind === 'bookmark' ? (
                      <Bookmark className="h-4 w-4" />
                    ) : item.kind === 'highlight' ? (
                      <Highlighter className="h-4 w-4" />
                    ) : (
                      <StickyNoteIcon className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-serif-scribe truncate text-sm font-semibold">
                        {item.book.title}
                      </span>
                      <span
                        className="shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {item.book.format === 'epub' ? 'Chapter' : 'Page'} {item.page}
                      </span>
                    </div>
                    <p
                      className="mt-1.5 line-clamp-3 text-sm leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {item.text}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )
        ) : loading ? (
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="aspect-[3/4] animate-pulse rounded-xl"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              />
            ))}
          </div>
        ) : filteredBooks.length === 0 ? (
          <div
            className="mx-auto mt-10 max-w-md rounded-2xl border p-8 text-center"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <BookOpen className="mx-auto h-10 w-10" style={{ color: 'var(--text-muted)' }} />
            <h2 className="font-serif-scribe mt-3 text-xl font-medium">No matching books</h2>
            <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
              Import a PDF from your Chromebook Files app or bring one in from Google Drive.
            </p>
            <div className="mt-5 flex justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl px-4 py-2 text-sm font-medium"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                Import PDF
              </button>
              <button
                type="button"
                onClick={onOpenDriveTab}
                className="rounded-xl border px-4 py-2 text-sm font-medium"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                Open Google Drive
              </button>
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {filteredBooks.map((book) => {
              const progress = Math.max(
                1,
                Math.round((book.currentPage / Math.max(1, book.pageCount)) * 100)
              );
              const annCount = countBookAnnotations(book);

              return (
                <div key={book.id} className="group flex flex-col">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenBook(book)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenBook(book);
                      }
                    }}
                    className="relative aspect-[3/4] w-full cursor-pointer overflow-hidden rounded-r-xl rounded-l-[4px] border transition-transform duration-200 group-hover:-translate-y-1"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-elevated)',
                      boxShadow: 'var(--shadow-book)',
                    }}
                  >
                    {/* Subtle book spine crease */}
                    <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-3 bg-gradient-to-r from-black/15 via-black/5 to-transparent" />

                    {book.coverDataUrl ? (
                      <img
                        src={book.coverDataUrl}
                        alt={book.title}
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex h-full flex-col justify-between p-5">
                        <span
                          className="text-[10px] font-semibold tracking-widest uppercase"
                          style={{ color: 'var(--accent-warm)' }}
                        >
                          PDF BOOK
                        </span>
                        <div>
                          <div className="font-serif-scribe line-clamp-3 text-lg font-medium leading-snug">
                            {book.title}
                          </div>
                          <div
                            className="mt-1 truncate text-xs"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {book.author}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Top badges */}
                    <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1">
                      {book.source === 'drive' && (
                        <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                          Drive
                        </span>
                      )}
                      {book.bookmarks.length > 0 && (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-600/90 text-white shadow">
                          <Bookmark className="h-3 w-3 fill-current" />
                        </span>
                      )}
                    </div>

                    {/* Delete button on hover */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteBook(book);
                      }}
                      title="Remove from library"
                      aria-label={`Remove ${book.title}`}
                      className="absolute right-2 bottom-2 z-10 rounded-lg bg-black/65 p-1.5 text-white opacity-0 transition group-hover:opacity-100 hover:bg-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Book metadata */}
                  <div className="mt-2.5 px-0.5">
                    <button
                      type="button"
                      onClick={() => onOpenBook(book)}
                      className="font-serif-scribe line-clamp-1 text-left text-[15px] font-medium hover:underline"
                    >
                      {book.title}
                    </button>
                    <div
                      className="mt-0.5 flex items-center justify-between text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span>
                        Page {book.currentPage}/{book.pageCount}
                      </span>
                      <span className="flex items-center gap-1">
                        {annCount > 0 && (
                          <span
                            className="inline-flex items-center gap-0.5"
                            style={{ color: 'var(--accent-warm)' }}
                          >
                            <PenLine className="h-3 w-3" />
                            {annCount}
                          </span>
                        )}
                        <span>{progress}%</span>
                      </span>
                    </div>
                    <div
                      className="mt-1.5 h-1 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--bg-subtle)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${progress}%`,
                          backgroundColor: 'var(--accent-warm)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            className="divide-y overflow-hidden rounded-2xl border"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            {filteredBooks.map((book) => {
              const annCount = countBookAnnotations(book);
              const progress = Math.round((book.currentPage / Math.max(1, book.pageCount)) * 100);
              return (
                <div
                  key={book.id}
                  onClick={() => onOpenBook(book)}
                  className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5 transition hover:bg-black/[0.03]"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div
                      className="h-14 w-10 shrink-0 overflow-hidden rounded border"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      {book.coverDataUrl ? (
                        <img
                          src={book.coverDataUrl}
                          alt={book.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <BookOpen className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-serif-scribe truncate text-base font-medium">
                        {book.title}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                        <span>{book.author}</span>
                        <span>•</span>
                        <span>
                          Page {book.currentPage} of {book.pageCount} ({progress}%)
                        </span>
                        <span>•</span>
                        <span>{formatBytes(book.fileSize)}</span>
                        {annCount > 0 && (
                          <span style={{ color: 'var(--accent-warm)' }}>• {annCount} marks</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {book.source === 'drive' && (
                      <span
                        className="rounded-full border px-2.5 py-0.5 text-[11px]"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                      >
                        Google Drive
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteBook(book);
                      }}
                      aria-label={`Remove ${book.title}`}
                      className="rounded-lg p-2 transition hover:bg-red-500/10 hover:text-red-600"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
