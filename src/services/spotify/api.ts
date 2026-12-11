import { httpFetch } from "../platform";
import { getAccessToken } from "./auth";
import { AuthRequiredError, NetworkError, RateLimitError, SpotifyError } from "./errors";
import { toProfile, toSnapshot } from "./schemas";
import type { PlaybackSnapshot, RepeatMode, SpotifyProfile } from "../../types";

const API = "https://api.spotify.com/v1";

type Opts = { method?: "GET" | "PUT" | "POST"; query?: Record<string, string | number | boolean>; body?: unknown };

async function request(path: string, opts: Opts = {}, retried = false): Promise<unknown | null> {
  const token = await getAccessToken();
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(opts.query ?? {})) url.searchParams.set(k, String(v));

  let res: Response;
  try {
    res = await httpFetch(url.toString(), {
      method: opts.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new NetworkError();
  }

  if (res.status === 204 || res.status === 202) return null;
  if (res.status === 401) {
    if (retried) throw new AuthRequiredError();
    await getAccessToken(true);
    return request(path, opts, true);
  }
  if (res.status === 429) {
    throw new RateLimitError(Number(res.headers.get("Retry-After") ?? 5) || 5);
  }

  const text = await res.text();
  const json = text ? safeJson(text) : null;
  if (!res.ok) {
    const err = (json as { error?: { message?: string; reason?: string } } | null)?.error;
    throw new SpotifyError(err?.message ?? `Spotify error ${res.status}`, res.status, err?.reason);
  }
  return json;
}

function safeJson(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/* ---------------- Reads ---------------- */

export async function getPlaybackState(): Promise<PlaybackSnapshot> {
  const raw = await request("/me/player", { query: { additional_types: "track,episode" } });
  if (!raw) return { kind: "idle" };
  return toSnapshot(raw);
}

export async function getProfile(): Promise<SpotifyProfile> {
  return toProfile(await request("/me"));
}

/* ---------------- Controls (Spotify Premium) ---------------- */

export const player = {
  play: () => request("/me/player/play", { method: "PUT" }),
  pause: () => request("/me/player/pause", { method: "PUT" }),
  next: () => request("/me/player/next", { method: "POST" }),
  previous: () => request("/me/player/previous", { method: "POST" }),
  seek: (ms: number) => request("/me/player/seek", { method: "PUT", query: { position_ms: Math.max(0, Math.round(ms)) } }),
  volume: (pct: number) =>
    request("/me/player/volume", { method: "PUT", query: { volume_percent: Math.round(Math.min(100, Math.max(0, pct))) } }),
  shuffle: (on: boolean) => request("/me/player/shuffle", { method: "PUT", query: { state: on } }),
  repeat: (mode: RepeatMode) => request("/me/player/repeat", { method: "PUT", query: { state: mode } }),
};
