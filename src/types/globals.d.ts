/** Set by vite.config.ts from package.json. */
declare const __APP_VERSION__: string;

interface Window {
  /** Set by Rust for secondary windows: which view this webview renders. */
  __SONET_VIEW__?: "overlay" | "wallpaper";
}
