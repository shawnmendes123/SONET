/**
 * Private listening history, kept only on this computer (IndexedDB).
 * Powers "Your SONET" recaps. Nothing here is ever sent anywhere.
 */
import { get as idbGet, set as idbSet, del as idbDel } from "idb-keyval";

export interface TrackInfo {
  name: string;
  artists: string[];
  album: string;
  /** Small JPEG data URL or an https artwork URL. */
  art: string | null;
}
export interface HistoryData {
  v: 1;
  tracks: Record<string, TrackInfo>;
  /** yyyy-mm-dd → song key → listening */
  days: Record<string, Record<string, { ms: number; plays: number }>>;
}

const KEY = "sonet.history.v1";
const PLAY_AFTER_MS = 30_000;

export const emptyHistory = (): HistoryData => ({ v: 1, tracks: {}, days: {} });

export function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Adds listening time; counts a play once a run passes 30 s. Pure, for tests. */
export function addListening(h: HistoryData, key: string, info: TrackInfo, ms: number, runBefore: number, at: Date) {
  if (ms <= 0) return;
  h.tracks[key] = { ...h.tracks[key], ...info, art: info.art ?? h.tracks[key]?.art ?? null };
  const day = (h.days[dayKey(at)] ??= {});
  const e = (day[key] ??= { ms: 0, plays: 0 });
  e.ms += ms;
  if (runBefore < PLAY_AFTER_MS && runBefore + ms >= PLAY_AFTER_MS) e.plays += 1;
}

export interface Summary {
  totalMs: number;
  plays: number;
  songs: number;
  activeDays: number;
  topTracks: { key: string; info: TrackInfo; ms: number; plays: number }[];
  topArtists: { name: string; ms: number }[];
  topDay: { day: string; ms: number } | null;
}

/** Totals for days in [from, to] (inclusive, yyyy-mm-dd). */
export function summarize(h: HistoryData, from: string | null, to: string): Summary {
  const per = new Map<string, { ms: number; plays: number }>();
  let topDay: Summary["topDay"] = null;
  let activeDays = 0;
  for (const [day, songs] of Object.entries(h.days)) {
    if ((from && day < from) || day > to) continue;
    let dayMs = 0;
    for (const [k, v] of Object.entries(songs)) {
      const p = per.get(k) ?? { ms: 0, plays: 0 };
      p.ms += v.ms;
      p.plays += v.plays;
      per.set(k, p);
      dayMs += v.ms;
    }
    if (dayMs > 60_000) activeDays++;
    if (!topDay || dayMs > topDay.ms) topDay = { day, ms: dayMs };
  }
  const artists = new Map<string, number>();
  let totalMs = 0;
  let plays = 0;
  for (const [k, v] of per) {
    totalMs += v.ms;
    plays += v.plays;
    const a = h.tracks[k]?.artists[0];
    if (a) artists.set(a, (artists.get(a) ?? 0) + v.ms);
  }
  const topTracks = [...per.entries()]
    .filter(([k]) => h.tracks[k])
    .map(([key, v]) => ({ key, info: h.tracks[key], ...v }))
    .sort((a, b) => b.plays - a.plays || b.ms - a.ms)
    .slice(0, 10);
  const topArtists = [...artists.entries()].map(([name, ms]) => ({ name, ms })).sort((a, b) => b.ms - a.ms).slice(0, 10);
  return { totalMs, plays, songs: per.size, activeDays, topTracks, topArtists, topDay };
}

/* ---------------- Persistence + live recording ---------------- */

let data: HistoryData | null = null;
let dirty = false;
let loading: Promise<HistoryData> | null = null;

export function loadHistory(): Promise<HistoryData> {
  if (data) return Promise.resolve(data);
  loading ??= idbGet<HistoryData>(KEY)
    .then((d) => (data = d?.v === 1 ? d : emptyHistory()))
    .catch(() => (data = emptyHistory()));
  return loading;
}

async function flush() {
  if (!dirty || !data) return;
  dirty = false;
  await idbSet(KEY, data).catch(() => (dirty = true));
}

export async function clearHistory() {
  data = emptyHistory();
  dirty = false;
  await idbDel(KEY).catch(() => {});
}

let timer: ReturnType<typeof setInterval> | null = null;
export function startHistoryFlush() {
  if (timer) return;
  timer = setInterval(() => void flush(), 20_000);
  window.addEventListener("beforeunload", () => void flush());
  document.addEventListener("visibilitychange", () => document.hidden && void flush());
}

/** Tracks the current listening run. Call on every playback sample. */
export class Recorder {
  private key: string | null = null;
  private run = 0;
  private last = 0;

  async sample(key: string | null, info: TrackInfo | null, playing: boolean, now = Date.now()) {
    const h = await loadHistory();
    if (key !== this.key) {
      this.key = key;
      this.run = 0;
      this.last = now;
      return;
    }
    const dt = Math.min(5000, Math.max(0, now - this.last));
    this.last = now;
    if (!key || !info || !playing || dt === 0) return;
    addListening(h, key, info, dt, this.run, new Date(now));
    this.run += dt;
    dirty = true;
  }
}

/** Shrinks inline artwork to a 96 px JPEG so history stays small. */
export async function thumbnail(src: string | null): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith("https://")) return src;
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 96;
    c.getContext("2d")!.drawImage(img, 0, 0, 96, 96);
    return c.toDataURL("image/jpeg", 0.8);
  } catch {
    return null;
  }
}
