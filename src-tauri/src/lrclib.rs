//! Send corrected lyrics timing back to LRCLIB.
//!
//! LRCLIB's publish API asks clients to solve a small proof-of-work challenge
//! (find a nonce so that SHA-256(prefix + nonce) is below a target) instead of
//! using accounts. Solving it in Rust takes about a second.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri_plugin_http::reqwest;

const API: &str = "https://lrclib.net/api";
const UA: &str = concat!("SONET/", env!("CARGO_PKG_VERSION"), " (https://github.com/shawnmendes123/SONET)");

#[derive(Deserialize)]
struct Challenge {
    prefix: String,
    target: String,
}

#[derive(Deserialize, Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Submission {
    track_name: String,
    artist_name: String,
    album_name: String,
    /// Seconds.
    duration: f64,
    plain_lyrics: String,
    synced_lyrics: String,
}

/// Smallest nonce whose hash is at or below the target (both compared as big-endian bytes).
pub fn solve(prefix: &str, target_hex: &str) -> Result<u64, String> {
    let target = hex::decode(target_hex).map_err(|_| "LRCLIB sent an invalid challenge.".to_string())?;
    let mut nonce: u64 = 0;
    loop {
        let mut h = Sha256::new();
        h.update(prefix.as_bytes());
        h.update(nonce.to_string().as_bytes());
        let digest = h.finalize();
        if digest.as_slice() <= target.as_slice() {
            return Ok(nonce);
        }
        nonce += 1;
        if nonce > 200_000_000 {
            return Err("The LRCLIB challenge took too long.".into());
        }
    }
}

#[tauri::command]
pub async fn lrclib_publish(submission: Submission) -> Result<(), String> {
    if submission.synced_lyrics.trim().is_empty() || submission.duration <= 0.0 {
        return Err("Nothing to publish.".into());
    }
    let client = reqwest::Client::builder().user_agent(UA).build().map_err(|e| e.to_string())?;

    let raw = client
        .post(format!("{API}/request-challenge"))
        .send()
        .await
        .map_err(|_| "Couldn't reach LRCLIB.".to_string())?
        .bytes()
        .await
        .map_err(|_| "Couldn't reach LRCLIB.".to_string())?;
    let ch: Challenge = serde_json::from_slice(&raw).map_err(|_| "LRCLIB sent an unexpected reply.".to_string())?;

    let (prefix, target) = (ch.prefix.clone(), ch.target.clone());
    let nonce = tauri::async_runtime::spawn_blocking(move || solve(&prefix, &target))
        .await
        .map_err(|e| e.to_string())??;

    let res = client
        .post(format!("{API}/publish"))
        .header("X-Publish-Token", format!("{}:{}", ch.prefix, nonce))
        .header("Content-Type", "application/json")
        .body(serde_json::to_vec(&submission).map_err(|e| e.to_string())?)
        .send()
        .await
        .map_err(|_| "Couldn't reach LRCLIB.".to_string())?;

    if res.status().is_success() {
        Ok(())
    } else {
        let code = res.status().as_u16();
        let body = res.text().await.unwrap_or_default();
        Err(format!("LRCLIB declined the update ({code}). {}", body.chars().take(160).collect::<String>()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solves_an_easy_challenge() {
        // Any hash starting with a zero nibble passes this target.
        let target = "0fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff";
        let n = solve("sonet-test", target).unwrap();
        let mut h = Sha256::new();
        h.update(format!("sonet-test{n}").as_bytes());
        assert!(h.finalize().as_slice() <= hex::decode(target).unwrap().as_slice());
    }

    #[test]
    fn rejects_bad_target() {
        assert!(solve("x", "not-hex").is_err());
    }

    #[test]
    fn serializes_camel_case() {
        let s = Submission {
            track_name: "a".into(),
            artist_name: "b".into(),
            album_name: "c".into(),
            duration: 200.0,
            plain_lyrics: "x".into(),
            synced_lyrics: "[00:01.00] x".into(),
        };
        let v = serde_json::to_value(&s).unwrap();
        assert!(v.get("trackName").is_some() && v.get("syncedLyrics").is_some());
    }
}
