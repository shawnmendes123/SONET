import { z } from "zod";
import { httpFetch } from "../platform";
import { baseTitle, matchQuality, type TrackQuery } from "./match";
import { timingLooksRough } from "./lrc";
import type { LyricsProvider, ProviderResult } from "./provider";

/**
 * LRCLIB (https://lrclib.net) — free, open, community lyrics database.
 * No API key. Asks clients to identify themselves via `Lrclib-Client`.
 */
const BASE = "https://lrclib.net/api";
const CLIENT = `SONET v${__APP_VERSION__} (https://github.com/shawnmendes123/SONET)`;

const Record = z.object({
  id: z.number(),
  trackName: z.string(),
  artistName: z.string(),
  albumName: z.string().nullable().optional(),
  duration: z.number(),
  instrumental: z.boolean().optional().default(false),
  plainLyrics: z.string().nullable().optional(),
  syncedLyrics: z.string().nullable().optional(),
});
type Rec = z.infer<typeof Record>;

async function get(path: string, params: Record<string, string>, signal: AbortSignal): Promise<unknown | null> {
  const res = await httpFetch(`${BASE}${path}?${new URLSearchParams(params)}`, {
    headers: { "Lrclib-Client": CLIENT, "User-Agent": CLIENT },
    signal,
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`LRCLIB ${res.status}`);
  return res.json();
}

const pack = (r: Rec): ProviderResult => ({
  id: r.id,
  synced: r.syncedLyrics?.trim() || null,
  plain: r.plainLyrics?.trim() || null,
  instrumental: !!r.instrumental,
});

export const lrclib: LyricsProvider = {
  id: "lrclib",
  name: "LRCLIB",
  attribution: "Lyrics from LRCLIB",
  homepage: "https://lrclib.net",

  async lookup(q: TrackQuery, signal: AbortSignal) {
    const artist = q.artists[0] ?? "";
    const seconds = String(Math.round(q.durationMs / 1000));

    // Ranking: exact length + good timing > different cut + good timing
    //        > exact length + rough timing > different cut + rough timing.
    type Pick = { r: Rec; exact: boolean; rough: boolean };
    const score = (p: Pick) => (p.rough ? 2 : 0) + (p.exact ? 0 : 1);
    let best: Pick | null = null;
    let plainExact: Rec | null = null;
    const consider = (r: Rec, exact: boolean) => {
      if (!r.syncedLyrics) return;
      const p: Pick = { r, exact, rough: timingLooksRough(r.syncedLyrics) };
      const closer = best && Math.abs(r.duration * 1000 - q.durationMs) < Math.abs(best.r.duration * 1000 - q.durationMs);
      if (!best || score(p) < score(best) || (score(p) === score(best) && closer)) best = p;
    };
    const done = () => best !== null && score(best) === 0;

    // 1) Exact signature (LRCLIB itself enforces duration ±2 s).
    if (q.durationMs) {
      const exactRaw = await get(
        "/get",
        { track_name: q.title, artist_name: artist, album_name: q.album, duration: seconds },
        signal
      );
      const exact = exactRaw ? Record.safeParse(exactRaw) : null;
      if (exact?.success && matchQuality(q, exact.data) === "exact") {
        if (exact.data.instrumental) return pack(exact.data);
        consider(exact.data, true);
        plainExact = exact.data;
      }
    }

    // 2) Search and grade every candidate.
    // The free-text query also finds entries filed as "Artist - Title".
    const queries: Record<string, string>[] = [
      { track_name: q.title, artist_name: artist },
      { track_name: baseTitle(q.title), artist_name: artist },
      { q: `${baseTitle(q.title)} ${artist}` },
    ];
    for (const params of queries) {
      if (done()) break;
      const list = z.array(Record).safeParse(await get("/search", params, signal));
      if (!list.success) continue;
      for (const r of list.data) {
        const m = matchQuality(q, r);
        if (m === "exact" && r.instrumental && !r.syncedLyrics) return pack(r);
        if (m === "exact") plainExact ??= r;
        if (m) consider(r, m === "exact");
      }
    }

    const pick = best as Pick | null;
    if (pick) return { ...pack(pick.r), approximate: !pick.exact, rough: pick.rough };
    return plainExact ? pack(plainExact) : null;
  },
};
