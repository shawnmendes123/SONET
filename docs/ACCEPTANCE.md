# Acceptance status

Each item shows how it was verified while SONET was built. "Live" means against real Spotify/LRCLIB servers. The build workspace could not reach those, so live checks are listed as **your first-run checks**.

| Criterion | Status | How it was verified |
| --- | --- | --- |
| Launches as a desktop application | ✅ | Built with `tauri build` (Linux .deb); the native binary launched and rendered onboarding in a virtual display. Windows: build via `npm run tauri build` or the included GitHub Actions workflow. |
| Distinctive visual identity | ✅ | SONET wordmark (disc O), app icon, five themes, custom chrome; reviewed via screenshots. |
| User can authenticate with Spotify | ⚠️ First-run check | PKCE + loopback implemented; Rust listener unit-tested (valid code, forged state rejected, error surfaced). Needs your Client ID to test against Spotify. |
| Detects currently playing track | ⚠️ First-run check | `GET /me/player` client with zod-validated schema; end-to-end UI verified with the dev demo feed. |
| Album artwork & metadata | ✅ / ⚠️ | Rendering and colour extraction verified; live Spotify CDN fetch is a first-run check. |
| Synced lyrics when available | ✅ / ⚠️ | LRC parser (8 tests), match validation (6 tests), provider pipeline verified with demo data; live LRCLIB is a first-run check. |
| Lyrics follow actual playback position | ✅ | PlaybackClock tests: free-run, pause freeze, seek snap, latency compensation, never-backwards drift blending, user offset. |
| Pause / resume | ✅ | Clock tests + optimistic UI; no unboxing replay on pause. |
| Track changes trigger the transition | ✅ | Verified in demo: initial, change and cached variants. |
| CD unboxing animation | ✅ | Frame-by-frame screenshots of all five stages and four themes; skip, hold-for-lyrics, reduced motion, rapid-change restart. |
| Dynamic album colours | ✅ | Palette extraction + 2.4 s cross-fade verified across covers. |
| Ambient mode | ✅ | Verified (full screen, size controls, Esc). |
| Missing lyrics handled | ✅ | "Lyrics unavailable" state with artwork; strict matching rejects wrong songs (tests). |
| Settings persist | ✅ | Zustand persist to local storage; themes loaded from storage on restart in tests. |
| Credentials stored securely | ✅ / ⚠️ | Refresh token → OS keychain via `keyring` (Windows Credential Manager); access token memory-only. Keychain round-trip on Windows is a first-run check. |
| Handles network failures | ✅ | Poller: offline back-off, 429 Retry-After, auto-recovery on `online`; lyrics errors offer retry. |
| Builds and installs locally | ✅ | `tauri build` produced an installable package; Windows installers via the same command or CI. |

## Your first-run checklist (10 minutes)

1. Sign in, then play a song on your phone. SONET should follow within about 1.5 s.
2. Skip tracks quickly three times. The unboxing should restart cleanly each time.
3. Pause and play from your phone. The lyrics freeze and resume with no replay.
4. Seek in Spotify. The lyrics jump to the right line.
5. Play a niche song. You should see *Lyrics unavailable*, never another song's words.
6. Turn off Wi-Fi for 10 s. The status shows *Offline — reconnecting*, then it recovers by itself.
7. Restart SONET. You should still be signed in (keychain) with your settings kept.
