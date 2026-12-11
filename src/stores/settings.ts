import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { FontId, ThemeId } from "../types";

export type ShortcutAction =
  | "playPause"
  | "back"
  | "forward"
  | "toggleAmbient"
  | "toggleMini"
  | "openSettings"
  | "lyricsLater"
  | "lyricsEarlier";

export const DEFAULT_SHORTCUTS: Record<ShortcutAction, string> = {
  playPause: "Space",
  back: "ArrowLeft",
  forward: "ArrowRight",
  toggleAmbient: "Mod+Shift+F",
  toggleMini: "Mod+M",
  openSettings: "Mod+,",
  lyricsLater: "[",
  lyricsEarlier: "]",
};

export interface Settings {
  onboarded: boolean;
  clientId: string;
  /** How SONET listens: "local" reads this PC's media session; "spotify" uses the Web API. */
  source: "local" | "spotify";

  // Appearance
  theme: ThemeId;
  ambientIntensity: number; // 0–1 overall atmosphere strength
  accentIntensity: number; // 0–1 how much album colour vs theme colour
  gradientIntensity: number; // 0–1 background gradient opacity
  font: FontId;
  lyricSize: number; // multiplier 0.7–1.5
  lyricSpacing: number; // multiplier 0.6–1.6
  ambientLyricSize: number; // multiplier for ambient mode

  // Animation
  unboxing: boolean;
  animationIntensity: number; // 0–1 (depth / rotation amplitude)
  transitionSpeed: number; // 0.6–1.6 (time scale)
  reducedMotion: "system" | "on" | "off";

  // Lyrics
  syncOffsetMs: number;
  /** Per-song timing adjustments (ms), keyed by normalised title|artist. */
  trackOffsets: Record<string, number>;
  autoLyrics: boolean;
  provider: string;

  // Application
  launchOnStartup: boolean;
  minimizeToTray: boolean;
  miniAlwaysOnTop: boolean;
  shortcuts: Record<ShortcutAction, string>;
}

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  clientId: "",
  source: "local",
  theme: "album",
  ambientIntensity: 1,
  accentIntensity: 0.35,
  gradientIntensity: 1,
  font: "geist",
  lyricSize: 1,
  lyricSpacing: 1,
  ambientLyricSize: 1.25,
  unboxing: true,
  animationIntensity: 0.8,
  transitionSpeed: 1,
  reducedMotion: "system",
  syncOffsetMs: 0,
  trackOffsets: {},
  autoLyrics: true,
  provider: "lrclib",
  launchOnStartup: false,
  minimizeToTray: false,
  miniAlwaysOnTop: true,
  shortcuts: DEFAULT_SHORTCUTS,
};

interface SettingsStore extends Settings {
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  setShortcut: (action: ShortcutAction, combo: string) => void;
  reset: () => void;
}

export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (key, value) => set({ [key]: value } as Partial<Settings>),
      setShortcut: (action, combo) => set((s) => ({ shortcuts: { ...s.shortcuts, [action]: combo } })),
      reset: () => set((s) => ({ ...DEFAULT_SETTINGS, onboarded: s.onboarded, clientId: s.clientId })),
    }),
    {
      name: "sonet.settings",
      version: 2,
      // v2: themes are much more present; bring old defaults up to the new ones.
      migrate: (persisted, from) => {
        const p = (persisted ?? {}) as Partial<Settings>;
        if (from < 2) {
          p.ambientIntensity = 1;
          p.gradientIntensity = 1;
          p.accentIntensity = 0.35;
        }
        return p as Settings;
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Settings>;
        return { ...current, ...p, shortcuts: { ...DEFAULT_SHORTCUTS, ...(p.shortcuts ?? {}) } };
      },
    }
  )
);

export function prefersReducedMotion() {
  const mode = useSettings.getState().reducedMotion;
  if (mode === "on") return true;
  if (mode === "off") return false;
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
