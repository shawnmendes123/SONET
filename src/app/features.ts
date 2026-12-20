/**
 * v1.1 features that live alongside the main controller: floating lyrics,
 * live wallpaper, listening history, Discord, translation and updates.
 * Everything here runs in the main window only.
 */
import { useApp } from "../stores/app";
import { useSettings } from "../stores/settings";
import { startBroadcast } from "../services/broadcast";
import { startExtras } from "../services/lyrics/extras";
import { Recorder, startHistoryFlush, thumbnail, type TrackInfo } from "../services/history/history";
import { startDiscord } from "../services/discord";
import { checkForUpdates } from "../services/updates";
import { overlay, wallpaper } from "../services/platform/native";
import { onTauriPayload } from "../services/platform";
import type { PlaybackSnapshot } from "../types";

const app = () => useApp.getState();
const settings = () => useSettings.getState();

/* ---------------- Floating lyrics ---------------- */

export async function setFloating(on: boolean) {
  if (on) {
    // Flip the switch straight away; it flips back with a message if the bar can't open.
    useSettings.setState({ floating: true });
    try {
      await overlay.open(settings().floatingGeometry, settings().floatingLocked);
      if (settings().floatingLocked) app().toast("Floating lyrics on. Unlock from the tray icon or Settings to move them.");
    } catch (e) {
      useSettings.setState({ floating: false });
      app().toast(String((e as Error)?.message ?? e), "warn");
    }
  } else {
    useSettings.setState({ floating: false });
    await overlay.close().catch(() => {});
  }
}
export const toggleFloating = () => setFloating(!settings().floating);

export async function setFloatingLocked(locked: boolean) {
  useSettings.setState({ floatingLocked: locked });
  if (settings().floating) await overlay.lock(locked).catch(() => {});
}

/* ---------------- Live wallpaper ---------------- */

export async function setWallpaper(on: boolean) {
  if (on) {
    useSettings.setState({ wallpaper: true });
    try {
      await wallpaper.start();
    } catch (e) {
      useSettings.setState({ wallpaper: false });
      app().toast(String((e as Error)?.message ?? e), "warn");
    }
  } else {
    useSettings.setState({ wallpaper: false });
    await wallpaper.stop().catch(() => {});
  }
}

/* ---------------- Listening history ---------------- */

const recorder = new Recorder();
let art: { id: string | null; src: string | null; thumb: string | null } = { id: null, src: null, thumb: null };

export function sampleHistory(snap: PlaybackSnapshot) {
  if (!settings().history) return;
  const t = snap.kind === "active" ? snap.track : null;
  if (!t || (snap.kind === "active" && snap.itemType !== "track")) {
    void recorder.sample(null, null, false);
    return;
  }
  const src = t.artwork.small ?? t.artwork.large;
  if (art.id !== t.id || art.src !== src) {
    art = { id: t.id, src, thumb: null };
    const id = t.id;
    void thumbnail(src).then((thumb) => {
      if (art.id === id && art.src === src) art.thumb = thumb;
    });
  }
  const key = `${t.name.trim().toLowerCase()}|${(t.artists[0] ?? "").trim().toLowerCase()}`;
  const info: TrackInfo = { name: t.name, artists: t.artists, album: t.album, art: art.thumb };
  void recorder.sample(key, info, snap.kind === "active" && snap.isPlaying);
}

/* ---------------- Boot ---------------- */

let started = false;

export function startFeatures() {
  if (started) return;
  started = true;
  startExtras();
  startHistoryFlush();
  startDiscord();
  void startBroadcast({
    onGeometry: (g) => useSettings.setState({ floatingGeometry: g }),
    onOverlayAction: (a) => {
      if (a === "lock") void setFloatingLocked(true);
      if (a === "close") void setFloating(false);
      const k = settings().floatingScale;
      if (a === "bigger") useSettings.setState({ floatingScale: Math.min(2, +(k + 0.1).toFixed(2)) });
      if (a === "smaller") useSettings.setState({ floatingScale: Math.max(0.6, +(k - 0.1).toFixed(2)) });
    },
  });
  void onTauriPayload<string>("sonet://tray", (id) => {
    if (id === "floating") void toggleFloating();
    if (id === "floating-lock") {
      if (!settings().floating) void setFloating(true).then(() => setFloatingLocked(false));
      else void setFloatingLocked(!settings().floatingLocked);
    }
    if (id === "wallpaper") void setWallpaper(!settings().wallpaper);
  });

  // Bring back what was on last time.
  if (settings().floating) void setFloating(true);
  if (settings().wallpaper) void setWallpaper(true);
  if (settings().autoUpdate) setTimeout(() => void checkForUpdates(false), 8000);
}
