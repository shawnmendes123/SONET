import { isTauri } from "./index";

/** Thin wrapper over the Tauri window API; no-ops in a plain browser. */
async function win() {
  if (!isTauri()) return null;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  return getCurrentWindow();
}

export const appWindow = {
  async show() {
    const w = await win();
    await w?.show();
    await w?.setFocus();
  },
  async minimize() {
    await (await win())?.minimize();
  },
  async toggleMaximize() {
    await (await win())?.toggleMaximize();
  },
  async close() {
    await (await win())?.close();
  },
  async startDragging() {
    await (await win())?.startDragging();
  },
  async setFullscreen(on: boolean) {
    const w = await win();
    if (w) return w.setFullscreen(on);
    if (on) await document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  },
  async setAlwaysOnTop(on: boolean) {
    await (await win())?.setAlwaysOnTop(on);
  },
};

/* ---------- Mini-player: the main window morphs into a compact floating bar ---------- */

type Saved = { w: number; h: number; x: number; y: number; maximized: boolean };
let saved: Saved | null = null;

export async function enterMiniWindow(alwaysOnTop: boolean) {
  const w = await win();
  if (!w) return;
  const { LogicalSize, LogicalPosition } = await import("@tauri-apps/api/dpi");
  const scale = await w.scaleFactor();
  const size = (await w.innerSize()).toLogical(scale);
  const pos = (await w.outerPosition()).toLogical(scale);
  const maximized = await w.isMaximized();
  saved = { w: size.width, h: size.height, x: pos.x, y: pos.y, maximized };
  if (maximized) await w.unmaximize();
  if (await w.isFullscreen()) await w.setFullscreen(false);
  await w.setMinSize(new LogicalSize(340, 104));
  await w.setSize(new LogicalSize(460, 132));
  // Park it near the bottom-right of where the main window was.
  await w.setPosition(new LogicalPosition(pos.x + Math.max(0, size.width - 500), pos.y + Math.max(0, size.height - 180)));
  await w.setAlwaysOnTop(alwaysOnTop);
}

export async function exitMiniWindow() {
  const w = await win();
  if (!w) return;
  const { LogicalSize, LogicalPosition } = await import("@tauri-apps/api/dpi");
  await w.setAlwaysOnTop(false);
  await w.setMinSize(new LogicalSize(760, 520));
  if (saved) {
    await w.setSize(new LogicalSize(Math.max(760, saved.w), Math.max(520, saved.h)));
    await w.setPosition(new LogicalPosition(saved.x, saved.y));
    if (saved.maximized) await w.toggleMaximize();
  } else {
    await w.setSize(new LogicalSize(1280, 820));
  }
  saved = null;
}

export async function setMainMinSize() {
  const w = await win();
  if (!w) return;
  const { LogicalSize } = await import("@tauri-apps/api/dpi");
  await w.setMinSize(new LogicalSize(760, 520));
}
