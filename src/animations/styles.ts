import gsap from "gsap";
import type { UnboxOptions, UnboxVariant } from "./unboxing";

/**
 * Alternative unboxings. Each follows the same contract as the CD:
 * a paused timeline with a "hold" label (the caller may pause there while
 * lyrics load), onReveal partway through the exit, onComplete at the end.
 */

const SCALE: Record<UnboxVariant, number> = { initial: 1, change: 1.18, cached: 2.1 };

export interface Built {
  timeline: gsap.core.Timeline;
  play: () => void;
  skip: () => void;
  kill: () => void;
}

function finish(tl: gsap.core.Timeline, o: UnboxOptions, extraKill: () => void): Built {
  tl.timeScale(SCALE[o.variant] * o.speed);
  return {
    timeline: tl,
    play: () => tl.play(0),
    skip: () => {
      if (tl.time() < tl.labels.hold) tl.seek("hold");
      tl.timeScale(3).play();
    },
    kill: () => {
      tl.kill();
      extraKill();
    },
  };
}

function exit(tl: gsap.core.Timeline, overlay: HTMLElement, caption: HTMLElement, o: UnboxOptions) {
  tl.add(() => window.dispatchEvent(new CustomEvent("sonet:bloom")), "hold")
    .to(caption, { opacity: 0, y: -8, duration: 0.35, ease: "power1.in" }, "hold")
    .add(o.onReveal, "hold+=0.25")
    .to(overlay, { "--veil": "0%", "--light-o": 0, duration: 0.6, ease: "power1.inOut" }, "hold+=0.15")
    .to(overlay, { opacity: 0, duration: 0.3, ease: "power1.in" }, "hold+=0.5");
}

/* ------------------------------------------------------------------ */
/* Vinyl: the record slides out of its sleeve and spins up             */
/* ------------------------------------------------------------------ */

export interface VinylEls {
  overlay: HTMLElement;
  rig: HTMLElement;
  sleeve: HTMLElement;
  record: HTMLElement;
  spin: HTMLElement;
  caption: HTMLElement;
}

export function buildVinyl(el: VinylEls, o: UnboxOptions): Built {
  const { u } = o;
  const I = Math.max(0.15, o.intensity);
  const spin = gsap.to(el.spin, { rotation: "+=360", duration: 1.8, ease: "none", repeat: -1, paused: true });
  spin.timeScale(0.0001);

  gsap.set(el.overlay, { "--veil": "84%", "--light-o": 0, "--glow-o": 0 });
  gsap.set(el.rig, { x: 0, y: 30 * u * I, z: -480 * u * I, rotationX: 18 * I, rotationY: 30 * I, rotationZ: -4 * I });
  gsap.set(el.sleeve, { x: 0, z: 2 * u, opacity: 1 });
  gsap.set(el.record, { x: 0, z: 0, scale: 0.97, opacity: 1, filter: "none" });
  gsap.set(el.caption, { opacity: 0, y: 12 });

  const tl = gsap.timeline({ paused: true, onComplete: o.onComplete });
  tl.fromTo(el.overlay, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "power1.out" }, 0)
    .to(el.overlay, { "--light-o": 1, duration: 1.2, ease: "power2.out" }, 0.1)
    .to(el.rig, { y: 0, z: 0, rotationX: 8 * I, rotationY: -10 * I, rotationZ: 0, duration: 0.85, ease: "power3.out" }, 0)
    .to(el.caption, { opacity: 1, y: 0, duration: 0.6, ease: "power2.out" }, 0.25)
    // Slide the record out to the right.
    .addLabel("slide", 0.7)
    .to(el.record, { x: 62 * u, duration: 0.7, ease: "power3.inOut" }, "slide")
    .to(el.sleeve, { x: -30 * u, duration: 0.7, ease: "power3.inOut" }, "slide")
    .add(() => {
      spin.play();
      gsap.to(spin, { timeScale: 1, duration: 1.2, ease: "power2.in" });
    }, "slide+=0.35")
    .to(el.overlay, { "--glow-o": 1, duration: 0.9, ease: "power1.out" }, "slide+=0.3")
    // Record to centre stage, sleeve falls back.
    .addLabel("spin", 1.45)
    .to(el.rig, { rotationX: 0, rotationY: 0, duration: 0.6, ease: "power2.inOut" }, "spin")
    .to(el.record, { x: 0, z: 150 * u, scale: 1, duration: 0.65, ease: "power2.inOut" }, "spin")
    .to(el.sleeve, { x: -70 * u, z: -160 * u, opacity: 0.25, duration: 0.65, ease: "power2.inOut" }, "spin")
    .addLabel("hold", 2.15)
    .fromTo(el.record, { filter: "blur(0px)" }, { z: -900 * u, scale: 0.4, opacity: 0, filter: "blur(10px)", duration: 0.75, ease: "power2.in", immediateRender: false }, "hold")
    .to(el.sleeve, { opacity: 0, duration: 0.4 }, "hold");
  exit(tl, el.overlay, el.caption, o);
  return finish(tl, o, () => {
    spin.kill();
    gsap.killTweensOf(spin);
  });
}

/* ------------------------------------------------------------------ */
/* Cassette: tilts into view, reels turn                               */
/* ------------------------------------------------------------------ */

export interface CassetteEls {
  overlay: HTMLElement;
  rig: HTMLElement;
  shell: HTMLElement;
  reels: HTMLElement[];
  caption: HTMLElement;
}

export function buildCassette(el: CassetteEls, o: UnboxOptions): Built {
  const { u } = o;
  const I = Math.max(0.15, o.intensity);
  const reels = gsap.to(el.reels, { rotation: "-=360", duration: 1.4, ease: "none", repeat: -1, paused: true });
  reels.timeScale(0.0001);

  gsap.set(el.overlay, { "--veil": "84%", "--light-o": 0, "--glow-o": 0 });
  gsap.set(el.rig, { x: 0, y: 160 * u * I, z: -300 * u * I, rotationX: 58 * I, rotationY: -8 * I, rotationZ: 6 * I });
  gsap.set(el.shell, { z: 0, scale: 1, opacity: 1, filter: "none" });
  gsap.set(el.caption, { opacity: 0, y: 12 });

  const tl = gsap.timeline({ paused: true, onComplete: o.onComplete });
  tl.fromTo(el.overlay, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "power1.out" }, 0)
    .to(el.overlay, { "--light-o": 1, duration: 1.2, ease: "power2.out" }, 0.1)
    .to(el.rig, { y: 0, z: 0, rotationX: 16 * I, rotationY: 14 * I, rotationZ: -3 * I, duration: 0.95, ease: "power3.out" }, 0)
    .to(el.caption, { opacity: 1, y: 0, duration: 0.6, ease: "power2.out" }, 0.3)
    .add(() => {
      reels.play();
      gsap.to(reels, { timeScale: 1, duration: 0.8, ease: "power2.in" });
    }, 0.75)
    .to(el.overlay, { "--glow-o": 1, duration: 0.9, ease: "power1.out" }, 0.8)
    .addLabel("turn", 1.05)
    .to(el.rig, { rotationX: 0, rotationY: 0, rotationZ: 0, z: 140 * u, duration: 0.8, ease: "power2.inOut" }, "turn")
    .addLabel("hold", 2.05)
    .fromTo(el.shell, { filter: "blur(0px)" }, { z: -800 * u, scale: 0.45, opacity: 0, filter: "blur(10px)", duration: 0.7, ease: "power2.in", immediateRender: false }, "hold");
  exit(tl, el.overlay, el.caption, o);
  return finish(tl, o, () => {
    reels.kill();
    gsap.killTweensOf(reels);
  });
}

/* ------------------------------------------------------------------ */
/* Fade: just the cover, breathing in and out                          */
/* ------------------------------------------------------------------ */

export interface FadeEls {
  overlay: HTMLElement;
  art: HTMLElement;
  caption: HTMLElement;
}

export function buildFade(el: FadeEls, o: UnboxOptions): Built {
  gsap.set(el.overlay, { "--veil": "84%", "--light-o": 0, "--glow-o": 0 });
  gsap.set(el.art, { scale: 0.9, opacity: 0, filter: "blur(14px)" });
  gsap.set(el.caption, { opacity: 0, y: 12 });

  const tl = gsap.timeline({ paused: true, onComplete: o.onComplete });
  tl.fromTo(el.overlay, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "power1.out" }, 0)
    .to(el.overlay, { "--light-o": 1, "--glow-o": 1, duration: 0.9, ease: "power2.out" }, 0.05)
    .to(el.art, { scale: 1, opacity: 1, filter: "blur(0px)", duration: 0.7, ease: "power3.out" }, 0.05)
    .to(el.caption, { opacity: 1, y: 0, duration: 0.5, ease: "power2.out" }, 0.2)
    .addLabel("hold", 1.0)
    .to(el.art, { scale: 1.06, opacity: 0, filter: "blur(12px)", duration: 0.55, ease: "power2.in" }, "hold");
  exit(tl, el.overlay, el.caption, o);
  return finish(tl, o, () => {});
}
