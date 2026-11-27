//! The named pipe hook relays write to: one message per connection (format in `hook_protocol`).
//! It runs on a thread of its own, so a busy monitor step never keeps a relay (and its harness) waiting.

use std::io;
use std::time::Duration;

use serde::Deserialize;
use serde_json::Value;
use tokio::io::AsyncReadExt;
use tokio::net::windows::named_pipe::{NamedPipeServer, ServerOptions};
use tokio::sync::mpsc;

use crate::events::Harness;
pub use crate::hook_protocol::{MAX_MESSAGE_BYTES, PIPE_NAME};

/// A relay that connects and sends nothing is dropped after this long.
pub const READ_TIMEOUT: Duration = Duration::from_secs(2);
/// Objects nested deeper than this show only as "object" in a shape.
const SHAPE_DEPTH: usize = 4;

/// One hook event as a relay delivered it.
#[derive(Debug, Clone, PartialEq)]
pub struct HookMessage {
    pub harness: Harness,
    /// When the relay ran, which is when the harness fired the hook.
    pub received_at_ms: i64,
    /// The harness's hook JSON, untouched.
    pub payload: Value,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Wire {
    v: u32,
    harness: String,
    received_at_ms: i64,
    payload: Value,
}

/// A v1 message from a known harness, or None.
pub fn parse_message(bytes: &[u8]) -> Option<HookMessage> {
    let wire: Wire = serde_json::from_slice(bytes).ok()?;
    if wire.v != 1 {
        return None;
    }
    Some(HookMessage { harness: Harness::parse(&wire.harness)?, received_at_ms: wire.received_at_ms, payload: wire.payload })
}

/// The payload with every value replaced by its JSON type: what capture mode logs. Payloads hold
/// prompts and code, so no value survives; keys that look like data (paths, long or spaced text) are masked too.
pub fn payload_shape(payload: &Value) -> Value {
    shape(payload, 0)
}

fn shape(value: &Value, depth: usize) -> Value {
    match value {
        Value::Null => "null".into(),
        Value::Bool(_) => "bool".into(),
        Value::Number(_) => "number".into(),
        Value::String(_) => "string".into(),
        Value::Array(items) => {
            // the distinct element shapes, at most three
            let mut shapes: Vec<Value> = Vec::new();
            for item in items {
                let s = shape(item, depth + 1);
                if !shapes.contains(&s) {
                    shapes.push(s);
                    if shapes.len() == 3 {
                        break;
                    }
                }
            }
            Value::Array(shapes)
        }
        Value::Object(_) if depth >= SHAPE_DEPTH => "object".into(),
        Value::Object(map) => Value::Object(map.iter().map(|(k, v)| (shape_key(k), shape(v, depth + 1))).collect()),
    }
}

fn shape_key(key: &str) -> String {
    let data_like = key.len() > 64 || key.contains(['/', '\\', ':']) || key.chars().any(char::is_whitespace);
    if data_like { "<key>".to_string() } else { key.to_string() }
}

/// Creates the pipe now (an error when another Agentic Office already owns it), then serves it on
/// its own thread, handing each message to `tx`.
pub fn spawn(name: &str, read_timeout: Duration, capture: bool, tx: mpsc::Sender<HookMessage>) -> io::Result<()> {
    let rt = tokio::runtime::Builder::new_current_thread().enable_all().build()?;
    let first = {
        let _in_runtime = rt.enter();
        ServerOptions::new().first_pipe_instance(true).reject_remote_clients(true).create(name)?
    };
    let name = name.to_string();
    std::thread::Builder::new()
        .name("hook-pipe".into())
        .spawn(move || rt.block_on(serve(first, name, read_timeout, capture, tx)))?;
    Ok(())
}

async fn serve(mut server: NamedPipeServer, name: String, read_timeout: Duration, capture: bool, tx: mpsc::Sender<HookMessage>) {
    loop {
        // a relay that wrote and left before this call makes it report an error; its bytes are still readable
        let _ = server.connect().await;
        // the next instance exists before this one is handed off, so a relay never finds no pipe at all
        let next = loop {
            match ServerOptions::new().reject_remote_clients(true).create(&name) {
                Ok(next) => break next,
                Err(e) => {
                    tracing::warn!(error = %e, "cannot open the next hook pipe instance; retrying");
                    tokio::time::sleep(Duration::from_secs(1)).await;
                }
            }
        };
        let client = std::mem::replace(&mut server, next);
        tokio::spawn(handle(client, read_timeout, capture, tx.clone()));
    }
}

async fn handle(client: NamedPipeServer, read_timeout: Duration, capture: bool, tx: mpsc::Sender<HookMessage>) {
    let mut bytes = Vec::new();
    let read = tokio::time::timeout(read_timeout, client.take(MAX_MESSAGE_BYTES as u64 + 1).read_to_end(&mut bytes)).await;
    match read {
        Err(_) => return tracing::debug!("hook relay sent nothing in time; dropped"),
        // a relay that already closed its end reads as a broken pipe after its bytes
        Ok(Err(e)) if e.kind() != io::ErrorKind::BrokenPipe => return tracing::debug!(error = %e, "cannot read a hook message"),
        Ok(_) => {}
    }
    if bytes.len() > MAX_MESSAGE_BYTES {
        return tracing::warn!(bytes = bytes.len(), "hook message too large; dropped");
    }
    let Some(msg) = parse_message(&bytes) else {
        return tracing::warn!(bytes = bytes.len(), "unreadable hook message; dropped");
    };
    if capture {
        tracing::info!(
            target: "hook_capture",
            harness = msg.harness.as_str(),
            event = event_name(&msg.payload),
            shape = %payload_shape(&msg.payload),
            "hook payload shape"
        );
    }
    if tx.try_send(msg).is_err() {
        tracing::warn!("monitor is busy; hook message dropped");
    }
}

/// The event's name, a schema identifier and the one value capture mode logs: Codex's
/// `hook_event_name`, our OpenCode plugin's `event`, or a generic event's `kind`.
fn event_name(payload: &Value) -> &str {
    ["hook_event_name", "event", "kind"]
        .iter()
        .find_map(|k| payload.get(*k).and_then(Value::as_str))
        .filter(|s| s.len() <= 64 && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '.'))
        .unwrap_or("?")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::time::Instant;

    use serde_json::json;

    use crate::hook_protocol::message;

    fn pipe(test: &str) -> String {
        format!(r"\\.\pipe\agentic-office-test-server-{test}-{}", std::process::id())
    }

    fn server(name: &str, read_timeout: Duration) -> mpsc::Receiver<HookMessage> {
        let (tx, rx) = mpsc::channel(16);
        spawn(name, read_timeout, false, tx).expect("start the pipe server");
        rx
    }

    /// Connects like the relay does (retrying a busy pipe) and keeps the connection.
    fn connect(name: &str) -> std::fs::File {
        let deadline = Instant::now() + Duration::from_secs(2);
        loop {
            match std::fs::OpenOptions::new().write(true).open(name) {
                Ok(pipe) => return pipe,
                Err(e) if Instant::now() < deadline => {
                    let _ = e;
                    std::thread::sleep(Duration::from_millis(10));
                }
                Err(e) => panic!("cannot connect to {name}: {e}"),
            }
        }
    }

    fn send(name: &str, bytes: &[u8]) {
        connect(name).write_all(bytes).expect("write a message");
    }

    fn recv(rx: &mut mpsc::Receiver<HookMessage>, wait: Duration) -> Option<HookMessage> {
        let deadline = Instant::now() + wait;
        loop {
            if let Ok(msg) = rx.try_recv() {
                return Some(msg);
            }
            if Instant::now() > deadline {
                return None;
            }
            std::thread::sleep(Duration::from_millis(10));
        }
    }

    #[test]
    fn pipe_server_delivers_message() {
        let name = pipe("deliver");
        let mut rx = server(&name, READ_TIMEOUT);
        // built by the same function the relay uses
        send(&name, &message("codex", 5, br#"{"session_id":"s1"}"#));
        let got = recv(&mut rx, Duration::from_secs(3)).expect("no message arrived");
        assert_eq!(got, HookMessage { harness: Harness::Codex, received_at_ms: 5, payload: json!({"session_id": "s1"}) });
    }

    #[test]
    fn second_server_on_same_name_fails() {
        let name = pipe("second");
        let _first = server(&name, READ_TIMEOUT);
        let (tx, _rx) = mpsc::channel(1);
        assert!(spawn(&name, READ_TIMEOUT, false, tx).is_err(), "two servers on one pipe");
    }

    #[test]
    fn oversized_message_is_dropped() {
        let name = pipe("oversized");
        let mut rx = server(&name, READ_TIMEOUT);
        let big = message("codex", 5, format!("\"{}\"", "a".repeat(MAX_MESSAGE_BYTES)).as_bytes());
        let writer_pipe = name.clone();
        // the server stops reading at its limit, so this write ends only when the server lets go
        std::thread::spawn(move || {
            let _ = connect(&writer_pipe).write_all(&big);
        });
        assert!(recv(&mut rx, Duration::from_secs(1)).is_none(), "an oversized message got through");
        send(&name, &message("codex", 6, b"{}"));
        let next = recv(&mut rx, Duration::from_secs(3)).expect("the server stopped after an oversized message");
        assert_eq!(next.received_at_ms, 6);
    }

    #[test]
    fn slow_client_is_dropped_after_timeout() {
        let name = pipe("slow");
        let mut rx = server(&name, Duration::from_millis(100));
        let mut silent = connect(&name);
        std::thread::sleep(Duration::from_millis(400));
        assert!(silent.write_all(b"{}").is_err(), "the server kept a silent client past its read timeout");
        send(&name, &message("codex", 7, b"{}"));
        let next = recv(&mut rx, Duration::from_secs(3)).expect("a silent client blocked the server");
        assert_eq!(next.received_at_ms, 7);
    }

    #[test]
    fn malformed_or_unknown_harness_is_dropped() {
        assert!(parse_message(br#"{"v":2,"harness":"codex","receivedAtMs":1,"payload":{}}"#).is_none());
        assert!(parse_message(br#"{"v":1,"harness":"nope","receivedAtMs":1,"payload":{}}"#).is_none());
        assert!(parse_message(br#"{"v":1,"harness":"codex","payload":{}}"#).is_none());
        assert!(parse_message(b"not json").is_none());
        let ok = parse_message(br#"{"v":1,"harness":"open_code","receivedAtMs":1,"payload":null}"#);
        assert_eq!(ok.map(|m| m.harness), Some(Harness::OpenCode));
    }

    #[test]
    fn capture_names_the_event_of_every_harness() {
        assert_eq!(event_name(&json!({"hook_event_name": "PreToolUse"})), "PreToolUse", "Codex");
        assert_eq!(event_name(&json!({"event": "permission.asked", "session_id": "s"})), "permission.asked", "our OpenCode plugin");
        assert_eq!(event_name(&json!({"kind": "tool_started", "tool": "t"})), "tool_started", "Other tools");
        assert_eq!(event_name(&json!({"event": "rm -rf /"})), "?", "only identifiers are logged");
        assert_eq!(event_name(&json!({})), "?");
    }

    #[test]
    fn shape_keeps_keys_and_types_not_values() {
        let payload = json!({
            "hook_event_name": "PreToolUse",
            "prompt": "please refactor the secret module",
            "tool_input": {"command": "rm -rf build", "timeout": 5, "flags": [true, null, false]},
            "changes": {"C:\\work\\app\\main.rs": {"kind": "edit"}},
            "deep": {"a": {"b": {"c": {"d": 1}}}}
        });
        let shape = payload_shape(&payload);
        let text = shape.to_string();
        for leaked in ["refactor the secret", "rm -rf", "main.rs", "PreToolUse", "edit"] {
            assert!(!text.contains(leaked), "{leaked:?} leaked into {text}");
        }
        assert_eq!(shape["hook_event_name"], "string");
        assert_eq!(shape["tool_input"], json!({"command": "string", "timeout": "number", "flags": ["bool", "null"]}));
        assert_eq!(shape["changes"], json!({"<key>": {"kind": "string"}}));
        assert_eq!(shape["deep"]["a"]["b"]["c"], "object");
    }
}
