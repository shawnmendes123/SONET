/**
 * SONET controller — the only place that wires services to state.
 * UI components read stores and call these actions; they never talk to
 * Spotify or the lyrics provider directly.
 */
import { useApp } from "../stores/app";
import { prefersReducedMotion, useSettings } from "../stores/settings";
import { clock } from "../services/synchronization/clock";
import * as auth from "../services/spotify/auth";
import { getProfile, player } from "../services/spotify/api";
import { PlaybackPoller } from "../services/spotify/poller";
import { AuthRequiredError, describePlayerError, SpotifyError } from "../services/spotify/errors";
import { ENV_CLIENT_ID } from "../services/spotify/config";
import { isCachedNow, loadLyrics } from "../services/lyrics/engine";
import { LocalSource, localSupported } from "../services/local/source";
import { extractPalette } from "../services/artwork/palette";
import { activeIndex } from "../services/lyrics/lrc";
import { startFeatures, sampleHistory } from "./features";
import { plainFromLrc, shiftLrc } from "../services/lyrics/publish";
import { publishToLrclib } from "../services/platform/native";
import type { PlaybackSnapshot, Track } from "../types";

const app = () => useApp.getState();
const settings = () => useSettings.getState();

export const clientIdInUse = () => settings().clientId.trim() || ENV_CLIENT_ID;

/* ------------------------------------------------------------------ */
/* Playback source: Spotify, or the dev-only demo feed                 */
/* ------------------------------------------------------------------ */

type LocalAction = "toggle" | "play" | "pause" | "next" | "previous" | "seek";
type Source = {
  start(): void;
  stop(): void;
  poke(ms?: number): void;
  /** Dev demo only. */
  skip?(dir: 1 | -1): void;
  /** "This PC" mode: drive the player through Windows' media controls. */
  control?(action: LocalAction, positionMs?: number): Promise<void>;
};
let source: Source | null = null;

const events = {
  onSnapshot: (snap: PlaybackSnapshot, rttMs: number) => handleSnapshot(snap, rttMs),
  onNet: (net: "online" | "offline" | "rate-limited") => {
    if (app().net !== net) app().patch({ net });
  },
  onAuthLost: () => void signOut("Your Spotify session expired. Reconnect to continue."),
  onPermission: (message: string) => {
    if (app().needsAutomation) return;
    app().patch({ needsAutomation: true });
    app().toast(message, "warn");
  },
  onBlocked: (message: string) =>
    app().toast(
      /registered|developer\.spotify/i.test(message)
        ? "Spotify blocked this account — add it under User Management in your Spotify app."
        : "Spotify refused access for this account.",
      "warn"
    ),
};

/* ------------------------------------------------------------------ */
/* Boot / auth                                                          */
/* ------------------------------------------------------------------ */

let booted = false;

export async function boot() {
  if (booted) return;
  booted = true;
  startFeatures();
  applyOffset();
  useSettings.subscribe(applyOffset);
  useApp.subscribe((s, prev) => {
    if (s.lyrics !== prev.lyrics) applyOffset();
  });

  if (import.meta.env.DEV && new URLSearchParams(location.search).has("demo")) {
    const { DemoSource } = await import("../dev/demo");
    useSettings.setState({ onboarded: true });
    source = new DemoSource(events);
    app().patch({ auth: "connected", profile: { id: "demo", displayName: "Demo listener", image: null }, controlsAllowed: true });
    source.start();
    return;
  }

  const localAvailable = await localSupported();
  app().patch({ localAvailable });
  auth.configureClient(clientIdInUse());

  if (settings().onboarded && settings().source === "local" && localAvailable) {
    startLocal();
    return;
  }
  if (!clientIdInUse() || !(await auth.hasStoredSession())) {
    // A Spotify user whose session ended falls back to "This PC" when possible.
    if (settings().onboarded && localAvailable) return startLocal();
    app().patch({ auth: "signed-out" });
    return;
  }
  try {
    await auth.getAccessToken(true);
    await enterSession();
  } catch (e) {
    if (e instanceof AuthRequiredError) await signOut();
    else app().patch({ auth: "error", authError: "Couldn't reach Spotify. Check your connection." });
  }
}

/** "This PC" mode: read the Windows media session. No login. */
export function startLocal() {
  source?.stop();
  resetTrack();
  source = new LocalSource(events);
  useSettings.setState({ source: "local", onboarded: true });
  app().patch({ auth: "connected", authError: null, listening: "local", controlsAllowed: true, profile: null, onboardingStep: null });
  source.start();
}

/** Open the Spotify setup flow (from Settings or onboarding). */
export function beginSpotifySetup() {
  source?.stop();
  source = null;
  resetTrack();
  app().patch({ auth: "signed-out", authError: null, listening: null, settingsOpen: false, onboardingStep: "spotify", snapshot: null, lyrics: { status: "idle" } });
}

function resetTrack() {
  lyricsAbort?.abort();
  if (pendingLyrics) clearTimeout(pendingLyrics.timer);
  pendingLyrics = null;
  lastTrackId = null;
  lastArt = null;
  clock.stop();
  app().patch({ unboxing: null, snapshot: null, lyrics: { status: "idle" } });
}

export async function connect() {
  auth.configureClient(clientIdInUse());
  app().patch({ auth: "connecting", authError: null });
  try {
    await auth.login();
    await enterSession();
  } catch (e) {
    const msg = (e as Error)?.message ?? String(e);
    if (msg === "cancelled") return app().patch({ auth: "signed-out" });
    const friendly =
      msg === "access_denied"
        ? "Spotify access was declined."
        : /invalid_client|INVALID_CLIENT/i.test(msg)
          ? "Spotify rejected this Client ID. Check it and the redirect URI."
          : msg;
    app().patch({ auth: "error", authError: friendly });
  }
}

export function cancelConnect() {
  auth.cancelLogin();
}

async function enterSession() {
  useSettings.setState({ source: "spotify", onboarded: true });
  app().patch({ auth: "connected", authError: null, listening: "spotify", controlsAllowed: null, onboardingStep: null });
  getProfile()
    .then((profile) => app().patch({ profile }))
    .catch(() => {});
  source?.stop();
  source = new PlaybackPoller(events);
  source.start();
}

export async function retryConnection() {
  booted = false;
  app().patch({ auth: "booting", authError: null });
  await boot();
}

export async function signOut(message?: string) {
  source?.stop();
  source = null;
  await auth.logout();
  resetTrack();
  if (app().localAvailable && settings().onboarded) {
    startLocal();
    if (message) app().toast(message, "warn");
    return;
  }
  useApp.setState({
    auth: "signed-out",
    authError: message ?? null,
    profile: null,
    snapshot: null,
    lyrics: { status: "idle" },
    unboxing: null,
    controlsAllowed: null,
  });
}

/* ------------------------------------------------------------------ */
/* Track changes → lyrics, colour, unboxing                             */
/* ------------------------------------------------------------------ */

let lastTrackId: string | null = null;
let lastArt: string | null = null;
let currentKey = "";
/** Lyrics wait for the song's real length (Windows reports it a moment after the title). */
let pendingLyrics: { id: string; itemType: string; timer: ReturnType<typeof setTimeout> } | null = null;

const songKey = (t: Track) => `${t.name.trim().toLowerCase()}|${(t.artists[0] ?? "").trim().toLowerCase()}`;

/** Nudges belong to a song *and* the lyrics version they were made for. */
function offsetKey() {
  const l = app().lyrics;
  if (!currentKey || l.status !== "synced") return "";
  return `${currentKey}#${l.source.provider}:${l.source.id}`;
}

/** Global sync adjustment + this song's own nudge. */
function applyOffset() {
  const s = settings();
  const k = offsetKey();
  clock.offsetMs = s.syncOffsetMs + (k ? (s.trackOffsets[k] ?? 0) : 0);
}

export const songOffset = () => {
  const k = offsetKey();
  return k ? (settings().trackOffsets[k] ?? 0) : 0;
};

/** Shift this song's lyrics. Positive = earlier. Remembered per song and lyrics version. */
export function nudgeLyrics(deltaMs: number) {
  const key = offsetKey();
  if (!key) return;
  const offsets = { ...settings().trackOffsets };
  const next = Math.max(-60_000, Math.min(60_000, (offsets[key] ?? 0) + deltaMs));
  if (next === 0) delete offsets[key];
  else offsets[key] = next;
  useSettings.setState({ trackOffsets: offsets });
  const v = next / 1000;
  app().toast(next === 0 ? "Lyrics timing reset for this song" : `Lyrics ${v > 0 ? "earlier" : "later"} by ${Math.abs(v).toFixed(1)} s for this song`);
}
let presentedOnce = false;
let runCounter = 0;
let lyricsAbort: AbortController | null = null;

function handleSnapshot(snap: PlaybackSnapshot, rttMs: number) {
  if (snap.kind === "idle" || !snap.track) {
    sampleHistory(snap);
    clock.stop();
    app().patch({ snapshot: snap });
    return;
  }

  clock.sync({
    progressMs: snap.progressMs,
    isPlaying: snap.isPlaying,
    trackId: snap.track.id,
    durationMs: snap.track.durationMs,
    rttMs,
  });

  const prev = app().snapshot;
  if (!sameSnapshot(prev, snap)) app().patch({ snapshot: snap });
  sampleHistory(snap);

  if (snap.track.id !== lastTrackId) {
    lastTrackId = snap.track.id;
    lastArt = null;
    currentKey = songKey(snap.track);
    applyOffset();
    onTrackChange(snap.track, snap.itemType);
  } else if (pendingLyrics?.id === snap.track.id && snap.track.durationMs > 0) {
    clearTimeout(pendingLyrics.timer);
    const { itemType } = pendingLyrics;
    pendingLyrics = null;
    void fetchLyrics(snap.track, itemType, false);
  }

  // Colour follows the artwork, which can arrive a moment after the title.
  const art = snap.track.artwork.small ?? snap.track.artwork.large;
  if (art !== lastArt) {
    lastArt = art;
    const id = snap.track.id;
    if (art) {
      extractPalette(art)
        .then((palette) => lastTrackId === id && app().patch({ palette }))
        .catch(() => lastTrackId === id && app().patch({ palette: null }));
    } else app().patch({ palette: null });
  }
}

function onTrackChange(track: Track, itemType: string) {
  // Unboxing starts in the same tick the change is seen — nothing awaited first.
  const s = settings();
  const wantsUnboxing = s.unboxing && !prefersReducedMotion() && app().mode !== "mini" && itemType !== "ad";
  if (wantsUnboxing) {
    const variant = !presentedOnce ? "initial" : isCachedNow(track, s.provider) ? "cached" : "change";
    app().patch({ unboxing: { trackId: track.id, variant, runId: ++runCounter } });
  }
  presentedOnce = true;

  if (pendingLyrics) clearTimeout(pendingLyrics.timer);
  pendingLyrics = null;
  if (track.durationMs === 0 && app().listening === "local") {
    // Wait (briefly) for the real length so the exact version of the lyrics is chosen.
    app().patch({ lyrics: { status: "loading", trackId: track.id } });
    const timer = setTimeout(() => {
      if (pendingLyrics?.id !== track.id) return;
      pendingLyrics = null;
      const snap = app().snapshot;
      const latest = snap?.kind === "active" && snap.track?.id === track.id ? snap.track : track;
      void fetchLyrics(latest, itemType, false);
    }, 2500);
    pendingLyrics = { id: track.id, itemType, timer };
    return;
  }
  void fetchLyrics(track, itemType, false);
}

async function fetchLyrics(track: Track, itemType: string, manual: boolean) {
  lyricsAbort?.abort();
  lyricsAbort = new AbortController();
  const signal = lyricsAbort.signal;
  const s = settings();

  if (itemType === "episode") return app().patch({ lyrics: { status: "unavailable", trackId: track.id, reason: "episode" } });
  if (!s.autoLyrics && !manual) return app().patch({ lyrics: { status: "unavailable", trackId: track.id, reason: "disabled" } });

  app().patch({ lyrics: { status: "loading", trackId: track.id } });
  try {
    const result = await loadLyrics(track, s.provider, signal);
    if (!signal.aborted && lastTrackId === track.id) app().patch({ lyrics: result });
  } catch {
    if (signal.aborted || lastTrackId !== track.id) return;
    app().patch({
      lyrics: { status: "error", trackId: track.id, message: navigator.onLine ? "The lyrics service didn't respond." : "You're offline." },
    });
  }
}

/** Fetch lyrics on demand (automatic retrieval off, or retry after an error). */
export function reloadLyrics() {
  const snap = app().snapshot;
  if (snap?.kind !== "active" || !snap.track) return;
  void fetchLyrics(snap.track, snap.itemType, true);
}

export function finishUnboxing(runId: number) {
  if (app().unboxing?.runId === runId) app().patch({ unboxing: null });
}

function sameSnapshot(a: PlaybackSnapshot | null, b: PlaybackSnapshot) {
  if (!a || a.kind !== b.kind) return false;
  if (a.kind === "idle" || b.kind === "idle") return true;
  return (
    a.isPlaying === b.isPlaying &&
    a.track?.id === b.track?.id &&
    a.itemType === b.itemType &&
    a.shuffle === b.shuffle &&
    a.repeat === b.repeat &&
    a.device?.id === b.device?.id &&
    a.device?.volume === b.device?.volume &&
    a.device?.name === b.device?.name &&
    a.track?.artwork.large === b.track?.artwork.large &&
    a.track?.durationMs === b.track?.durationMs &&
    a.disallows.join() === b.disallows.join()
  );
}

/* ------------------------------------------------------------------ */
/* Playback controls (Spotify Premium)                                  */
/* ------------------------------------------------------------------ */

async function control(
  action: () => Promise<unknown>,
  optimistic?: () => void,
  rollback?: () => void,
  local?: { action: LocalAction; positionMs?: number }
) {
  if (app().controlsAllowed === false) {
    app().toast("Playback controls need Spotify Premium.", "warn");
    return;
  }
  optimistic?.();
  try {
    if (source?.control) {
      if (!local) throw new Error("Not available in This PC mode.");
      await source.control(local.action, local.positionMs);
    } else if (source instanceof PlaybackPoller) await action();
    app().patch({ controlsAllowed: true });
  } catch (e) {
    rollback?.();
    if (e instanceof SpotifyError && e.reason === "PREMIUM_REQUIRED") app().patch({ controlsAllowed: false });
    app().toast(source?.control ? ((e as Error)?.message || "The player didn't respond.") : describePlayerError(e), "warn");
  } finally {
    source?.poke();
  }
}

const activeSnap = () => {
  const s = app().snapshot;
  return s?.kind === "active" ? s : null;
};

export function togglePlay() {
  const snap = activeSnap();
  if (!snap) return;
  const next = !snap.isPlaying;
  return control(
    () => (next ? player.play() : player.pause()),
    () => {
      clock.setPlaying(next);
      app().patch({ snapshot: { ...snap, isPlaying: next } });
    },
    () => {
      clock.setPlaying(!next);
      app().patch({ snapshot: { ...snap, isPlaying: !next } });
    },
    { action: next ? "play" : "pause" }
  );
}

export const nextTrack = () =>
  source?.skip ? source.skip(1) : control(() => player.next(), undefined, undefined, { action: "next" });
export const previousTrack = () =>
  source?.skip ? source.skip(-1) : control(() => player.previous(), undefined, undefined, { action: "previous" });

export function seekTo(ms: number) {
  const snap = activeSnap();
  if (!snap?.track) return;
  const target = Math.min(Math.max(0, ms), snap.track.durationMs - 500);
  const before = clock.raw();
  return control(
    () => player.seek(target),
    () => clock.seek(target),
    () => clock.seek(before),
    { action: "seek", positionMs: target }
  );
}

export function seekBy(deltaMs: number) {
  return seekTo(clock.raw() + deltaMs);
}

/** Arrow keys: hop between lyric lines when synced lyrics exist, else ±5 s. */
export function stepLyric(dir: -1 | 1) {
  const l = app().lyrics;
  if (l.status !== "synced") return seekBy(dir * 5000);
  const lines = l.doc.lines;
  const pos = clock.read();
  const idx = activeIndex(lines, pos);
  let target: number;
  if (dir === 1) target = lines[Math.min(lines.length - 1, idx + 1)]?.time ?? pos;
  else {
    // Like a CD player: first press restarts the current line, a quick second press goes back.
    const cur = lines[Math.max(0, idx)];
    target = cur && pos - cur.time > 1500 ? cur.time : (lines[Math.max(0, idx - 1)]?.time ?? 0);
  }
  return seekTo(target - clock.offsetMs + 30);
}

let volumeTimer: ReturnType<typeof setTimeout> | null = null;
export function setVolume(pct: number) {
  const snap = activeSnap();
  if (!snap?.device) return;
  app().patch({ snapshot: { ...snap, device: { ...snap.device, volume: pct } } });
  if (volumeTimer) clearTimeout(volumeTimer);
  volumeTimer = setTimeout(() => void control(() => player.volume(pct)), 220);
}

export function toggleShuffle() {
  const snap = activeSnap();
  if (!snap) return;
  return control(
    () => player.shuffle(!snap.shuffle),
    () => app().patch({ snapshot: { ...snap, shuffle: !snap.shuffle } })
  );
}

export function cycleRepeat() {
  const snap = activeSnap();
  if (!snap) return;
  const next = snap.repeat === "off" ? "context" : snap.repeat === "context" ? "track" : "off";
  return control(
    () => player.repeat(next),
    () => app().patch({ snapshot: { ...snap, repeat: next } })
  );
}

/* ------------------------------------------------------------------ */
/* Sharing                                                              */
/* ------------------------------------------------------------------ */

/** Open the lyric-card sheet, starting from the line being sung (or the given lines). */
export function openShare(lines?: number[]) {
  const l = app().lyrics;
  if (l.status !== "synced") {
    app().toast("Lyric cards need synced lyrics for this song.", "warn");
    return;
  }
  let pick = lines;
  if (!pick) {
    const all = l.doc.lines;
    let i = Math.max(0, activeIndex(all, clock.read()));
    while (i < all.length && all[i].kind !== "line") i++;
    if (i >= all.length) i = all.findIndex((x) => x.kind === "line");
    pick = [Math.max(0, i)];
  }
  app().patch({ share: { lines: pick } });
}

/** True when this song's fix can be offered to LRCLIB. */
export function canShareFix() {
  const l = app().lyrics;
  const snap = app().snapshot;
  const t = snap?.kind === "active" ? snap.track : null;
  return l.status === "synced" && !!l.raw && !l.rough && l.source.provider === "lrclib" && songOffset() !== 0 && !!t && t.durationMs > 0;
}

/** Publish this song's corrected timing to LRCLIB for everyone. */
export async function shareTimingFix() {
  const l = app().lyrics;
  const snap = app().snapshot;
  const t = snap?.kind === "active" ? snap.track : null;
  if (!canShareFix() || l.status !== "synced" || !l.raw || !t) return;
  const synced = shiftLrc(l.raw, songOffset());
  await publishToLrclib({
    trackName: t.name,
    artistName: t.artists.join(", "),
    albumName: t.album,
    duration: Math.round(t.durationMs / 1000),
    plainLyrics: plainFromLrc(l.raw),
    syncedLyrics: synced,
  });
}
