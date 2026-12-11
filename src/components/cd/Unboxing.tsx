import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { buildUnboxing } from "../../animations/unboxing";
import { finishUnboxing } from "../../app/controller";
import { currentTrack, useApp } from "../../stores/app";
import { useSettings } from "../../stores/settings";
import { JewelCase } from "./JewelCase";
import { Disc } from "./Disc";

/** Longest we will hold at "spin" waiting for lyrics before revealing anyway. */
const MAX_HOLD_MS = 2600;

function caseUnit() {
  const W = Math.min(window.innerHeight * 0.46, window.innerWidth * 0.34, 520);
  return Math.max(1.2, W / 142);
}

/**
 * Overlay that plays the unboxing for one track. Keyed by runId upstream, so a
 * rapid track change unmounts (killing the timeline) and starts fresh.
 */
export function Unboxing({ onReveal }: { onReveal: () => void }) {
  const run = useApp((s) => s.unboxing)!;
  const track = useApp(currentTrack);
  const lyricsStatus = useApp((s) => s.lyrics.status);
  const intensity = useSettings((s) => s.animationIntensity);
  const speed = useSettings((s) => s.transitionSpeed);

  const refs = {
    overlay: useRef<HTMLDivElement>(null),
    rig: useRef<HTMLDivElement>(null),
    jewelCase: useRef<HTMLDivElement>(null),
    lid: useRef<HTMLDivElement>(null),
    disc: useRef<HTMLDivElement>(null),
    spin: useRef<HTMLDivElement>(null),
    caption: useRef<HTMLDivElement>(null),
  };
  const api = useRef<ReturnType<typeof buildUnboxing> | null>(null);
  const [u] = useState(caseUnit);
  const [holding, setHolding] = useState(false);
  const ready = useRef(false);
  const skipped = useRef(false);
  ready.current = lyricsStatus !== "loading";
  const skip = () => {
    skipped.current = true;
    api.current?.skip();
  };

  // Freeze the presented track at mount (a new song gets a new run), but let
  // late-arriving artwork for the same song flow in.
  const [frozen] = useState(() => track);
  const shown = track && frozen && track.id === frozen.id ? track : frozen;

  useLayoutEffect(() => {
    const el = Object.fromEntries(Object.entries(refs).map(([k, r]) => [k, r.current])) as unknown as Record<keyof typeof refs, HTMLElement>;
    if (Object.values(el).some((x) => !x)) return;
    let holdTimer: ReturnType<typeof setTimeout> | undefined;

    const a = buildUnboxing(el, {
      u,
      intensity,
      speed,
      variant: run.variant,
      onReveal,
      onComplete: () => finishUnboxing(run.runId),
    });
    api.current = a;

    // Pause at "hold" only if lyrics aren't ready yet; resume when they are (or after a cap).
    a.timeline.addPause("hold", () => {
      if (ready.current || skipped.current) return void a.timeline.play();
      setHolding(true);
      holdTimer = setTimeout(() => a.timeline.play(), MAX_HOLD_MS);
    });
    a.play();

    return () => {
      clearTimeout(holdTimer);
      a.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lyrics arrived while holding → continue immediately.
  useEffect(() => {
    const tl = api.current?.timeline;
    if (holding && lyricsStatus !== "loading" && tl?.paused()) {
      setHolding(false);
      tl.play();
    }
  }, [holding, lyricsStatus]);

  // Skip with Escape / Enter / click.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter") {
        e.preventDefault();
        e.stopImmediatePropagation();
        skip();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  if (!shown) return null;
  const title = shown.name;
  const artist = shown.artists.join(", ");

  return (
    <div
      ref={refs.overlay}
      className="unbox"
      style={{ "--u": `${u}px` } as React.CSSProperties}
      onClick={skip}
      role="presentation"
    >
      <div className="unbox-light" />
      <div className="ux-scene">
        <div className="ux-rig" ref={refs.rig}>
          <JewelCase ref={refs.jewelCase} lidRef={refs.lid} art={shown.artwork.large} title={title} artist={artist} album={shown.album} />
          <Disc ref={refs.disc} spinRef={refs.spin} title={title} artist={artist} />
        </div>
      </div>

      <div className="unbox-caption" ref={refs.caption}>
        <div className="eyebrow">Now Playing</div>
        <div className="title">{title}</div>
        <div className="artist">{artist}</div>
        <div className="hold" style={{ opacity: holding ? 1 : 0 }}>
          Preparing your lyrics…
        </div>
      </div>

      <button
        className="unbox-skip"
        onClick={(e) => {
          e.stopPropagation();
          skip();
        }}
      >
        Skip
      </button>
    </div>
  );
}
