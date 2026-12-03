//! Synthetic Pi and OMP session files. No real transcript or prompt text is used.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use serde_json::{Value, json};

use super::*;
use crate::events::AgentState;
use crate::monitor::process::ProcessQuery;
use crate::monitor::tailer::Tailer;

const T: i64 = 1_795_514_000_000;
const CWD: &str = r"D:\Work\demo-app";

struct NoProcs;

impl ProcessQuery for NoProcs {
    fn alive(&self, _pid: u32, _start_unix_s: Option<i64>) -> bool {
        false
    }
}

fn product(flavor: Flavor, cwd: &str) -> (Flavor, LiveProduct) {
    (
        flavor,
        LiveProduct {
            pid: 7,
            start_unix_s: 100,
            cwd: Some(PathBuf::from(cwd)),
            config_dir: None,
        },
    )
}

fn write(home: &Path, flavor: Flavor, name: &str, lines: &[String]) -> PathBuf {
    let dir = match flavor {
        Flavor::Pi => home.join(".pi/agent/sessions/--D-Work-demo-app--"),
        Flavor::Omp => home.join(".omp/agent/sessions/D-Work-demo-app"),
    };
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join(name);
    let mut body = lines.join("\n");
    body.push('\n');
    std::fs::write(&path, body).unwrap();
    path
}

fn set_age(path: &Path, age: Duration) {
    std::fs::File::options()
        .write(true)
        .open(path)
        .unwrap()
        .set_modified(SystemTime::now() - age)
        .unwrap();
}

fn header(_flavor: Flavor, id: &str) -> String {
    json!({
        "type": "session",
        "version": 3,
        "id": id,
        "timestamp": "2026-12-01T00:00:00Z",
        "cwd": CWD
    })
    .to_string()
}

fn omp_title(title: &str) -> String {
    let mut value = json!({"type": "title", "v": 1, "title": title, "updatedAt": "2026-12-01T00:00:00Z", "pad": ""});
    let base = serde_json::to_string(&value).unwrap();
    let pad = 255usize.saturating_sub(base.len());
    value["pad"] = json!(" ".repeat(pad));
    let line = serde_json::to_string(&value).unwrap();
    assert_eq!(line.len() + 1, 256, "OMP title slot is 256 bytes including its newline");
    line
}

fn message(id: &str, parent: Option<&str>, at: &str, message: Value) -> String {
    json!({"type": "message", "id": id, "parentId": parent, "timestamp": at, "message": message}).to_string()
}

fn adapter(home: &Path) -> PiAdapter {
    PiAdapter::new(home)
}

fn poll_with_tailer(
    adapter: &mut PiAdapter,
    tailer: &mut Tailer,
    products: &[(Flavor, LiveProduct)],
    now_ms: i64,
) -> Vec<AgentEvent> {
    let mut ctx = SourceCtx {
        tailer,
        procs: &NoProcs,
        now_ms,
        restored_agents: &HashSet::new(),
        watcher_active: false,
    };
    let mut out = Vec::new();
    adapter.poll_with_products(&mut ctx, products, &mut out);
    out
}

fn poll(adapter: &mut PiAdapter, home: &Path, products: &[(Flavor, LiveProduct)], now_ms: i64) -> Vec<AgentEvent> {
    let mut tailer = Tailer::new(Default::default());
    let out = poll_with_tailer(adapter, &mut tailer, products, now_ms);
    let _ = home;
    out
}

#[test]
fn a_pi_session_becomes_events_without_prompt_or_result_text() {
    let home = tempfile::tempdir().unwrap();
    let lines = vec![
        header(Flavor::Pi, "s1"),
        message("e1", None, "2026-12-01T00:00:01Z", json!({"role": "user", "content": "secret prompt"})),
        message(
            "e2",
            Some("e1"),
            "2026-12-01T00:00:02Z",
            json!({
                "role": "assistant",
                "model": "pi-model",
                "content": [{"type": "toolCall", "id": "c1", "name": "read", "arguments": {"path": "src/a.rs"}}],
                "stopReason": "toolUse"
            }),
        ),
        message(
            "e3",
            Some("e2"),
            "2026-12-01T00:00:03Z",
            json!({
                "role": "toolResult",
                "toolCallId": "c1",
                "toolName": "read",
                "content": [{"type": "text", "text": "secret result"}],
                "isError": false
            }),
        ),
        message(
            "e4",
            Some("e3"),
            "2026-12-01T00:00:04Z",
            json!({"role": "assistant", "content": [{"type": "text", "text": "secret answer"}], "stopReason": "stop"}),
        ),
    ];
    write(home.path(), Flavor::Pi, "2026-12-01T00-00-00_s1.jsonl", &lines);
    let mut a = adapter(home.path());
    let out = poll(&mut a, home.path(), &[product(Flavor::Pi, CWD)], T);

    let kinds: Vec<EventKind> = out.iter().map(|e| e.kind).collect();
    assert_eq!(
        kinds,
        [
            EventKind::SessionStarted,
            EventKind::PromptSubmitted,
            EventKind::ToolStarted,
            EventKind::ToolFinished,
            EventKind::TurnCompleted
        ]
    );
    let start = &out[0];
    assert_eq!((start.harness, start.session_id.as_str()), (Harness::Generic, "pi:s1"));
    assert_eq!(start.workspace.as_deref(), Some(CWD));
    assert_eq!(start.evidence, Evidence::Inferred);
    let started = &out[2];
    assert_eq!((started.state, started.evidence, started.tool_name.as_deref()), (Some(AgentState::Reading), Evidence::Observed, Some("read")));
    assert_eq!(started.target.as_deref(), Some("src/a.rs"));
    assert_eq!(started.model.as_deref(), Some("pi-model"));
    let finished = &out[3];
    assert_eq!((finished.kind, finished.status), (EventKind::ToolFinished, Some(ActivityStatus::Succeeded)));
    assert!(!out.iter().any(|e| e.target.as_deref().is_some_and(|t| t.contains("secret"))));
}

#[test]
fn an_omp_title_slot_is_skipped_and_names_the_session() {
    let home = tempfile::tempdir().unwrap();
    let lines = vec![
        omp_title("My OMP work"),
        header(Flavor::Omp, "s2"),
        message("e1", None, "2026-12-01T00:00:01Z", json!({"role": "user", "content": "secret prompt"})),
    ];
    write(home.path(), Flavor::Omp, "2026-12-01T00-00-00_s2.jsonl", &lines);
    let mut a = adapter(home.path());
    let out = poll(&mut a, home.path(), &[product(Flavor::Omp, CWD)], T);

    assert_eq!(out.len(), 2, "{out:?}");
    assert_eq!(out[0].session_id, "omp:s2");
    assert_eq!(out[0].agent_name.as_deref(), Some("My OMP work"));
    assert_eq!(out[1].kind, EventKind::PromptSubmitted);
}

#[test]
fn a_recent_file_without_a_running_product_is_history() {
    let home = tempfile::tempdir().unwrap();
    write(
        home.path(),
        Flavor::Pi,
        "2026-12-01T00-00-00_s1.jsonl",
        &[header(Flavor::Pi, "s1"), message("e1", None, "2026-12-01T00:00:01Z", json!({"role": "user"}))],
    );
    let mut a = adapter(home.path());
    assert!(poll(&mut a, home.path(), &[], T).is_empty());
}

#[test]
fn a_product_in_another_folder_does_not_own_the_session() {
    let home = tempfile::tempdir().unwrap();
    write(
        home.path(),
        Flavor::Pi,
        "2026-12-01T00-00-00_s1.jsonl",
        &[header(Flavor::Pi, "s1"), message("e1", None, "2026-12-01T00:00:01Z", json!({"role": "user"}))],
    );
    let mut a = adapter(home.path());
    assert!(poll(&mut a, home.path(), &[product(Flavor::Pi, r"D:\Work\other")], T).is_empty());
}

#[test]
fn a_fresh_mtime_on_old_content_is_still_history() {
    let home = tempfile::tempdir().unwrap();
    let old = json!({
        "type": "session",
        "version": 3,
        "id": "s1",
        "timestamp": "2020-01-01T00:00:00Z",
        "cwd": CWD
    })
    .to_string();
    let prompt = json!({
        "type": "message",
        "id": "e1",
        "parentId": null,
        "timestamp": "2020-01-01T00:00:01Z",
        "message": {"role": "user", "content": "old prompt"}
    })
    .to_string();
    write(home.path(), Flavor::Pi, "2026-12-01T00-00-00_s1.jsonl", &[old, prompt]);
    let mut a = adapter(home.path());
    assert!(poll(&mut a, home.path(), &[product(Flavor::Pi, CWD)], T).is_empty());
}

#[test]
fn a_duplicate_entry_keeps_the_same_dedupe_key() {
    let home = tempfile::tempdir().unwrap();
    let line = message(
        "e2",
        None,
        "2026-12-01T00:00:02Z",
        json!({
            "role": "assistant",
            "content": [{"type": "toolCall", "id": "c1", "name": "read", "arguments": {"path": "src/a.rs"}}],
            "stopReason": "toolUse"
        }),
    );
    write(
        home.path(),
        Flavor::Pi,
        "2026-12-01T00-00-00_s1.jsonl",
        &[header(Flavor::Pi, "s1"), line.clone(), line],
    );
    let mut a = adapter(home.path());
    let out = poll(&mut a, home.path(), &[product(Flavor::Pi, CWD)], T);
    let starts: Vec<&AgentEvent> = out.iter().filter(|e| e.kind == EventKind::ToolStarted).collect();
    assert_eq!(starts.len(), 2);
    assert_eq!(starts[0].dedupe_key, starts[1].dedupe_key, "the pipeline stores one");
}

#[test]
fn an_error_tool_result_is_tool_failed() {
    let home = tempfile::tempdir().unwrap();
    write(
        home.path(),
        Flavor::Pi,
        "2026-12-01T00-00-00_s1.jsonl",
        &[
            header(Flavor::Pi, "s1"),
            message(
                "e2",
                None,
                "2026-12-01T00:00:02Z",
                json!({
                    "role": "assistant",
                    "content": [{"type": "toolCall", "id": "c1", "name": "bash", "arguments": {"command": "false"}}],
                    "stopReason": "toolUse"
                }),
            ),
            message(
                "e3",
                None,
                "2026-12-01T00:00:03Z",
                json!({"role": "toolResult", "toolCallId": "c1", "toolName": "bash", "isError": true}),
            ),
        ],
    );
    let mut a = adapter(home.path());
    let out = poll(&mut a, home.path(), &[product(Flavor::Pi, CWD)], T);
    let failed = out.iter().find(|e| e.kind == EventKind::ToolFailed).expect("a failed tool");
    assert_eq!(failed.status, Some(ActivityStatus::Failed));
}

#[test]
fn a_tool_result_without_is_error_does_not_claim_success() {
    let home = tempfile::tempdir().unwrap();
    write(
        home.path(),
        Flavor::Pi,
        "2026-12-01T00-00-00_s1.jsonl",
        &[
            header(Flavor::Pi, "s1"),
            message(
                "e2",
                None,
                "2026-12-01T00:00:02Z",
                json!({
                    "role": "assistant",
                    "content": [{"type": "toolCall", "id": "c1", "name": "read", "arguments": {"path": "src/a.rs"}}],
                    "stopReason": "toolUse"
                }),
            ),
            message(
                "e3",
                None,
                "2026-12-01T00:00:03Z",
                json!({"role": "toolResult", "toolCallId": "c1", "toolName": "read"}),
            ),
        ],
    );
    let mut a = adapter(home.path());
    let out = poll(&mut a, home.path(), &[product(Flavor::Pi, CWD)], T);
    let finished = out.iter().find(|e| e.kind == EventKind::ToolFinished).expect("a finished tool");
    assert_eq!(finished.status, None, "the file did not say whether it succeeded");
}

#[test]
fn a_session_ends_when_its_product_exits() {
    let home = tempfile::tempdir().unwrap();
    write(
        home.path(),
        Flavor::Pi,
        "2026-12-01T00-00-00_s1.jsonl",
        &[header(Flavor::Pi, "s1"), message("e1", None, "2026-12-01T00:00:01Z", json!({"role": "user"}))],
    );
    let mut a = adapter(home.path());
    poll(&mut a, home.path(), &[product(Flavor::Pi, CWD)], T);
    let out = poll(&mut a, home.path(), &[], T + 1_000);
    assert!(out.iter().any(|e| e.kind == EventKind::SessionEnded && e.session_id == "pi:s1"));
    assert_eq!(a.live_agents(), Vec::<(String, String)>::new());
}

#[test]
fn a_quiet_session_ends_while_the_product_still_runs() {
    let home = tempfile::tempdir().unwrap();
    write(
        home.path(),
        Flavor::Pi,
        "2026-12-01T00-00-00_s1.jsonl",
        &[header(Flavor::Pi, "s1"), message("e1", None, "2026-12-01T00:00:01Z", json!({"role": "user"}))],
    );
    let mut a = adapter(home.path());
    let mut tailer = Tailer::new(Default::default());
    poll_with_tailer(&mut a, &mut tailer, &[product(Flavor::Pi, CWD)], T);
    let out = poll_with_tailer(&mut a, &mut tailer, &[product(Flavor::Pi, CWD)], T + QUIET_END_MS + 1);
    let ended = out.iter().find(|e| e.kind == EventKind::SessionEnded).expect("quiet end");
    assert_eq!(ended.source, EventSource::Transcript);
    assert_eq!(ended.evidence, Evidence::Inferred);
}

#[test]
fn a_custom_config_dir_adds_a_watched_root() {
    let home = tempfile::tempdir().unwrap();
    let config = home.path().join("custom-pi");
    let sessions = config.join("sessions");
    std::fs::create_dir_all(&sessions).unwrap();
    let mut a = adapter(home.path());
    let mut p = product(Flavor::Pi, CWD);
    p.1.config_dir = Some(config.clone());
    let mut tailer = Tailer::new(Default::default());
    let mut ctx = SourceCtx {
        tailer: &mut tailer,
        procs: &NoProcs,
        now_ms: T,
        restored_agents: &HashSet::new(),
        watcher_active: false,
    };
    let mut out = Vec::new();
    a.poll_with_products(&mut ctx, &[p], &mut out);
    assert!(a.watch_roots().contains(&sessions));
    assert!(a.take_new_roots().contains(&sessions));
}

#[test]
fn two_renames_at_the_same_millisecond_keep_distinct_dedupe_keys() {
    let home = tempfile::tempdir().unwrap();
    let at = "2026-12-01T00:00:01Z";
    let rename = |name: &str| json!({"type": "session_info", "name": name, "timestamp": at}).to_string();
    write(
        home.path(),
        Flavor::Pi,
        "2026-12-01T00-00-00_s1.jsonl",
        &[header(Flavor::Pi, "s1"), rename("First task"), rename("Second task")],
    );
    let mut a = adapter(home.path());
    let out = poll(&mut a, home.path(), &[product(Flavor::Pi, CWD)], T);
    let renames: Vec<&AgentEvent> = out.iter().filter(|e| e.kind == EventKind::AgentRenamed).collect();
    assert_eq!(renames.len(), 2);
    assert_ne!(renames[0].dedupe_key, renames[1].dedupe_key, "both renames must be stored");
    assert_eq!(renames.iter().map(|e| e.agent_name.as_deref()).collect::<Vec<_>>(), [Some("First task"), Some("Second task")]);
}

#[test]
fn an_old_file_with_one_new_line_replays_only_the_new_event() {
    let home = tempfile::tempdir().unwrap();
    let old_header = json!({"type": "session", "version": 3, "id": "s1", "timestamp": "2020-01-01T00:00:00Z", "cwd": CWD}).to_string();
    let old_prompt = message("e1", None, "2020-01-01T00:00:01Z", json!({"role": "user", "content": "old prompt"}));
    let new_prompt = message("e2", Some("e1"), "2026-12-01T00:00:05Z", json!({"role": "user", "content": "new prompt"}));
    write(home.path(), Flavor::Pi, "2026-12-01T00-00-00_s1.jsonl", &[old_header, old_prompt, new_prompt]);
    let mut a = adapter(home.path());
    let out = poll(&mut a, home.path(), &[product(Flavor::Pi, CWD)], T);
    let prompts: Vec<&AgentEvent> = out.iter().filter(|e| e.kind == EventKind::PromptSubmitted).collect();
    assert_eq!(prompts.len(), 1, "only the new line is current: {out:?}");
    assert_eq!(prompts[0].dedupe_key, "pi:s1:main:entry:e2:prompt");
    assert_eq!(out[0].kind, EventKind::SessionStarted, "the session starts at the current event");
    assert_eq!(out[0].ts_ms, prompts[0].ts_ms);
}

#[test]
fn a_long_history_keeps_the_newest_session_file() {
    let home = tempfile::tempdir().unwrap();
    let dir = home.path().join(".pi/agent/sessions/--D-Work-demo-app--");
    std::fs::create_dir_all(&dir).unwrap();
    let oldest = Duration::from_secs(3_600);
    for i in 0..600 {
        let path = dir.join(format!("2026-01-01T00-00-{i:02}_old{i}.jsonl"));
        std::fs::write(&path, "").unwrap();
        set_age(&path, oldest);
    }
    let newest = dir.join("2026-12-01T00-00-00_new.jsonl");
    std::fs::write(&newest, "").unwrap();
    let a = adapter(home.path());
    let files = a.files_for(Flavor::Pi);
    assert_eq!(files.len(), MAX_FILES_PER_SCAN);
    assert_eq!(files[0], newest, "the file being written now must survive the cap");
}

#[test]
fn a_stale_file_in_a_live_folder_does_not_become_live() {
    let home = tempfile::tempdir().unwrap();
    let old = write(
        home.path(),
        Flavor::Pi,
        "2026-12-01T00-00-00_old.jsonl",
        &[header(Flavor::Pi, "old"), message("e1", None, "2026-12-01T00:00:01Z", json!({"role": "user"}))],
    );
    set_age(&old, Duration::from_secs(5 * 60));
    write(
        home.path(),
        Flavor::Pi,
        "2026-12-01T00-00-01_new.jsonl",
        &[header(Flavor::Pi, "new"), message("e2", None, "2026-12-01T00:00:02Z", json!({"role": "user"}))],
    );
    let mut a = adapter(home.path());
    let out = poll(&mut a, home.path(), &[product(Flavor::Pi, CWD)], T);
    let started: Vec<&str> = out.iter().filter(|e| e.kind == EventKind::SessionStarted).map(|e| e.session_id.as_str()).collect();
    assert_eq!(started, ["pi:new"]);
    assert!(!a.live_agents().iter().any(|(sid, _)| sid == "pi:old"));
}

#[test]
fn long_tool_ids_and_names_are_bounded_and_still_pair() {
    let home = tempfile::tempdir().unwrap();
    let id = "i".repeat(5_000);
    let name = "n".repeat(5_000);
    write(
        home.path(),
        Flavor::Pi,
        "2026-12-01T00-00-00_s1.jsonl",
        &[
            header(Flavor::Pi, "s1"),
            message(
                "e1",
                None,
                "2026-12-01T00:00:01Z",
                json!({
                    "role": "assistant",
                    "content": [{"type": "toolCall", "id": id, "name": name, "arguments": {"path": "src/a.rs"}}],
                    "stopReason": "toolUse"
                }),
            ),
            message(
                "e2",
                None,
                "2026-12-01T00:00:02Z",
                json!({"role": "toolResult", "toolCallId": id, "toolName": name, "isError": false}),
            ),
        ],
    );
    let mut a = adapter(home.path());
    let out = poll(&mut a, home.path(), &[product(Flavor::Pi, CWD)], T);
    let started = out.iter().find(|e| e.kind == EventKind::ToolStarted).expect("started");
    let finished = out.iter().find(|e| e.kind == EventKind::ToolFinished).expect("finished");
    assert!(started.tool_name.as_deref().is_some_and(|n| n.chars().count() <= MAX_TOOL_NAME_CHARS));
    assert!(finished.tool_name.as_deref().is_some_and(|n| n.chars().count() <= MAX_TOOL_NAME_CHARS));
    assert!(started.dedupe_key.len() < 400, "{}", started.dedupe_key.len());
    assert!(!started.tool_name.as_deref().unwrap().chars().any(char::is_control));
    assert_eq!(started.tool_name, finished.tool_name, "the result still pairs with its call");
}

#[test]
fn one_assistant_line_stops_after_the_tool_call_cap() {
    let home = tempfile::tempdir().unwrap();
    let calls: Vec<Value> = (0..100)
        .map(|i| json!({"type": "toolCall", "id": format!("c{i}"), "name": "read", "arguments": {"path": "src/a.rs"}}))
        .collect();
    write(
        home.path(),
        Flavor::Pi,
        "2026-12-01T00-00-00_s1.jsonl",
        &[
            header(Flavor::Pi, "s1"),
            message("e1", None, "2026-12-01T00:00:01Z", json!({"role": "assistant", "content": calls, "stopReason": "toolUse"})),
        ],
    );
    let mut a = adapter(home.path());
    let out = poll(&mut a, home.path(), &[product(Flavor::Pi, CWD)], T);
    assert_eq!(out.iter().filter(|e| e.kind == EventKind::ToolStarted).count(), MAX_TOOL_CALLS_PER_ENTRY);
}

#[test]
fn the_directory_walk_is_depth_bounded() {
    let home = tempfile::tempdir().unwrap();
    let shallow = home.path().join(".pi/agent/sessions/shallow");
    std::fs::create_dir_all(&shallow).unwrap();
    std::fs::write(shallow.join("ok.jsonl"), "").unwrap();
    let deep = home.path().join(".pi/agent/sessions/a/b/c/d/e/f/g/h");
    std::fs::create_dir_all(&deep).unwrap();
    std::fs::write(deep.join("too-deep.jsonl"), "").unwrap();
    let a = adapter(home.path());
    let files = a.files_for(Flavor::Pi);
    assert!(files.iter().any(|p| p.ends_with("shallow/ok.jsonl")), "{files:?}");
    assert!(!files.iter().any(|p| p.ends_with("too-deep.jsonl")), "{files:?}");
}

#[test]
fn an_unknown_header_or_version_is_ignored() {
    let home = tempfile::tempdir().unwrap();
    write(
        home.path(),
        Flavor::Pi,
        "2026-12-01T00-00-00_bad.jsonl",
        &[json!({"type": "session", "version": 99, "id": "bad", "cwd": CWD}).to_string()],
    );
    let mut a = adapter(home.path());
    assert!(poll(&mut a, home.path(), &[product(Flavor::Pi, CWD)], T).is_empty());
}
