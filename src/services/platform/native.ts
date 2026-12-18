/**
 * Wrappers for SONET's own Rust commands added in v1.1. Each one degrades
 * gracefully in a plain browser (dev preview), where there is no Rust side.
 */
import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "./index";
import type { WindowGeometry } from "../../stores/settings";

/* ---------- Floating lyrics ---------- */

export const overlay = {
  open: (geometry: WindowGeometry | null, locked: boolean) =>
    isTauri() ? invoke("overlay_open", { geometry, locked }) : Promise.reject(new Error("Floating lyrics run in the SONET app.")),
  close: () => (isTauri() ? invoke("overlay_close") : Promise.resolve()),
  lock: (locked: boolean) => (isTauri() ? invoke("overlay_lock", { locked }) : Promise.resolve()),
};

/* ---------- Live wallpaper ---------- */

export const wallpaper = {
  supported: async () => (isTauri() ? invoke<boolean>("wallpaper_supported").catch(() => false) : false),
  start: () => (isTauri() ? invoke("wallpaper_start") : Promise.reject(new Error("Live wallpaper runs in the SONET app."))),
  stop: () => (isTauri() ? invoke("wallpaper_stop") : Promise.resolve()),
};

/* ---------- Files ---------- */

/** Saves a PNG to Pictures/SONET (or downloads it in a browser). Returns the path, if known. */
export async function savePng(name: string, blob: Blob): Promise<string | null> {
  if (!isTauri()) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${name}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return null;
  }
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return invoke<string>("save_png", { name, dataBase64: btoa(bin) });
}

export async function revealFile(path: string) {
  if (!isTauri()) return;
  const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
  await revealItemInDir(path);
}

/** Best effort: put the image on the clipboard as well. */
export async function copyPng(blob: Blob): Promise<boolean> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return true;
  } catch {
    return false;
  }
}

/* ---------- LRCLIB ---------- */

export interface LrclibSubmission {
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number;
  plainLyrics: string;
  syncedLyrics: string;
}

export const publishToLrclib = (submission: LrclibSubmission) =>
  isTauri() ? invoke("lrclib_publish", { submission }) : Promise.reject(new Error("Publishing runs in the SONET app."));

/* ---------- Discord ---------- */

export const discord = {
  set: (clientId: string, activity: unknown) => (isTauri() ? invoke("discord_set", { clientId, activity }) : Promise.resolve()),
  clear: () => (isTauri() ? invoke("discord_clear") : Promise.resolve()),
};
