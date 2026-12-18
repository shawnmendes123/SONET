import { describe, expect, it } from "vitest";
import { plainFromLrc, shiftLrc } from "./publish";

describe("publishing a timing fix", () => {
  const raw = "[ar:Someone]\n[00:12.34] First line\n[00:15.00]\n[01:02.5] Second\n[00:00.20] Early";
  it("moves every timestamp by the nudge, clamping at zero", () => {
    expect(shiftLrc(raw, 1500)).toBe("[ar:Someone]\n[00:10.84] First line\n[00:13.50]\n[01:01.00] Second\n[00:00.00] Early");
    expect(shiftLrc(raw, -500)).toContain("[00:12.84] First line");
  });
  it("derives plain lyrics", () => {
    expect(plainFromLrc(raw)).toBe("First line\n\nSecond\nEarly");
  });
});
