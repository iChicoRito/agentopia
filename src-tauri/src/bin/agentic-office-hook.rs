//! Hook relay: a harness runs `agentic-office-hook <harness>` on each hook event; this hands the
//! event's JSON (stdin) to Agentic Office over a named pipe. It must never disturb the harness:
//! it always exits 0 and never prints. Std only, so it starts in a few milliseconds.

#[path = "../hook_protocol.rs"]
mod hook_protocol;

use std::io::{Read, Write};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use hook_protocol::{MAX_PAYLOAD_BYTES, PIPE_NAME, message};

/// Windows `ERROR_PIPE_BUSY`: every pipe instance is serving another relay right now.
const ERROR_PIPE_BUSY: i32 = 231;
const BUSY_RETRY_FOR: Duration = Duration::from_millis(150);
const BUSY_RETRY_EVERY: Duration = Duration::from_millis(10);
/// Hard limit on the whole run, whatever happens (a harness that never closes stdin, a stuck pipe).
const WATCHDOG: Duration = Duration::from_millis(500);

fn main() {
    // a panic message would land in the harness's output
    std::panic::set_hook(Box::new(|_| {}));
    std::thread::spawn(|| {
        std::thread::sleep(WATCHDOG);
        std::process::exit(0);
    });
    let _ = std::panic::catch_unwind(relay);
    std::process::exit(0);
}

fn relay() {
    let mut args = std::env::args().skip(1);
    // written into the message's JSON unescaped, so only harness names like "codex" or "open_code"
    let Some(harness) = args.next().filter(|h| {
        (1..=32).contains(&h.len()) && h.bytes().all(|b| b.is_ascii_lowercase() || b == b'_')
    }) else {
        return;
    };
    // the pipe argument exists for tests; harnesses never pass it
    let pipe = args.next().unwrap_or_else(|| PIPE_NAME.to_string());
    let mut payload = Vec::new();
    let read = std::io::stdin().take(MAX_PAYLOAD_BYTES as u64 + 1).read_to_end(&mut payload);
    if read.is_err() || payload.len() > MAX_PAYLOAD_BYTES {
        return;
    }
    // Windows PowerShell pipes text with a UTF-8 BOM, which would break the JSON
    let payload = payload.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(&payload);
    let message = message(&harness, now_ms(), payload.trim_ascii());
    // no Agentic Office running: nothing to do
    if let Some(mut pipe) = open(&pipe) {
        let _ = pipe.write_all(&message);
    }
}

fn open(pipe: &str) -> Option<std::fs::File> {
    let deadline = Instant::now() + BUSY_RETRY_FOR;
    loop {
        match std::fs::OpenOptions::new().write(true).open(pipe) {
            Ok(file) => return Some(file),
            Err(e) if e.raw_os_error() == Some(ERROR_PIPE_BUSY) && Instant::now() < deadline => {
                std::thread::sleep(BUSY_RETRY_EVERY)
            }
            Err(_) => return None,
        }
    }
}

fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as i64)
}
