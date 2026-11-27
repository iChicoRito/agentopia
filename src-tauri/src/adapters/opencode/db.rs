//! Read-only access to OpenCode's SQLite database: opened with `mode=ro`, never written,
//! no PRAGMA. OpenCode keeps writing it (WAL) while we read.

use std::path::Path;
use std::time::Duration;

use rusqlite::{Connection, OpenFlags, OptionalExtension, Row, params};
use serde_json::Value;

/// OpenCode holds the write lock only briefly; a read waits at most this long.
const BUSY_TIMEOUT: Duration = Duration::from_millis(200);

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let flags = OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI | OpenFlags::SQLITE_OPEN_NO_MUTEX;
    let conn = Connection::open_with_flags(uri(path), flags)?;
    conn.busy_timeout(BUSY_TIMEOUT)?;
    Ok(conn)
}

/// `file:///C:/...?mode=ro`, with the characters a URI gives meaning to escaped.
fn uri(path: &Path) -> String {
    let mut p = String::new();
    for c in path.to_string_lossy().replace('\\', "/").chars() {
        match c {
            '%' | '?' | '#' | ' ' => p.push_str(&format!("%{:02X}", c as u32)),
            c => p.push(c),
        }
    }
    let slash = if p.starts_with('/') { "" } else { "/" };
    format!("file://{slash}{p}?mode=ro")
}

/// One `session_v2` row: an OpenCode session (a child session when `parent_id` is set).
#[derive(Debug, Clone, PartialEq)]
pub struct SessionRow {
    pub id: String,
    pub parent_id: Option<String>,
    pub directory: String,
    pub title: Option<String>,
    pub agent: Option<String>,
    /// The `id` of the `model` JSON.
    pub model: Option<String>,
    pub time_updated: i64,
    pub time_busy: Option<i64>,
    pub time_idle: Option<i64>,
}

impl SessionRow {
    /// A turn started and has not ended.
    pub fn busy(&self) -> bool {
        self.time_busy.is_some_and(|b| b > self.time_idle.unwrap_or(0))
    }
}

const SESSION_COLUMNS: &str = "id, parent_id, directory, title, agent, model, time_updated, time_busy, time_idle";

fn session_row(r: &Row) -> rusqlite::Result<SessionRow> {
    let model: Option<String> = r.get(5)?;
    Ok(SessionRow {
        id: r.get(0)?,
        parent_id: r.get(1)?,
        directory: r.get(2)?,
        title: r.get(3)?,
        agent: r.get(4)?,
        model: model.and_then(|m| serde_json::from_str::<Value>(&m).ok()?.get("id")?.as_str().map(str::to_owned)),
        time_updated: r.get(6)?,
        time_busy: r.get(7)?,
        time_idle: r.get(8)?,
    })
}

/// Sessions changed after `after` (ms), oldest change first.
pub fn sessions_updated_after(conn: &Connection, after: i64) -> rusqlite::Result<Vec<SessionRow>> {
    let sql = format!("SELECT {SESSION_COLUMNS} FROM session_v2 WHERE time_updated > ?1 ORDER BY time_updated");
    let mut stmt = conn.prepare_cached(&sql)?;
    let rows = stmt.query_map([after], session_row)?;
    Ok(rows.filter_map(skip_bad).collect())
}

pub fn session(conn: &Connection, id: &str) -> rusqlite::Result<Option<SessionRow>> {
    let sql = format!("SELECT {SESSION_COLUMNS} FROM session_v2 WHERE id = ?1");
    conn.prepare_cached(&sql)?.query_row([id], session_row).optional()
}

/// One `session_message` row. `data` is JSON; assistant rows are rewritten in place.
#[derive(Debug, Clone, PartialEq)]
pub struct MessageRow {
    pub id: String,
    pub kind: String,
    pub seq: i64,
    pub time_created: i64,
    pub time_updated: i64,
    pub data: String,
}

/// A session's rows from `from_seq` on that changed at or after `updated_after` (uses the (session, seq) index).
/// Inclusive: a row committed later but stamped the same millisecond as the last one read is not missed.
pub fn messages(conn: &Connection, session_id: &str, from_seq: i64, updated_after: i64) -> rusqlite::Result<Vec<MessageRow>> {
    let mut stmt = conn.prepare_cached(
        "SELECT id, type, seq, time_created, time_updated, data FROM session_message
         WHERE session_id = ?1 AND seq >= ?2 AND time_updated >= ?3 ORDER BY seq",
    )?;
    let rows = stmt.query_map(params![session_id, from_seq, updated_after], |r| {
        Ok(MessageRow { id: r.get(0)?, kind: r.get(1)?, seq: r.get(2)?, time_created: r.get(3)?, time_updated: r.get(4)?, data: r.get(5)? })
    })?;
    Ok(rows.filter_map(skip_bad).collect())
}

/// One `session_part` row: a part (text, reasoning, tool) of a message while OpenCode 2.4 writes it.
#[derive(Debug, Clone, PartialEq)]
pub struct PartRow {
    pub message_id: String,
    pub ordinal: i64,
    pub kind: String,
    pub time_created: i64,
    pub time_updated: i64,
    pub data: String,
}

/// A session's parts that changed at or after `updated_after` (inclusive, like `messages`).
pub fn parts(conn: &Connection, session_id: &str, updated_after: i64) -> rusqlite::Result<Vec<PartRow>> {
    let mut stmt = conn.prepare_cached(
        "SELECT message_id, ordinal, type, time_created, time_updated, data FROM session_part
         WHERE session_id = ?1 AND time_updated >= ?2 ORDER BY time_updated",
    )?;
    let rows = stmt.query_map(params![session_id, updated_after], |r| {
        Ok(PartRow { message_id: r.get(0)?, ordinal: r.get(1)?, kind: r.get(2)?, time_created: r.get(3)?, time_updated: r.get(4)?, data: r.get(5)? })
    })?;
    Ok(rows.filter_map(skip_bad).collect())
}

/// One row that cannot be read (a value of the wrong type) is skipped, not fatal for the whole read.
fn skip_bad<T>(row: rusqlite::Result<T>) -> Option<T> {
    row.map_err(|e| tracing::debug!(error = %e, "skipping an OpenCode row that cannot be read")).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uri_escapes_spaces_and_uri_characters() {
        assert_eq!(uri(Path::new(r"C:\Users\Jo Doe\a#1%\opencode.db")), "file:///C:/Users/Jo%20Doe/a%231%25/opencode.db?mode=ro");
        assert_eq!(uri(Path::new("/home/u/opencode.db")), "file:///home/u/opencode.db?mode=ro");
    }
}
