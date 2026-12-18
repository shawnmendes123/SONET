import { useApp } from "../stores/app";
import { useSettings } from "../stores/settings";
import { appWindow, enterMiniWindow, exitMiniWindow } from "../services/platform/window";

const app = () => useApp.getState();
let busy = false;

async function guard(fn: () => Promise<void>) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } finally {
    busy = false;
  }
}

export const togglePartyMode = () =>
  guard(async () => {
    const mode = app().mode;
    if (mode === "party") {
      app().patch({ mode: "main" });
      await appWindow.setFullscreen(false);
    } else {
      if (mode === "mini") await exitMiniWindow();
      app().patch({ mode: "party", settingsOpen: false });
      await appWindow.setFullscreen(true);
    }
  });

export const toggleAmbient = () =>
  guard(async () => {
    const mode = app().mode;
    if (mode === "ambient") {
      app().patch({ mode: "main" });
      await appWindow.setFullscreen(false);
    } else {
      if (mode === "mini") await exitMiniWindow();
      app().patch({ mode: "ambient", settingsOpen: false });
      await appWindow.setFullscreen(true);
    }
  });

export const exitAmbient = () => {
  if (app().mode === "ambient") void toggleAmbient();
  if (app().mode === "party") void togglePartyMode();
};

export const toggleMini = () =>
  guard(async () => {
    const mode = app().mode;
    if (mode === "mini") {
      await exitMiniWindow();
      app().patch({ mode: "main" });
    } else {
      if (mode === "ambient" || mode === "party") await appWindow.setFullscreen(false);
      app().patch({ mode: "mini", settingsOpen: false, unboxing: null });
      await enterMiniWindow(useSettings.getState().miniAlwaysOnTop);
    }
  });

export const openSettings = (open = !app().settingsOpen) => {
  if (app().mode === "mini") return;
  app().patch({ settingsOpen: open });
};
