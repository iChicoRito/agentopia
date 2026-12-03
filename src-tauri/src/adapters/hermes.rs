//! Nous Research Hermes Agent: one read-only SQLite source for the CLI and the official Desktop app.
//!
//! Both surfaces use the same data root and profile `state.db`. Verified tables: `sessions`,
//! `messages`, `gateway_heartbeats` and `session_turn_leases`. A session row is a conversation;
//! `messages` rows carry prompts, assistant tool calls and tool results. Prompts and results are
//! read only for their structured role/ids; their text is never stored.
//!
//! Hermes keeps the live turn state in the gateway process, not in the database. This adapter only
//! treats a session as live when the database proves it: an unexpired `session_turn_leases` row, or
//! a fresh `gateway_heartbeats` row plus recent session activity, or new rows while a Hermes
//! product runs. It never invents permission or approval events.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use rusqlite::{Connection, params};
use serde_json::Value;

use super::claude::QUIET_END_MS;
use super::{HarnessAdapter, SourceCtx, FULL_SCAN_MS};
use crate::adapters::codex::same_folder;
use crate::events::classify::classify_tool;
use crate::events::{ActivityStatus, AgentEvent, AgentState, EventKind, EventSource, Evidence, Harness, MAIN_AGENT};
use crate::monitor::process::{ProcessDiff, ProductProcess};

/// A gateway heartbeat older than this is not evidence of a live turn.
const HEARTBEAT_FRESH_MS: i64 = 120_000;
/// A lease further in the future than this is not a believable turn.
const MAX_LEASE_SECS: f64 = 24.0 * 60.0 * 60.0;
/// Bounded reads: one poll never walks an unbounded history.
const MAX_SESSIONS: usize = 100;
const MAX_MESSAGES: usize = 200;
const TAIL_MESSAGES: usize = 50;
/// Tool metadata from a row is capped before it reaches an event or a dedupe key.
const MAX_TOOL_CALLS: usize = 32;
const MAX_TOOL_CALLS_JSON: usize = 64 * 1024;
const MAX_TOOL_NAME: usize = 64;
const MAX_CALL_ID: usize = 128;

#[derive(Debug, Clone, PartialEq)]
struct Call {
    name: String,
    state: AgentState,
    target: Option<String>,
}

#[derive(Debug)]
struct Session {
    /// The event/session identity, including the profile label when the database is a profile.
    sid: String,
    db: PathBuf,
    live: bool,
    /// Set by every inferred end; a row at or before it never revives the session.
    ended_at_ms: Option<i64>,
    last_activity_ms: i64,
    workspace: Option<String>,
    title: Option<String>,
    model: Option<String>,
    /// An unexpired turn lease is stronger evidence than quiet rows.
    leased: bool,
    /// Last message id read for this session.
    from_message_id: i64,
    calls: HashMap<String, Call>,
}

#[derive(Debug)]
struct DbState {
    conn: Connection,
    /// The first session read for this database. History is never replayed.
    started: bool,
    /// Highest message id seen at the end of the previous poll. New evidence is above it.
    watermark: i64,
}

pub struct HermesAdapter {
    data_roots: Vec<PathBuf>,
    new_roots: Vec<PathBuf>,
    db_paths: Vec<PathBuf>,
    dbs: HashMap<PathBuf, DbState>,
    sessions: HashMap<String, Session>,
    started: bool,
    last_full_scan_ms: i64,
    product_alive: bool,
    /// Product count from the last poll; a change forces a database read.
    product_count: usize,
}

impl HermesAdapter {
    pub fn new(home: &Path) -> Self {
        HermesAdapter {
            data_roots: vec![default_root(home)],
            new_roots: Vec::new(),
            db_paths: Vec::new(),
            dbs: HashMap::new(),
            sessions: HashMap::new(),
            started: false,
            last_full_scan_ms: 0,
            product_alive: false,
            product_count: 0,
        }
    }

    fn add_root(&mut self, root: PathBuf) -> bool {
        if self.data_roots.iter().any(|existing| existing == &root) {
            return false;
        }
        if root.is_dir() {
            self.new_roots.push(root.clone());
        }
        self.data_roots.push(root);
        true
    }

    fn install_product_roots(&mut self, products: &[ProductProcess]) -> bool {
        let mut added = false;
        for p in products {
            if let Some(dir) = &p.config_dir {
                added |= self.add_root(dir.clone());
            }
        }
        added
    }

    fn refresh_db_paths(&mut self) {
        let mut paths = Vec::new();
        for root in &self.data_roots {
            let db = root.join("state.db");
            if db.is_file() {
                paths.push(db);
            }
            let profiles = root.join("profiles");
            let Ok(entries) = std::fs::read_dir(&profiles) else { continue };
            for entry in entries.flatten() {
                let db = entry.path().join("state.db");
                if db.is_file() {
                    paths.push(db);
                }
            }
        }
        paths.sort();
        paths.dedup();
        self.db_paths = paths;
    }

    /// The data root that owns a `state.db` (including a named profile below `profiles/`).
    fn root_of_db(&self, path: &Path) -> Option<PathBuf> {
        let parent = path.parent()?;
        if let Some(profiles) = parent.parent().filter(|dir| dir.file_name().is_some_and(|name| name == "profiles")) {
            return profiles.parent().map(Path::to_path_buf);
        }
        Some(parent.to_path_buf())
    }

    fn product_owns(&self, path: &Path, products: &[ProductProcess]) -> bool {
        let Some(root) = self.root_of_db(path) else { return false };
        products.iter().any(|p| p.config_dir.as_deref().is_some_and(|dir| same_folder(dir, &root)))
    }

    /// Opens a database only while a product from that data root is running and both WAL sidecars
    /// exist. Opening a WAL database read-only can create a missing `-shm` in the harness's folder.
    fn open(&mut self, path: &Path, products: &[ProductProcess]) -> Option<&mut DbState> {
        if !self.product_alive || !self.product_owns(path, products) {
            self.dbs.remove(path);
            return None;
        }
        if !sidecar(path, "-wal").is_file() || !sidecar(path, "-shm").is_file() {
            self.dbs.remove(path);
            return None;
        }
        if !self.dbs.contains_key(path) {
            match super::opencode::db::open(path) {
                Ok(conn) => {
                    self.dbs.insert(path.to_path_buf(), DbState { conn, started: false, watermark: 0 });
                }
                Err(e) => {
                    tracing::debug!(error = %e, path = %crate::monitor::log_path::log_path(path), "cannot open the Hermes database");
                    return None;
                }
            }
        }
        self.dbs.get_mut(path)
    }

    fn poll_db(&mut self, path: PathBuf, products: &[ProductProcess], ctx: &SourceCtx, out: &mut Vec<AgentEvent>) {
        let now_ms = ctx.now_ms;
        let now_s = now_ms as f64 / 1000.0;
        let (heartbeat_fresh, leases, rows, startup, watermark, high) = {
            let Some(db) = self.open(&path, products) else { return };
            let conn = &db.conn;
            let high = conn
                .query_row("SELECT COALESCE(MAX(id), 0) FROM messages", [], |r| r.get::<_, i64>(0))
                .unwrap_or(0);
            let heartbeat_fresh = match conn.prepare("SELECT last_heartbeat FROM gateway_heartbeats LIMIT 20") {
                Ok(mut stmt) => match stmt.query_map([], |r| r.get::<_, f64>(0)) {
                    Ok(rows) => rows.flatten().any(|last| {
                        last > 0.0
                            && last <= now_s + 5.0
                            && now_s - last <= HEARTBEAT_FRESH_MS as f64 / 1000.0
                    }),
                    Err(_) => false,
                },
                Err(_) => false,
            };
            let leases: HashSet<String> = conn
                .prepare("SELECT conversation_id, expires_at FROM session_turn_leases WHERE expires_at > ?1 LIMIT 100")
                .and_then(|mut stmt| {
                    let rows = stmt.query_map([now_s], |r| Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?)))?;
                    Ok(rows
                        .flatten()
                        .filter(|(_, expires)| *expires <= now_s + MAX_LEASE_SECS)
                        .map(|(id, _)| id)
                        .collect())
                })
                .unwrap_or_default();
            let rows = match read_sessions(conn) {
                Ok(rows) => rows,
                Err(e) => {
                    tracing::debug!(error = %e, "cannot read Hermes sessions");
                    return;
                }
            };
            let startup = !db.started;
            db.started = true;
            (heartbeat_fresh, leases, rows, startup, db.watermark, high)
        };

        for row in rows {
            let sid = session_id(&path, &row.id);
            let row_activity_ms = (row
                .last_activity_at
                .unwrap_or(row.started_at)
                .max(row.max_message_ts)
                * 1000.0) as i64;
            let row_activity_ms = if row_activity_ms > 0 && row_activity_ms <= now_ms + 5_000 {
                row_activity_ms
            } else {
                0 // malformed or clock-skewed future timestamps are not evidence
            };
            let tracked = self.sessions.get(&sid);
            let known_message_id = tracked.map_or(watermark, |s| s.from_message_id);
            let after_end = tracked.and_then(|s| s.ended_at_ms).is_none_or(|end| row_activity_ms > end);
            // New rows after startup are evidence too, but only while a Hermes product runs.
            let new_evidence = !startup && row.max_message_id > known_message_id && row_activity_ms > 0 && after_end;
            let active = after_end
                && (leases.contains(&row.id)
                    || (heartbeat_fresh && now_ms - row_activity_ms <= QUIET_END_MS)
                    || new_evidence);
            let tracked_live = tracked.is_some_and(|s| s.live);
            if (startup || !tracked_live) && !active {
                continue; // history: never replayed
            }

            let from_message_id = if startup { 0 } else { known_message_id };
            let session = self.sessions.entry(sid.clone()).or_insert_with(|| Session {
                sid: sid.clone(),
                db: path.clone(),
                live: false,
                ended_at_ms: None,
                last_activity_ms: row_activity_ms,
                workspace: row.cwd.clone(),
                title: row.title.clone().or(row.display_name.clone()),
                model: row.model.clone(),
                leased: false,
                from_message_id,
                calls: HashMap::new(),
            });
            session.last_activity_ms = session.last_activity_ms.max(row_activity_ms);
            session.leased = leases.contains(&row.id);
            if session.title.is_none() {
                session.title = row.title.clone().or(row.display_name.clone());
            }
            if session.model.is_none() {
                session.model = row.model.clone();
            }
            if session.workspace.is_none() {
                session.workspace = row.cwd.clone();
            }

            if let Some(ended) = row.ended_at {
                let ended_ms = (ended * 1000.0) as i64;
                if session.live {
                    session.live = false;
                    session.ended_at_ms = Some(ended_ms);
                    out.push(event(session, EventKind::SessionEnded, format!("ended:{ended_ms}"), ended_ms, EventSource::Database, Evidence::Observed));
                }
                continue;
            }
            if !active {
                continue; // already live; the quiet-end pass decides when it stops
            }
            if !session.live {
                session.live = true;
                session.ended_at_ms = None;
                out.push(AgentEvent {
                    evidence: Evidence::Inferred,
                    agent_name: session.title.clone().or_else(|| Some("Hermes".to_string())),
                    workspace: session.workspace.clone(),
                    model: session.model.clone(),
                    ..event(session, EventKind::SessionStarted, format!("started:{now_ms}"), now_ms, EventSource::Database, Evidence::Inferred)
                });
            }

            let from = session.from_message_id;
            let messages = {
                let Some(db) = self.dbs.get_mut(&path) else { continue };
                if from == 0 {
                    let mut tail = read_messages(&db.conn, &row.id, None, TAIL_MESSAGES).unwrap_or_default();
                    tail.reverse();
                    tail
                } else {
                    read_messages(&db.conn, &row.id, Some(from), MAX_MESSAGES).unwrap_or_default()
                }
            };
            if let Some(max) = messages.iter().map(|m| m.id).max() {
                session.from_message_id = max;
            }
            read_events(session, &messages, now_ms, out);
        }
        if let Some(db) = self.dbs.get_mut(&path) {
            db.watermark = high;
        }
    }

    fn end_session(&mut self, sid: &str, source: EventSource, evidence: Evidence, now_ms: i64, out: &mut Vec<AgentEvent>) {
        let Some(session) = self.sessions.get_mut(sid).filter(|s| s.live) else { return };
        session.live = false;
        session.ended_at_ms = Some(now_ms);
        out.push(AgentEvent {
            evidence,
            ..AgentEvent::new(Harness::Generic, sid, MAIN_AGENT, EventKind::SessionEnded, now_ms, source, format!("{sid}:main:ended:{now_ms}"))
        });
    }

    /// Reads Hermes once. Tests call this with synthetic products; the `HarnessAdapter` impl will
    /// supply the product scan.
    pub fn poll_with_products(&mut self, ctx: &mut SourceCtx, products: &[ProductProcess], out: &mut Vec<AgentEvent>) {
        self.product_alive = !products.is_empty();
        self.product_count = products.len();
        let learned = self.install_product_roots(products);
        self.refresh_db_paths();
        if self.product_alive {
            let full = learned
                || !self.started
                || !ctx.watcher_active
                || ctx.now_ms < self.last_full_scan_ms
                || ctx.now_ms - self.last_full_scan_ms >= FULL_SCAN_MS;
            if full {
                self.last_full_scan_ms = ctx.now_ms;
                for path in self.db_paths.clone() {
                    self.poll_db(path, products, ctx, out);
                }
            }
        } else {
            self.dbs.clear();
        }

        let now = ctx.now_ms;
        let live: Vec<(String, i64, bool, PathBuf)> = self
            .sessions
            .iter()
            .filter(|(_, s)| s.live)
            .map(|(sid, s)| (sid.clone(), s.last_activity_ms, s.leased, s.db.clone()))
            .collect();
        for (sid, last_activity_ms, leased, db) in live {
            if !self.product_owns(&db, products) {
                self.end_session(&sid, EventSource::Process, Evidence::Inferred, now, out);
            } else if !leased && now - last_activity_ms > QUIET_END_MS {
                self.end_session(&sid, EventSource::Database, Evidence::Inferred, now, out);
            }
        }
        self.started = true;
    }

    pub fn watch_roots(&self) -> Vec<PathBuf> {
        self.data_roots.iter().filter(|root| root.is_dir()).cloned().collect()
    }

    pub fn take_new_roots(&mut self) -> Vec<PathBuf> {
        std::mem::take(&mut self.new_roots)
    }

    pub fn config_dirs(&self) -> Vec<PathBuf> {
        self.watch_roots()
    }

    pub fn live_agents(&self) -> Vec<(String, String)> {
        self.sessions.iter().filter(|(_, s)| s.live).map(|(sid, _)| (sid.clone(), MAIN_AGENT.to_string())).collect()
    }
}

fn live_products(ctx: &SourceCtx) -> Vec<ProductProcess> {
    let mut products = ctx.procs.product_processes("hermes").to_vec();
    products.extend(ctx.procs.product_processes("hermes_desktop").iter().cloned());
    products
}

impl HarnessAdapter for HermesAdapter {
    fn harness(&self) -> Harness {
        Harness::Generic
    }

    fn watch_roots(&self) -> Vec<PathBuf> {
        HermesAdapter::watch_roots(self)
    }

    fn take_new_roots(&mut self) -> Vec<PathBuf> {
        HermesAdapter::take_new_roots(self)
    }

    fn config_dirs(&self) -> Vec<PathBuf> {
        HermesAdapter::config_dirs(self)
    }

    fn rescan(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let products = live_products(ctx);
        self.poll_with_products(ctx, &products, out);
    }

    fn on_paths_changed(&mut self, paths: &[PathBuf], ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let relevant = paths.iter().any(|path| {
            path.file_name().and_then(|name| name.to_str()).is_some_and(|name| {
                name == "state.db" || name == "state.db-wal" || name == "state.db-shm"
            })
        });
        if relevant {
            self.last_full_scan_ms = 0; // a WAL change is exactly the new evidence to read
            let products = live_products(ctx);
            self.poll_with_products(ctx, &products, out);
        }
    }

    fn on_process(&mut self, _diff: &ProcessDiff, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let products = live_products(ctx);
        if products.len() != self.product_count {
            self.last_full_scan_ms = 0; // a product start/stop changes who may own the database
        }
        self.poll_with_products(ctx, &products, out);
    }

    fn live_agents(&self) -> Vec<(String, String)> {
        HermesAdapter::live_agents(self)
    }
}

fn sidecar(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.file_name().map(|n| n.to_os_string()).unwrap_or_default();
    name.push(suffix);
    path.with_file_name(name)
}

/// Profile databases get a profile label so the same conversation id in two profiles cannot merge.
fn session_id(path: &Path, row_id: &str) -> String {
    let profile = path
        .parent()
        .filter(|parent| parent.parent().and_then(Path::file_name).is_some_and(|name| name == "profiles"))
        .and_then(Path::file_name)
        .and_then(|name| name.to_str())
        .filter(|name| !name.is_empty());
    match profile {
        Some(profile) => format!("hermes:{profile}:{row_id}"),
        None => format!("hermes:{row_id}"),
    }
}

/// Tool names are model-provided metadata; keep only a short safe token.
fn safe_tool_name(raw: &str) -> String {
    raw.to_ascii_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.'))
        .take(MAX_TOOL_NAME)
        .collect()
}

fn safe_call_id(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.' | ':'))
        .take(MAX_CALL_ID)
        .collect()
}

fn default_root(home: &Path) -> PathBuf {
    #[cfg(windows)]
    {
        if let Some(local) = std::env::var_os("LOCALAPPDATA") {
            return PathBuf::from(local).join("hermes");
        }
    }
    home.join(".hermes")
}

#[derive(Debug)]
struct SessionRow {
    id: String,
    display_name: Option<String>,
    title: Option<String>,
    model: Option<String>,
    started_at: f64,
    ended_at: Option<f64>,
    cwd: Option<String>,
    last_activity_at: Option<f64>,
    max_message_id: i64,
    max_message_ts: f64,
}

fn read_sessions(conn: &Connection) -> rusqlite::Result<Vec<SessionRow>> {
    let mut stmt = conn.prepare(
        "SELECT id, display_name, title, model, started_at, ended_at, cwd, last_activity_at, \
                (SELECT COALESCE(MAX(id), 0) FROM messages m WHERE m.session_id = sessions.id), \
                (SELECT COALESCE(MAX(timestamp), 0) FROM messages m WHERE m.session_id = sessions.id) \
         FROM sessions WHERE archived = 0 AND hidden = 0 ORDER BY last_activity_at DESC, started_at DESC LIMIT ?1",
    )?;
    let rows = stmt.query_map([MAX_SESSIONS as i64], |r| {
        Ok(SessionRow {
            id: r.get(0)?,
            display_name: r.get(1)?,
            title: r.get(2)?,
            model: r.get(3)?,
            started_at: r.get(4)?,
            ended_at: r.get(5)?,
            cwd: r.get(6)?,
            last_activity_at: r.get(7)?,
            max_message_id: r.get(8)?,
            max_message_ts: r.get(9)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

#[derive(Debug)]
struct MessageRow {
    id: i64,
    role: String,
    tool_call_id: Option<String>,
    tool_calls: Option<String>,
    tool_name: Option<String>,
    timestamp: f64,
    finish_reason: Option<String>,
}

/// The newest `limit` messages, oldest first.
fn read_messages(conn: &Connection, sid: &str, after: Option<i64>, limit: usize) -> rusqlite::Result<Vec<MessageRow>> {
    let sql = match after {
        Some(_) => {
            "SELECT id, role, tool_call_id, \
                    CASE WHEN length(tool_calls) <= 65536 THEN tool_calls END, \
                    substr(tool_name, 1, 256), timestamp, finish_reason \
             FROM messages WHERE session_id = ?1 AND id > ?2 AND active = 1 ORDER BY id LIMIT ?3"
        }
        None => {
            "SELECT id, role, tool_call_id, \
                    CASE WHEN length(tool_calls) <= 65536 THEN tool_calls END, \
                    substr(tool_name, 1, 256), timestamp, finish_reason \
             FROM messages WHERE session_id = ?1 AND active = 1 ORDER BY id DESC LIMIT ?2"
        }
    };
    let mut stmt = conn.prepare(sql)?;
    let map = |r: &rusqlite::Row<'_>| {
        Ok(MessageRow {
            id: r.get(0)?,
            role: r.get(1)?,
            tool_call_id: r.get(2)?,
            tool_calls: r.get(3)?,
            tool_name: r.get(4)?,
            timestamp: r.get(5)?,
            finish_reason: r.get(6)?,
        })
    };
    let rows = match after {
        Some(after) => stmt.query_map(params![sid, after, limit as i64], map)?.flatten().collect(),
        None => stmt.query_map(params![sid, limit as i64], map)?.flatten().collect(),
    };
    Ok(rows)
}

fn read_events(session: &mut Session, rows: &[MessageRow], now_ms: i64, out: &mut Vec<AgentEvent>) {
    for row in rows {
        let ts = (row.timestamp * 1000.0) as i64;
        if ts <= 0 || ts > now_ms + 5_000 {
            continue;
        }
        session.last_activity_ms = session.last_activity_ms.max(ts);
        match row.role.as_str() {
            "user" => out.push(event(session, EventKind::PromptSubmitted, format!("msg:{}:prompt", row.id), ts, EventSource::Database, Evidence::Observed)),
            "assistant" => {
                let calls = parse_calls(row.tool_calls.as_deref());
                for (id, name, args) in calls {
                    let c = classify_tool(&name, &args);
                    session.calls.insert(id.clone(), Call { name: name.clone(), state: c.state, target: c.target.clone() });
                    out.push(AgentEvent {
                        state: Some(c.state),
                        evidence: c.evidence,
                        status: Some(ActivityStatus::Started),
                        tool_name: Some(name),
                        target: c.target,
                        ..event(session, EventKind::ToolStarted, format!("tool:{id}:start"), ts, EventSource::Database, Evidence::Observed)
                    });
                }
                if row.finish_reason.as_deref() == Some("stop") {
                    out.push(event(session, EventKind::TurnCompleted, format!("msg:{}:end", row.id), ts, EventSource::Database, Evidence::Observed));
                }
            }
            "tool" => {
                let Some(id) = row.tool_call_id.as_deref().map(safe_call_id).filter(|id| !id.is_empty()) else { continue };
                let call = session.calls.get(&id).cloned();
                let name = row
                    .tool_name
                    .as_deref()
                    .map(safe_tool_name)
                    .filter(|name| !name.is_empty())
                    .or_else(|| call.as_ref().map(|c| c.name.clone()));
                let Some(name) = name else { continue };
                let state = call.as_ref().map_or_else(|| classify_tool(&name, &Value::Null).state, |c| c.state);
                // Hermes stores no verified error flag on tool rows: finish without claiming success.
                out.push(AgentEvent {
                    state: Some(state),
                    tool_name: Some(name),
                    target: call.and_then(|c| c.target),
                    ..event(session, EventKind::ToolFinished, format!("tool:{id}:end"), ts, EventSource::Database, Evidence::Observed)
                });
            }
            _ => {}
        }
    }
}

/// Parses OpenAI-style `tool_calls`. Arguments are used only for the classifier's redacted target;
/// no argument text is stored.
fn parse_calls(raw: Option<&str>) -> Vec<(String, String, Value)> {
    let Some(raw) = raw.filter(|raw| raw.len() <= MAX_TOOL_CALLS_JSON) else { return Vec::new() };
    let Ok(Value::Array(items)) = serde_json::from_str::<Value>(raw) else { return Vec::new() };
    let mut calls = Vec::new();
    for item in items.into_iter().take(MAX_TOOL_CALLS) {
        let id = item
            .get("id")
            .and_then(Value::as_str)
            .or_else(|| item.get("tool_call_id").and_then(Value::as_str))
            .map(safe_call_id)
            .filter(|id| !id.is_empty());
        let function = item.get("function");
        let name = function
            .and_then(|f| f.get("name"))
            .and_then(Value::as_str)
            .or_else(|| item.get("name").and_then(Value::as_str))
            .map(safe_tool_name)
            .filter(|name| !name.is_empty());
        let args = function
            .and_then(|f| f.get("arguments"))
            .or_else(|| item.get("arguments"))
            .map(|v| match v {
                Value::String(text) => serde_json::from_str(text).unwrap_or(Value::Null),
                other => other.clone(),
            })
            .unwrap_or(Value::Null);
        if let (Some(id), Some(name)) = (id, name) {
            calls.push((id, name, args));
        }
    }
    calls
}

fn event(session: &Session, kind: EventKind, key: String, ts_ms: i64, source: EventSource, evidence: Evidence) -> AgentEvent {
    AgentEvent {
        model: session.model.clone(),
        workspace: session.workspace.clone(),
        evidence,
        ..AgentEvent::new(Harness::Generic, &session.sid, MAIN_AGENT, kind, ts_ms, source, format!("{}:main:{key}", session.sid))
    }
}

#[cfg(test)]
mod tests;
