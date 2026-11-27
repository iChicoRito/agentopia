//! Codex hook payloads (delivered by the relay over the pipe) into what the adapter acts on.
//! Field names as captured from Codex 0.172 (plan Ground truth). Never keeps the prompt, the
//! tool output (`tool_response`), the reply (`last_assistant_message`) or a tool's description.

use std::path::PathBuf;

use serde_json::Value;

#[derive(Debug, Clone, PartialEq)]
pub enum HookKind {
    SessionStart,
    SessionEnd,
    PreTool { id: String, tool: String },
    PostTool { id: String, tool: String },
    /// Codex sends no tool id with a permission prompt.
    Permission { tool: String },
    SubagentStart,
    SubagentStop,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Hook {
    pub kind: HookKind,
    pub session_id: String,
    /// Set inside a subagent, and on SubagentStart/SubagentStop (the subagent they name).
    pub agent_id: Option<String>,
    pub agent_type: Option<String>,
    pub turn_id: Option<String>,
    /// The rollout of the thread that fired the hook.
    pub transcript_path: Option<PathBuf>,
    /// SubagentStop: the subagent's own rollout.
    pub agent_transcript_path: Option<PathBuf>,
    pub cwd: Option<String>,
    pub model: Option<String>,
    /// The tool's input, to classify the call (only its target survives, redacted).
    pub tool_input: Value,
}

/// Ids and names longer than this, or with control characters, make the message untrusted.
const MAX_ID_CHARS: usize = 128;
const MAX_PATH_CHARS: usize = 1024;

/// A hook the adapter acts on, or None (unknown event, a compaction restart, or ids that are
/// missing, too long, or hold control characters).
pub fn parse_hook(payload: &Value) -> Option<Hook> {
    let session_id = id(payload, "session_id")?;
    let tool = || id(payload, "tool_name").map(drop_namespace);
    let kind = match payload.get("hook_event_name")?.as_str()? {
        // a compaction restarts the same session
        "SessionStart" if payload.get("source").and_then(Value::as_str) == Some("compact") => return None,
        "SessionStart" => HookKind::SessionStart,
        "SessionEnd" => HookKind::SessionEnd,
        "PreToolUse" => HookKind::PreTool { id: id(payload, "tool_use_id")?, tool: tool()? },
        "PostToolUse" => HookKind::PostTool { id: id(payload, "tool_use_id")?, tool: tool()? },
        "PermissionRequest" => HookKind::Permission { tool: tool()? },
        "SubagentStart" => HookKind::SubagentStart,
        "SubagentStop" => HookKind::SubagentStop,
        _ => return None,
    };
    let agent_id = optional_id(payload, "agent_id")?;
    if matches!(kind, HookKind::SubagentStart | HookKind::SubagentStop) && agent_id.is_none() {
        return None;
    }
    Some(Hook {
        kind,
        session_id,
        agent_id,
        agent_type: text(payload, "agent_type", MAX_ID_CHARS),
        turn_id: optional_id(payload, "turn_id")?,
        transcript_path: text(payload, "transcript_path", MAX_PATH_CHARS).map(PathBuf::from),
        agent_transcript_path: text(payload, "agent_transcript_path", MAX_PATH_CHARS).map(PathBuf::from),
        cwd: text(payload, "cwd", MAX_PATH_CHARS),
        model: text(payload, "model", MAX_ID_CHARS),
        tool_input: payload.get("tool_input").cloned().unwrap_or(Value::Null),
    })
}

/// Hooks run a namespaced tool's namespace and name together ("collaborationspawn_agent", seen
/// live); rollouts and the classifier use the name alone.
fn drop_namespace(tool: String) -> String {
    match tool.strip_prefix("collaboration") {
        Some(name) if !name.is_empty() => name.to_string(),
        _ => tool,
    }
}

/// A required id: a non-empty string, short, with no control characters.
fn id(v: &Value, key: &str) -> Option<String> {
    text(v, key, MAX_ID_CHARS).filter(|s| !s.is_empty())
}

/// Some(None) when absent, Some(Some(id)) when valid, None when present but not a valid id.
fn optional_id(v: &Value, key: &str) -> Option<Option<String>> {
    match v.get(key) {
        None | Some(Value::Null) => Some(None),
        Some(_) => id(v, key).map(Some),
    }
}

fn text(v: &Value, key: &str, max_chars: usize) -> Option<String> {
    let s = v.get(key)?.as_str()?;
    (s.chars().count() <= max_chars && !s.chars().any(char::is_control)).then(|| s.to_string())
}
