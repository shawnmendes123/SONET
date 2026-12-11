export class SpotifyError extends Error {
  constructor(
    message: string,
    public status: number,
    public reason?: string
  ) {
    super(message);
    this.name = "SpotifyError";
  }
}

export class AuthRequiredError extends SpotifyError {
  constructor(message = "Spotify session expired.") {
    super(message, 401);
    this.name = "AuthRequiredError";
  }
}

export class RateLimitError extends SpotifyError {
  constructor(public retryAfterSec: number) {
    super("Spotify is rate-limiting requests.", 429);
    this.name = "RateLimitError";
  }
}

export class NetworkError extends Error {
  constructor(message = "Network unavailable.") {
    super(message);
    this.name = "NetworkError";
  }
}

/** Translate Spotify's player error reasons into human sentences. */
export function describePlayerError(e: unknown): string {
  if (e instanceof SpotifyError) {
    switch (e.reason) {
      case "PREMIUM_REQUIRED":
        return "Playback controls need Spotify Premium.";
      case "NO_ACTIVE_DEVICE":
        return "No active Spotify device. Start playing on any device first.";
      case "UNKNOWN":
      default:
        if (e.status === 403) return "Spotify didn't allow that action on this device.";
        if (e.status === 404) return "No active Spotify device.";
        if (e.status === 429) return "Spotify is busy — try again in a moment.";
        return e.message;
    }
  }
  if (e instanceof NetworkError) return "You're offline.";
  return "Something went wrong.";
}
