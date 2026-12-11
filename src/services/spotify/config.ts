/** Loopback redirect. Register exactly this URI in the Spotify Developer Dashboard. */
export const REDIRECT_PORT = 43821;
export const REDIRECT_URI = `http://127.0.0.1:${REDIRECT_PORT}/callback`;

/**
 * Minimum scopes:
 * - user-read-playback-state / user-read-currently-playing → track, progress, device.
 * - user-modify-playback-state → play/pause, skip, seek, volume (Spotify Premium only).
 */
export const SCOPES = [
  "user-read-playback-state",
  "user-read-currently-playing",
  "user-modify-playback-state",
].join(" ");

export const ENV_CLIENT_ID = (import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined)?.trim() || "";

export const isValidClientId = (id: string) => /^[0-9a-f]{32}$/i.test(id.trim());
