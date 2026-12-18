import { Minus, PictureInPicture2, Settings2, Square, X, Maximize, ChartColumn, PartyPopper } from "lucide-react";
import { appWindow } from "../../services/platform/window";
import { useApp } from "../../stores/app";
import { Wordmark } from "../branding/Wordmark";

const I = { size: 16, strokeWidth: 1.6 };

/** Custom, drag-enabled window chrome. Double-click maximises. */
export function TitleBar({
  onAmbient,
  onMini,
  onSettings,
  onRecap,
  onParty,
}: {
  onAmbient: () => void;
  onMini: () => void;
  onSettings: () => void;
  onRecap: () => void;
  onParty: () => void;
}) {
  const auth = useApp((s) => s.auth);
  const net = useApp((s) => s.net);
  const device = useApp((s) => (s.snapshot?.kind === "active" ? s.snapshot.device?.name : null));
  const listening = useApp((s) => s.listening);

  const status =
    auth !== "connected"
      ? { cls: "off", text: "Not connected" }
      : net === "offline"
        ? { cls: "warn", text: "Offline — reconnecting" }
        : net === "rate-limited"
          ? { cls: "warn", text: "Spotify is busy — easing off" }
          : listening === "local"
            ? { cls: "", text: device ? `Listening on this computer · ${device}` : "Listening on this computer" }
            : { cls: "", text: device ? `Connected to Spotify · ${device}` : "Connected to Spotify." };

  const drag = (e: React.MouseEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    if (e.detail === 2) void appWindow.toggleMaximize();
    else void appWindow.startDragging();
  };

  return (
    <header className="titlebar" onMouseDown={drag}>
      <div className="left">
        <Wordmark size={13} />
      </div>
      <div className="center">
        <span className={`status ${status.cls}`}>
          <span className="dot" />
          {status.text}
        </span>
      </div>
      <div className="right">
        <button className="icon-btn" onClick={onRecap} aria-label="Your SONET" title="Your SONET — listening recap">
          <ChartColumn {...I} />
        </button>
        <button className="icon-btn" onClick={onParty} aria-label="Party mode" title="Party mode (Ctrl+Shift+P)">
          <PartyPopper {...I} />
        </button>
        <button className="icon-btn" onClick={onAmbient} aria-label="Ambient mode" title="Ambient mode">
          <Maximize {...I} />
        </button>
        <button className="icon-btn" onClick={onMini} aria-label="Mini-player" title="Mini-player">
          <PictureInPicture2 {...I} />
        </button>
        <button className="icon-btn" onClick={onSettings} aria-label="Settings" title="Settings">
          <Settings2 {...I} />
        </button>
        <WindowControls />
      </div>
    </header>
  );
}

export function WindowControls() {
  return (
    <>
      <span className="win-sep" />
      <button className="icon-btn win-btn" onClick={() => void appWindow.minimize()} aria-label="Minimise">
        <Minus size={15} strokeWidth={1.5} />
      </button>
      <button className="icon-btn win-btn" onClick={() => void appWindow.toggleMaximize()} aria-label="Maximise">
        <Square size={12} strokeWidth={1.6} />
      </button>
      <button className="icon-btn win-btn close" onClick={() => void appWindow.close()} aria-label="Close">
        <X size={16} strokeWidth={1.5} />
      </button>
    </>
  );
}
