import { create } from "zustand";
import type { LyricsState, Palette, PlaybackSnapshot, SpotifyProfile } from "../types";

export type AuthStatus = "booting" | "signed-out" | "connecting" | "connected" | "error";
export type Mode = "main" | "ambient" | "mini";
export type NetStatus = "online" | "offline" | "rate-limited";

export interface Toast {
  id: number;
  text: string;
  tone?: "info" | "warn";
}

interface AppStore {
  /* session */
  auth: AuthStatus;
  authError: string | null;
  profile: SpotifyProfile | null;
  /** null = unknown; false = Spotify refused control (e.g. not Premium). */
  controlsAllowed: boolean | null;
  /** Which source is feeding playback. */
  listening: "local" | "spotify" | "demo" | null;
  /** Whether this OS supports the no-login "This PC" mode. */
  localAvailable: boolean;
  /** Onboarding opens on this step (e.g. jump straight to Spotify setup from Settings). */
  onboardingStep: 0 | 1 | 2 | "spotify" | null;

  /* playback */
  snapshot: PlaybackSnapshot | null;
  net: NetStatus;

  /* lyrics + art */
  lyrics: LyricsState;
  palette: Palette | null;

  /* ui */
  mode: Mode;
  settingsOpen: boolean;
  /** Track id the unboxing overlay is currently presenting (null = none). */
  unboxing: { trackId: string; variant: "initial" | "change" | "cached"; runId: number } | null;
  toasts: Toast[];

  patch: (p: Partial<AppStore>) => void;
  toast: (text: string, tone?: Toast["tone"]) => void;
}

let toastId = 0;

export const useApp = create<AppStore>()((set) => ({
  auth: "booting",
  authError: null,
  profile: null,
  controlsAllowed: null,
  listening: null,
  localAvailable: false,
  onboardingStep: null,
  snapshot: null,
  net: "online",
  lyrics: { status: "idle" },
  palette: null,
  mode: "main",
  settingsOpen: false,
  unboxing: null,
  toasts: [],

  patch: (p) => set(p),
  toast: (text, tone = "info") => {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text), { id, text, tone }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4200);
  },
}));

/** Convenience selectors */
export const currentTrack = (s: AppStore) => (s.snapshot?.kind === "active" ? s.snapshot.track : null);
