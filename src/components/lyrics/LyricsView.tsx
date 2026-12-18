import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { activeIndex } from "../../services/lyrics/lrc";
import { clock } from "../../services/synchronization/clock";
import { prefersReducedMotion, useSettings } from "../../stores/settings";
import { useApp } from "../../stores/app";
import { lineParts } from "../../services/lyrics/extras";
import type { LyricLine } from "../../types";

/** Lines advance a hair early so the spring lands on the beat. */
const LEAD_MS = 120;
/** Active line rests this far down the viewport. */
const ANCHOR = 0.46;
/** Spring (mass 1): ζ ≈ 0.88 — continuous, no visible bounce. */
const K = 120;
const C = 19.5;
const STAGGER_MS = 38;
const USER_IDLE_MS = 2600;

type Spring = { x: number; v: number; target: number; pending: number; releaseAt: number };

interface Props {
  lines: LyricLine[];
  /** Word-level highlighting — only when the provider supplied real word stamps. */
  wordTiming: boolean;
  variant?: "main" | "ambient" | "wallpaper";
  /** Click a line to jump the song there. */
  onSeek?: (index: number) => void;
  /** Right-click a line to make a lyric card from it. */
  onShare?: (index: number) => void;
}

/**
 * Centred lyric column. Every line has its own spring; when the active line
 * changes, lines release toward the new offset in a short cascade so the
 * column flows rather than jumps. Positions come from the PlaybackClock
 * (actual Spotify position), read every animation frame.
 */
export const LyricsView = memo(function LyricsView({ lines, wordTiming, variant = "main", onSeek, onShare }: Props) {
  const extras = useApp((s) => s.extras);
  const romanize = useSettings((s) => s.romanize);
  const viewport = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLDivElement | null)[]>([]);
  const springs = useRef<Spring[]>([]);
  const tops = useRef<number[]>([]);
  const heights = useRef<number[]>([]);
  const user = useRef({ offset: 0, lastAt: -Infinity, touchY: 0 });
  const activeRef = useRef(-2);
  const [active, setActive] = useState(-1);
  const [reach, setReach] = useState(2);
  const [browsing, setBrowsing] = useState(false);

  useLayoutEffect(() => {
    springs.current = lines.map(() => ({ x: 0, v: 0, target: 0, pending: 0, releaseAt: 0 }));
    activeRef.current = -2;
    user.current.offset = 0;
    setActive(-1);
  }, [lines]);

  function retarget(idx: number, now: number, immediate = false, noStagger = false) {
    const vp = viewport.current;
    if (!vp) return;
    const focus = Math.max(0, idx);
    const target = vp.clientHeight * ANCHOR - (tops.current[focus] ?? 0) - (heights.current[focus] ?? 0) / 2 + user.current.offset;
    const reduce = prefersReducedMotion();
    springs.current.forEach((s, i) => {
      const rel = i - focus;
      const delay = immediate || noStagger || reduce ? 0 : Math.min(320, Math.max(0, rel + 1) * STAGGER_MS);
      s.pending = target;
      s.releaseAt = now + delay;
      if (immediate || reduce) {
        s.target = s.x = target;
        s.v = 0;
      }
    });
  }

  // Measure (transforms don't affect offsetTop) and adapt how many neighbours show.
  useLayoutEffect(() => {
    const measure = () => {
      tops.current = els.current.map((el) => el?.offsetTop ?? 0);
      heights.current = els.current.map((el) => el?.offsetHeight ?? 0);
      const vp = viewport.current;
      if (vp) {
        const avg = heights.current.reduce((a, b) => a + b, 0) / Math.max(1, heights.current.length);
        const fit = Math.floor((vp.clientHeight * 0.92) / Math.max(40, avg));
        setReach(Math.max(1, Math.min(4, Math.floor((fit - 1) / 2))));
      }
      retarget(activeRef.current, performance.now(), true);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (viewport.current) ro.observe(viewport.current);
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, extras, romanize]);

  // Seeks / track changes: snap the column instead of cascading through it.
  useEffect(
    () =>
      clock.subscribe(() => {
        activeRef.current = -2;
      }),
    []
  );

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.064, (now - last) / 1000);
      last = now;
      const u = user.current;
      if (u.offset !== 0 && now - u.lastAt > USER_IDLE_MS) {
        u.offset = 0;
        setBrowsing(false);
        retarget(activeRef.current, now);
      }

      const pos = clock.read(now);
      const idx = activeIndex(lines, pos + LEAD_MS);
      if (idx !== activeRef.current) {
        const jump = activeRef.current === -2 || Math.abs(idx - activeRef.current) > 3;
        activeRef.current = idx;
        setActive(idx);
        retarget(idx, now, false, jump);
      }

      const cur = lines[idx];
      const el = els.current[idx];
      if (cur && el) {
        if (cur.kind === "gap") {
          el.style.setProperty("--p", String(Math.min(1, Math.max(0, (pos - cur.time) / Math.max(1, cur.end - cur.time)))));
        } else if (wordTiming && cur.words) {
          const spans = el.querySelectorAll<HTMLElement>(".w");
          cur.words.forEach((w, i) => {
            const f = Math.min(1, Math.max(0, (pos - w.time) / Math.max(80, w.end - w.time)));
            spans[i]?.style.setProperty("--wf", f.toFixed(3));
          });
        }
      }

      const steps = Math.ceil(dt / (1 / 240));
      const h = dt / Math.max(1, steps);
      const ss = springs.current;
      for (let i = 0; i < ss.length; i++) {
        const s = ss[i];
        if (now >= s.releaseAt) s.target = s.pending;
        if (Math.abs(s.x - s.target) < 0.05 && Math.abs(s.v) < 0.05) {
          s.x = s.target;
          s.v = 0;
        } else {
          for (let k = 0; k < steps; k++) {
            s.v += (-K * (s.x - s.target) - C * s.v) * h;
            s.x += s.v * h;
          }
        }
        const node = els.current[i];
        if (node) node.style.transform = `translate3d(0, ${s.x.toFixed(2)}px, 0)`;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, wordTiming]);

  // Manual browsing with wheel / touch; auto-follow resumes when idle.
  useEffect(() => {
    const vp = viewport.current;
    if (!vp) return;
    const nudge = (dy: number) => {
      const u = user.current;
      const total = tops.current.at(-1) ?? 0;
      u.offset = Math.max(-total, Math.min(total, u.offset - dy));
      u.lastAt = performance.now();
      setBrowsing(true);
      retarget(activeRef.current, u.lastAt, false, true);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      nudge(e.deltaY * (e.deltaMode === 1 ? 32 : 1));
    };
    const onTouchStart = (e: TouchEvent) => (user.current.touchY = e.touches[0].clientY);
    const onTouchMove = (e: TouchEvent) => {
      nudge(user.current.touchY - e.touches[0].clientY);
      user.current.touchY = e.touches[0].clientY;
    };
    vp.addEventListener("wheel", onWheel, { passive: false });
    vp.addEventListener("touchstart", onTouchStart, { passive: true });
    vp.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => {
      vp.removeEventListener("wheel", onWheel);
      vp.removeEventListener("touchstart", onTouchStart);
      vp.removeEventListener("touchmove", onTouchMove);
    };
  }, [lines]);

  return (
    <div ref={viewport} className={`lyrics ${variant} ${browsing ? "browsing" : ""} ${onSeek ? "seekable" : ""}`}>
      <div className="lyrics-track">
        {lines.map((line, i) => {
          const rel = active < 0 ? i + 1 : i - active;
          const state = rel === 0 ? "active" : rel < 0 ? "past" : "next";
          const hidden = !browsing && Math.abs(rel) > reach;
          return (
            <div
              key={`${i}-${line.time}`}
              ref={(el) => {
                els.current[i] = el;
              }}
              className={`lyric ${line.kind} ${state} ${hidden ? "far" : ""}`}
              style={{ "--d": Math.min(Math.abs(rel), 5) } as React.CSSProperties}
              onClick={onSeek && line.kind === "line" ? () => onSeek(i) : undefined}
              onContextMenu={
                onShare && line.kind === "line"
                  ? (e) => {
                      e.preventDefault();
                      onShare(i);
                    }
                  : undefined
              }
            >
              {line.kind === "line" ? (
                <>
                <span className="lyric-body">
                  {wordTiming && line.words && !(romanize === "replace" && extras?.roman?.[i]) ? (
                    line.words.map((w, j) => (
                      <span key={j} className="w">
                        {w.text}
                        {j < line.words!.length - 1 ? " " : ""}
                      </span>
                    ))
                  ) : (
                    lineParts(i, line.text, extras, romanize).main
                  )}
                </span>
                {lineParts(i, line.text, extras, romanize).subs.map((sub, k) => (
                  <span key={k} className="lyric-sub">
                    {sub}
                  </span>
                ))}
                </>
              ) : (
                <span className="dots" aria-label="Instrumental">
                  <i />
                  <i />
                  <i />
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
});
