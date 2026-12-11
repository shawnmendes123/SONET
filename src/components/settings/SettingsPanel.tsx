import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Check, RotateCcw, X } from "lucide-react";
import { getVersion } from "@tauri-apps/api/app";
import { beginSpotifySetup, clientIdInUse, reloadLyrics, retryConnection, signOut, startLocal } from "../../app/controller";
import { comboFromEvent, prettyCombo } from "../../hooks/useShortcuts";
import { PROVIDERS } from "../../services/lyrics/engine";
import { isTauri, openExternal, setLaunchOnStartup } from "../../services/platform";
import { ENV_CLIENT_ID, REDIRECT_URI } from "../../services/spotify/config";
import { useApp } from "../../stores/app";
import { DEFAULT_SHORTCUTS, useSettings, type ShortcutAction } from "../../stores/settings";
import type { FontId, ThemeId } from "../../types";
import { Row, Segmented, Slider, Switch } from "./controls";

const SECTIONS = ["Appearance", "Animation", "Lyrics", "Listening", "Application"] as const;
type Section = (typeof SECTIONS)[number];

const THEMES: { id: ThemeId; name: string }[] = [
  { id: "album", name: "Album" },
  { id: "sunset", name: "Sunset" },
  { id: "purple", name: "Purple Sky" },
  { id: "aurora", name: "Aurora" },
  { id: "dark", name: "Dark" },
  { id: "light", name: "Light" },
];

const SHORTCUT_LABELS: Record<ShortcutAction, string> = {
  playPause: "Play / pause",
  back: "Previous lyric · seek back",
  forward: "Next lyric · seek forward",
  toggleAmbient: "Ambient mode",
  toggleMini: "Mini-player",
  openSettings: "Settings",
  lyricsLater: "Lyrics later (this song, 0.5 s)",
  lyricsEarlier: "Lyrics earlier (this song, 0.5 s)",
};

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function SettingsPanel() {
  const close = () => useApp.getState().patch({ settingsOpen: false });
  const [section, setSection] = useState<Section>("Appearance");

  return (
    <motion.div
      className="settings-scrim"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      onMouseDown={(e) => e.target === e.currentTarget && close()}
    >
      <motion.div
        className="settings"
        role="dialog"
        aria-label="Settings"
        initial={{ opacity: 0, y: 16, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.99 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <nav className="s-nav">
          <div className="s-nav-title">Settings</div>
          {SECTIONS.map((s) => (
            <button key={s} className={s === section ? "on" : ""} onClick={() => setSection(s)}>
              {s}
            </button>
          ))}
        </nav>
        <div className="s-body">
          <div className="s-head">
            <h2>{section}</h2>
            <button className="icon-btn" onClick={close} aria-label="Close settings">
              <X size={16} strokeWidth={1.6} />
            </button>
          </div>
          <div className="s-scroll">
            {section === "Appearance" && <Appearance />}
            {section === "Animation" && <Animation />}
            {section === "Lyrics" && <Lyrics />}
            {section === "Listening" && <Listening />}
            {section === "Application" && <Application />}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function Appearance() {
  const s = useSettings();
  return (
    <>
      <Row label="Theme" hint="Album takes every colour from the song that's playing. The others set a fixed light that album colours blend into.">
        <div className="themes">
          {THEMES.map((t) => (
            <button key={t.id} className={`theme-chip ${s.theme === t.id ? "on" : ""}`} data-chip={t.id} onClick={() => s.set("theme", t.id)}>
              <span className="swatch" />
              <span>{t.name}</span>
              {s.theme === t.id && <Check size={12} strokeWidth={2.2} className="tick" />}
            </button>
          ))}
        </div>
      </Row>
      <Row label="Ambient intensity" hint="Overall strength of the atmosphere.">
        <Slider label="Ambient intensity" value={s.ambientIntensity} min={0} max={1} step={0.01} onChange={(v) => s.set("ambientIntensity", v)} format={pct} />
      </Row>
      <Row label="Accent intensity" hint="How much album colour versus theme colour.">
        <Slider label="Accent intensity" value={s.accentIntensity} min={0} max={1} step={0.01} onChange={(v) => s.set("accentIntensity", v)} format={pct} />
      </Row>
      <Row label="Background gradient">
        <Slider label="Background gradient" value={s.gradientIntensity} min={0} max={1} step={0.01} onChange={(v) => s.set("gradientIntensity", v)} format={pct} />
      </Row>
      <Row label="Typeface">
        <Segmented<FontId>
          value={s.font}
          onChange={(v) => s.set("font", v)}
          options={[
            { value: "geist", label: "Geist" },
            { value: "inter", label: "Inter" },
            { value: "manrope", label: "Manrope" },
          ]}
        />
      </Row>
      <Row label="Lyrics size">
        <Slider label="Lyrics size" value={s.lyricSize} min={0.7} max={1.5} step={0.05} onChange={(v) => s.set("lyricSize", v)} format={pct} />
      </Row>
      <Row label="Lyrics spacing">
        <Slider label="Lyrics spacing" value={s.lyricSpacing} min={0.6} max={1.6} step={0.05} onChange={(v) => s.set("lyricSpacing", v)} format={pct} />
      </Row>
      <Row label="Ambient mode lyrics size">
        <Slider label="Ambient lyrics size" value={s.ambientLyricSize} min={0.8} max={2} step={0.05} onChange={(v) => s.set("ambientLyricSize", v)} format={pct} />
      </Row>
    </>
  );
}

function Animation() {
  const s = useSettings();
  return (
    <>
      <Row label="CD unboxing" hint="Plays when a new song starts. Click or press Esc to skip.">
        <Switch label="CD unboxing" checked={s.unboxing} onChange={(v) => s.set("unboxing", v)} />
      </Row>
      <Row label="Animation intensity" hint="Depth and rotation of the unboxing.">
        <Slider label="Animation intensity" value={s.animationIntensity} min={0.2} max={1} step={0.05} onChange={(v) => s.set("animationIntensity", v)} format={pct} />
      </Row>
      <Row label="Transition speed">
        <Slider label="Transition speed" value={s.transitionSpeed} min={0.6} max={1.6} step={0.05} onChange={(v) => s.set("transitionSpeed", v)} format={(v) => `${v.toFixed(2)}×`} />
      </Row>
      <Row label="Reduced motion" hint="System follows your OS accessibility setting.">
        <Segmented
          value={s.reducedMotion}
          onChange={(v) => s.set("reducedMotion", v)}
          options={[
            { value: "system", label: "System" },
            { value: "on", label: "On" },
            { value: "off", label: "Off" },
          ]}
        />
      </Row>
    </>
  );
}

function Lyrics() {
  const s = useSettings();
  return (
    <>
      <Row label="Sync adjustment" hint="Positive shows lyrics earlier. Use if your speakers add delay.">
        <div className="offset">
          <button className="pill pill-ghost tiny" onClick={() => s.set("syncOffsetMs", s.syncOffsetMs - 50)}>
            −50 ms
          </button>
          <span className="offset-val">
            {s.syncOffsetMs > 0 ? "+" : ""}
            {s.syncOffsetMs} ms
          </span>
          <button className="pill pill-ghost tiny" onClick={() => s.set("syncOffsetMs", s.syncOffsetMs + 50)}>
            +50 ms
          </button>
          {s.syncOffsetMs !== 0 && (
            <button className="icon-btn" onClick={() => s.set("syncOffsetMs", 0)} aria-label="Reset offset">
              <RotateCcw size={14} />
            </button>
          )}
        </div>
      </Row>
      <Row label="Automatic lyrics" hint="Fetch lyrics whenever the song changes.">
        <Switch label="Automatic lyrics" checked={s.autoLyrics} onChange={(v) => s.set("autoLyrics", v)} />
      </Row>
      <Row label="Lyrics provider" hint="SONET only shows lyrics that match title, artist and duration.">
        <Segmented
          value={s.provider}
          onChange={(v) => {
            s.set("provider", v);
            reloadLyrics();
          }}
          options={Object.values(PROVIDERS).map((p) => ({ value: p.id, label: p.name }))}
        />
      </Row>
      <p className="s-fine">
        Lyrics are provided by{" "}
        <span className="link" onClick={() => void openExternal("https://lrclib.net")}>
          LRCLIB
        </span>
        , a free community database. SONET sends it only the song title, artist, album and duration.
      </p>
    </>
  );
}

function Listening() {
  const auth = useApp((s) => s.auth);
  const listening = useApp((s) => s.listening);
  const localAvailable = useApp((s) => s.localAvailable);
  const profile = useApp((s) => s.profile);
  const controls = useApp((s) => s.controlsAllowed);
  const device = useApp((s) => (s.snapshot?.kind === "active" ? s.snapshot.device?.name : null));
  const clientId = clientIdInUse();
  const spotify = listening === "spotify";

  return (
    <>
      <Row label="Listen to" hint="This PC needs no login. Spotify account follows your phone and speakers (Premium).">
        <Segmented
          value={spotify ? "spotify" : "local"}
          onChange={(v) => {
            if (v === "local" && localAvailable) {
              startLocal();
            } else if (v === "spotify" && !spotify) {
              beginSpotifySetup();
            }
          }}
          options={[
            ...(localAvailable ? [{ value: "local" as const, label: "This PC" }] : []),
            { value: "spotify" as const, label: "Spotify account" },
          ]}
        />
      </Row>
      <Row label="Status">
        <span className={`status ${auth === "connected" ? "" : "off"}`}>
          <span className="dot" />
          {auth !== "connected" ? "Not connected" : spotify ? "Connected to Spotify." : `Listening on this PC${device ? ` · ${device}` : ""}`}
        </span>
      </Row>

      {spotify && (
        <>
          {profile && (
            <Row label="Account">
              <div className="account">
                {profile.image && <img src={profile.image} alt="" />}
                <span>{profile.displayName ?? profile.id}</span>
              </div>
            </Row>
          )}
          <Row label="Playback controls" hint="Play, skip, seek and volume require Spotify Premium.">
            <span className="caption">{controls === false ? "Unavailable on this account" : controls ? "Available" : "Checked on first use"}</span>
          </Row>
          <Row label="Client ID" hint={ENV_CLIENT_ID ? "Built into this copy of SONET." : "Your own Spotify app key."}>
            <code className="mono">{clientId ? `${clientId.slice(0, 6)}…${clientId.slice(-4)}` : "—"}</code>
          </Row>
          <Row label="Redirect URI">
            <code className="mono">{REDIRECT_URI}</code>
          </Row>
          <div className="s-actions">
            <button className="pill pill-ghost small" onClick={() => void retryConnection()}>
              Reconnect
            </button>
            {!ENV_CLIENT_ID && (
              <button className="pill pill-ghost small" onClick={beginSpotifySetup}>
                Change Client ID
              </button>
            )}
            <button className="pill pill-ghost small danger" onClick={() => void signOut()}>
              Disconnect
            </button>
          </div>
          <p className="s-fine">
            Disconnecting removes your Spotify credentials from this computer's secure keychain
            {localAvailable ? " and switches SONET back to listening on this PC" : ""}.
          </p>
        </>
      )}

      {!spotify && (
        <p className="s-fine">
          SONET reads the song, artist, artwork and position that your music app shares with Windows. Nothing leaves this computer except
          the song details sent to LRCLIB to find lyrics.
        </p>
      )}
    </>
  );
}

function Application() {
  const s = useSettings();
  const [version, setVersion] = useState("1.0.0");
  const [capturing, setCapturing] = useState<ShortcutAction | null>(null);

  useEffect(() => {
    if (isTauri()) void getVersion().then(setVersion).catch(() => {});
  }, []);

  useEffect(() => {
    if (!capturing) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") return setCapturing(null);
      const combo = comboFromEvent(e);
      if (!combo) return;
      s.setShortcut(capturing, combo);
      setCapturing(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [capturing, s]);

  return (
    <>
      <Row label="Launch on startup">
        <Switch
          label="Launch on startup"
          checked={s.launchOnStartup}
          onChange={(v) => {
            s.set("launchOnStartup", v);
            setLaunchOnStartup(v)
              .then((actual) => s.set("launchOnStartup", actual))
              .catch(() => {
                s.set("launchOnStartup", !v);
                useApp.getState().toast("Couldn't change startup setting.", "warn");
              });
          }}
        />
      </Row>
      <Row label="Minimize to tray" hint="Closing the window keeps SONET in the system tray.">
        <Switch label="Minimize to tray" checked={s.minimizeToTray} onChange={(v) => s.set("minimizeToTray", v)} />
      </Row>
      <Row label="Mini-player always on top">
        <Switch label="Mini-player always on top" checked={s.miniAlwaysOnTop} onChange={(v) => s.set("miniAlwaysOnTop", v)} />
      </Row>

      <div className="s-sub">Keyboard shortcuts</div>
      {(Object.keys(SHORTCUT_LABELS) as ShortcutAction[]).map((a) => (
        <Row key={a} label={SHORTCUT_LABELS[a]}>
          <button className={`kbd ${capturing === a ? "capturing" : ""}`} data-capturing={capturing === a || undefined} onClick={() => setCapturing(a)}>
            {capturing === a ? "Press keys…" : prettyCombo(s.shortcuts[a])}
          </button>
          {s.shortcuts[a] !== DEFAULT_SHORTCUTS[a] && (
            <button className="icon-btn" onClick={() => s.setShortcut(a, DEFAULT_SHORTCUTS[a])} aria-label="Reset shortcut">
              <RotateCcw size={13} />
            </button>
          )}
        </Row>
      ))}
      <Row label="Exit ambient mode">
        <span className="kbd static">Esc</span>
      </Row>

      <div className="s-actions">
        <button className="pill pill-ghost small" onClick={() => s.reset()}>
          Restore defaults
        </button>
      </div>
      <p className="s-fine">SONET {version} · Music, Made Visible.</p>
    </>
  );
}
