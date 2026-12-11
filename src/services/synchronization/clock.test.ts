import { describe, expect, it } from "vitest";
import { PlaybackClock } from "./clock";

function setup() {
  let t = 0;
  const c = new PlaybackClock(() => t);
  return { c, tick: (ms: number) => (t += ms) };
}
const sample = (progressMs: number, isPlaying = true, trackId = "a") => ({ progressMs, isPlaying, trackId, durationMs: 300_000, rttMs: 0 });

describe("PlaybackClock", () => {
  it("free-runs between polls while playing", () => {
    const { c, tick } = setup();
    c.sync(sample(10_000));
    tick(1000);
    expect(c.read()).toBe(11_000);
  });
  it("freezes while paused", () => {
    const { c, tick } = setup();
    c.sync(sample(10_000, false));
    tick(5000);
    expect(c.read()).toBe(10_000);
  });
  it("snaps on seek", () => {
    const { c, tick } = setup();
    c.sync(sample(10_000));
    tick(1500);
    c.sync(sample(60_000));
    expect(c.read()).toBe(60_000);
  });
  it("blends small drift without ever moving backwards", () => {
    const { c, tick } = setup();
    c.sync(sample(10_000));
    tick(1500);
    c.sync(sample(11_100)); // clock says 11_500 → drift -400
    let last = c.read();
    for (let i = 0; i < 60; i++) {
      tick(16);
      const now = c.read();
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
  });
  it("compensates half the round trip", () => {
    const { c } = setup();
    c.sync({ ...sample(10_000), rttMs: 200 });
    expect(c.read()).toBe(10_100);
  });
  it("applies the user offset", () => {
    const { c } = setup();
    c.offsetMs = 250;
    c.sync(sample(10_000, false));
    expect(c.read()).toBe(10_250);
  });
});
