/**
 * PlaybackClock — a high-resolution estimate of Spotify's playback position.
 *
 * Spotify is polled every ~1.5 s; between polls the clock free-runs from
 * performance.now(). Each poll is compensated for half the request round-trip,
 * then reconciled:
 *   - small drift (< SNAP_MS) is eased in over ≥ 2.5× its size, so the
 *     displayed position never runs backwards;
 *   - large drift (a seek), a track change or a play/pause flip snaps.
 * The active lyric is always derived from this position — never from a counter.
 */
export const SNAP_MS = 700;

type State = {
  pos: number;
  at: number;
  playing: boolean;
  corr: number;
  corrAt: number;
  corrDur: number;
  trackId: string | null;
  duration: number;
};

export class PlaybackClock {
  private s: State = { pos: 0, at: 0, playing: false, corr: 0, corrAt: 0, corrDur: 1, trackId: null, duration: 0 };
  /** User sync adjustment (ms). Positive = lyrics earlier. */
  offsetMs = 0;
  private listeners = new Set<() => void>();

  constructor(private now: () => number = () => performance.now()) {}

  /** Raw position without the user offset. */
  raw(t = this.now()): number {
    const s = this.s;
    const k = Math.min(1, Math.max(0, (t - s.corrAt) / s.corrDur));
    const eased = 1 - (1 - k) * (1 - k);
    const p = s.pos + (s.playing ? t - s.at : 0) + s.corr * eased;
    return s.duration ? Math.min(Math.max(0, p), s.duration) : Math.max(0, p);
  }

  /** Position used for lyric timing (includes the user's sync offset). */
  read(t = this.now()): number {
    return this.raw(t) + this.offsetMs;
  }

  get playing() {
    return this.s.playing;
  }
  get trackId() {
    return this.s.trackId;
  }

  /** Reconcile with a fresh Spotify sample. `rttMs` is the request round-trip. */
  sync(sample: { progressMs: number; isPlaying: boolean; trackId: string | null; durationMs: number; rttMs: number }) {
    const t = this.now();
    const s = this.s;
    const target = sample.progressMs + (sample.isPlaying ? sample.rttMs / 2 : 0);
    const current = this.raw(t);
    const diff = target - current;
    const hard = sample.trackId !== s.trackId || sample.isPlaying !== s.playing || Math.abs(diff) > SNAP_MS;

    if (hard) {
      Object.assign(s, { pos: target, at: t, corr: 0, corrAt: t, corrDur: 1 });
    } else {
      Object.assign(s, { pos: current, at: t, corr: diff, corrAt: t, corrDur: Math.max(500, Math.abs(diff) * 2.5) });
    }
    const changed = hard;
    s.playing = sample.isPlaying;
    s.trackId = sample.trackId;
    s.duration = sample.durationMs;
    if (changed) this.emit();
  }

  /** Optimistic updates so controls feel instant before the next poll confirms. */
  setPlaying(playing: boolean) {
    const t = this.now();
    Object.assign(this.s, { pos: this.raw(t), at: t, corr: 0, corrAt: t, corrDur: 1, playing });
    this.emit();
  }
  seek(ms: number) {
    const t = this.now();
    Object.assign(this.s, { pos: ms, at: t, corr: 0, corrAt: t, corrDur: 1 });
    this.emit();
  }
  stop() {
    this.s.playing = false;
    this.emit();
  }

  /** Fired on discontinuities (seek, track change, play state). */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  private emit() {
    this.listeners.forEach((f) => f());
  }
}

export const clock = new PlaybackClock();
