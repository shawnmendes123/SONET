import { useEffect, useState } from "react";
import { currentTrack, useApp } from "../stores/app";
import { Ambient, Grain } from "../components/ambient/Ambient";
import { LyricsStage } from "../components/lyrics/LyricsStage";
import { Wordmark } from "../components/branding/Wordmark";
import { useMirror } from "./feed";
import { useViewAppearance } from "./appearance";

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="wp-clock">
      <div className="time">{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
      <div className="date">{now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</div>
    </div>
  );
}

/** The desktop itself: an album-lit room with the lyrics, behind your icons. */
export function WallpaperApp() {
  useMirror();
  useViewAppearance("wallpaper");
  const track = useApp(currentTrack);
  const snapshot = useApp((s) => s.snapshot);

  return (
    <div className="app mode-wallpaper">
      <Ambient />
      <Grain />
      <Clock />
      {track ? (
        <section className="stage revealed wp-stage">
          <LyricsStage variant="wallpaper" />
        </section>
      ) : (
        <div className="wp-idle">
          <Wordmark size={34} spinning={snapshot === null} />
          <div className="eyebrow">Music, made visible.</div>
        </div>
      )}
      {track && (
        <div className="wp-meta">
          {track.artwork.small && <img src={track.artwork.small} alt="" />}
          <div>
            <div className="t">{track.name}</div>
            <div className="a">{track.artists.join(", ")}</div>
          </div>
        </div>
      )}
    </div>
  );
}
