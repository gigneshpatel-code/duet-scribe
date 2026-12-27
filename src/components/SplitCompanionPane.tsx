import React, { useState } from 'react';
import {
  ActiveTab,
  BrowserBookmark,
  ConfirmDialogState,
  DailyPaperEdition,
  Notebook,
  PinnedWebApp,
  ThemeMode,
  WritingTool,
} from '../types';
import { CalendarView } from './CalendarView';
import { MailView } from './MailView';
import { SplitNotebookPane } from './SplitNotebookPane';
import { WorkspaceHubContent } from './WorkspaceLauncherModal';
import { GeminiChatView } from './GeminiChatView';
import { BrowserTabState, MiniBrowserView } from './MiniBrowserView';
import {
  Calendar,
  Eraser,
  Feather,
  Globe,
  LayoutGrid,
  Mail,
  PenTool,
  Sparkles,
  X,
} from 'lucide-react';

export type SplitCompanionTab =
  | 'calendar'
  | 'mail'
  | 'journal'
  | 'gemini'
  | 'browser'
  | 'workspace';

interface SplitCompanionPaneProps {
  companionTab: SplitCompanionTab;
  theme: ThemeMode;
  stylusOnly: boolean;
  journalNotebook: Notebook | null;
  pinnedApps: PinnedWebApp[];
  latestEdition: DailyPaperEdition | null;
  geminiApiKey: string;
  geminiModel: 'gemini-2.5-flash' | 'gemini-2.5-pro';
  browserBookmarks: BrowserBookmark[];
  browserTabs: BrowserTabState[];
  activeBrowserTabId: string;
  onChangeBrowserTabs: React.Dispatch<React.SetStateAction<BrowserTabState[]>>;
  onChangeActiveBrowserTabId: (id: string) => void;
  onNavigateNativeTab: (tab: ActiveTab) => void;
  onOpenUrlInApp: (urlOrQuery: string, title?: string) => void;
  onChangeCompanionTab: (tab: SplitCompanionTab) => void;
  onEnsureJournalNotebook: () => Notebook;
  onUpdateNotebook: (nb: Notebook) => void;
  onAddPinnedApp: (app: PinnedWebApp) => void;
  onRemovePinnedApp: (id: string) => void;
  onSaveGeminiKey: (key: string) => void;
  onSelectGeminiModel: (model: 'gemini-2.5-flash' | 'gemini-2.5-pro') => void;
  onClipGeminiReply: (title: string, body: string) => void;
  onAddBookmark: (bm: BrowserBookmark) => void;
  onRemoveBookmark: (id: string) => void;
  onImportPdfAttachment: (filename: string, bytes: ArrayBuffer) => Promise<void>;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onToast: (msg: string) => void;
  onClose: () => void;
}

export const SplitCompanionPane: React.FC<SplitCompanionPaneProps> = ({
  companionTab,
  theme,
  stylusOnly,
  journalNotebook,
  pinnedApps,
  latestEdition,
  geminiApiKey,
  geminiModel,
  browserBookmarks,
  browserTabs,
  activeBrowserTabId,
  onChangeBrowserTabs,
  onChangeActiveBrowserTabId,
  onNavigateNativeTab,
  onOpenUrlInApp,
  onChangeCompanionTab,
  onEnsureJournalNotebook,
  onUpdateNotebook,
  onAddPinnedApp,
  onRemovePinnedApp,
  onSaveGeminiKey,
  onSelectGeminiModel,
  onClipGeminiReply,
  onAddBookmark,
  onRemoveBookmark,
  onImportPdfAttachment,
  onRequestConfirm,
  onToast,
  onClose,
}) => {
  const [tool, setTool] = useState<WritingTool>('pen');
  const inkColor = theme === 'dark' ? '#EAE6DD' : '#1A1917';

  const tabs: Array<{ id: SplitCompanionTab; label: string; icon: React.ReactNode }> = [
    { id: 'gemini', label: 'Gemini', icon: <Sparkles className="h-3.5 w-3.5" /> },
    { id: 'browser', label: 'Web', icon: <Globe className="h-3.5 w-3.5" /> },
    { id: 'calendar', label: 'Cal', icon: <Calendar className="h-3.5 w-3.5" /> },
    { id: 'mail', label: 'Mail', icon: <Mail className="h-3.5 w-3.5" /> },
    { id: 'journal', label: 'Journal', icon: <Feather className="h-3.5 w-3.5" /> },
    { id: 'workspace', label: 'Suite', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
  ];

  const activeNb = companionTab === 'journal' ? journalNotebook || onEnsureJournalNotebook() : null;

  return (
    <section
      aria-label="Split-screen companion pane"
      className="flex h-full min-w-0 flex-col border-l"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-surface)',
      }}
    >
      {/* Split Companion Header Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-1.5 border-b px-2.5 py-2"
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        <div className="flex flex-wrap items-center gap-0.5">
          {tabs.map((t) => {
            const active = companionTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeCompanionTab(t.id)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                }}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          {companionTab === 'journal' && (
            <>
              <button
                type="button"
                onClick={() => setTool('pen')}
                aria-label="Pen"
                className="rounded-lg border p-1"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: tool === 'pen' ? 'var(--bg-subtle)' : 'transparent',
                }}
              >
                <PenTool className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTool('eraser')}
                aria-label="Eraser"
                className="rounded-lg border p-1"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: tool === 'eraser' ? 'var(--bg-subtle)' : 'transparent',
                }}
              >
                <Eraser className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Close split screen"
            aria-label="Close split screen"
            className="rounded-lg p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Companion Body */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {companionTab === 'gemini' ? (
          <GeminiChatView
            apiKey={geminiApiKey}
            model={geminiModel}
            theme={theme}
            latestEdition={latestEdition}
            compact
            onSaveApiKey={onSaveGeminiKey}
            onSelectModel={onSelectGeminiModel}
            onClipReplyToNotebook={onClipGeminiReply}
            onToast={onToast}
          />
        ) : companionTab === 'browser' ? (
          <MiniBrowserView
            theme={theme}
            bookmarks={browserBookmarks}
            tabs={browserTabs}
            activeTabId={activeBrowserTabId}
            compact
            onChangeTabs={onChangeBrowserTabs}
            onChangeActiveTabId={onChangeActiveBrowserTabId}
            onAddBookmark={onAddBookmark}
            onRemoveBookmark={onRemoveBookmark}
            onNavigateNativeTab={onNavigateNativeTab}
            onToast={onToast}
          />
        ) : companionTab === 'calendar' ? (
          <CalendarView onRequestConfirm={onRequestConfirm} onToast={onToast} />
        ) : companionTab === 'mail' ? (
          <MailView
            onRequestConfirm={onRequestConfirm}
            onImportPdfAttachment={onImportPdfAttachment}
            onToast={onToast}
          />
        ) : companionTab === 'workspace' ? (
          <div className="h-full overflow-y-auto p-4">
            <WorkspaceHubContent
              theme={theme}
              pinnedApps={pinnedApps}
              onAddPinnedApp={onAddPinnedApp}
              onRemovePinnedApp={onRemovePinnedApp}
              onOpenUrlInApp={onOpenUrlInApp}
              compact
            />
          </div>
        ) : activeNb ? (
          <div className="h-full [&>section]:w-full [&>section]:min-w-0 [&>section]:border-l-0">
            <SplitNotebookPane
              notebook={activeNb}
              theme={theme}
              tool={tool}
              inkColor={inkColor}
              highlightColor="#F5C84B"
              strokeSize={3.5}
              stylusOnly={stylusOnly}
              onUpdateNotebook={onUpdateNotebook}
              onClose={onClose}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
};
