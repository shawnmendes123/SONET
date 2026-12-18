import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { Download, X } from "lucide-react";
import { useApp } from "../../stores/app";
import { useSettings } from "../../stores/settings";
import { clearHistory, dayKey, loadHistory, summarize, type HistoryData } from "../../services/history/history";
import { renderRecapCard } from "../../services/cards/cards";
import { revealFile, savePng } from "../../services/platform/native";
import { Segmented } from "../settings/controls";
import { DiscO } from "../branding/Wordmark";

type Period = "week" | "month" | "all";
const LABEL: Record<Period, string> = { week: "This week", month: "This month", all: "All time" };

function fromDate(p: Period) {
  if (p === "all") return null;
  const d = new Date();
  d.setDate(d.getDate() - (p === "week" ? 6 : 29));
  return dayKey(d);
}

const fmtTime = (ms: number) => {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.round((ms % 3_600_000) / 60_000);
  return h ? `${h} h ${m} min` : `${m} min`;
};

/** "Your SONET": what you listened to, from history kept on this computer. */
export function Recap() {
  const close = () => useApp.getState().patch({ recapOpen: false });
  const toast = useApp((s) => s.toast);
  const palette = useApp((s) => s.palette);
  const enabled = useSettings((s) => s.history);
  const [data, setData] = useState<HistoryData | null>(null);
  const [period, setPeriod] = useState<Period>("week");
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    void loadHistory().then((h) => setData(structuredClone(h)));
  }, []);

  const sum = useMemo(() => (data ? summarize(data, fromDate(period), dayKey(new Date())) : null), [data, period]);
  const top = sum?.topTracks[0];

  const share = async () => {
    if (!sum) return;
    setBusy(true);
    try {
      const blob = await renderRecapCard({ period: `${LABEL[period]} on SONET`, summary: sum, palette });
      const path = await savePng(`My SONET - ${LABEL[period]}`, blob);
      toast(path ? "Saved to Pictures › SONET" : "Recap downloaded");
      if (path) void revealFile(path).catch(() => {});
    } catch {
      toast("Couldn't make the recap image.", "warn");
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.div className="sheet-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <motion.div
        className="sheet recap"
        role="dialog"
        aria-label="Your SONET"
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="sheet-head">
          <div>
            <div className="eyebrow">Your SONET</div>
            <h2>{LABEL[period]}</h2>
          </div>
          <div className="recap-head-right">
            <Segmented<Period>
              value={period}
              onChange={setPeriod}
              options={[
                { value: "week", label: "Week" },
                { value: "month", label: "Month" },
                { value: "all", label: "All time" },
              ]}
            />
            <button className="icon-btn" onClick={close} aria-label="Close">
              <X size={16} strokeWidth={1.6} />
            </button>
          </div>
        </div>

        {!sum ? (
          <div className="recap-empty"><span className="dots breathing"><i /><i /><i /></span></div>
        ) : sum.totalMs < 60_000 ? (
          <div className="recap-empty">
            <DiscO className="quiet-mark" />
            <h3>{enabled ? "Nothing here yet." : "Listening history is off."}</h3>
            <p className="caption">
              {enabled ? "Play a few songs and your recap builds itself. It stays on this computer." : "Turn it on in Settings → Extras to get recaps."}
            </p>
          </div>
        ) : (
          <div className="recap-body">
            <div className="recap-hero">
              <div className="recap-big">
                <span className="num">{sum.totalMs >= 3_600_000 ? (sum.totalMs / 3_600_000).toFixed(1) : Math.round(sum.totalMs / 60_000)}</span>
                <span className="unit">{sum.totalMs >= 3_600_000 ? "hours" : "minutes"} listened</span>
              </div>
              <div className="recap-stats">
                <div><b>{sum.plays}</b><span>plays</span></div>
                <div><b>{sum.songs}</b><span>songs</span></div>
                <div><b>{sum.activeDays}</b><span>days</span></div>
              </div>
              {top && (
                <div className="recap-top">
                  {top.info.art ? <img src={top.info.art} alt="" /> : <DiscO className="quiet-mark" />}
                  <div>
                    <div className="eyebrow">Top song</div>
                    <div className="t">{top.info.name}</div>
                    <div className="a">{top.info.artists.join(", ")} · {top.plays} plays</div>
                  </div>
                </div>
              )}
            </div>
            <div className="recap-cols">
              <div>
                <div className="s-sub">Top songs</div>
                {sum.topTracks.slice(0, 8).map((t, i) => (
                  <div key={t.key} className="recap-row">
                    <span className="n">{i + 1}</span>
                    {t.info.art ? <img src={t.info.art} alt="" /> : <span className="ph" />}
                    <span className="txt">
                      <span className="t">{t.info.name}</span>
                      <span className="a">{t.info.artists.join(", ")}</span>
                    </span>
                    <span className="m">{t.plays}×</span>
                  </div>
                ))}
              </div>
              <div>
                <div className="s-sub">Top artists</div>
                {sum.topArtists.slice(0, 8).map((a, i) => (
                  <div key={a.name} className="recap-row">
                    <span className="n">{i + 1}</span>
                    <span className="txt">
                      <span className="t">{a.name}</span>
                    </span>
                    <span className="m">{fmtTime(a.ms)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="sheet-actions">
          {confirmClear ? (
            <>
              <span className="caption">Delete all listening history on this computer?</span>
              <button className="pill pill-ghost small" onClick={() => setConfirmClear(false)}>Cancel</button>
              <button
                className="pill pill-ghost small danger"
                onClick={() => {
                  void clearHistory().then(() => setData({ v: 1, tracks: {}, days: {} }));
                  setConfirmClear(false);
                }}
              >
                Delete history
              </button>
            </>
          ) : (
            <>
              <button className="pill pill-ghost small" onClick={() => setConfirmClear(true)}>Clear history</button>
              <button className="pill small" disabled={!sum || sum.totalMs < 60_000 || busy} onClick={() => void share()}>
                <Download size={14} /> {busy ? "Making…" : "Save recap image"}
              </button>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
