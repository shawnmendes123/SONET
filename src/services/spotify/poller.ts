import { getPlaybackState } from "./api";
import { AuthRequiredError, NetworkError, RateLimitError, SpotifyError } from "./errors";
import type { PlaybackSnapshot } from "../../types";

export const POLL_MS = 1000;
/** Near the end of a song, check this often so the next one is caught fast. */
const EDGE_POLL_MS = 350;
const HIDDEN_POLL_MS = 5000;
const OFFLINE_POLL_MS = 4000;

export interface PollerEvents {
  onSnapshot: (snap: PlaybackSnapshot, rttMs: number) => void;
  onNet: (status: "online" | "offline" | "rate-limited") => void;
  onAuthLost: () => void;
  /** Spotify refused access for a reason re-signing won't fix (e.g. account not added to the app). */
  onBlocked?: (message: string) => void;
  /** macOS: SONET needs Automation permission to read Spotify / Music. */
  onPermission?: (message: string) => void;
}

/**
 * Self-scheduling poll loop (never overlapping requests). Slows down when the
 * window is hidden, backs off on 429 using Retry-After, and keeps retrying
 * through network loss so SONET recovers on its own.
 */
export class PlaybackPoller {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private busy = false;

  constructor(private ev: PollerEvents) {}

  start() {
    if (this.running) return;
    this.running = true;
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("online", this.onOnline);
    this.schedule(0);
  }

  stop() {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("online", this.onOnline);
  }

  /** Poll again soon (after a control action) to confirm the new state. */
  poke(delay = 350) {
    if (this.running) this.schedule(delay);
  }

  private onVisibility = () => {
    if (!document.hidden) this.schedule(0);
  };
  private onOnline = () => this.schedule(0);

  private schedule(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.tick(), ms);
  }

  private async tick() {
    if (!this.running || this.busy) return;
    this.busy = true;
    let next = document.hidden ? HIDDEN_POLL_MS : POLL_MS;
    const t0 = performance.now();
    try {
      const snap = await getPlaybackState();
      this.ev.onNet("online");
      this.ev.onSnapshot(snap, performance.now() - t0);
      if (snap.kind === "active" && snap.isPlaying && snap.track) {
        const left = snap.track.durationMs - snap.progressMs;
        if (left < 4000 || snap.progressMs < 2500) next = Math.min(next, EDGE_POLL_MS);
      }
    } catch (e) {
      if (e instanceof AuthRequiredError) {
        this.busy = false;
        this.ev.onAuthLost();
        return;
      }
      if (e instanceof RateLimitError) {
        this.ev.onNet("rate-limited");
        next = Math.max(next, e.retryAfterSec * 1000);
      } else if (e instanceof NetworkError || !navigator.onLine) {
        this.ev.onNet("offline");
        next = OFFLINE_POLL_MS;
      } else if (e instanceof SpotifyError && e.status === 403) {
        this.ev.onBlocked?.(e.message);
        next = 10_000;
      } else {
        console.warn("SONET: playback poll failed", (e as Error).message);
      }
    } finally {
      this.busy = false;
    }
    if (this.running) this.schedule(next);
  }
}
