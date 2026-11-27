//! The one event and view format every harness adapter produces and the UI consumes.
//! Mirrored by hand in `src/types/agent.ts`.

use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Harness {
    ClaudeCode,
    Codex,
    OpenCode,
    GeminiCli,
    /// Any other tool: unified events from the pipe, or presence from a user's process signature.
    Generic,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EventKind {
    SessionStarted,
    SessionEnded,
    PromptSubmitted,
    ToolStarted,
    ToolFinished,
    ToolFailed,
    PermissionRequested,
    SubagentStarted,
    SubagentFinished,
    TurnCompleted,
    Waiting,
    ModeChanged,
    StatusChanged,
    AgentRenamed,
}

/// The spec's 20 lifecycle and activity states.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AgentState {
    Discovered,
    Idle,
    Processing,
    Planning,
    Architecting,
    Researching,
    Reading,
    Coding,
    Refactoring,
    Executing,
    Testing,
    Debugging,
    Reviewing,
    Delegating,
    Collaborating,
    Waiting,
    PermissionRequired,
    Error,
    Completed,
    Disconnected,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ActivityStatus {
    Started,
    Succeeded,
    Failed,
    Pending,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EventSource {
    Hook,
    Transcript,
    SessionFile,
    Process,
    Database,
    Plugin,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Evidence {
    Observed,
    Inferred,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentEvent {
    pub id: Uuid,
    pub dedupe_key: String,
    pub harness: Harness,
    pub model: Option<String>,
    pub workspace: Option<String>,
    pub session_id: String,
    /// "main" for a session's root agent.
    pub agent_id: String,
    pub parent_agent_id: Option<String>,
    pub agent_name: Option<String>,
    /// Declared subagent type, e.g. "Explore".
    pub agent_type: Option<String>,
    pub kind: EventKind,
    pub state: Option<AgentState>,
    pub status: Option<ActivityStatus>,
    pub tool_name: Option<String>,
    pub target: Option<String>,
    pub ts_ms: i64,
    pub source: EventSource,
    pub evidence: Evidence,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentView {
    pub key: String,
    pub harness: Harness,
    pub session_id: String,
    pub agent_id: String,
    pub parent_key: Option<String>,
    pub depth: u8,
    /// The agent's codename (prompt-02): random from the approved 50, kept for its whole session.
    pub name: String,
    /// The harness's own name for it (chat title, helper task, folder); shown only as "Working on" and in History.
    pub title: Option<String>,
    pub agent_type: Option<String>,
    pub model: Option<String>,
    pub workspace: Option<String>,
    pub state: AgentState,
    pub evidence: Evidence,
    pub tool_name: Option<String>,
    pub target: Option<String>,
    /// Palette index, 0..PALETTE_SIZE.
    pub color: u8,
    pub started_at_ms: i64,
    pub updated_at_ms: i64,
}

pub const MAIN_AGENT: &str = "main";

impl Harness {
    pub fn as_str(self) -> &'static str {
        match self {
            Harness::ClaudeCode => "claude_code",
            Harness::Codex => "codex",
            Harness::OpenCode => "open_code",
            Harness::GeminiCli => "gemini_cli",
            Harness::Generic => "generic",
        }
    }

    /// The harness named by `as_str`, for names that come from outside (the hook pipe).
    pub fn parse(name: &str) -> Option<Harness> {
        [Harness::ClaudeCode, Harness::Codex, Harness::OpenCode, Harness::GeminiCli, Harness::Generic].into_iter().find(|h| h.as_str() == name)
    }

    /// The name people read (the same as the window's `HARNESS_LABELS`).
    pub fn label(self) -> &'static str {
        match self {
            Harness::ClaudeCode => "Claude Code",
            Harness::Codex => "Codex",
            Harness::OpenCode => "OpenCode",
            Harness::GeminiCli => "Gemini CLI",
            Harness::Generic => "Other tools",
        }
    }
}

/// `"{harness}:{session_id}"`, the identity of one session everywhere.
pub fn session_key(harness: Harness, session_id: &str) -> String {
    format!("{}:{session_id}", harness.as_str())
}

/// `"{harness}:{session_id}:{agent_id}"`, the identity of one agent everywhere.
pub fn agent_key(harness: Harness, session_id: &str, agent_id: &str) -> String {
    format!("{}:{session_id}:{agent_id}", harness.as_str())
}

impl AgentEvent {
    /// An observed event with every optional field empty; fill the rest with struct update syntax.
    pub fn new(
        harness: Harness,
        session_id: &str,
        agent_id: &str,
        kind: EventKind,
        ts_ms: i64,
        source: EventSource,
        dedupe_key: String,
    ) -> Self {
        AgentEvent {
            id: Uuid::now_v7(),
            dedupe_key,
            harness,
            model: None,
            workspace: None,
            session_id: session_id.to_string(),
            agent_id: agent_id.to_string(),
            parent_agent_id: None,
            agent_name: None,
            agent_type: None,
            kind,
            state: None,
            status: None,
            tool_name: None,
            target: None,
            ts_ms,
            source,
            evidence: Evidence::Observed,
        }
    }

    pub fn agent_key(&self) -> String {
        agent_key(self.harness, &self.session_id, &self.agent_id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_ipc_shape() {
        let ev = AgentEvent {
            state: Some(AgentState::PermissionRequired),
            ..AgentEvent::new(
                Harness::ClaudeCode,
                "s1",
                MAIN_AGENT,
                EventKind::ToolStarted,
                5,
                EventSource::SessionFile,
                "k".into(),
            )
        };
        let json = serde_json::to_value(&ev).unwrap();
        assert_eq!(json["sessionId"], "s1");
        assert_eq!(json["dedupeKey"], "k");
        assert_eq!(json["tsMs"], 5);
        assert_eq!(json["harness"], "claude_code");
        assert_eq!(json["kind"], "tool_started");
        assert_eq!(json["state"], "permission_required");
        assert_eq!(json["source"], "session_file");
        assert_eq!(json["evidence"], "observed");
        assert!(json["parentAgentId"].is_null());
    }

    #[test]
    fn agent_key_joins_parts() {
        assert_eq!(agent_key(Harness::OpenCode, "s1", "a7"), "open_code:s1:a7");
        assert_eq!(session_key(Harness::Codex, "s1"), "codex:s1");
        assert_eq!(Harness::GeminiCli.as_str(), "gemini_cli");
    }
}
