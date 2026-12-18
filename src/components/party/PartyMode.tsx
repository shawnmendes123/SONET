import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Minimize } from "lucide-react";
import { currentTrack, useApp } from "../../stores/app";
import { useSettings } from "../../stores/settings";
import { clock } from "../../services/synchronization/clock";
import { activeIndex } from "../../services/lyrics/lrc";
import { lineParts } from "../../services/lyrics/extras";
import { exitAmbient } from "../../app/modes";
import { Wordmark } from "../branding/Wordmark";
import type { LyricLine } from "../../types";

/** The line being sung right now, re-rendering only when it changes. */
export function useActiveLine(lines: LyricLine[] | null) {
  const [idx, setIdx] = useState(-1);
  const [progress, setProgress] = useState(0);
  const last = useRef(-2);
  useEffect(() => {
    if (!lines) return;
    let raf = 0;
    const frame = () => {
      const pos = clock.read() + 120;
      const i = activeIndex(lines, pos);
      if (i !== last.current) {
        last.current = i;
        setIdx(i);
      }
      const cur = lines[i];
      if (cur?.kind === "gap") setProgress(Math.min(1, Math.max(0, (pos - cur.time) / Math.max(1, cur.end - cur.time))));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      last.current = -2;
    };
  }, [lines]);
  return { idx, progress };
}

/** Huge lyrics for a TV or projector: the current line, with the next one waiting. */
export function PartyMode() {
  const lyrics = useApp((s) => s.lyrics);
  const track = useApp(currentTrack);
  const extras = useApp((s) => s.extras);
  const romanize = useSettings((s) => s.romanize);
  const lines = lyrics.status === "synced" ? lyrics.doc.lines : null;
  const { idx } = useActiveLine(lines);
  const [awake, setAwake] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const wake = () => {
      setAwake(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setAwake(false), 2200);
    };
    wake();
    window.addEventListener("mousemove", wake);
    return () => {
      window.removeEventListener("mousemove", wake);
      clearTimeout(timer.current);
    };
  }, []);

  const textAt = (i: number) => {
    const l = lines?.[i];
    return l?.kind === "line" ? lineParts(i, l.text, extras, romanize) : null;
  };
  const cur = idx >= 0 ? lines?.[idx] : null;
  const now = textAt(idx);
  let nextIdx = idx + 1;
  while (lines && nextIdx < lines.length && lines[nextIdx].kind !== "line") nextIdx++;
  const next = textAt(nextIdx);

  return (
    <motion.div className={`party ${awake ? "awake" : ""}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8 }}>
      <div className="party-top">
        {track && (
          <div className="party-meta">
            {track.artwork.small && <img src={track.artwork.small} alt="" />}
            <div>
              <div className="t">{track.name}</div>
              <div className="a">{track.artists.join(", ")}</div>
            </div>
          </div>
        )}
        <Wordmark size={18} />
      </div>

      <div className="party-stage">
        {!lines ? (
          <div className="party-now quiet">{track ? track.name : "Play something"}</div>
        ) : (
          <>
            <motion.div key={idx} className="party-now" initial={{ opacity: 0, y: 40, filter: "blur(12px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
              {now ? now.main : cur?.kind === "gap" || idx < 0 ? <span className="party-dots">• • •</span> : ""}
              {now?.subs.map((s, k) => (
                <div key={k} className="party-sub">
                  {s}
                </div>
              ))}
            </motion.div>
            {next && (
              <motion.div key={`n${nextIdx}`} className="party-next" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 0.15 }}>
                {next.main}
              </motion.div>
            )}
          </>
        )}
      </div>

      <button className="icon-btn party-exit" onClick={exitAmbient} aria-label="Exit party mode" title="Exit (Esc)">
        <Minimize size={16} />
      </button>
    </motion.div>
  );
}
