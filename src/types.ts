export type ThemeMode = 'paper' | 'sepia' | 'dark';

export type ActiveTab = 'library' | 'notebooks' | 'drive';

export type WritingTool =
  | 'pen'
  | 'fountain'
  | 'pencil'
  | 'highlighter'
  | 'eraser'
  | 'note'
  | 'hand';

export type PaperTemplate =
  | 'blank'
  | 'lined'
  | 'wide-lined'
  | 'dot-grid'
  | 'grid'
  | 'cornell'
  | 'planner'
  | 'music';

export interface StrokePoint {
  /** Normalized 0..1 x coordinate */
  x: number;
  /** Normalized 0..1 y coordinate */
  y: number;
  /** Stylus pressure 0.1..1.0 */
  p: number;
}

export interface InkStroke {
  id: string;
  tool: 'pen' | 'fountain' | 'pencil' | 'highlighter';
  color: string;
  /** Base width relative to 1000px page width */
  size: number;
  points: StrokePoint[];
}

export type StickyNoteColor = 'amber' | 'sage' | 'sky' | 'rose';

export interface StickyNote {
  id: string;
  /** Normalized 0..1 position */
  x: number;
  y: number;
  text: string;
  color: StickyNoteColor;
  createdAt: number;
  updatedAt: number;
}

export interface PageAnnotation {
  strokes: InkStroke[];
  notes: StickyNote[];
}

export interface NotebookPage {
  id: string;
  template: PaperTemplate;
  strokes: InkStroke[];
  notes: StickyNote[];
}

export interface Notebook {
  id: string;
  title: string;
  folder: string;
  coverTone: 'charcoal' | 'linen' | 'sage' | 'terracotta' | 'slate';
  pages: NotebookPage[];
  currentPageIndex: number;
  createdAt: number;
  updatedAt: number;
  driveFileId?: string;
  driveSyncedAt?: number;
}

export interface PdfBook {
  id: string;
  title: string;
  author: string;
  source: 'local' | 'drive' | 'starter';
  folder?: string;
  driveFileId?: string;
  fileSize: number;
  pageCount: number;
  currentPage: number;
  bookmarks: number[];
  annotations: Record<number, PageAnnotation>;
  coverDataUrl?: string;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
  parents?: string[];
  parentId?: string;
}

export interface DriveFolderItem {
  id: string;
  name: string;
  modifiedTime?: string;
}

export interface AppPreferences {
  theme: ThemeMode;
  stylusOnly: boolean;
  toolbarSide: 'left' | 'right';
  googleClientId?: string;
}

export interface ConfirmDialogState {
  title: string;
  actionLabel: string;
  targetName: string;
  itemCount: number;
  description: string;
  confirmText?: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}
