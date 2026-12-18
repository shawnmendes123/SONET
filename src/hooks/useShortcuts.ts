import { useEffect } from "react";
import { nudgeLyrics, openShare, stepLyric, togglePlay } from "../app/controller";
import { exitAmbient, openSettings, toggleAmbient, toggleMini, togglePartyMode } from "../app/modes";
import { toggleFloating } from "../app/features";
import { useApp } from "../stores/app";
import { useSettings, type ShortcutAction } from "../stores/settings";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** Normalised combo string for a keyboard event, e.g. "Mod+Shift+F". */
export function comboFromEvent(e: KeyboardEvent): string | null {
  const key = e.key === " " ? "Space" : e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (["Control", "Meta", "Shift", "Alt"].includes(key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("Mod");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  parts.push(key);
  return parts.join("+");
}

export function prettyCombo(combo: string) {
  return combo
    .split("+")
    .map((p) =>
      p === "Mod" ? (isMac ? "⌘" : "Ctrl") : p === "Shift" ? (isMac ? "⇧" : "Shift") : p === "Alt" ? (isMac ? "⌥" : "Alt") : p === "ArrowLeft" ? "←" : p === "ArrowRight" ? "→" : p === "ArrowUp" ? "↑" : p === "ArrowDown" ? "↓" : p
    )
    .join(isMac ? "" : " + ");
}

const ACTIONS: Record<ShortcutAction, () => void> = {
  playPause: () => void togglePlay(),
  back: () => void stepLyric(-1),
  forward: () => void stepLyric(1),
  toggleAmbient: () => void toggleAmbient(),
  toggleMini: () => void toggleMini(),
  openSettings: () => openSettings(),
  lyricsLater: () => nudgeLyrics(-500),
  lyricsEarlier: () => nudgeLyrics(500),
  partyMode: () => void togglePartyMode(),
  shareCard: () => openShare(),
  floatingLyrics: () => void toggleFloating(),
};

/** Window-level shortcuts. Never fire inside text inputs or while rebinding. */
export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("input, textarea, select, [contenteditable='true']") || t.closest("[data-capturing]"))) return;
      if (useApp.getState().auth !== "connected") return;

      if (e.key === "Escape") {
        const s = useApp.getState();
        if (s.share) return useApp.getState().patch({ share: null });
        if (s.recapOpen) return useApp.getState().patch({ recapOpen: false });
        if (s.settingsOpen) return useApp.getState().patch({ settingsOpen: false });
        if (s.mode === "ambient" || s.mode === "party") return exitAmbient();
        return;
      }

      const combo = comboFromEvent(e);
      if (!combo) return;
      const map = useSettings.getState().shortcuts;
      const action = (Object.keys(map) as ShortcutAction[]).find((a) => map[a] === combo);
      if (!action) return;
      const st = useApp.getState();
      if ((st.settingsOpen && action !== "openSettings") || st.share || st.recapOpen) return;
      // Keyboard users who tabbed to a button keep native Space-to-activate;
      // after a mouse click, Space means play/pause, not "click that again".
      if (combo === "Space" && t?.closest("button") && t.matches(":focus-visible")) return;
      e.preventDefault();
      ACTIONS[action]();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
