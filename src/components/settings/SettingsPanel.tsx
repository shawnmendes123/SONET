import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Check, Disc3, Disc, RotateCcw, Sparkles, X, Radio } from "lucide-react";
import { getVersion } from "@tauri-apps/api/app";
import { beginSpotifySetup, clientIdInUse, reloadLyrics, retryConnection, signOut, startLocal } from "../../app/controller";
import { setFloating, setFloatingLocked, setWallpaper } from "../../app/features";
import { togglePartyMode } from "../../app/modes";
import { LANGUAGES, DEEPL_KEY } from "../../services/lyrics/translate";
import { BUILT_IN_DISCORD_ID } from "../../services/discord";
import { checkForUpdates } from "../../services/updates";
import { wallpaper } from "../../services/platform/native";
import { secureStore } from "../../services/platform";
import type { UnboxingStyle } from "../../stores/settings";
import { comboFromEvent, prettyCombo } from "../../hooks/useShortcuts";
import { PROVIDERS } from "../../services/lyrics/engine";
import { isTauri, openExternal, setLaunchOnStartup } from "../../services/platform";
import { ENV_CLIENT_ID, REDIRECT_URI } from "../../services/spotify/config";
import { useApp } from "../../stores/app";
import { DEFAULT_SHORTCUTS, useSettings, type ShortcutAction } from "../../stores/settings";
import type { FontId, ThemeId } from "../../types";
import { Row, Segmented, Slider, Switch } from "./controls";

const SECTIONS = ["Appearance", "Animation", "Lyrics", "Listening", "Extras", "Application"] as const;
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
  partyMode: "Party mode",
  shareCard: "Lyric card",
  floatingLyrics: "Floating lyrics",
};

const STYLES: { id: UnboxingStyle; name: string; icon: React.ReactNode }[] = [
  { id: "cd", name: "CD", icon: <Disc size={18} strokeWidth={1.5} /> },
  { id: "vinyl", name: "Vinyl", icon: <Disc3 size={18} strokeWidth={1.5} /> },
  { id: "cassette", name: "Cassette", icon: <Radio size={18} strokeWidth={1.5} /> },
  { id: "fade", name: "Fade", icon: <Sparkles size={18} strokeWidth={1.5} /> },
];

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
            {section === "Extras" && <Extras />}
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
      <Row label="Unboxing" hint="Plays when a new song starts. Click or press Esc to skip.">
        <Switch label="Unboxing" checked={s.unboxing} onChange={(v) => s.set("unboxing", v)} />
      </Row>
      <Row label="Style">
        <div className="styles">
          {STYLES.map((st) => (
            <button key={st.id} className={`style-chip ${s.unboxingStyle === st.id ? "on" : ""}`} onClick={() => s.set("unboxingStyle", st.id)} disabled={!s.unboxing}>
              {st.icon}
              <span>{st.name}</span>
            </button>
          ))}
        </div>
      </Row>
      <div className="s-actions">
        <button className="pill pill-ghost small" disabled={!s.unboxing} onClick={() => replayUnboxing()}>
          Play it now
        </button>
      </div>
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
      <Row label="Romanised lyrics" hint="Hindi, Punjabi, Korean, Japanese kana, Russian and Greek in Latin letters. Works offline.">
        <Segmented
          value={s.romanize}
          onChange={(v) => s.set("romanize", v)}
          options={[
            { value: "off", label: "Off" },
            { value: "below", label: "Below" },
            { value: "replace", label: "Instead" },
          ]}
        />
      </Row>
      <Row label="Translate to" hint="Shows a translation under each line. The lyric text is sent to the translation service.">
        <select className="select" value={s.translateTo} onChange={(e) => s.set("translateTo", e.target.value)} aria-label="Translate to">
          <option value="off">Off</option>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      </Row>
      {s.translateTo !== "off" && <TranslationService />}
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
      <Row label="Listen to" hint="This computer needs no login. Spotify account follows your phone and speakers (Premium).">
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
            ...(localAvailable ? [{ value: "local" as const, label: "This computer" }] : []),
            { value: "spotify" as const, label: "Spotify account" },
          ]}
        />
      </Row>
      <Row label="Status">
        <span className={`status ${auth === "connected" ? "" : "off"}`}>
          <span className="dot" />
          {auth !== "connected" ? "Not connected" : spotify ? "Connected to Spotify." : `Listening on this computer${device ? ` · ${device}` : ""}`}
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
            {localAvailable ? " and switches SONET back to listening on this computer" : ""}.
          </p>
        </>
      )}

      {!spotify && (
        <p className="s-fine">
          SONET reads the song, artist, artwork and position from your music app ({/Mac/.test(navigator.userAgent) ? "Spotify or Apple Music, with your permission" : "anything that shows in Windows' media controls"}). Nothing
          leaves this computer except the song details sent to LRCLIB to find lyrics.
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
      <Row label="Automatic updates" hint="SONET checks GitHub for a new version when it starts and asks before installing.">
        <Switch label="Automatic updates" checked={s.autoUpdate} onChange={(v) => s.set("autoUpdate", v)} />
      </Row>
      <div className="s-actions">
        <button className="pill pill-ghost small" onClick={() => void checkForUpdates(true)}>
          Check for updates
        </button>
      </div>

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

function replayUnboxing() {
  const st = useApp.getState();
  const track = st.snapshot?.kind === "active" ? st.snapshot.track : null;
  if (!track) return st.toast("Play a song first.");
  st.patch({ settingsOpen: false, unboxing: { trackId: track.id, variant: "initial", runId: Date.now() } });
}

function TranslationService() {
  const s = useSettings();
  const [key, setKey] = useState("");
  const [saved, setSaved] = useState<boolean | null>(null);
  useEffect(() => {
    void secureStore.get(DEEPL_KEY).then((k) => setSaved(!!k)).catch(() => setSaved(false));
  }, []);
  return (
    <>
      <Row label="Translation service" hint={s.translateProvider === "mymemory" ? "Free, no account. Covers a few songs a day." : "Your own free DeepL key: 500,000 characters a month."}>
        <Segmented
          value={s.translateProvider}
          onChange={(v) => {
            s.set("translateProvider", v);
            reloadLyrics();
          }}
          options={[
            { value: "mymemory", label: "MyMemory" },
            { value: "deepl", label: "DeepL" },
          ]}
        />
      </Row>
      {s.translateProvider === "deepl" && (
        <Row
          label="DeepL key"
          hint={
            <>
              Stored in your system keychain.{" "}
              <span className="link" onClick={() => void openExternal("https://www.deepl.com/pro-api")}>
                Get a free key
              </span>
            </>
          }
        >
          <div className="keyfield">
            <input
              type="password"
              className="input"
              placeholder={saved ? "Saved — paste to replace" : "Paste your key"}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              aria-label="DeepL key"
            />
            <button
              className="pill pill-ghost tiny"
              disabled={!key.trim()}
              onClick={() =>
                void secureStore.set(DEEPL_KEY, key.trim()).then(() => {
                  setKey("");
                  setSaved(true);
                  reloadLyrics();
                  useApp.getState().toast("DeepL key saved.");
                })
              }
            >
              Save
            </button>
            {saved && (
              <button className="pill pill-ghost tiny danger" onClick={() => void secureStore.delete(DEEPL_KEY).then(() => setSaved(false))}>
                Remove
              </button>
            )}
          </div>
        </Row>
      )}
    </>
  );
}

function Extras() {
  const s = useSettings();
  const [wallOk, setWallOk] = useState(false);
  useEffect(() => {
    void wallpaper.supported().then(setWallOk);
  }, []);
  const builtInDiscord = !!BUILT_IN_DISCORD_ID;

  return (
    <>
      <div className="s-sub">Floating lyrics</div>
      <Row label="Floating lyrics" hint="A see-through lyrics bar that stays above your other windows.">
        <Switch label="Floating lyrics" checked={s.floating} onChange={(v) => void setFloating(v)} />
      </Row>
      <Row label="Click-through" hint="On: clicks pass through the bar. Turn off to move or resize it. Also in the tray icon menu.">
        <Switch label="Click-through" checked={s.floatingLocked} onChange={(v) => void setFloatingLocked(v)} />
      </Row>
      <Row label="Text size">
        <Slider label="Floating lyrics size" value={s.floatingScale} min={0.6} max={2} step={0.05} onChange={(v) => s.set("floatingScale", v)} format={pct} />
      </Row>

      <div className="s-sub">Live wallpaper</div>
      <Row label="Lyrics as your wallpaper" hint={wallOk ? "The album-lit room and lyrics sit behind your desktop icons." : "Available on Windows."}>
        <Switch label="Live wallpaper" checked={s.wallpaper} disabled={!wallOk} onChange={(v) => void setWallpaper(v)} />
      </Row>

      <div className="s-sub">Party mode</div>
      <Row label="Huge lyrics for a TV or projector" hint="Full screen, current line front and centre. Esc to leave.">
        <button className="pill pill-ghost small" onClick={() => void togglePartyMode()}>
          Start party mode
        </button>
      </Row>

      <div className="s-sub">Your SONET</div>
      <Row label="Keep listening history" hint="Stays on this computer. Powers your weekly and monthly recaps.">
        <Switch label="Keep listening history" checked={s.history} onChange={(v) => s.set("history", v)} />
      </Row>
      <div className="s-actions">
        <button className="pill pill-ghost small" onClick={() => useApp.getState().patch({ settingsOpen: false, recapOpen: true })}>
          Open recap
        </button>
      </div>

      <div className="s-sub">Discord</div>
      <Row label="Show on Discord" hint="“Listening to SONET” with the song on your Discord profile. Needs the Discord desktop app.">
        <Switch
          label="Show on Discord"
          checked={s.discord}
          onChange={(v) => {
            if (v && !builtInDiscord && !s.discordAppId.trim()) {
              useApp.getState().toast("Add a Discord Application ID below first.", "warn");
              return;
            }
            s.set("discord", v);
          }}
        />
      </Row>
      <Row label="Include the current lyric">
        <Switch label="Include the current lyric" checked={s.discordShowLyric} onChange={(v) => s.set("discordShowLyric", v)} />
      </Row>
      {!builtInDiscord && (
        <Row
          label="Discord Application ID"
          hint={
            <>
              Create a free app named SONET at{" "}
              <span className="link" onClick={() => void openExternal("https://discord.com/developers/applications")}>
                discord.com/developers
              </span>{" "}
              and paste its Application ID.
            </>
          }
        >
          <input
            className="input mono"
            inputMode="numeric"
            placeholder="e.g. 1234567890123456789"
            value={s.discordAppId}
            onChange={(e) => s.set("discordAppId", e.target.value.replace(/\D/g, ""))}
            aria-label="Discord Application ID"
          />
        </Row>
      )}
    </>
  );
}
