import { describe, expect, it } from "vitest";
import { baseTitle, isPlausibleMatch, matchQuality } from "./match";

const q = { id: "x", title: "Blinding Lights", artists: ["The Weeknd"], album: "After Hours", durationMs: 200_040 };

describe("isPlausibleMatch", () => {
  it("accepts a true match", () => {
    expect(isPlausibleMatch(q, { trackName: "Blinding Lights", artistName: "The Weeknd", duration: 200 })).toBe(true);
  });
  it("tolerates remaster / feat decorations", () => {
    const r = { ...q, title: "Yesterday - Remastered 2009", artists: ["The Beatles"], durationMs: 125_000 };
    expect(isPlausibleMatch(r, { trackName: "Yesterday", artistName: "The Beatles", duration: 125 })).toBe(true);
    expect(baseTitle("Song (feat. Someone)")).toBe("Song");
  });
  it("rejects wrong duration", () => {
    expect(isPlausibleMatch(q, { trackName: "Blinding Lights", artistName: "The Weeknd", duration: 260 })).toBe(false);
  });
  it("rejects a cover by another artist", () => {
    expect(isPlausibleMatch(q, { trackName: "Blinding Lights", artistName: "Some Cover Band", duration: 200 })).toBe(false);
  });
  it("rejects a different song by the same artist", () => {
    expect(isPlausibleMatch(q, { trackName: "Save Your Tears", artistName: "The Weeknd", duration: 200 })).toBe(false);
  });
  it("handles accents and ampersands", () => {
    const r = { ...q, title: "Café", artists: ["Simon & Garfunkel"] };
    expect(isPlausibleMatch(r, { trackName: "Cafe", artistName: "Simon and Garfunkel", duration: 200 })).toBe(true);
  });
});

describe("matchQuality", () => {
  const c = (duration: number) => ({ trackName: "Love Me Not", artistName: "Ravyn Lenae", duration });
  const q2 = { id: "y", title: "Love Me Not", artists: ["Ravyn Lenae"], album: "", durationMs: 201_000 };
  it("grades the same cut as exact", () => expect(matchQuality(q2, c(202))).toBe("exact"));
  it("grades a different cut as approximate", () => expect(matchQuality(q2, c(213))).toBe("approximate"));
  it("rejects a very different length", () => expect(matchQuality(q2, c(260))).toBe(null));
  it("never calls an unknown length exact", () => expect(matchQuality({ ...q2, durationMs: 0 }, c(213))).toBe("approximate"));
  it("rejects other songs regardless of length", () =>
    expect(matchQuality(q2, { trackName: "Other Song", artistName: "Ravyn Lenae", duration: 201 })).toBe(null));
});
