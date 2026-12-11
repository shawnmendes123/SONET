import { forwardRef } from "react";
import { DiscO, Wordmark } from "../branding/Wordmark";

interface Props {
  art: string | null;
  title: string;
  artist: string;
  album: string;
}

/** Fine surface scratches on the acrylic, deterministic per title. */
function Scratches({ seed }: { seed: string }) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const rand = () => ((h = (h * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const lines = Array.from({ length: 14 }, () => {
    const x = rand() * 142, y = rand() * 125, len = 6 + rand() * 26, a = (rand() - 0.5) * 1.2 + 0.4;
    return { x1: x, y1: y, x2: x + Math.cos(a) * len, y2: y + Math.sin(a) * len, o: 0.25 + rand() * 0.6 };
  });
  return (
    <svg className="scratches" viewBox="0 0 142 125" preserveAspectRatio="none" aria-hidden>
      {lines.map((l, i) => (
        <line key={i} {...l} stroke="white" strokeWidth={0.12} strokeOpacity={l.o} strokeLinecap="round" />
      ))}
    </svg>
  );
}

/**
 * A 142 × 125 × 10 jewel case. The tray, edges and the two faces of the hinged
 * acrylic lid are separate planes in one preserve-3d context, so the disc
 * (a sibling inside the same rig) depth-sorts correctly against them.
 */
export const JewelCase = forwardRef<HTMLDivElement, Props & { lidRef: React.Ref<HTMLDivElement> }>(function JewelCase(
  { art, title, artist, album, lidRef },
  ref
) {
  return (
    <div className="jc" ref={ref}>
      <div className="jc-face jc-tray">
        <div className="tray-ring" />
        <div className="notch l" />
        <div className="notch r" />
        <div className="rosette" />
      </div>

      <div className="jc-face jc-side l">
        <span className="spine-text">
          {title} — {artist}
        </span>
      </div>
      <div className="jc-face jc-side r" />
      <div className="jc-face jc-side t" />
      <div className="jc-face jc-side b" />

      <div className="jc-lid" ref={lidRef}>
        <div className="lid-front">
          <div className={`booklet ${art ? "" : "blank"}`}>
            {art ? (
              <img src={art} alt="" draggable={false} />
            ) : (
              <DiscO className="mark" />
            )}
            <div className="print">
              <div className="t">{title}</div>
              <div className="a">{artist}</div>
            </div>
          </div>
          <div className="hinge-strip">
            <div className="knuckle t" />
            <div className="knuckle b" />
          </div>
          <div className="acrylic" />
          <div className="sheen" />
          <Scratches seed={title} />
        </div>

        <div className="lid-back">
          <div className="inner-booklet">
            <Wordmark className="wm" />
            <div className="lines">
              <div>
                <b>01</b>&nbsp;&nbsp;{title}
              </div>
              <div>{artist}</div>
              {album && <div style={{ opacity: 0.6 }}>{album}</div>}
            </div>
            <div className="fine">Music, Made Visible.</div>
          </div>
          <div className="acrylic" />
        </div>
      </div>
    </div>
  );
});
