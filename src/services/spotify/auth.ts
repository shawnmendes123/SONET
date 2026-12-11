/**
 * Spotify OAuth 2.0 — Authorization Code with PKCE.
 *
 * - No client secret exists anywhere in SONET.
 * - The refresh token lives in the OS keychain (Rust `keyring`); the access
 *   token lives only in memory and is never logged.
 * - Spotify rotates refresh tokens under PKCE; every refresh persists the new one.
 */
import { z } from "zod";
import { cancelOAuth, httpFetch, listenForOAuth, openExternal, secureStore } from "../platform";
import { REDIRECT_PORT, REDIRECT_URI, SCOPES } from "./config";
import { challengeFor, randomString } from "./pkce";
import { AuthRequiredError, NetworkError } from "./errors";

const REFRESH_KEY = "spotify_refresh_token";
const TOKEN_URL = "https://accounts.spotify.com/api/token";

const TokenSchema = z.object({
  access_token: z.string().min(10),
  token_type: z.string(),
  expires_in: z.number().positive(),
  refresh_token: z.string().optional(),
  scope: z.string().optional(),
});

let clientId = "";
let access: { token: string; expiresAt: number } | null = null;
let refreshing: Promise<string> | null = null;

export function configureClient(id: string) {
  clientId = id.trim();
}

export async function hasStoredSession() {
  try {
    return !!(await secureStore.get(REFRESH_KEY));
  } catch {
    return false;
  }
}

async function tokenRequest(params: Record<string, string>) {
  let res: Response;
  try {
    res = await httpFetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params).toString(),
    });
  } catch {
    throw new NetworkError();
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = (json as { error?: string }).error ?? `HTTP ${res.status}`;
    if (err === "invalid_grant" || err === "invalid_client") throw new AuthRequiredError(err);
    throw new Error(`Spotify sign-in failed: ${err}`);
  }
  return TokenSchema.parse(json);
}

async function accept(t: z.infer<typeof TokenSchema>) {
  access = { token: t.access_token, expiresAt: Date.now() + t.expires_in * 1000 };
  if (t.refresh_token) {
    try {
      await secureStore.set(REFRESH_KEY, t.refresh_token);
    } catch (e) {
      // Keychain unavailable: the session still works until the app closes.
      console.warn("SONET: secure storage unavailable; session will not persist.", (e as Error).name);
    }
  }
}

/** Full interactive sign-in. Opens the system browser and waits for the loopback callback. */
export async function login(): Promise<void> {
  if (!clientId) throw new Error("Add your Spotify Client ID first.");
  const verifier = randomString(64);
  const state = randomString(16);
  const challenge = await challengeFor(verifier);

  const url = new URL("https://accounts.spotify.com/authorize");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    scope: SCOPES,
    redirect_uri: REDIRECT_URI,
    state,
    code_challenge_method: "S256",
    code_challenge: challenge,
  }).toString();

  const waiting = listenForOAuth(REDIRECT_PORT, state);
  try {
    await openExternal(url.toString());
  } catch (e) {
    cancelOAuth();
    waiting.catch(() => {});
    throw new Error(`Couldn't open your browser for Spotify sign-in (${(e as Error).message ?? e}).`);
  }
  const code = await waiting;

  await accept(
    await tokenRequest({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      code_verifier: verifier,
    })
  );
}

export function cancelLogin() {
  cancelOAuth();
}

async function doRefresh(): Promise<string> {
  const refresh = await secureStore.get(REFRESH_KEY).catch(() => null);
  if (!refresh || !clientId) throw new AuthRequiredError();
  await accept(await tokenRequest({ grant_type: "refresh_token", refresh_token: refresh, client_id: clientId }));
  return access!.token;
}

/** Valid access token, refreshing (single-flight) when within 60s of expiry. */
export async function getAccessToken(force = false): Promise<string> {
  if (!force && access && Date.now() < access.expiresAt - 60_000) return access.token;
  refreshing ??= doRefresh().finally(() => (refreshing = null));
  return refreshing;
}

export async function logout() {
  access = null;
  await secureStore.delete(REFRESH_KEY).catch(() => {});
}
