import { httpFetch } from "../platform";
import type { Palette } from "../../types";

/**
 * Album colour extraction. The image is decoded locally (never CORS-tainted),
 * downsampled to 48×48 and quantised into a 3-bit-per-channel histogram.
 * Buckets are ranked by how much of the cover they cover (lightly favouring
 * colourful ones), so the first colour is the cover's main/background colour;
 * the next two are the most distinct supporting colours, all tuned to glow on
 * near-black.
 */

type HSL = [number, number, number];

function rgbToHsl(r: number, g: number, b: number): HSL {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return [h, s, l];
}

const hueDist = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

const css = ([h, s, l]: HSL) => `hsl(${h.toFixed(0)} ${(s * 100).toFixed(0)}% ${(l * 100).toFixed(0)}%)`;

const cache = new Map<string, Promise<Palette>>();

export function extractPalette(url: string): Promise<Palette> {
  let p = cache.get(url);
  if (!p) {
    p = run(url);
    cache.set(url, p);
    p.catch(() => cache.delete(url));
  }
  return p;
}

/** Artwork as a local Blob (data: URLs decoded, https fetched through Rust), so canvases never get tainted. */
export async function loadArtwork(url: string): Promise<Blob> {
  let blob: Blob;
  if (url.startsWith("data:")) {
    // Artwork from Windows arrives inline; decode without fetch (CSP-safe).
    const [head, b64] = url.split(",", 2);
    const mime = head.slice(5).split(";")[0] || "image/png";
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    blob = new Blob([bytes], { type: mime });
  } else {
    const res = await httpFetch(url);
    if (!res.ok) throw new Error(`artwork ${res.status}`);
    blob = await res.blob();
  }
  return blob;
}

async function run(url: string): Promise<Palette> {
  const bitmap = await createImageBitmap(await loadArtwork(url));

  const N = 48;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no 2d context");
  ctx.drawImage(bitmap, 0, 0, N, N);
  bitmap.close();
  const { data } = ctx.getImageData(0, 0, N, N);

  const buckets = new Map<number, { r: number; g: number; b: number; n: number; w: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const [, s, l] = rgbToHsl(r, g, b);
    // 3 bits per channel: groups shades of the cover's main colour together.
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    // Mostly "how much of the cover is this colour", nudged toward colourful
    // pixels; near-black and near-white count for little (they make poor light).
    const extreme = l < 0.07 || l > 0.93 ? 0.15 : 1;
    const w = (0.35 + 0.65 * s) * extreme;
    const e = buckets.get(key) ?? { r: 0, g: 0, b: 0, n: 0, w: 0 };
    e.r += r; e.g += g; e.b += b; e.n++; e.w += w;
    buckets.set(key, e);
  }

  const ranked = [...buckets.values()]
    .map((e) => ({ hsl: rgbToHsl(e.r / e.n, e.g / e.n, e.b / e.n), w: e.w }))
    .sort((a, b) => b.w - a.w);

  const picked: HSL[] = [];
  for (const c of ranked) {
    if (picked.length === 3) break;
    if (picked.every((p) => hueDist(p[0], c.hsl[0]) > 26 || Math.abs(p[2] - c.hsl[2]) > 0.25)) picked.push(c.hsl);
  }
  while (picked.length < 3) {
    const base = picked[0] ?? [250, 0.3, 0.45];
    picked.push([(base[0] + 32 * picked.length) % 360, base[1], base[2]]);
  }

  return picked.map(([h, s, l], i) => {
    const sat = s < 0.08 ? 0.05 : Math.min(0.82, s * 1.2 + 0.08);
    const lig = Math.min(0.6, Math.max(0.34, l)) - i * 0.03;
    return css([h, sat, lig]);
  }) as Palette;
}
