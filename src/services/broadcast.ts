/**
 * Main window → floating lyrics / wallpaper windows.
 *
 * Only the main window talks to Spotify, Windows or macOS. It sends the other
 * windows what they need to draw: the playing song, its lyrics, colours, and
 * a clock sample twice a second (they extrapolate between samples).
 */
import { useApp } from "../stores/app";
import { useSettings } from "../stores/settings";
import { clock } from "./synchronization/clock";
import { isTauri } from "./platform";
import type { LyricsState, Palette, PlaybackSnapshot } from "../types";
import type { AppStore } from "../stores/app";

export interface Feed {
  snapshot: PlaybackSnapshot | null;
  lyrics: LyricsState;
  palette: Palette | null;
  extras: AppStore["extras"];
}
export interface ClockSample {
  pos: number;
  offsetMs: number;
  playing: boolean;
  trackId: string | null;
  durationMs: number;
  sentAt: number;
}

export const EV = {
  feed: "sonet://feed",
  clock: "sonet://clock",
  hello: "sonet://hello",
  settings: "sonet://settings-changed",
  geometry: "sonet://overlay-geometry",
  overlayAction: "sonet://overlay-action",
} as const;

function feed(): Feed {
  const s = useApp.getState();
  return { snapshot: s.snapshot, lyrics: s.lyrics, palette: s.palette, extras: s.extras };
}

function sample(): ClockSample {
  const snap = useApp.getState().snapshot;
  return {
    pos: clock.raw(),
    offsetMs: clock.offsetMs,
    playing: clock.playing,
    trackId: clock.trackId,
    durationMs: snap?.kind === "active" ? (snap.track?.durationMs ?? 0) : 0,
    sentAt: Date.now(),
  };
}

let started = false;

export async function startBroadcast(handlers: {
  onGeometry: (g: { x: number; y: number; width: number; height: number }) => void;
  onOverlayAction: (action: string) => void;
}) {
  if (started || !isTauri()) return;
  started = true;
  const { emit, listen } = await import("@tauri-apps/api/event");
  const anyOpen = () => {
    const s = useSettings.getState();
    return s.floating || s.wallpaper;
  };

  const sendFeed = () => void emit(EV.feed, feed());
  const sendClock = () => void emit(EV.clock, sample());

  useApp.subscribe((s, p) => {
    if (!anyOpen()) return;
    if (s.snapshot !== p.snapshot || s.lyrics !== p.lyrics || s.palette !== p.palette || s.extras !== p.extras) sendFeed();
  });
  clock.subscribe(() => anyOpen() && sendClock());
  // Settings are saved to shared storage synchronously; tell the other windows to re-read them.
  useSettings.subscribe(() => anyOpen() && void emit(EV.settings));
  setInterval(() => anyOpen() && sendClock(), 500);

  await listen(EV.hello, () => {
    sendFeed();
    sendClock();
  });
  await listen<{ x: number; y: number; width: number; height: number }>(EV.geometry, (e) => handlers.onGeometry(e.payload));
  await listen<string>(EV.overlayAction, (e) => handlers.onOverlayAction(e.payload));
}
