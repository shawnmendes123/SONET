/**
 * Romanisation: show lyrics written in another script in Latin letters, the
 * way fans type them ("Tum hi ho", "saranghae"). Runs entirely on-device.
 *
 * Covered: Devanagari (Hindi, Marathi, Nepali), Gurmukhi (Punjabi), Hangul
 * (Korean), Hiragana/Katakana (Japanese kana), Cyrillic and Greek.
 * Kanji/Hanzi are left as they are: reading them needs a dictionary.
 */

/* ------------------------------------------------------------------ */
/* Indic scripts: one engine, two tables                               */
/* ------------------------------------------------------------------ */

interface IndicTable {
  consonants: Record<string, string>;
  vowels: Record<string, string>; // independent
  signs: Record<string, string>; // dependent vowel signs (matras)
  virama: string;
  nukta?: string;
  nuktaMap?: Record<string, string>;
  anusvara: string[];
  visarga?: string;
  addak?: string; // Gurmukhi: double the next consonant
  digits: string; // 0-9 in this script
  /** Hindi drops the inherent "a" in common positions (dil, samajhna). */
  schwaDeletion: boolean;
}

const DEVANAGARI: IndicTable = {
  consonants: {
    क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
    ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
    प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "sh",
    ष: "sh", स: "s", ह: "h", ळ: "l", क़: "q", ख़: "kh", ग़: "gh", ज़: "z", ड़: "r", ढ़: "rh", फ़: "f", य़: "y",
  },
  vowels: { अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऍ: "e" },
  signs: { "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e" },
  virama: "्",
  nukta: "़",
  nuktaMap: { क: "q", ख: "kh", ग: "gh", ज: "z", ड: "r", ढ: "rh", फ: "f" },
  anusvara: ["ं", "ँ"],
  visarga: "ः",
  digits: "०१२३४५६७८९",
  schwaDeletion: true,
};

const GURMUKHI: IndicTable = {
  consonants: {
    ਕ: "k", ਖ: "kh", ਗ: "g", ਘ: "gh", ਙ: "n", ਚ: "ch", ਛ: "chh", ਜ: "j", ਝ: "jh", ਞ: "n",
    ਟ: "t", ਠ: "th", ਡ: "d", ਢ: "dh", ਣ: "n", ਤ: "t", ਥ: "th", ਦ: "d", ਧ: "dh", ਨ: "n",
    ਪ: "p", ਫ: "ph", ਬ: "b", ਭ: "bh", ਮ: "m", ਯ: "y", ਰ: "r", ਲ: "l", ਵ: "v", ੜ: "r",
    ਸ: "s", ਹ: "h", ਸ਼: "sh", ਖ਼: "kh", ਗ਼: "gh", ਜ਼: "z", ਫ਼: "f", ਲ਼: "l",
  },
  vowels: { ਅ: "a", ਆ: "aa", ਇ: "i", ਈ: "ee", ਉ: "u", ਊ: "oo", ਏ: "e", ਐ: "ai", ਓ: "o", ਔ: "au" },
  signs: { "ਾ": "aa", "ਿ": "i", "ੀ": "ee", "ੁ": "u", "ੂ": "oo", "ੇ": "e", "ੈ": "ai", "ੋ": "o", "ੌ": "au" },
  virama: "੍",
  nukta: "਼",
  nuktaMap: { ਸ: "sh", ਖ: "kh", ਗ: "gh", ਜ: "z", ਫ: "f", ਲ: "l" },
  anusvara: ["ੰ", "ਂ"],
  addak: "ੱ",
  digits: "੦੧੨੩੪੫੬੭੮੯",
  schwaDeletion: true,
};

type Syl = { c: string; v: string | null; inherent: boolean; nasal: boolean; double: boolean };

/** Long vowels read naturally: medial "aa/ee/oo", word-final "a/i/u" (mera, kahin, tu). */
function shorten(v: string, final: boolean, nasal: boolean) {
  if (!final) return v;
  if (v === "aa") return "a";
  if (v === "ee") return "i";
  if (v === "oo") return nasal ? "oo" : "u";
  return v;
}

/** Everyday Hindi words, spelled the way fans write them. */
const COMMON: Record<string, string> = {
  में: "mein", नहीं: "nahi", नहि: "nahi", क्यों: "kyun", यूँ: "yun", यूं: "yun", यहाँ: "yahan", वहाँ: "vahan",
  कहाँ: "kahan", मैंने: "maine", हम: "hum", तुम: "tum", और: "aur", कोई: "koi", भी: "bhi", ही: "hi",
};

function indicWord(word: string, t: IndicTable): string {
  if (t === DEVANAGARI) {
    const bare = word.normalize("NFC").replace(/[.,!?।]+$/, "");
    const hit = COMMON[bare];
    if (hit) return hit + word.normalize("NFC").slice(bare.length).replace(/[।॥]/g, ".");
  }
  const chars = [...word.normalize("NFC")];
  const syls: Syl[] = [];
  let pendingDouble = false;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const last = syls[syls.length - 1];
    if (t.consonants[ch] !== undefined) {
      let c = t.consonants[ch];
      if (t.nukta && chars[i + 1] === t.nukta) {
        c = t.nuktaMap?.[ch] ?? c;
        i++;
      }
      syls.push({ c, v: "a", inherent: true, nasal: false, double: pendingDouble });
      pendingDouble = false;
    } else if (t.vowels[ch] !== undefined) {
      syls.push({ c: "", v: t.vowels[ch], inherent: false, nasal: false, double: false });
    } else if (t.signs[ch] !== undefined && last) {
      last.v = t.signs[ch];
      last.inherent = false;
    } else if (ch === t.virama && last) {
      last.v = null;
      last.inherent = false;
    } else if (t.anusvara.includes(ch) && last) {
      last.nasal = true;
      if (last.inherent) last.inherent = false; // "a" + nasal is pronounced
    } else if (ch === t.visarga && last) {
      last.c += last.v ?? "";
      last.v = "h";
      last.inherent = false;
    } else if (ch === t.addak) {
      pendingDouble = true;
    } else if (t.digits.includes(ch)) {
      syls.push({ c: String(t.digits.indexOf(ch)), v: null, inherent: false, nasal: false, double: false });
    } else {
      syls.push({ c: ch, v: null, inherent: false, nasal: false, double: false });
    }
  }

  if (t.schwaDeletion && syls.length > 1) {
    // Word-final inherent vowel is silent: dil, pyaar, kamal.
    const end = syls[syls.length - 1];
    if (end.inherent && end.c) end.v = null;
    // Medial: V C(a) C+V → drop (samajhna, karna, apna, chalte).
    for (let i = syls.length - 2; i >= 1; i--) {
      const s = syls[i];
      const prev = syls[i - 1];
      const next = syls[i + 1];
      if (s.inherent && s.v && prev.v && !prev.nasal && next.c && next.v && !next.inherent && !s.nasal) s.v = null;
    }
  }

  let out = "";
  syls.forEach((s, i) => {
    const final = i === syls.length - 1;
    if (s.double && s.c) out += s.c[0];
    out += s.c;
    if (s.v) out += shorten(s.v, final, s.nasal);
    if (s.nasal) {
      const next = syls[i + 1]?.c ?? "";
      out += /^(p|ph|b|bh|m)$/.test(next) ? "m" : "n";
    }
  });
  return out;
}

const DANDA = /[।॥]/g;

function indic(text: string, t: IndicTable): string {
  return text.replace(DANDA, ".").replace(/\S+/g, (w) => indicWord(w, t));
}

/* ------------------------------------------------------------------ */
/* Hangul                                                               */
/* ------------------------------------------------------------------ */

const H_INITIAL = ["g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t", "p", "h"];
const H_VOWEL = ["a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i"];
const H_FINAL = ["", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "p", "l", "m", "p", "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t"];

function hangul(text: string): string {
  let out = "";
  const chars = [...text];
  chars.forEach((ch, i) => {
    const code = ch.codePointAt(0)!;
    if (code < 0xac00 || code > 0xd7a3) {
      out += ch;
      return;
    }
    const n = code - 0xac00;
    const L = Math.floor(n / 588), V = Math.floor((n % 588) / 28), T = n % 28;
    let fin = H_FINAL[T];
    // A final consonant before a vowel-initial syllable carries over (saranghae, not sarangghae).
    const next = chars[i + 1]?.codePointAt(0) ?? 0;
    const nextSilent = next >= 0xac00 && next <= 0xd7a3 && Math.floor((next - 0xac00) / 588) === 11;
    if (nextSilent && T === 8) fin = "r"; // ㄹ between vowels
    out += H_INITIAL[L] + H_VOWEL[V] + fin;
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Kana                                                                 */
/* ------------------------------------------------------------------ */

const KANA: Record<string, string> = {
  あ: "a", い: "i", う: "u", え: "e", お: "o", か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so", た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no", は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo", や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro", わ: "wa", を: "wo", ん: "n",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go", ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do", ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po", ゔ: "vu",
  ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o",
};
const SMALL_Y: Record<string, string> = { ゃ: "ya", ゅ: "yu", ょ: "yo" };

function kanaToHira(ch: string) {
  const c = ch.codePointAt(0)!;
  return c >= 0x30a1 && c <= 0x30f6 ? String.fromCodePoint(c - 0x60) : ch;
}

function kana(text: string): string {
  const chars = [...text].map(kanaToHira);
  let out = "";
  let geminate = false;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === "っ") {
      geminate = true;
      continue;
    }
    if (ch === "ー") {
      const v = out.match(/[aeiou]$/)?.[0];
      out += v ?? "";
      continue;
    }
    let r = KANA[ch];
    if (r === undefined) {
      geminate = false;
      out += ch === "、" ? ", " : ch === "。" ? ". " : ch === "「" || ch === "」" ? '"' : ch;
      continue;
    }
    const y = SMALL_Y[chars[i + 1]];
    if (y && r.endsWith("i")) {
      const base = r.slice(0, -1);
      r = /^(sh|ch|j)$/.test(base) ? base + y.slice(1) : base + y;
      i++;
    }
    if (geminate) {
      r = (r.startsWith("ch") ? "t" : r[0]) + r;
      geminate = false;
    }
    out += r;
  }
  return out.replace(/\s{2,}/g, " ");
}

/* ------------------------------------------------------------------ */
/* Cyrillic, Greek                                                      */
/* ------------------------------------------------------------------ */

const CYR: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l",
  м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh",
  щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya", і: "i", ї: "yi", є: "ye", ґ: "g", ў: "w",
};
const GRK: Record<string, string> = {
  α: "a", β: "v", γ: "g", δ: "d", ε: "e", ζ: "z", η: "i", θ: "th", ι: "i", κ: "k", λ: "l", μ: "m", ν: "n",
  ξ: "x", ο: "o", π: "p", ρ: "r", σ: "s", ς: "s", τ: "t", υ: "y", φ: "f", χ: "ch", ψ: "ps", ω: "o",
};

function alphabet(text: string, map: Record<string, string>) {
  return [...text.normalize("NFD").replace(/[\u0301\u0308\u0344]/g, "")]
    .map((ch) => {
      const low = ch.toLowerCase();
      const r = map[low];
      if (r === undefined) return ch;
      return ch !== low && r ? r[0].toUpperCase() + r.slice(1) : r;
    })
    .join("")
    .normalize("NFC");
}

/* ------------------------------------------------------------------ */
/* Public API                                                           */
/* ------------------------------------------------------------------ */

const SCRIPTS = {
  devanagari: /[\u0900-\u097F]/,
  gurmukhi: /[\u0A00-\u0A7F]/,
  hangul: /[\uAC00-\uD7A3]/,
  kana: /[\u3040-\u30FF]/,
  cyrillic: /[\u0400-\u04FF]/,
  greek: /[\u0370-\u03FF]/,
};

/** True if the text contains a script SONET can romanise. */
export function canRomanize(text: string) {
  return Object.values(SCRIPTS).some((re) => re.test(text));
}

const cap = (s: string) => s.replace(/^(\s*["'(¿¡]*)(\p{Ll})/u, (_, a, b: string) => a + b.toUpperCase());

/** Latin-letter version of a lyric line, or null if nothing changed. */
export function romanize(line: string): string | null {
  if (!canRomanize(line)) return null;
  let out = line;
  // Runs of each script are converted independently, so mixed lines work.
  out = out.replace(/[\u0900-\u097F\u200C\u200D]+(?:\s+[\u0900-\u097F\u200C\u200D]+)*/g, (m) => indic(m, DEVANAGARI));
  out = out.replace(/[\u0A00-\u0A7F]+(?:\s+[\u0A00-\u0A7F]+)*/g, (m) => indic(m, GURMUKHI));
  out = out.replace(/[\uAC00-\uD7A3]+/g, hangul);
  out = out.replace(/[\u3040-\u30FF]+/g, kana);
  out = out.replace(/[\u0400-\u04FF]+/g, (m) => alphabet(m, CYR));
  out = out.replace(/[\u0370-\u03FF\u1F00-\u1FFF]+/g, (m) => alphabet(m, GRK));
  out = cap(out.replace(/\s+/g, " ").trim());
  return out === line ? null : out;
}

/** Rough language guess from the script, for translation. */
export function guessLanguage(text: string): string | null {
  if (SCRIPTS.devanagari.test(text)) return "hi";
  if (SCRIPTS.gurmukhi.test(text)) return "pa";
  if (SCRIPTS.hangul.test(text)) return "ko";
  if (SCRIPTS.kana.test(text)) return "ja";
  if (/[\u4E00-\u9FFF]/.test(text)) return "zh";
  if (SCRIPTS.cyrillic.test(text)) return "ru";
  if (SCRIPTS.greek.test(text)) return "el";
  if (/[\u0600-\u06FF]/.test(text)) return "ar";
  return null;
}

const EN_WORDS = new Set("the you i and to a me my it in of your is that on we be love all for don't i'm know just like so but this with what oh when can no".split(" "));

/** Share of words that are very common English words (≈0.3+ for English lyrics). */
export function englishScore(text: string) {
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  if (!words.length) return 0;
  return words.filter((w) => EN_WORDS.has(w)).length / words.length;
}
