//! The DeepSeek Harness adapter through the whole pipeline: synthetic v4 session logs in a temp
//! `~/.dsh/sessions`, both plain and Zstandard-frame formats, fake product processes.
//! No real transcript, prompt or credential is used.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::json;

use super::{DeepSeekAdapter, FileState, process_line};
use crate::adapters::claude::QUIET_END_MS;
use crate::events::{AgentState, AgentView, EventKind, EventSource, Evidence, Harness};
use crate::monitor::pipeline::Pipeline;
use crate::monitor::process::{ProcessDiff, ProcessQuery, ProductProcess};
use crate::storage::Db;

const SID: &str = "0f5f5241-f571-4cbc-84b1-ec97ce439e56";
const OTHER_SID: &str = "4f55e0fc-14fd-4000-99a9-6885cbf4a269";
const CWD: &str = r"D:\Work\demo-app";
const SECRET_PROMPT: &str = "SECRET_PROMPT_TEXT";
const SECRET_OUTPUT: &str = "SECRET_TOOL_OUTPUT";

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_millis() as i64
}

/// The product scan's view: the three DSH surfaces are one session source.
#[derive(Default)]
struct Procs {
    dsh: Vec<ProductProcess>,
    tui: Vec<ProductProcess>,
    desktop: Vec<ProductProcess>,
}

impl ProcessQuery for Procs {
    fn alive(&self, _pid: u32, _start_unix_s: Option<i64>) -> bool {
        false
    }

    fn product_processes(&self, product: &str) -> &[ProductProcess] {
        match product {
            "dsh" => &self.dsh,
            "dsh_tui" => &self.tui,
            "deepseek_desktop" => &self.desktop,
            _ => &[],
        }
    }
}

impl Procs {
    fn with_dsh(home: &Path) -> Self {
        Procs {
            dsh: vec![product(home, Some(Path::new(CWD)))],
            ..Default::default()
        }
    }

    fn with_tui(home: &Path) -> Self {
        Procs {
            tui: vec![product(home, Some(Path::new(CWD)))],
            ..Default::default()
        }
    }

    fn with_desktop(home: &Path) -> Self {
        // The desktop process runs from its install folder, not the workspace.
        Procs {
            desktop: vec![product(
                home,
                Some(Path::new(r"C:\Program Files\DeepSeek Harness")),
            )],
            ..Default::default()
        }
    }
}

fn product(home: &Path, cwd: Option<&Path>) -> ProductProcess {
    ProductProcess {
        pid: 61,
        start_unix_s: 0,
        cwd: cwd.map(Path::to_path_buf),
        config_dir: Some(home.to_path_buf()),
    }
}

struct Env {
    home: tempfile::TempDir,
    _db_dir: tempfile::TempDir,
    db_path: PathBuf,
    session_dir: PathBuf,
    compressed: bool,
}

impl Env {
    fn new(compressed: bool) -> Env {
        let home = tempfile::tempdir().unwrap();
        let db_dir = tempfile::tempdir().unwrap();
        let session_dir = home
            .path()
            .join(".dsh")
            .join("sessions")
            .join("--D-Work-demo-app--")
            .join(SID);
        std::fs::create_dir_all(&session_dir).unwrap();
        let db_path = db_dir.path().join("t.db");
        Env {
            home,
            _db_dir: db_dir,
            db_path,
            session_dir,
            compressed,
        }
    }

    fn dsh_home(&self) -> PathBuf {
        self.home.path().join(".dsh")
    }

    fn path(&self) -> PathBuf {
        self.session_dir.join(if self.compressed {
            "session.v4.jsonl.zstd"
        } else {
            "session.v4.jsonl"
        })
    }

    fn pipeline(&self) -> Pipeline {
        Pipeline::new(
            Db::open(&self.db_path).unwrap(),
            vec![Box::new(DeepSeekAdapter::new(self.home.path()))],
        )
        .unwrap()
    }

    fn write(&self, frames: &[Vec<u8>]) {
        let mut f = std::fs::File::create(self.path()).unwrap();
        for frame in frames {
            f.write_all(frame).unwrap();
        }
    }

    fn append(&self, frame: &[u8]) {
        let mut f = std::fs::OpenOptions::new()
            .append(true)
            .open(self.path())
            .unwrap();
        f.write_all(frame).unwrap();
    }

    fn key(&self) -> String {
        format!("generic:dsh:{SID}:main")
    }

    fn stored(&self) -> Vec<crate::events::AgentEvent> {
        Db::open(&self.db_path)
            .unwrap()
            .recent_events(1000)
            .unwrap()
    }
}

fn header(id: &str) -> String {
    json!({
        "type": "session",
        "version": 4,
        "id": id,
        "createdAt": now_ms() - 2_000,
        "cwd": CWD,
        "isSeeded": false,
        "delegationDepth": 0
    })
    .to_string()
}

fn header_with_origin(id: &str, origin: &str) -> String {
    json!({
        "type": "session",
        "version": 4,
        "id": id,
        "createdAt": now_ms() - 2_000,
        "cwd": CWD,
        "isSeeded": false,
        "delegationDepth": 1,
        "origin": origin,
        "parentSession": SID
    })
    .to_string()
}

fn prompt(seq: u64, text: &str) -> String {
    json!({
        "type": "user/message",
        "seq": seq,
        "time": now_ms() - 1_000,
        "data": {
            "role": "user",
            "id": format!("msg-{seq}"),
            "source": { "kind": "user" },
            "content": [{ "type": "text", "text": text }]
        }
    })
    .to_string()
}

fn injected_message(seq: u64) -> String {
    json!({
        "type": "user/message",
        "seq": seq,
        "time": now_ms() - 1_000,
        "data": {
            "role": "user",
            "id": format!("msg-{seq}"),
            "source": { "kind": "notice" },
            "content": [{ "type": "text", "text": SECRET_PROMPT }]
        }
    })
    .to_string()
}

fn tool_call(seq: u64, call_id: &str, name: &str) -> String {
    json!({
        "type": "tool/call",
        "seq": seq,
        "time": now_ms() - 900,
        "data": {
            "turn": 1,
            "step": 1,
            "callId": call_id,
            "name": name,
            "arguments": format!("{{\"command\":\"echo {SECRET_OUTPUT}\"}}")
        }
    })
    .to_string()
}

fn tool_result_with(seq: u64, call_id: &str, is_error: Option<bool>) -> String {
    let mut message = json!({
        "role": "tool",
        "id": format!("res-{seq}"),
        "source": { "kind": "tool", "callId": call_id },
        "toolCallId": call_id,
        "content": [{ "type": "text", "text": SECRET_OUTPUT }]
    });
    if let Some(is_error) = is_error {
        message["isError"] = json!(is_error);
    }
    json!({
        "type": "tool/result",
        "seq": seq,
        "time": now_ms() - 800,
        "data": { "turn": 1, "step": 1, "message": message }
    })
    .to_string()
}

fn tool_result(seq: u64, call_id: &str, is_error: bool) -> String {
    tool_result_with(seq, call_id, Some(is_error))
}

fn turn_end(seq: u64, reason: &str) -> String {
    json!({
        "type": "turn/end",
        "seq": seq,
        "time": now_ms() - 700,
        "data": { "turn": 1, "reason": { "kind": reason } }
    })
    .to_string()
}

fn approval_with_tool_name(seq: u64, tool_name: &str) -> String {
    json!({
        "type": "approval/asked",
        "seq": seq,
        "time": now_ms() - 600,
        "data": { "id": format!("approval-{seq}"), "toolName": tool_name, "callId": "call-edit", "reason": SECRET_OUTPUT }
    })
    .to_string()
}

fn approval(seq: u64) -> String {
    approval_with_tool_name(seq, "edit")
}

fn zstd_frame(lines: &[String]) -> Vec<u8> {
    let text = lines.join("\n") + "\n";
    zstd::bulk::compress(text.as_bytes(), 3).unwrap()
}

fn plain_frame(lines: &[String]) -> Vec<u8> {
    (lines.join("\n") + "\n").into_bytes()
}

fn frame(env: &Env, lines: &[String]) -> Vec<u8> {
    if env.compressed {
        zstd_frame(lines)
    } else {
        plain_frame(lines)
    }
}

fn write_session(env: &Env, events: &[String]) {
    env.write(&[frame(env, &[header(SID)]), frame(env, events)]);
}

fn agent(p: &Pipeline, key: &str) -> Option<AgentView> {
    p.manager().lock().unwrap().get(key).cloned()
}

fn count(env: &Env, kind: EventKind) -> usize {
    env.stored().into_iter().filter(|e| e.kind == kind).count()
}

#[test]
fn a_recent_session_with_a_live_dsh_process_appears() {
    let env = Env::new(true);
    write_session(
        &env,
        &[
            prompt(1, SECRET_PROMPT),
            tool_call(2, "call-1", "shell"),
            tool_result(3, "call-1", false),
            turn_end(4, "completed"),
        ],
    );
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());

    let a = agent(&p, &env.key()).expect("a running dsh session appears");
    assert_eq!(a.harness, Harness::Generic);
    assert_eq!(a.workspace.as_deref(), Some(CWD));
    assert_eq!(a.state, AgentState::Completed);

    let stored = env.stored();
    let start = stored
        .iter()
        .find(|e| e.kind == EventKind::SessionStarted)
        .expect("session start");
    assert_eq!(
        (start.evidence, start.source),
        (Evidence::Inferred, EventSource::SessionFile)
    );
    let prompt = stored
        .iter()
        .find(|e| e.kind == EventKind::PromptSubmitted)
        .expect("prompt");
    assert_eq!(
        (prompt.evidence, prompt.source),
        (Evidence::Observed, EventSource::Transcript)
    );
    let call = stored
        .iter()
        .find(|e| e.kind == EventKind::ToolStarted)
        .expect("tool start");
    assert_eq!(
        (call.tool_name.as_deref(), call.evidence),
        (Some("shell"), Evidence::Observed)
    );
    let done = stored
        .iter()
        .find(|e| e.kind == EventKind::ToolFinished)
        .expect("tool finish");
    assert_eq!(done.status, Some(crate::events::ActivityStatus::Succeeded));
    assert!(count(&env, EventKind::TurnCompleted) == 1);
}

#[test]
fn plain_v4_sessions_are_read_too() {
    let env = Env::new(false);
    write_session(&env, &[prompt(1, SECRET_PROMPT), turn_end(2, "completed")]);
    let procs = Procs::with_tui(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert_eq!(agent(&p, &env.key()).unwrap().state, AgentState::Completed);
    assert_eq!(count(&env, EventKind::PromptSubmitted), 1);
}

#[test]
fn the_desktop_app_matches_by_dsh_home_even_from_another_cwd() {
    let env = Env::new(true);
    write_session(&env, &[prompt(1, SECRET_PROMPT), turn_end(2, "completed")]);
    let procs = Procs::with_desktop(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert!(
        agent(&p, &env.key()).is_some(),
        "the desktop process is the same session source"
    );
}

#[test]
fn history_without_a_product_is_skipped() {
    let env = Env::new(true);
    write_session(&env, &[prompt(1, SECRET_PROMPT), turn_end(2, "completed")]);
    let mut p = env.pipeline();
    p.rescan(&Procs::default(), now_ms());
    assert!(p.manager().lock().unwrap().snapshot().is_empty());
    assert!(env.stored().is_empty());
}

#[test]
fn a_stale_session_is_not_live_even_with_a_process() {
    let env = Env::new(true);
    write_session(&env, &[prompt(1, SECRET_PROMPT)]);
    let old = SystemTime::now() - Duration::from_millis(QUIET_END_MS as u64 + 60_000);
    std::fs::File::options()
        .write(true)
        .open(env.path())
        .unwrap()
        .set_modified(old)
        .unwrap();
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert!(p.manager().lock().unwrap().snapshot().is_empty());
}

#[test]
fn a_session_skipped_as_history_starts_from_new_appends() {
    let env = Env::new(true);
    env.write(&[
        frame(&env, &[header(SID)]),
        frame(&env, &[prompt(1, SECRET_PROMPT)]),
    ]);
    let mut p = env.pipeline();
    p.rescan(&Procs::default(), now_ms());
    assert!(env.stored().is_empty(), "the old prompt is history");

    env.append(&frame(
        &env,
        &[tool_call(2, "call-1", "shell"), turn_end(3, "completed")],
    ));
    let procs = Procs::with_dsh(&env.dsh_home());
    p.rescan(&procs, now_ms());
    assert!(
        agent(&p, &env.key()).is_some(),
        "new activity starts the session"
    );
    assert_eq!(
        count(&env, EventKind::PromptSubmitted),
        0,
        "the skipped prompt is not replayed"
    );
    assert_eq!(count(&env, EventKind::ToolStarted), 1);
    assert_eq!(count(&env, EventKind::TurnCompleted), 1);
}

#[test]
fn a_quiet_history_file_starts_from_new_appends_without_replaying() {
    let env = Env::new(true);
    env.write(&[
        frame(&env, &[header(SID)]),
        frame(&env, &[prompt(1, SECRET_PROMPT)]),
    ]);
    let old = SystemTime::now() - Duration::from_millis(QUIET_END_MS as u64 + 60_000);
    std::fs::File::options()
        .write(true)
        .open(env.path())
        .unwrap()
        .set_modified(old)
        .unwrap();

    let mut p = env.pipeline();
    p.rescan(&Procs::default(), now_ms());
    assert!(env.stored().is_empty(), "the quiet log is history");

    // The first read later sees the header for the first time; its old end must be the cursor,
    // not the end of the header frame.
    env.append(&frame(
        &env,
        &[tool_call(2, "call-1", "shell"), turn_end(3, "completed")],
    ));
    p.rescan(&Procs::with_dsh(&env.dsh_home()), now_ms());
    assert!(
        agent(&p, &env.key()).is_some(),
        "new activity starts the session"
    );
    assert_eq!(
        count(&env, EventKind::PromptSubmitted),
        0,
        "the pre-start prompt is not replayed"
    );
    assert_eq!(count(&env, EventKind::ToolStarted), 1);
    assert_eq!(count(&env, EventKind::TurnCompleted), 1);
}

#[test]
fn an_append_is_read_once() {
    let env = Env::new(true);
    write_session(&env, &[prompt(1, SECRET_PROMPT)]);
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert_eq!(count(&env, EventKind::PromptSubmitted), 1);

    env.append(&frame(
        &env,
        &[tool_call(2, "call-1", "shell"), turn_end(3, "completed")],
    ));
    p.on_paths(&[env.path()], &procs, now_ms());
    p.rescan(&procs, now_ms());
    assert_eq!(
        count(&env, EventKind::PromptSubmitted),
        1,
        "the first frame is not read again"
    );
    assert_eq!(count(&env, EventKind::ToolStarted), 1);
    assert_eq!(count(&env, EventKind::TurnCompleted), 1);
}

#[test]
fn a_torn_final_frame_waits_for_the_rest_of_the_append() {
    let env = Env::new(true);
    env.write(&[frame(&env, &[header(SID)])]);
    let events = frame(
        &env,
        &[tool_call(1, "call-1", "shell"), turn_end(2, "completed")],
    );
    let (first, second) = events.split_at(events.len() / 2);
    env.append(first);

    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert_eq!(
        count(&env, EventKind::ToolStarted),
        0,
        "a torn frame is not decoded"
    );
    assert_eq!(count(&env, EventKind::TurnCompleted), 0);

    env.append(second);
    p.rescan(&procs, now_ms());
    assert_eq!(
        count(&env, EventKind::ToolStarted),
        1,
        "the completed frame is decoded once"
    );
    assert_eq!(count(&env, EventKind::TurnCompleted), 1);
}

#[test]
fn a_corrupt_frame_between_valid_frames_is_skipped() {
    let env = Env::new(true);
    env.write(&[
        frame(&env, &[header(SID)]),
        frame(&env, &[prompt(1, SECRET_PROMPT)]),
    ]);
    env.append(b"this is not a zstd frame");
    env.append(&frame(
        &env,
        &[tool_call(2, "call-1", "shell"), turn_end(3, "completed")],
    ));

    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert_eq!(count(&env, EventKind::PromptSubmitted), 1);
    assert_eq!(
        count(&env, EventKind::ToolStarted),
        1,
        "the valid frame after corrupt bytes is still read"
    );
    assert_eq!(count(&env, EventKind::TurnCompleted), 1);
}

#[test]
fn a_corrupt_gap_larger_than_the_first_read_is_skipped() {
    let env = Env::new(true);
    env.write(&[
        frame(&env, &[header(SID)]),
        frame(&env, &[prompt(1, SECRET_PROMPT)]),
    ]);
    env.append(&vec![b'x'; 3 * 1024 * 1024]);
    env.append(&frame(
        &env,
        &[tool_call(2, "call-1", "shell"), turn_end(3, "completed")],
    ));

    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert_eq!(count(&env, EventKind::PromptSubmitted), 1);
    assert_eq!(count(&env, EventKind::ToolStarted), 1);
    assert_eq!(count(&env, EventKind::TurnCompleted), 1);
}

#[test]
fn a_corrupt_tail_does_not_block_a_later_append() {
    let env = Env::new(true);
    env.write(&[
        frame(&env, &[header(SID)]),
        frame(&env, &[prompt(1, SECRET_PROMPT)]),
    ]);
    env.append(b"corrupt tail without a frame");

    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert_eq!(count(&env, EventKind::PromptSubmitted), 1);
    assert_eq!(count(&env, EventKind::ToolStarted), 0);

    env.append(&frame(
        &env,
        &[tool_call(2, "call-1", "shell"), turn_end(3, "completed")],
    ));
    p.rescan(&procs, now_ms());
    assert_eq!(
        count(&env, EventKind::ToolStarted),
        1,
        "the cursor advanced past/waited on the corrupt tail and read the new frame"
    );
}

#[test]
fn reading_the_same_log_twice_dedupes() {
    let env = Env::new(true);
    write_session(
        &env,
        &[
            prompt(1, SECRET_PROMPT),
            tool_call(2, "call-1", "shell"),
            turn_end(3, "completed"),
        ],
    );
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert_eq!(count(&env, EventKind::ToolStarted), 1);

    // A restart reads the same log from the start; storage dedupe keeps each event once.
    let mut second = env.pipeline();
    second.rescan(&procs, now_ms());
    assert_eq!(count(&env, EventKind::ToolStarted), 1);
    assert_eq!(count(&env, EventKind::TurnCompleted), 1);
}

#[test]
fn a_failed_tool_result_is_a_failed_tool() {
    let env = Env::new(true);
    write_session(
        &env,
        &[
            tool_call(1, "call-1", "shell"),
            tool_result(2, "call-1", true),
        ],
    );
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    let failed = env
        .stored()
        .into_iter()
        .find(|e| e.kind == EventKind::ToolFailed)
        .expect("failed tool");
    assert_eq!(failed.status, Some(crate::events::ActivityStatus::Failed));
}

#[test]
fn a_missing_tool_error_is_not_reported_as_success() {
    let env = Env::new(true);
    write_session(
        &env,
        &[
            tool_call(1, "call-1", "shell"),
            tool_result_with(2, "call-1", None),
        ],
    );
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    let finished = env
        .stored()
        .into_iter()
        .find(|e| e.kind == EventKind::ToolFinished)
        .expect("finished tool");
    assert_eq!(
        finished.status, None,
        "an absent isError must not become Succeeded"
    );
}

#[test]
fn oversized_tool_metadata_is_not_stored() {
    let env = Env::new(true);
    let huge_id = "i".repeat(10_000);
    let huge_name = "n".repeat(10_000);
    write_session(
        &env,
        &[
            tool_call(1, &huge_id, "shell"),
            tool_call(2, "call-2", &huge_name),
        ],
    );
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert_eq!(
        count(&env, EventKind::ToolStarted),
        0,
        "oversized call ids and tool names are dropped"
    );
    assert!(
        env.stored()
            .iter()
            .all(|event| event.dedupe_key.len() < 512),
        "no unbounded tool id reaches a dedupe key"
    );
}

#[test]
fn an_oversized_approval_tool_name_is_omitted() {
    let env = Env::new(true);
    write_session(&env, &[approval_with_tool_name(1, &"a".repeat(10_000))]);
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    let ev = env
        .stored()
        .into_iter()
        .find(|e| e.kind == EventKind::PermissionRequested)
        .expect("permission request");
    assert_eq!(ev.tool_name, None);
}

#[test]
fn an_approval_request_is_permission_required() {
    let env = Env::new(true);
    write_session(&env, &[approval(1)]);
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    let a = agent(&p, &env.key()).expect("agent");
    assert_eq!(a.state, AgentState::PermissionRequired);
    let ev = env
        .stored()
        .into_iter()
        .find(|e| e.kind == EventKind::PermissionRequested)
        .expect("permission");
    assert_eq!(
        (ev.tool_name.as_deref(), ev.evidence),
        (Some("edit"), Evidence::Observed)
    );
}

#[test]
fn an_errored_turn_is_an_error_state() {
    let env = Env::new(true);
    write_session(&env, &[turn_end(1, "error")]);
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert_eq!(agent(&p, &env.key()).unwrap().state, AgentState::Error);
}

#[test]
fn a_process_exit_ends_the_session_inferred() {
    let env = Env::new(true);
    write_session(&env, &[prompt(1, SECRET_PROMPT)]);
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert!(agent(&p, &env.key()).is_some());

    p.on_process(&ProcessDiff::default(), &Procs::default(), now_ms() + 1_000);
    let ended = env
        .stored()
        .into_iter()
        .find(|e| e.kind == EventKind::SessionEnded)
        .expect("inferred end");
    assert_eq!(
        (ended.evidence, ended.source),
        (Evidence::Inferred, EventSource::Process)
    );
}

#[test]
fn an_open_tool_is_failed_inferred_when_the_process_goes() {
    let env = Env::new(true);
    write_session(&env, &[tool_call(1, "call-1", "shell")]);
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert_eq!(count(&env, EventKind::ToolStarted), 1);

    p.on_process(&ProcessDiff::default(), &Procs::default(), now_ms() + 1_000);
    let failed = env
        .stored()
        .into_iter()
        .find(|e| e.kind == EventKind::ToolFailed)
        .expect("inferred finish");
    assert_eq!(
        (failed.evidence, failed.tool_name.as_deref()),
        (Evidence::Inferred, Some("shell"))
    );
}

#[test]
fn prompt_and_tool_output_text_is_never_stored() {
    let env = Env::new(true);
    write_session(
        &env,
        &[
            prompt(1, SECRET_PROMPT),
            tool_call(2, "call-1", "shell"),
            tool_result(3, "call-1", false),
            approval(4),
        ],
    );
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    let all: String = env.stored().iter().map(|e| format!("{e:?}")).collect();
    assert!(!all.contains(SECRET_PROMPT), "no prompt text");
    assert!(
        !all.contains(SECRET_OUTPUT),
        "no tool input, output or approval reason"
    );
}

#[test]
fn injected_messages_are_not_prompts() {
    let env = Env::new(true);
    write_session(&env, &[injected_message(1)]);
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert_eq!(count(&env, EventKind::PromptSubmitted), 0);
}

#[test]
fn subagent_and_side_sessions_are_left_to_their_parent_scope() {
    for origin in ["subagent", "side"] {
        let env = Env::new(true);
        env.write(&[
            frame(&env, &[header_with_origin(OTHER_SID, origin)]),
            frame(&env, &[prompt(1, SECRET_PROMPT)]),
        ]);
        let procs = Procs::with_dsh(&env.dsh_home());
        let mut p = env.pipeline();
        p.rescan(&procs, now_ms());
        assert!(
            p.manager().lock().unwrap().snapshot().is_empty(),
            "{origin} sessions are out of this adapter's scope"
        );
    }
}

#[test]
fn an_unknown_version_or_filename_is_ignored() {
    let env = Env::new(true);
    // A v4 filename with a v5 header is not a supported record.
    env.write(&[frame(&env, &[json!({"type":"session","version":5,"id":SID,"createdAt":now_ms(),"cwd":CWD,"isSeeded":false,"delegationDepth":0}).to_string()])]);
    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert!(p.manager().lock().unwrap().snapshot().is_empty());

    let other = Env::new(true);
    let old = other.session_dir.join("session.v3.jsonl.zstd");
    std::fs::write(&old, zstd_frame(&[header(SID)])).unwrap();
    let mut p = other.pipeline();
    p.rescan(&Procs::with_dsh(&other.dsh_home()), now_ms());
    assert!(p.manager().lock().unwrap().snapshot().is_empty());
}

#[test]
fn a_product_starting_later_finds_the_recent_file() {
    let env = Env::new(true);
    write_session(&env, &[prompt(1, SECRET_PROMPT)]);
    let mut p = env.pipeline();
    p.rescan(&Procs::default(), now_ms());
    assert!(env.stored().is_empty());

    // The file is still fresh; a dsh process appearing now makes it live.
    let procs = Procs::with_dsh(&env.dsh_home());
    p.on_process(&ProcessDiff::default(), &procs, now_ms());
    assert!(agent(&p, &env.key()).is_some());
}

#[test]
fn a_product_starting_while_the_watcher_is_active_forces_a_full_scan() {
    let env = Env::new(true);
    write_session(&env, &[prompt(1, SECRET_PROMPT)]);
    let mut p = env.pipeline();
    p.set_watcher_active(true);
    p.rescan(&Procs::default(), now_ms());
    assert!(env.stored().is_empty());

    let procs = Procs::with_dsh(&env.dsh_home());
    p.on_process(&ProcessDiff::default(), &procs, now_ms() + 1_000);
    assert!(
        agent(&p, &env.key()).is_some(),
        "a product start forces a full scan even with the watcher active"
    );
}

#[test]
fn a_custom_dsh_home_is_learned_from_the_process() {
    let base = tempfile::tempdir().unwrap();
    let dsh = tempfile::tempdir().unwrap();
    let db_dir = tempfile::tempdir().unwrap();
    let dir = dsh
        .path()
        .join("sessions")
        .join("--D-Work-demo-app--")
        .join(SID);
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join("session.v4.jsonl.zstd");
    let mut bytes = zstd_frame(&[header(SID)]);
    bytes.extend(zstd_frame(&[
        prompt(1, SECRET_PROMPT),
        turn_end(2, "completed"),
    ]));
    std::fs::write(&file, bytes).unwrap();

    let procs = Procs {
        dsh: vec![ProductProcess {
            pid: 62,
            start_unix_s: 0,
            cwd: Some(PathBuf::from(CWD)),
            config_dir: Some(dsh.path().to_path_buf()),
        }],
        ..Default::default()
    };
    let mut p = Pipeline::new(
        Db::open(&db_dir.path().join("t.db")).unwrap(),
        vec![Box::new(DeepSeekAdapter::new(base.path()))],
    )
    .unwrap();
    p.rescan(&procs, now_ms());
    assert!(
        agent(&p, &format!("generic:dsh:{SID}:main")).is_some(),
        "DSH_HOME from the process is followed"
    );
}

#[test]
fn a_torn_plain_line_waits_and_is_read_once() {
    let env = Env::new(false);
    env.write(&[frame(&env, &[header(SID)])]);
    let events = frame(&env, &[prompt(1, SECRET_PROMPT)]);
    let (first, second) = events.split_at(events.len() / 2);
    env.append(first);

    let procs = Procs::with_dsh(&env.dsh_home());
    let mut p = env.pipeline();
    p.rescan(&procs, now_ms());
    assert_eq!(
        count(&env, EventKind::PromptSubmitted),
        0,
        "a half-written line is not parsed"
    );

    env.append(second);
    p.rescan(&procs, now_ms());
    p.rescan(&procs, now_ms());
    assert_eq!(
        count(&env, EventKind::PromptSubmitted),
        1,
        "the complete line is read once"
    );
}

#[test]
fn approval_record_parses_directly() {
    let mut state = FileState {
        session_id: Some(format!("dsh:{SID}")),
        ..Default::default()
    };
    let mut out = Vec::new();
    process_line(&approval(7), &mut state, now_ms(), &mut out);
    assert_eq!(out.len(), 1, "the approval record becomes one event");
    assert_eq!(out[0].kind, EventKind::PermissionRequested);
}

#[test]
fn no_process_is_reported_for_a_history_session() {
    let env = Env::new(true);
    write_session(&env, &[prompt(1, SECRET_PROMPT)]);
    let mut p = env.pipeline();
    p.rescan(&Procs::default(), now_ms());
    assert!(env.stored().is_empty());
}
