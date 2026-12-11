import { describe, expect, it } from "vitest";
import { activeIndex, isSyncedLrc, parseLrc, timingLooksRough } from "./lrc";

describe("parseLrc", () => {
  it("parses standard stamps, sorting and ends", () => {
    const doc = parseLrc("[00:02.50]Two\n[00:01.00]One\n[00:04]Three", 10_000);
    const lines = doc.lines.filter((l) => l.kind === "line");
    expect(lines.map((l) => l.kind === "line" && l.text)).toEqual(["One", "Two", "Three"]);
    expect(lines[0]).toMatchObject({ time: 1000, end: 2500 });
    expect(lines[2]).toMatchObject({ time: 4000, end: 10_000 });
    expect(doc.hasWordTiming).toBe(false);
  });

  it("expands multiple stamps on one line", () => {
    const doc = parseLrc("[00:01.00][00:09.00]Chorus\n[00:05.00]Verse");
    expect(doc.lines.map((l) => l.time)).toEqual([1000, 5000, 9000]);
  });

  it("reads metadata and applies offset", () => {
    const doc = parseLrc("[ti:Song]\n[ar:Artist]\n[offset:500]\n[00:02.00]Hi");
    expect(doc.meta).toMatchObject({ ti: "Song", ar: "Artist" });
    expect(doc.lines[0].time).toBe(1500);
  });

  it("supports 1–3 fractional digits and colon separators", () => {
    const doc = parseLrc("[00:01.5]a\n[00:02:25]b\n[00:03.125]c");
    expect(doc.lines.map((l) => l.time)).toEqual([1500, 2250, 3125]);
  });

  it("skips malformed and untimed lines", () => {
    const doc = parseLrc("hello\n[aa:bb]bad\n[00:75.00]bad seconds\n[00:01.00]ok");
    expect(doc.lines).toHaveLength(1);
  });

  it("turns empty lines and long intros into gaps", () => {
    const doc = parseLrc("[00:08.00]First\n[00:10.00]\n[00:20.00]Back", 30_000);
    expect(doc.lines.map((l) => l.kind)).toEqual(["gap", "line", "gap", "line"]);
    expect(doc.lines[2]).toMatchObject({ time: 10_000, end: 20_000 });
  });

  it("parses Enhanced LRC word timing only when present", () => {
    const doc = parseLrc("[00:01.00]<00:01.00>Hello <00:01.60>bright <00:02.20>world\n[00:04.00]next");
    const first = doc.lines[0];
    expect(doc.hasWordTiming).toBe(true);
    expect(first.kind === "line" && first.text).toBe("Hello bright world");
    expect(first.kind === "line" && first.words?.map((w) => [w.time, w.end])).toEqual([
      [1000, 1600],
      [1600, 2200],
      [2200, 3400],
    ]);
  });
});

describe("regex state", () => {
  it("parses correctly after isSyncedLrc and on repeated calls", () => {
    const text = "[00:01.00]Hello there\n[00:02.00]World";
    expect(isSyncedLrc(text)).toBe(true);
    expect(isSyncedLrc(text)).toBe(true);
    expect(parseLrc(text).lines).toHaveLength(2);
    expect(parseLrc(text).lines).toHaveLength(2);
    expect(isSyncedLrc("no stamps here")).toBe(false);
  });
});

describe("activeIndex", () => {
  const { lines } = parseLrc("[00:01.00]a\n[00:02.00]b\n[00:03.00]c");
  it("finds the active line by position", () => {
    expect(activeIndex(lines, 500)).toBe(-1);
    expect(activeIndex(lines, 1000)).toBe(0);
    expect(activeIndex(lines, 2999)).toBe(1);
    expect(activeIndex(lines, 99999)).toBe(2);
  });
});

describe("timingLooksRough", () => {
  const lrc = (times: number[]) =>
    times.map((t, i) => `[${String(Math.floor(t / 60)).padStart(2, "0")}:${(t % 60).toFixed(2).padStart(5, "0")}]line ${i}`).join("\n");
  it("flags evenly spaced lines starting at 0:00", () => {
    expect(timingLooksRough(lrc([0, 5.2, 10.4, 15.6, 20.8, 26.2, 33, 38.8, 44.6, 50.2, 56, 61.8]))).toBe(true);
  });
  it("accepts real-looking timing", () => {
    expect(timingLooksRough(lrc([12.4, 15.1, 19.8, 21.3, 27.9, 31.0, 38.6, 40.2, 46.9, 52.5]))).toBe(false);
  });
  it("ignores very short lyrics", () => {
    expect(timingLooksRough(lrc([0, 5, 10]))).toBe(false);
  });
});
