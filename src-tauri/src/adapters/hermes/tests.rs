//! Synthetic Hermes state databases. No real prompt, transcript or credential is copied.

use std::collections::HashSet;
use std::path::PathBuf;

use rusqlite::{Connection, params};
use serde_json::json;

use super::*;
use crate::adapters::pi::LiveProduct;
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

struct Fixture {
    _dir: tempfile::TempDir,
    root: PathBuf,
    conn: Option<Connection>,
}

impl Fixture {
    fn new() -> Fixture {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("hermes");
        std::fs::create_dir_all(&root).unwrap();
        let conn = Connection::open(root.join("state.db")).unwrap();
        conn.pragma_update(None, "journal_mode", "WAL").unwrap();
        conn.pragma_update(None, "wal_autocheckpoint", 0).unwrap();
        conn.execute_batch(SCHEMA).unwrap();
        Fixture { _dir: dir, root, conn: Some(conn) }
    }

    fn conn(&self) -> &Connection {
        self.conn.as_ref().unwrap()
    }

    fn product(&self) -> LiveProduct {
        LiveProduct { pid: 42, start_unix_s: 100, cwd: Some(PathBuf::from(CWD)), config_dir: Some(self.root.clone()) }
    }

    fn session(&self, id: &str, ended_at: Option<f64>, last_activity: f64) {
        self.conn()
            .execute(
                "INSERT INTO sessions (id, display_name, title, model, started_at, ended_at, cwd, last_activity_at, archived, hidden) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, 0)",
                params![id, "Work", "Work", "hermes-4", T as f64 / 1000.0 - 10.0, ended_at, CWD, last_activity],
            )
            .unwrap();
    }

    fn lease(&self, id: &str, expires: f64) {
        self.conn()
            .execute(
                "INSERT INTO session_turn_leases (conversation_id, holder, acquired_at, expires_at) VALUES (?1, ?2, ?3, ?4)",
                params![id, "pid=42:turn=1", T as f64 / 1000.0, expires],
            )
            .unwrap();
    }

    fn heartbeat(&self, at: f64) {
        self.conn()
            .execute(
                "INSERT INTO gateway_heartbeats (backend_id, pid, started_at, last_heartbeat, profile, host) VALUES ('b', 42, ?1, ?2, 'default', '')",
                params![at, at],
            )
            .unwrap();
    }

    #[allow(clippy::too_many_arguments)]
    fn message(&self, sid: &str, role: &str, at: f64, tool_calls: Option<&str>, tool_call_id: Option<&str>, tool_name: Option<&str>, finish: Option<&str>) {
        self.conn()
            .execute(
                "INSERT INTO messages (session_id, role, content, tool_calls, tool_call_id, tool_name, timestamp, finish_reason) \
                 VALUES (?1, ?2, 'secret content', ?3, ?4, ?5, ?6, ?7)",
                params![sid, role, tool_calls, tool_call_id, tool_name, at, finish],
            )
            .unwrap();
    }

}

const SCHEMA: &str = r#"
CREATE TABLE sessions (
  id TEXT PRIMARY KEY, display_name TEXT, title TEXT, model TEXT, parent_session_id TEXT,
  started_at REAL NOT NULL, ended_at REAL, end_reason TEXT, cwd TEXT, last_activity_at REAL,
  archived INTEGER DEFAULT 0, hidden INTEGER DEFAULT 0
);
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT,
  tool_call_id TEXT, tool_calls TEXT, tool_name TEXT, timestamp REAL NOT NULL, finish_reason TEXT,
  active INTEGER DEFAULT 1
);
CREATE TABLE gateway_heartbeats (
  backend_id TEXT PRIMARY KEY, pid INTEGER NOT NULL, started_at REAL NOT NULL,
  last_heartbeat REAL NOT NULL, profile TEXT NOT NULL DEFAULT '', host TEXT NOT NULL DEFAULT ''
);
CREATE TABLE session_turn_leases (
  conversation_id TEXT PRIMARY KEY, holder TEXT NOT NULL, acquired_at REAL NOT NULL, expires_at REAL NOT NULL
);
"#;

fn poll(adapter: &mut HermesAdapter, products: &[LiveProduct], now_ms: i64) -> Vec<AgentEvent> {
    let mut tailer = Tailer::new(Default::default());
    let mut ctx = SourceCtx {
        tailer: &mut tailer,
        procs: &NoProcs,
        now_ms,
        restored_agents: &HashSet::new(),
        watcher_active: false,
    };
    let mut out = Vec::new();
    adapter.poll_with_products(&mut ctx, products, &mut out);
    out
}

fn now_s() -> f64 {
    T as f64 / 1000.0
}

#[test]
fn a_live_lease_session_becomes_events_without_prompt_or_result_text() {
    let fixture = Fixture::new();
    fixture.session("s1", None, now_s() - 2.0);
    fixture.lease("s1", now_s() + 60.0);
    fixture.message("s1", "user", now_s() - 2.0, None, None, None, None);
    let calls = json!([{
        "id": "c1",
        "type": "function",
        "function": {"name": "read", "arguments": "{\"path\":\"src/a.rs\"}"}
    }])
    .to_string();
    fixture.message("s1", "assistant", now_s() - 1.5, Some(&calls), None, None, Some("tool_calls"));
    fixture.message("s1", "tool", now_s() - 1.0, None, Some("c1"), Some("read"), None);
    fixture.message("s1", "assistant", now_s() - 0.5, None, None, None, Some("stop"));

    let mut adapter = HermesAdapter::new(fixture.root.parent().unwrap());
    let out = poll(&mut adapter, &[fixture.product()], T);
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
    assert_eq!((start.harness, start.session_id.as_str(), start.workspace.as_deref()), (Harness::Generic, "hermes:s1", Some(CWD)));
    assert_eq!(start.model.as_deref(), Some("hermes-4"));
    let tool = &out[2];
    assert_eq!((tool.state, tool.tool_name.as_deref(), tool.target.as_deref()), (Some(AgentState::Reading), Some("read"), Some("src/a.rs")));
    let finished = out.iter().find(|e| e.kind == EventKind::ToolFinished).unwrap();
    assert_eq!(finished.status, None, "Hermes stores no verified tool error flag");
    assert!(!out.iter().any(|e| e.target.as_deref().is_some_and(|t| t.contains("secret"))));
}

#[test]
fn a_fresh_heartbeat_keeps_a_recent_session_live() {
    let fixture = Fixture::new();
    fixture.session("s1", None, now_s() - 60.0);
    fixture.heartbeat(now_s());
    fixture.message("s1", "user", now_s() - 60.0, None, None, None, None);

    let mut adapter = HermesAdapter::new(fixture.root.parent().unwrap());
    let out = poll(&mut adapter, &[fixture.product()], T);
    assert!(out.iter().any(|e| e.kind == EventKind::SessionStarted));
}

#[test]
fn new_rows_with_a_live_product_start_a_session_without_a_lease() {
    let fixture = Fixture::new();
    fixture.session("s1", None, now_s() - 60.0);
    fixture.message("s1", "user", now_s() - 60.0, None, None, None, None);
    let mut adapter = HermesAdapter::new(fixture.root.parent().unwrap());
    assert!(poll(&mut adapter, &[fixture.product()], T).is_empty(), "the first pass is history");

    fixture.message("s1", "user", now_s() - 1.0, None, None, None, None);
    let out = poll(&mut adapter, &[fixture.product()], T + 1_000);
    assert!(out.iter().any(|e| e.kind == EventKind::SessionStarted), "{out:?}");
    let prompts = out.iter().filter(|e| e.kind == EventKind::PromptSubmitted).count();
    assert_eq!(prompts, 1, "only the post-watermark message is new: {out:?}");
}

#[test]
fn an_old_session_without_lease_or_heartbeat_is_history() {
    let fixture = Fixture::new();
    fixture.session("s1", None, now_s() - (QUIET_END_MS as f64 / 1000.0) - 60.0);

    let mut adapter = HermesAdapter::new(fixture.root.parent().unwrap());
    assert!(poll(&mut adapter, &[fixture.product()], T).is_empty());
}

#[test]
fn an_ended_session_ends_once_it_was_live() {
    let fixture = Fixture::new();
    fixture.session("s1", None, now_s() - 2.0);
    fixture.lease("s1", now_s() + 60.0);
    let mut adapter = HermesAdapter::new(fixture.root.parent().unwrap());
    assert!(poll(&mut adapter, &[fixture.product()], T).iter().any(|e| e.kind == EventKind::SessionStarted));

    fixture
        .conn()
        .execute("UPDATE sessions SET ended_at = ?1, end_reason = 'done' WHERE id = 's1'", [now_s() - 1.0])
        .unwrap();
    let out = poll(&mut adapter, &[fixture.product()], T + 1_000);
    let ended = out.iter().find(|e| e.kind == EventKind::SessionEnded).expect("the database ended it");
    assert_eq!((ended.source, ended.evidence), (EventSource::Database, Evidence::Observed));
}

#[test]
fn losing_the_product_ends_a_live_session() {
    let fixture = Fixture::new();
    fixture.session("s1", None, now_s() - 2.0);
    fixture.lease("s1", now_s() + 60.0);
    let mut adapter = HermesAdapter::new(fixture.root.parent().unwrap());
    poll(&mut adapter, &[fixture.product()], T);
    let out = poll(&mut adapter, &[], T + 1_000);
    let ended = out.iter().find(|e| e.kind == EventKind::SessionEnded).expect("product exit");
    assert_eq!((ended.source, ended.evidence), (EventSource::Process, Evidence::Inferred));
}

#[test]
fn an_unexpired_lease_keeps_a_quiet_turn_live() {
    let fixture = Fixture::new();
    fixture.session("s1", None, now_s() - (QUIET_END_MS as f64 / 1000.0) - 60.0);
    fixture.lease("s1", now_s() + 3_600.0);
    let mut adapter = HermesAdapter::new(fixture.root.parent().unwrap());
    let out = poll(&mut adapter, &[fixture.product()], T);
    assert!(out.iter().any(|e| e.kind == EventKind::SessionStarted));
    assert!(!out.iter().any(|e| e.kind == EventKind::SessionEnded), "the lease is stronger than quiet rows");
}

#[test]
fn a_stale_lease_and_quiet_session_end() {
    let fixture = Fixture::new();
    fixture.session("s1", None, now_s() - 2.0);
    fixture.lease("s1", now_s() + 60.0);
    let mut adapter = HermesAdapter::new(fixture.root.parent().unwrap());
    poll(&mut adapter, &[fixture.product()], T);

    fixture.conn().execute("UPDATE sessions SET last_activity_at = ?1 WHERE id = 's1'", [now_s() - 2.0]).unwrap();
    fixture.conn().execute("UPDATE session_turn_leases SET expires_at = ?1", [now_s() - 1.0]).unwrap();
    let out = poll(&mut adapter, &[fixture.product()], T + QUIET_END_MS + 1);
    let ended = out.iter().find(|e| e.kind == EventKind::SessionEnded).expect("quiet end");
    assert_eq!(ended.source, EventSource::Database);
}

#[test]
fn a_closed_wal_is_not_opened_and_creates_no_sidecars() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().join("hermes");
    std::fs::create_dir_all(&root).unwrap();
    let db = root.join("state.db");
    let conn = Connection::open(&db).unwrap();
    conn.pragma_update(None, "journal_mode", "DELETE").unwrap();
    conn.execute_batch(SCHEMA).unwrap();
    drop(conn);
    assert!(!PathBuf::from(format!("{}-wal", db.display())).exists());
    assert!(!PathBuf::from(format!("{}-shm", db.display())).exists());

    let mut adapter = HermesAdapter::new(dir.path());
    let product = LiveProduct { pid: 42, start_unix_s: 100, cwd: Some(PathBuf::from(CWD)), config_dir: Some(root.clone()) };
    assert!(poll(&mut adapter, &[product], T).is_empty());
    assert!(!PathBuf::from(format!("{}-wal", db.display())).exists(), "the adapter must not create a WAL");
    assert!(!PathBuf::from(format!("{}-shm", db.display())).exists(), "the adapter must not create an SHM");
}

#[test]
fn quiet_end_does_not_end_a_leased_sibling_in_the_same_database() {
    let fixture = Fixture::new();
    fixture.session("quiet", None, now_s() - 2.0);
    fixture.session("leased", None, now_s() - 2.0);
    fixture.lease("quiet", now_s() + 60.0);
    fixture.lease("leased", now_s() + 3_600.0);
    let mut adapter = HermesAdapter::new(fixture.root.parent().unwrap());
    poll(&mut adapter, &[fixture.product()], T);

    fixture.conn().execute("UPDATE sessions SET last_activity_at = ?1 WHERE id = 'quiet'", [now_s() - 2.0]).unwrap();
    fixture.conn().execute("UPDATE session_turn_leases SET expires_at = ?1 WHERE conversation_id = 'quiet'", [now_s() - 1.0]).unwrap();
    let out = poll(&mut adapter, &[fixture.product()], T + QUIET_END_MS + 1);
    assert!(out.iter().any(|e| e.kind == EventKind::SessionEnded && e.session_id == "hermes:quiet"));
    assert!(!out.iter().any(|e| e.kind == EventKind::SessionEnded && e.session_id == "hermes:leased"));
    let live = adapter.live_agents();
    assert!(live.iter().any(|(sid, _)| sid == "hermes:leased"), "{live:?}");
    assert!(!live.iter().any(|(sid, _)| sid == "hermes:quiet"), "{live:?}");
}

#[test]
fn an_old_timestamp_row_does_not_revive_a_quiet_ended_session() {
    let fixture = Fixture::new();
    fixture.session("s1", None, now_s() - 2.0);
    fixture.lease("s1", now_s() + 60.0);
    fixture.message("s1", "user", now_s() - 2.0, None, None, None, None);
    let mut adapter = HermesAdapter::new(fixture.root.parent().unwrap());
    poll(&mut adapter, &[fixture.product()], T);

    fixture.conn().execute("UPDATE sessions SET last_activity_at = ?1 WHERE id = 's1'", [now_s() - 2.0]).unwrap();
    fixture.conn().execute("UPDATE session_turn_leases SET expires_at = ?1", [now_s() - 1.0]).unwrap();
    poll(&mut adapter, &[fixture.product()], T + QUIET_END_MS + 1);
    assert!(!adapter.live_agents().iter().any(|(sid, _)| sid == "hermes:s1"));

    fixture.message("s1", "user", now_s() - 2.0, None, None, None, None);
    let out = poll(&mut adapter, &[fixture.product()], T + QUIET_END_MS + 2);
    assert!(!out.iter().any(|e| e.kind == EventKind::SessionStarted), "a stale row must not restart: {out:?}");
}

#[test]
fn a_wal_without_shm_is_not_opened_and_creates_no_sidecar() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().join("hermes");
    std::fs::create_dir_all(&root).unwrap();
    let db = root.join("state.db");
    let conn = Connection::open(&db).unwrap();
    conn.pragma_update(None, "journal_mode", "DELETE").unwrap();
    conn.execute_batch(SCHEMA).unwrap();
    drop(conn);
    std::fs::write(sidecar(&db, "-wal"), b"not a real wal").unwrap();
    assert!(!sidecar(&db, "-shm").exists());

    let mut adapter = HermesAdapter::new(dir.path());
    let product = LiveProduct { pid: 42, start_unix_s: 100, cwd: Some(PathBuf::from(CWD)), config_dir: Some(root.clone()) };
    assert!(poll(&mut adapter, &[product], T).is_empty());
    assert!(!sidecar(&db, "-shm").exists(), "the adapter must not create an SHM");
}

#[test]
fn profile_databases_with_the_same_session_id_stay_separate() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().join("hermes");
    let mut conns = Vec::new();
    for profile in ["a", "b"] {
        let profile_dir = root.join("profiles").join(profile);
        std::fs::create_dir_all(&profile_dir).unwrap();
        let conn = Connection::open(profile_dir.join("state.db")).unwrap();
        conn.pragma_update(None, "journal_mode", "WAL").unwrap();
        conn.pragma_update(None, "wal_autocheckpoint", 0).unwrap();
        conn.execute_batch(SCHEMA).unwrap();
        conn.execute(
            "INSERT INTO sessions (id, display_name, title, model, started_at, ended_at, cwd, last_activity_at, archived, hidden) \
             VALUES ('same', 'Work', 'Work', 'hermes-4', ?1, NULL, ?2, ?1, 0, 0)",
            params![now_s() - 2.0, CWD],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO session_turn_leases (conversation_id, holder, acquired_at, expires_at) VALUES ('same', 'pid=42:turn=1', ?1, ?2)",
            params![now_s() - 1.0, now_s() + 60.0],
        )
        .unwrap();
        conns.push(conn);
    }

    let product = LiveProduct { pid: 42, start_unix_s: 100, cwd: Some(PathBuf::from(CWD)), config_dir: Some(root.clone()) };
    let mut adapter = HermesAdapter::new(dir.path());
    poll(&mut adapter, &[product], T);
    let live = adapter.live_agents();
    assert!(live.iter().any(|(sid, _)| sid == "hermes:a:same"), "{live:?}");
    assert!(live.iter().any(|(sid, _)| sid == "hermes:b:same"), "{live:?}");
    drop(conns);
}

#[test]
fn a_future_heartbeat_is_not_evidence() {
    let fixture = Fixture::new();
    fixture.session("s1", None, now_s() - 60.0);
    fixture.heartbeat(now_s() + 3_600.0);
    let mut adapter = HermesAdapter::new(fixture.root.parent().unwrap());
    assert!(poll(&mut adapter, &[fixture.product()], T).is_empty(), "a future clock is not proof");
}

#[test]
fn tool_metadata_is_bounded() {
    let fixture = Fixture::new();
    fixture.session("s1", None, now_s() - 2.0);
    fixture.lease("s1", now_s() + 60.0);
    let calls = json!((0..40)
        .map(|i| json!({
            "id": format!("call-{i}-{}", "x".repeat(200)),
            "function": {"name": format!("read-{}", "y".repeat(200)), "arguments": "{}"}
        }))
        .collect::<Vec<_>>())
    .to_string();
    fixture.message("s1", "assistant", now_s() - 1.0, Some(&calls), None, None, Some("tool_calls"));

    let mut adapter = HermesAdapter::new(fixture.root.parent().unwrap());
    let out = poll(&mut adapter, &[fixture.product()], T);
    let starts: Vec<&AgentEvent> = out.iter().filter(|e| e.kind == EventKind::ToolStarted).collect();
    assert_eq!(starts.len(), super::MAX_TOOL_CALLS);
    for event in starts {
        let name = event.tool_name.as_deref().expect("a safe tool name");
        assert!(name.len() <= super::MAX_TOOL_NAME, "{name:?}");
        assert!(!name.contains('!'));
    }
}

#[test]
fn a_missing_optional_table_is_not_fatal() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().join("hermes");
    std::fs::create_dir_all(&root).unwrap();
    let conn = Connection::open(root.join("state.db")).unwrap();
    conn.pragma_update(None, "journal_mode", "WAL").unwrap();
    conn.pragma_update(None, "wal_autocheckpoint", 0).unwrap();
    conn.execute_batch(
        "CREATE TABLE sessions (id TEXT PRIMARY KEY, display_name TEXT, title TEXT, model TEXT, started_at REAL NOT NULL, ended_at REAL, cwd TEXT, last_activity_at REAL, archived INTEGER DEFAULT 0, hidden INTEGER DEFAULT 0);",
    )
    .unwrap();
    conn.execute(
        "INSERT INTO sessions (id, display_name, title, model, started_at, ended_at, cwd, last_activity_at, archived, hidden) VALUES ('s1','Work','Work','m',?1,NULL,?2,?1,0,0)",
        params![now_s() - 2.0, CWD],
    )
    .unwrap();
    let product = LiveProduct { pid: 42, start_unix_s: 100, cwd: Some(PathBuf::from(CWD)), config_dir: Some(root) };
    let mut adapter = HermesAdapter::new(dir.path());
    assert!(poll(&mut adapter, &[product], T).is_empty(), "no lease, heartbeat or product proof");
}
