import { useEffect, useRef, useState } from "react";
import { seekTo } from "../../app/controller";
import { clock } from "../../services/synchronization/clock";

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** rAF-driven progress (no React re-render per frame) with click/drag seeking. */
export function Progress({ duration, canSeek, compact = false }: { duration: number; canSeek: boolean; compact?: boolean }) {
  const rail = useRef<HTMLDivElement>(null);
  const cur = useRef<HTMLSpanElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const dragRef = useRef<number | null>(null);
  dragRef.current = drag;

  useEffect(() => {
    let raf = 0;
    let lastSec = -1;
    const loop = () => {
      const p = dragRef.current ?? clock.raw();
      rail.current?.style.setProperty("--x", String(duration ? Math.min(1, p / duration) : 0));
      const sec = Math.floor(p / 1000);
      if (sec !== lastSec && cur.current) {
        cur.current.textContent = fmt(p);
        lastSec = sec;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [duration]);

  const posFrom = (clientX: number) => {
    const r = rail.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * duration;
  };

  const onDown = (e: React.PointerEvent) => {
    if (!canSeek) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDrag(posFrom(e.clientX));
  };
  const onMove = (e: React.PointerEvent) => {
    if (dragRef.current !== null) setDrag(posFrom(e.clientX));
  };
  const onUp = () => {
    if (dragRef.current !== null) void seekTo(dragRef.current);
    setDrag(null);
  };

  return (
    <div className={`progress ${compact ? "compact" : ""}`}>
      {!compact && (
        <span ref={cur} className="time">
          0:00
        </span>
      )}
      <div
        ref={rail}
        className={`rail ${canSeek ? "seekable" : ""} ${drag !== null ? "dragging" : ""}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        role="slider"
        aria-label="Playback position"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration / 1000)}
      >
        <div className="fill" />
        <div className="knob" />
      </div>
      {!compact && <span className="time">{fmt(duration)}</span>}
      {compact && <span ref={cur} hidden />}
    </div>
  );
}
