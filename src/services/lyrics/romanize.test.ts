import { describe, expect, it } from "vitest";
import { canRomanize, englishScore, guessLanguage, romanize } from "./romanize";

describe("romanize", () => {
  it("Hindi reads the way fans type it", () => {
    expect(romanize("तुम ही हो")).toBe("Tum hi ho");
    expect(romanize("मैं तेरा")).toBe("Main tera");
    expect(romanize("दिल")).toBe("Dil");
    expect(romanize("प्यार")).toBe("Pyaar");
    expect(romanize("समझना")).toBe("Samajhna");
    expect(romanize("अपना")).toBe("Apna");
    expect(romanize("कमल")).toBe("Kamal");
    expect(romanize("हमेशा")).toBe("Hamesha");
    expect(romanize("रंग")).toBe("Rang");
    expect(romanize("मैं हूँ")).toBe("Main hoon");
    expect(romanize("ज़िंदगी")).toBe("Zindagi");
    expect(romanize("रात की रोशनी में")).toBe("Raat ki roshni mein");
    expect(romanize("कोई नहीं")).toBe("Koi nahi");
  });

  it("Punjabi (Gurmukhi)", () => {
    expect(romanize("ਤੇਰਾ ਪਿਆਰ")).toBe("Tera piaar");
    expect(romanize("ਸੱਚ")).toBe("Sacch");
  });

  it("Korean", () => {
    expect(romanize("사랑해")).toBe("Saranghae");
    expect(romanize("안녕")).toBe("Annyeong");
  });

  it("Japanese kana (kanji stay)", () => {
    expect(romanize("ありがとう")).toBe("Arigatou");
    expect(romanize("きっと")).toBe("Kitto");
    expect(romanize("しゃしん")).toBe("Shashin");
    expect(romanize("ラーメン")).toBe("Raamen");
    expect(romanize("夢をみた")).toBe("夢womita");
  });

  it("Cyrillic and Greek keep capitals", () => {
    expect(romanize("Привет, мир")).toBe("Privet, mir");
    expect(romanize("Καλημέρα")).toBe("Kalimera");
  });

  it("leaves Latin lines alone", () => {
    expect(romanize("Hello there")).toBeNull();
    expect(canRomanize("Despacito")).toBe(false);
  });

  it("mixed lines convert only the foreign part", () => {
    expect(romanize("Baby तुम")).toBe("Baby tum");
  });

  it("guesses languages and spots English", () => {
    expect(guessLanguage("तुम")).toBe("hi");
    expect(guessLanguage("사랑")).toBe("ko");
    expect(guessLanguage("hola")).toBeNull();
    expect(englishScore("I know you love me")).toBeGreaterThan(0.3);
    expect(englishScore("te quiero mucho mi amor")).toBeLessThan(0.15);
  });
});
