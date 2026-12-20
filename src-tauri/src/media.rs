//! "This PC" listening mode.
//!
//! Reads what is playing from Windows' Global System Media Transport Controls
//! (the media flyout you see when pressing a volume key). Any player that
//! reports to Windows works: the Spotify desktop app, Apple Music, YouTube Music
//! in Chrome/Edge, VLC… No login, no Spotify developer app, no user cap.

use serde::Serialize;

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct MediaSnapshot {
    /// App reporting the media, e.g. "Spotify.exe".
    pub source_app: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub playing: bool,
    /// Timeline as reported by the player. `None` if the player doesn't publish one.
    pub position_ms: Option<i64>,
    pub duration_ms: Option<i64>,
    /// Unix ms at which `position_ms` was true (lets the UI extrapolate precisely).
    pub position_at_ms: Option<i64>,
    pub can_play_pause: bool,
    pub can_next: bool,
    pub can_previous: bool,
    pub can_seek: bool,
    /// data: URL of the artwork, only when requested.
    pub artwork: Option<String>,
}

#[tauri::command]
pub fn media_supported() -> bool {
    cfg!(any(windows, target_os = "macos"))
}

/// Threads still stuck inside a system call that never returned.
static STUCK: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);

/// Runs `f` on its own thread and gives up after `ms`. Windows' media APIs
/// occasionally never complete (often the cover-art stream during a track
/// change); without a limit SONET would wait forever and stop following songs.
fn with_timeout<T: Send + 'static>(ms: u64, f: impl FnOnce() -> T + Send + 'static) -> Option<T> {
    use std::sync::atomic::Ordering;
    if STUCK.load(Ordering::Relaxed) > 6 {
        return None;
    }
    let (tx, rx) = std::sync::mpsc::channel();
    STUCK.fetch_add(1, Ordering::Relaxed);
    let spawned = std::thread::Builder::new().name("sonet-media".into()).spawn(move || {
        let out = f();
        STUCK.fetch_sub(1, Ordering::Relaxed);
        let _ = tx.send(out);
    });
    if spawned.is_err() {
        STUCK.fetch_sub(1, Ordering::Relaxed);
        return None;
    }
    rx.recv_timeout(std::time::Duration::from_millis(ms)).ok()
}

#[tauri::command]
pub async fn media_snapshot(with_artwork: bool) -> Result<Option<MediaSnapshot>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        // Song details first, fast; cover art separately so a slow image never blocks the song.
        let base = with_timeout(1500, || imp::snapshot(false))
            .ok_or_else(|| "The media session didn't answer in time.".to_string())??;
        if !with_artwork {
            return Ok(base);
        }
        match with_timeout(1200, || imp::snapshot(true)) {
            Some(Ok(Some(full))) if base.as_ref().map(|b| b.title == full.title && b.artist == full.artist).unwrap_or(false) => Ok(Some(full)),
            _ => Ok(base),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn media_control(action: String, position_ms: Option<i64>) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_timeout(3000, move || imp::control(&action, position_ms)).ok_or_else(|| "The player didn't respond.".to_string())?
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(windows)]
mod imp {
    use super::MediaSnapshot;
    use base64::Engine;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session,
        GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    };
    use windows::Storage::Streams::DataReader;

    /// 100-ns ticks between 1601-01-01 and 1970-01-01.
    const EPOCH_DIFF_TICKS: i64 = 116_444_736_000_000_000;

    fn err(e: windows::core::Error) -> String {
        e.message().to_string()
    }

    /// Waits for a WinRT async call, but never forever: past `ms` the call is
    /// cancelled. Players sometimes leave these hanging (cover art during a
    /// track change, a frozen browser tab), and a blocked `.join()` used to
    /// leave a thread stuck for good.
    macro_rules! wait {
        ($op:expr, $ms:expr) => {{
            let op = $op.map_err(err)?;
            let deadline = std::time::Instant::now() + std::time::Duration::from_millis($ms);
            loop {
                // AsyncStatus: 0 started, 1 completed, 2 cancelled, 3 error.
                let st = op.Status().map_err(err)?.0;
                if st != 0 {
                    break op.GetResults().map_err(err);
                }
                if std::time::Instant::now() >= deadline {
                    let _ = op.Cancel();
                    break Err("Windows' media session didn't answer in time.".to_string());
                }
                std::thread::sleep(std::time::Duration::from_millis(4));
            }
        }};
    }

    /// Prefer whatever is actually playing; then Spotify; then Windows' "current" session.
    fn pick_session() -> Result<Option<Session>, String> {
        let mgr = wait!(Manager::RequestAsync(), 1000)?;
        let sessions = mgr.GetSessions().map_err(err)?;
        let n = sessions.Size().map_err(err)?;
        let mut spotify = None;
        for i in 0..n {
            let s = sessions.GetAt(i).map_err(err)?;
            let playing = s
                .GetPlaybackInfo()
                .and_then(|p| p.PlaybackStatus())
                .map(|st| st == Status::Playing)
                .unwrap_or(false);
            let app = s.SourceAppUserModelId().map(|h| h.to_string()).unwrap_or_default();
            let is_spotify = app.to_lowercase().contains("spotify");
            if playing && is_spotify {
                return Ok(Some(s));
            }
            if playing && spotify.is_none() {
                spotify = Some(s.clone());
            }
            if is_spotify && spotify.is_none() {
                spotify = Some(s);
            }
        }
        if spotify.is_some() {
            return Ok(spotify);
        }
        Ok(mgr.GetCurrentSession().ok())
    }

    fn artwork(props: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionMediaProperties) -> Option<String> {
        let thumb = props.Thumbnail().ok()?;
        let stream = (|| -> Result<_, String> { wait!(thumb.OpenReadAsync(), 700) })().ok()?;
        let size = stream.Size().ok()? as u32;
        if size == 0 || size > 8 * 1024 * 1024 {
            return None;
        }
        let mime = stream.ContentType().map(|h| h.to_string()).unwrap_or_default();
        let reader = DataReader::CreateDataReader(&stream).ok()?;
        (|| -> Result<_, String> { wait!(reader.LoadAsync(size), 700) })().ok()?;
        let mut buf = vec![0u8; size as usize];
        reader.ReadBytes(&mut buf).ok()?;
        let mime = if mime.starts_with("image/") { mime } else { "image/png".into() };
        Some(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(buf)))
    }

    pub fn snapshot(with_artwork: bool) -> Result<Option<MediaSnapshot>, String> {
        let Some(session) = pick_session()? else { return Ok(None) };
        let props = wait!(session.TryGetMediaPropertiesAsync(), 1000)?;
        let title = props.Title().map(|h| h.to_string()).unwrap_or_default();
        if title.trim().is_empty() {
            return Ok(None);
        }
        let info = session.GetPlaybackInfo().map_err(err)?;
        let playing = info.PlaybackStatus().map(|s| s == Status::Playing).unwrap_or(false);
        let controls = info.Controls().ok();
        let flag = |f: fn(&windows::Media::Control::GlobalSystemMediaTransportControlsSessionPlaybackControls) -> windows::core::Result<bool>| {
            controls.as_ref().and_then(|c| f(c).ok()).unwrap_or(false)
        };

        let (mut position_ms, mut duration_ms, mut position_at_ms) = (None, None, None);
        if let Ok(tl) = session.GetTimelineProperties() {
            let end = tl.EndTime().map(|t| t.Duration).unwrap_or(0);
            let start = tl.StartTime().map(|t| t.Duration).unwrap_or(0);
            if end > start {
                duration_ms = Some((end - start) / 10_000);
                position_ms = tl.Position().ok().map(|p| (p.Duration - start) / 10_000);
                position_at_ms = tl
                    .LastUpdatedTime()
                    .ok()
                    .map(|d| (d.UniversalTime - EPOCH_DIFF_TICKS) / 10_000)
                    .filter(|ms| *ms > 0);
            }
        }

        Ok(Some(MediaSnapshot {
            source_app: session.SourceAppUserModelId().map(|h| h.to_string()).unwrap_or_default(),
            title,
            artist: props.Artist().map(|h| h.to_string()).unwrap_or_default(),
            album: props.AlbumTitle().map(|h| h.to_string()).unwrap_or_default(),
            playing,
            position_ms,
            duration_ms,
            position_at_ms,
            can_play_pause: flag(|c| c.IsPlayPauseToggleEnabled()),
            can_next: flag(|c| c.IsNextEnabled()),
            can_previous: flag(|c| c.IsPreviousEnabled()),
            can_seek: flag(|c| c.IsPlaybackPositionEnabled()),
            artwork: if with_artwork { artwork(&props) } else { None },
        }))
    }

    pub fn control(action: &str, position_ms: Option<i64>) -> Result<bool, String> {
        let Some(s) = pick_session()? else { return Ok(false) };
        let op = match action {
            "toggle" => s.TryTogglePlayPauseAsync(),
            "play" => s.TryPlayAsync(),
            "pause" => s.TryPauseAsync(),
            "next" => s.TrySkipNextAsync(),
            "previous" => s.TrySkipPreviousAsync(),
            "seek" => s.TryChangePlaybackPositionAsync(position_ms.unwrap_or(0).max(0) * 10_000),
            _ => return Err(format!("unknown action {action}")),
        };
        wait!(op, 2500)
    }
}

#[cfg(target_os = "macos")]
mod imp {
    //! macOS: ask the Spotify and Music apps directly through AppleScript, their
    //! official scripting interface. macOS asks the user once for permission
    //! ("SONET wants to control Spotify").

    use super::MediaSnapshot;
    use std::process::Command;
    use std::sync::Mutex;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[derive(Clone, Copy, PartialEq, Debug)]
    enum App {
        Spotify,
        Music,
    }
    impl App {
        fn name(self) -> &'static str {
            match self {
                App::Spotify => "Spotify",
                App::Music => "Music",
            }
        }
        fn label(self) -> &'static str {
            match self {
                App::Spotify => "Spotify",
                App::Music => "Apple Music",
            }
        }
    }

    static LAST: Mutex<Option<App>> = Mutex::new(None);

    fn running(app: App) -> bool {
        Command::new("/usr/bin/pgrep")
            .args(["-x", app.name()])
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false)
    }

    fn osascript(script: &str) -> Result<String, String> {
        let out = Command::new("/usr/bin/osascript")
            .args(["-e", script])
            .output()
            .map_err(|e| e.to_string())?;
        if !out.status.success() {
            let err = String::from_utf8_lossy(&out.stderr);
            if err.contains("-1743") || err.contains("Not authorized") {
                return Err("Automation permission needed: allow SONET in System Settings → Privacy & Security → Automation.".into());
            }
            return Err(err.trim().to_string());
        }
        Ok(String::from_utf8_lossy(&out.stdout).trim_end_matches(['\n', '\r']).to_string())
    }

    fn info_script(app: App) -> String {
        let duration = match app {
            App::Spotify => "((duration of t) as string)",
            App::Music => "((round ((duration of t) * 1000)) as string)",
        };
        let art = match app {
            App::Spotify => "(artwork url of t)",
            App::Music => "\"\"",
        };
        format!(
            r#"tell application "{name}"
set st to (player state as string)
if st is "stopped" then return ""
set t to current track
set d to character id 31
return st & d & (name of t) & d & (artist of t) & d & (album of t) & d & {duration} & d & ((player position) as string) & d & {art}
end tell"#,
            name = app.name()
        )
    }

    struct Info {
        playing: bool,
        title: String,
        artist: String,
        album: String,
        duration_ms: Option<i64>,
        position_ms: Option<i64>,
        art: Option<String>,
    }

    fn num(s: &str) -> Option<f64> {
        s.trim().replace(',', ".").parse::<f64>().ok()
    }

    fn parse(raw: &str) -> Option<Info> {
        let f: Vec<&str> = raw.split('\u{1f}').collect();
        if f.len() < 7 || f[1].is_empty() {
            return None;
        }
        Some(Info {
            playing: f[0].trim() == "playing",
            title: f[1].to_string(),
            artist: f[2].to_string(),
            album: f[3].to_string(),
            duration_ms: num(f[4]).map(|v| v as i64).filter(|v| *v > 0),
            position_ms: num(f[5]).map(|v| (v * 1000.0) as i64),
            art: Some(f[6].trim().to_string()).filter(|a| a.starts_with("https://")),
        })
    }

    fn read(app: App) -> Result<Option<Info>, String> {
        if !running(app) {
            return Ok(None);
        }
        Ok(parse(&osascript(&info_script(app))?))
    }

    /// Artwork from the Music app comes back as `«data PNGf89504E47…»`.
    fn music_artwork() -> Option<String> {
        use base64::Engine;
        let raw = osascript(r#"tell application "Music" to get raw data of artwork 1 of current track"#).ok()?;
        let start = raw.find("«data ")? + "«data ".len() + 4;
        let end = raw[start..].find('»')? + start;
        let bytes = hex::decode(&raw[start..end]).ok()?;
        let mime = if bytes.starts_with(&[0x89, b'P', b'N', b'G']) { "image/png" } else { "image/jpeg" };
        Some(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
    }

    pub fn snapshot(with_artwork: bool) -> Result<Option<MediaSnapshot>, String> {
        let spotify = read(App::Spotify)?;
        let music = read(App::Music)?;
        // Prefer whichever is playing; then Spotify.
        let pick = match (&spotify, &music) {
            (Some(s), Some(m)) if !s.playing && m.playing => Some((App::Music, music)),
            (Some(_), _) => Some((App::Spotify, spotify)),
            (None, Some(_)) => Some((App::Music, music)),
            _ => None,
        };
        let Some((app, Some(info))) = pick else {
            *LAST.lock().unwrap() = None;
            return Ok(None);
        };
        *LAST.lock().unwrap() = Some(app);
        let now = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0);
        let artwork = match app {
            App::Spotify => info.art.clone(),
            App::Music if with_artwork => music_artwork(),
            App::Music => None,
        };
        Ok(Some(MediaSnapshot {
            source_app: app.label().into(),
            title: info.title,
            artist: info.artist,
            album: info.album,
            playing: info.playing,
            position_ms: info.position_ms,
            duration_ms: info.duration_ms,
            position_at_ms: info.position_ms.map(|_| now),
            can_play_pause: true,
            can_next: true,
            can_previous: true,
            can_seek: true,
            artwork,
        }))
    }

    pub fn control(action: &str, position_ms: Option<i64>) -> Result<bool, String> {
        let app = LAST.lock().unwrap().unwrap_or(App::Spotify);
        let verb = match action {
            "toggle" => "playpause".to_string(),
            "play" => "play".to_string(),
            "pause" => "pause".to_string(),
            "next" => "next track".to_string(),
            "previous" => "previous track".to_string(),
            "seek" => format!("set player position to {:.2}", position_ms.unwrap_or(0).max(0) as f64 / 1000.0),
            _ => return Err(format!("unknown action {action}")),
        };
        osascript(&format!(r#"tell application "{}" to {}"#, app.name(), verb))?;
        Ok(true)
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn parses_spotify_line() {
            let raw = "playing\u{1f}Love Me Not\u{1f}Ravyn Lenae\u{1f}Bird's Eye\u{1f}213000\u{1f}12,5\u{1f}https://i.scdn.co/image/x";
            let i = parse(raw).unwrap();
            assert!(i.playing);
            assert_eq!(i.duration_ms, Some(213000));
            assert_eq!(i.position_ms, Some(12500));
            assert_eq!(i.art.as_deref(), Some("https://i.scdn.co/image/x"));
        }
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
mod imp {
    use super::MediaSnapshot;
    pub fn snapshot(_with_artwork: bool) -> Result<Option<MediaSnapshot>, String> {
        Err("No-login mode is available on Windows and macOS.".into())
    }
    pub fn control(_action: &str, _position_ms: Option<i64>) -> Result<bool, String> {
        Err("No-login mode is available on Windows and macOS.".into())
    }
}

#[cfg(test)]
mod timeout_tests {
    use super::with_timeout;

    #[test]
    fn returns_fast_results() {
        assert_eq!(with_timeout(500, || 7), Some(7));
    }

    #[test]
    fn gives_up_on_stuck_calls() {
        let t = std::time::Instant::now();
        let r = with_timeout(150, || {
            std::thread::sleep(std::time::Duration::from_secs(2));
            1
        });
        assert_eq!(r, None);
        assert!(t.elapsed() < std::time::Duration::from_millis(800));
    }
}
