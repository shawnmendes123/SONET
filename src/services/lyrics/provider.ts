import type { TrackQuery } from "./match";

/** What a provider returns for a confidently matched track. */
export interface ProviderResult {
  synced: string | null;
  plain: string | null;
  instrumental: boolean;
  /** Same song but a different cut/length: timestamps may not line up. */
  approximate?: boolean;
  /** Timestamps look machine-spaced rather than real. */
  rough?: boolean;
  /** Provider's own record id, for attribution / debugging. */
  id: string | number;
}

/**
 * Modular lyrics provider. Implementations must:
 *  - return `null` when no confident match exists (never a best guess),
 *  - respect the provider's terms, rate limits and attribution,
 *  - honour the AbortSignal.
 */
export interface LyricsProvider {
  id: string;
  name: string;
  attribution: string;
  homepage: string;
  lookup(q: TrackQuery, signal: AbortSignal): Promise<ProviderResult | null>;
}
