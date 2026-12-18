import { useEffect } from "react";
import { GripHorizontal, Lock, Minus, Plus, X } from "lucide-react";
import { currentTrack, useApp } from "../stores/app";
import { useSettings } from "../stores/settings";
import { lineParts } from "../services/lyrics/extras";
import { useActiveLine } from "../components/party/PartyMode";
import { appWindow } from "../services/platform/window";
import { isTauri } from "../services/platform";
import { EV } from "../services/broadcast";
import { tellMain, useMirror } from "./feed";
import { useViewAppearance } from "./appearance";

/**
 * Floating lyrics: a see-through bar that sits above every window. Locked,
 * clicks pass through it; unlocked, it can be moved, resized and restyled.
 */
export function OverlayApp() {
  useMirror();
  useViewAppearance("overlay");
  const lyrics = useApp((s) => s.lyrics);
  const track = useApp(currentTrack);
  const extras = useApp((s) => s.extras);
  const romanize = useSettings((s) => s.romanize);
  const locked = useSettings((s) => s.floatingLocked);
  const scale = useSettings((s) => s.floatingScale);
  const lines = lyrics.status === "synced" ? lyrics.doc.lines : null;
  const { idx, progress } = useActiveLine(lines);

  // Remember where the bar was left.
  useEffect(() => {
    if (!isTauri()) return;
    let t: ReturnType<typeof setTimeout>;
    const offs: (() => void)[] = [];
    void (async () => {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const w = getCurrentWindow();
      const save = () => {
        clearTimeout(t);
        t = setTimeout(async () => {
          const p = await w.outerPosition();
          const s = await w.outerSize();
          void tellMain(EV.geometry, { x: p.x, y: p.y, width: s.width, height: s.height });
        }, 400);
      };
      offs.push(await w.onMoved(save), await w.onResized(save));
    })();
    return () => offs.forEach((f) => f());
  }, []);

  const cur = lines?.[idx];
  const parts = cur?.kind === "line" ? lineParts(idx, cur.text, extras, romanize) : null;
  let n = idx + 1;
  while (lines && n < lines.length && lines[n].kind !== "line") n++;
  const next = lines?.[n]?.kind === "line" ? lineParts(n, (lines[n] as { text: string }).text, extras, romanize) : null;

  const content = !track ? (
    <div className="ov-line quiet">Nothing playing</div>
  ) : !lines ? (
    <div className="ov-line quiet">
      {track.name} <span className="ov-dim">· {track.artists[0]}</span>
    </div>
  ) : (
    <>
      <div className="ov-line" key={idx}>
        {parts ? (
          parts.main
        ) : (
          <span className="ov-gap">
            <i style={{ transform: `scaleX(${progress})` }} />
          </span>
        )}
      </div>
      {parts?.subs[0] && <div className="ov-sub">{parts.subs[0]}</div>}
      {!parts?.subs.length && next && <div className="ov-next">{next.main}</div>}
    </>
  );

  return (
    <div className={`overlay ${locked ? "locked" : "unlocked"}`} style={{ "--ov-scale": scale } as React.CSSProperties}>
      {!locked && (
        <div className="ov-bar" onMouseDown={(e) => !(e.target as HTMLElement).closest("button") && void appWindow.startDragging()}>
          <GripHorizontal size={14} className="ov-grip" />
          <span className="ov-hint">Drag to move · drag edges to resize</span>
          <button className="icon-btn" onClick={() => void tellMain(EV.overlayAction, "smaller")} aria-label="Smaller text">
            <Minus size={13} />
          </button>
          <button className="icon-btn" onClick={() => void tellMain(EV.overlayAction, "bigger")} aria-label="Larger text">
            <Plus size={13} />
          </button>
          <button className="icon-btn ov-lock" onClick={() => void tellMain(EV.overlayAction, "lock")} title="Lock: clicks pass through">
            <Lock size={13} /> Lock
          </button>
          <button className="icon-btn" onClick={() => void tellMain(EV.overlayAction, "close")} aria-label="Close floating lyrics">
            <X size={14} />
          </button>
        </div>
      )}
      <div className="ov-text">{content}</div>
    </div>
  );
}
