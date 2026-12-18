import { describe, expect, it } from "vitest";
import { addListening, dayKey, emptyHistory, summarize } from "./history";

const info = (name: string, artist: string) => ({ name, artists: [artist], album: "", art: null });

describe("history", () => {
  it("counts a play once a run passes 30 s", () => {
    const h = emptyHistory();
    const at = new Date(2026, 11, 19, 10);
    addListening(h, "a", info("A", "X"), 20_000, 0, at);
    addListening(h, "a", info("A", "X"), 20_000, 20_000, at);
    addListening(h, "a", info("A", "X"), 20_000, 40_000, at);
    const day = h.days[dayKey(at)]["a"];
    expect(day.ms).toBe(60_000);
    expect(day.plays).toBe(1);
  });

  it("summarises a period and ranks songs and artists", () => {
    const h = emptyHistory();
    const d1 = new Date(2026, 11, 18), d2 = new Date(2026, 11, 19);
    addListening(h, "a", info("A", "X"), 200_000, 0, d1);
    addListening(h, "b", info("B", "Y"), 40_000, 0, d2);
    addListening(h, "b", info("B", "Y"), 40_000, 0, d2);
    addListening(h, "c", info("C", "X"), 90_000, 0, d2);
    const all = summarize(h, null, "2026-12-31");
    expect(all.plays).toBe(4);
    expect(all.topTracks[0].key).toBe("b");
    expect(all.topArtists[0]).toEqual({ name: "X", ms: 290_000 });
    expect(all.activeDays).toBe(2);
    const one = summarize(h, "2026-12-19", "2026-12-19");
    expect(one.songs).toBe(2);
    expect(one.topDay?.day).toBe("2026-12-19");
  });
});
