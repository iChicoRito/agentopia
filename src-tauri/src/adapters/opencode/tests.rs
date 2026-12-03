//! The OpenCode adapter through the whole pipeline: a synthetic database in a temp home (the real
//! one is never copied), written by a test connection while the adapter reads it read-only.

use std::path::PathBuf;

use rusqlite::{Connection, params};
use serde_json::{Value, json};

use super::OpenCodeAdapter;
use crate::adapters::claude::QUIET_END_MS;
use crate::events::{AgentState, AgentView, EventKind, Harness};
use crate::monitor::pipeline::Pipeline;
use crate::monitor::process::{ProcInfo, ProcessDiff, ProcessQuery, ProductProcess};
use crate::storage::Db;

/// The app starts at this time in every test.
const T: i64 = 1_795_514_000_000;
const DIR: &str = r"D:\Work\demo-app";
const S1: &str = "ses_main1";
const C1: &str = "ses_child1";

struct NoProcs;

impl ProcessQuery for NoProcs {
    fn alive(&self, _pid: u32, _start_unix_s: Option<i64>) -> bool {
        false
    }
}

/// OpenCode Desktop is open. Its single server is presence only, never a project folder.
struct DesktopProcs(Vec<ProductProcess>);

impl ProcessQuery for DesktopProcs {
    fn alive(&self, _pid: u32, _start_unix_s: Option<i64>) -> bool {
        false
    }

    fn product_processes(&self, product: &str) -> &[ProductProcess] {
        if product == "opencode_desktop" { &self.0 } else { &[] }
    }
}

fn desktop(pid: u32, cwd: Option<&str>, start_s: i64) -> ProductProcess {
    ProductProcess { pid, start_unix_s: start_s, cwd: cwd.map(PathBuf::from), config_dir: None }
}

/// The desktop app started 2 s before the app's first rescan.
fn desktop_now(pid: u32) -> ProductProcess {
    desktop(pid, None, (T - 2_000) / 1000)
}

/// Only the columns the adapter reads, with OpenCode's names and types.
const SCHEMA: &str = "
CREATE TABLE session_v2 (
  id text PRIMARY KEY, project_id text NOT NULL, parent_id text, slug text NOT NULL, directory text NOT NULL,
  title text, version text NOT NULL, agent text, model text, permission text,
  time_created integer NOT NULL, time_updated integer NOT NULL, time_busy integer, time_idle integer, idle_outcome text);
CREATE TABLE session_message (
  id text PRIMARY KEY, session_id text NOT NULL, type text NOT NULL, seq integer NOT NULL,
  time_created integer NOT NULL, time_updated integer NOT NULL, data text NOT NULL);
CREATE UNIQUE INDEX session_message_session_seq_idx ON session_message (session_id, seq);
CREATE INDEX session_message_session_time_created_id_idx ON session_message (session_id, time_created, id);
CREATE TABLE session_part (
  message_id text NOT NULL, session_id text NOT NULL, ordinal integer NOT NULL, type text NOT NULL, call_id text,
  time_created integer NOT NULL, time_updated integer NOT NULL, data text NOT NULL, PRIMARY KEY (message_id, ordinal));
CREATE INDEX session_part_session_message_idx ON session_part (session_id, message_id, ordinal);";

struct Env {
    home: tempfile::TempDir,
    /// OpenCode's own connection (it keeps the database open in WAL mode while it runs).
    oc: Option<Connection>,
    db_path: PathBuf,
    _db_dir: tempfile::TempDir,
}

impl Env {
    fn new() -> Env {
        let mut env = Env::without_database();
        env.create_database();
        env
    }

    fn create_database(&mut self) {
        let dir = self.home.path().join(r".local\share\opencode");
        std::fs::create_dir_all(&dir).unwrap();
        let oc = Connection::open(dir.join("opencode.db")).unwrap();
        oc.pragma_update(None, "journal_mode", "WAL").unwrap();
        oc.execute_batch(SCHEMA).unwrap();
        self.oc = Some(oc);
    }

    fn without_database() -> Env {
        let db_dir = tempfile::tempdir().unwrap();
        Env { home: tempfile::tempdir().unwrap(), oc: None, db_path: db_dir.path().join("t.db"), _db_dir: db_dir }
    }

    fn oc(&self) -> &Connection {
        self.oc.as_ref().unwrap()
    }

    fn wal(&self) -> PathBuf {
        self.home.path().join(r".local\share\opencode\opencode.db-wal")
    }

    fn pipeline(&self) -> Pipeline {
        let adapter = OpenCodeAdapter::new(self.home.path());
        Pipeline::new(Db::open(&self.db_path).unwrap(), vec![Box::new(adapter)]).unwrap()
    }

    /// A session row; `busy`/`idle` are the turn start and end times.
    #[allow(clippy::too_many_arguments)]
    fn session(&self, id: &str, parent: Option<&str>, title: &str, agent: &str, updated: i64, busy: Option<i64>, idle: Option<i64>) {
        let model = json!({"id": "deepseek-chat", "providerID": "deepseek", "variant": "default"}).to_string();
        self.oc()
            .execute(
                "INSERT OR REPLACE INTO session_v2 (id, project_id, parent_id, slug, directory, title, version, agent, model,
                   time_created, time_updated, time_busy, time_idle, idle_outcome)
                 VALUES (?1, 'p1', ?2, 'slug', ?3, ?4, '2.4.1', ?5, ?6, ?7, ?7, ?8, ?9, ?10)",
                params![id, parent, DIR, title, agent, model, updated, busy, idle, idle.map(|_| "succeeded")],
            )
            .unwrap();
    }

    /// Inserts or rewrites (same id) one message row.
    #[allow(clippy::too_many_arguments)]
    fn message(&self, id: &str, session: &str, seq: i64, kind: &str, created: i64, updated: i64, data: Value) {
        self.oc()
            .execute(
                "INSERT INTO session_message (id, session_id, type, seq, time_created, time_updated, data)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
                 ON CONFLICT(id) DO UPDATE SET time_updated = excluded.time_updated, data = excluded.data",
                params![id, session, kind, seq, created, updated, data.to_string()],
            )
            .unwrap();
    }

    /// One `session_part` row (OpenCode 2.4 keeps a running message's parts there; content stays []).
    #[allow(clippy::too_many_arguments)]
    fn part(&self, message: &str, session: &str, ordinal: i64, created: i64, updated: i64, data: Value) {
        let kind = data["type"].as_str().unwrap().to_string();
        let call = data["id"].as_str().map(str::to_owned);
        self.oc()
            .execute(
                "INSERT INTO session_part (message_id, session_id, ordinal, type, call_id, time_created, time_updated, data)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
                 ON CONFLICT(message_id, ordinal) DO UPDATE SET time_updated = excluded.time_updated, data = excluded.data",
                params![message, session, ordinal, kind, call, created, updated, data.to_string()],
            )
            .unwrap();
    }

    fn user(&self, id: &str, session: &str, seq: i64, at: i64) {
        self.message(id, session, seq, "user", at, at, json!({"time": {"created": at}, "text": "SECRET-PROMPT", "files": [], "agents": []}));
    }

    /// An assistant row holding the given content elements.
    fn assistant(&self, id: &str, session: &str, seq: i64, created: i64, updated: i64, content: Vec<Value>) {
        let data = json!({
            "time": {"created": created}, "agent": "build",
            "model": {"id": "deepseek-chat", "providerID": "deepseek", "variant": "default"},
            "content": content, "finish": "tool-calls", "cost": 0.0,
        });
        self.message(id, session, seq, "assistant", created, updated, data);
    }

    fn idle(&self, id: &str, session: &str, seq: i64, at: i64) {
        self.message(id, session, seq, "idle", at, at, json!({"time": {"created": at}, "outcome": "succeeded"}));
    }
}

/// A tool element as OpenCode stores it in an assistant row's `content[]`.
fn tool(id: &str, name: &str, status: &str, input: Value, ran: i64, completed: Option<i64>) -> Value {
    let mut time = json!({"created": ran - 10, "ran": ran});
    if let Some(done) = completed {
        time["completed"] = json!(done);
    }
    json!({
        "type": "tool", "id": id, "name": name, "executed": true,
        "state": {"status": status, "input": input, "content": [{"type": "text", "text": "SECRET-OUTPUT"}], "metadata": {"truncated": false}},
        "time": time,
    })
}

fn opencode(pid: u32) -> ProcInfo {
    ProcInfo { pid, parent_pid: None, harness: Harness::OpenCode, start_unix_s: 0, cwd: Some(PathBuf::from(DIR)), env_config_dir: None, tool: None }
}

/// OpenCode runs in the session's folder (seen by the startup process scan, before the first rescan).
fn running(p: &mut Pipeline) {
    p.on_process(&ProcessDiff { started: vec![opencode(41)], exited: vec![] }, &NoProcs, T);
}

fn changed(env: &Env, p: &mut Pipeline, now: i64) {
    p.on_paths(&[env.wal()], &NoProcs, now);
}

fn changed_with(env: &Env, p: &mut Pipeline, procs: &dyn ProcessQuery, now: i64) {
    p.on_paths(&[env.wal()], procs, now);
}

fn agent(p: &Pipeline, key: &str) -> Option<AgentView> {
    p.manager().lock().unwrap().get(key).cloned()
}

fn state(p: &Pipeline, key: &str) -> AgentState {
    agent(p, key).unwrap_or_else(|| panic!("no agent {key}")).state
}

fn main_key() -> String {
    format!("open_code:{S1}:main")
}

fn child_key() -> String {
    format!("open_code:{S1}:{C1}")
}

fn stored(env: &Env) -> Vec<crate::events::AgentEvent> {
    Db::open(&env.db_path).unwrap().recent_events(1000).unwrap()
}

/// A session busy when the app starts, with a tool running.
fn busy_at_startup(env: &Env) {
    env.session(S1, None, "Fix login", "build", T - 4000, Some(T - 5000), None);
    env.user("m1", S1, 1, T - 5000);
    env.assistant("m2", S1, 2, T - 4500, T - 3000, vec![tool("t1", "shell", "running", json!({"command": "cargo test"}), T - 3000, None)]);
}

#[test]
fn busy_session_at_startup_appears_live() {
    let env = Env::new();
    busy_at_startup(&env);
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    let a = agent(&p, &main_key()).expect("a busy OpenCode session appears");
    assert_eq!(a.harness, Harness::OpenCode);
    assert_eq!(a.title.as_deref(), Some("Fix login"));
    assert_eq!(a.workspace.as_deref(), Some(DIR));
    assert_eq!(a.model.as_deref(), Some("deepseek-chat"));
    assert_eq!(a.state, AgentState::Testing, "the running tool is `cargo test`");
}

#[test]
fn finished_history_at_startup_is_skipped() {
    let env = Env::new();
    env.session("old", None, "Old work", "build", T - 3_600_000, Some(T - 3_700_000), Some(T - 3_600_000));
    env.user("o1", "old", 1, T - 3_700_000);
    env.idle("o2", "old", 2, T - 3_600_000);
    busy_at_startup(&env);
    let mut p = env.pipeline();
    // no OpenCode process works in the folder: the busy row is left over from a crash
    p.rescan(&NoProcs, T);
    assert!(p.manager().lock().unwrap().snapshot().is_empty());
    assert!(stored(&env).is_empty());
}

#[test]
fn desktop_app_makes_only_current_recent_sessions_live_at_startup() {
    let env = Env::new();
    // Written by the desktop process that is open now.
    env.session(S1, None, "Current", "build", T - 1000, Some(T - 1500), None);
    env.user("m1", S1, 1, T - 1500);
    env.assistant("m2", S1, 2, T - 1200, T - 1000, vec![tool("t1", "shell", "running", json!({"command": "cargo test"}), T - 1000, None)]);
    // Recent, but left busy by the desktop process that closed before this window opened.
    env.session("ses_prior", None, "Prior", "build", T - 4000, Some(T - 4500), None);
    env.user("p1", "ses_prior", 1, T - 4500);
    env.assistant("p2", "ses_prior", 2, T - 4200, T - 4000, vec![tool("pt", "shell", "running", json!({"command": "cargo test"}), T - 4000, None)]);
    // The new window touched the row, but the turn itself started before it: still history.
    env.session("ses_touched", None, "Touched", "build", T - 1000, Some(T - 5000), None);
    env.user("u1", "ses_touched", 1, T - 5000);
    env.assistant("u2", "ses_touched", 2, T - 4500, T - 1000, vec![tool("ut", "shell", "running", json!({"command": "cargo test"}), T - 1000, None)]);
    // Old history.
    env.session("ses_old", None, "Old", "build", T - 3_600_000, Some(T - 3_700_000), Some(T - 3_600_000));
    env.user("o1", "ses_old", 1, T - 3_700_000);
    env.idle("o2", "ses_old", 2, T - 3_600_000);

    let mut p = env.pipeline();
    let desktop = DesktopProcs(vec![desktop_now(77)]);
    p.rescan(&desktop, T);

    assert_eq!(state(&p, &main_key()), AgentState::Testing, "the current process's running tool");
    assert!(agent(&p, "open_code:ses_prior:main").is_none(), "a prior process's recent busy row is history");
    assert!(agent(&p, "open_code:ses_touched:main").is_none(), "a touched row whose turn started before this window is history");
    assert!(agent(&p, "open_code:ses_old:main").is_none(), "old history stays history");
}

#[test]
fn desktop_sidecar_cwd_does_not_make_old_sessions_live() {
    let env = Env::new();
    env.session(S1, None, "Old idle", "build", T - 3_600_000, Some(T - 3_700_000), Some(T - 3_600_000));
    env.user("m1", S1, 1, T - 3_700_000);
    env.idle("m2", S1, 2, T - 3_600_000);
    env.session("ses_old_busy", None, "Old busy", "build", T - 3_600_000, Some(T - 3_700_000), None);
    env.user("b1", "ses_old_busy", 1, T - 3_700_000);
    env.assistant("b2", "ses_old_busy", 2, T - 3_650_000, T - 3_600_000, vec![tool("bt", "read", "running", json!({"path": "a"}), T - 3_600_000, None)]);

    // The desktop app's global cwd happens to equal the project folder. That is not evidence
    // that a CLI works in that folder.
    let desktop = DesktopProcs(vec![desktop(77, Some(DIR), (T - 2000) / 1000)]);
    let mut p = env.pipeline();
    p.rescan(&desktop, T);

    assert!(agent(&p, &main_key()).is_none(), "an old idle row is not made live by a global cwd");
    assert!(agent(&p, "open_code:ses_old_busy:main").is_none(), "an old busy row is not made live by a global cwd");
}

#[test]
fn desktop_app_alone_does_not_keep_a_quiet_session_alive() {
    let env = Env::new();
    let desktop = DesktopProcs(vec![desktop_now(77)]);
    let mut p = env.pipeline();
    p.rescan(&desktop, T);

    env.session(S1, None, "Fix login", "build", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    changed_with(&env, &mut p, &desktop, T + 1100);
    assert_eq!(state(&p, &main_key()), AgentState::Processing);

    // The desktop window is still open, but this project has been quiet for longer than the
    // session window: the app's presence must not keep it live.
    p.rescan(&desktop, T + 1100 + QUIET_END_MS + 1000);
    assert_eq!(state(&p, &main_key()), AgentState::Disconnected);
}

#[test]
fn desktop_and_cli_share_one_session_stream() {
    let env = Env::new();
    busy_at_startup(&env);
    let desktop = DesktopProcs(vec![desktop_now(77)]);
    let mut p = env.pipeline();
    // A real CLI works in the folder, and the desktop app is open.
    running(&mut p);
    p.rescan(&desktop, T);
    plugin(&mut p, T + 500, json!({"event": "session.status", "session_id": S1, "status": "busy"}));
    changed_with(&env, &mut p, &desktop, T + 600);

    assert_eq!(p.manager().lock().unwrap().snapshot().len(), 1, "one session, not one per source");
    let starts = stored(&env).iter().filter(|e| e.kind == EventKind::SessionStarted).count();
    assert_eq!(starts, 1, "the CLI, the desktop and the plugin must not start the same session twice");
}

#[test]
fn desktop_app_restores_a_recent_idle_session_for_a_restored_agent() {
    let env = Env::new();
    env.session(S1, None, "Fix login", "build", T - 1000, Some(T - 9000), Some(T - 1000));
    env.user("m1", S1, 1, T - 9000);
    env.idle("m2", S1, 2, T - 1000);
    // Same shape, but written before the desktop window that is open now: not restored.
    env.session("ses_prior", None, "Prior", "build", T - 4000, Some(T - 9000), Some(T - 4000));
    env.user("p1", "ses_prior", 1, T - 9000);
    env.idle("p2", "ses_prior", 2, T - 4000);

    let desktop = DesktopProcs(vec![desktop_now(77)]);
    let mut adapter = OpenCodeAdapter::new(env.home.path());
    let mut tailer = crate::monitor::tailer::Tailer::new(Default::default());
    let restored: std::collections::HashSet<String> = [main_key()].into_iter().collect();
    let mut ctx = crate::adapters::SourceCtx {
        tailer: &mut tailer,
        procs: &desktop,
        now_ms: T,
        restored_agents: &restored,
        watcher_active: false,
    };
    let mut out = Vec::new();
    crate::adapters::HarnessAdapter::rescan(&mut adapter, &mut ctx, &mut out);

    let live = crate::adapters::HarnessAdapter::live_agents(&adapter);
    assert_eq!(live, vec![(S1.to_string(), "main".to_string())], "only the current process's recent idle session");
}

#[test]
fn a_new_turn_drives_states() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    env.session(S1, None, "Fix login", "build", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    changed(&env, &mut p, T + 1100);
    assert_eq!(state(&p, &main_key()), AgentState::Processing);
    let read = |status: &str, done: Option<i64>| vec![tool("t1", "read", status, json!({"path": "src/a.rs"}), T + 2000, done)];
    env.assistant("m2", S1, 2, T + 1500, T + 2000, read("running", None));
    changed(&env, &mut p, T + 2100);
    let a = agent(&p, &main_key()).unwrap();
    assert_eq!((a.state, a.target.as_deref()), (AgentState::Reading, Some("src/a.rs")));
    // OpenCode rewrites the same row when the tool ends
    env.assistant("m2", S1, 2, T + 1500, T + 3000, read("completed", Some(T + 3000)));
    changed(&env, &mut p, T + 3100);
    assert_eq!(state(&p, &main_key()), AgentState::Processing);
    env.idle("m3", S1, 3, T + 4000);
    changed(&env, &mut p, T + 4100);
    assert_eq!(state(&p, &main_key()), AgentState::Completed);
}

#[test]
fn a_tool_first_seen_finished_gives_a_start_and_an_end() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    env.session(S1, None, "Fix login", "build", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    env.assistant("m2", S1, 2, T + 1500, T + 3000, vec![tool("t1", "edit", "completed", json!({"path": "src/a.rs"}), T + 2000, Some(T + 3000))]);
    changed(&env, &mut p, T + 3100);
    let kinds: Vec<EventKind> = stored(&env).iter().filter(|e| e.dedupe_key.contains(":tool:t1:")).map(|e| e.kind).collect();
    assert_eq!(kinds, [EventKind::ToolStarted, EventKind::ToolFinished]);
}

#[test]
fn a_failed_tool_shows_an_error() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    env.session(S1, None, "Fix login", "build", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    env.assistant("m2", S1, 2, T + 1500, T + 3000, vec![tool("t1", "shell", "error", json!({"command": "npm run build"}), T + 2000, Some(T + 3000))]);
    changed(&env, &mut p, T + 3100);
    assert_eq!(state(&p, &main_key()), AgentState::Error);
}

#[test]
fn a_child_session_nests_under_its_parent() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    env.session(S1, None, "Fix login", "Hermes", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    let spawn = tool("t1", "subagent", "running", json!({"agent": "explorer", "description": "Map the UI", "prompt": "SECRET-TASK"}), T + 2000, None);
    env.assistant("m2", S1, 2, T + 1500, T + 2000, vec![spawn]);
    env.session(C1, Some(S1), "Map the UI", "Hermes/explorer", T + 2100, Some(T + 2100), None);
    env.user("c1", C1, 1, T + 2100);
    changed(&env, &mut p, T + 2200);
    assert_eq!(state(&p, &main_key()), AgentState::Delegating);
    let c = agent(&p, &child_key()).expect("the child session is a subagent of the main session");
    assert_eq!(c.parent_key.as_deref(), Some(main_key().as_str()));
    assert_eq!(c.title.as_deref(), Some("Map the UI"));
    assert_eq!(c.agent_type.as_deref(), Some("explorer"));
    env.idle("c2", C1, 2, T + 5000);
    changed(&env, &mut p, T + 5100);
    assert_eq!(state(&p, &child_key()), AgentState::Completed, "its turn ended: the subagent is done");
}

#[test]
fn opencode_exit_ends_its_sessions() {
    let env = Env::new();
    busy_at_startup(&env);
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    p.on_process(&ProcessDiff { started: vec![], exited: vec![opencode(41)] }, &NoProcs, T + 1000);
    assert_eq!(state(&p, &main_key()), AgentState::Disconnected);
}

#[test]
fn a_quiet_session_with_no_opencode_in_its_folder_ends() {
    let env = Env::new();
    let mut p = env.pipeline();
    p.rescan(&NoProcs, T);
    // OpenCode serve or desktop: no process in the folder, but the database is written
    env.session(S1, None, "Fix login", "build", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    env.idle("m2", S1, 2, T + 2000);
    changed(&env, &mut p, T + 2100);
    assert_eq!(state(&p, &main_key()), AgentState::Completed);
    p.rescan(&NoProcs, T + 2100 + QUIET_END_MS + 1000);
    assert_eq!(state(&p, &main_key()), AgentState::Disconnected);
}

#[test]
fn restart_does_not_duplicate_opencode_events() {
    let env = Env::new();
    busy_at_startup(&env);
    for _ in 0..2 {
        let mut p = env.pipeline();
        running(&mut p);
        p.rescan(&NoProcs, T);
    }
    let keys: Vec<String> = stored(&env).into_iter().map(|e| e.dedupe_key).collect();
    let tools = keys.iter().filter(|k| k.contains(":tool:t1:start")).count();
    assert_eq!(tools, 1, "{keys:?}");
}

#[test]
fn no_prompt_task_or_tool_output_is_kept() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    env.session(S1, None, "Fix login", "Hermes", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    let spawn = tool("t1", "subagent", "completed", json!({"agent": "explorer", "description": "Map", "prompt": "SECRET-TASK"}), T + 2000, Some(T + 3000));
    env.assistant("m2", S1, 2, T + 1500, T + 3000, vec![spawn]);
    changed(&env, &mut p, T + 3100);
    let events = stored(&env);
    assert!(!events.is_empty());
    let all = serde_json::to_string(&events).unwrap();
    assert!(!all.contains("SECRET"), "{all}");
}

#[test]
fn the_database_is_opened_read_only() {
    let env = Env::new();
    let path = env.home.path().join(r".local\share\opencode\opencode.db");
    let conn = super::db::open(&path).unwrap();
    assert!(conn.execute("CREATE TABLE ours (a INTEGER)", []).is_err(), "a write must fail");
    assert!(conn.query_row("SELECT count(*) FROM session_v2", [], |r| r.get::<_, i64>(0)).is_ok());
}

#[test]
fn a_missing_database_is_quiet_until_it_appears() {
    let mut env = Env::without_database();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    assert!(p.manager().lock().unwrap().snapshot().is_empty());
    // OpenCode's first run creates the database after the app started
    env.create_database();
    p.rescan(&NoProcs, T);
    env.session(S1, None, "Fix login", "build", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    p.rescan(&NoProcs, T + 1100);
    assert_eq!(state(&p, &main_key()), AgentState::Processing, "the 10 s rescan opens a database created later");
}

/// Hand-run check on this computer's real database (read-only): every message of the newest
/// 100 sessions goes through the parser without a panic. Prints counts per event kind only.
#[test]
#[ignore]
fn parses_the_real_database_read_only() {
    let home = std::env::var_os("USERPROFILE").map(PathBuf::from).expect("USERPROFILE");
    let dir = home.join(r".local\share\opencode");
    assert!(dir.join("opencode.db-wal").is_file(), "start OpenCode before running this live check");
    let conn = super::db::open(&dir.join("opencode.db")).expect("open read-only");
    let sessions = super::db::sessions_updated_after(&conn, 0).unwrap();
    let mut counts = std::collections::BTreeMap::new();
    let (mut rows, mut bad) = (0, 0);
    for row in sessions.iter().rev().take(100) {
        let mut s = super::new_session(row, row.id.clone(), "");
        for m in super::db::messages(&conn, &row.id, 0, -1).unwrap() {
            rows += 1;
            bad += usize::from(serde_json::from_str::<Value>(&m.data).is_err());
            let mut out = Vec::new();
            super::message_events(&mut s, &m, &mut out);
            for e in out {
                *counts.entry(format!("{:?}", e.kind)).or_insert(0) += 1;
            }
        }
    }
    println!("sessions {} (read 100), messages {rows}, not JSON {bad}, events {counts:?}", sessions.len());
    assert_eq!(bad, 0);
}

fn plugin(p: &mut Pipeline, at: i64, payload: Value) {
    let msg = crate::monitor::pipe_server::HookMessage { harness: Harness::OpenCode, received_at_ms: at, payload };
    p.on_hook(&msg, &NoProcs, at);
}

fn asked(session: &str, id: &str) -> Value {
    json!({"event": "permission.asked", "session_id": session, "request_id": id, "permission": "bash", "pattern": "npm test"})
}

#[test]
fn a_plugin_permission_prompt_shows_and_its_reply_resumes() {
    let env = Env::new();
    busy_at_startup(&env);
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    plugin(&mut p, T + 500, asked(S1, "per_1"));
    let a = agent(&p, &main_key()).unwrap();
    assert_eq!((a.state, a.evidence), (AgentState::PermissionRequired, crate::events::Evidence::Observed));
    let ev = stored(&env).into_iter().find(|e| e.kind == EventKind::PermissionRequested).expect("stored");
    assert_eq!((ev.source, ev.target.as_deref()), (crate::events::EventSource::Plugin, Some("npm test")));
    plugin(&mut p, T + 900, json!({"event": "permission.replied", "session_id": S1, "request_id": "per_1"}));
    assert_eq!(state(&p, &main_key()), AgentState::Testing, "approved: back to the running tool");
}

#[test]
fn a_plugin_question_shows_waiting() {
    let env = Env::new();
    busy_at_startup(&env);
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    plugin(&mut p, T + 500, json!({"event": "question.asked", "session_id": S1, "request_id": "que_1"}));
    assert_eq!(state(&p, &main_key()), AgentState::Waiting);
    plugin(&mut p, T + 900, json!({"event": "question.replied", "session_id": S1, "request_id": "que_1"}));
    assert_ne!(state(&p, &main_key()), AgentState::Waiting);
}

#[test]
fn a_child_sessions_prompt_shows_on_the_child() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    env.session(S1, None, "Fix login", "Hermes", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    env.session(C1, Some(S1), "Map the UI", "Hermes/explorer", T + 2100, Some(T + 2100), None);
    env.user("c1", C1, 1, T + 2100);
    changed(&env, &mut p, T + 2200);
    plugin(&mut p, T + 2500, asked(C1, "per_2"));
    assert_eq!(state(&p, &child_key()), AgentState::PermissionRequired);
    assert_ne!(state(&p, &main_key()), AgentState::PermissionRequired);
}

#[test]
fn plugin_status_for_a_session_not_seen_yet_starts_it_observed() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    // the status event can arrive before OpenCode writes the turn's first row
    env.session(S1, None, "Fix login", "build", T + 1000, Some(T + 1000), None);
    plugin(&mut p, T + 1000, json!({"event": "session.status", "session_id": S1, "status": "busy"}));
    let a = agent(&p, &main_key()).expect("the plugin proves the session runs");
    assert_eq!((a.state, a.evidence, a.title.as_deref()), (AgentState::Processing, crate::events::Evidence::Observed, Some("Fix login")));
    // OpenCode writes the turn's idle row, then reports idle; the row ends the turn
    env.idle("m2", S1, 1, T + 3000);
    plugin(&mut p, T + 3000, json!({"event": "session.status", "session_id": S1, "status": "idle"}));
    assert_eq!(state(&p, &main_key()), AgentState::Completed);
}

#[test]
fn a_hostile_plugin_payload_is_ignored() {
    let env = Env::new();
    busy_at_startup(&env);
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    let before = stored(&env).len();
    for payload in [
        asked(&"x".repeat(129), "per_1"),
        asked(S1, "per\n1"),
        json!({"event": "permission.asked", "request_id": "per_1"}),
        json!({"event": "session.deleted", "session_id": S1}),
        json!("not an object"),
        asked("ses_unknown", "per_1"),
    ] {
        plugin(&mut p, T + 500, payload);
    }
    assert_eq!(stored(&env).len(), before);
}

#[test]
fn tool_parts_in_their_own_table_drive_states() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    env.session(S1, None, "Fix login", "build", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    env.assistant("m2", S1, 2, T + 1500, T + 1500, vec![]);
    env.part("m2", S1, 0, T + 1600, T + 2000, tool("t1", "shell", "running", json!({"command": "cargo test"}), T + 2000, None));
    changed(&env, &mut p, T + 2100);
    assert_eq!(state(&p, &main_key()), AgentState::Testing, "a running tool part");
    env.part("m2", S1, 0, T + 1600, T + 3000, tool("t1", "shell", "completed", json!({"command": "cargo test"}), T + 2000, Some(T + 3000)));
    changed(&env, &mut p, T + 3100);
    assert_eq!(state(&p, &main_key()), AgentState::Processing);
    let all = serde_json::to_string(&stored(&env)).unwrap();
    assert!(!all.contains("SECRET"), "{all}");
}

// Final review fixes (M4b).

#[test]
fn a_row_written_in_the_same_millisecond_as_the_last_one_read_is_not_missed() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    env.session(S1, None, "Fix login", "build", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    env.assistant("m2", S1, 2, T + 1500, T + 2000, vec![tool("t1", "read", "completed", json!({"path": "a"}), T + 1800, Some(T + 2000))]);
    changed(&env, &mut p, T + 2000);
    // the turn's idle row is committed later, stamped the same millisecond
    env.idle("m3", S1, 3, T + 2000);
    changed(&env, &mut p, T + 2100);
    assert_eq!(state(&p, &main_key()), AgentState::Completed);
    // two tool parts ending in one millisecond, in two commits
    env.user("m4", S1, 4, T + 3000);
    env.assistant("m5", S1, 5, T + 3100, T + 3100, vec![]);
    env.part("m5", S1, 0, T + 3200, T + 4000, tool("p1", "read", "completed", json!({"path": "a"}), T + 3300, Some(T + 4000)));
    changed(&env, &mut p, T + 4000);
    env.part("m5", S1, 1, T + 3200, T + 4000, tool("p2", "read", "completed", json!({"path": "b"}), T + 3300, Some(T + 4000)));
    changed(&env, &mut p, T + 4100);
    let ends = stored(&env).iter().filter(|e| e.dedupe_key.ends_with(":tool:p1:end") || e.dedupe_key.ends_with(":tool:p2:end")).count();
    assert_eq!(ends, 2);
}

#[test]
fn a_finished_child_session_is_not_revived_by_a_rewritten_row() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    env.session(S1, None, "Fix login", "Hermes", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    env.session(C1, Some(S1), "Map the UI", "Hermes/explorer", T + 2100, Some(T + 2100), None);
    env.user("c1", C1, 1, T + 2100);
    env.assistant("c2", C1, 2, T + 2200, T + 2300, vec![tool("ct", "read", "completed", json!({"path": "a"}), T + 2250, Some(T + 2300))]);
    env.idle("c3", C1, 3, T + 2400);
    changed(&env, &mut p, T + 2500);
    assert_eq!(state(&p, &child_key()), AgentState::Completed);
    // OpenCode rewrites the child's last assistant row (tokens) after the turn ended
    env.assistant("c2", C1, 2, T + 2200, T + 2600, vec![tool("ct", "read", "completed", json!({"path": "a"}), T + 2250, Some(T + 2300))]);
    changed(&env, &mut p, T + 2700);
    assert_eq!(state(&p, &child_key()), AgentState::Completed, "no new turn: still done");
    // a new prompt is a new task: it comes back
    env.session(C1, Some(S1), "Map the UI", "Hermes/explorer", T + 3000, Some(T + 3000), Some(T + 2400));
    env.user("c4", C1, 4, T + 3000);
    changed(&env, &mut p, T + 3100);
    assert_eq!(state(&p, &child_key()), AgentState::Processing);
}

#[test]
fn an_idle_child_session_at_startup_is_not_live() {
    let env = Env::new();
    env.session(S1, None, "Fix login", "Hermes", T - 4000, Some(T - 9000), Some(T - 4000));
    env.session(C1, Some(S1), "Map the UI", "Hermes/explorer", T - 5000, Some(T - 8000), Some(T - 5000));
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    let live = p.manager().lock().unwrap().snapshot().len();
    assert_eq!(live, 0, "nothing to show at startup");
    // the adapter must not report the finished child as running (startup end of restored agents)
    let mut adapter = OpenCodeAdapter::new(env.home.path());
    let mut tailer = crate::monitor::tailer::Tailer::new(Default::default());
    let mut ctx = crate::adapters::SourceCtx {
        tailer: &mut tailer,
        procs: &NoProcs,
        now_ms: T,
        restored_agents: &Default::default(),
        watcher_active: false,
    };
    let mut out = Vec::new();
    crate::adapters::HarnessAdapter::on_process(&mut adapter, &ProcessDiff { started: vec![opencode(41)], exited: vec![] }, &mut ctx, &mut out);
    crate::adapters::HarnessAdapter::rescan(&mut adapter, &mut ctx, &mut out);
    let live = crate::adapters::HarnessAdapter::live_agents(&adapter);
    assert!(!live.iter().any(|(_, aid)| aid == C1), "{live:?}");
}

#[test]
fn a_closed_database_is_not_opened_so_no_wal_files_are_created() {
    let mut env = Env::new();
    env.session(S1, None, "Fix login", "build", T - 4000, Some(T - 5000), Some(T - 4000));
    // OpenCode closed: its last connection checkpoints and deletes -wal and -shm
    env.oc = None;
    let dir = env.home.path().join(r".local\share\opencode");
    assert!(!dir.join("opencode.db-wal").exists() && !dir.join("opencode.db-shm").exists());
    let mut p = env.pipeline();
    p.rescan(&NoProcs, T);
    p.rescan(&NoProcs, T + 10_000);
    assert!(!dir.join("opencode.db-wal").exists(), "the app created a file in OpenCode's folder");
    assert!(!dir.join("opencode.db-shm").exists(), "the app created a file in OpenCode's folder");
}

#[test]
fn a_reply_that_arrives_before_its_prompt_leaves_no_prompt_open() {
    let env = Env::new();
    busy_at_startup(&env);
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    // one relay process per event: an instant auto-reject can overtake its prompt
    plugin(&mut p, T + 500, json!({"event": "permission.replied", "session_id": S1, "request_id": "per_9"}));
    plugin(&mut p, T + 501, asked(S1, "per_9"));
    assert_ne!(state(&p, &main_key()), AgentState::PermissionRequired);
}

#[test]
fn a_huge_or_odd_permission_name_is_bounded() {
    let env = Env::new();
    busy_at_startup(&env);
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    let long = format!("bash\u{7}{}", "x".repeat(100_000));
    plugin(&mut p, T + 500, json!({"event": "permission.asked", "session_id": S1, "request_id": "per_3", "permission": long}));
    let ev = stored(&env).into_iter().find(|e| e.kind == EventKind::PermissionRequested).expect("the prompt is kept");
    let name = ev.tool_name.unwrap_or_default();
    assert!(name.chars().count() <= 161 && !name.chars().any(char::is_control), "{} chars", name.chars().count());
}

// Deferred minors M2–M4 (after the M4b check-in).

#[test]
fn one_bad_row_does_not_stop_the_others() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    // a row whose time is text: SQLite stores it, reading it as a number fails
    env.oc()
        .execute(
            "INSERT INTO session_v2 (id, project_id, slug, directory, title, version, time_created, time_updated, time_busy)
             VALUES ('bad', 'p1', 'slug', ?1, 'Bad', '2.4.1', ?2, ?2, 'oops')",
            params![DIR, T + 900],
        )
        .unwrap();
    env.session(S1, None, "Fix login", "build", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    env.message("m2", S1, 2, "user", T + 1100, T + 1100, json!({"time": {"created": "not a number"}}));
    env.oc().execute("UPDATE session_message SET seq = 'x' WHERE id = 'm2'", []).unwrap();
    changed(&env, &mut p, T + 1200);
    assert_eq!(state(&p, &main_key()), AgentState::Processing, "the good session is read past both bad rows");
}

#[test]
fn a_failed_read_is_tried_again_on_the_next_change() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    env.session(S1, None, "Fix login", "build", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    // the message table cannot be read for a moment (a schema change while OpenCode migrates)
    env.oc().execute_batch("ALTER TABLE session_message RENAME TO sm_moved").unwrap();
    changed(&env, &mut p, T + 1100);
    env.oc().execute_batch("ALTER TABLE sm_moved RENAME TO session_message").unwrap();
    changed(&env, &mut p, T + 1200);
    assert_eq!(state(&p, &main_key()), AgentState::Processing, "the session changed before the failed read is read now");
}

#[test]
fn a_new_sessions_first_prompt_before_its_title_is_kept() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    // the prompt is written first; the generated title updates the session row later
    env.user("m1", S1, 1, T + 500);
    env.session(S1, None, "Fix login", "build", T + 1000, Some(T + 500), None);
    changed(&env, &mut p, T + 1100);
    assert!(stored(&env).iter().any(|e| e.kind == EventKind::PromptSubmitted), "the first prompt is stored");
}

#[test]
fn a_grandchild_session_nests_two_deep() {
    let env = Env::new();
    let mut p = env.pipeline();
    running(&mut p);
    p.rescan(&NoProcs, T);
    env.session(S1, None, "Fix login", "Hermes", T + 1000, Some(T + 1000), None);
    env.user("m1", S1, 1, T + 1000);
    env.session(C1, Some(S1), "Plan", "Hermes/planner", T + 1100, Some(T + 1100), None);
    env.user("c1", C1, 1, T + 1100);
    // several grandchildren, so a lucky read order cannot hide the bug
    for i in 0..6 {
        let g = format!("ses_grand{i}");
        env.session(&g, Some(C1), "Look", "Hermes/explorer", T + 1050, Some(T + 1050), None);
        env.user(&format!("g{i}"), &g, 1, T + 1150);
    }
    changed(&env, &mut p, T + 1200);
    for i in 0..6 {
        let g = agent(&p, &format!("open_code:{S1}:ses_grand{i}")).expect("a grandchild agent");
        assert_eq!((g.depth, g.parent_key.as_deref()), (2, Some(child_key().as_str())), "grandchild {i}");
    }
}

#[test]
fn desktop_exit_releases_the_read_only_connection() {
    let env = Env::new();
    env.session(S1, None, "Fix login", "build", T - 1000, Some(T - 1500), None);
    env.user("m1", S1, 1, T - 1500);

    let mut adapter = OpenCodeAdapter::new(env.home.path());
    let mut tailer = crate::monitor::tailer::Tailer::new(Default::default());
    let restored: std::collections::HashSet<String> = Default::default();
    let mut out = Vec::new();

    let desktop = DesktopProcs(vec![desktop_now(77)]);
    let mut ctx = crate::adapters::SourceCtx {
        tailer: &mut tailer,
        procs: &desktop,
        now_ms: T,
        restored_agents: &restored,
        watcher_active: false,
    };
    crate::adapters::HarnessAdapter::rescan(&mut adapter, &mut ctx, &mut out);
    assert!(adapter.conn.is_some(), "the desktop app keeps the database open");

    let closed = DesktopProcs(vec![]);
    let mut ctx = crate::adapters::SourceCtx {
        tailer: &mut tailer,
        procs: &closed,
        now_ms: T + 1000,
        restored_agents: &restored,
        watcher_active: false,
    };
    crate::adapters::HarnessAdapter::rescan(&mut adapter, &mut ctx, &mut out);
    assert!(adapter.conn.is_none(), "the read-only handle is dropped after the desktop app exits");
}
