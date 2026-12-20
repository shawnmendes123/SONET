//! Discord Rich Presence over Discord's local IPC socket.
//!
//! The desktop Discord app listens on a named pipe (Windows) or Unix socket
//! (macOS/Linux) called `discord-ipc-N`. Messages are framed as
//! `[opcode u32 LE][length u32 LE][JSON]`. A worker thread owns the
//! connection so a missing or restarting Discord never blocks the app.

use std::io::{Read, Write};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::Mutex;
use std::time::Duration;

use serde_json::{json, Value};

const OP_HANDSHAKE: u32 = 0;
const OP_FRAME: u32 = 1;

pub fn encode(op: u32, payload: &Value) -> Vec<u8> {
    let body = payload.to_string().into_bytes();
    let mut out = Vec::with_capacity(8 + body.len());
    out.extend_from_slice(&op.to_le_bytes());
    out.extend_from_slice(&(body.len() as u32).to_le_bytes());
    out.extend_from_slice(&body);
    out
}

trait Pipe: Read + Write + Send {}
impl<T: Read + Write + Send> Pipe for T {}

fn connect() -> Option<Box<dyn Pipe>> {
    for i in 0..10 {
        #[cfg(windows)]
        {
            let path = format!(r"\\?\pipe\discord-ipc-{i}");
            if let Ok(f) = std::fs::OpenOptions::new().read(true).write(true).open(&path) {
                return Some(Box::new(f));
            }
        }
        #[cfg(unix)]
        {
            let mut dirs: Vec<String> = ["XDG_RUNTIME_DIR", "TMPDIR", "TMP", "TEMP"]
                .iter()
                .filter_map(|k| std::env::var(k).ok())
                .collect();
            dirs.push("/tmp".into());
            for d in dirs {
                for sub in ["", "app/com.discordapp.Discord/", "snap.discord/"] {
                    let p = format!("{}/{}discord-ipc-{i}", d.trim_end_matches('/'), sub);
                    if let Ok(s) = std::os::unix::net::UnixStream::connect(&p) {
                        let _ = s.set_read_timeout(Some(Duration::from_secs(3)));
                        return Some(Box::new(s));
                    }
                }
            }
        }
    }
    None
}

fn read_frame(p: &mut dyn Pipe) -> std::io::Result<(u32, Value)> {
    let mut head = [0u8; 8];
    p.read_exact(&mut head)?;
    let op = u32::from_le_bytes(head[0..4].try_into().unwrap());
    let len = u32::from_le_bytes(head[4..8].try_into().unwrap()) as usize;
    let mut body = vec![0u8; len.min(1 << 20)];
    p.read_exact(&mut body)?;
    Ok((op, serde_json::from_slice(&body).unwrap_or(Value::Null)))
}

enum Msg {
    Set { client_id: String, activity: Value },
    Clear,
}

struct Worker {
    tx: Sender<Msg>,
}

static WORKER: Mutex<Option<Worker>> = Mutex::new(None);

fn worker_loop(rx: Receiver<Msg>) {
    let mut conn: Option<(Box<dyn Pipe>, String)> = None;
    let mut nonce: u64 = 0;

    loop {
        let msg = match rx.recv_timeout(Duration::from_secs(30)) {
            Ok(m) => m,
            Err(RecvTimeoutError::Timeout) => continue,
            Err(RecvTimeoutError::Disconnected) => return,
        };
        // Coalesce: only the newest update matters.
        let mut msg = msg;
        while let Ok(m) = rx.try_recv() {
            msg = m;
        }

        let (client_id, activity) = match msg {
            Msg::Set { client_id, activity } => (client_id, activity),
            Msg::Clear => match &conn {
                Some((_, id)) => (id.clone(), Value::Null),
                None => continue,
            },
        };

        if conn.as_ref().map(|(_, id)| id != &client_id).unwrap_or(true) {
            conn = None;
            if let Some(mut p) = connect() {
                let hello = encode(OP_HANDSHAKE, &json!({ "v": 1, "client_id": client_id }));
                if p.write_all(&hello).is_ok() && read_frame(p.as_mut()).is_ok() {
                    conn = Some((p, client_id.clone()));
                }
            }
        }
        let Some((pipe, _)) = conn.as_mut() else {
            // Discord isn't running; try again on the next update.
            continue;
        };

        nonce += 1;
        let frame = encode(
            OP_FRAME,
            &json!({
                "cmd": "SET_ACTIVITY",
                "args": { "pid": std::process::id(), "activity": activity },
                "nonce": nonce.to_string(),
            }),
        );
        if pipe.write_all(&frame).is_err() || read_frame(pipe.as_mut()).is_err() {
            conn = None;
        }
        // Discord allows ~5 updates per 20 s.
        std::thread::sleep(Duration::from_millis(4000));
    }
}

fn send(msg: Msg) {
    let mut guard = WORKER.lock().unwrap();
    if guard.is_none() {
        let (tx, rx) = channel();
        std::thread::Builder::new()
            .name("sonet-discord".into())
            .spawn(move || worker_loop(rx))
            .ok();
        *guard = Some(Worker { tx });
    }
    if let Some(w) = guard.as_ref() {
        let _ = w.tx.send(msg);
    }
}

/// The frontend builds the activity object; Rust only delivers it.
#[tauri::command]
pub async fn discord_set(client_id: String, activity: Value) -> Result<(), String> {
    if client_id.is_empty() || !client_id.chars().all(|c| c.is_ascii_digit()) {
        return Err("That doesn't look like a Discord Application ID.".into());
    }
    send(Msg::Set { client_id, activity });
    Ok(())
}

#[tauri::command]
pub async fn discord_clear() {
    send(Msg::Clear);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frames_are_little_endian_with_length() {
        let f = encode(1, &json!({"a": 1}));
        assert_eq!(&f[0..4], &1u32.to_le_bytes());
        let len = u32::from_le_bytes(f[4..8].try_into().unwrap()) as usize;
        assert_eq!(len, f.len() - 8);
        assert_eq!(&f[8..], br#"{"a":1}"#);
    }

    #[test]
    fn rejects_non_numeric_ids() {
        assert!(tauri::async_runtime::block_on(discord_set("abc".into(), Value::Null)).is_err());
    }
}
