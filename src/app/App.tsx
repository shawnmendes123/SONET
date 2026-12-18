import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "../stores/app";
import { useAppearance } from "../hooks/useAppearance";
import { useShortcuts } from "../hooks/useShortcuts";
import { boot, retryConnection } from "./controller";
import { toggleMini } from "./modes";
import { onTauriEvent } from "../services/platform";
import { appWindow, setMainMinSize } from "../services/platform/window";
import { Ambient, Grain } from "../components/ambient/Ambient";
import { Wordmark } from "../components/branding/Wordmark";
import { Onboarding } from "../components/onboarding/Onboarding";
import { SettingsPanel } from "../components/settings/SettingsPanel";
import { ShareSheet } from "../components/share/ShareSheet";
import { UpdateBanner } from "../components/share/UpdateBanner";
import { Recap } from "../components/recap/Recap";
import { Experience } from "./Experience";

export default function App() {
  useAppearance();
  useShortcuts();
  const auth = useApp((s) => s.auth);
  const authError = useApp((s) => s.authError);
  const settingsOpen = useApp((s) => s.settingsOpen);
  const toasts = useApp((s) => s.toasts);
  const mode = useApp((s) => s.mode);
  const share = useApp((s) => s.share);
  const recapOpen = useApp((s) => s.recapOpen);
  const update = useApp((s) => s.update);
  const welcome = useWelcome(auth);

  useEffect(() => {
    void boot();
    void setMainMinSize();
    // Reveal the (initially hidden) native window after first paint — no white flash.
    requestAnimationFrame(() => requestAnimationFrame(() => void appWindow.show()));
    let un: (() => void) | undefined;
    void onTauriEvent("sonet://toggle-mini", () => void toggleMini()).then((f) => (un = f));
    return () => un?.();
  }, []);

  return (
    <div className={`app mode-${mode}`}>
      {mode !== "mini" && <Ambient />}
      <Grain />

      {auth === "booting" ? (
        <Splash />
      ) : auth === "connected" ? (
        <Experience />
      ) : auth === "error" && useApp.getState().profile === null && authError?.startsWith("Couldn't reach") ? (
        <Splash message={authError} onRetry={() => void retryConnection()} />
      ) : (
        <Onboarding />
      )}

      <AnimatePresence>{welcome && <Welcome key="welcome" />}</AnimatePresence>
      <AnimatePresence>{settingsOpen && <SettingsPanel key="settings" />}</AnimatePresence>
      <AnimatePresence>{share && auth === "connected" && <ShareSheet key="share" />}</AnimatePresence>
      <AnimatePresence>{recapOpen && <Recap key="recap" />}</AnimatePresence>
      <AnimatePresence>{update && mode === "main" && <UpdateBanner key="update" />}</AnimatePresence>

      <div className="toasts" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              className={`toast ${t.tone ?? ""}`}
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.3 }}
            >
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Show a brief "Connected to Spotify." moment right after a fresh sign-in. */
function useWelcome(auth: string) {
  const prev = useRef(auth);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (prev.current === "connecting" && auth === "connected") {
      setShow(true);
      const t = setTimeout(() => setShow(false), 1700);
      prev.current = auth;
      return () => clearTimeout(t);
    }
    prev.current = auth;
  }, [auth]);
  return show;
}

function Welcome() {
  return (
    <motion.div className="welcome" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }}>
      <motion.div initial={{ y: 10, filter: "blur(8px)" }} animate={{ y: 0, filter: "blur(0px)" }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}>
        <Wordmark size={40} spinning />
        <div className="eyebrow" style={{ marginTop: 26, textAlign: "center" }}>
          Connected to Spotify.
        </div>
      </motion.div>
    </motion.div>
  );
}

function Splash({ message, onRetry }: { message?: string | null; onRetry?: () => void }) {
  return (
    <div className="splash">
      <Wordmark size={40} spinning={!message} />
      <div className="eyebrow">{message ?? "Music, Made Visible."}</div>
      {onRetry && (
        <button className="pill pill-ghost small" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
