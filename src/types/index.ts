/* ---------------- Spotify / playback ---------------- */

export interface Track {
  id: string;
  name: string;
  artists: string[];
  album: string;
  durationMs: number;
  artwork: { large: string | null; small: string | null };
  url: string | null;
  explicit: boolean;
  trackNumber: number | null;
  releaseYear: string | null;
}

export interface Device {
  id: string | null;
  name: string;
  type: string;
  volume: number | null;
  supportsVolume: boolean;
}

export type RepeatMode = "off" | "track" | "context";

export type PlaybackSnapshot =
  | { kind: "idle" }
  | {
      kind: "active";
      itemType: "track" | "episode" | "ad" | "unknown";
      track: Track | null;
      isPlaying: boolean;
      progressMs: number;
      device: Device | null;
      shuffle: boolean;
      repeat: RepeatMode;
      /** Actions Spotify says are currently disallowed (e.g. "skipping_prev"). */
      disallows: string[];
    };

export interface SpotifyProfile {
  id: string;
  displayName: string | null;
  image: string | null;
}

/* ---------------- Lyrics ---------------- */

export interface LyricWord {
  time: number;
  end: number;
  text: string;
}

export type LyricLine =
  | { kind: "line"; time: number; end: number; text: string; words?: LyricWord[] }
  /** Instrumental passage (from an empty .lrc line or a long intro). */
  | { kind: "gap"; time: number; end: number };

export interface LyricsDoc {
  lines: LyricLine[];
  /** True only if the provider supplied genuine word-level timestamps. */
  hasWordTiming: boolean;
  meta: Partial<Record<"ti" | "ar" | "al" | "length" | "by", string>>;
}

export type LyricsState =
  | { status: "idle" }
  | { status: "loading"; trackId: string }
  | { status: "synced"; trackId: string; doc: LyricsDoc; source: LyricsSource; approximate?: boolean; rough?: boolean; /** Original LRC text. */ raw?: string }
  | { status: "plain"; trackId: string; text: string; source: LyricsSource }
  | { status: "instrumental"; trackId: string; source: LyricsSource | null }
  | { status: "unavailable"; trackId: string; reason: "not-found" | "disabled" | "episode" }
  | { status: "error"; trackId: string; message: string };

export interface LyricsSource {
  provider: string;
  providerName: string;
  attribution: string;
  id: string | number;
}

/* ---------------- Theme ---------------- */

export type ThemeId = "album" | "sunset" | "purple" | "aurora" | "dark" | "light";
export type FontId = "geist" | "inter" | "manrope";
export type Palette = [string, string, string];
