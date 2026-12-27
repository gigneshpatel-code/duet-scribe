export type ThemeMode = 'paper' | 'sepia' | 'dark' | 'eink';

export type ActiveTab =
  | 'desk'
  | 'library'
  | 'papers'
  | 'calendar'
  | 'mail'
  | 'notebooks'
  | 'gemini'
  | 'browser'
  | 'drive';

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
  | 'daily-journal'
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

export interface NotebookPageClip {
  title: string;
  source: string;
  subtitle?: string;
  body: string;
  url?: string;
  accent?: 'crimson' | 'amber' | 'sage';
}

export interface NotebookPage {
  id: string;
  template: PaperTemplate;
  dateKey?: string;
  heading?: string;
  clipping?: NotebookPageClip;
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
  format?: 'pdf' | 'epub';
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
  shortcutDetails?: {
    targetId: string;
    targetMimeType: string;
  };
}

export interface DriveFolderItem {
  id: string;
  name: string;
  modifiedTime?: string;
}

export type WorkMode = 'all' | 'work' | 'reading' | 'briefing';

export type AmbientSoundMode = 'off' | 'rain' | 'brown';

export interface PinnedWebApp {
  id: string;
  name: string;
  url: string;
  color: string;
}

export interface WorkspaceFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface PinnedSpotifyItem {
  id: string;
  title: string;
  subtitle?: string;
  /** Normalized Spotify embed URL e.g. https://open.spotify.com/embed/playlist/... */
  embedUrl: string;
  sourceUrl: string;
}

export interface BrowserBookmark {
  id: string;
  title: string;
  url: string;
}

export interface GeminiChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export interface LastActivityItem {
  kind: 'book' | 'notebook' | 'papers';
  id: string;
  title: string;
  subtitle: string;
  page?: number;
  updatedAt: number;
}

export interface AppPreferences {
  theme: ThemeMode;
  stylusOnly: boolean;
  toolbarSide: 'left' | 'right';
  sidebarCollapsed?: boolean;
  googleClientId?: string;
  sendToFolderId?: string;
  sendToFolderName?: string;
  workMode?: WorkMode;
  pinnedApps?: PinnedWebApp[];
  geminiApiKey?: string;
  geminiModel?: 'gemini-2.5-flash' | 'gemini-2.5-pro';
  spotifyItems?: PinnedSpotifyItem[];
  activeSpotifyEmbedUrl?: string;
  browserBookmarks?: BrowserBookmark[];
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

export interface DailyPaperArticle {
  id: string;
  title: string;
  source: string;
  publishedAt: string;
  summary: string;
  expanded: string;
  url: string;
}

export interface DailyPaperSection {
  id: string;
  roman: string;
  title: string;
  subtitle: string;
  articles: DailyPaperArticle[];
}

export interface DailyPaperWeather {
  location: string;
  tempC: number;
  highC: number;
  lowC: number;
  condition: string;
}

export interface DailyPaperMarketItem {
  label: string;
  value: string;
  changePct?: string;
  direction?: 'up' | 'down' | 'flat';
}

export interface DailyPaperEdition {
  id: string;
  dateKey: string;
  displayDate: string;
  period: 'morning' | 'evening';
  editionLabel: string;
  editionNumber: number;
  generatedAt: string;
  leadHeadline: string;
  weather?: DailyPaperWeather;
  markets?: DailyPaperMarketItem[];
  sections: DailyPaperSection[];
}

export interface DailyPapersFeed {
  updatedAt: string;
  currentEditionId: string;
  editions: DailyPaperEdition[];
}

export interface DailyPaperUserNotes {
  editionId: string;
  typedNotes: string;
  strokes: InkStroke[];
  notes: StickyNote[];
  updatedAt: number;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  startIso: string;
  endIso?: string;
  isAllDay: boolean;
  location?: string;
  description?: string;
  htmlLink?: string;
}

export interface GmailAttachment {
  attachmentId: string;
  filename: string;
  mimeType: string;
  size: number;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
  isUnread: boolean;
  isStarred: boolean;
  messageIdHeader?: string;
  hasPdfAttachment: boolean;
}

export interface GmailMessageDetail extends GmailMessageSummary {
  bodyText: string;
  attachments: GmailAttachment[];
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  due?: string;
  status: 'needsAction' | 'completed';
  updated?: string;
}

export interface WorkspaceBackupPayload {
  version: 1;
  exportedAt: string;
  notebooks: Notebook[];
  paperNotes: DailyPaperUserNotes[];
  pinnedApps?: PinnedWebApp[];
  spotifyItems?: PinnedSpotifyItem[];
  browserBookmarks?: BrowserBookmark[];
  bookMeta: Array<{
    title: string;
    driveFileId?: string;
    folder?: string;
    currentPage: number;
    bookmarks: number[];
    annotations: Record<number, PageAnnotation>;
    updatedAt: number;
  }>;
}
