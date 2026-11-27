//! The hook relay as a harness runs it: a separate process that gets one hook payload on stdin
//! and must hand it to Agentic Office's named pipe without ever slowing the harness down.

use std::io::Write;
use std::process::{Child, Command, ExitStatus, Stdio};
use std::sync::mpsc;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde_json::{Value, json};
use tokio::io::AsyncReadExt;
use tokio::net::windows::named_pipe::{ClientOptions, NamedPipeServer, ServerOptions};

const RELAY: &str = env!("CARGO_BIN_EXE_agentic-office-hook");

/// A pipe name no other test (or running app) uses.
fn pipe_name(test: &str) -> String {
    format!(r"\\.\pipe\agentic-office-test-{test}-{}", std::process::id())
}

struct Run {
    /// None when the relay was still running after the test's limit and had to be killed.
    status: Option<ExitStatus>,
    stdout: Vec<u8>,
    stderr: Vec<u8>,
    elapsed: Duration,
}

impl Run {
    fn assert_silent_success(&self) {
        assert!(self.status.is_some_and(|s| s.success()), "relay must exit 0: {:?}", self.status);
        assert!(self.stdout.is_empty(), "relay printed to stdout: {:?}", String::from_utf8_lossy(&self.stdout));
        assert!(self.stderr.is_empty(), "relay printed to stderr: {:?}", String::from_utf8_lossy(&self.stderr));
    }
}

fn spawn_relay(args: &[&str]) -> Child {
    Command::new(RELAY)
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("start the relay")
}

/// Runs the relay with `stdin` as its input, then closed.
fn run_relay(args: &[&str], stdin: &[u8]) -> Run {
    let start = Instant::now();
    let mut child = spawn_relay(args);
    let mut input = child.stdin.take().expect("stdin");
    let data = stdin.to_vec();
    // written on a thread: a large payload fills the pipe buffer before the relay reads it,
    // and a relay that stops reading early ends the write with a broken pipe
    let writer = std::thread::spawn(move || {
        let _ = input.write_all(&data);
    });
    let run = finish(child, start);
    let _ = writer.join();
    run
}

/// Runs the relay with stdin left open, as a harness that never closes it would.
fn run_relay_with_open_stdin(args: &[&str]) -> Run {
    let start = Instant::now();
    let mut child = spawn_relay(args);
    let _held_open = child.stdin.take();
    finish(child, start)
}

/// Waits for the relay to exit, killing it after 3 s so a hanging relay fails the test instead of the run.
fn finish(mut child: Child, start: Instant) -> Run {
    let deadline = start + Duration::from_secs(3);
    let status = loop {
        if let Some(status) = child.try_wait().expect("poll the relay") {
            break Some(status);
        }
        if Instant::now() > deadline {
            let _ = child.kill();
            break None;
        }
        std::thread::sleep(Duration::from_millis(5));
    };
    let elapsed = start.elapsed();
    let out = child.wait_with_output().expect("relay output");
    Run { status, stdout: out.stdout, stderr: out.stderr, elapsed }
}

/// A pipe server on its own thread that accepts one client and reports what it sent.
struct TestServer {
    ready: mpsc::Receiver<()>,
    got: mpsc::Receiver<Option<Vec<u8>>>,
}

impl TestServer {
    /// `busy_for`: another client takes the first pipe instance, and the instance the relay can
    /// use appears only after this long, so the relay first sees "all pipe instances are busy".
    fn start(name: &str, busy_for: Option<Duration>) -> TestServer {
        let (ready_tx, ready) = mpsc::channel();
        let (got_tx, got) = mpsc::channel();
        let name = name.to_string();
        std::thread::spawn(move || {
            let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().expect("runtime");
            rt.block_on(async move {
                let first = ServerOptions::new().first_pipe_instance(true).create(&name).expect("create pipe");
                let (mut server, _held) = match busy_for {
                    None => {
                        let _ = ready_tx.send(());
                        (first, None)
                    }
                    Some(delay) => {
                        let other = ClientOptions::new().open(&name).expect("take the first instance");
                        let _ = ready_tx.send(());
                        tokio::time::sleep(delay).await;
                        let second = ServerOptions::new().create(&name).expect("create second instance");
                        (second, Some((first, other)))
                    }
                };
                let message = tokio::time::timeout(Duration::from_secs(2), read_message(&mut server)).await.ok().flatten();
                let _ = got_tx.send(message);
            });
        });
        let server = TestServer { ready, got };
        server.ready.recv_timeout(Duration::from_secs(5)).expect("test pipe server did not start");
        server
    }

    /// What one client sent, or None when no client sent anything.
    fn message(&self) -> Option<Vec<u8>> {
        self.got.recv_timeout(Duration::from_secs(5)).expect("test pipe server result")
    }
}

async fn read_message(server: &mut NamedPipeServer) -> Option<Vec<u8>> {
    // a client that already wrote and closed can make connect report an error; its bytes are still there
    let _ = server.connect().await;
    let mut buf = Vec::new();
    match server.read_to_end(&mut buf).await {
        Ok(_) => {}
        Err(e) if e.kind() == std::io::ErrorKind::BrokenPipe => {}
        Err(_) => return None,
    }
    (!buf.is_empty()).then_some(buf)
}

fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_millis() as i64
}

fn sample_payload() -> Value {
    json!({
        "session_id": "s-1",
        "hook_event_name": "PreToolUse",
        "tool_name": "Bash",
        "tool_input": {"command": "cargo test"},
        "tool_use_id": "call_1"
    })
}

#[test]
fn no_server_exits_zero_under_300ms() {
    let pipe = pipe_name("no-server");
    let payload = sample_payload().to_string();
    // the first start of a freshly built exe can be slowed by an antivirus scan; that is not the relay's time
    run_relay(&["codex", &pipe], payload.as_bytes());
    let run = run_relay(&["codex", &pipe], payload.as_bytes());
    run.assert_silent_success();
    assert!(run.elapsed < Duration::from_millis(300), "took {:?}", run.elapsed);
}

#[test]
fn delivers_payload_to_test_pipe() {
    let pipe = pipe_name("deliver");
    let server = TestServer::start(&pipe, None);
    let payload = sample_payload();
    let run = run_relay(&["codex", &pipe], format!("{payload}\r\n").as_bytes());
    run.assert_silent_success();

    let bytes = server.message().expect("the relay sent nothing");
    let message: Value = serde_json::from_slice(&bytes).expect("message is JSON");
    assert_eq!(message["v"], 1);
    assert_eq!(message["harness"], "codex");
    let received = message["receivedAtMs"].as_i64().expect("receivedAtMs is a number");
    assert!((received - now_ms()).abs() < 5_000, "receivedAtMs {received} is not now");
    assert_eq!(message["payload"], payload);
}

#[test]
fn utf8_bom_before_the_payload_is_dropped() {
    // Windows PowerShell pipes text with a UTF-8 BOM; inside the message it would break the JSON
    let pipe = pipe_name("bom");
    let server = TestServer::start(&pipe, None);
    let mut input = b"\xEF\xBB\xBF".to_vec();
    input.extend_from_slice(sample_payload().to_string().as_bytes());
    run_relay(&["codex", &pipe], &input).assert_silent_success();
    let bytes = server.message().expect("the relay sent nothing");
    let message: Value = serde_json::from_slice(&bytes).expect("message is JSON");
    assert_eq!(message["payload"], sample_payload());
}

#[test]
fn open_stdin_is_cut_by_the_watchdog() {
    let pipe = pipe_name("watchdog");
    let _server = TestServer::start(&pipe, None);
    let run = run_relay_with_open_stdin(&["codex", &pipe]);
    run.assert_silent_success();
    assert!(run.elapsed < Duration::from_millis(900), "took {:?}", run.elapsed);
}

#[test]
fn oversized_payload_is_not_sent() {
    let pipe = pipe_name("oversized");
    let server = TestServer::start(&pipe, None);
    let run = run_relay(&["codex", &pipe], &vec![b'a'; 8 * 1024 * 1024 + 1]);
    run.assert_silent_success();
    assert!(server.message().is_none(), "a payload over 8 MiB must not be sent");
}

#[test]
fn bad_harness_name_sends_nothing() {
    // the name is written into the message's JSON, so only [a-z_]{1,32} is accepted
    for (i, harness) in ["co dex\"", &"x".repeat(33), "Codex"].into_iter().enumerate() {
        let pipe = pipe_name(&format!("bad-harness-{i}"));
        let server = TestServer::start(&pipe, None);
        let run = run_relay(&[harness, &pipe], sample_payload().to_string().as_bytes());
        run.assert_silent_success();
        assert!(server.message().is_none(), "sent a message for harness {harness:?}");
    }
}

#[test]
fn busy_pipe_is_retried_then_delivered() {
    let pipe = pipe_name("busy");
    let server = TestServer::start(&pipe, Some(Duration::from_millis(50)));
    let run = run_relay(&["codex", &pipe], sample_payload().to_string().as_bytes());
    run.assert_silent_success();
    let bytes = server.message().expect("the relay gave up on a busy pipe");
    let message: Value = serde_json::from_slice(&bytes).expect("message is JSON");
    assert_eq!(message["payload"], sample_payload());
}
