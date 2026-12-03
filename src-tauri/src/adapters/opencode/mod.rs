//! OpenCode adapter: reads OpenCode's SQLite database read-only (`db.rs`).
//! A `session_v2` row is a session; a row with `parent_id` is a child session (a subagent of the
//! root session). Its `session_message` rows give prompts (`user`), tool calls (elements of an
//! `assistant` row's `content[]`, rewritten in place as they run) and turn ends (`idle`).
//! OpenCode keeps no live registry, so a session is live while its rows change (inferred). It ends
//! when the last OpenCode process in its folder exits, or after 10 minutes of quiet with no
//! OpenCode process working there. The database records no permission prompt: our optional
//! plugin (installed from the Integrations screen) sends prompts, questions and busy/idle live.

pub mod db;
#[cfg(test)]
mod tests;

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use rusqlite::Connection;
use serde_json::Value;

use self::db::{MessageRow, SessionRow};
use super::claude::QUIET_END_MS;
use super::codex::same_folder;
use super::{HarnessAdapter, SourceCtx};
use crate::events::classify::classify_tool;
use crate::events::redact::summarize_command;
use crate::monitor::pipe_server::HookMessage;
use crate::events::{ActivityStatus, AgentEvent, EventKind, EventSource, Evidence, Harness, MAIN_AGENT};
use crate::monitor::process::ProcessDiff;

/// Parent links followed to find a child session's root.
const MAX_DEPTH: usize = 16;

#[derive(Debug, Default)]
struct Session {
    /// The root session: the session id of every event of this one.
    root: String,
    /// `main` for a root session, else its own id.
    agent_id: String,
    parent_agent_id: Option<String>,
    directory: String,
    title: Option<String>,
    agent_type: Option<String>,
    model: Option<String>,
    live: bool,
    /// Set by an exit: rows written before it never bring the session back.
    ended_at_ms: Option<i64>,
    last_activity_ms: i64,
    /// Message cursor: rows from this seq on that changed after `updated_after` are new.
    from_seq: i64,
    updated_after: i64,
    /// Part cursor (`session_part.time_updated`); starts where the message cursor first started.
    parts_after: Option<i64>,
    /// Rows and parts already read at the cursors' own millisecond (the queries are inclusive).
    seen_rows: HashSet<String>,
    seen_parts: HashSet<(String, i64)>,
    /// A child session whose task ended: only a new prompt brings it back.
    finished: bool,
}

pub struct OpenCodeAdapter {
    /// `~/.local/share/opencode`; watched.
    data_dir: PathBuf,
    conn: Option<Connection>,
    /// The first rescan (startup recovery) has run.
    started: bool,
    /// Newest `session_v2.time_updated` read.
    sessions_after: i64,
    sessions: HashMap<String, Session>,
    /// OpenCode CLI processes running now: pid -> the folder they work in. The desktop app is
    /// kept out of this map: its one global server is presence, not per-project activity.
    procs: HashMap<u32, Option<PathBuf>>,
    /// Desktop app processes seen by the scan, keyed by (pid, start time). Their cwd must never
    /// be read as a project folder.
    desktop: HashSet<(u32, i64)>,
    /// Permission and question ids already answered (a reply can overtake its prompt).
    answered: HashSet<String>,
}

/// Answered request ids kept.
const MAX_ANSWERED: usize = 1024;

impl OpenCodeAdapter {
    pub fn new(home: &Path) -> Self {
        OpenCodeAdapter {
            data_dir: home.join(".local").join("share").join("opencode"),
            conn: None,
            started: false,
            sessions_after: 0,
            sessions: HashMap::new(),
            procs: HashMap::new(),
            desktop: HashSet::new(),
            answered: HashSet::new(),
        }
    }

    fn opencode_runs_in(&self, dir: &str) -> bool {
        self.procs.values().flatten().any(|p| same_folder(p, Path::new(dir)))
    }

    /// The database while OpenCode has it open. A closed WAL database is not opened: even a
    /// read-only open would create `-wal` and `-shm` files in OpenCode's folder.
    fn connection(&mut self) -> Option<&Connection> {
        if self.conn.is_none() {
            let path = self.data_dir.join("opencode.db");
            if !path.is_file() || !self.data_dir.join("opencode.db-wal").is_file() {
                return None;
            }
            match db::open(&path) {
                Ok(conn) => self.conn = Some(conn),
                Err(e) => {
                    tracing::debug!(error = %e, "cannot open the OpenCode database");
                    return None;
                }
            }
        }
        self.conn.as_ref()
    }

    /// Reads what changed since the last poll.
    fn poll(&mut self, ctx: &SourceCtx, out: &mut Vec<AgentEvent>) {
        if let Err(e) = self.try_poll(ctx, out) {
            // a locked or half-checkpointed database: the next change or rescan reads it again
            tracing::debug!(error = %e, "cannot read the OpenCode database");
        }
        // The desktop UI is a product process, not a Harness process, so no exit event reaches
        // `on_process`. Drop the read-only handle after the last read once neither a CLI nor the
        // desktop app is running, so OpenCode can checkpoint and remove its WAL files.
        if self.conn.is_some()
            && self.procs.is_empty()
            && ctx.procs.product_processes("opencode_desktop").is_empty()
        {
            self.conn = None;
        }
    }

    fn try_poll(&mut self, ctx: &SourceCtx, out: &mut Vec<AgentEvent>) -> rusqlite::Result<()> {
        let startup = !self.started;
        let after = self.sessions_after;
        let Some(conn) = self.connection() else { return Ok(()) };
        let rows = db::sessions_updated_after(conn, after)?;
        let mut changed = HashSet::new();
        let mut newest = after;
        for row in rows {
            newest = newest.max(row.time_updated);
            if self.learn(&row, startup, after, ctx, out)? {
                changed.insert(row.id.clone());
            }
        }
        let live = self.sessions.iter().filter(|(_, s)| s.live).map(|(id, _)| id.clone());
        let mut ids: Vec<String> = changed.into_iter().chain(live).collect::<HashSet<_>>().into_iter().collect();
        // parents first: a spawn comes before its child's start, and a child's depth needs its parent
        ids.sort_by_key(|id| self.depth(id));
        for id in ids {
            self.read_messages(&id, ctx, out)?;
        }
        // moved on only after every read worked: a failed read sees these sessions again next time
        self.sessions_after = newest;
        Ok(())
    }

    /// How many parent links lead from a session to its root (0 for a root session).
    fn depth(&self, id: &str) -> usize {
        let mut depth = 0;
        let mut at = self.sessions.get(id);
        while let Some(parent) = at.and_then(|s| s.parent_agent_id.as_deref()).filter(|_| depth < MAX_DEPTH) {
            depth += 1;
            at = self.sessions.get(parent);
        }
        depth
    }

    /// Takes a changed session row. Returns whether its messages are worth reading now.
    /// `after`: the session watermark of the previous poll; rows written since then are new.
    fn learn(&mut self, row: &SessionRow, startup: bool, after: i64, ctx: &SourceCtx, out: &mut Vec<AgentEvent>) -> rusqlite::Result<bool> {
        if !self.sessions.contains_key(&row.id) {
            let Some(mut s) = self.identity(row)? else { return Ok(false) };
            if startup {
                // A real CLI in the folder proves that folder's session is open. OpenCode Desktop
                // runs one server for every project, so the app alone is not per-project evidence:
                // a desktop-written row must also be recent and written after the current desktop
                // process started. A row left busy by an earlier process is history.
                let cli_in_folder = self.opencode_runs_in(&row.directory);
                let desktop_start = desktop_started_at_ms(ctx);
                let desktop_open = desktop_start.is_some();
                let desktop_row_fresh = desktop_start.is_some_and(|start| row.time_updated >= start);
                let desktop_busy_fresh =
                    desktop_start.is_some_and(|start| row.time_busy.is_some_and(|busy| busy >= start));
                let recent = ctx.now_ms - row.time_updated < QUIET_END_MS;
                if !cli_in_folder && !desktop_open {
                    // no process or app can be working on it: history
                    s.updated_after = i64::MAX;
                } else if row.busy() && (cli_in_folder || (desktop_row_fresh && desktop_busy_fresh && recent)) {
                    // a running turn started by the process that is running now
                    s.updated_after = row.time_busy.unwrap_or(0) - 1;
                } else if recent && s.agent_id == MAIN_AGENT && (cli_in_folder || desktop_row_fresh) {
                    // open and idle: the agent restored from the last run is still right
                    s.live = true;
                    s.last_activity_ms = row.time_updated;
                    s.updated_after = ctx.now_ms;
                } else if s.agent_id != MAIN_AGENT {
                    // an idle child session is done; a new prompt would bring it back
                    s.finished = true;
                    s.updated_after = ctx.now_ms;
                } else {
                    s.updated_after = i64::MAX;
                }
            } else {
                // first seen while the app runs: rows written since the last poll (the first prompt
                // can come before the title update that changed the session row)
                s.updated_after = after;
            }
            self.sessions.insert(row.id.clone(), s);
        }
        let s = self.sessions.get_mut(&row.id).expect("inserted above");
        if s.updated_after == i64::MAX {
            if startup {
                return Ok(false);
            }
            // written again after the app started: no longer history
            s.updated_after = after;
        }
        s.model = row.model.clone().or(s.model.take());
        let title = row.title.clone().filter(|t| !t.trim().is_empty());
        if title.is_some() && title != s.title {
            s.title = title;
            if s.live {
                let name = s.title.clone();
                out.push(AgentEvent {
                    agent_name: name,
                    ..event(s, EventKind::AgentRenamed, format!("title:{}", row.time_updated), ctx.now_ms)
                });
            }
        }
        Ok(true)
    }

    /// Root, agent id and parent of a session row; parents not seen yet are read from the database.
    fn identity(&mut self, row: &SessionRow) -> rusqlite::Result<Option<Session>> {
        let mut chain = vec![row.clone()];
        while let Some(parent) = chain.last().and_then(|r| r.parent_id.clone()) {
            if chain.len() > MAX_DEPTH {
                return Ok(None);
            }
            if let Some(known) = self.sessions.get(&parent) {
                let root = known.root.clone();
                // the row's own parent, not the ancestor found in the map
                return Ok(Some(new_session(row, root, row.parent_id.as_deref().unwrap_or_default())));
            }
            let Some(conn) = self.conn.as_ref() else { return Ok(None) };
            match db::session(conn, &parent)? {
                Some(p) => chain.push(p),
                // the parent was deleted: show the child as a session of its own
                None => break,
            }
        }
        let root = chain.last().expect("never empty").id.clone();
        let parent = row.parent_id.clone().filter(|p| chain.iter().any(|r| &r.id == p));
        Ok(Some(match parent {
            Some(parent) => new_session(row, root, &parent),
            None => new_session(row, row.id.clone(), ""),
        }))
    }

    fn read_messages(&mut self, id: &str, ctx: &SourceCtx, out: &mut Vec<AgentEvent>) -> rusqlite::Result<()> {
        let Some(s) = self.sessions.get(id) else { return Ok(()) };
        if s.updated_after == i64::MAX {
            return Ok(());
        }
        let Some(conn) = self.conn.as_ref() else { return Ok(()) };
        let parts_after = s.parts_after.unwrap_or(s.updated_after);
        let rows = db::messages(conn, id, s.from_seq, s.updated_after)?;
        let parts = db::parts(conn, id, parts_after).unwrap_or_else(|e| {
            // older OpenCode databases have no session_part table
            tracing::debug!(error = %e, "cannot read OpenCode message parts");
            Vec::new()
        });
        let s = self.sessions.get_mut(id).expect("checked above");
        let cursor = s.updated_after;
        // inclusive queries: drop what was already read at the cursor's own millisecond
        let rows: Vec<&MessageRow> = rows.iter().filter(|r| !(r.time_updated == cursor && s.seen_rows.contains(&r.id))).collect();
        let parts: Vec<&db::PartRow> = parts
            .iter()
            .filter(|p| !(p.time_updated == parts_after && s.seen_parts.contains(&(p.message_id.clone(), p.ordinal))))
            .collect();
        let mut events = Vec::new();
        for row in &rows {
            // the newest row may be rewritten: it is read again next time if it changes
            s.from_seq = s.from_seq.max(row.seq);
            if row.time_updated > s.updated_after {
                s.updated_after = row.time_updated;
                s.seen_rows.clear();
            }
            if row.time_updated == s.updated_after {
                s.seen_rows.insert(row.id.clone());
            }
            message_events(s, row, &mut events);
        }
        let mut part_cursor = parts_after;
        for part in &parts {
            if part.time_updated > part_cursor {
                part_cursor = part.time_updated;
                s.seen_parts.clear();
            }
            if part.time_updated == part_cursor {
                s.seen_parts.insert((part.message_id.clone(), part.ordinal));
            }
        }
        s.parts_after = Some(part_cursor);
        // OpenCode 2.4 keeps a message's parts (tool calls) in session_part while it runs
        for part in parts.iter().filter(|p| p.kind == "tool") {
            if let Ok(t) = serde_json::from_str::<Value>(&part.data) {
                tool_events(s, &t, part.time_created, part.time_updated, &mut events);
            }
        }
        events.sort_by_key(|e| e.ts_ms);
        if events.is_empty() {
            return Ok(());
        }
        if s.ended_at_ms.is_some_and(|end| !events.iter().any(|e| e.ts_ms > end)) {
            // written before OpenCode exited: history
            return Ok(());
        }
        if s.finished && !events.iter().any(|e| e.kind == EventKind::PromptSubmitted) {
            // a finished child's rows rewritten after its turn (tokens, snapshots): no new task
            return Ok(());
        }
        s.finished = false;
        s.last_activity_ms = ctx.now_ms;
        if !s.live {
            out.push(start(s, events[0].ts_ms, ctx.now_ms, Evidence::Inferred, EventSource::Database));
        }
        let last_turn = events.iter().rev().find(|e| matches!(e.kind, EventKind::PromptSubmitted | EventKind::TurnCompleted));
        let turn_end = last_turn.filter(|e| e.kind == EventKind::TurnCompleted).map(|e| e.ts_ms);
        let child_done = if s.agent_id == MAIN_AGENT { None } else { turn_end };
        out.extend(events);
        if let Some(ts) = child_done {
            // a child session's turn is its whole task: when it ends, the subagent is done
            s.live = false;
            s.finished = true;
            out.push(event(s, EventKind::SubagentFinished, format!("subagent-finished:{ts}"), ts));
        }
        Ok(())
    }

    fn end_session(&mut self, root: &str, blocks_older: bool, ctx: &SourceCtx, out: &mut Vec<AgentEvent>) {
        for s in self.sessions.values_mut().filter(|s| s.root == root && s.live) {
            s.live = false;
            s.ended_at_ms = blocks_older.then_some(ctx.now_ms);
            if s.agent_id == MAIN_AGENT {
                out.push(AgentEvent {
                    evidence: Evidence::Inferred,
                    ..event(s, EventKind::SessionEnded, format!("ended:{}", ctx.now_ms), ctx.now_ms)
                });
            }
        }
    }

    /// Root sessions quiet for 10 minutes with no OpenCode process working in their folder.
    /// The desktop app is deliberately not used here: one global server cannot keep every
    /// project's quiet session open, so a desktop session ends by quiet like a CLI session does.
    fn end_quiet(&mut self, ctx: &SourceCtx, out: &mut Vec<AgentEvent>) {
        let ended: Vec<String> = self
            .sessions
            .values()
            .filter(|s| s.live && s.agent_id == MAIN_AGENT)
            .filter(|s| ctx.now_ms - s.last_activity_ms > QUIET_END_MS && !self.opencode_runs_in(&s.directory))
            .map(|s| s.root.clone())
            .collect();
        for root in ended {
            self.end_session(&root, false, ctx, out);
        }
    }
}

/// The newest start time of the OpenCode Desktop processes, in ms; None when the app is closed.
/// A row must be written after this to belong to the desktop window that is open now.
fn desktop_started_at_ms(ctx: &SourceCtx) -> Option<i64> {
    ctx.procs
        .product_processes("opencode_desktop")
        .iter()
        .map(|p| p.start_unix_s * 1000)
        .max()
}

/// Is this harness process one of the desktop app's top-level processes? Its cwd is the app's
/// global working folder, never a project folder, so it must not enter the CLI cwd map.
fn is_desktop_process(pid: u32, start_unix_s: i64, ctx: &SourceCtx) -> bool {
    ctx.procs
        .product_processes("opencode_desktop")
        .iter()
        .any(|p| p.pid == pid && (p.start_unix_s - start_unix_s).abs() <= 2)
}

/// Marks a session live and gives the event that starts its agent. A repeated start is harmless:
/// the state machine ignores it for a live agent.
fn start(s: &mut Session, ts_ms: i64, now_ms: i64, evidence: Evidence, source: EventSource) -> AgentEvent {
    s.live = true;
    s.ended_at_ms = None;
    let kind = if s.agent_id == MAIN_AGENT { EventKind::SessionStarted } else { EventKind::SubagentStarted };
    AgentEvent {
        evidence,
        source,
        agent_name: Some(display_name(s)),
        agent_type: s.agent_type.clone(),
        ..event(s, kind, format!("started:{now_ms}"), ts_ms)
    }
}

/// What our OpenCode plugin sends (`integrations/opencode-plugin.js`): ids and names only.
struct PluginEvent {
    event: String,
    session_id: String,
    request_id: Option<String>,
    permission: Option<String>,
    pattern: Option<String>,
    status: Option<String>,
}

/// Ids longer than this, or holding control characters, are not OpenCode's.
const MAX_ID: usize = 128;

fn plugin_event(payload: &Value) -> Option<PluginEvent> {
    let field = |k: &str| payload.get(k).and_then(Value::as_str).map(str::to_owned);
    let id_ok = |v: &str| !v.is_empty() && v.len() <= MAX_ID && !v.chars().any(char::is_control);
    let session_id = field("session_id").filter(|v| id_ok(v))?;
    let request_id = field("request_id");
    if request_id.as_deref().is_some_and(|v| !id_ok(v)) {
        return None;
    }
    Some(PluginEvent { event: field("event")?, session_id, request_id, permission: field("permission"), pattern: field("pattern"), status: field("status") })
}

fn new_session(row: &SessionRow, root: String, parent: &str) -> Session {
    let child = row.parent_id.is_some() && !parent.is_empty();
    Session {
        agent_id: if child { row.id.clone() } else { MAIN_AGENT.to_string() },
        parent_agent_id: child.then(|| if parent == root { MAIN_AGENT.to_string() } else { parent.to_string() }),
        root,
        directory: row.directory.clone(),
        title: row.title.clone().filter(|t| !t.trim().is_empty()),
        // "Hermes/explorer": the part after the slash is the subagent's type
        agent_type: child.then(|| row.agent.as_deref().map(|a| a.rsplit('/').next().unwrap_or(a).to_string())).flatten(),
        model: row.model.clone(),
        ..Session::default()
    }
}

/// The title, else the subagent's type, else the folder's name.
fn display_name(s: &Session) -> String {
    s.title.clone().or_else(|| s.agent_type.clone()).unwrap_or_else(|| {
        Path::new(&s.directory).file_name().map_or_else(|| s.directory.clone(), |n| n.to_string_lossy().into_owned())
    })
}

fn event(s: &Session, kind: EventKind, key: String, ts_ms: i64) -> AgentEvent {
    AgentEvent {
        model: s.model.clone(),
        workspace: Some(s.directory.clone()),
        parent_agent_id: s.parent_agent_id.clone(),
        ..AgentEvent::new(
            Harness::OpenCode,
            &s.root,
            &s.agent_id,
            kind,
            ts_ms,
            EventSource::Database,
            format!("open_code:{}:{}:{key}", s.root, s.agent_id),
        )
    }
}

/// Events of one message row. No prompt, reply, tool input or output text is kept: only tool
/// names and the classifier's redacted target.
fn message_events(s: &mut Session, row: &MessageRow, out: &mut Vec<AgentEvent>) {
    let data: Value = match serde_json::from_str(&row.data) {
        Ok(v) => v,
        Err(_) => return,
    };
    let created = data.pointer("/time/created").and_then(Value::as_i64).unwrap_or(row.time_created);
    match row.kind.as_str() {
        "user" => out.push(event(s, EventKind::PromptSubmitted, format!("msg:{}:prompt", row.id), created)),
        "idle" => out.push(event(s, EventKind::TurnCompleted, format!("msg:{}:idle", row.id), created)),
        "assistant" => {
            if let Some(model) = data.pointer("/model/id").and_then(Value::as_str) {
                s.model = Some(model.to_string());
            }
            let tools = data.get("content").and_then(Value::as_array).into_iter().flatten();
            for t in tools.filter(|t| t.get("type").and_then(Value::as_str) == Some("tool")) {
                tool_events(s, t, row.time_created, row.time_updated, out);
            }
        }
        _ => {}
    }
}

/// A tool element (inline in an assistant row, or a `session_part` row); `created`/`updated` are its row's times.
fn tool_events(s: &Session, t: &Value, created: i64, updated: i64, out: &mut Vec<AgentEvent>) {
    let (Some(id), Some(name)) = (t.get("id").and_then(Value::as_str), t.get("name").and_then(Value::as_str)) else { return };
    let input = t.pointer("/state/input").unwrap_or(&Value::Null);
    let c = classify_tool(name, input);
    let time = |k: &str| t.get("time").and_then(|v| v.get(k)).and_then(Value::as_i64);
    let start = time("ran").or_else(|| time("created")).unwrap_or(created);
    out.push(AgentEvent {
        state: Some(c.state),
        evidence: c.evidence,
        status: Some(ActivityStatus::Started),
        tool_name: Some(name.to_string()),
        target: c.target,
        ..event(s, EventKind::ToolStarted, format!("tool:{id}:start"), start)
    });
    let (kind, status) = match t.pointer("/state/status").and_then(Value::as_str) {
        Some("completed") => (EventKind::ToolFinished, ActivityStatus::Succeeded),
        Some("error") => (EventKind::ToolFailed, ActivityStatus::Failed),
        // pending or running
        _ => return,
    };
    out.push(AgentEvent {
        state: Some(c.state),
        status: Some(status),
        tool_name: Some(name.to_string()),
        ..event(s, kind, format!("tool:{id}:end"), time("completed").unwrap_or(updated))
    });
}

impl OpenCodeAdapter {
    /// A session the plugin names: known from a poll, else read from the database now.
    fn plugin_session(&mut self, id: &str, ctx: &SourceCtx) -> Option<&mut Session> {
        if !self.sessions.contains_key(id) {
            let row = db::session(self.connection()?, id).ok().flatten()?;
            let mut s = self.identity(&row).ok().flatten()?;
            s.updated_after = ctx.now_ms;
            self.sessions.insert(id.to_string(), s);
        }
        self.sessions.get_mut(id)
    }

    fn plugin_events(&mut self, h: &PluginEvent, at: i64, ctx: &SourceCtx, out: &mut Vec<AgentEvent>) {
        use crate::events::AgentState;
        let request = h.request_id.as_deref();
        if let Some(id) = request {
            if matches!(h.event.as_str(), "permission.replied" | "question.replied" | "question.rejected") {
                if self.answered.len() >= MAX_ANSWERED {
                    self.answered.clear();
                }
                self.answered.insert(id.to_string());
            } else if self.answered.contains(id) {
                // its reply already came (one relay process per event can reorder them)
                return;
            }
        }
        let (kind, state, key) = match (h.event.as_str(), request, h.status.as_deref()) {
            ("permission.asked", Some(id), _) => (EventKind::PermissionRequested, None, format!("permission:{id}")),
            ("question.asked", Some(id), _) => (EventKind::Waiting, None, format!("question:{id}")),
            ("permission.replied" | "question.replied" | "question.rejected", Some(id), _) => {
                (EventKind::StatusChanged, Some(AgentState::Processing), format!("{}:{id}", h.event))
            }
            ("session.status", _, Some("busy")) => (EventKind::StatusChanged, Some(AgentState::Processing), format!("status:busy:{at}")),
            ("session.status", _, Some("idle")) => (EventKind::StatusChanged, Some(AgentState::Idle), format!("status:idle:{at}")),
            _ => return,
        };
        let Some(s) = self.plugin_session(&h.session_id, ctx) else { return };
        if !s.live {
            if state == Some(AgentState::Idle) {
                return;
            }
            // the plugin runs inside OpenCode: the session works right now
            out.push(start(s, at, ctx.now_ms, Evidence::Observed, EventSource::Plugin));
        }
        s.last_activity_ms = ctx.now_ms;
        let target = (kind == EventKind::PermissionRequested).then(|| h.pattern.as_deref().map(summarize_command)).flatten();
        out.push(AgentEvent {
            state,
            source: EventSource::Plugin,
            // untrusted text: bounded and redacted like any target
            tool_name: (kind == EventKind::PermissionRequested)
                .then(|| h.permission.as_deref().map(|p| summarize_command(&p.chars().filter(|c| !c.is_control()).collect::<String>())))
                .flatten(),
            target,
            ..event(s, kind, key, at)
        });
    }
}

impl HarnessAdapter for OpenCodeAdapter {
    fn harness(&self) -> Harness {
        Harness::OpenCode
    }

    fn watch_roots(&self) -> Vec<PathBuf> {
        vec![self.data_dir.clone()].into_iter().filter(|d| d.is_dir()).collect()
    }

    fn take_new_roots(&mut self) -> Vec<PathBuf> {
        Vec::new()
    }

    fn config_dirs(&self) -> Vec<PathBuf> {
        self.watch_roots()
    }

    fn rescan(&mut self, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        self.poll(ctx, out);
        self.end_quiet(ctx, out);
        self.started = true;
    }

    fn on_paths_changed(&mut self, paths: &[PathBuf], ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        if self.started && paths.iter().any(|p| p.starts_with(&self.data_dir)) {
            self.poll(ctx, out);
        }
    }

    fn on_process(&mut self, diff: &ProcessDiff, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        for p in diff.started.iter().filter(|p| p.harness == Harness::OpenCode) {
            // The desktop app is presence only. Its cwd is a global app folder, so it must not
            // count as a CLI working in a project (nor keep that project's quiet session open).
            if is_desktop_process(p.pid, p.start_unix_s, ctx) {
                self.desktop.insert((p.pid, p.start_unix_s));
                continue;
            }
            self.procs.insert(p.pid, p.cwd.clone());
        }
        if diff.exited.iter().any(|p| p.harness == Harness::OpenCode) && self.procs.len() == diff.exited.iter().filter(|p| p.harness == Harness::OpenCode && self.procs.contains_key(&p.pid)).count() {
            // the last OpenCode is gone: let go of its database (it is reopened while OpenCode has it open)
            self.conn = None;
        }
        for p in diff.exited.iter().filter(|p| p.harness == Harness::OpenCode) {
            // A desktop process leaving is not a project closing.
            if self.desktop.remove(&(p.pid, p.start_unix_s)) {
                continue;
            }
            let Some(cwd) = self.procs.remove(&p.pid).flatten().or_else(|| p.cwd.clone()) else { continue };
            if self.procs.values().flatten().any(|other| same_folder(other, &cwd)) {
                continue;
            }
            let ended: Vec<String> = self
                .sessions
                .values()
                .filter(|s| s.live && s.agent_id == MAIN_AGENT && same_folder(Path::new(&s.directory), &cwd))
                .map(|s| s.root.clone())
                .collect();
            for root in ended {
                self.end_session(&root, true, ctx, out);
            }
        }
    }

    fn on_hook(&mut self, msg: &HookMessage, ctx: &mut SourceCtx, out: &mut Vec<AgentEvent>) {
        let Some(h) = plugin_event(&msg.payload) else {
            tracing::debug!("OpenCode plugin event ignored: no session or untrusted ids");
            return;
        };
        // the database first: the rows written with this event, and the session's identity
        self.poll(ctx, out);
        self.plugin_events(&h, msg.received_at_ms, ctx, out);
    }

    fn live_agents(&self) -> Vec<(String, String)> {
        self.sessions.values().filter(|s| s.live).map(|s| (s.root.clone(), s.agent_id.clone())).collect()
    }
}
