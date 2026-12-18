import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { buildUnboxing } from "../../animations/unboxing";
import { finishUnboxing } from "../../app/controller";
import { currentTrack, useApp } from "../../stores/app";
import { useSettings } from "../../stores/settings";
import { JewelCase } from "./JewelCase";
import { Disc } from "./Disc";
import { CassetteRig, FadeRig, VinylRig } from "./Rigs";
import { buildCassette, buildFade, buildVinyl, type Built } from "../../animations/styles";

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
  const extra = {
    sleeve: useRef<HTMLDivElement>(null),
    record: useRef<HTMLDivElement>(null),
    vspin: useRef<HTMLDivElement>(null),
    shell: useRef<HTMLDivElement>(null),
    reelA: useRef<HTMLDivElement>(null),
    reelB: useRef<HTMLDivElement>(null),
    fade: useRef<HTMLDivElement>(null),
  };
  const [style] = useState(() => useSettings.getState().unboxingStyle);
  const api = useRef<Built | null>(null);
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
    const opts = { u, intensity, speed, variant: run.variant, onReveal, onComplete: () => finishUnboxing(run.runId) };
    const need = (...els: (HTMLElement | null)[]) => (els.every(Boolean) ? (els as HTMLElement[]) : null);
    let a: typeof api.current = null;
    const [overlay, rig, caption] = [refs.overlay.current, refs.rig.current, refs.caption.current];
    if (style === "vinyl") {
      const e = need(overlay, rig, extra.sleeve.current, extra.record.current, extra.vspin.current, caption);
      if (e) a = buildVinyl({ overlay: e[0], rig: e[1], sleeve: e[2], record: e[3], spin: e[4], caption: e[5] }, opts);
    } else if (style === "cassette") {
      const e = need(overlay, rig, extra.shell.current, extra.reelA.current, extra.reelB.current, caption);
      if (e) a = buildCassette({ overlay: e[0], rig: e[1], shell: e[2], reels: [e[3], e[4]], caption: e[5] }, opts);
    } else if (style === "fade") {
      const e = need(overlay, extra.fade.current, caption);
      if (e) a = buildFade({ overlay: e[0], art: e[1], caption: e[2] }, opts);
    } else {
      const el = Object.fromEntries(Object.entries(refs).map(([k, r]) => [k, r.current])) as unknown as Record<keyof typeof refs, HTMLElement>;
      if (!Object.values(el).some((x) => !x)) a = buildUnboxing(el, opts);
    }
    if (!a) return;
    let holdTimer: ReturnType<typeof setTimeout> | undefined;
    api.current = a;

    // Pause at "hold" only if lyrics aren't ready yet; resume when they are (or after a cap).
    const built = a;
    built.timeline.addPause("hold", () => {
      if (ready.current || skipped.current) return void built.timeline.play();
      setHolding(true);
      holdTimer = setTimeout(() => built.timeline.play(), MAX_HOLD_MS);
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
      <div className={`ux-scene style-${style}`}>
        <div className="ux-rig" ref={refs.rig}>
          {style === "cd" && (
            <>
              <JewelCase ref={refs.jewelCase} lidRef={refs.lid} art={shown.artwork.large} title={title} artist={artist} album={shown.album} />
              <Disc ref={refs.disc} spinRef={refs.spin} title={title} artist={artist} />
            </>
          )}
          {style === "vinyl" && (
            <VinylRig art={shown.artwork.large} title={title} artist={artist} sleeveRef={extra.sleeve} recordRef={extra.record} spinRef={extra.vspin} />
          )}
          {style === "cassette" && <CassetteRig ref={extra.shell} title={title} artist={artist} reelRefs={[extra.reelA, extra.reelB]} />}
        </div>
        {style === "fade" && <FadeRig ref={extra.fade} art={shown.artwork.large} />}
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
