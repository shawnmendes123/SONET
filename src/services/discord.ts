/**
 * "Listening to SONET" on the user's Discord profile, with the song and
 * (optionally) the current lyric line. Off by default.
 */
import { useApp } from "../stores/app";
import { useSettings } from "../stores/settings";
import { clock } from "./synchronization/clock";
import { activeIndex } from "./lyrics/lrc";
import { discord } from "./platform/native";

/** Built-in Discord application for official builds (set at build time). */
export const BUILT_IN_DISCORD_ID: string = import.meta.env.VITE_DISCORD_APP_ID ?? "";
export const discordAppId = () => useSettings.getState().discordAppId.trim() || BUILT_IN_DISCORD_ID;

const clip = (s: string, n = 120) => (s.length > n ? s.slice(0, n - 1) + "…" : s.length < 2 ? s.padEnd(2, " ") : s);

let lastKey = "";
let active = false;

function tick() {
  const s = useSettings.getState();
  const id = discordAppId();
  const app = useApp.getState();
  const snap = app.snapshot;
  const track = snap?.kind === "active" ? snap.track : null;

  if (!s.discord || !id || !track) {
    if (active) void discord.clear().catch(() => {});
    active = false;
    lastKey = "";
    return;
  }

  let line: string | null = null;
  if (s.discordShowLyric && app.lyrics.status === "synced") {
    const lines = app.lyrics.doc.lines;
    const cur = lines[activeIndex(lines, clock.read())];
    if (cur?.kind === "line" && cur.text.trim()) line = cur.text.trim();
  }
  const playing = clock.playing;
  const pos = clock.raw();
  const state = !playing ? "Paused" : line ? `“${line}”` : `by ${track.artists.join(", ")}`;
  const key = `${track.id}|${state}|${playing}`;
  if (key === lastKey) return;
  lastKey = key;

  const art = track.artwork.large?.startsWith("https://") ? track.artwork.large : "sonet";
  const now = Date.now();
  const activity = {
    type: 2,
    details: clip(track.name),
    state: clip(state),
    ...(playing && track.durationMs
      ? { timestamps: { start: Math.round(now - pos), end: Math.round(now - pos + track.durationMs) } }
      : {}),
    assets: {
      large_image: art,
      large_text: clip(track.album || track.artists.join(", ") || "SONET"),
      small_image: "sonet",
      small_text: "SONET — Music, made visible.",
    },
    buttons: [{ label: "Get SONET", url: "https://sonet-site.vercel.app" }],
  };
  active = true;
  void discord.set(id, activity).catch((e) => {
    useApp.getState().toast(String((e as Error)?.message ?? e), "warn");
    useSettings.setState({ discord: false });
  });
}

export function startDiscord() {
  setInterval(tick, 1500);
  useSettings.subscribe((s, p) => {
    if (s.discord !== p.discord || s.discordAppId !== p.discordAppId || s.discordShowLyric !== p.discordShowLyric) {
      lastKey = "";
      tick();
    }
  });
}
