//! Loopback receiver for the Spotify OAuth (PKCE) redirect.
//!
//! Spotify permits `http://127.0.0.1:<port>/callback` for native apps. We bind
//! only to 127.0.0.1, accept a single valid callback, verify `state`, and hand
//! the authorization `code` back to the frontend, which completes the PKCE
//! exchange. No client secret exists anywhere in SONET.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

static CANCELLED: AtomicBool = AtomicBool::new(false);

const PAGE_OK: &str = r#"<!doctype html><html><head><meta charset="utf-8"><title>SONET</title>
<style>html,body{margin:0;height:100%;background:#050505;color:#fff;font-family:system-ui,sans-serif;display:grid;place-items:center}
.w{letter-spacing:.6em;font-weight:300;font-size:28px;margin-bottom:18px;text-align:center}
p{color:#a1a1aa;text-align:center;letter-spacing:.04em}</style></head>
<body><div><div class="w">SONET</div><p>Connected to Spotify.</p><p>You can close this tab and return to SONET.</p></div>
<script>setTimeout(()=>window.close(),1500)</script></body></html>"#;

const PAGE_ERR: &str = r#"<!doctype html><html><head><meta charset="utf-8"><title>SONET</title>
<style>html,body{margin:0;height:100%;background:#050505;color:#fff;font-family:system-ui,sans-serif;display:grid;place-items:center}
p{color:#a1a1aa;text-align:center}</style></head>
<body><div><p>SONET couldn't complete the connection.</p><p>Return to the app and try again.</p></div></body></html>"#;

fn html(body: &str, status: u16) -> tiny_http::Response<std::io::Cursor<Vec<u8>>> {
    let header =
        tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"text/html; charset=utf-8"[..]).unwrap();
    tiny_http::Response::from_string(body).with_status_code(status).with_header(header)
}

#[tauri::command]
pub async fn oauth_listen(port: u16, expected_state: String) -> Result<String, String> {
    CANCELLED.store(false, Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || listen(port, &expected_state))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn oauth_cancel() {
    CANCELLED.store(true, Ordering::SeqCst);
}

fn listen(port: u16, expected_state: &str) -> Result<String, String> {
    let server = tiny_http::Server::http(("127.0.0.1", port))
        .map_err(|e| format!("Could not open the sign-in callback on port {port}: {e}"))?;
    let deadline = Instant::now() + Duration::from_secs(300);

    loop {
        if CANCELLED.load(Ordering::SeqCst) {
            return Err("cancelled".into());
        }
        if Instant::now() > deadline {
            return Err("Sign-in timed out.".into());
        }
        let req = match server.recv_timeout(Duration::from_millis(400)) {
            Ok(Some(r)) => r,
            Ok(None) => continue,
            Err(e) => return Err(e.to_string()),
        };

        let parsed = url::Url::parse(&format!("http://127.0.0.1{}", req.url()));
        let Ok(parsed) = parsed else {
            let _ = req.respond(html(PAGE_ERR, 400));
            continue;
        };
        if parsed.path() != "/callback" {
            let _ = req.respond(html("", 404));
            continue;
        }

        let mut code = None;
        let mut state = None;
        let mut error = None;
        for (k, v) in parsed.query_pairs() {
            match k.as_ref() {
                "code" => code = Some(v.into_owned()),
                "state" => state = Some(v.into_owned()),
                "error" => error = Some(v.into_owned()),
                _ => {}
            }
        }

        if let Some(err) = error {
            let _ = req.respond(html(PAGE_ERR, 400));
            return Err(err);
        }
        if state.as_deref() != Some(expected_state) {
            let _ = req.respond(html(PAGE_ERR, 400));
            return Err("state_mismatch".into());
        }
        match code {
            Some(c) => {
                let _ = req.respond(html(PAGE_OK, 200));
                return Ok(c);
            }
            None => {
                let _ = req.respond(html(PAGE_ERR, 400));
                return Err("missing_code".into());
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::listen;
    use std::io::{Read, Write};
    use std::net::TcpStream;
    use std::thread;
    use std::time::Duration;

    fn hit(port: u16, path: &str) -> String {
        for _ in 0..50 {
            if let Ok(mut s) = TcpStream::connect(("127.0.0.1", port)) {
                write!(s, "GET {path} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n").unwrap();
                let mut out = String::new();
                let _ = s.read_to_string(&mut out);
                return out;
            }
            thread::sleep(Duration::from_millis(50));
        }
        panic!("listener never came up");
    }

    #[test]
    fn returns_code_when_state_matches() {
        let h = thread::spawn(|| listen(43901, "abc"));
        let page = hit(43901, "/callback?code=XYZ&state=abc");
        assert!(page.contains("200"));
        assert_eq!(h.join().unwrap(), Ok("XYZ".to_string()));
    }

    #[test]
    fn rejects_wrong_state() {
        let h = thread::spawn(|| listen(43902, "abc"));
        hit(43902, "/callback?code=XYZ&state=evil");
        assert_eq!(h.join().unwrap(), Err("state_mismatch".to_string()));
    }

    #[test]
    fn surfaces_spotify_errors_and_ignores_other_paths() {
        let h = thread::spawn(|| listen(43903, "abc"));
        assert!(hit(43903, "/favicon.ico").contains("404"));
        hit(43903, "/callback?error=access_denied&state=abc");
        assert_eq!(h.join().unwrap(), Err("access_denied".to_string()));
    }
}
