//! The hook pipe's wire format, shared by the relay binary (`src/bin/agentic-office-hook.rs`
//! includes this file) and the app's pipe server, so both always agree.

/// The named pipe hook relays write to.
pub const PIPE_NAME: &str = r"\\.\pipe\agentic-office-v1";
/// Hook payloads larger than this are dropped by the relay.
pub const MAX_PAYLOAD_BYTES: usize = 8 * 1024 * 1024;
/// The largest message the server reads: a full payload plus the fields around it.
#[allow(dead_code)] // the relay never reads messages
pub const MAX_MESSAGE_BYTES: usize = MAX_PAYLOAD_BYTES + 4 * 1024;

/// Protocol v1, one message per pipe connection:
/// `{"v":1,"harness":"…","receivedAtMs":…,"payload":<the hook's JSON as is>}`.
/// `harness` must already be checked (`[a-z_]+`): it is written unescaped.
#[allow(dead_code)] // the app only parses messages
pub fn message(harness: &str, received_at_ms: i64, payload: &[u8]) -> Vec<u8> {
    let mut out = format!(r#"{{"v":1,"harness":"{harness}","receivedAtMs":{received_at_ms},"payload":"#).into_bytes();
    out.extend_from_slice(if payload.is_empty() { b"null" } else { payload });
    out.push(b'}');
    out
}
