/**
 * "This PC" playback source.
 *
 * Polls Windows' media session (via Rust) every 300 ms — a local call, no
 * network — so a song change is noticed almost immediately. Works with any
 * player that reports to Windows (Spotify desktop, Apple Music, YouTube Music
 * in a browser, VLC…), with no login and no Spotify developer app.
 */
import { invoke } from "@tauri-apps/api/core";
import type { PlaybackSnapshot } from "../../types";
import type { PollerEvents } from "../spotify/poller";

interface MediaSnapshot {
  sourceApp: string;
  title: string;
  artist: string;
  album: string;
  playing: boolean;
  positionMs: number | null;
  durationMs: number | null;
  positionAtMs: number | null;
  canPlayPause: boolean;
  canNext: boolean;
  canPrevious: boolean;
  canSeek: boolean;
  artwork: string | null;
}

/** Windows answers in microseconds; macOS asks the app via AppleScript, so poll gentler there. */
export const LOCAL_POLL_MS = typeof navigator !== "undefined" && /Mac/.test(navigator.userAgent) ? 750 : 300;
const ART_RETRIES = 15;

export async function localSupported(): Promise<boolean> {
  try {
    return await invoke<boolean>("media_supported");
  } catch {
    return false;
  }
}

/** "Spotify.exe" / "SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify" → "Spotify". */
export function prettyApp(id: string) {
  const s = id.toLowerCase();
  if (s.includes("spotify")) return "Spotify";
  if (s.includes("applemusic") || s.includes("apple music") || s === "music") return "Apple Music";
  if (s.includes("chrome")) return "Chrome";
  if (s.includes("msedge")) return "Edge";
  if (s.includes("firefox")) return "Firefox";
  if (s.includes("vlc")) return "VLC";
  if (s.includes("zunemusic") || s.includes("media player")) return "Media Player";
  const base = id.split(/[\\!]/).pop() ?? id;
  return base.replace(/\.exe$/i, "") || "this PC";
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

export class LocalSource {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private busy = false;
  private key: string | null = null;
  private art: string | null = null;
  private artTries = 0;
  /** Fallback clock for players that publish no timeline. */
  private est = { base: 0, at: 0, playing: false };
  /** Timeline seen just before the last song change — Windows keeps reporting it for a moment. */
  private staleTl: { at: number | null; dur: number | null } | null = null;
  private lastTl: { at: number | null; dur: number | null } | null = null;
  private changedAt = 0;

  constructor(private ev: PollerEvents) {}

  start() {
    if (this.running) return;
    this.running = true;
    this.schedule(0);
  }
  stop() {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
  }
  poke(ms = 120) {
    if (this.running) this.schedule(ms);
  }

  async control(action: "toggle" | "play" | "pause" | "next" | "previous" | "seek", positionMs?: number) {
    const ok = await Promise.race([
      invoke<boolean>("media_control", { action, positionMs: positionMs ?? null }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("The player didn't respond.")), 5000)),
    ]);
    if (!ok) throw new Error(`${prettyApp("")} didn't accept that.`);
  }

  private schedule(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.tick(), ms);
  }

  private async tick() {
    if (!this.running || this.busy) return;
    this.busy = true;
    try {
      const wantArt = !this.art && this.artTries < ART_RETRIES;
      // Never wait on Windows/macOS for more than a few seconds: a stuck read must not freeze SONET on an old song.
      const m = await Promise.race([
        invoke<MediaSnapshot | null>("media_snapshot", { withArtwork: wantArt }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("media read timed out")), 4000)),
      ]);
      this.ev.onNet("online");
      if (!m) {
        this.key = null;
        this.ev.onSnapshot({ kind: "idle" }, 0);
      } else {
        this.ev.onSnapshot(this.toSnapshot(m, wantArt), 0);
      }
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      console.warn("SONET: media session read failed", msg);
      if (/Automation permission/.test(msg)) this.ev.onPermission?.(msg);
    } finally {
      this.busy = false;
    }
    if (this.running) this.schedule(document.hidden ? 1500 : LOCAL_POLL_MS);
  }

  private toSnapshot(m: MediaSnapshot, askedArt: boolean): PlaybackSnapshot {
    const key = `${m.title}|${m.artist}|${m.album}`;
    const now = Date.now();
    if (key !== this.key) {
      this.staleTl = this.key ? this.lastTl : null;
      this.key = key;
      this.art = null;
      this.artTries = 0;
      this.est = { base: 0, at: now, playing: m.playing };
      this.changedAt = now;
    }
    const tl = { at: m.positionAtMs, dur: m.durationMs };
    this.lastTl = tl;
    // Trust the timeline once it differs from the old song's (or after 3 s regardless).
    const fresh =
      !this.staleTl || tl.at !== this.staleTl.at || tl.dur !== this.staleTl.dur || now - this.changedAt > 3000;
    if (fresh) this.staleTl = null;
    if (askedArt) {
      this.artTries++;
      if (m.artwork) this.art = m.artwork;
    }

    let progress: number;
    const duration = fresh ? (m.durationMs ?? 0) : 0;
    if (fresh && m.positionMs != null) {
      const drift = m.playing && m.positionAtMs ? Math.max(0, now - m.positionAtMs) : 0;
      progress = m.positionMs + drift;
    } else {
      // No timeline from this player: count from when we first saw the track.
      const e = this.est;
      if (e.playing) e.base += now - e.at;
      e.at = now;
      e.playing = m.playing;
      progress = e.base;
    }
    if (duration) progress = Math.min(progress, duration);

    const artists = m.artist
      .split(/\s*(?:,|;|&|\bfeat\.?|\bft\.?|\bx\b)\s*/i)
      .map((a) => a.trim())
      .filter(Boolean);

    const disallows = ["toggling_shuffle", "toggling_repeat_context"];
    if (!m.canNext) disallows.push("skipping_next");
    if (!m.canPrevious) disallows.push("skipping_prev");
    if (!m.canSeek || m.positionMs == null) disallows.push("seeking");

    return {
      kind: "active",
      itemType: "track",
      isPlaying: m.playing,
      progressMs: Math.max(0, Math.round(progress)),
      shuffle: false,
      repeat: "off",
      disallows,
      device: { id: null, name: prettyApp(m.sourceApp), type: "Computer", volume: null, supportsVolume: false },
      track: {
        id: `local:${hash(key)}`,
        name: m.title,
        artists: artists.length ? artists : [m.artist],
        album: m.album,
        durationMs: duration,
        artwork: { large: this.art, small: this.art },
        url: null,
        explicit: false,
        trackNumber: null,
        releaseYear: null,
      },
    };
  }
}
