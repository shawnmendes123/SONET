# SONET

**Music, Made Visible.**

SONET is a desktop lyrics companion for Spotify. It follows whatever you're playing on any device. Every new song opens with a CD jewel-case unboxing, then time-synced lyrics take over, lit by the colours of the album art.

Built with Tauri 2 (Rust), React 19, TypeScript, Vite, Tailwind CSS 4, GSAP, Motion and Zustand.

---

## Two ways to listen

| | **This computer** (default, Windows & macOS) | **Spotify account** |
| --- | --- | --- |
| Setup | None: no login | Spotify Premium + a free developer "app key" (guided, about 5 min) |
| Follows | Windows: any player in the media controls (Spotify, Apple Music, YouTube Music in a browser, VLC…). macOS: the Spotify and Music apps, after you allow it once | Spotify on any device: phone, speakers, web |
| Song-change detection | About 1 s (reads Windows' media session every 300 ms) | 1–3 s (Spotify's servers lag a little) |
| Controls | Play/pause, next, previous, seek (where the player allows) | Everything, including volume, shuffle and repeat |
| User limit | None | 5 users per Spotify app in Development Mode |

Switch any time in **Settings → Listening**.

## New in 1.1

- **Lyric cards.** Pick 1–4 lines (`Ctrl/⌘+S`, the share button, or right-click any line) and save a Story, Post or Square image in the album's colours, with the cover and song. Romanised/translated lines can be included.
- **Floating lyrics** (`Ctrl/⌘+Shift+L`). A see-through bar above all windows showing the current line. Locked, clicks pass through it; unlock from the tray menu or Settings to move and resize it.
- **Live wallpaper** (Windows). The album-lit room, a clock and the lyrics sit behind your desktop icons.
- **Party mode** (`Ctrl/⌘+Shift+P`). Huge current line with the next one waiting, for a TV or projector.
- **Click a line to jump** the song to it (where the player allows seeking).
- **Romanised lyrics**, on-device: Hindi, Punjabi, Korean, Japanese kana, Russian and Greek in Latin letters, under each line or instead of it.
- **Translations** under each line: MyMemory (free, a few songs a day) or your own free DeepL key (kept in the OS keychain). Off by default.
- **Your SONET.** Private listening history on this computer: weekly, monthly and all-time recaps with top songs and artists, and a shareable recap image.
- **Share a timing fix.** After nudging a song's timing until it's exact, send the corrected lyrics to LRCLIB so everyone gets them (with a confirmation step).
- **Discord.** "Listening to SONET" with the song and, optionally, the current lyric.
- **Unboxing styles.** CD, vinyl, cassette or a minimal fade.
- **No-login mode on macOS** through Spotify's and Music's AppleScript interface.
- **Automatic updates.** Installed copies check GitHub Releases for a signed new version and ask before installing.

## Features

- **CD unboxing (signature).** A real CSS-3D jewel case arrives, its acrylic lid swings open on the hinge, and the disc lifts off the spindle, slides toward you and spins. Its iridescence is lit by the current theme. The disc then recedes as the lyrics emerge.
  - There are three variants: the first song (full), song changes, and cached songs (about twice as fast).
  - If the lyrics aren't ready yet, the disc keeps spinning ("Preparing your lyrics…"). If they're already loaded, nothing waits.
  - Click, `Esc` or `Enter` skips it. It can be disabled in Settings and respects reduced motion.
  - It never replays on pause/resume, theme changes or seeks. Rapid track changes restart it cleanly.
- **Synced lyrics.** The active line sits in the centre, with neighbouring lines above and below; how many depends on window height. Lines move on spring physics with a short cascade.
  - Word-level highlighting is used only when the provider supplies genuine word timestamps.
  - You can browse with the wheel or touch, and auto-follow resumes after a few seconds.
- **Sync engine.** Spotify is polled every 1.5 s. Network latency is compensated (half the round trip), small drift is eased in without ever running backwards, and seeks snap. The active lyric always comes from the real playback position.
- **Album-derived light.** Colours are extracted from the artwork and blended into the theme's light. Four slow, blurred light fields cross-fade between songs over 2.4 s.
- **Five themes:** Sunset, Purple Sky, Aurora, Dark and Light.
- **Ambient mode** (`Ctrl/⌘+Shift+F`). Full-screen lyrics in a dark room, with adjustable lyric size. `Esc` exits.
- **Mini-player** (`Ctrl/⌘+M`). The window morphs into a compact floating bar: artwork, title, the current lyric line and controls. It is always on top (optional) and resizable.
- **Playback controls** (Spotify Premium): play/pause, previous/next, seek, volume, shuffle and repeat, with optimistic UI and graceful fallback.
- **Settings**, persisted locally: appearance, animation, lyrics (sync offset, auto-fetch, provider), Spotify (status, account, reconnect, disconnect) and application (launch on startup, minimise to tray, mini-player, rebindable shortcuts).
- **Error handling.** Expired tokens refresh automatically and revoked sessions return you to sign-in. It also handles rate limits (Retry-After), offline recovery, the no-device and nothing-playing states, ads, podcasts, missing artwork, missing lyrics and provider downtime.

---

## 1. Create your Spotify app (5 minutes)

1. Go to <https://developer.spotify.com/dashboard> and click **Create app**.
2. Fill in a name (e.g. *SONET*) and a description.
3. **Redirect URI:** add exactly
   ```
   http://127.0.0.1:43821/callback
   ```
   (Spotify rejects `localhost`; the explicit IP is required.)
4. Under *Which API/SDKs are you planning to use?* tick **Web API**, then save.
5. Open **Settings**, copy the **Client ID** and keep it handy. You won't need a client secret.
6. Open **User Management** and add the email of every Spotify account that will use SONET (up to 5).

> Since March 2026, Spotify Development Mode apps require the owner to have **Spotify Premium**, and allow at most 5 users. See `docs/FEASIBILITY.md`.

## 2. Run it (Windows)

**Quickest:** unzip SONET, then double-click `setup.bat`. It installs Node.js, Rust and the C++ build tools if they're missing, then launches SONET.

Or do it by hand:

Prerequisites (one time):
- [Node.js 22 LTS](https://nodejs.org)
- [Rust](https://rustup.rs) (installs with the MSVC toolchain; accept the Visual Studio Build Tools prompt with the *Desktop development with C++* workload)
- WebView2 is already on Windows 10/11.

```powershell
git clone https://github.com/<you>/sonet.git
cd sonet
npm install
copy .env.example .env      # optional: put your Client ID in VITE_SPOTIFY_CLIENT_ID
npm run tauri dev           # launches the desktop app with hot reload
```

If you leave `.env` empty, SONET asks for the Client ID during onboarding and stores it locally.

### Production build and installer

```powershell
npm run tauri build
```

The installers land in `src-tauri\target\release\bundle\`:
- `nsis\SONET_1.0.0_x64-setup.exe`: the recommended per-user installer
- `msi\SONET_1.0.0_x64_en-US.msi`

### Build installers on GitHub instead

Push the repo to GitHub, then either push a tag (`git tag v1.0.0 && git push --tags`) or run **Actions → Build SONET → Run workflow**. Windows, macOS and Linux installers appear as artifacts and on a draft release. Optionally add a repository secret `SPOTIFY_CLIENT_ID` to bake it in.

### macOS / Linux

The same commands work. On Linux you need these packages first: `libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev`.

---

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_SPOTIFY_CLIENT_ID` | No | Your Spotify Client ID, baked in at build time. If empty, it is entered during onboarding. |

There are no secrets. PKCE means the Client ID is the only credential the app carries, and Client IDs are public by design.

---

## Keyboard shortcuts

| Action | Default |
| --- | --- |
| Play / pause | `Space` |
| Previous lyric (restart line on first press) / seek back | `←` |
| Next lyric / seek forward | `→` |
| Ambient mode | `Ctrl/⌘ + Shift + F` |
| Mini-player | `Ctrl/⌘ + M` |
| Settings | `Ctrl/⌘ + ,` |
| Exit ambient mode, close settings, skip unboxing | `Esc` |

All shortcuts except `Esc` can be rebound in **Settings → Application**. Shortcuts never fire inside text fields.

`←`/`→` jump between lyric lines when synced lyrics exist; otherwise they seek ±5 s. Seeking requires Premium.

---

## Privacy: what leaves your computer

| Destination | What is sent | Why |
| --- | --- | --- |
| `accounts.spotify.com` | Client ID, PKCE challenge/verifier, authorization code, refresh token | Sign-in and token refresh |
| `api.spotify.com` | Your access token | Read playback state; send controls you press |
| `lrclib.net` | Song title, artist, album, duration; corrected lyrics only if you press "Share fix" | Find synced lyrics; publish a timing fix you chose to share |
| `api.mymemory.translated.net` / `api-free.deepl.com` | Lyric lines (only when Translate is on) | Translations |
| Discord desktop app (local socket) | Song, artist and current lyric (only when enabled) | Your Discord status |
| `github.com` | Version check | Automatic updates |
| `i.scdn.co` (Spotify CDN) | Image request | Album artwork for display and colour extraction |

- The **refresh token** is stored in the OS keychain (Windows Credential Manager). The access token stays in memory only. Tokens are never logged.
- Preferences and a lyrics cache live in the app's local storage and IndexedDB on your machine.
- No analytics, no telemetry, no accounts and no servers of our own.
- **Settings → Spotify → Disconnect** deletes the keychain entry.

---

## Architecture

```
src/
  app/            App shell, controller (the only place services meet state), window modes
  components/
    branding/     SONET wordmark (disc "O")
    cd/           JewelCase, Disc, Unboxing overlay
    lyrics/       LyricsView (springs, word fill), LyricsStage (states)
    player/       PlayerBar, Progress
    ambient/      Atmospheric light, grain
    navigation/   Custom title bar + window controls
    onboarding/   Three-step welcome and Spotify connection
    settings/     Settings dialog + controls
    mini/         Mini-player
  animations/     GSAP unboxing timeline
  hooks/          Appearance (theme → CSS vars), shortcuts
  services/
    spotify/      PKCE auth, API client, schemas (zod), errors, poller
    lyrics/       Provider interface, LRCLIB provider, LRC parser, match validation, cache
    synchronization/  PlaybackClock (latency + drift reconciliation)
    artwork/      Palette extraction
    platform/     Tauri bridge (HTTP, keychain, OAuth loopback, window, tray, autostart)
  stores/         Zustand: settings (persisted), app state
  styles/         Tokens (5 themes), base, CD, experience
  dev/            Demo feed for UI work (dev builds only)
src-tauri/
  src/lib.rs      Tray, close-to-tray, plugins, startup reveal
  src/oauth.rs    127.0.0.1 loopback receiver with state verification
  src/secure.rs   Keychain commands (allow-listed keys)
  capabilities/   Window + HTTP scope (Spotify, LRCLIB, Spotify CDN only)
```

### Adding a lyrics provider

Implement `LyricsProvider` (`src/services/lyrics/provider.ts`) and register it in `PROVIDERS` (`engine.ts`). It must return `null` rather than a guess, honour the `AbortSignal`, and respect the provider's terms. It then appears in **Settings → Lyrics**. Remember to add its host to `src-tauri/capabilities/default.json`.

---

## Development

```bash
npm run dev           # browser-only UI at http://127.0.0.1:1420
                      # add ?demo for a fake playback feed with original placeholder songs
npm test              # unit tests: LRC parser, match validation, sync clock
npm run typecheck
npm run tauri dev     # the real desktop app
```

The demo feed is excluded from production builds.

---

## Known limitations

- **Spotify Development Mode:** the owner must have Premium, and at most 5 listed users can sign in. A public release needs Spotify's Extended Quota.
- **Playback controls** require Premium. Volume also depends on the device (some speakers and phones don't expose it).
- **Word-level highlighting** appears only when LRCLIB has Enhanced LRC for a song, which is rare. Everything else is line-synced.
- **Lyrics coverage** depends on LRCLIB's community database. SONET rejects uncertain matches by design and shows *Lyrics unavailable*.
- Polling means play/pause changes made **in Spotify** take up to about 1.5 s to show up. Changes made in SONET are immediate.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| "INVALID_CLIENT: Invalid redirect URI" | The dashboard must contain exactly `http://127.0.0.1:43821/callback`. |
| "Could not open the sign-in callback on port 43821" | Another app is using the port. Close it and try again. |
| Sign-in works but nothing appears | Make sure your account is listed under *User Management* and something is playing. |
| "Playback controls need Spotify Premium" | Expected on free accounts. Lyrics still work. |
| Lyrics a little early or late | **Settings → Lyrics → Sync adjustment** (±50 ms steps). |
