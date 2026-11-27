// Mirror of src-tauri/src/events/model.rs. Keep in sync by hand.
// Rust serializes fields in camelCase, enums in snake_case, Option<T> as null.

export type Harness = "claude_code" | "codex" | "open_code" | "gemini_cli" | "generic";

export type AgentState =
  | "discovered"
  | "idle"
  | "processing"
  | "planning"
  | "architecting"
  | "researching"
  | "reading"
  | "coding"
  | "refactoring"
  | "executing"
  | "testing"
  | "debugging"
  | "reviewing"
  | "delegating"
  | "collaborating"
  | "waiting"
  | "permission_required"
  | "error"
  | "completed"
  | "disconnected";

export type EventKind =
  | "session_started"
  | "session_ended"
  | "prompt_submitted"
  | "tool_started"
  | "tool_finished"
  | "tool_failed"
  | "permission_requested"
  | "subagent_started"
  | "subagent_finished"
  | "turn_completed"
  | "waiting"
  | "mode_changed"
  | "status_changed"
  | "agent_renamed";

export type ActivityStatus = "started" | "succeeded" | "failed" | "pending";
export type EventSource = "hook" | "transcript" | "session_file" | "process" | "database" | "plugin";
export type Evidence = "observed" | "inferred";

export interface AgentEvent {
  id: string;
  dedupeKey: string;
  harness: Harness;
  model: string | null;
  workspace: string | null;
  sessionId: string;
  agentId: string;
  parentAgentId: string | null;
  agentName: string | null;
  agentType: string | null;
  kind: EventKind;
  state: AgentState | null;
  status: ActivityStatus | null;
  toolName: string | null;
  target: string | null;
  tsMs: number;
  source: EventSource;
  evidence: Evidence;
}

export interface AgentView {
  key: string;
  harness: Harness;
  sessionId: string;
  agentId: string;
  parentKey: string | null;
  depth: number;
  /** Codename (prompt-02): random from the approved 50, kept for the whole session. */
  name: string;
  /** The harness's own name (chat title, helper task, folder): shown only as "Working on" and in History. */
  title: string | null;
  agentType: string | null;
  model: string | null;
  workspace: string | null;
  state: AgentState;
  evidence: Evidence;
  toolName: string | null;
  target: string | null;
  /** Palette index 0-15. */
  color: number;
  startedAtMs: number;
  updatedAtMs: number;
}
