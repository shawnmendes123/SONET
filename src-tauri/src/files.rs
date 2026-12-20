//! Saving images the user creates (lyric cards, recaps).

use base64::Engine;
use tauri::{AppHandle, Manager};

fn clean(name: &str) -> String {
    let s: String = name
        .chars()
        .map(|c| if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' || c == '.' { c } else { ' ' })
        .collect();
    let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
    let s: String = s.chars().take(90).collect();
    if s.is_empty() { "SONET".into() } else { s }
}

/// Writes a PNG into Pictures/SONET and returns its full path.
#[tauri::command]
pub async fn save_png(app: AppHandle, name: String, data_base64: String) -> Result<String, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.trim_start_matches("data:image/png;base64,"))
        .map_err(|_| "The image data was invalid.".to_string())?;
    if !bytes.starts_with(&[0x89, b'P', b'N', b'G']) {
        return Err("Only PNG images can be saved.".into());
    }
    let base = app
        .path()
        .picture_dir()
        .or_else(|_| app.path().download_dir())
        .map_err(|e| e.to_string())?;
    let dir = base.join("SONET");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stem = clean(&name);
    let mut path = dir.join(format!("{stem}.png"));
    let mut n = 2;
    while path.exists() {
        path = dir.join(format!("{stem} {n}.png"));
        n += 1;
    }
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::clean;

    #[test]
    fn cleans_file_names() {
        assert_eq!(clean("Love Me Not — Ravyn/Lenae?"), "Love Me Not Ravyn Lenae");
        assert_eq!(clean("///"), "SONET");
    }
}
