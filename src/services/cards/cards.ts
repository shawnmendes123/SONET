/**
 * Shareable images, drawn on a canvas in the album's colours:
 *  - lyric cards (one to four lines, story / post / square sizes)
 *  - "Your SONET" recap cards
 * Artwork is loaded as a local Blob first, so the canvas is never tainted.
 */
import { loadArtwork } from "../artwork/palette";
import type { Palette } from "../../types";
import type { Summary } from "../history/history";

export type CardFormat = "story" | "post" | "square";
export const SIZES: Record<CardFormat, [number, number]> = {
  story: [1080, 1920],
  post: [1080, 1350],
  square: [1080, 1080],
};

const FONT = '"Geist Variable", "Inter Variable", system-ui, sans-serif';
const FALLBACK: Palette = ["hsl(258 62% 52%)", "hsl(318 48% 48%)", "hsl(236 52% 46%)"];

async function bitmap(src: string | null): Promise<ImageBitmap | null> {
  if (!src) return null;
  try {
    return await createImageBitmap(await loadArtwork(src));
  } catch {
    return null;
  }
}

async function fontsReady() {
  await Promise.all([
    document.fonts.load(`600 80px ${FONT}`),
    document.fonts.load(`400 40px ${FONT}`),
    document.fonts.load(`300 40px ${FONT}`),
  ]).catch(() => {});
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Dark room lit by the album: blurred cover + three colour fields + vignette. */
function room(ctx: CanvasRenderingContext2D, W: number, H: number, palette: Palette, art: ImageBitmap | null) {
  ctx.fillStyle = "#07070a";
  ctx.fillRect(0, 0, W, H);
  if (art) {
    // Cheap, portable blur: shrink the cover to 10 px, then let smoothing stretch it back.
    const tiny = document.createElement("canvas");
    tiny.width = tiny.height = 10;
    const t = tiny.getContext("2d")!;
    t.drawImage(art, 0, 0, 10, 10);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.globalAlpha = 0.45;
    const s = Math.max(W, H) * 1.3;
    ctx.drawImage(tiny, (W - s) / 2, (H - s) / 2, s, s);
    ctx.restore();
  }
  const fields: [number, number, number, string][] = [
    [0.15, 0.12, 0.85, palette[0]],
    [0.95, 0.55, 0.75, palette[1]],
    [0.25, 1.0, 0.8, palette[2]],
  ];
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const [fx, fy, fr, color] of fields) {
    const g = ctx.createRadialGradient(fx * W, fy * H, 0, fx * W, fy * H, fr * Math.max(W, H));
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  const v = ctx.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.8);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.6)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

/** The S◉NET wordmark, centred at (cx, y). */
function wordmark(ctx: CanvasRenderingContext2D, cx: number, y: number, size: number, alpha = 0.92) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#fff";
  ctx.font = `300 ${size}px ${FONT}`;
  ctx.textBaseline = "middle";
  const track = size * 0.5;
  const glyphs = ["S", "O", "N", "E", "T"];
  const widths = glyphs.map((g) => (g === "O" ? size * 0.9 : ctx.measureText(g).width));
  const total = widths.reduce((a, b) => a + b, 0) + track * (glyphs.length - 1);
  let x = cx - total / 2;
  glyphs.forEach((g, i) => {
    if (g === "O") {
      const r = size * 0.4;
      ctx.lineWidth = size * 0.075;
      ctx.beginPath();
      ctx.arc(x + widths[i] / 2, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + widths[i] / 2, y, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
    } else ctx.fillText(g, x, y);
    x += widths[i] + track;
  });
  ctx.restore();
}

function toBlob(c: HTMLCanvasElement, type = "image/png"): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't create the image."))), type, 0.9));
}

export interface LyricCardInput {
  lines: { text: string; subs: string[] }[];
  title: string;
  artist: string;
  art: string | null;
  palette: Palette | null;
  format: CardFormat;
  /** 0.5 for a quick on-screen preview; 1 (default) for the saved image. */
  scale?: number;
}

export async function renderLyricCard(o: LyricCardInput): Promise<Blob> {
  const [W, H] = SIZES[o.format];
  const k = o.scale ?? 1;
  const c = document.createElement("canvas");
  c.width = Math.round(W * k);
  c.height = Math.round(H * k);
  const ctx = c.getContext("2d")!;
  ctx.scale(k, k);
  await fontsReady();
  const art = await bitmap(o.art);
  room(ctx, W, H, o.palette ?? FALLBACK, art);

  const pad = 96;
  const maxW = W - pad * 2;
  const top = o.format === "story" ? 210 : 120;
  wordmark(ctx, W / 2, top, o.format === "story" ? 34 : 30);

  // Fit the text: shrink until the block fits the space between header and footer.
  const footer = o.format === "story" ? 330 : 250;
  const room_ = H - top - 120 - footer;
  let size = o.format === "story" ? 84 : 72;
  type Block = { lines: string[]; subs: string[][] };
  let blocks: Block[] = [];
  let height = 0;
  for (; size >= 40; size -= 4) {
    ctx.font = `600 ${size}px ${FONT}`;
    const subSize = Math.round(size * 0.46);
    blocks = o.lines.map((l) => {
      ctx.font = `600 ${size}px ${FONT}`;
      const main = wrap(ctx, l.text, maxW);
      ctx.font = `400 ${subSize}px ${FONT}`;
      return { lines: main, subs: l.subs.map((s) => wrap(ctx, s, maxW)) };
    });
    height = blocks.reduce(
      (h, b) => h + b.lines.length * size * 1.12 + b.subs.reduce((a, s) => a + s.length * subSize * 1.3 + subSize * 0.35, 0) + size * 0.55,
      -size * 0.55
    );
    if (height <= room_) break;
  }
  const subSize = Math.round(size * 0.46);
  let y = top + 120 + Math.max(0, (room_ - height) / 2);
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  // Opening quote mark in the album colour.
  ctx.save();
  ctx.font = `600 ${size * 1.6}px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillText("“", pad - 6, y - size * 1.05);
  ctx.restore();
  for (const b of blocks) {
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.fillStyle = "#fff";
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = 18 * k;
    for (const line of b.lines) {
      ctx.fillText(line, pad, y);
      y += size * 1.12;
    }
    ctx.shadowBlur = 0;
    ctx.font = `400 ${subSize}px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    for (const sub of b.subs) {
      y += subSize * 0.35;
      for (const line of sub) {
        ctx.fillText(line, pad, y);
        y += subSize * 1.3;
      }
    }
    y += size * 0.55;
  }

  // Footer: cover, title, artist, link.
  const fy = H - footer + (o.format === "story" ? 90 : 60);
  const S = o.format === "story" ? 132 : 112;
  if (art) {
    ctx.save();
    roundRect(ctx, pad, fy, S, S, 18);
    ctx.clip();
    ctx.drawImage(art, pad, fy, S, S);
    ctx.restore();
  } else {
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    roundRect(ctx, pad, fy, S, S, 18);
    ctx.fill();
  }
  const tx = pad + S + 32;
  const tw = W - tx - pad;
  ctx.textBaseline = "top";
  ctx.font = `600 ${Math.round(S * 0.3)}px ${FONT}`;
  ctx.fillStyle = "#fff";
  ctx.fillText(wrap(ctx, o.title, tw)[0] ?? "", tx, fy + S * 0.14);
  ctx.font = `400 ${Math.round(S * 0.24)}px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText(wrap(ctx, o.artist, tw)[0] ?? "", tx, fy + S * 0.55);
  ctx.font = `400 26px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.textAlign = "center";
  ctx.fillText("sonet-site.vercel.app", W / 2, H - (o.format === "story" ? 120 : 64));

  art?.close();
  // Previews are JPEG (fast to encode); saved cards are lossless PNG.
  return toBlob(c, k < 1 ? "image/jpeg" : "image/png");
}

/* ------------------------------------------------------------------ */

export interface RecapCardInput {
  period: string;
  summary: Summary;
  palette: Palette | null;
}

const hours = (ms: number) => (ms >= 3_600_000 ? `${(ms / 3_600_000).toFixed(ms >= 36_000_000 ? 0 : 1)}` : `${Math.round(ms / 60_000)}`);
const unit = (ms: number) => (ms >= 3_600_000 ? "hours" : "minutes");

export async function renderRecapCard(o: RecapCardInput): Promise<Blob> {
  const [W, H] = SIZES.story;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  await fontsReady();
  const top = o.summary.topTracks[0];
  const heroArt = await bitmap(top?.info.art ?? null);
  room(ctx, W, H, o.palette ?? FALLBACK, heroArt);

  const pad = 96;
  wordmark(ctx, W / 2, 190, 32);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = `500 30px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText(o.period.toUpperCase().split("").join(String.fromCharCode(8202)), W / 2, 262);

  ctx.font = `600 220px ${FONT}`;
  ctx.fillStyle = "#fff";
  ctx.fillText(hours(o.summary.totalMs), W / 2, 330);
  ctx.font = `300 54px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillText(`${unit(o.summary.totalMs)} of music, made visible`, W / 2, 570);

  // Top song hero.
  let y = 700;
  if (top) {
    const S = 300;
    if (heroArt) {
      ctx.save();
      roundRect(ctx, (W - S) / 2, y, S, S, 28);
      ctx.clip();
      ctx.drawImage(heroArt, (W - S) / 2, y, S, S);
      ctx.restore();
    }
    y += S + 36;
    ctx.font = `500 26px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fillText("TOP SONG", W / 2, y);
    ctx.font = `600 56px ${FONT}`;
    ctx.fillStyle = "#fff";
    ctx.fillText(wrap(ctx, top.info.name, W - pad * 2)[0] ?? "", W / 2, y + 40);
    ctx.font = `400 36px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.fillText(top.info.artists.join(", "), W / 2, y + 110);
    y += 190;
  }

  // Two columns: songs and artists.
  ctx.textAlign = "left";
  const col = (x: number, title: string, rows: string[]) => {
    ctx.font = `500 24px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText(title, x, y);
    rows.forEach((r, i) => {
      ctx.font = `600 30px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.fillText(String(i + 1), x, y + 52 + i * 58);
      ctx.font = `500 32px ${FONT}`;
      ctx.fillStyle = "#fff";
      ctx.fillText(wrap(ctx, r, (W - pad * 2) / 2 - 70)[0] ?? "", x + 44, y + 50 + i * 58);
    });
  };
  col(pad, "TOP SONGS", o.summary.topTracks.slice(1, 6).map((t) => t.info.name));
  col(W / 2 + 20, "TOP ARTISTS", o.summary.topArtists.slice(0, 5).map((a) => a.name));

  ctx.textAlign = "center";
  ctx.font = `400 26px ${FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.fillText(`${o.summary.plays} plays · ${o.summary.songs} songs · sonet-site.vercel.app`, W / 2, H - 120);

  heroArt?.close();
  return toBlob(c);
}
