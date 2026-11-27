//! The Codex adapter through the whole pipeline: temp Codex home, synthetic rollouts, fake processes.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use super::CodexAdapter;
use crate::adapters::HarnessAdapter;
use crate::adapters::claude::QUIET_END_MS;
use crate::events::{AgentState, AgentView, EventKind, Evidence, Harness};
use crate::monitor::pipe_server::HookMessage;
use crate::monitor::pipeline::Pipeline;
use crate::monitor::process::{ProcInfo, ProcessDiff, ProcessQuery, collapse_children};
use crate::storage::Db;
use serde_json::json;

const MAIN: &str = include_str!("../../../tests/fixtures/codex/main.jsonl");
const SUB: &str = include_str!("../../../tests/fixtures/codex/subagent.jsonl");
const INDEX: &str = include_str!("../../../tests/fixtures/codex/session_index.jsonl");
const SID: &str = "01a20ca1-0000-7000-8000-000000000001";
const SUB_ID: &str = "01a20ca1-0000-7000-8000-0000000000a1";
/// Just after the main fixture's last line.
const SOON: i64 = 1_795_514_445_000;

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
        std::fs::create_dir_all(home.path().join(r".codex\sessions\2026\11\24")).unwrap();
        let db_dir = tempfile::tempdir().unwrap();
        Env { db_path: db_dir.path().join("t.db"), home, _db_dir: db_dir }
    }

    fn day(&self) -> PathBuf {
        self.home.path().join(r".codex\sessions\2026\11\24")
    }

    fn main_path(&self) -> PathBuf {
        self.day().join(format!("rollout-2026-11-24T10-00-00-{SID}.jsonl"))
    }

    fn sub_path(&self) -> PathBuf {
        self.day().join(format!("rollout-2026-11-24T10-00-20-{SUB_ID}.jsonl"))
    }

    fn pipeline(&self) -> Pipeline {
        let adapter = CodexAdapter::new(self.home.path(), None);
        Pipeline::new(Db::open(&self.db_path).unwrap(), vec![Box::new(adapter)]).unwrap()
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

fn make_old(path: &Path) {
    let an_hour_ago = SystemTime::now() - Duration::from_secs(3600);
    std::fs::File::options().write(true).open(path).unwrap().set_modified(an_hour_ago).unwrap();
}

fn agent(p: &Pipeline, key: &str) -> Option<AgentView> {
    p.manager().lock().unwrap().get(key).cloned()
}

fn state(p: &Pipeline, key: &str) -> AgentState {
    agent(p, key).unwrap_or_else(|| panic!("no agent {key}")).state
}

fn main_key() -> String {
    format!("codex:{SID}:main")
}

fn sub_key() -> String {
    format!("codex:{SID}:{SUB_ID}")
}

/// At startup a rollout counts as running only while a Codex process works in its folder.
fn running(p: &mut Pipeline) {
    p.on_process(&ProcessDiff { started: vec![codex(77, r"D:\Work\demo-app")], exited: vec![] }, &NoProcs, SOON);
}

fn codex(pid: u32, cwd: &str) -> ProcInfo {
    ProcInfo { pid, parent_pid: None, harness: Harness::Codex, start_unix_s: 0, cwd: Some(PathBuf::from(cwd)), env_config_dir: None, tool: None }
}

#[test]
fn recent_rollout_at_startup_appears_live() {
    let env = Env::new();
    append(&env.main_path(), MAIN);
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    let a = agent(&p, &main_key()).expect("a running Codex session appears");
    assert_eq!(a.harness, Harness::Codex);
    assert_eq!(a.title.as_deref(), Some("demo-app"), "no thread name yet: the folder name");
    assert_eq!(a.workspace.as_deref(), Some(r"D:\Work\demo-app"));
    assert_eq!(a.model.as_deref(), Some("gpt-5.5-codex"));
    assert_eq!(a.state, AgentState::Completed, "the last turn was stopped with Esc");
}

#[test]
fn old_rollout_at_startup_is_skipped() {
    let env = Env::new();
    append(&env.main_path(), MAIN);
    make_old(&env.main_path());
    let mut p = env.pipeline();
    p.rescan(&NoProcs, SOON);
    assert!(agent(&p, &main_key()).is_none(), "history must not become an agent");
    // `codex resume` writes to the old file again: the session comes back
    append(&env.main_path(), r#"{"timestamp":"2026-11-24T10:00:50.000Z","type":"event_msg","payload":{"type":"task_started","turn_id":"t4"}}"#);
    append(&env.main_path(), "\n");
    p.on_paths(&[env.main_path()], &NoProcs, SOON + 10_000);
    assert_eq!(state(&p, &main_key()), AgentState::Processing);
    assert_eq!(agent(&p, &main_key()).unwrap().workspace.as_deref(), Some(r"D:\Work\demo-app"), "identity read from the file's first line");
}

#[test]
fn startup_skips_a_recent_rollout_with_no_codex_in_its_folder() {
    let env = Env::new();
    append(&env.main_path(), MAIN);
    let mut p = env.pipeline();
    p.rescan(&NoProcs, SOON);
    assert!(agent(&p, &main_key()).is_none(), "Codex exited before the app started: history");
    append(&env.main_path(), "{\"timestamp\":\"2026-11-24T10:00:50.000Z\",\"type\":\"event_msg\",\"payload\":{\"type\":\"task_started\",\"turn_id\":\"t4\"}}\n");
    p.on_paths(&[env.main_path()], &NoProcs, SOON + 10_000);
    assert_eq!(state(&p, &main_key()), AgentState::Processing, "written again: running");
}

#[test]
fn codex_tool_events_drive_states() {
    let env = Env::new();
    append(&env.main_path(), &lines(MAIN, 1, 5));
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    assert_eq!(state(&p, &main_key()), AgentState::Testing);
    append(&env.main_path(), &lines(MAIN, 6, 6));
    p.on_paths(&[env.main_path()], &NoProcs, SOON);
    assert_eq!(state(&p, &main_key()), AgentState::Error, "the test command failed");
    append(&env.main_path(), &lines(MAIN, 7, 14));
    p.on_paths(&[env.main_path()], &NoProcs, SOON);
    assert_eq!(state(&p, &main_key()), AgentState::Completed);
}

#[test]
fn subagent_rollout_nests_under_its_parent() {
    let env = Env::new();
    append(&env.main_path(), &lines(MAIN, 1, 3));
    append(&env.sub_path(), SUB);
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    let sub = agent(&p, &sub_key()).expect("the subagent appears");
    assert_eq!(sub.parent_key.as_deref(), Some(main_key().as_str()));
    assert_eq!(sub.depth, 1);
    assert_eq!(sub.title.as_deref(), Some("explorer: Darwin"));
    assert_eq!(sub.agent_type.as_deref(), Some("explorer"));
}

#[test]
fn subagent_turn_end_finishes_it_and_new_lines_revive() {
    let env = Env::new();
    append(&env.main_path(), &lines(MAIN, 1, 3));
    append(&env.sub_path(), &lines(SUB, 1, 4));
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    assert_eq!(state(&p, &sub_key()), AgentState::Executing);
    append(&env.sub_path(), &lines(SUB, 5, 6));
    p.on_paths(&[env.sub_path()], &NoProcs, SOON);
    let done = agent(&p, &sub_key()).unwrap();
    assert_eq!((done.state, done.evidence), (AgentState::Completed, Evidence::Inferred), "Codex keeps the thread; done is inferred");
    // the parent sends it more work
    append(&env.sub_path(), "{\"timestamp\":\"2026-11-24T10:00:25.000Z\",\"type\":\"event_msg\",\"payload\":{\"type\":\"task_started\",\"turn_id\":\"s2\"}}\n");
    p.on_paths(&[env.sub_path()], &NoProcs, SOON);
    assert_eq!(state(&p, &sub_key()), AgentState::Processing);
}

#[test]
fn quiet_codex_session_ends_inferred() {
    let env = Env::new();
    let mut p = env.pipeline();
    p.rescan(&NoProcs, SOON);
    // no Codex process works in its folder (Codex Desktop, say): only quiet can end it
    append(&env.main_path(), MAIN);
    p.on_paths(&[env.main_path()], &NoProcs, SOON);
    assert_ne!(state(&p, &main_key()), AgentState::Disconnected);
    p.rescan(&NoProcs, SOON + QUIET_END_MS + 1_000);
    let a = agent(&p, &main_key()).unwrap();
    assert_eq!((a.state, a.evidence), (AgentState::Disconnected, Evidence::Inferred));
}

#[test]
fn codex_exit_ends_sessions_in_its_folder() {
    let env = Env::new();
    append(&env.main_path(), MAIN);
    let mut p = env.pipeline();
    // two Codex processes in that folder (paths compare like Windows: case and trailing slash ignored)
    let started = ProcessDiff { started: vec![codex(77, r"d:\work\demo-app\"), codex(78, r"D:\Work\demo-app")], exited: vec![] };
    p.on_process(&started, &NoProcs, SOON);
    p.rescan(&NoProcs, SOON);
    p.on_process(&ProcessDiff { started: vec![], exited: vec![codex(77, r"d:\work\demo-app\")] }, &NoProcs, SOON);
    assert_ne!(state(&p, &main_key()), AgentState::Disconnected, "another Codex still runs there");
    p.on_process(&ProcessDiff { started: vec![], exited: vec![codex(78, r"D:\Work\demo-app")] }, &NoProcs, SOON);
    assert_eq!(state(&p, &main_key()), AgentState::Disconnected);
    // a line Codex wrote just before it exited, read late, does not bring it back
    append(&env.main_path(), "{\"timestamp\":\"2026-11-24T10:00:42.000Z\",\"type\":\"event_msg\",\"payload\":{\"type\":\"task_started\",\"turn_id\":\"t9\"}}\n");
    p.on_paths(&[env.main_path()], &NoProcs, SOON + 1_000);
    assert_eq!(state(&p, &main_key()), AgentState::Disconnected);
}

#[test]
fn restart_does_not_duplicate_codex_events() {
    let env = Env::new();
    append(&env.main_path(), MAIN);
    append(&env.sub_path(), &lines(SUB, 1, 4));
    let stored = || Db::open(&env.db_path).unwrap().recent_events(1000).unwrap().len();
    {
        let mut p = env.pipeline();
        running(&mut p);
        p.rescan(&NoProcs, SOON);
        p.save_cursors();
    }
    let before = stored();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON + 2_000);
    p.save_cursors();
    assert_eq!(stored(), before, "a restart stored events again");
    assert_ne!(state(&p, &main_key()), AgentState::Disconnected, "a session still written to stays live after a restart");
    assert_ne!(state(&p, &sub_key()), AgentState::Disconnected, "so does its running subagent");
}

#[test]
fn restart_keeps_a_nested_codex_session_in_a_different_workspace() {
    let env = Env::new();
    append(&env.main_path(), &lines(MAIN, 1, 5));
    let events = || Db::open(&env.db_path).unwrap().recent_events(100).unwrap();
    {
        let mut p = env.pipeline();
        running(&mut p);
        p.rescan(&NoProcs, SOON);
        p.save_cursors();
    }
    let before = events().len();

    // A distinct Codex run launched through a shell from another Codex session.
    let nested = ProcInfo { parent_pid: Some(88), ..codex(77, r"D:\Work\demo-app") };
    let started = collapse_children(vec![codex(99, r"D:\Work\parent-app"), nested], |pid| (pid == 88).then_some(99));
    let mut p = env.pipeline();
    p.on_process(&ProcessDiff { started, exited: vec![] }, &NoProcs, SOON + 2_000);
    p.rescan(&NoProcs, SOON + 2_000);
    assert_eq!(state(&p, &main_key()), AgentState::Testing, "the nested process is still running");
    assert_eq!(events().len(), before, "restarting must not create lifecycle events");

    append(&env.main_path(), &lines(MAIN, 6, 6));
    p.on_paths(&[env.main_path()], &NoProcs, SOON + 3_000);
    let db = Db::open(&env.db_path).unwrap();
    let history = db.recent_events(100).unwrap();
    assert_eq!(history.iter().filter(|event| event.kind == EventKind::SessionStarted).count(), 1);
    assert!(!history.iter().any(|event| event.kind == EventKind::SessionEnded));
}

#[test]
fn restart_reads_new_codex_activity_without_adding_a_session_start() {
    let env = Env::new();
    append(&env.main_path(), &lines(MAIN, 1, 5));
    {
        let mut p = env.pipeline();
        running(&mut p);
        p.rescan(&NoProcs, SOON);
        p.save_cursors();
    }
    append(&env.main_path(), &lines(MAIN, 6, 6));
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON + 2_000);

    let history = Db::open(&env.db_path).unwrap().recent_events(100).unwrap();
    assert!(history.iter().any(|event| event.kind == EventKind::ToolFailed), "startup still reads the new tool result");
    assert_eq!(history.iter().filter(|event| event.kind == EventKind::SessionStarted).count(), 1);
}

#[test]
fn codex_home_from_process_env_is_watched() {
    let env = Env::new();
    let other = tempfile::tempdir().unwrap();
    let day = other.path().join(r"sessions\2026\11\24");
    std::fs::create_dir_all(&day).unwrap();
    append(&day.join(format!("rollout-2026-11-24T10-00-00-{SID}.jsonl")), MAIN);
    let mut p = env.pipeline();
    p.rescan(&NoProcs, SOON);
    assert!(agent(&p, &main_key()).is_none());
    let mut launched = codex(90, r"D:\Work\demo-app");
    launched.env_config_dir = Some(other.path().to_path_buf());
    p.on_process(&ProcessDiff { started: vec![launched], exited: vec![] }, &NoProcs, SOON);
    assert!(p.take_new_roots().iter().any(|r| r.ends_with("sessions") && r.starts_with(other.path())), "the new home is watched");
    assert!(agent(&p, &main_key()).is_some(), "sessions in a CODEX_HOME seen on a process appear");
}

#[test]
fn thread_name_renames_the_session() {
    let env = Env::new();
    append(&env.main_path(), MAIN);
    let index = env.home.path().join(r".codex\session_index.jsonl");
    append(&index, INDEX);
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    assert_eq!(agent(&p, &main_key()).unwrap().title.as_deref(), Some("Fix login"));
    append(&index, &format!("{{\"id\":\"{SID}\",\"thread_name\":\"Fix the login form\",\"updated_at\":\"2026-11-24T10:01:00.000Z\"}}\n"));
    p.rescan(&NoProcs, SOON + 1_000);
    assert_eq!(agent(&p, &main_key()).unwrap().title.as_deref(), Some("Fix the login form"));
}

#[test]
fn adapter_names_its_harness_and_folders() {
    let env = Env::new();
    let a = CodexAdapter::new(env.home.path(), None);
    assert_eq!(a.harness(), Harness::Codex);
    assert_eq!(a.config_dirs(), [env.home.path().join(".codex")]);
    assert_eq!(a.watch_roots(), [env.home.path().join(".codex").join("sessions")]);
}

// ---- hooks (relay → pipe → on_hook) ----

const HOOKS: &str = include_str!("../../../tests/fixtures/codex/hooks.json");

/// A hook message from the fixture whose transcript (and, for SubagentStop, the subagent's
/// transcript) points at the given rollout files.
fn hook(name: &str, transcript: &Path, agent_transcript: Option<&Path>, at: i64) -> HookMessage {
    let all: serde_json::Value = serde_json::from_str(HOOKS).unwrap();
    let mut payload = all[name].clone();
    payload["transcript_path"] = json!(transcript.display().to_string());
    if let Some(path) = agent_transcript {
        payload["agent_transcript_path"] = json!(path.display().to_string());
    }
    HookMessage { harness: Harness::Codex, received_at_ms: at, payload }
}

/// Dedupe keys of stored events whose key starts with `prefix`.
fn stored(env: &Env, prefix: &str) -> Vec<String> {
    let events = Db::open(&env.db_path).unwrap().recent_events(1000).unwrap();
    events.into_iter().map(|e| e.dedupe_key).filter(|k| k.starts_with(prefix)).collect()
}

fn codex_agents(p: &Pipeline) -> usize {
    p.manager().lock().unwrap().snapshot().iter().filter(|a| a.harness == Harness::Codex).count()
}

/// A running Codex session (rollout lines 1..3: a turn has just started).
fn live_session(env: &Env) -> Pipeline {
    append(&env.main_path(), &lines(MAIN, 1, 3));
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, SOON);
    p
}

#[test]
fn hook_and_rollout_tool_events_collapse() {
    let env = Env::new();
    let mut p = live_session(&env);
    p.on_hook(&hook("pre_tool_use", &env.main_path(), None, SOON + 1_000), &NoProcs, SOON + 1_000);
    assert_eq!(state(&p, &main_key()), AgentState::Testing, "the hook gives the tool start live");
    p.on_hook(&hook("post_tool_use", &env.main_path(), None, SOON + 2_000), &NoProcs, SOON + 2_000);
    // the rollout records the same command a moment later, under the same id (seen live)
    append(&env.main_path(), &(lines(MAIN, 5, 5) + &lines(MAIN, 7, 7)));
    p.on_paths(&[env.main_path()], &NoProcs, SOON + 3_000);
    let tools = stored(&env, &format!("codex:{SID}:main:tool:"));
    assert_eq!(tools, [format!("codex:{SID}:main:tool:call_1:start"), format!("codex:{SID}:main:tool:call_1:end")]);
    assert_eq!(state(&p, &main_key()), AgentState::Processing);
}

#[test]
fn rollout_failure_before_the_hook_end_stays_an_error() {
    let env = Env::new();
    let mut p = live_session(&env);
    p.on_hook(&hook("pre_tool_use", &env.main_path(), None, 1_795_514_402_000), &NoProcs, SOON);
    // seen live: the rollout records the failure as the command ends; the async PostToolUse lands after it
    append(&env.main_path(), &lines(MAIN, 5, 6));
    p.on_paths(&[env.main_path()], &NoProcs, SOON);
    p.on_hook(&hook("post_tool_use", &env.main_path(), None, 1_795_514_404_500), &NoProcs, SOON);
    assert_eq!(state(&p, &main_key()), AgentState::Error, "the hook's end hid the failure");
}

#[test]
fn a_tool_only_the_rollout_reports_still_shows_in_a_hooked_session() {
    let env = Env::new();
    let mut p = live_session(&env);
    p.on_hook(&hook("pre_tool_use", &env.main_path(), None, 1_795_514_402_000), &NoProcs, SOON);
    p.on_hook(&hook("post_tool_use", &env.main_path(), None, 1_795_514_404_000), &NoProcs, SOON);
    // an edit inside a code cell: no hook was seen for edits, so the rollout may be its only source
    append(&env.main_path(), &lines(MAIN, 10, 10));
    p.on_paths(&[env.main_path()], &NoProcs, SOON);
    assert_eq!(stored(&env, &format!("codex:{SID}:main:tool:fc_1:")).len(), 2, "the edit's start and end were dropped");
}

#[test]
fn rollout_failure_after_a_hook_end_is_kept() {
    let env = Env::new();
    let mut p = live_session(&env);
    // hooks fire as the command starts and ends; the rollout's lines carry the same moments
    p.on_hook(&hook("pre_tool_use", &env.main_path(), None, 1_795_514_402_000), &NoProcs, SOON);
    p.on_hook(&hook("post_tool_use", &env.main_path(), None, 1_795_514_404_000), &NoProcs, SOON);
    // the hook's tool_response is plain text; only the rollout says that the command failed
    append(&env.main_path(), &lines(MAIN, 5, 6));
    p.on_paths(&[env.main_path()], &NoProcs, SOON);
    assert!(stored(&env, &format!("codex:{SID}:main:tool:call_1:")).contains(&format!("codex:{SID}:main:tool:call_1:failed")));
    assert_eq!(state(&p, &main_key()), AgentState::Error);
}

#[test]
fn late_pre_tool_hook_after_post_does_not_reopen_the_tool() {
    let env = Env::new();
    let mut p = live_session(&env);
    // async hooks: the end can arrive before the start
    p.on_hook(&hook("post_tool_use", &env.main_path(), None, SOON + 2_000), &NoProcs, SOON + 2_000);
    p.on_hook(&hook("pre_tool_use", &env.main_path(), None, SOON + 1_000), &NoProcs, SOON + 2_100);
    assert_eq!(state(&p, &main_key()), AgentState::Processing);
    assert_eq!(stored(&env, &format!("codex:{SID}:main:tool:call_1")), [format!("codex:{SID}:main:tool:call_1:end")]);
}

#[test]
fn permission_request_then_post_tool_use() {
    let env = Env::new();
    let mut p = live_session(&env);
    p.on_hook(&hook("pre_tool_use", &env.main_path(), None, SOON + 1_000), &NoProcs, SOON + 1_000);
    p.on_hook(&hook("permission_request", &env.main_path(), None, SOON + 1_500), &NoProcs, SOON + 1_500);
    let asking = agent(&p, &main_key()).unwrap();
    assert_eq!((asking.state, asking.evidence), (AgentState::PermissionRequired, Evidence::Observed));
    // approved: the command ran; Codex reports nothing more until it is done
    p.on_hook(&hook("post_tool_use", &env.main_path(), None, SOON + 30_000), &NoProcs, SOON + 30_000);
    assert_eq!(state(&p, &main_key()), AgentState::Processing);
}

#[test]
fn namespaced_tool_hooks_classify_by_their_own_name() {
    let env = Env::new();
    let mut p = live_session(&env);
    // hooks run namespace and name together ("collaborationspawn_agent"); rollouts keep them apart
    p.on_hook(&hook("spawn_pre_tool_use", &env.main_path(), None, SOON + 1_000), &NoProcs, SOON + 1_000);
    assert_eq!(state(&p, &main_key()), AgentState::Delegating);
}

#[test]
fn hook_for_unknown_session_reads_its_rollout_first() {
    let env = Env::new();
    let mut p = env.pipeline();
    p.rescan(&NoProcs, SOON);
    // Codex started after the app; its first lines are written but not yet seen
    append(&env.main_path(), &lines(MAIN, 1, 3));
    p.on_hook(&hook("pre_tool_use", &env.main_path(), None, SOON + 1_000), &NoProcs, SOON + 1_000);
    let a = agent(&p, &main_key()).expect("the hook's session appears");
    assert_eq!(a.workspace.as_deref(), Some(r"D:\Work\demo-app"));
    assert_eq!(a.state, AgentState::Testing);
    assert_eq!(stored(&env, &format!("codex:{SID}:main:turn:t1:start")).len(), 1, "the rollout's lines were read first");
}

#[test]
fn hook_without_a_rollout_yet_starts_the_session_observed() {
    let env = Env::new();
    let mut p = env.pipeline();
    p.rescan(&NoProcs, SOON);
    p.on_hook(&hook("session_compact", &env.main_path(), None, SOON + 500), &NoProcs, SOON + 500);
    assert!(agent(&p, &main_key()).is_none(), "a compaction is not a new session");
    p.on_hook(&hook("session_start", &env.main_path(), None, SOON + 1_000), &NoProcs, SOON + 1_000);
    let a = agent(&p, &main_key()).expect("SessionStart starts it");
    assert_eq!((a.evidence, a.workspace.as_deref(), a.model.as_deref()), (Evidence::Observed, Some(r"D:\Work\demo-app"), Some("gpt-5.5-codex")));
}

#[test]
fn subagent_hooks_use_the_rollout_parent() {
    let env = Env::new();
    let mut p = live_session(&env);
    // hook times as seen live: each a moment after its rollout line (the subagent's lines start at 10:00:20)
    let (spawned, tool, stopped) = (1_795_514_419_900, 1_795_514_421_300, 1_795_514_422_300);
    p.on_hook(&hook("subagent_start", &env.main_path(), None, spawned), &NoProcs, spawned);
    let sub = agent(&p, &sub_key()).expect("SubagentStart creates the subagent");
    assert_eq!((sub.parent_key.as_deref(), sub.agent_type.as_deref()), (Some(main_key().as_str()), Some("explorer")));
    // its own rollout and its tool hooks follow
    append(&env.sub_path(), &lines(SUB, 1, 4));
    p.on_hook(&hook("subagent_pre_tool_use", &env.sub_path(), None, tool), &NoProcs, tool);
    assert_eq!(state(&p, &sub_key()), AgentState::Executing);
    assert_eq!(agent(&p, &sub_key()).unwrap().title.as_deref(), Some("explorer: Darwin"), "named from its rollout once read");
    assert_eq!(codex_agents(&p), 2, "one agent for the subagent, whichever source saw it first");
    append(&env.sub_path(), &lines(SUB, 5, 6));
    p.on_hook(&hook("subagent_stop", &env.main_path(), Some(&env.sub_path()), stopped), &NoProcs, stopped);
    assert_eq!(state(&p, &sub_key()), AgentState::Completed);
    assert_eq!(codex_agents(&p), 2);
}

#[test]
fn forked_subagent_history_stays_off_its_parent() {
    const FORKED: &str = include_str!("../../../tests/fixtures/codex/subagent_forked.jsonl");
    const FORK_ID: &str = "01a20ca1-0000-7000-8000-0000000000a2";
    let env = Env::new();
    let mut p = live_session(&env);
    let forked = env.day().join(format!("rollout-2026-11-24T10-00-20-{FORK_ID}.jsonl"));
    append(&forked, FORKED);
    p.on_paths(&[forked], &NoProcs, SOON);
    // seen live: the fork's rollout starts with a copy of the parent's turn, aborted at the fork
    assert!(stored(&env, &format!("codex:{SID}:main:turn:t1:end")).is_empty(), "the copied turn end was taken for the parent's");
    assert_eq!(state(&p, &main_key()), AgentState::Processing);
    let fork = agent(&p, &format!("codex:{SID}:{FORK_ID}")).expect("the forked subagent");
    assert_eq!((fork.title.as_deref(), fork.parent_key.as_deref()), (Some("default: Bernoulli"), Some(main_key().as_str())));
    let turns = stored(&env, &format!("codex:{SID}:{FORK_ID}:turn:"));
    assert_eq!(turns, [format!("codex:{SID}:{FORK_ID}:turn:f1:start"), format!("codex:{SID}:{FORK_ID}:turn:f1:end")]);
    // the parent's own turn end still counts
    append(&env.main_path(), &lines(MAIN, 14, 14));
    p.on_paths(&[env.main_path()], &NoProcs, SOON);
    assert_eq!(stored(&env, &format!("codex:{SID}:main:turn:t1:end")).len(), 1);
}

#[test]
fn rollout_tail_after_subagent_stop_does_not_revive_it() {
    let env = Env::new();
    let mut p = live_session(&env);
    append(&env.sub_path(), &lines(SUB, 1, 4));
    p.on_paths(&[env.sub_path()], &NoProcs, SOON);
    // seen live: Codex fires SubagentStop before it writes the turn's last lines
    p.on_hook(&hook("subagent_stop", &env.main_path(), Some(&env.sub_path()), 1_795_514_421_800), &NoProcs, SOON + 100);
    append(&env.sub_path(), &lines(SUB, 5, 6));
    p.on_paths(&[env.sub_path()], &NoProcs, SOON + 300);
    let done = agent(&p, &sub_key()).unwrap();
    assert_eq!((done.state, done.evidence), (AgentState::Completed, Evidence::Observed));
    assert_eq!(stored(&env, &format!("codex:{SID}:{SUB_ID}:subagent-")).len(), 2, "only its start and the hook's finish");
    // more work for it: a new turn brings it back
    append(&env.sub_path(), "{\"timestamp\":\"2026-11-24T10:00:25.000Z\",\"type\":\"event_msg\",\"payload\":{\"type\":\"task_started\",\"turn_id\":\"s2\"}}\n");
    p.on_paths(&[env.sub_path()], &NoProcs, SOON + 5_000);
    assert_eq!(state(&p, &sub_key()), AgentState::Processing);
}

#[test]
fn session_end_hook_ends_session() {
    let env = Env::new();
    let mut p = live_session(&env);
    p.on_hook(&hook("session_end", &env.main_path(), None, SOON + 1_000), &NoProcs, SOON + 1_000);
    let a = agent(&p, &main_key()).unwrap();
    assert_eq!((a.state, a.evidence), (AgentState::Disconnected, Evidence::Observed));
    // a line written before the end, read late, does not bring it back
    append(&env.main_path(), &lines(MAIN, 4, 5));
    p.on_paths(&[env.main_path()], &NoProcs, SOON + 2_000);
    assert_eq!(state(&p, &main_key()), AgentState::Disconnected);
}

#[test]
fn hostile_payload_is_ignored() {
    let env = Env::new();
    let mut p = env.pipeline();
    p.rescan(&NoProcs, SOON);
    let pre = |session: serde_json::Value, tool_use_id: serde_json::Value| {
        json!({"session_id": session, "hook_event_name": "PreToolUse", "tool_name": "Bash", "tool_input": {"command": "ls"}, "tool_use_id": tool_use_id})
    };
    for payload in [
        pre(json!("x".repeat(500)), json!("a")),
        pre(json!("a\nb"), json!("a")),
        pre(json!(7), json!("a")),
        pre(json!(SID), json!("y".repeat(200))),
        json!({"session_id": SID, "hook_event_name": "Nope"}),
        json!("not an object"),
    ] {
        p.on_hook(&HookMessage { harness: Harness::Codex, received_at_ms: SOON, payload }, &NoProcs, SOON);
    }
    assert_eq!(codex_agents(&p), 0);
}

#[test]
fn hook_transcript_outside_codex_homes_is_not_read() {
    let env = Env::new();
    let mut p = env.pipeline();
    p.rescan(&NoProcs, SOON);
    // a payload naming a rollout elsewhere (another folder, a network share) is not followed
    let elsewhere = tempfile::tempdir().unwrap();
    let foreign = elsewhere.path().join(format!("rollout-2026-11-24T10-00-00-{SID}.jsonl"));
    append(&foreign, &lines(MAIN, 1, 3));
    p.on_hook(&hook("pre_tool_use", &foreign, None, SOON + 1_000), &NoProcs, SOON + 1_000);
    assert!(stored(&env, &format!("codex:{SID}:main:turn:")).is_empty(), "a rollout outside the Codex homes was read");
    assert_eq!(state(&p, &main_key()), AgentState::Testing, "the hook itself still counts");
}

#[test]
fn no_payload_text_is_kept() {
    let env = Env::new();
    let mut p = live_session(&env);
    append(&env.sub_path(), SUB);
    let sub = env.sub_path();
    for (name, agent_transcript) in
        [("spawn_pre_tool_use", None), ("permission_request", None), ("post_tool_use", None), ("subagent_stop", Some(sub.as_path()))]
    {
        p.on_hook(&hook(name, &env.main_path(), agent_transcript, SOON + 1_000), &NoProcs, SOON + 1_000);
    }
    let text = serde_json::to_string(&Db::open(&env.db_path).unwrap().recent_events(1000).unwrap()).unwrap();
    for marker in ["PROMPT_MARKER", "DESCRIPTION_MARKER", "OUTPUT_MARKER", "REPLY_MARKER"] {
        assert!(!text.contains(marker), "{marker} leaked into stored events");
    }
}
