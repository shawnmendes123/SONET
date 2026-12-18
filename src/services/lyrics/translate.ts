/**
 * Lyric translation. Off by default; when on, the song's lyric lines (and
 * nothing else) are sent to the chosen translation service.
 *
 *  - MyMemory: free, no account, a few songs a day per connection.
 *  - DeepL: the user's own free API key (500,000 characters a month),
 *    kept in the OS keychain.
 */
import { get as idbGet, set as idbSet } from "idb-keyval";
import { httpFetch, secureStore } from "../platform";
import { englishScore, guessLanguage } from "./romanize";
import type { TranslateProvider } from "../../stores/settings";

export const LANGUAGES: { code: string; name: string }[] = [
  { code: "en", name: "English" },
  { code: "hi", name: "Hindi" },
  { code: "es", name: "Spanish" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "pt", name: "Portuguese" },
  { code: "it", name: "Italian" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "zh", name: "Chinese" },
  { code: "ar", name: "Arabic" },
  { code: "ru", name: "Russian" },
  { code: "tr", name: "Turkish" },
  { code: "id", name: "Indonesian" },
];

export const DEEPL_KEY = "deepl_api_key";

export class TranslateError extends Error {}

/** Skip work that would hand the same language back. */
export function needsTranslation(lines: string[], target: string) {
  const all = lines.join(" ");
  const src = guessLanguage(all);
  if (src) return src !== target;
  // Latin script: assume English when it clearly reads as English.
  return !(target === "en" && englishScore(all) > 0.18);
}

const decode = (s: string) => {
  const el = document.createElement("textarea");
  el.innerHTML = s;
  return el.value;
};

async function myMemory(lines: string[], target: string): Promise<string[]> {
  const src = guessLanguage(lines.join(" ")) ?? "Autodetect";
  const out: string[] = [];
  // MyMemory takes up to 500 bytes per request; send lines in small batches.
  let batch: string[] = [];
  const flush = async () => {
    if (!batch.length) return;
    const q = batch.join("\n");
    const url = `https://api.mymemory.translated.net/get?${new URLSearchParams({ q, langpair: `${src}|${target}` })}`;
    const res = await httpFetch(url);
    if (!res.ok) throw new TranslateError("The translation service didn't respond.");
    const j = (await res.json()) as { responseStatus?: number | string; responseData?: { translatedText?: string }; quotaFinished?: boolean };
    if (j.quotaFinished || String(j.responseStatus) === "429")
      throw new TranslateError("Today's free translation limit is used up. Add a free DeepL key in Settings → Lyrics for more.");
    const text = decode(j.responseData?.translatedText ?? "");
    const parts = text.split("\n");
    if (parts.length === batch.length) out.push(...parts.map((p) => p.trim()));
    else {
      // The service merged lines: translate this batch one line at a time.
      for (const line of batch) out.push(...(await myMemoryOne(line, src, target)));
    }
    batch = [];
  };
  for (const line of lines) {
    const size = new TextEncoder().encode([...batch, line].join("\n")).length;
    if (size > 480 && batch.length) await flush();
    batch.push(line);
  }
  await flush();
  return out;
}

async function myMemoryOne(line: string, src: string, target: string) {
  const res = await httpFetch(`https://api.mymemory.translated.net/get?${new URLSearchParams({ q: line, langpair: `${src}|${target}` })}`);
  const j = (await res.json()) as { responseData?: { translatedText?: string } };
  return [decode(j.responseData?.translatedText ?? "").trim()];
}

async function deepl(lines: string[], target: string): Promise<string[]> {
  const key = await secureStore.get(DEEPL_KEY);
  if (!key) throw new TranslateError("Add your DeepL key in Settings → Lyrics.");
  const host = key.trim().endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com";
  const res = await httpFetch(`${host}/v2/translate`, {
    method: "POST",
    headers: { Authorization: `DeepL-Auth-Key ${key.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ text: lines, target_lang: target === "en" ? "EN-US" : target === "pt" ? "PT-BR" : target.toUpperCase() }),
  });
  if (res.status === 403) throw new TranslateError("DeepL rejected the key. Check it in Settings → Lyrics.");
  if (res.status === 456) throw new TranslateError("Your DeepL monthly limit is used up.");
  if (!res.ok) throw new TranslateError("DeepL didn't respond.");
  const j = (await res.json()) as { translations: { text: string }[] };
  return j.translations.map((t) => t.text);
}

/** Translates lyric lines (empty lines stay empty). Cached per lyrics version. */
export async function translateLines(cacheId: string, lines: string[], target: string, provider: TranslateProvider): Promise<(string | null)[]> {
  const key = `tr:v1:${provider}:${target}:${cacheId}`;
  const hit = await idbGet<(string | null)[]>(key).catch(() => undefined);
  if (hit && hit.length === lines.length) return hit;

  const idx = lines.map((l, i) => (l.trim() ? i : -1)).filter((i) => i >= 0);
  const texts = idx.map((i) => lines[i]);
  // Repeated choruses are translated once.
  const unique = [...new Set(texts)];
  const translated = provider === "deepl" ? await deepl(unique, target) : await myMemory(unique, target);
  const map = new Map(unique.map((u, i) => [u, translated[i] ?? null]));
  const out: (string | null)[] = lines.map(() => null);
  idx.forEach((i) => {
    const t = map.get(lines[i]);
    out[i] = t && t.toLowerCase() !== lines[i].toLowerCase() ? t : null;
  });
  await idbSet(key, out).catch(() => {});
  return out;
}
