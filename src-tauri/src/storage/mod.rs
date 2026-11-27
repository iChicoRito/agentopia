//! Local SQLite store: sessions, agents, events, file cursors, settings.

mod repo;

use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use rusqlite::Connection;

pub use repo::{Cursor, Pruned, SessionRow};

/// Cheap to clone; every clone shares one connection. Call from blocking threads only.
#[derive(Clone)]
pub struct Db {
    conn: Arc<Mutex<Connection>>,
}

/// One entry per schema version; never edit an applied entry, add a new one.
const MIGRATIONS: &[&str] = &[r#"
CREATE TABLE sessions (
    key           TEXT PRIMARY KEY,
    harness       TEXT NOT NULL,
    session_id    TEXT NOT NULL,
    workspace     TEXT,
    model         TEXT,
    title         TEXT,
    started_at    INTEGER NOT NULL,
    last_event_at INTEGER NOT NULL,
    ended_at      INTEGER
);
CREATE TABLE agents (
    key         TEXT PRIMARY KEY,
    session_key TEXT NOT NULL,
    state       TEXT NOT NULL,
    color       INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL,
    view_json   TEXT NOT NULL
);
CREATE INDEX agents_state ON agents(state);
CREATE TABLE events (
    id          TEXT PRIMARY KEY,
    dedupe_key  TEXT NOT NULL UNIQUE,
    session_key TEXT NOT NULL,
    agent_id    TEXT NOT NULL,
    kind        TEXT NOT NULL,
    ts          INTEGER NOT NULL,
    event_json  TEXT NOT NULL
);
CREATE INDEX events_session_ts ON events(session_key, ts);
CREATE INDEX events_ts ON events(ts);
CREATE TABLE source_cursors (
    path        TEXT PRIMARY KEY,
    read_offset INTEGER NOT NULL,
    file_size   INTEGER NOT NULL
);
CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"#, r#"
CREATE INDEX agents_session ON agents(session_key);
-- untimed Claude meta lines were stored at time 0: take the session's first real event time
UPDATE sessions SET started_at = COALESCE(
    (SELECT MIN(e.ts) FROM events e WHERE e.session_key = sessions.key AND e.ts >= 1000000000000),
    last_event_at)
WHERE started_at < 1000000000000;
-- later events wiped ended_at: restore the newest main-agent end that no main-agent start followed
UPDATE sessions SET ended_at = (
    SELECT MAX(e.ts) FROM events e
    WHERE e.session_key = sessions.key AND e.agent_id = 'main' AND e.kind = 'session_ended')
WHERE ended_at IS NULL
  AND (SELECT MAX(e.ts) FROM events e
       WHERE e.session_key = sessions.key AND e.agent_id = 'main' AND e.kind = 'session_ended')
      >= COALESCE((SELECT MAX(e.ts) FROM events e
       WHERE e.session_key = sessions.key AND e.agent_id = 'main' AND e.kind = 'session_started'), 0);
"#];

impl Db {
    pub fn open(path: &Path) -> anyhow::Result<Db> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(path)?;
        conn.pragma_update_and_check(None, "journal_mode", "WAL", |_| Ok(()))?;
        // safe with WAL: a power cut can lose the last commits, never corrupt the file
        conn.pragma_update(None, "synchronous", "NORMAL")?;
        conn.busy_timeout(Duration::from_secs(5))?;
        Self::init(conn)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> anyhow::Result<Db> {
        Self::init(Connection::open_in_memory()?)
    }

    fn init(conn: Connection) -> anyhow::Result<Db> {
        migrate(&conn)?;
        Ok(Db { conn: Arc::new(Mutex::new(conn)) })
    }

    /// Runs `f` inside one transaction (much faster for many small writes). Nested calls just run `f`.
    /// A panic in `f` or a failed commit rolls the transaction back, so later batches still save.
    pub fn batch<T>(&self, f: impl FnOnce() -> T) -> T {
        let began = self.conn().is_autocommit() && self.conn().execute_batch("BEGIN").is_ok();
        if !began {
            return f();
        }
        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(f));
        let end = if result.is_ok() { "COMMIT" } else { "ROLLBACK" };
        if let Err(e) = self.conn().execute_batch(end) {
            tracing::warn!(error = %e, "{end} failed, rolling back");
            let _ = self.conn().execute_batch("ROLLBACK");
        }
        result.unwrap_or_else(|panic| std::panic::resume_unwind(panic))
    }

    fn conn(&self) -> MutexGuard<'_, Connection> {
        // a panic while holding the lock leaves SQLite itself consistent, so keep going
        self.conn.lock().unwrap_or_else(|e| e.into_inner())
    }
}

fn migrate(conn: &Connection) -> rusqlite::Result<()> {
    let current: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(current.max(0) as usize) {
        let tx = conn.unchecked_transaction()?;
        tx.execute_batch(sql)?;
        tx.pragma_update(None, "user_version", (i + 1) as i64)?;
        tx.commit()?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrate_is_idempotent() {
        let db = Db::open_in_memory().unwrap();
        migrate(&db.conn()).unwrap();
        let version: i64 = db.conn().query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
        assert_eq!(version, MIGRATIONS.len() as i64);
        assert!(version >= 1);
    }

    #[test]
    fn migration_2_repairs_zero_start_and_lost_end() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(MIGRATIONS[0]).unwrap();
        conn.pragma_update(None, "user_version", 1).unwrap();
        // a: started at 0 by an untimed meta line; b: ended, then a later event wiped ended_at;
        // c: ended and started again (live), so it stays open
        conn.execute_batch(
            "INSERT INTO sessions VALUES ('claude_code:a','claude_code','a',NULL,NULL,NULL,0,1795000002000,NULL);
             INSERT INTO sessions VALUES ('claude_code:b','claude_code','b',NULL,NULL,NULL,1795000000000,1795000009000,NULL);
             INSERT INTO sessions VALUES ('claude_code:c','claude_code','c',NULL,NULL,NULL,1795000000000,1795000009000,NULL);
             INSERT INTO events VALUES ('1','a0','claude_code:a','main','mode_changed',0,'{}');
             INSERT INTO events VALUES ('2','a1','claude_code:a','main','prompt_submitted',1795000001000,'{}');
             INSERT INTO events VALUES ('3','b1','claude_code:b','main','session_started',1795000000000,'{}');
             INSERT INTO events VALUES ('4','b2','claude_code:b','main','session_ended',1795000005000,'{}');
             INSERT INTO events VALUES ('5','b3','claude_code:b','sub1','subagent_finished',1795000009000,'{}');
             INSERT INTO events VALUES ('6','c1','claude_code:c','main','session_ended',1795000005000,'{}');
             INSERT INTO events VALUES ('7','c2','claude_code:c','main','session_started',1795000006000,'{}');",
        )
        .unwrap();
        migrate(&conn).unwrap();
        let get = |key: &str| -> (i64, Option<i64>) {
            conn.query_row("SELECT started_at, ended_at FROM sessions WHERE key = ?1", [key], |r| Ok((r.get(0)?, r.get(1)?))).unwrap()
        };
        assert_eq!(get("claude_code:a"), (1795000001000, None), "start comes from the first real event");
        assert_eq!(get("claude_code:b"), (1795000000000, Some(1795000005000)), "the lost end is restored");
        assert_eq!(get("claude_code:c"), (1795000000000, None), "started again after its end: still open");
    }

    #[test]
    fn batch_commits_its_writes() {
        let db = Db::open_in_memory().unwrap();
        db.batch(|| {
            db.set_setting("a", "1").unwrap();
            db.batch(|| db.set_setting("b", "2").unwrap());
        });
        assert!(db.conn().is_autocommit(), "transaction closed");
        assert_eq!(db.get_setting("b").unwrap().as_deref(), Some("2"));
    }

    #[test]
    fn batch_after_panic_still_commits() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.db");
        let db = Db::open(&path).unwrap();
        let caught = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            db.batch(|| {
                db.set_setting("lost", "1").unwrap();
                panic!("bug inside a batch")
            })
        }));
        assert!(caught.is_err());
        db.batch(|| db.set_setting("after", "1").unwrap());
        let other = Connection::open(&path).unwrap();
        let seen = |key: &str| -> Option<String> {
            other.query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| r.get(0)).ok()
        };
        assert_eq!(seen("after").as_deref(), Some("1"), "later writes are committed");
        assert_eq!(seen("lost"), None, "the panicking batch was rolled back");
    }

    #[test]
    fn open_creates_parent_dir_and_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("nested").join("agentic-office.db");
        Db::open(&path).unwrap();
        assert!(path.exists());
    }
}
