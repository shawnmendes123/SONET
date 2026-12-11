# SONET — Technical feasibility (December 2026)

Researched before implementation. Spotify's rules change often, so re-check the linked pages before shipping.

## Spotify Web API

| Capability | Status | Notes |
| --- | --- | --- |
| OAuth 2.0 Authorization Code **with PKCE** | ✅ Supported | Recommended for desktop/native apps. No client secret is needed or shipped. |
| Loopback redirect `http://127.0.0.1:<port>/callback` | ✅ Supported | `localhost` is **not** allowed; the explicit IP is required. HTTP is allowed only for loopback. With PKCE, any port is accepted if the path matches a registered loopback URI. |
| Currently playing track, progress, play state, device | ✅ `GET /me/player` | Scopes `user-read-playback-state`, `user-read-currently-playing`. |
| Album artwork, duration, artists | ✅ Included in the track object | |
| Play / pause / next / previous / seek / volume / shuffle / repeat | ✅ Player endpoints still available | Needs `user-modify-playback-state` and **Spotify Premium**. Volume also depends on the device (`supports_volume`). |
| Lyrics from Spotify | ❌ Not available | Spotify's lyrics are not part of the public Web API. SONET uses LRCLIB. |
| Audio / DRM | ❌ Out of scope | SONET never touches audio. |
| `User.product` (Premium flag) | ❌ Removed (Feb 2026) | SONET detects Premium-only failures (`403 PREMIUM_REQUIRED`) at first use and disables controls gracefully. |

### Development Mode (since Feb/Mar 2026)

- Development Mode **requires the app owner to have Spotify Premium**.
- Each Client ID is limited to **5 authorised users**, added under *User Management*.
- Each developer is limited to **one** Development Mode Client ID.
- Wider distribution needs Spotify's Extended Quota review.

**Consequence:** SONET works today for you and up to four friends you add in the dashboard. A public release needs an Extended Quota application to Spotify.

## LRCLIB

- Free, open, no API key. `GET /api/get` (exact signature: track, artist, album, duration ±2 s) and `GET /api/search`.
- Returns `syncedLyrics` (line-level LRC), `plainLyrics` and an `instrumental` flag.
- Word-level timing is **not** generally provided. SONET parses Enhanced LRC word stamps when present, and otherwise uses line-level sync. It never fabricates word timing.
- Clients should identify themselves (`Lrclib-Client` / `User-Agent` header). SONET does.

## Tauri 2

- WebView2 on Windows (preinstalled on Windows 10/11), WebKitGTK on Linux, WKWebView on macOS.
- Secure storage: the Rust `keyring` crate (Windows Credential Manager, macOS Keychain, Secret Service on Linux).
- HTTP from Rust via `tauri-plugin-http`. This avoids CORS, and capabilities scope it to the four hosts SONET needs.
- Tray, autostart, single-instance and opener plugins cover tray, launch on startup and browser sign-in.

## What can't be done

- Showing Spotify's own lyrics, or word-synced lyrics for most songs.
- Controlling playback for free Spotify accounts. SONET still works for them as a read-only lyrics companion.
- Shipping to the public without Spotify's Extended Quota approval.

## Sources

- [Update on Developer Access and Platform Security (Spotify, 2026-02-06)](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security)
- [February 2026 Web API Dev Mode Changes — Migration Guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide)
- [Redirect URIs](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri)
- [Authorization Code with PKCE Flow](https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow)
- [LRCLIB](https://lrclib.net)
- [Tauri 2](https://v2.tauri.app)
