/**
 * Platform bridge. Inside the Tauri shell these call into Rust / Tauri plugins.
 * In a plain browser (vite dev / visual QA) they degrade to safe fallbacks so
 * the UI can still be developed — authentication is only possible in Tauri.
 */
import { invoke } from "@tauri-apps/api/core";

export const isTauri = () =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/* ---------- HTTP (Rust-side, no CORS, scoped by capabilities) ---------- */

export async function httpFetch(input: string, init?: RequestInit): Promise<Response> {
  if (isTauri()) {
    const { fetch } = await import("@tauri-apps/plugin-http");
    return fetch(input, init);
  }
  return window.fetch(input, init);
}

/* ---------- Secure storage (OS keychain) ---------- */

const memoryVault = new Map<string, string>();

export const secureStore = {
  async get(key: string): Promise<string | null> {
    if (isTauri()) return (await invoke<string | null>("secure_get", { key })) ?? null;
    return memoryVault.get(key) ?? null;
  },
  async set(key: string, value: string): Promise<void> {
    if (isTauri()) return invoke("secure_set", { key, value });
    memoryVault.set(key, value);
  },
  async delete(key: string): Promise<void> {
    if (isTauri()) return invoke("secure_delete", { key });
    memoryVault.delete(key);
  },
};

/* ---------- OAuth loopback ---------- */

export function listenForOAuth(port: number, expectedState: string): Promise<string> {
  if (!isTauri()) return Promise.reject(new Error("Spotify sign-in runs inside the SONET desktop app."));
  return invoke<string>("oauth_listen", { port, expectedState });
}

export function cancelOAuth() {
  if (isTauri()) void invoke("oauth_cancel").catch(() => {});
}

/* ---------- External links ---------- */

export async function openExternal(url: string) {
  if (isTauri()) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    return openUrl(url);
  }
  window.open(url, "_blank", "noopener");
}

/* ---------- Tray / autostart ---------- */

export function setCloseToTray(enabled: boolean) {
  if (isTauri()) void invoke("set_close_to_tray", { enabled }).catch(() => {});
}

export async function setLaunchOnStartup(enabled: boolean): Promise<boolean> {
  if (!isTauri()) return enabled;
  const autostart = await import("@tauri-apps/plugin-autostart");
  if (enabled) await autostart.enable();
  else await autostart.disable();
  return autostart.isEnabled();
}

export async function onTauriEvent(name: string, cb: () => void): Promise<() => void> {
  if (!isTauri()) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen(name, cb);
}

export async function onTauriPayload<T>(name: string, cb: (payload: T) => void): Promise<() => void> {
  if (!isTauri()) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen<T>(name, (e) => cb(e.payload));
}
