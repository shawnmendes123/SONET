import { useEffect } from "react";
import { useApp } from "../stores/app";
import { prefersReducedMotion, useSettings } from "../stores/settings";
import { setCloseToTray } from "../services/platform";

/** Mirrors settings + album palette onto <html> as attributes and CSS variables. */
export function useAppearance() {
  const s = useSettings();
  const palette = useApp((st) => st.palette);
  const mode = useApp((st) => st.mode);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = s.theme;
    root.dataset.font = s.font;
    root.dataset.mode = mode;
    root.dataset.motion = prefersReducedMotion() ? "reduced" : "full";
    root.style.setProperty("--accent-pct", `${Math.round(s.accentIntensity * 100)}%`);
    root.style.setProperty("--ambient", String(s.ambientIntensity));
    root.style.setProperty("--gradient", String(s.gradientIntensity));
    root.style.setProperty("--lyric-scale", String(s.lyricSize));
    root.style.setProperty("--lyric-gap", String(s.lyricSpacing));
    root.style.setProperty("--ambient-lyric-scale", String(s.ambientLyricSize));
    root.style.setProperty("color-scheme", s.theme === "light" ? "light" : "dark");
  }, [s.theme, s.font, s.accentIntensity, s.ambientIntensity, s.gradientIntensity, s.lyricSize, s.lyricSpacing, s.ambientLyricSize, s.reducedMotion, mode]);

  useEffect(() => {
    const root = document.documentElement.style;
    if (palette) {
      root.setProperty("--p1", palette[0]);
      root.setProperty("--p2", palette[1]);
      root.setProperty("--p3", palette[2]);
    } else if (s.theme === "album") {
      // No artwork: a neutral violet room until a cover arrives.
      root.setProperty("--p1", "#6d4bd8");
      root.setProperty("--p2", "#b2479a");
      root.setProperty("--p3", "#3a3fb4");
    } else {
      // No artwork colours: fall back to the theme's own light.
      const cs = getComputedStyle(document.documentElement);
      root.setProperty("--p1", cs.getPropertyValue("--t1").trim());
      root.setProperty("--p2", cs.getPropertyValue("--t2").trim());
      root.setProperty("--p3", cs.getPropertyValue("--t3").trim());
    }
  }, [palette, s.theme]);

  useEffect(() => setCloseToTray(s.minimizeToTray), [s.minimizeToTray]);

  // React to OS reduced-motion changes when following the system.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => (document.documentElement.dataset.motion = prefersReducedMotion() ? "reduced" : "full");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
}
