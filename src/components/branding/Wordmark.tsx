/**
 * SONET wordmark. Geometric uppercase with generous tracking; the O is drawn
 * as a disc — an outer ring and a centre spindle point.
 */
export function DiscO({ className = "o" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden>
      <circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" strokeWidth="7" />
      <circle className="o-dot" cx="50" cy="50" r="9" fill="currentColor" />
    </svg>
  );
}

export function Wordmark({ size, spinning = false, className = "" }: { size?: number; spinning?: boolean; className?: string }) {
  return (
    <span className={`wordmark ${spinning ? "spinning" : ""} ${className}`} style={size ? { fontSize: size } : undefined} aria-label="SONET" role="img">
      <span>S</span>
      <DiscO />
      <span>N</span>
      <span>E</span>
      <span>T</span>
    </span>
  );
}
