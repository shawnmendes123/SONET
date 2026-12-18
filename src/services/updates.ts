/** Self-updating: checks GitHub Releases for a newer signed build. */
import { useApp } from "../stores/app";
import { isTauri } from "./platform";
import type { Update } from "@tauri-apps/plugin-updater";

let pending: Update | null = null;

export async function checkForUpdates(manual = false) {
  const toast = useApp.getState().toast;
  if (!isTauri() || import.meta.env.DEV) {
    if (manual) toast("Updates are checked in the installed app.");
    return;
  }
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const u = await check();
    if (!u) {
      if (manual) toast(`You're on the latest version (${__APP_VERSION__}).`);
      return;
    }
    pending = u;
    useApp.getState().patch({ update: { version: u.version, notes: u.body ?? "", state: "available", progress: 0 } });
  } catch {
    if (manual) toast("Couldn't check for updates. Try again later.", "warn");
  }
}

export async function installUpdate() {
  const u = pending;
  const cur = useApp.getState().update;
  if (!u || !cur) return;
  let total = 0;
  let got = 0;
  useApp.getState().patch({ update: { ...cur, state: "downloading", progress: 0 } });
  try {
    await u.downloadAndInstall((ev) => {
      if (ev.event === "Started") total = ev.data.contentLength ?? 0;
      if (ev.event === "Progress") {
        got += ev.data.chunkLength;
        const p = total ? got / total : 0;
        const now = useApp.getState().update;
        if (now) useApp.getState().patch({ update: { ...now, progress: p } });
      }
    });
    const now = useApp.getState().update;
    if (now) useApp.getState().patch({ update: { ...now, state: "ready", progress: 1 } });
    const { relaunch } = await import("@tauri-apps/plugin-process");
    await relaunch();
  } catch {
    const now = useApp.getState().update;
    if (now) useApp.getState().patch({ update: { ...now, state: "error" } });
  }
}

export const dismissUpdate = () => useApp.getState().patch({ update: null });
