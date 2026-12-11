import type { LyricLine, LyricWord, LyricsDoc } from "../../types";

/**
 * LRC parser.
 *
 * Supports:
 *  - standard `[mm:ss.xx]` / `[mm:ss:xx]` / `[mm:ss]` stamps, 1–3 fractional digits
 *  - multiple stamps on one line (`[00:12.00][01:30.00]Chorus`)
 *  - metadata tags (`[ti:]`, `[ar:]`, `[al:]`, `[length:]`, `[by:]`) and `[offset:±ms]`
 *  - Enhanced LRC word stamps (`<mm:ss.xx>word`) → genuine word timing only when present
 *  - empty lines → instrumental gaps
 *  - malformed stamps (skipped) and lines with no stamps (ignored)
 */

const STAMP = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const WORD = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g;
const META = /^\[(ti|ar|al|by|length|offset|re|ve|au|#):\s*(.*?)\s*\]\s*$/i;

/** Silences longer than this get breathing dots. */
export const GAP_MIN_MS = 5000;

function toMs(m: string, s: string, frac?: string) {
  const sec = Number(s);
  if (sec >= 60) return NaN;
  const f = frac ? Number(frac.padEnd(3, "0").slice(0, 3)) : 0;
  return Number(m) * 60_000 + sec * 1000 + f;
}

const HAS_STAMP = /\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/;

export function isSyncedLrc(text: string) {
  return HAS_STAMP.test(text);
}

export function parseLrc(text: string, durationMs = 0): LyricsDoc {
  const meta: LyricsDoc["meta"] = {};
  let offset = 0;
  const raw: { time: number; text: string; words?: LyricWord[] }[] = [];

  for (const rawLine of text.replace(/﻿/g, "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const m = line.match(META);
    if (m) {
      const key = m[1].toLowerCase();
      if (key === "offset") {
        const n = Number(m[2]);
        if (Number.isFinite(n)) offset = n;
      } else if (key === "ti" || key === "ar" || key === "al" || key === "length" || key === "by") {
        meta[key] = m[2];
      }
      continue;
    }

    // Fresh regex per line: a shared /g regex carries lastIndex between calls.
    const stamps = [...line.matchAll(new RegExp(STAMP.source, "g"))];
    if (!stamps.length) continue; // untimed line → ignored in synced mode

    // Only leading stamps count; anything after the first lyric character is text.
    let body = line;
    const times: number[] = [];
    for (const s of stamps) {
      if (!body.startsWith(s[0])) break;
      body = body.slice(s[0].length);
      const t = toMs(s[1], s[2], s[3]);
      if (Number.isFinite(t)) times.push(t);
    }
    if (!times.length) continue;

    const { text: clean, words } = parseWords(body);
    for (const t of times) {
      raw.push({ time: Math.max(0, t - offset), text: clean, words: words?.map((w) => ({ ...w, time: Math.max(0, w.time - offset) })) });
    }
  }

  raw.sort((a, b) => a.time - b.time);

  const lines: LyricLine[] = [];
  const firstSung = raw.find((r) => r.text);
  if (firstSung && firstSung.time > GAP_MIN_MS) lines.push({ kind: "gap", time: 0, end: firstSung.time });

  for (let i = 0; i < raw.length; i++) {
    const cur = raw[i];
    const next = raw[i + 1];
    const end = next ? next.time : Math.max(durationMs, cur.time + 4000);
    if (!cur.text) {
      if (end - cur.time >= GAP_MIN_MS && lines.length && lines.at(-1)!.kind !== "gap") {
        lines.push({ kind: "gap", time: cur.time, end });
      }
      continue;
    }
    const words = cur.words?.map((w, j, arr) => ({ ...w, end: arr[j + 1]?.time ?? Math.min(end, w.time + 1200) }));
    lines.push({ kind: "line", time: cur.time, end, text: cur.text, ...(words?.length ? { words } : {}) });
  }

  return { lines, meta, hasWordTiming: lines.some((l) => l.kind === "line" && !!l.words) };
}

/** Enhanced LRC: `<00:01.20>Hello <00:01.80>world`. */
function parseWords(body: string): { text: string; words?: LyricWord[] } {
  if (!new RegExp(WORD.source).test(body)) return { text: body.trim() };

  const words: LyricWord[] = [];
  const parts = body.split(WORD);
  // split with 3 capture groups → [pre, m, s, f, text, m, s, f, text, ...]
  for (let i = 1; i + 3 < parts.length; i += 4) {
    const t = toMs(parts[i], parts[i + 1], parts[i + 2]);
    const txt = parts[i + 3] ?? "";
    if (Number.isFinite(t) && txt.trim()) words.push({ time: t, end: t, text: txt });
  }
  const text = body.replace(WORD, "").replace(/\s+/g, " ").trim();
  return words.length ? { text, words } : { text };
}

/** Index of the line active at `ms` (binary search), or -1 before the first line. */
export function activeIndex(lines: LyricLine[], ms: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= ms) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

/**
 * Spots machine-spaced "fake" synced lyrics: the first sung line stamped at
 * ~0:00 with near-identical gaps between lines (real songs vary a lot), or
 * gaps so uniform no human performance produces them.
 */
export function timingLooksRough(text: string): boolean {
  const sung = parseLrc(text).lines.filter((l) => l.kind === "line");
  if (sung.length < 6) return false;
  const sample = sung.slice(0, 13);
  const gaps = sample.slice(1).map((l, i) => l.time - sample[i].time);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  if (mean <= 0) return true;
  const sd = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length);
  const cv = sd / mean;
  return (sung[0].time < 1000 && cv < 0.12) || cv < 0.03;
}
