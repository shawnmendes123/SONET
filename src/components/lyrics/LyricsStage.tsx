import { RotateCw } from "lucide-react";
import { nudgeLyrics, reloadLyrics, songOffset } from "../../app/controller";
import { useSettings } from "../../stores/settings";
import { openExternal } from "../../services/platform";
import { currentTrack, useApp } from "../../stores/app";
import { DiscO } from "../branding/Wordmark";
import { LyricsView } from "./LyricsView";

/** Picks the right lyric presentation for the current state. */
export function LyricsStage({ variant = "main" }: { variant?: "main" | "ambient" }) {
  const snapshot = useApp((s) => s.snapshot);
  const lyrics = useApp((s) => s.lyrics);
  const track = useApp(currentTrack);

  if (!snapshot) return <Quiet kicker="Connected to Spotify." title="Listening…" />;

  if (snapshot.kind === "idle" || !track) {
    if (snapshot.kind === "active" && snapshot.itemType === "ad") return <Quiet kicker="Advertisement" title="Back in a moment." />;
    return <Quiet kicker="Nothing playing" title="Let the music speak." sub="Press play in Spotify on any device. SONET will follow." />;
  }

  switch (lyrics.status) {
    case "idle":
    case "loading":
      return (
        <div className="lyrics-state">
          <span className="dots breathing">
            <i />
            <i />
            <i />
          </span>
        </div>
      );
    case "synced":
      return (
        <>
          <LyricsView lines={lyrics.doc.lines} wordTiming={lyrics.doc.hasWordTiming} variant={variant} />
          {variant === "main" && <SyncChip approximate={!!lyrics.approximate} rough={!!lyrics.rough} />}
          {variant === "main" && <Attribution text={lyrics.source.attribution} />}
        </>
      );
    case "plain":
      return (
        <div className={`plain ${variant}`}>
          <div className="eyebrow">Unsynced lyrics</div>
          {lyrics.text.split("\n").map((l, i) => (l.trim() ? <p key={i}>{l}</p> : <br key={i} />))}
          <Attribution text={lyrics.source.attribution} inline />
        </div>
      );
    case "instrumental":
      return <Quiet kicker="Instrumental" title="Let the music speak." art={track.artwork.large} />;
    case "unavailable":
      return (
        <Quiet
          kicker={lyrics.reason === "episode" ? "Podcast" : "No lyrics available."}
          title={lyrics.reason === "episode" ? "Spoken word — just listen." : "Lyrics unavailable"}
          sub={
            lyrics.reason === "disabled"
              ? undefined
              : lyrics.reason === "episode"
                ? undefined
                : "No verified synced lyrics exist for this recording yet."
          }
          art={track.artwork.large}
          action={lyrics.reason === "disabled" ? { label: "Find lyrics", run: reloadLyrics } : undefined}
        />
      );
    case "error":
      return <Quiet kicker="Lyrics unavailable" title={lyrics.message} art={track.artwork.large} action={{ label: "Try again", run: reloadLyrics }} />;
  }
}

function Quiet({
  kicker,
  title,
  sub,
  art,
  action,
}: {
  kicker: string;
  title: string;
  sub?: string;
  art?: string | null;
  action?: { label: string; run: () => void };
}) {
  return (
    <div className="lyrics-state quiet">
      {art !== undefined && (
        <div className="quiet-art">{art ? <img src={art} alt="" draggable={false} /> : <DiscO className="quiet-mark" />}</div>
      )}
      <div className="eyebrow">{kicker}</div>
      <h2>{title}</h2>
      {sub && <p className="caption">{sub}</p>}
      {action && (
        <button className="pill pill-ghost small" onClick={action.run}>
          <RotateCw size={14} strokeWidth={1.75} />
          {action.label}
        </button>
      )}
    </div>
  );
}

/** Appears when the lyrics come from a different cut of the song, or after a per-song nudge. */
function SyncChip({ approximate, rough }: { approximate: boolean; rough: boolean }) {
  useSettings((s) => s.trackOffsets); // re-render when the nudge changes
  useApp((s) => s.lyrics);
  const offset = songOffset();
  if (!approximate && !rough && offset === 0) return null;
  const v = offset / 1000;
  return (
    <div className="sync-chip" role="group" aria-label="Lyrics timing">
      <span className="sync-text">
        {rough
          ? "Rough timing — LRCLIB's lyrics for this song weren't properly synced."
          : approximate
            ? "Timing approximate — LRCLIB has a different version of this song."
            : "Timing adjusted for this song."}
      </span>
      <button className="sync-btn" onClick={() => nudgeLyrics(-500)} title="Lyrics too early? Delay them  ( [ )">
        Later
      </button>
      <span className="sync-val">{offset === 0 ? "0.0 s" : `${v > 0 ? "−" : "+"}${Math.abs(v).toFixed(1)} s`}</span>
      <button className="sync-btn" onClick={() => nudgeLyrics(500)} title="Lyrics too late? Bring them forward  ( ] )">
        Earlier
      </button>
    </div>
  );
}

function Attribution({ text, inline }: { text: string; inline?: boolean }) {
  return (
    <button className={`attribution ${inline ? "inline" : ""}`} onClick={() => void openExternal("https://lrclib.net")}>
      {text}
    </button>
  );
}
