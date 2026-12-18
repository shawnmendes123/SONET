/**
 * DEV ONLY (`npm run dev` → http://127.0.0.1:1420/?demo).
 * A fake playback feed with original placeholder songs and procedurally drawn
 * covers, used for visual QA without a Spotify account. Never bundled into
 * production builds (imported behind `import.meta.env.DEV`).
 */
import { clock } from "../services/synchronization/clock";
import { PROVIDERS } from "../services/lyrics/engine";
import { useApp } from "../stores/app";
import { useSettings } from "../stores/settings";
import type { PlaybackSnapshot, Track } from "../types";
import type { PollerEvents } from "../services/spotify/poller";

type DemoSong = Omit<Track, "artwork"> & { lrc: string | null; art: (c: CanvasRenderingContext2D, s: number) => void };

const glass = `[00:00.00]
[00:06.20]I left the window open for the rain
[00:10.40]It never knocks, it only writes your name
[00:15.10]Across the glass in letters made of light
[00:19.60](Made of light)
[00:21.00]And I read them every night
[00:25.80]
[00:33.00]We were weather, we were glass
[00:37.20]Every storm was built to pass
[00:41.50]Hold the colour, hold the blue
[00:45.80]Every forecast leads to you
[00:50.40]Every forecast leads to you
[00:55.00]
[01:02.00]Streetlights hum a borrowed tune
[01:06.30]Half a sun and half a moon
[01:10.60]I keep the weather in my hands
[01:15.00]Waiting for the rain again`;

function enhanced(lines: [number, string][]) {
  const fmt = (ms: number) => {
    const m = Math.floor(ms / 60000);
    const s = (ms % 60000) / 1000;
    return `${String(m).padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}`;
  };
  return lines
    .map(([t, text], i) => {
      if (!text) return `[${fmt(t)}]`;
      const next = lines[i + 1]?.[0] ?? t + 4000;
      const words = text.split(" ");
      const span = Math.min(next - t, words.length * 380) - 200;
      return `[${fmt(t)}]` + words.map((w, j) => `<${fmt(Math.round(t + (span * j) / words.length))}>${w}`).join(" ");
    })
    .join("\n");
}

const paper = enhanced([
  [4000, "Paper satellites over the city"],
  [8600, "Folded from the letters that I never sent"],
  [13800, "Every one a little bit brighter"],
  [18200, "Every one a promise that I meant"],
  [23000, ""],
  [30000, "So throw them up, throw them up"],
  [33800, "Let the night be the envelope"],
  [38200, "If you catch one, read it slow"],
  [42400, "Some things paper only knows"],
]);

// Original placeholder lyrics in Hindi, for checking romanised / translated lines.
const roshni = `[00:00.00]
[00:04.00]रात की रोशनी में
[00:08.50]तेरा नाम लिखा है
[00:13.00]हवा में खुशबू है
[00:17.50]दिल ने सब कहा है
[00:22.00]
[00:26.00]चलो आज फिर से
[00:30.50]सपनों में मिलते हैं`;

const SONGS: DemoSong[] = [
  {
    id: "demo-glass",
    name: "Glass Weather",
    artists: ["Lumen Coast"],
    album: "Afterlight",
    durationMs: 204_000,
    url: null,
    explicit: false,
    trackNumber: 3,
    releaseYear: "2026",
    lrc: glass,
    art: (c, s) => {
      const g = c.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, "#1a0f3d");
      g.addColorStop(0.55, "#6b3fa0");
      g.addColorStop(1, "#f08aa8");
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
      c.fillStyle = "rgba(255,230,240,.9)";
      c.beginPath();
      c.arc(s * 0.62, s * 0.5, s * 0.12, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#0b0716";
      c.beginPath();
      c.moveTo(0, s * 0.78);
      c.quadraticCurveTo(s * 0.3, s * 0.66, s * 0.55, s * 0.76);
      c.quadraticCurveTo(s * 0.8, s * 0.84, s, s * 0.72);
      c.lineTo(s, s);
      c.lineTo(0, s);
      c.fill();
      c.fillRect(s * 0.3, s * 0.62, s * 0.012, s * 0.1);
      c.beginPath();
      c.arc(s * 0.306, s * 0.61, s * 0.014, 0, Math.PI * 2);
      c.fill();
    },
  },
  {
    id: "demo-paper",
    name: "Paper Satellites",
    artists: ["Saint Marlowe"],
    album: "Low Orbit",
    durationMs: 188_000,
    url: null,
    explicit: false,
    trackNumber: 1,
    releaseYear: "2025",
    lrc: paper,
    art: (c, s) => {
      c.fillStyle = "#f2e6d0";
      c.fillRect(0, 0, s, s);
      c.fillStyle = "#e4572e";
      c.beginPath();
      c.arc(s * 0.5, s * 0.46, s * 0.26, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#1d1a17";
      c.lineWidth = s * 0.008;
      for (let i = 0; i < 7; i++) {
        c.beginPath();
        c.moveTo(s * 0.12, s * (0.7 + i * 0.035));
        c.lineTo(s * 0.88, s * (0.7 + i * 0.035));
        c.stroke();
      }
      c.fillStyle = "#1d1a17";
      c.font = `700 ${s * 0.06}px sans-serif`;
      c.fillText("LOW ORBIT", s * 0.12, s * 0.14);
    },
  },
  {
    id: "demo-roshni",
    name: "Roshni",
    artists: ["Aasmaan"],
    album: "Raat",
    durationMs: 150_000,
    url: null,
    explicit: false,
    trackNumber: 2,
    releaseYear: "2026",
    lrc: roshni,
    art: (c, s) => {
      const g = c.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, "#2b0f0a");
      g.addColorStop(0.5, "#c2491d");
      g.addColorStop(1, "#f5c26b");
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
      c.fillStyle = "rgba(255,240,210,.92)";
      for (let i = 0; i < 9; i++) {
        c.beginPath();
        c.arc(s * (0.15 + 0.09 * i), s * (0.3 + 0.05 * Math.sin(i)), s * 0.012, 0, Math.PI * 2);
        c.fill();
      }
    },
  },
  {
    id: "demo-undertow",
    name: "Undertow (Interlude)",
    artists: ["Kaia Reyes"],
    album: "Tidal",
    durationMs: 96_000,
    url: null,
    explicit: false,
    trackNumber: 7,
    releaseYear: "2024",
    lrc: null,
    art: (c, s) => {
      const g = c.createRadialGradient(s * 0.3, s * 0.3, 0, s * 0.5, s * 0.5, s * 0.8);
      g.addColorStop(0, "#5ef2c9");
      g.addColorStop(0.5, "#0e6c78");
      g.addColorStop(1, "#04161f");
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
    },
  },
];

function drawCover(song: DemoSong) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 640;
  const ctx = canvas.getContext("2d")!;
  song.art(ctx, 640);
  return canvas.toDataURL("image/jpeg", 0.9);
}

export class DemoSource {
  private i = 0;
  private pos = 18_000;
  private playing = true;
  private at = performance.now();
  private timer: ReturnType<typeof setInterval> | null = null;
  private covers = SONGS.map(drawCover);

  constructor(private ev: PollerEvents) {
    PROVIDERS.demo = {
      id: "demo",
      name: "Demo",
      attribution: "Demo lyrics",
      homepage: "",
      lookup: async (q) => {
        await new Promise((r) => setTimeout(r, 700));
        const song = SONGS.find((s) => s.id === q.id);
        return song?.lrc ? { id: song.id, synced: song.lrc, plain: null, instrumental: false } : null;
      },
    };
    useSettings.setState({ provider: "demo" });
    (window as unknown as { sonetDemo: unknown }).sonetDemo = this;
  }

  start() {
    this.emit();
    this.timer = setInterval(() => this.emit(), 1500);
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
  }
  /** Adopt optimistic changes made by the UI (play/pause/seek). */
  poke() {
    const snap = useApp.getState().snapshot;
    this.pos = clock.raw();
    this.at = performance.now();
    if (snap?.kind === "active") this.playing = snap.isPlaying;
  }
  skip(dir: 1 | -1) {
    this.i = (this.i + dir + SONGS.length) % SONGS.length;
    this.pos = 0;
    this.at = performance.now();
    this.emit();
  }
  jump(index: number, posMs = 0) {
    this.i = index;
    this.pos = posMs;
    this.at = performance.now();
    this.emit();
  }

  private emit() {
    const song = SONGS[this.i];
    const now = performance.now();
    if (this.playing) this.pos += now - this.at;
    this.at = now;
    if (this.pos >= song.durationMs) return this.skip(1);
    const snap: PlaybackSnapshot = {
      kind: "active",
      itemType: "track",
      isPlaying: this.playing,
      progressMs: Math.round(this.pos),
      shuffle: false,
      repeat: "off",
      disallows: [],
      device: { id: "d", name: "Studio Monitors", type: "Computer", volume: 64, supportsVolume: true },
      track: { ...song, artwork: { large: this.covers[this.i], small: this.covers[this.i] } },
    };
    this.ev.onSnapshot(snap, 40);
  }
}
