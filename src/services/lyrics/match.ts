/**
 * Match validation — SONET would rather show "Lyrics unavailable" than the
 * wrong song's words. A candidate must agree on title, artist and duration.
 */

export interface TrackQuery {
  id: string;
  title: string;
  artists: string[];
  album: string;
  durationMs: number;
}

export interface Candidate {
  trackName: string;
  artistName: string;
  albumName?: string | null;
  duration: number; // seconds
}

export const DURATION_TOLERANCE_S = 3;
/** A different cut of the same song (radio edit, album version…): usable, but timing may be off. */
export const APPROX_TOLERANCE_S = 25;

export function normalize(s: string) {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[’'`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Strip version decorations that providers usually omit. */
export function baseTitle(title: string) {
  return title
    .replace(/\s*[-–—]\s*(\d{4}\s+)?(remaster(ed)?|live|mono|stereo|radio edit|single version|edit|version|acoustic|demo|bonus track|from\b).*$/i, "")
    .replace(/\s*[([](feat\.?|ft\.?|with)\s[^)\]]*[)\]]/gi, "")
    .replace(/\s*[([][^)\]]*(remaster|version|edit|live|mix|mono|stereo)[^)\]]*[)\]]/gi, "")
    .trim();
}

function titleMatches(a: string, b: string) {
  const x = normalize(baseTitle(a));
  const y = normalize(baseTitle(b));
  if (!x || !y) return false;
  return x === y || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x)));
}

function artistMatches(spotifyArtists: string[], candidate: string) {
  const c = normalize(candidate);
  return spotifyArtists.some((a) => {
    const n = normalize(a);
    return !!n && (c === n || c.includes(n) || n.includes(c));
  });
}

export type MatchQuality = "exact" | "approximate" | null;

/**
 * "exact": same song and same length (±3 s), timestamps can be trusted.
 * "approximate": same song, different cut (±25 s) — shown with a notice and nudge controls.
 * null: not this song. Unknown duration never counts as exact.
 */
export function matchQuality(q: TrackQuery, c: Candidate): MatchQuality {
  if (!titleMatches(q.title, c.trackName) || !artistMatches(q.artists, c.artistName)) return null;
  if (!q.durationMs) return "approximate";
  const diff = Math.abs(c.duration - q.durationMs / 1000);
  if (diff <= DURATION_TOLERANCE_S) return "exact";
  if (diff <= APPROX_TOLERANCE_S) return "approximate";
  return null;
}

export function isPlausibleMatch(q: TrackQuery, c: Candidate) {
  return matchQuality(q, c) === "exact";
}
