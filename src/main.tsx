import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/geist";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./styles/base.css";
import "./styles/experience.css";
import "./styles/features.css";
import App from "./app/App";

const OverlayApp = lazy(() => import("./views/Overlay").then((m) => ({ default: m.OverlayApp })));
const WallpaperApp = lazy(() => import("./views/Wallpaper").then((m) => ({ default: m.WallpaperApp })));

// Rust tells extra windows what to render; in dev, ?view= previews them.
const view =
  window.__SONET_VIEW__ ?? (import.meta.env.DEV ? (new URLSearchParams(location.search).get("view") as "overlay" | "wallpaper" | null) : null);

if (view === "overlay") document.documentElement.classList.add("view-overlay");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {view === "overlay" ? (
      <Suspense fallback={null}>
        <OverlayApp />
      </Suspense>
    ) : view === "wallpaper" ? (
      <Suspense fallback={null}>
        <WallpaperApp />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>
);
