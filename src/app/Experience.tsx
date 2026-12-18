import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Minimize, Minus, Plus } from "lucide-react";
import { currentTrack, useApp } from "../stores/app";
import { useSettings } from "../stores/settings";
import { exitAmbient, openSettings, toggleAmbient, toggleMini, togglePartyMode } from "./modes";
import { TitleBar } from "../components/navigation/TitleBar";
import { LyricsStage } from "../components/lyrics/LyricsStage";
import { PlayerBar } from "../components/player/PlayerBar";
import { Unboxing } from "../components/cd/Unboxing";
import { MiniPlayer } from "../components/mini/MiniPlayer";
import { PartyMode } from "../components/party/PartyMode";
import { openShare } from "./controller";
import { toggleFloating } from "./features";

/** The connected app: main lyrics view, ambient installation or mini-player. */
export function Experience() {
  const mode = useApp((s) => s.mode);
  const unboxing = useApp((s) => s.unboxing);
  const [hidden, setHidden] = useState(false);

  // Lyrics hide while a fresh unboxing starts and emerge on its reveal cue.
  useEffect(() => {
    if (unboxing) setHidden(true);
    else setHidden(false);
  }, [unboxing?.runId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (mode === "mini") return <MiniPlayer />;

  return (
    <>
      {mode === "main" ? (
        <div className="main">
          <TitleBar
            onAmbient={() => void toggleAmbient()}
            onMini={() => void toggleMini()}
            onSettings={() => openSettings()}
            onRecap={() => useApp.getState().patch({ recapOpen: true })}
            onParty={() => void togglePartyMode()}
          />
          <section className={`stage ${hidden ? "veiled" : "revealed"}`}>
            <NowHeader />
            <LyricsStage />
          </section>
          <PlayerBar onAmbient={() => void toggleAmbient()} onShare={() => openShare()} onFloating={() => void toggleFloating()} />
        </div>
      ) : mode === "party" ? (
        <PartyMode />
      ) : (
        <AmbientMode hidden={hidden} />
      )}
      {unboxing && <Unboxing key={unboxing.runId} onReveal={() => setHidden(false)} />}
    </>
  );
}

function NowHeader() {
  const track = useApp(currentTrack);
  return (
    <div className="now">
      <AnimatePresence mode="wait">
        {track && (
          <motion.div
            key={track.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="now-title">{track.name}</span>
            <span className="now-sep">—</span>
            <span className="now-artist">{track.artists.join(", ")}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Full-screen installation: lyrics floating in a dark room. */
function AmbientMode({ hidden }: { hidden: boolean }) {
  const track = useApp(currentTrack);
  const size = useSettings((s) => s.ambientLyricSize);
  const set = useSettings((s) => s.set);
  const [awake, setAwake] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const wake = () => {
      setAwake(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setAwake(false), 2600);
    };
    wake();
    window.addEventListener("mousemove", wake);
    return () => {
      window.removeEventListener("mousemove", wake);
      clearTimeout(timer.current);
    };
  }, []);

  return (
    <motion.div
      className={`ambient-mode ${awake ? "awake" : ""}`}
      initial={{ opacity: 0, scale: 1.02 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
    >
      <section className={`stage ${hidden ? "veiled" : "revealed"}`}>
        <LyricsStage variant="ambient" />
      </section>
      {track && (
        <div className="am-meta">
          {track.artwork.small && <img src={track.artwork.small} alt="" />}
          <div>
            <div className="am-title">{track.name}</div>
            <div className="am-artist">{track.artists.join(", ")}</div>
          </div>
        </div>
      )}
      <div className="am-controls">
        <button className="icon-btn" onClick={() => set("ambientLyricSize", Math.max(0.8, +(size - 0.1).toFixed(2)))} aria-label="Smaller lyrics">
          <Minus size={15} />
        </button>
        <button className="icon-btn" onClick={() => set("ambientLyricSize", Math.min(2, +(size + 0.1).toFixed(2)))} aria-label="Larger lyrics">
          <Plus size={15} />
        </button>
        <button className="icon-btn" onClick={exitAmbient} aria-label="Exit ambient mode" title="Exit (Esc)">
          <Minimize size={15} />
        </button>
      </div>
    </motion.div>
  );
}
