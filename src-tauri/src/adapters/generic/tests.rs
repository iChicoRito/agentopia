//! The generic adapter through the whole pipeline: unified events from the pipe, and presence-only
//! agents for processes that match a user's signature.

use std::path::PathBuf;

use serde_json::{Value, json};

use super::{GenericAdapter, parse_signatures};
use crate::adapters::claude::QUIET_END_MS;
use crate::events::{AgentState, AgentView, EventKind, EventSource, Evidence, Harness};
use crate::monitor::pipe_server::HookMessage;
use crate::monitor::pipeline::Pipeline;
use crate::monitor::process::{ProcInfo, ProcessDiff, ProcessQuery};
use crate::storage::Db;

const T: i64 = 1_795_514_000_000;

struct NoProcs;

impl ProcessQuery for NoProcs {
    fn alive(&self, _pid: u32, _start_unix_s: Option<i64>) -> bool {
        false
    }
}

struct Env {
    db_path: PathBuf,
    _db_dir: tempfile::TempDir,
}

impl Env {
    fn new() -> Env {
        let db_dir = tempfile::tempdir().unwrap();
        Env { db_path: db_dir.path().join("t.db"), _db_dir: db_dir }
    }

    fn pipeline(&self) -> Pipeline {
        Pipeline::new(Db::open(&self.db_path).unwrap(), vec![Box::new(GenericAdapter::new())]).unwrap()
    }

    fn stored(&self) -> Vec<crate::events::AgentEvent> {
        Db::open(&self.db_path).unwrap().recent_events(1000).unwrap()
    }
}

fn send(p: &mut Pipeline, at: i64, payload: Value) {
    p.on_hook(&HookMessage { harness: Harness::Generic, received_at_ms: at, payload }, &NoProcs, at);
}

fn agent(p: &Pipeline, key: &str) -> Option<AgentView> {
    p.manager().lock().unwrap().get(key).cloned()
}

fn deepseek(pid: u32) -> ProcInfo {
    ProcInfo {
        pid,
        parent_pid: None,
        harness: Harness::Generic,
        start_unix_s: 0,
        cwd: Some(PathBuf::from(r"D:\Work\demo-app")),
        env_config_dir: None,
        tool: Some("deepseek".into()),
    }
}

#[test]
fn a_generic_event_from_the_pipe_becomes_an_agent_event() {
    let env = Env::new();
    let mut p = env.pipeline();
    send(&mut p, T, json!({"tool": "mytool", "session": "s1", "kind": "session_started", "name": "My tool", "workspace": "D:/w"}));
    send(&mut p, T + 100, json!({"tool": "mytool", "session": "s1", "kind": "tool_started", "state": "coding", "tool_name": "edit", "target": "src/a.rs", "id": "e2"}));
    let a = agent(&p, "generic:mytool:s1:main").expect("an agent of the generic harness");
    assert_eq!((a.harness, a.title.as_deref(), a.workspace.as_deref()), (Harness::Generic, Some("My tool"), Some("D:/w")));
    assert_eq!((a.state, a.evidence, a.target.as_deref()), (AgentState::Coding, Evidence::Inferred, Some("src/a.rs")));
    let ev = env.stored().into_iter().find(|e| e.kind == EventKind::ToolStarted).unwrap();
    assert_eq!((ev.source, ev.dedupe_key.as_str()), (EventSource::Plugin, "generic:mytool:s1:main:e2"));
    // the same id again is the same event
    send(&mut p, T + 200, json!({"tool": "mytool", "session": "s1", "kind": "tool_started", "state": "coding", "id": "e2"}));
    assert_eq!(env.stored().iter().filter(|e| e.kind == EventKind::ToolStarted).count(), 1);
    // "observed" only when the sender says so
    send(&mut p, T + 300, json!({"tool": "mytool", "session": "s1", "kind": "tool_started", "state": "testing", "evidence": "observed"}));
    assert_eq!(agent(&p, "generic:mytool:s1:main").unwrap().evidence, Evidence::Observed);
}

#[test]
fn a_bad_generic_event_is_dropped() {
    let env = Env::new();
    let mut p = env.pipeline();
    for payload in [
        json!({"tool": "mytool", "session": "s1", "kind": "made_up"}),
        json!({"tool": "mytool", "session": "s1", "kind": "tool_started", "state": "dancing"}),
        json!({"tool": "my tool", "session": "s1", "kind": "session_started"}),
        json!({"tool": "mytool", "session": "s1\n", "kind": "session_started"}),
        json!({"tool": "x".repeat(65), "session": "s1", "kind": "session_started"}),
        json!({"session": "s1", "kind": "session_started"}),
        json!({"tool": "mytool", "session": "s1", "kind": "session_started", "evidence": "sure"}),
        json!(["not", "an", "object"]),
    ] {
        send(&mut p, T, payload);
    }
    assert!(env.stored().is_empty());
    assert!(p.manager().lock().unwrap().snapshot().is_empty());
}

#[test]
fn a_user_signature_gives_a_presence_only_agent() {
    let env = Env::new();
    let mut p = env.pipeline();
    p.on_process(&ProcessDiff { started: vec![deepseek(61)], exited: vec![] }, &NoProcs, T);
    let a = agent(&p, "generic:deepseek:61:main").expect("a running deepseek process is an agent");
    assert_eq!((a.title.as_deref(), a.workspace.as_deref()), (Some("deepseek"), Some(r"D:\Work\demo-app")));
    assert_eq!((a.state, a.evidence), (AgentState::Processing, Evidence::Inferred), "presence only: what it does is unknown");
}

#[test]
fn a_presence_agent_ends_when_its_process_exits() {
    let env = Env::new();
    let mut p = env.pipeline();
    p.on_process(&ProcessDiff { started: vec![deepseek(61)], exited: vec![] }, &NoProcs, T);
    p.on_process(&ProcessDiff { started: vec![], exited: vec![deepseek(61)] }, &NoProcs, T + 5000);
    let a = agent(&p, "generic:deepseek:61:main").unwrap();
    // the scan also reports a program as gone when the user removes its name: not an observed exit
    assert_eq!((a.state, a.evidence), (AgentState::Disconnected, Evidence::Inferred));
}

#[test]
fn a_quiet_pipe_session_ends() {
    let env = Env::new();
    let mut p = env.pipeline();
    send(&mut p, T, json!({"tool": "mytool", "session": "s1", "kind": "prompt_submitted"}));
    p.rescan(&NoProcs, T + QUIET_END_MS + 1000);
    assert_eq!(agent(&p, "generic:mytool:s1:main").unwrap().state, AgentState::Disconnected);
}

#[test]
fn signatures_are_program_names() {
    assert_eq!(parse_signatures("DeepSeek.exe, cmd-code ,,deepseek\n"), ["deepseek", "cmd-code"]);
    assert_eq!(parse_signatures("bad name, ok_1, a/b, c:\\x"), ["ok_1"]);
    // known harnesses already have their own adapters
    assert_eq!(parse_signatures("claude, codex, opencode, gemini, node, aider"), ["aider"]);
}

// Per-harness enable/disable (M4b Task 5), shown with the generic adapter.

#[test]
fn a_disabled_harness_produces_no_events() {
    let env = Env::new();
    let mut p = env.pipeline();
    p.set_enabled(Harness::Generic, false, &[], T);
    send(&mut p, T, json!({"tool": "mytool", "session": "s1", "kind": "session_started"}));
    p.on_process(&ProcessDiff { started: vec![deepseek(61)], exited: vec![] }, &NoProcs, T);
    assert!(env.stored().is_empty());
    assert!(p.manager().lock().unwrap().snapshot().is_empty());
}

#[test]
fn disabling_ends_its_live_agents_and_enabling_brings_them_back() {
    let env = Env::new();
    let mut p = env.pipeline();
    p.on_process(&ProcessDiff { started: vec![deepseek(61)], exited: vec![] }, &NoProcs, T);
    p.set_enabled(Harness::Generic, false, &[], T + 1000);
    let a = agent(&p, "generic:deepseek:61:main").unwrap();
    assert_eq!((a.state, a.evidence), (AgentState::Disconnected, Evidence::Inferred));
    // the process still runs while the harness is off; turned on again, its agent is back
    p.set_enabled(Harness::Generic, true, &[deepseek(61)], T + 2000);
    assert_ne!(agent(&p, "generic:deepseek:61:main").unwrap().state, AgentState::Disconnected);
    p.on_process(&ProcessDiff { started: vec![], exited: vec![deepseek(61)] }, &NoProcs, T + 3000);
    assert_eq!(agent(&p, "generic:deepseek:61:main").unwrap().state, AgentState::Disconnected);
}

#[test]
fn a_program_started_while_other_tools_was_off_appears_when_it_is_turned_on() {
    let env = Env::new();
    let mut p = env.pipeline();
    p.set_enabled(Harness::Generic, false, &[], T);
    p.on_process(&ProcessDiff { started: vec![deepseek(61)], exited: vec![] }, &NoProcs, T + 1000);
    assert!(agent(&p, "generic:deepseek:61:main").is_none());
    // the program is still running when the user turns Other tools on
    p.set_enabled(Harness::Generic, true, &[deepseek(61)], T + 2000);
    let a = agent(&p, "generic:deepseek:61:main").expect("its presence agent appears");
    assert_eq!((a.title.as_deref(), a.state, a.evidence), (Some("deepseek"), AgentState::Processing, Evidence::Inferred));
}

#[test]
fn events_without_an_id_in_one_millisecond_are_both_kept() {
    let env = Env::new();
    let mut p = env.pipeline();
    send(&mut p, T, json!({"tool": "mytool", "session": "s1", "kind": "tool_started", "state": "reading"}));
    send(&mut p, T, json!({"tool": "mytool", "session": "s1", "kind": "tool_finished"}));
    assert_eq!(env.stored().len(), 2);
}

#[test]
fn a_time_far_in_the_past_becomes_the_arrival_time() {
    let env = Env::new();
    let mut p = env.pipeline();
    for (id, ts) in [("a", 0), ("b", -5), ("c", T - 2 * 24 * 3_600_000)] {
        send(&mut p, T, json!({"tool": "mytool", "session": "s1", "kind": "prompt_submitted", "ts_ms": ts, "id": id}));
    }
    // a recent time from the sender is kept
    send(&mut p, T, json!({"tool": "mytool", "session": "s1", "kind": "prompt_submitted", "ts_ms": T - 60_000, "id": "d"}));
    let times: Vec<i64> = env.stored().iter().map(|e| e.ts_ms).collect();
    assert_eq!(times.iter().filter(|t| **t == T).count(), 3, "{times:?}");
    assert!(times.contains(&(T - 60_000)), "{times:?}");
}
