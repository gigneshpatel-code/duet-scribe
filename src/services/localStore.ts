import { AppPreferences, DailyPaperUserNotes, Notebook, PdfBook } from '../types';

const DB_NAME = 'duet-scribe-local-db';
const DB_VERSION = 2;

const STORE_BOOKS = 'books';
const STORE_PDF_BLOBS = 'pdfBlobs';
const STORE_NOTEBOOKS = 'notebooks';
const STORE_PREFS = 'prefs';
const STORE_PAPER_NOTES = 'paperNotes';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_BOOKS)) {
        db.createObjectStore(STORE_BOOKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PDF_BLOBS)) {
        db.createObjectStore(STORE_PDF_BLOBS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_NOTEBOOKS)) {
        db.createObjectStore(STORE_NOTEBOOKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PREFS)) {
        db.createObjectStore(STORE_PREFS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_PAPER_NOTES)) {
        db.createObjectStore(STORE_PAPER_NOTES, { keyPath: 'editionId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open local library storage.'));
  });
  return dbPromise;
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

export async function getAllBooks(): Promise<PdfBook[]> {
  const books = await runTx<PdfBook[]>(STORE_BOOKS, 'readonly', (s) => s.getAll());
  return books.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
}

export async function saveBookMeta(book: PdfBook): Promise<void> {
  await runTx(STORE_BOOKS, 'readwrite', (s) => s.put(book));
}

export async function saveBookWithBytes(book: PdfBook, bytes: ArrayBuffer): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_BOOKS, STORE_PDF_BLOBS], 'readwrite');
    tx.objectStore(STORE_BOOKS).put(book);
    tx.objectStore(STORE_PDF_BLOBS).put({ id: book.id, bytes: bytes.slice(0) });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getBookBytes(id: string): Promise<ArrayBuffer | null> {
  const rec = await runTx<{ id: string; bytes: ArrayBuffer } | undefined>(
    STORE_PDF_BLOBS,
    'readonly',
    (s) => s.get(id)
  );
  return rec ? rec.bytes.slice(0) : null;
}

export async function deleteBook(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_BOOKS, STORE_PDF_BLOBS], 'readwrite');
    tx.objectStore(STORE_BOOKS).delete(id);
    tx.objectStore(STORE_PDF_BLOBS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllNotebooks(): Promise<Notebook[]> {
  const list = await runTx<Notebook[]>(STORE_NOTEBOOKS, 'readonly', (s) => s.getAll());
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveNotebook(notebook: Notebook): Promise<void> {
  await runTx(STORE_NOTEBOOKS, 'readwrite', (s) => s.put(notebook));
}

export async function deleteNotebook(id: string): Promise<void> {
  await runTx(STORE_NOTEBOOKS, 'readwrite', (s) => s.delete(id));
}

export async function loadPaperNotes(editionId: string): Promise<DailyPaperUserNotes> {
  const rec = await runTx<DailyPaperUserNotes | undefined>(
    STORE_PAPER_NOTES,
    'readonly',
    (s) => s.get(editionId)
  );
  return (
    rec || {
      editionId,
      typedNotes: '',
      strokes: [],
      notes: [],
      updatedAt: Date.now(),
    }
  );
}

export async function savePaperNotes(notes: DailyPaperUserNotes): Promise<void> {
  await runTx(STORE_PAPER_NOTES, 'readwrite', (s) => s.put(notes));
}

export async function getAllPaperNotes(): Promise<DailyPaperUserNotes[]> {
  return runTx<DailyPaperUserNotes[]>(STORE_PAPER_NOTES, 'readonly', (s) => s.getAll());
}

export async function loadPreferences(): Promise<AppPreferences> {
  const rec = await runTx<{ key: string; value: AppPreferences } | undefined>(
    STORE_PREFS,
    'readonly',
    (s) => s.get('app-prefs')
  );
  return (
    rec?.value || {
      theme: 'paper',
      stylusOnly: false,
      toolbarSide: 'right',
    }
  );
}

export async function savePreferences(prefs: AppPreferences): Promise<void> {
  await runTx(STORE_PREFS, 'readwrite', (s) => s.put({ key: 'app-prefs', value: prefs }));
}

export async function isSeeded(): Promise<boolean> {
  const rec = await runTx<{ key: string; value: boolean } | undefined>(
    STORE_PREFS,
    'readonly',
    (s) => s.get('seeded-v1')
  );
  return Boolean(rec?.value);
}

export async function markSeeded(): Promise<void> {
  await runTx(STORE_PREFS, 'readwrite', (s) => s.put({ key: 'seeded-v1', value: true }));
}
