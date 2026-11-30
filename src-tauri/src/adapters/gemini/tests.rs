//! The Gemini CLI adapter through the whole pipeline: temp `~/.gemini/tmp`, synthetic chat files
//! shaped like Gemini CLI's source (`chatRecordingService.ts`), fake processes. Built from the
//! harness's source; not yet run against a live Gemini CLI.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use super::GeminiAdapter;
use crate::adapters::claude::QUIET_END_MS;
use crate::events::{AgentState, AgentView, EventKind, Harness};
use crate::monitor::pipeline::Pipeline;
use crate::monitor::process::{ProcInfo, ProcessDiff, ProcessQuery};
use crate::storage::Db;

const MAIN: &str = include_str!("../../../tests/fixtures/gemini/main.jsonl");
const SUB: &str = include_str!("../../../tests/fixtures/gemini/subagent.jsonl");
const SID: &str = "9f3c1a2b-0000-4000-8000-000000000001";
const SUB_ID: &str = "7a1b2c3d-0000-4000-8000-0000000000a1";
/// 2026-11-24T10:00:10Z, just after the fixtures.
const SOON: i64 = 1_795_514_410_000;

struct NoProcs;

impl ProcessQuery for NoProcs {
    fn alive(&self, _pid: u32, _start_unix_s: Option<i64>) -> bool {
        false
    }
}

struct Env {
    home: tempfile::TempDir,
    db_path: PathBuf,
    _db_dir: tempfile::TempDir,
}

impl Env {
    fn new() -> Env {
        let home = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(home.path().join(r".gemini\tmp\5e8f\chats")).unwrap();
        let db_dir = tempfile::tempdir().unwrap();
        Env { db_path: db_dir.path().join("t.db"), home, _db_dir: db_dir }
    }

    fn chats(&self) -> PathBuf {
        self.home.path().join(r".gemini\tmp\5e8f\chats")
    }

    fn main_path(&self) -> PathBuf {
        self.chats().join("session-2026-11-24T10-00-9f3c1a2b.jsonl")
    }

    fn sub_path(&self) -> PathBuf {
        let dir = self.chats().join(SID);
        std::fs::create_dir_all(&dir).unwrap();
        dir.join(format!("{SUB_ID}.jsonl"))
    }

    fn pipeline(&self) -> Pipeline {
        Pipeline::new(Db::open(&self.db_path).unwrap(), vec![Box::new(GeminiAdapter::new(self.home.path()))]).unwrap()
    }
}

/// Lines `from..=to` (1-based) of a fixture.
fn lines(fixture: &str, from: usize, to: usize) -> String {
    fixture.lines().skip(from - 1).take(to + 1 - from).map(|l| format!("{l}\n")).collect()
}

fn append(path: &Path, text: &str) {
    let mut f = std::fs::OpenOptions::new().create(true).append(true).open(path).unwrap();
    f.write_all(text.as_bytes()).unwrap();
}

fn gemini(pid: u32) -> ProcInfo {
    ProcInfo { pid, parent_pid: None, harness: Harness::GeminiCli, start_unix_s: 0, cwd: Some(PathBuf::from(r"D:\Work\demo-app")), env_config_dir: None, tool: None }
}

fn running(p: &mut Pipeline) {
    p.on_process(&ProcessDiff { started: vec![gemini(51)], exited: vec![] }, &NoProcs, SOON);
}

fn agent(p: &Pipeline, key: &str) -> Option<AgentView> {
    p.manager().lock().unwrap().get(key).cloned()
}

fn state(p: &Pipeline, key: &str) -> AgentState {
    agent(p, key).unwrap_or_else(|| panic!("no agent {key}")).state
}

fn main_key() -> String {
    format!("gemini_cli:{SID}:main")
}

fn stored(env: &Env) -> Vec<crate::events::AgentEvent> {
    Db::open(&env.db_path).unwrap().recent_events(1000).unwrap()
}

#[test]
fn a_recent_session_at_startup_appears_live() {
    let env = Env::new();
    append(&env.main_path(), MAIN);
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    let a = agent(&p, &main_key()).expect("a running Gemini CLI session appears");
    assert_eq!(a.harness, Harness::GeminiCli);
    assert_eq!(a.model.as_deref(), Some("gemini-3-pro"));
    assert_eq!(a.state, AgentState::Completed, "the last message is the final answer");
}

#[test]
fn history_at_startup_is_skipped() {
    let env = Env::new();
    append(&env.main_path(), MAIN);
    let mut p = env.pipeline();
    // no Gemini CLI process runs: the file is history
    p.rescan(&NoProcs, SOON);
    assert!(p.manager().lock().unwrap().snapshot().is_empty());
    let old = Env::new();
    append(&old.main_path(), MAIN);
    let an_hour_ago = SystemTime::now() - Duration::from_secs(3600);
    std::fs::File::options().write(true).open(old.main_path()).unwrap().set_modified(an_hour_ago).unwrap();
    let mut p = old.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    assert!(p.manager().lock().unwrap().snapshot().is_empty(), "not written for an hour");
}

#[test]
fn tool_calls_drive_states_and_approval_waits() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    let mut step = |from, to| {
        append(&env.main_path(), &lines(MAIN, from, to));
        p.on_paths(&[env.main_path()], &NoProcs, SOON);
        state(&p, &main_key())
    };
    assert_eq!(step(1, 3), AgentState::Processing, "a prompt");
    assert_eq!(step(4, 4), AgentState::Testing, "`cargo test` runs");
    assert_eq!(step(5, 5), AgentState::Processing, "the same message re-appended with the tool done");
    assert_eq!(step(6, 6), AgentState::PermissionRequired, "awaiting_approval");
    assert_eq!(step(7, 7), AgentState::Processing);
    assert_eq!(step(8, 9), AgentState::Completed);
    let kinds: Vec<EventKind> = stored(&env).iter().filter(|e| e.dedupe_key.ends_with(":tool:tc1:start") || e.dedupe_key.ends_with(":tool:tc1:end")).map(|e| e.kind).collect();
    assert_eq!(kinds, [EventKind::ToolStarted, EventKind::ToolFinished]);
}

#[test]
fn a_subagent_file_nests_under_its_session() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    append(&env.main_path(), &lines(MAIN, 1, 4));
    append(&env.sub_path(), SUB);
    p.on_paths(&[env.main_path(), env.sub_path()], &NoProcs, SOON);
    let sub = agent(&p, &format!("gemini_cli:{SID}:{SUB_ID}")).expect("the subagent is an agent of the main session");
    assert_eq!(sub.parent_key.as_deref(), Some(main_key().as_str()));
    assert_eq!(sub.model.as_deref(), Some("gemini-3-flash"));
    assert_eq!(sub.state, AgentState::Completed, "its final answer ends it");
}

#[test]
fn the_last_gemini_exit_ends_its_sessions() {
    let env = Env::new();
    append(&env.main_path(), &lines(MAIN, 1, 4));
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    assert_eq!(state(&p, &main_key()), AgentState::Testing);
    p.on_process(&ProcessDiff { started: vec![], exited: vec![gemini(51)] }, &NoProcs, SOON + 1000);
    assert_eq!(state(&p, &main_key()), AgentState::Disconnected);
}

#[test]
fn a_quiet_session_ends() {
    let env = Env::new();
    let mut p = env.pipeline();
    p.rescan(&NoProcs, SOON);
    append(&env.main_path(), &lines(MAIN, 1, 3));
    p.on_paths(&[env.main_path()], &NoProcs, SOON);
    p.rescan(&NoProcs, SOON + QUIET_END_MS + 1000);
    assert_eq!(state(&p, &main_key()), AgentState::Disconnected);
}

#[test]
fn no_prompt_code_or_output_text_is_kept() {
    let env = Env::new();
    append(&env.main_path(), MAIN);
    append(&env.sub_path(), SUB);
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    let events = stored(&env);
    assert!(events.len() > 5);
    let all = serde_json::to_string(&events).unwrap();
    assert!(!all.contains("SECRET"), "{all}");
}

#[test]
fn unknown_and_malformed_lines_are_ignored() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    append(&env.main_path(), &lines(MAIN, 1, 2));
    append(&env.main_path(), "not json\n{\"$rewindTo\":\"u1\"}\n{\"$patch\":{\"removeIds\":[\"x\"]}}\n{\"id\":\"i1\",\"type\":\"info\",\"timestamp\":\"2026-11-24T10:00:01.500Z\",\"content\":[]}\n");
    p.on_paths(&[env.main_path()], &NoProcs, SOON);
    assert_eq!(state(&p, &main_key()), AgentState::Processing);
}

// Final review fixes (M4b).

#[test]
fn a_final_message_appended_again_does_not_revive_a_finished_subagent() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    append(&env.main_path(), &lines(MAIN, 1, 4));
    append(&env.sub_path(), SUB);
    p.on_paths(&[env.main_path(), env.sub_path()], &NoProcs, SOON);
    let key = format!("gemini_cli:{SID}:{SUB_ID}");
    assert_eq!(state(&p, &key), AgentState::Completed);
    p.tick(SOON + 5000);
    assert_eq!(state(&p, &key), AgentState::Disconnected, "a finished subagent leaves");
    // Gemini CLI appends the same message again when it records tokens
    append(&env.sub_path(), &lines(SUB, 4, 4));
    p.on_paths(&[env.sub_path()], &NoProcs, SOON + 6000);
    assert_eq!(state(&p, &key), AgentState::Disconnected, "no new prompt: still gone");
}

#[test]
fn a_reply_with_plain_string_content_ends_the_turn() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    append(&env.main_path(), &lines(MAIN, 1, 2));
    append(&env.main_path(), "{\"id\":\"g9\",\"timestamp\":\"2026-11-24T10:00:03.000Z\",\"type\":\"gemini\",\"content\":\"done\"}
");
    p.on_paths(&[env.main_path()], &NoProcs, SOON);
    assert_eq!(state(&p, &main_key()), AgentState::Completed);
}

#[test]
fn an_approved_tool_that_runs_leaves_permission_required() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    append(&env.main_path(), &lines(MAIN, 1, 3));
    append(&env.main_path(), &lines(MAIN, 6, 6));
    p.on_paths(&[env.main_path()], &NoProcs, SOON);
    assert_eq!(state(&p, &main_key()), AgentState::PermissionRequired);
    // approved: the same message again with the tool executing
    append(&env.main_path(), &lines(MAIN, 6, 6).replace("awaiting_approval", "executing"));
    p.on_paths(&[env.main_path()], &NoProcs, SOON);
    assert_eq!(state(&p, &main_key()), AgentState::Coding);
}
