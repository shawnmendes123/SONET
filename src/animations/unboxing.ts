import gsap from "gsap";

export type UnboxVariant = "initial" | "change" | "cached";

export interface UnboxElements {
  overlay: HTMLElement;
  rig: HTMLElement;
  jewelCase: HTMLElement;
  lid: HTMLElement;
  disc: HTMLElement;
  spin: HTMLElement;
  caption: HTMLElement;
}

export interface UnboxOptions {
  u: number; // px per millimetre of the case
  intensity: number; // 0–1: rotation amplitude and depth
  speed: number; // user transition speed multiplier
  variant: UnboxVariant;
  /** Called when the lyrics should begin to emerge (overlaps the exit). */
  onReveal: () => void;
  onComplete: () => void;
}

/** Variant time-scales: cached songs open much faster. */
const SCALE: Record<UnboxVariant, number> = { initial: 1, change: 1.18, cached: 2.1 };

/**
 * The SONET unboxing — five stages on one GSAP timeline (~2.6 s at 1×):
 *   1 ARRIVE   case floats in and turns into position
 *   2 OPEN     acrylic lid swings open on its hinge
 *   3 RELEASE  disc lifts off the spindle and slides toward the viewer
 *   4 SPIN     disc turns square to camera; holographic light sweeps
 *   5 REVEAL   disc recedes and shrinks, case fades, ambient blooms, lyrics emerge
 * A "hold" label sits between 4 and 5: the caller may pause there while lyrics
 * are still loading (the disc keeps spinning on its own tween).
 */
export function buildUnboxing(el: UnboxElements, o: UnboxOptions) {
  const { u } = o;
  const I = Math.max(0.15, o.intensity);
  const D = 10 * u;

  // Spin runs independently of the timeline so holding never stops the record.
  const spin = gsap.to(el.spin, { rotation: "+=360", duration: 1.15, ease: "none", repeat: -1, paused: true });
  spin.timeScale(0.0001);

  gsap.set(el.overlay, { "--veil": "84%", "--light-o": 0, "--glow-o": 0 });
  gsap.set(el.rig, { x: 0, y: 40 * u * I, z: -520 * u * I, rotationX: 26 * I, rotationY: 34 * I, rotationZ: -5 * I });
  gsap.set(el.jewelCase, { z: 0, "--case-o": 1, "--sheen-x": "-70%" });
  gsap.set(el.lid, { z: D / 2, rotationY: 0, transformOrigin: "0% 50%" });
  gsap.set(el.disc, { x: 0, y: 0, z: -D / 2 + 2.2 * u, rotationX: 0, rotationY: 0, scale: 1, opacity: 1, filter: "none", "--ang": "20deg" });
  gsap.set(el.caption, { opacity: 0, y: 12 });

  const tl = gsap.timeline({ paused: true, onComplete: o.onComplete });

  /* 1 — ARRIVE */
  tl.addLabel("arrive", 0)
    .fromTo(el.overlay, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "power1.out" }, 0)
    .to(el.overlay, { "--light-o": 1, duration: 1.2, ease: "power2.out" }, 0.1)
    .to(el.rig, { y: 0, z: 0, rotationX: 12 * I, rotationY: -12 * I, rotationZ: 0, duration: 0.85, ease: "power3.out" }, 0)
    .to(el.caption, { opacity: 1, y: 0, duration: 0.6, ease: "power2.out" }, 0.25)
    .to(el.jewelCase, { "--sheen-x": "60%", duration: 1.1, ease: "power2.inOut" }, 0.05);

  /* 2 — OPEN (lid swings toward the viewer on the left hinge, with a soft settle) */
  tl.addLabel("open", 0.62)
    .to(el.lid, { rotationY: -124, duration: 0.6, ease: "power3.inOut" }, "open")
    .to(el.lid, { rotationY: -118, duration: 0.22, ease: "sine.out" }, ">")
    .to(el.rig, { x: -18 * u, rotationX: 20 * I, rotationY: 10 * I, duration: 0.8, ease: "power2.inOut" }, "open");

  /* 3 — RELEASE (lift off the spindle, then glide out toward the viewer) */
  tl.addLabel("release", 1.12)
    .to(el.disc, { z: -D / 2 + 9 * u, duration: 0.2, ease: "power2.out" }, "release")
    .add(() => {
      spin.play();
      gsap.to(spin, { timeScale: 1, duration: 1.1, ease: "power2.in" });
    }, "release+=0.1")
    .to(el.disc, { x: 44 * u, y: -6 * u, z: 120 * u * I + 20 * u, rotationX: -14 * I, rotationY: -10 * I, duration: 0.62, ease: "power3.inOut" }, "release+=0.16")
    .to(el.overlay, { "--glow-o": 1, duration: 0.9, ease: "power1.out" }, "release+=0.2");

  /* 4 — SPIN (square to camera, light sweeps the surface) */
  tl.addLabel("spin", 1.72)
    .to(el.rig, { x: 0, rotationX: 0, rotationY: 0, duration: 0.6, ease: "power2.inOut" }, "spin")
    .to(el.disc, { x: -3 * u, y: 0, z: 210 * u, rotationX: 0, rotationY: 0, duration: 0.6, ease: "power2.inOut" }, "spin")
    .to(el.jewelCase, { z: -140 * u, "--case-o": 0.22, duration: 0.6, ease: "power2.inOut" }, "spin")
    .to(el.disc, { "--ang": "250deg", duration: 1.4, ease: "sine.inOut" }, "spin-=0.3")
    .addLabel("hold", 2.3);

  /* 5 — REVEAL */
  tl.add(() => {
    window.dispatchEvent(new CustomEvent("sonet:bloom"));
  }, "hold")
    .fromTo(el.disc, { filter: "blur(0px)" }, { z: -900 * u, scale: 0.35, opacity: 0, filter: "blur(10px)", duration: 0.75, ease: "power2.in", immediateRender: false }, "hold")
    .to(el.jewelCase, { "--case-o": 0, z: -360 * u, duration: 0.5, ease: "power2.in" }, "hold")
    .to(el.caption, { opacity: 0, y: -8, duration: 0.35, ease: "power1.in" }, "hold")
    .add(o.onReveal, "hold+=0.25")
    .to(el.overlay, { "--veil": "0%", "--light-o": 0, duration: 0.6, ease: "power1.inOut" }, "hold+=0.15")
    .to(el.overlay, { opacity: 0, duration: 0.3, ease: "power1.in" }, "hold+=0.5");

  tl.timeScale(SCALE[o.variant] * o.speed);

  return {
    timeline: tl,
    holdTime: tl.labels.hold,
    play: () => tl.play(0),
    skip: () => {
      // Jump straight to the reveal; it still plays out for continuity, quickly.
      if (tl.time() < tl.labels.hold) tl.seek("hold");
      tl.timeScale(3).play();
    },
    kill: () => {
      tl.kill();
      spin.kill();
      gsap.killTweensOf(spin);
    },
  };
}
