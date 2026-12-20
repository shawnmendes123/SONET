/**
 * Wrappers for SONET's own Rust commands added in v1.1. Each one degrades
 * gracefully in a plain browser (dev preview), where there is no Rust side.
 */
import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "./index";
import type { WindowGeometry } from "../../stores/settings";

/** Never let a switch wait forever on the system: answer with an error instead. */
export function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    p,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/* ---------- Floating lyrics ---------- */

export const overlay = {
  open: (geometry: WindowGeometry | null, locked: boolean) =>
    isTauri()
      ? withTimeout(invoke("overlay_open", { geometry, locked }), 8000, "Floating lyrics didn't open. Try again.")
      : Promise.reject(new Error("Floating lyrics run in the SONET app.")),
  close: () => (isTauri() ? withTimeout(invoke("overlay_close"), 5000, "Floating lyrics didn't close.") : Promise.resolve()),
  lock: (locked: boolean) => (isTauri() ? withTimeout(invoke("overlay_lock", { locked }), 5000, "Floating lyrics didn't respond.") : Promise.resolve()),
};

/* ---------- Live wallpaper ---------- */

export const wallpaper = {
  supported: async () => (isTauri() ? invoke<boolean>("wallpaper_supported").catch(() => false) : false),
  start: () =>
    isTauri()
      ? withTimeout(invoke("wallpaper_start"), 8000, "The live wallpaper didn't start. Try again.")
      : Promise.reject(new Error("Live wallpaper runs in the SONET app.")),
  stop: () => (isTauri() ? withTimeout(invoke("wallpaper_stop"), 5000, "The live wallpaper didn't stop.") : Promise.resolve()),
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
