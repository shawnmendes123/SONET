import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Copy, Download, X } from "lucide-react";
import { currentTrack, useApp } from "../../stores/app";
import { useSettings } from "../../stores/settings";
import { renderLyricCard, SIZES, type CardFormat } from "../../services/cards/cards";
import { lineParts } from "../../services/lyrics/extras";
import { copyPng, revealFile, savePng } from "../../services/platform/native";
import { Segmented, Switch } from "../settings/controls";

const MAX = 4;

/** Pick 1–4 consecutive lyric lines and turn them into an image in the album's colours. */
export function ShareSheet() {
  const share = useApp((s) => s.share)!;
  const lyrics = useApp((s) => s.lyrics);
  const track = useApp(currentTrack);
  const palette = useApp((s) => s.palette);
  const extras = useApp((s) => s.extras);
  const romanize = useSettings((s) => s.romanize);
  const toast = useApp((s) => s.toast);
  const close = () => useApp.getState().patch({ share: null });

  const all = lyrics.status === "synced" ? lyrics.doc.lines : [];
  const pickable = useMemo(() => all.map((l, i) => ({ l, i })).filter((x) => x.l.kind === "line"), [all]);
  const order = useMemo(() => new Map(pickable.map((p, n) => [p.i, n])), [pickable]);
  const [sel, setSel] = useState<number[]>(() => share.lines.filter((i) => order.has(i)).slice(0, MAX));
  const [format, setFormat] = useState<CardFormat>("story");
  const [withSubs, setWithSubs] = useState(true);
  const [preview, setPreview] = useState<string | null>(null);
  const input = useRef<Parameters<typeof renderLyricCard>[0] | null>(null);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // Scroll the first chosen line into view.
  useEffect(() => {
    listRef.current?.querySelector(".pick.on")?.scrollIntoView({ block: "center" });
  }, []);

  const toggle = (i: number) => {
    setSel((cur) => {
      const n = order.get(i)!;
      const ns = cur.map((x) => order.get(x)!).sort((a, b) => a - b);
      if (cur.includes(i)) {
        if (cur.length === 1) return cur;
        if (n === ns[0] || n === ns[ns.length - 1]) return cur.filter((x) => x !== i);
        return [i];
      }
      if (cur.length < MAX && (n === ns[0] - 1 || n === ns[ns.length - 1] + 1)) return [...cur, i].sort((a, b) => order.get(a)! - order.get(b)!);
      return [i];
    });
  };

  const cardLines = useMemo(
    () =>
      sel.map((i) => {
        const line = all[i];
        const text = line?.kind === "line" ? line.text : "";
        const p = lineParts(i, text, extras, romanize);
        return { text: p.main, subs: withSubs ? p.subs : [] };
      }),
    [sel, all, extras, romanize, withSubs]
  );

  useEffect(() => {
    if (!track || !cardLines.length) return;
    let alive = true;
    const t = setTimeout(() => {
      const card = { lines: cardLines, title: track.name, artist: track.artists.join(", "), art: track.artwork.large ?? track.artwork.small, palette, format };
      renderLyricCard({ ...card, scale: 0.5 })
        .then((b) => {
          if (!alive) return;
          input.current = card;
          setPreview((old) => {
            if (old) URL.revokeObjectURL(old);
            return URL.createObjectURL(b);
          });
        })
        .catch(() => alive && toast("Couldn't draw the card.", "warn"));
    }, 120);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [cardLines, format, track, palette, toast]);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const full = () => (input.current ? renderLyricCard(input.current) : Promise.reject(new Error("Nothing to save yet.")));
  const save = async () => {
    if (!input.current || !track) return;
    setBusy(true);
    try {
      const path = await savePng(`${track.name} - ${track.artists[0] ?? ""} - SONET`, await full());
      toast(path ? "Saved to Pictures › SONET" : "Card downloaded");
      if (path) void revealFile(path).catch(() => {});
    } catch (e) {
      toast(String((e as Error)?.message ?? "Couldn't save the card."), "warn");
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    if (!input.current) return;
    setBusy(true);
    const ok = await full().then(copyPng).catch(() => false);
    setBusy(false);
    toast(ok ? "Card copied — paste it anywhere" : "Copying isn't available here; use Save instead.", "info");
  };

  const [w, h] = SIZES[format];
  const hasSubs = !!(extras?.roman?.some(Boolean) || extras?.translation?.some(Boolean));

  return (
    <motion.div className="sheet-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <motion.div
        className="sheet share"
        role="dialog"
        aria-label="Make a lyric card"
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="share-preview" style={{ aspectRatio: `${w} / ${h}` }}>
          {preview ? <img src={preview} alt="Lyric card preview" draggable={false} /> : <span className="dots breathing"><i /><i /><i /></span>}
        </div>
        <div className="share-side">
          <div className="sheet-head">
            <div>
              <div className="eyebrow">Lyric card</div>
              <h2>Share a moment</h2>
            </div>
            <button className="icon-btn" onClick={close} aria-label="Close">
              <X size={16} strokeWidth={1.6} />
            </button>
          </div>
          <Segmented<CardFormat>
            value={format}
            onChange={setFormat}
            options={[
              { value: "story", label: "Story" },
              { value: "post", label: "Post" },
              { value: "square", label: "Square" },
            ]}
          />
          {hasSubs && (
            <label className="share-toggle">
              <span>Include romanised / translated lines</span>
              <Switch label="Include extra lines" checked={withSubs} onChange={setWithSubs} />
            </label>
          )}
          <div className="caption">Pick up to {MAX} lines in a row.</div>
          <div className="share-lines" ref={listRef}>
            {pickable.map(({ l, i }) => (
              <button key={i} className={`pick ${sel.includes(i) ? "on" : ""}`} onClick={() => toggle(i)}>
                {l.kind === "line" ? lineParts(i, l.text, extras, romanize).main : ""}
              </button>
            ))}
          </div>
          <div className="sheet-actions">
            <button className="pill pill-ghost small" onClick={() => void copy()} disabled={!preview || busy}>
              <Copy size={14} /> Copy
            </button>
            <button className="pill small" onClick={() => void save()} disabled={!preview || busy}>
              <Download size={14} /> {busy ? "Saving…" : "Save image"}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
