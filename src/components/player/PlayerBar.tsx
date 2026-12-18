import { Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX, Expand, Share2, Captions } from "lucide-react";
import { useSettings } from "../../stores/settings";
import { cycleRepeat, nextTrack, previousTrack, setVolume, togglePlay, toggleShuffle } from "../../app/controller";
import { currentTrack, useApp } from "../../stores/app";
import { DiscO } from "../branding/Wordmark";
import { Progress } from "./Progress";

const I = { size: 17, strokeWidth: 1.6 };

export function PlayerBar({ onAmbient, onShare, onFloating }: { onAmbient: () => void; onShare: () => void; onFloating: () => void }) {
  const floating = useSettings((s) => s.floating);
  const synced = useApp((s) => s.lyrics.status === "synced");
  const snap = useApp((s) => s.snapshot);
  const track = useApp(currentTrack);
  const allowed = useApp((s) => s.controlsAllowed) !== false;
  const local = useApp((s) => s.listening === "local");

  const active = snap?.kind === "active" ? snap : null;
  const playing = !!active?.isPlaying;
  const dis = (k: string) => !allowed || !active || active.disallows.includes(k);
  const vol = active?.device?.volume ?? null;
  const canVol = allowed && !!active?.device?.supportsVolume && vol !== null;

  return (
    <footer className="playerbar">
      <div className="pb-left">
        <div className="pb-art">
          {track?.artwork.small ? <img src={track.artwork.small} alt="" draggable={false} /> : <DiscO className="pb-mark" />}
        </div>
        <div className="pb-meta">
          <div className="pb-title">{track?.name ?? "Nothing playing"}</div>
          <div className="pb-artist">{track ? track.artists.join(", ") : local ? "Your music app" : "Spotify"}</div>
        </div>
      </div>

      <div className="pb-center">
        <div className="pb-controls">
          {!local && (
            <button className="icon-btn" data-active={active?.shuffle} disabled={dis("toggling_shuffle")} onClick={toggleShuffle} aria-label="Shuffle">
              <Shuffle {...I} size={15} />
            </button>
          )}
          <button className="icon-btn" disabled={dis("skipping_prev")} onClick={previousTrack} aria-label="Previous">
            <SkipBack {...I} fill="currentColor" />
          </button>
          <button
            className="play-btn"
            disabled={!active}
            onClick={togglePlay}
            aria-label={playing ? "Pause" : "Play"}
            title={allowed ? undefined : "Playback controls need Spotify Premium"}
          >
            {playing ? <Pause size={18} fill="currentColor" strokeWidth={0} /> : <Play size={18} fill="currentColor" strokeWidth={0} style={{ marginLeft: 2 }} />}
          </button>
          <button className="icon-btn" disabled={dis("skipping_next")} onClick={nextTrack} aria-label="Next">
            <SkipForward {...I} fill="currentColor" />
          </button>
          {!local && (
            <button
              className="icon-btn"
              data-active={active?.repeat !== "off"}
              disabled={dis("toggling_repeat_context")}
              onClick={cycleRepeat}
              aria-label="Repeat"
            >
              {active?.repeat === "track" ? <Repeat1 {...I} size={15} /> : <Repeat {...I} size={15} />}
            </button>
          )}
        </div>
        <Progress duration={track?.durationMs ?? 0} canSeek={allowed && !!active && !active.disallows.includes("seeking")} />
      </div>

      <div className="pb-right">
        {active?.device && !local && (
          <div className={`volume ${canVol ? "" : "disabled"}`} title={canVol ? active.device.name : "Volume isn't controllable on this device"}>
            <button className="icon-btn" disabled={!canVol} onClick={() => setVolume(vol ? 0 : 50)} aria-label="Mute">
              {!vol ? <VolumeX {...I} size={16} /> : vol < 50 ? <Volume1 {...I} size={16} /> : <Volume2 {...I} size={16} />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={vol ?? 0}
              disabled={!canVol}
              onChange={(e) => setVolume(Number(e.target.value))}
              style={{ "--v": `${vol ?? 0}%` } as React.CSSProperties}
              aria-label="Volume"
            />
          </div>
        )}
        <button className="icon-btn" onClick={onShare} disabled={!synced} aria-label="Make a lyric card" title="Lyric card (Ctrl+S) · or right-click any line">
          <Share2 {...I} size={16} />
        </button>
        <button className="icon-btn" data-active={floating} onClick={onFloating} aria-label="Floating lyrics" title="Floating lyrics (Ctrl+Shift+L)">
          <Captions {...I} size={16} />
        </button>
        <button className="icon-btn" onClick={onAmbient} aria-label="Ambient mode" title="Ambient mode (Ctrl+Shift+F)">
          <Expand {...I} size={16} />
        </button>
      </div>
    </footer>
  );
}
