//! `<config>/sessions/<pid>.json`: Claude Code's live registry, present only while the process runs.

use serde_json::Value;

#[derive(Debug, Clone, PartialEq)]
pub struct LiveSession {
    pub pid: u32,
    pub session_id: String,
    pub cwd: Option<String>,
    pub name: Option<String>,
    /// e.g. "busy"; other values are kept but not interpreted.
    pub status: Option<String>,
    pub status_updated_ms: Option<i64>,
    /// Why a "waiting" session waits, e.g. "permission prompt" or "dialog open".
    pub waiting_for: Option<String>,
    pub version: Option<String>,
    pub started_at_ms: Option<i64>,
    /// Process creation time, converted from Windows FILETIME; guards against reused PIDs.
    pub proc_start_unix_s: Option<i64>,
}

/// Seconds between 1601-01-01 (FILETIME epoch) and 1970-01-01.
const FILETIME_TO_UNIX_S: i64 = 11_644_473_600;

/// FILETIME of 1970-01-01; smaller procStart values are not FILETIMEs (other platforms).
const FILETIME_UNIX_EPOCH: i64 = FILETIME_TO_UNIX_S * 10_000_000;

pub fn parse_session_file(json: &str) -> Option<LiveSession> {
    let v: Value = serde_json::from_str(json).ok()?;
    let pid = u32::try_from(v.get("pid")?.as_u64()?).ok()?;
    let session_id = v.get("sessionId")?.as_str()?.to_string();
    let text = |k: &str| v.get(k).and_then(Value::as_str).filter(|s| !s.is_empty()).map(str::to_owned);
    let proc_start_unix_s = v
        .get("procStart")
        .and_then(|p| p.as_str().and_then(|s| s.parse::<i64>().ok()).or_else(|| p.as_i64()))
        .filter(|ft| *ft > FILETIME_UNIX_EPOCH)
        .map(|ft| ft / 10_000_000 - FILETIME_TO_UNIX_S);
    Some(LiveSession {
        pid,
        session_id,
        cwd: text("cwd"),
        name: text("name"),
        status: text("status"),
        status_updated_ms: v.get("statusUpdatedAt").and_then(Value::as_i64),
        waiting_for: text("waitingFor"),
        version: text("version"),
        started_at_ms: v.get("startedAt").and_then(Value::as_i64),
        proc_start_unix_s,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn session_file_parses_fields() {
        let s = parse_session_file(include_str!("../../../tests/fixtures/claude/session-file.json")).unwrap();
        assert_eq!(s.pid, 4242);
        assert_eq!(s.session_id, "11111111-2222-3333-4444-555555555555");
        assert_eq!(s.cwd.as_deref(), Some(r"D:\Work\demo-app"));
        assert_eq!(s.name.as_deref(), Some("demo-app-1"));
        assert_eq!(s.status.as_deref(), Some("busy"));
        assert_eq!(s.version.as_deref(), Some("2.1.330"));
        assert_eq!(s.started_at_ms, Some(1_795_491_071_238));
        assert_eq!(s.proc_start_unix_s, Some(1_795_491_043));
        assert_eq!(s.status_updated_ms, Some(1_795_492_219_264));
    }

    #[test]
    fn session_file_reads_waiting_reason() {
        let waiting = r#"{"pid":7,"sessionId":"x","status":"waiting","waitingFor":"permission prompt"}"#;
        let s = parse_session_file(waiting).unwrap();
        assert_eq!((s.status.as_deref(), s.waiting_for.as_deref()), (Some("waiting"), Some("permission prompt")));
        assert_eq!(parse_session_file(r#"{"pid":7,"sessionId":"x","status":"busy"}"#).unwrap().waiting_for, None);
    }

    #[test]
    fn session_file_needs_pid_and_session_id() {
        assert_eq!(parse_session_file(r#"{"pid": 1}"#), None);
        assert_eq!(parse_session_file(r#"{"sessionId": "x"}"#), None);
        assert_eq!(parse_session_file("not json"), None);
        let minimal = parse_session_file(r#"{"pid": 7, "sessionId": "x"}"#).unwrap();
        assert_eq!((minimal.pid, minimal.proc_start_unix_s), (7, None));
    }
}
