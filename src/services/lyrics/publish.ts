/**
 * Turn a per-song timing fix into corrected LRC text for LRCLIB.
 * Every timestamp moves by the same amount the listener chose by ear —
 * nothing is invented, and lines keep their original order and text.
 */
const STAMP = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

function fmt(ms: number) {
  const t = Math.max(0, Math.round(ms / 10)) * 10;
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  const cs = Math.floor((t % 1000) / 10);
  return `[${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}]`;
}

/** Positive `earlierMs` = lyrics should appear earlier (same sign as SONET's nudge). */
export function shiftLrc(raw: string, earlierMs: number): string {
  return raw
    .split(/\r?\n/)
    .map((line) => {
      // Metadata tags like [ar:…] and [offset:…] are left alone.
      if (/^\s*\[[a-z]+:/i.test(line)) return line;
      return line.replace(STAMP, (_, m: string, s: string, frac?: string) => {
        const ms = Number(m) * 60000 + Number(s) * 1000 + (frac ? Number(frac.padEnd(3, "0").slice(0, 3)) : 0);
        return fmt(ms - earlierMs);
      });
    })
    .join("\n");
}

export function plainFromLrc(raw: string): string {
  return raw
    .split(/\r?\n/)
    .filter((l) => !/^\s*\[[a-z]+:/i.test(l))
    .map((l) => l.replace(STAMP, "").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
