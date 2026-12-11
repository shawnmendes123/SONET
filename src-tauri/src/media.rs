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
    cfg!(windows)
}

#[tauri::command]
pub async fn media_snapshot(with_artwork: bool) -> Result<Option<MediaSnapshot>, String> {
    tauri::async_runtime::spawn_blocking(move || imp::snapshot(with_artwork))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn media_control(action: String, position_ms: Option<i64>) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || imp::control(&action, position_ms))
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

    /// Prefer whatever is actually playing; then Spotify; then Windows' "current" session.
    fn pick_session() -> Result<Option<Session>, String> {
        let mgr = Manager::RequestAsync().map_err(err)?.join().map_err(err)?;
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
        let stream = thumb.OpenReadAsync().ok()?.join().ok()?;
        let size = stream.Size().ok()? as u32;
        if size == 0 || size > 8 * 1024 * 1024 {
            return None;
        }
        let mime = stream.ContentType().map(|h| h.to_string()).unwrap_or_default();
        let reader = DataReader::CreateDataReader(&stream).ok()?;
        reader.LoadAsync(size).ok()?.join().ok()?;
        let mut buf = vec![0u8; size as usize];
        reader.ReadBytes(&mut buf).ok()?;
        let mime = if mime.starts_with("image/") { mime } else { "image/png".into() };
        Some(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(buf)))
    }

    pub fn snapshot(with_artwork: bool) -> Result<Option<MediaSnapshot>, String> {
        let Some(session) = pick_session()? else { return Ok(None) };
        let props = session.TryGetMediaPropertiesAsync().map_err(err)?.join().map_err(err)?;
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
        op.map_err(err)?.join().map_err(err)
    }
}

#[cfg(not(windows))]
mod imp {
    use super::MediaSnapshot;
    pub fn snapshot(_with_artwork: bool) -> Result<Option<MediaSnapshot>, String> {
        Err("This PC mode is available on Windows.".into())
    }
    pub fn control(_action: &str, _position_ms: Option<i64>) -> Result<bool, String> {
        Err("This PC mode is available on Windows.".into())
    }
}
