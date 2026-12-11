import { forwardRef, useId } from "react";

interface Props {
  title: string;
  artist: string;
  spinRef: React.Ref<HTMLDivElement>;
}

/**
 * Optical disc. `.disc-spin` (pressed tracks, tonal variation, printed label)
 * rotates; `.disc-iris` / `.disc-spec` are lighting and stay fixed relative to
 * the room, the way reflections on a real CD hold still while it turns.
 */
export const Disc = forwardRef<HTMLDivElement, Props>(function Disc({ title, artist, spinRef }, ref) {
  const id = useId().replace(/:/g, "");
  const ring = `${title.toUpperCase()}  ·  ${artist.toUpperCase()}  ·  SONET  ·  `;
  return (
    <div className="disc-holder" ref={ref}>
      <div className="disc-shadow" />
      <div className="disc-spin" ref={spinRef}>
        <svg className="disc-label" viewBox="0 0 120 120" aria-hidden>
          <defs>
            <path id={`ring-${id}`} d="M60,60 m-28.6,0 a28.6,28.6 0 1,1 57.2,0 a28.6,28.6 0 1,1 -57.2,0" />
          </defs>
          {/* printed centre label band (r 22.6 → 33) */}
          <circle cx="60" cy="60" r="27.8" fill="none" stroke="#0c0c0f" strokeOpacity="0.92" strokeWidth="10.4" />
          <circle cx="60" cy="60" r="33" fill="none" stroke="rgba(255,255,255,.28)" strokeWidth="0.25" />
          <circle cx="60" cy="60" r="22.6" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="0.25" />
          <text fill="rgba(255,255,255,.85)" fontSize="2.6" letterSpacing="0.5" fontFamily="inherit">
            <textPath href={`#ring-${id}`}>{(ring + ring + ring).slice(0, 110)}</textPath>
          </text>
          {/* stacking ring on the clear hub */}
          <circle cx="60" cy="60" r="11.5" fill="none" stroke="rgba(255,255,255,.4)" strokeWidth="0.7" />
          <text x="60" y="98" textAnchor="middle" fill="rgba(20,20,24,.45)" fontSize="2.4" letterSpacing="1.2">
            SONET  ·  DIGITAL AUDIO
          </text>
        </svg>
      </div>
      <div className="disc-iris" />
      <div className="disc-spec" />
      <div className="disc-rim" />
    </div>
  );
});
