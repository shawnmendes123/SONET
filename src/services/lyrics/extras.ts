/**
 * Romanised and translated companions for the synced lyric lines. Kept in
 * the app store (index-aligned with the lines) so every view can use them.
 */
import { useApp } from "../../stores/app";
import { useSettings } from "../../stores/settings";
import { romanize } from "./romanize";
import { needsTranslation, translateLines, TranslateError } from "./translate";
import type { LyricLine } from "../../types";

const texts = (lines: LyricLine[]) => lines.map((l) => (l.kind === "line" ? l.text : ""));

let run = 0;
const warned = new Set<string>();

async function compute() {
  const id = ++run;
  const app = useApp.getState();
  const s = useSettings.getState();
  const l = app.lyrics;
  if (l.status !== "synced" || (s.romanize === "off" && s.translateTo === "off")) {
    if (app.extras) useApp.setState({ extras: null });
    return;
  }
  const lines = texts(l.doc.lines);
  let roman: (string | null)[] | null = null;
  if (s.romanize !== "off") {
    roman = lines.map((t) => (t ? romanize(t) : null));
    if (!roman.some(Boolean)) roman = null;
  }
  const wantTranslation = s.translateTo !== "off" && needsTranslation(lines.filter(Boolean), s.translateTo);
  useApp.setState({ extras: { trackId: l.trackId, roman, translation: null, translating: wantTranslation } });
  if (!wantTranslation) return;

  try {
    const translation = await translateLines(`${l.source.provider}:${l.source.id}`, lines, s.translateTo, s.translateProvider);
    if (id !== run) return;
    useApp.setState({ extras: { trackId: l.trackId, roman, translation: translation.some(Boolean) ? translation : null, translating: false } });
  } catch (e) {
    if (id !== run) return;
    useApp.setState({ extras: { trackId: l.trackId, roman, translation: null, translating: false } });
    const msg = e instanceof TranslateError ? e.message : navigator.onLine ? "Couldn't reach the translation service." : "Translations need an internet connection.";
    if (!warned.has(msg + l.trackId)) {
      warned.add(msg + l.trackId);
      useApp.getState().toast(msg, "warn");
    }
  }
}

export function startExtras() {
  useApp.subscribe((s, p) => {
    if (s.lyrics !== p.lyrics) void compute();
  });
  useSettings.subscribe((s, p) => {
    if (s.romanize !== p.romanize || s.translateTo !== p.translateTo || s.translateProvider !== p.translateProvider) void compute();
  });
}

/** What to draw for line i: the main text and up to two smaller lines under it. */
export function lineParts(i: number, text: string, extras: ReturnType<typeof useApp.getState>["extras"], mode: string) {
  const roman = extras?.roman?.[i] ?? null;
  const translation = extras?.translation?.[i] ?? null;
  const main = mode === "replace" && roman ? roman : text;
  const subs: string[] = [];
  if (mode === "below" && roman) subs.push(roman);
  if (translation) subs.push(translation);
  return { main, subs };
}
