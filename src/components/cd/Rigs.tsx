import { forwardRef } from "react";
import { DiscO } from "../branding/Wordmark";

/** 12-inch record sleeve + record with the cover as its centre label. */
export const VinylRig = forwardRef<
  HTMLDivElement,
  { art: string | null; title: string; artist: string; sleeveRef: React.Ref<HTMLDivElement>; recordRef: React.Ref<HTMLDivElement>; spinRef: React.Ref<HTMLDivElement> }
>(function VinylRig({ art, title, artist, sleeveRef, recordRef, spinRef }, ref) {
  return (
    <div className="vn" ref={ref}>
      <div className="vn-record" ref={recordRef}>
        <div className="vn-spin" ref={spinRef}>
          <div className="vn-grooves" />
          <div className="vn-label">{art ? <img src={art} alt="" draggable={false} /> : <DiscO className="mark" />}</div>
          <div className="vn-hole" />
        </div>
        <div className="vn-sheen" />
      </div>
      <div className="vn-sleeve" ref={sleeveRef}>
        {art ? <img src={art} alt="" draggable={false} /> : <div className="vn-blank"><DiscO className="mark" /></div>}
        <div className="vn-print">
          <div className="t">{title}</div>
          <div className="a">{artist}</div>
        </div>
        <div className="vn-wear" />
      </div>
    </div>
  );
});

/** Compact cassette: label in the album colours, two turning reels. */
export const CassetteRig = forwardRef<
  HTMLDivElement,
  { title: string; artist: string; reelRefs: [React.Ref<HTMLDivElement>, React.Ref<HTMLDivElement>] }
>(function CassetteRig({ title, artist, reelRefs }, ref) {
  return (
    <div className="cs" ref={ref}>
      <div className="cs-body">
        <i className="cs-screw a" />
        <i className="cs-screw b" />
        <i className="cs-screw c" />
        <i className="cs-screw d" />
        <div className="cs-label">
          <div className="cs-side">A</div>
          <div className="cs-title">{title}</div>
          <div className="cs-artist">{artist}</div>
          <div className="cs-stripe" />
          <div className="cs-window">
            <div className="cs-reel" ref={reelRefs[0]}>
              {[0, 60, 120, 180, 240, 300].map((a) => <i key={a} style={{ transform: `rotate(${a}deg)` }} />)}
            </div>
            <div className="cs-tape" />
            <div className="cs-reel" ref={reelRefs[1]}>
              {[0, 60, 120, 180, 240, 300].map((a) => <i key={a} style={{ transform: `rotate(${a}deg)` }} />)}
            </div>
          </div>
        </div>
        <div className="cs-foot">
          <i />
          <i />
          <i />
          <i />
        </div>
      </div>
    </div>
  );
});

export const FadeRig = forwardRef<HTMLDivElement, { art: string | null }>(function FadeRig({ art }, ref) {
  return (
    <div className="fd" ref={ref}>
      {art ? <img src={art} alt="" draggable={false} /> : <DiscO className="mark" />}
    </div>
  );
});
