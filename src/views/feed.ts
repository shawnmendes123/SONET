/**
 * Secondary windows (floating lyrics, wallpaper) don't read any player
 * themselves. They mirror the main window: settings arrive through shared
 * storage, everything else through Tauri events.
 */
import { useEffect } from "react";
import { useApp } from "../stores/app";
import { useSettings } from "../stores/settings";
import { clock } from "../services/synchronization/clock";
import { isTauri } from "../services/platform";
import { EV, type ClockSample, type Feed } from "../services/broadcast";

export function useMirror() {
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "sonet.settings") void useSettings.persist.rehydrate();
    };
    window.addEventListener("storage", onStorage);
    if (!isTauri()) {
      // Dev preview (?view=…&demo): drive this window from the demo feed directly.
      if (import.meta.env.DEV && new URLSearchParams(location.search).has("demo")) void import("../app/controller").then((m) => m.boot());
      return () => window.removeEventListener("storage", onStorage);
    }

    const offs: (() => void)[] = [];
    void (async () => {
      const { emit, listen } = await import("@tauri-apps/api/event");
      offs.push(
        await listen<Feed>(EV.feed, (e) => {
          const f = e.payload;
          useApp.setState({ auth: "connected", snapshot: f.snapshot, lyrics: f.lyrics, palette: f.palette, extras: f.extras });
        })
      );
      offs.push(
        await listen<ClockSample>(EV.clock, (e) => {
          const c = e.payload;
          clock.offsetMs = c.offsetMs;
          const transit = c.playing ? Math.max(0, Math.min(1500, Date.now() - c.sentAt)) : 0;
          clock.sync({ progressMs: c.pos + transit, isPlaying: c.playing, trackId: c.trackId, durationMs: c.durationMs, rttMs: 0 });
        })
      );
      offs.push(await listen(EV.settings, () => void useSettings.persist.rehydrate()));
      await emit(EV.hello);
    })();
    return () => {
      window.removeEventListener("storage", onStorage);
      offs.forEach((f) => f());
    };
  }, []);
}

/** Tell the main window something happened in this window. */
export async function tellMain(event: string, payload?: unknown) {
  if (!isTauri()) return;
  const { emit } = await import("@tauri-apps/api/event");
  await emit(event, payload);
}
