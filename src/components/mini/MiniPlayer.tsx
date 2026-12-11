import { useEffect, useRef, useState } from "react";
import { Maximize2, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { nextTrack, previousTrack, togglePlay } from "../../app/controller";
import { toggleMini } from "../../app/modes";
import { activeIndex } from "../../services/lyrics/lrc";
import { clock } from "../../services/synchronization/clock";
import { appWindow } from "../../services/platform/window";
import { currentTrack, useApp } from "../../stores/app";
import { DiscO } from "../branding/Wordmark";
import { Progress } from "../player/Progress";

/** Compact floating player: the main window morphs into this bar. */
export function MiniPlayer() {
  const track = useApp(currentTrack);
  const snap = useApp((s) => s.snapshot);
  const lyrics = useApp((s) => s.lyrics);
  const playing = snap?.kind === "active" && snap.isPlaying;
  const [line, setLine] = useState<string>("");
  const lineKey = useRef(0);

  useEffect(() => {
    if (lyrics.status !== "synced") {
      setLine(
        lyrics.status === "unavailable" ? "No lyrics available." : lyrics.status === "instrumental" ? "Let the music speak." : lyrics.status === "loading" ? "…" : ""
      );
      return;
    }
    let raf = 0;
    let last = -2;
    const loop = () => {
      const i = activeIndex(lyrics.doc.lines, clock.read() + 120);
      if (i !== last) {
        last = i;
        const l = lyrics.doc.lines[i];
        lineKey.current++;
        setLine(!l ? "" : l.kind === "gap" ? "♪" : l.text);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [lyrics]);

  return (
    <div
      className="mini"
      onMouseDown={(e) => {
        if (e.button === 0 && !(e.target as HTMLElement).closest("button, .rail")) void appWindow.startDragging();
      }}
    >
      <div className="mini-art">{track?.artwork.small ? <img src={track.artwork.small} alt="" draggable={false} /> : <DiscO className="pb-mark" />}</div>
      <div className="mini-body">
        <div className="mini-meta">
          <span className={`mini-state ${playing ? "on" : ""}`} />
          <span className="mini-title">{track?.name ?? "Nothing playing"}</span>
          <span className="mini-artist">{track ? `· ${track.artists.join(", ")}` : ""}</span>
        </div>
        <div className="mini-line" key={lineKey.current}>
          {line}
        </div>
        <Progress duration={track?.durationMs ?? 0} canSeek={false} compact />
      </div>
      <div className="mini-controls">
        <button className="icon-btn" onClick={previousTrack} aria-label="Previous">
          <SkipBack size={15} fill="currentColor" strokeWidth={1.5} />
        </button>
        <button className="icon-btn mini-play" onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
          {playing ? <Pause size={16} fill="currentColor" strokeWidth={0} /> : <Play size={16} fill="currentColor" strokeWidth={0} />}
        </button>
        <button className="icon-btn" onClick={nextTrack} aria-label="Next">
          <SkipForward size={15} fill="currentColor" strokeWidth={1.5} />
        </button>
        <button className="icon-btn" onClick={() => void toggleMini()} aria-label="Expand" title="Back to SONET">
          <Maximize2 size={14} strokeWidth={1.6} />
        </button>
      </div>
    </div>
  );
}
