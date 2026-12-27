import React, { useState } from 'react';
import { PinnedSpotifyItem, ThemeMode } from '../types';
import {
  ChevronDown,
  ExternalLink,
  Music2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';

export const DEFAULT_SPOTIFY_PRESETS: PinnedSpotifyItem[] = [
  {
    id: 'sp_piano',
    title: 'Peaceful Piano',
    subtitle: 'Calm reading & writing',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX4sWSpwq3LiO?utm_source=generator',
    sourceUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO',
  },
  {
    id: 'sp_lofi',
    title: 'Lo-Fi Beats',
    subtitle: 'Steady desk focus',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn?utm_source=generator',
    sourceUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn',
  },
  {
    id: 'sp_focus',
    title: 'Deep Focus',
    subtitle: 'Ambient work flow',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWZeKCadgRdKQ?utm_source=generator',
    sourceUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ',
  },
  {
    id: 'sp_jazz',
    title: 'Jazz Vibes',
    subtitle: 'Warm coffeehouse notes',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX0SM0LYsmbMT?utm_source=generator',
    sourceUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX0SM0LYsmbMT',
  },
  {
    id: 'sp_classical',
    title: 'Classical Reading',
    subtitle: 'Timeless paper study',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWWEJlAGA9gs0?utm_source=generator',
    sourceUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWWEJlAGA9gs0',
  },
];

export function parseSpotifyToEmbedUrl(raw: string): { embedUrl: string; sourceUrl: string } | null {
  const input = raw.trim();
  if (!input) return null;

  // Handle spotify:playlist:<id> URIs
  const uriMatch = input.match(/^spotify:(playlist|album|track|episode|show|artist):([a-zA-Z0-9]+)$/i);
  if (uriMatch) {
    const [, kind, id] = uriMatch;
    return {
      embedUrl: `https://open.spotify.com/embed/${kind.toLowerCase()}/${id}?utm_source=generator`,
      sourceUrl: `https://open.spotify.com/${kind.toLowerCase()}/${id}`,
    };
  }

  // Handle https://open.spotify.com/(intl-xx/)?(embed/)?(playlist|album|track|episode|show|artist)/<id>
  try {
    const u = new URL(input.startsWith('http') ? input : `https://${input}`);
    if (!u.hostname.toLowerCase().includes('spotify.com')) return null;
    const parts = u.pathname.split('/').filter(Boolean);
    const kindIdx = parts.findIndex((p) =>
      ['playlist', 'album', 'track', 'episode', 'show', 'artist'].includes(p.toLowerCase())
    );
    if (kindIdx < 0 || !parts[kindIdx + 1]) return null;
    const kind = parts[kindIdx].toLowerCase();
    const id = parts[kindIdx + 1];
    return {
      embedUrl: `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator`,
      sourceUrl: `https://open.spotify.com/${kind}/${id}`,
    };
  } catch {
    return null;
  }
}

interface SpotifyDockProps {
  /** Whether the Spotify iframe has been activated at least once (stays mounted once true so audio never stops!) */
  mounted: boolean;
  /** Whether the drawer panel is currently expanded on screen */
  expanded: boolean;
  theme: ThemeMode;
  activeEmbedUrl: string;
  userItems: PinnedSpotifyItem[];
  onCollapse: () => void;
  onCloseCompletely: () => void;
  onSelectEmbedUrl: (url: string) => void;
  onAddSpotifyItem: (item: PinnedSpotifyItem) => void;
  onRemoveSpotifyItem: (id: string) => void;
  onToast: (msg: string) => void;
}

export const SpotifyDock: React.FC<SpotifyDockProps> = ({
  mounted,
  expanded,
  theme,
  activeEmbedUrl,
  userItems,
  onCollapse,
  onCloseCompletely,
  onSelectEmbedUrl,
  onAddSpotifyItem,
  onRemoveSpotifyItem,
  onToast,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [urlInput, setUrlInput] = useState('');

  if (!mounted) return null;

  const isDark = theme === 'dark';
  const isEink = theme === 'eink';
  const resolvedEmbed = activeEmbedUrl || DEFAULT_SPOTIFY_PRESETS[0].embedUrl;
  const themedEmbedSrc = isDark
    ? `${resolvedEmbed}${resolvedEmbed.includes('?') ? '&' : '?'}theme=0`
    : resolvedEmbed;

  const allItems = [...userItems, ...DEFAULT_SPOTIFY_PRESETS];
  const currentItem =
    allItems.find((item) => item.embedUrl === resolvedEmbed) || DEFAULT_SPOTIFY_PRESETS[0];

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseSpotifyToEmbedUrl(urlInput);
    if (!parsed) {
      onToast('Paste any Spotify Playlist, Album, Track, or Podcast link.');
      return;
    }
    const created: PinnedSpotifyItem = {
      id: `sp_user_${Date.now()}`,
      title: titleInput.trim() || 'My Spotify Pin',
      subtitle: 'Pinned playlist',
      embedUrl: parsed.embedUrl,
      sourceUrl: parsed.sourceUrl,
    };
    onAddSpotifyItem(created);
    onSelectEmbedUrl(created.embedUrl);
    setTitleInput('');
    setUrlInput('');
    setShowAddForm(false);
    onToast(`Added "${created.title}" to Spotify Player.`);
  };

  return (
    <div
      aria-label="Spotify Music Player"
      className={`fixed right-3 bottom-14 z-40 w-[370px] max-w-[94vw] overflow-hidden rounded-3xl border shadow-2xl transition-all sm:right-4 sm:bottom-4 ${
        expanded
          ? 'pointer-events-auto translate-y-0 opacity-100'
          : 'pointer-events-none translate-y-4 opacity-0'
      }`}
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: isEink ? '#000000' : 'var(--border-hairline)',
        // Keep height compact & off-flow when hidden, while preserving iframe DOM so audio never stops!
        visibility: expanded ? 'visible' : 'hidden',
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between border-b px-4 py-3"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white"
            style={{ backgroundColor: isEink ? '#000000' : '#1DB954' }}
          >
            <Music2 className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold">{currentItem.title}</div>
            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              Spotify · Keeps playing while minimized
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            title="Paste any Spotify playlist, album, or podcast link"
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-medium hover:bg-black/5"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
          >
            <Plus className="h-3 w-3" />
            <span>Add</span>
          </button>

          <a
            href={currentItem.sourceUrl || 'https://open.spotify.com/'}
            target="_blank"
            rel="noopener noreferrer"
            title="Open full Spotify Web"
            className="rounded-lg p-1.5 hover:bg-black/5"
            style={{ color: 'var(--text-muted)' }}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={onCollapse}
            title="Minimize (keep music playing)"
            aria-label="Minimize Spotify player"
            className="rounded-lg p-1.5 hover:bg-black/5"
          >
            <ChevronDown className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onCloseCompletely}
            title="Stop & close Spotify player"
            aria-label="Stop Spotify player"
            className="rounded-lg p-1.5 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Add Custom Spotify Link Form */}
      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="space-y-2 border-b p-3"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          <input
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="Label (e.g., My Morning Playlist, Huberman Podcast)"
            className="w-full rounded-xl border px-3 py-1.5 text-xs outline-none"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
          />
          <div className="flex gap-1.5">
            <input
              type="text"
              required
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste Spotify playlist, album, track or show URL..."
              className="flex-1 rounded-xl border px-3 py-1.5 text-xs outline-none"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              className="rounded-xl px-3 py-1.5 text-xs font-medium text-white"
              style={{ backgroundColor: isEink ? '#000000' : '#1DB954' }}
            >
              Play
            </button>
          </div>
        </form>
      )}

      {/* Playlist / Station Pills */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto border-b px-3 py-2"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        {userItems.map((item) => {
          const active = item.embedUrl === resolvedEmbed;
          return (
            <div
              key={item.id}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border py-0.5 pr-1.5 pl-2.5 text-[11px] font-medium"
              style={{
                borderColor: active ? (isEink ? '#000000' : '#1DB954') : 'var(--border-hairline)',
                backgroundColor: active ? 'var(--bg-subtle)' : 'var(--bg-surface)',
              }}
            >
              <button type="button" onClick={() => onSelectEmbedUrl(item.embedUrl)}>
                {item.title}
              </button>
              <button
                type="button"
                onClick={() => onRemoveSpotifyItem(item.id)}
                aria-label={`Remove ${item.title}`}
                className="opacity-50 hover:text-red-600 hover:opacity-100"
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            </div>
          );
        })}

        {DEFAULT_SPOTIFY_PRESETS.map((item) => {
          const active = item.embedUrl === resolvedEmbed;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectEmbedUrl(item.embedUrl)}
              className="shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition"
              style={{
                borderColor: active ? (isEink ? '#000000' : '#1DB954') : 'var(--border-hairline)',
                backgroundColor: active ? 'var(--bg-subtle)' : 'var(--bg-surface)',
                color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              {item.title}
            </button>
          );
        })}
      </div>

      {/* Live Official Spotify Embed Player */}
      <div className="p-2.5">
        <iframe
          src={themedEmbedSrc}
          title="Spotify Player"
          width="100%"
          height="352"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          className="rounded-2xl border-0"
        />
      </div>
    </div>
  );
};
