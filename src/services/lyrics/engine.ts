import { get as idbGet, set as idbSet } from "idb-keyval";
import type { LyricsState, LyricsSource, Track } from "../../types";
import { lrclib } from "./lrclib";
import { isSyncedLrc, parseLrc } from "./lrc";
import type { LyricsProvider, ProviderResult } from "./provider";

/** Registered providers. Add more legitimate sources here. */
export const PROVIDERS: Record<string, LyricsProvider> = { [lrclib.id]: lrclib };

// v2: exact/approximate grading (drops matches cached under the old rules).
const CACHE_VERSION = "v4";
const MISS_TTL_MS = 12 * 60 * 60 * 1000;

type CacheEntry = { at: number; result: ProviderResult | null };

const memory = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<ProviderResult | null>>();

const cacheKey = (provider: string, t: Track) =>
  `lyrics:${CACHE_VERSION}:${provider}:${t.id}:${Math.round(t.durationMs / 1000)}`;

async function readCache(key: string): Promise<CacheEntry | undefined> {
  const hit = memory.get(key) ?? (await idbGet<CacheEntry>(key).catch(() => undefined));
  if (!hit) return undefined;
  if (!hit.result && Date.now() - hit.at > MISS_TTL_MS) return undefined; // retry old misses
  memory.set(key, hit);
  return hit;
}

async function writeCache(key: string, entry: CacheEntry) {
  memory.set(key, entry);
  await idbSet(key, entry).catch(() => {});
}

/** Instant check against this session's memory cache (no IndexedDB wait). */
export function isCachedNow(track: Track, providerId = lrclib.id) {
  return memory.has(cacheKey(providerId, track));
}

/** Whether lyrics for this track are already cached (drives the faster "cached" unboxing). */
export async function isCached(track: Track, providerId = lrclib.id) {
  return !!(await readCache(cacheKey(providerId, track)));
}

export async function loadLyrics(track: Track, providerId: string, signal: AbortSignal): Promise<LyricsState> {
  const provider = PROVIDERS[providerId] ?? lrclib;
  const key = cacheKey(provider.id, track);
  const source = (id: string | number): LyricsSource => ({
    provider: provider.id,
    providerName: provider.name,
    attribution: provider.attribution,
    id,
  });

  let entry = await readCache(key);
  if (!entry) {
    let p = inflight.get(key);
    if (!p) {
      p = provider
        .lookup(
          { id: track.id, title: track.name, artists: track.artists, album: track.album, durationMs: track.durationMs },
          signal
        )
        .finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    const result = await p;
    entry = { at: Date.now(), result };
    await writeCache(key, entry);
  }

  const r = entry.result;
  if (!r) return { status: "unavailable", trackId: track.id, reason: "not-found" };
  if (r.instrumental) return { status: "instrumental", trackId: track.id, source: source(r.id) };
  if (r.synced && isSyncedLrc(r.synced)) {
    const doc = parseLrc(r.synced, track.durationMs);
    if (doc.lines.some((l) => l.kind === "line"))
      return { status: "synced", trackId: track.id, doc, source: source(r.id), approximate: !!r.approximate, rough: !!r.rough, raw: r.synced };
  }
  if (r.plain) return { status: "plain", trackId: track.id, text: r.plain, source: source(r.id) };
  return { status: "unavailable", trackId: track.id, reason: "not-found" };
}
