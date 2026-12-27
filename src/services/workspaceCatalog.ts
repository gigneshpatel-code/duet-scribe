import { PinnedWebApp } from '../types';

export interface WorkspaceSuiteApp {
  id: string;
  name: string;
  shortDesc: string;
  url: string;
  accent: string;
  bgTint: string;
  category: 'core' | 'communicate' | 'organize';
  /** Short monogram/badge label */
  badge: string;
}

export const GOOGLE_WORKSPACE_APPS: WorkspaceSuiteApp[] = [
  {
    id: 'gdocs',
    name: 'Google Docs',
    shortDesc: 'Documents & proposals',
    url: 'https://docs.google.com/document/u/0/',
    accent: '#2B6CB0',
    bgTint: '#EBF4FF',
    category: 'core',
    badge: 'Doc',
  },
  {
    id: 'gsheets',
    name: 'Google Sheets',
    shortDesc: 'Spreadsheets & models',
    url: 'https://docs.google.com/spreadsheets/u/0/',
    accent: '#237A4B',
    bgTint: '#E8F6EE',
    category: 'core',
    badge: 'Sht',
  },
  {
    id: 'gslides',
    name: 'Google Slides',
    shortDesc: 'Decks & presentations',
    url: 'https://docs.google.com/presentation/u/0/',
    accent: '#C47B17',
    bgTint: '#FEF5E4',
    category: 'core',
    badge: 'Sld',
  },
  {
    id: 'gdrive',
    name: 'Google Drive',
    shortDesc: 'All cloud folders',
    url: 'https://drive.google.com/drive/my-drive',
    accent: '#2B7A78',
    bgTint: '#E6F5F4',
    category: 'core',
    badge: 'Drv',
  },
  {
    id: 'gmeet',
    name: 'Google Meet',
    shortDesc: 'Video meetings',
    url: 'https://meet.google.com/',
    accent: '#0F766E',
    bgTint: '#E6F7F5',
    category: 'communicate',
    badge: 'Mt',
  },
  {
    id: 'gmail_web',
    name: 'Gmail Web',
    shortDesc: 'Full Gmail client',
    url: 'https://mail.google.com/',
    accent: '#B9382C',
    bgTint: '#FDECEB',
    category: 'communicate',
    badge: 'Gm',
  },
  {
    id: 'gcal_web',
    name: 'Calendar Web',
    shortDesc: 'Full schedule view',
    url: 'https://calendar.google.com/',
    accent: '#2563EB',
    bgTint: '#EAF1FE',
    category: 'organize',
    badge: 'Cal',
  },
  {
    id: 'gkeep',
    name: 'Google Keep',
    shortDesc: 'Quick lists & memos',
    url: 'https://keep.google.com/',
    accent: '#B7791F',
    bgTint: '#FEF7E0',
    category: 'organize',
    badge: 'Kp',
  },
  {
    id: 'gchat',
    name: 'Google Chat',
    shortDesc: 'Direct & space messages',
    url: 'https://chat.google.com/',
    accent: '#15803D',
    bgTint: '#E8F7ED',
    category: 'communicate',
    badge: 'Ch',
  },
  {
    id: 'gforms',
    name: 'Google Forms',
    shortDesc: 'Surveys & intake',
    url: 'https://docs.google.com/forms/u/0/',
    accent: '#6B46C1',
    bgTint: '#F3EEFC',
    category: 'organize',
    badge: 'Frm',
  },
  {
    id: 'gcontacts',
    name: 'Contacts',
    shortDesc: 'People & directory',
    url: 'https://contacts.google.com/',
    accent: '#1D4ED8',
    bgTint: '#EAEFFE',
    category: 'organize',
    badge: 'Cnt',
  },
];

export const WORKSPACE_QUICK_CREATE: Array<{
  id: string;
  label: string;
  url: string;
  accent: string;
}> = [
  { id: 'new_doc', label: '+ New Doc', url: 'https://docs.new', accent: '#2B6CB0' },
  { id: 'new_sheet', label: '+ New Sheet', url: 'https://sheets.new', accent: '#237A4B' },
  { id: 'new_slide', label: '+ New Slide', url: 'https://slides.new', accent: '#C47B17' },
  { id: 'new_meet', label: '+ New Meet', url: 'https://meet.new', accent: '#0F766E' },
  { id: 'new_form', label: '+ New Form', url: 'https://forms.new', accent: '#6B46C1' },
];

export const SUGGESTED_WORK_APPS: Array<Omit<PinnedWebApp, 'id'>> = [
  { name: 'Gemini', url: 'https://gemini.google.com/', color: '#2563EB' },
  { name: 'WhatsApp Web', url: 'https://web.whatsapp.com/', color: '#15803D' },
  { name: 'Slack', url: 'https://app.slack.com/', color: '#6B21A8' },
  { name: 'Teams', url: 'https://teams.microsoft.com/', color: '#4338CA' },
  { name: 'Notion', url: 'https://www.notion.so/', color: '#262522' },
  { name: 'LinkedIn', url: 'https://www.linkedin.com/', color: '#0A66C2' },
];

export function describeWorkspaceMime(mimeType: string): {
  label: string;
  color: string;
  bg: string;
} {
  if (mimeType === 'application/vnd.google-apps.spreadsheet') {
    return { label: 'Sheet', color: '#237A4B', bg: '#E8F6EE' };
  }
  if (mimeType === 'application/vnd.google-apps.presentation') {
    return { label: 'Slide', color: '#C47B17', bg: '#FEF5E4' };
  }
  return { label: 'Doc', color: '#2B6CB0', bg: '#EBF4FF' };
}

export function normalizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}
