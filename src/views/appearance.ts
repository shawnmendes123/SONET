import { useEffect } from "react";
import { useApp } from "../stores/app";
import { useSettings } from "../stores/settings";

/** Theme + album colours for the extra windows (same variables as the main app). */
export function useViewAppearance(view: "overlay" | "wallpaper") {
  const theme = useSettings((s) => s.theme);
  const font = useSettings((s) => s.font);
  const ambient = useSettings((s) => s.ambientIntensity);
  const accent = useSettings((s) => s.accentIntensity);
  const gradient = useSettings((s) => s.gradientIntensity);
  const size = useSettings((s) => s.ambientLyricSize);
  const palette = useApp((s) => s.palette);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add(`view-${view}`);
    root.dataset.theme = theme;
    root.dataset.font = font;
    root.dataset.mode = view;
    root.dataset.motion = "full";
    root.style.setProperty("--accent-pct", `${Math.round(accent * 100)}%`);
    root.style.setProperty("--ambient", String(ambient));
    root.style.setProperty("--gradient", String(gradient));
    root.style.setProperty("--ambient-lyric-scale", String(size));
    const p = palette ?? ["#6d4bd8", "#b2479a", "#3a3fb4"];
    root.style.setProperty("--p1", p[0]);
    root.style.setProperty("--p2", p[1]);
    root.style.setProperty("--p3", p[2]);
  }, [view, theme, font, ambient, accent, gradient, size, palette]);
}
