use std::collections::HashMap;
use std::path::{Path, PathBuf};

use rusqlite::{OptionalExtension, params};

use crate::events::{AgentEvent, AgentView, Harness, session_key};

use super::Db;

/// How far a tailed file has been read.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Cursor {
    pub offset: u64,
    pub size: u64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct SessionRow {
    pub key: String,
    pub harness: Harness,
    pub session_id: String,
    pub workspace: Option<String>,
    pub model: Option<String>,
    pub title: Option<String>,
    pub started_at_ms: i64,
    pub last_event_at_ms: i64,
    pub ended_at_ms: Option<i64>,
    /// A main-agent `session_started`: a start at or after the stored end reopens the session.
    pub starts_session: bool,
}

/// A session for the History screen, with how many events and agents it has.
#[derive(Debug, Clone, PartialEq)]
pub struct SessionStats {
    pub row: SessionRow,
    /// The lead agent's codename (its stored view), if the agent row is still there.
    pub name: Option<String>,
    pub events: u32,
    pub agents: u32,
}

/// Rows removed by one `prune`.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Pruned {
    pub events: u64,
    pub sessions: u64,
    pub agents: u64,
}

/// Events deleted per statement: the connection is shared, so no single delete holds it long.
const PRUNE_CHUNK: usize = 5_000;

impl Db {
    /// Removes one chunk of old events. Returns true once the last chunk and its session and
    /// agent cleanup are done, so the monitor can process live activity between chunks.
    pub fn prune_chunk(&self, cutoff_ms: i64, pruned: &mut Pruned) -> anyhow::Result<bool> {
        let n = self.conn().execute(
            "DELETE FROM events WHERE rowid IN (SELECT rowid FROM events WHERE ts < ?1 LIMIT ?2)",
            params![cutoff_ms, PRUNE_CHUNK as i64],
        )?;
        pruned.events += n as u64;
        if n == PRUNE_CHUNK {
            return Ok(false);
        }
        pruned.sessions = self.conn().execute(
            "DELETE FROM sessions WHERE last_event_at < ?1
               AND key NOT IN (SELECT session_key FROM agents WHERE state != 'disconnected')",
            [cutoff_ms],
        )? as u64;
        pruned.agents =
            self.conn().execute("DELETE FROM agents WHERE state = 'disconnected' AND updated_at < ?1", [cutoff_ms])? as u64;
        Ok(true)
    }

    /// Sessions newest first (by start), optionally only one workspace, with their event and agent counts.
    pub fn list_sessions(&self, limit: u32, workspace: Option<&str>) -> anyhow::Result<Vec<SessionStats>> {
        let conn = self.conn();
        let mut stmt = conn.prepare(
            "SELECT s.key, s.harness, s.session_id, s.workspace, s.model, s.title, s.started_at, s.last_event_at, s.ended_at,
                    (SELECT COUNT(*) FROM events e WHERE e.session_key = s.key),
                    (SELECT COUNT(*) FROM agents a WHERE a.session_key = s.key),
                    (SELECT json_extract(a.view_json, '$.name') FROM agents a WHERE a.key = s.key || ':main')
             FROM sessions s
             WHERE ?2 IS NULL OR s.workspace = ?2
             ORDER BY s.started_at DESC LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![limit, workspace], |r| {
            // a row of a harness this build does not know is skipped
            let Some(harness) = Harness::parse(&r.get::<_, String>(1)?) else { return Ok(None) };
            Ok(Some(SessionStats {
                row: SessionRow {
                    key: r.get(0)?,
                    harness,
                    session_id: r.get(2)?,
                    workspace: r.get(3)?,
                    model: r.get(4)?,
                    title: r.get(5)?,
                    started_at_ms: r.get(6)?,
                    last_event_at_ms: r.get(7)?,
                    ended_at_ms: r.get(8)?,
                    starts_session: false,
                },
                name: r.get(11)?,
                events: r.get(9)?,
                agents: r.get(10)?,
            }))
        })?;
        Ok(rows.filter_map(|r| r.ok().flatten()).collect())
    }

    /// One session's events in arrival order (the order the live state machine applied them).
    pub fn session_events(&self, session_key: &str, limit: u32) -> anyhow::Result<Vec<AgentEvent>> {
        let conn = self.conn();
        let mut stmt = conn.prepare("SELECT event_json FROM events WHERE session_key = ?1 ORDER BY rowid LIMIT ?2")?;
        let rows = stmt.query_map(params![session_key, limit], |r| r.get::<_, String>(0))?;
        Ok(rows.filter_map(|r| parse_json(r.ok()?)).collect())
    }

    /// Stores the event; returns false when an event with the same dedupe key already exists.
    pub fn insert_event(&self, ev: &AgentEvent) -> anyhow::Result<bool> {
        let n = self.conn().execute(
            "INSERT OR IGNORE INTO events (id, dedupe_key, session_key, agent_id, kind, ts, event_json)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                ev.id.to_string(),
                ev.dedupe_key,
                session_key(ev.harness, &ev.session_id),
                ev.agent_id,
                enum_str(&ev.kind),
                ev.ts_ms,
                serde_json::to_string(ev)?,
            ],
        )?;
        Ok(n == 1)
    }

    pub fn upsert_session(&self, s: &SessionRow) -> anyhow::Result<()> {
        self.conn().execute(
            "INSERT INTO sessions (key, harness, session_id, workspace, model, title, started_at, last_event_at, ended_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(key) DO UPDATE SET
                workspace     = COALESCE(excluded.workspace, sessions.workspace),
                model         = COALESCE(excluded.model, sessions.model),
                title         = COALESCE(excluded.title, sessions.title),
                started_at    = MIN(sessions.started_at, excluded.started_at),
                last_event_at = MAX(sessions.last_event_at, excluded.last_event_at),
                ended_at      = CASE
                    WHEN excluded.ended_at IS NOT NULL THEN excluded.ended_at
                    WHEN ?10 AND excluded.last_event_at >= sessions.ended_at THEN NULL
                    ELSE sessions.ended_at
                END",
            params![
                s.key,
                s.harness.as_str(),
                s.session_id,
                s.workspace,
                s.model,
                s.title,
                s.started_at_ms,
                s.last_event_at_ms,
                s.ended_at_ms,
                s.starts_session,
            ],
        )?;
        Ok(())
    }

    pub fn upsert_agent(&self, a: &AgentView) -> anyhow::Result<()> {
        self.conn().execute(
            "INSERT INTO agents (key, session_key, state, color, updated_at, view_json)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(key) DO UPDATE SET
                session_key = excluded.session_key,
                state       = excluded.state,
                color       = excluded.color,
                updated_at  = excluded.updated_at,
                view_json   = excluded.view_json",
            params![
                a.key,
                session_key(a.harness, &a.session_id),
                enum_str(&a.state),
                a.color,
                a.updated_at_ms,
                serde_json::to_string(a)?,
            ],
        )?;
        Ok(())
    }

    /// Agents not yet disconnected, as last saved. Rows that no longer parse are skipped.
    pub fn live_agents(&self) -> anyhow::Result<Vec<AgentView>> {
        let conn = self.conn();
        let mut stmt =
            conn.prepare("SELECT view_json FROM agents WHERE state != 'disconnected' ORDER BY rowid")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        Ok(rows.filter_map(|r| parse_json(r.ok()?)).collect())
    }

    /// Codename and colour of every stored agent (of one session, or all), for the manager's identity memory.
    pub fn agent_identities(&self, session_key: Option<&str>) -> anyhow::Result<Vec<(String, String, u8)>> {
        let conn = self.conn();
        let mut stmt = conn.prepare(
            "SELECT key, json_extract(view_json, '$.name'), color FROM agents WHERE ?1 IS NULL OR session_key = ?1 ORDER BY rowid",
        )?;
        let rows = stmt.query_map(params![session_key], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?, r.get::<_, i64>(2)?)))?;
        Ok(rows.filter_map(|r| r.ok()).filter_map(|(k, n, c)| Some((k, n?, u8::try_from(c).ok()?))).collect())
    }

    pub fn load_cursors(&self) -> anyhow::Result<HashMap<PathBuf, Cursor>> {
        let conn = self.conn();
        let mut stmt = conn.prepare("SELECT path, read_offset, file_size FROM source_cursors")?;
        let rows = stmt.query_map([], |r| {
            Ok((
                PathBuf::from(r.get::<_, String>(0)?),
                Cursor { offset: r.get::<_, i64>(1)? as u64, size: r.get::<_, i64>(2)? as u64 },
            ))
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn save_cursor(&self, path: &Path, c: &Cursor) -> anyhow::Result<()> {
        self.conn().execute(
            "INSERT INTO source_cursors (path, read_offset, file_size) VALUES (?1, ?2, ?3)
             ON CONFLICT(path) DO UPDATE SET read_offset = excluded.read_offset, file_size = excluded.file_size",
            params![path.to_string_lossy(), c.offset as i64, c.size as i64],
        )?;
        Ok(())
    }

    /// The newest `limit` events, oldest first. Rows that no longer parse are skipped.
    pub fn recent_events(&self, limit: u32) -> anyhow::Result<Vec<AgentEvent>> {
        let conn = self.conn();
        let mut stmt = conn.prepare(
            "SELECT event_json FROM
               (SELECT event_json, ts, rowid AS r FROM events ORDER BY ts DESC, rowid DESC LIMIT ?1)
             ORDER BY ts ASC, r ASC",
        )?;
        let rows = stmt.query_map([limit], |r| r.get::<_, String>(0))?;
        Ok(rows.filter_map(|r| parse_json(r.ok()?)).collect())
    }

    /// Time of the newest stored event from one harness.
    pub fn last_event_ms(&self, harness: Harness) -> anyhow::Result<Option<i64>> {
        // `sessions` keeps each session's newest event time (one row per session, not per event)
        let sql = "SELECT MAX(last_event_at) FROM sessions WHERE harness = ?1";
        Ok(self.conn().query_row(sql, [harness.as_str()], |r| r.get(0))?)
    }

    pub fn get_setting(&self, key: &str) -> anyhow::Result<Option<String>> {
        Ok(self
            .conn()
            .query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| r.get(0))
            .optional()?)
    }

    pub fn set_setting(&self, key: &str, value: &str) -> anyhow::Result<()> {
        self.conn().execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            [key, value],
        )?;
        Ok(())
    }
}

/// The serde name of a unit enum variant, e.g. `EventKind::ToolStarted` -> "tool_started".
fn enum_str<T: serde::Serialize>(v: &T) -> String {
    serde_json::to_value(v)
        .ok()
        .and_then(|j| j.as_str().map(str::to_owned))
        .unwrap_or_default()
}

fn parse_json<T: serde::de::DeserializeOwned>(json: String) -> Option<T> {
    serde_json::from_str(&json)
        .map_err(|e| tracing::warn!(error = %e, "skipping unreadable stored row"))
        .ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::events::{AgentState, EventKind, EventSource, Evidence, MAIN_AGENT};

    fn event(key: &str, ts: i64) -> AgentEvent {
        AgentEvent::new(
            Harness::ClaudeCode,
            "s1",
            MAIN_AGENT,
            EventKind::ToolStarted,
            ts,
            EventSource::Transcript,
            key.to_string(),
        )
    }

    fn view(key: &str, state: AgentState) -> AgentView {
        AgentView {
            key: key.to_string(),
            harness: Harness::ClaudeCode,
            session_id: "s1".into(),
            agent_id: key.to_string(),
            parent_key: None,
            depth: 0,
            name: "agent".into(),
            title: None,
            agent_type: None,
            model: None,
            workspace: None,
            state,
            evidence: Evidence::Observed,
            tool_name: None,
            target: None,
            color: 3,
            started_at_ms: 1,
            updated_at_ms: 2,
        }
    }

    #[test]
    fn last_event_ms_per_harness() {
        // read from `sessions`, which the pipeline updates with every stored event: a few rows per
        // session instead of a range scan over every event of the harness
        let db = Db::open_in_memory().unwrap();
        assert_eq!(db.last_event_ms(Harness::ClaudeCode).unwrap(), None);
        let session = |harness: Harness, id: &str, last: i64| SessionRow {
            key: crate::events::session_key(harness, id),
            harness,
            session_id: id.into(),
            workspace: None,
            model: None,
            title: None,
            started_at_ms: 1,
            last_event_at_ms: last,
            ended_at_ms: None,
            starts_session: false,
        };
        db.upsert_session(&session(Harness::ClaudeCode, "s1", 10)).unwrap();
        db.upsert_session(&session(Harness::ClaudeCode, "s2", 30)).unwrap();
        db.upsert_session(&session(Harness::ClaudeCode, "s1", 20)).unwrap();
        db.upsert_session(&session(Harness::Codex, "s3", 50)).unwrap();
        assert_eq!(db.last_event_ms(Harness::ClaudeCode).unwrap(), Some(30));
        assert_eq!(db.last_event_ms(Harness::Codex).unwrap(), Some(50));
        assert_eq!(db.last_event_ms(Harness::GeminiCli).unwrap(), None);
    }

    #[test]
    fn duplicate_dedupe_key_is_rejected() {
        let db = Db::open_in_memory().unwrap();
        assert!(db.insert_event(&event("k1", 1)).unwrap());
        assert!(!db.insert_event(&event("k1", 1)).unwrap(), "same dedupe key, new id");
        assert_eq!(db.recent_events(10).unwrap().len(), 1);
    }

    #[test]
    fn recent_events_returns_newest_oldest_first() {
        let db = Db::open_in_memory().unwrap();
        for (k, ts) in [("a", 10), ("b", 30), ("c", 20)] {
            db.insert_event(&event(k, ts)).unwrap();
        }
        let got: Vec<_> = db.recent_events(2).unwrap().into_iter().map(|e| e.ts_ms).collect();
        assert_eq!(got, vec![20, 30]);
        let full = db.recent_events(1).unwrap().remove(0);
        assert_eq!(full.dedupe_key, "b", "event round-trips through storage");
    }

    #[test]
    fn cursor_round_trip() {
        let db = Db::open_in_memory().unwrap();
        db.save_cursor(Path::new("C:/a.jsonl"), &Cursor { offset: 10, size: 20 }).unwrap();
        db.save_cursor(Path::new("C:/a.jsonl"), &Cursor { offset: 15, size: 20 }).unwrap();
        db.save_cursor(Path::new("C:/b.jsonl"), &Cursor { offset: 1, size: 1 }).unwrap();
        let map = db.load_cursors().unwrap();
        assert_eq!(map.len(), 2);
        assert_eq!(map[Path::new("C:/a.jsonl")], Cursor { offset: 15, size: 20 });
    }

    #[test]
    fn live_agents_excludes_disconnected() {
        let db = Db::open_in_memory().unwrap();
        db.upsert_agent(&view("a", AgentState::Coding)).unwrap();
        db.upsert_agent(&view("b", AgentState::Reading)).unwrap();
        db.upsert_agent(&view("b", AgentState::Disconnected)).unwrap();
        let live = db.live_agents().unwrap();
        assert_eq!(live, vec![view("a", AgentState::Coding)]);
    }

    #[test]
    fn session_upsert_keeps_known_fields() {
        let db = Db::open_in_memory().unwrap();
        let mut s = SessionRow {
            key: "claude_code:s1".into(),
            harness: Harness::ClaudeCode,
            session_id: "s1".into(),
            workspace: Some("D:/proj".into()),
            model: None,
            title: None,
            started_at_ms: 1,
            last_event_at_ms: 5,
            ended_at_ms: None,
            starts_session: false,
        };
        db.upsert_session(&s).unwrap();
        s.workspace = None;
        s.model = Some("claude-opus-5-5".into());
        s.last_event_at_ms = 3;
        db.upsert_session(&s).unwrap();
        let (ws, model, last): (Option<String>, Option<String>, i64) = db
            .conn()
            .query_row("SELECT workspace, model, last_event_at FROM sessions", [], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?))
            })
            .unwrap();
        assert_eq!(ws.as_deref(), Some("D:/proj"));
        assert_eq!(model.as_deref(), Some("claude-opus-5-5"));
        assert_eq!(last, 5, "last_event_at never moves backwards");
    }

    fn row(ts: i64, ended_at_ms: Option<i64>, starts_session: bool) -> SessionRow {
        SessionRow {
            key: "claude_code:s1".into(),
            harness: Harness::ClaudeCode,
            session_id: "s1".into(),
            workspace: None,
            model: None,
            title: None,
            started_at_ms: ts,
            last_event_at_ms: ts,
            ended_at_ms,
            starts_session,
        }
    }

    fn ended_at(db: &Db) -> Option<i64> {
        db.conn().query_row("SELECT ended_at FROM sessions", [], |r| r.get(0)).unwrap()
    }

    #[test]
    fn ended_at_survives_later_events() {
        let db = Db::open_in_memory().unwrap();
        db.upsert_session(&row(100, Some(100), false)).unwrap();
        db.upsert_session(&row(150, None, false)).unwrap(); // a subagent event after the end
        db.upsert_session(&row(160, None, false)).unwrap(); // a late main-agent line
        assert_eq!(ended_at(&db), Some(100));
    }

    #[test]
    fn session_started_after_the_end_clears_ended_at() {
        let db = Db::open_in_memory().unwrap();
        db.upsert_session(&row(100, Some(100), false)).unwrap();
        db.upsert_session(&row(90, None, true)).unwrap();
        assert_eq!(ended_at(&db), Some(100), "a start older than the end does not reopen the session");
        db.upsert_session(&row(200, None, true)).unwrap();
        assert_eq!(ended_at(&db), None, "started again after its end");
    }

    fn session_event(session: &str, key: &str, ts: i64) -> AgentEvent {
        AgentEvent::new(Harness::ClaudeCode, session, MAIN_AGENT, EventKind::ToolStarted, ts, EventSource::Transcript, key.to_string())
    }

    fn session_view(session: &str, state: AgentState, updated_at_ms: i64) -> AgentView {
        AgentView { session_id: session.into(), updated_at_ms, ..view(&format!("claude_code:{session}:main"), state) }
    }

    fn count(db: &Db, table: &str) -> i64 {
        db.conn().query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r.get(0)).unwrap()
    }

    fn add_session(db: &Db, session: &str, started: i64, workspace: &str, events: i64) {
        for i in 0..events {
            db.insert_event(&session_event(session, &format!("{session}-{i}"), started + i)).unwrap();
        }
        let key = session_key(Harness::ClaudeCode, session);
        db.upsert_session(&SessionRow { key, session_id: session.into(), workspace: Some(workspace.into()), started_at_ms: started, last_event_at_ms: started, ..row(started, None, false) }).unwrap();
    }

    #[test]
    fn list_sessions_newest_first_with_counts() {
        let db = Db::open_in_memory().unwrap();
        add_session(&db, "s1", 100, "D:/a", 3);
        add_session(&db, "s2", 200, "D:/b", 1);
        db.upsert_agent(&session_view("s1", AgentState::Disconnected, 100)).unwrap();
        db.upsert_agent(&AgentView { key: "claude_code:s1:sub".into(), agent_id: "sub".into(), ..session_view("s1", AgentState::Disconnected, 100) }).unwrap();
        let got: Vec<(String, u32, u32)> = db.list_sessions(10, None).unwrap().into_iter().map(|s| (s.row.session_id, s.events, s.agents)).collect();
        assert_eq!(got, [("s2".to_string(), 1, 0), ("s1".to_string(), 3, 2)]);
        assert_eq!(db.list_sessions(1, None).unwrap().len(), 1, "limit");
    }

    #[test]
    fn list_sessions_and_identities_carry_the_lead_agents_codename() {
        let db = Db::open_in_memory().unwrap();
        add_session(&db, "s1", 100, "D:/a", 1);
        db.upsert_agent(&AgentView { name: "Lyra".into(), color: 4, ..session_view("s1", AgentState::Disconnected, 100) }).unwrap();
        db.upsert_agent(&AgentView { key: "claude_code:s1:sub".into(), agent_id: "sub".into(), name: "Echo".into(), ..session_view("s1", AgentState::Disconnected, 100) }).unwrap();
        assert_eq!(db.list_sessions(10, None).unwrap()[0].name.as_deref(), Some("Lyra"));
        let ids = db.agent_identities(Some("claude_code:s1")).unwrap();
        assert!(ids.contains(&("claude_code:s1:main".to_string(), "Lyra".to_string(), 4)), "{ids:?}");
        assert_eq!(ids.len(), 2);
        assert!(db.agent_identities(Some("claude_code:other")).unwrap().is_empty());
    }

    #[test]
    fn list_sessions_filters_by_workspace() {
        let db = Db::open_in_memory().unwrap();
        add_session(&db, "s1", 100, "D:/a", 1);
        add_session(&db, "s2", 200, "D:/b", 1);
        let got: Vec<String> = db.list_sessions(10, Some("D:/a")).unwrap().into_iter().map(|s| s.row.session_id).collect();
        assert_eq!(got, ["s1"]);
    }

    #[test]
    fn session_events_in_arrival_order_and_capped() {
        let db = Db::open_in_memory().unwrap();
        for (k, ts) in [("a", 3), ("b", 1), ("c", 2)] {
            db.insert_event(&session_event("s1", k, ts)).unwrap();
        }
        db.insert_event(&session_event("other", "x", 1)).unwrap();
        let key = session_key(Harness::ClaudeCode, "s1");
        let ts: Vec<i64> = db.session_events(&key, 10).unwrap().iter().map(|e| e.ts_ms).collect();
        assert_eq!(ts, [3, 1, 2], "arrival order, the order the live state machine applied them");
        assert_eq!(db.session_events(&key, 2).unwrap().len(), 2);
    }

    #[test]
    fn prune_removes_old_rows_and_keeps_live_sessions() {
        let db = Db::open_in_memory().unwrap();
        for (session, ts) in [("old", 100), ("live", 100), ("new", 2_000)] {
            let ev = session_event(session, &format!("{session}-e"), ts);
            db.insert_event(&ev).unwrap();
            db.upsert_session(&SessionRow { key: session_key(Harness::ClaudeCode, session), session_id: session.into(), started_at_ms: ts, last_event_at_ms: ts, ..row(ts, None, false) }).unwrap();
        }
        db.upsert_agent(&session_view("old", AgentState::Disconnected, 100)).unwrap();
        db.upsert_agent(&session_view("live", AgentState::Coding, 100)).unwrap();
        db.upsert_agent(&session_view("new", AgentState::Disconnected, 2_000)).unwrap();

        let mut pruned = Pruned::default();
        assert!(db.prune_chunk(1_000, &mut pruned).unwrap());
        assert_eq!(pruned, Pruned { events: 2, sessions: 1, agents: 1 });
        assert_eq!(db.recent_events(10).unwrap().iter().map(|e| e.dedupe_key.as_str()).collect::<Vec<_>>(), ["new-e"]);
        let sessions: Vec<String> = {
            let conn = db.conn();
            let mut stmt = conn.prepare("SELECT session_id FROM sessions ORDER BY session_id").unwrap();
            stmt.query_map([], |r| r.get(0)).unwrap().map(Result::unwrap).collect()
        };
        assert_eq!(sessions, ["live", "new"], "a session with a live agent stays although its events were old");
        assert_eq!(count(&db, "agents"), 2, "the live agent and the recently disconnected one stay");
    }

    #[test]
    fn prune_yields_after_each_full_chunk() {
        let db = Db::open_in_memory().unwrap();
        db.batch(|| {
            for i in 0..12_000 {
                db.insert_event(&session_event("s1", &format!("k{i}"), 1 + i)).unwrap();
            }
        });
        let mut pruned = Pruned::default();
        assert!(!db.prune_chunk(1_000_000, &mut pruned).unwrap());
        assert_eq!(pruned.events, 5_000);
        assert_eq!(count(&db, "events"), 7_000);
        db.insert_event(&session_event("live", "new", 1_000_001)).unwrap();
        assert!(!db.prune_chunk(1_000_000, &mut pruned).unwrap());
        assert!(db.prune_chunk(1_000_000, &mut pruned).unwrap());
        assert_eq!(pruned.events, 12_000);
        assert_eq!(count(&db, "events"), 1);
    }

    #[test]
    fn settings_round_trip() {
        let db = Db::open_in_memory().unwrap();
        assert_eq!(db.get_setting("x").unwrap(), None);
        db.set_setting("x", "1").unwrap();
        db.set_setting("x", "2").unwrap();
        assert_eq!(db.get_setting("x").unwrap().as_deref(), Some("2"));
    }
}
