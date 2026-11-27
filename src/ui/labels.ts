import type { AgentEvent, AgentState, EventKind, Evidence } from "../types/agent";

/** Plain words for the 20 states (prompt-02); the stored values do not change. docs/glossary.md lists every pair. */
const STATE_LABELS: Record<AgentState, string> = {
  discovered: "Arriving",
  idle: "Idle",
  processing: "Thinking",
  planning: "Planning",
  architecting: "Designing",
  researching: "Researching",
  reading: "Reading files",
  coding: "Writing code",
  refactoring: "Restructuring code",
  executing: "Running commands",
  testing: "Running tests",
  debugging: "Fixing a problem",
  reviewing: "Reviewing changes",
  delegating: "Handing off work",
  collaborating: "Messaging an agent",
  waiting: "Waiting",
  permission_required: "Needs your approval",
  error: "Hit an error",
  completed: "Done",
  disconnected: "Left",
};

export const stateLabel = (state: AgentState): string => STATE_LABELS[state];

/** The colour family a state shows in: one hue per kind of activity, so a list reads at a glance. */
export type StateTone = "working" | "thinking" | "waiting" | "attention" | "error" | "done" | "gone";

const STATE_TONES: Record<AgentState, StateTone> = {
  discovered: "waiting",
  idle: "waiting",
  waiting: "waiting",
  processing: "thinking",
  planning: "thinking",
  architecting: "thinking",
  researching: "thinking",
  reading: "working",
  coding: "working",
  refactoring: "working",
  executing: "working",
  testing: "working",
  debugging: "working",
  reviewing: "working",
  delegating: "working",
  collaborating: "working",
  permission_required: "attention",
  error: "error",
  completed: "done",
  disconnected: "gone",
};

export const stateTone = (state: AgentState): StateTone => STATE_TONES[state];

/** Text colour class per tone (index.css status tokens). */
export const TONE_TEXT: Record<StateTone, string> = {
  working: "text-info",
  thinking: "text-working",
  waiting: "text-muted-foreground",
  attention: "text-attention",
  error: "text-negative",
  done: "text-positive",
  gone: "text-muted-foreground",
};

/** How sure a state is: the app reported it, or Agentopia estimated it from timing and patterns. */
export const EVIDENCE_LABELS: Record<Evidence, string> = { observed: "Observed", inferred: "Inferred" };

const KIND_LABELS: Partial<Record<EventKind, string>> = {
  session_started: "Started",
  session_ended: "Ended",
  prompt_submitted: "New request",
  tool_finished: "Finished",
  tool_failed: "Failed",
  permission_requested: "Asked for approval",
  subagent_started: "Helper started",
  subagent_finished: "Helper finished",
  turn_completed: "Reply finished",
  waiting: "Waiting",
  status_changed: "Status updated",
  agent_renamed: "Task renamed",
};

export function eventLabel(ev: AgentEvent): string {
  if (ev.kind === "tool_started") return stateLabel(ev.state ?? "processing");
  if (ev.kind === "mode_changed") return ev.state === "planning" ? "Planning mode on" : "Planning mode off";
  return KIND_LABELS[ev.kind] ?? "Update";
}

/** The action and its details. A harness's own names for agents never show here: agents go by their codenames. */
export function eventDetail(ev: AgentEvent): string {
  if (ev.kind === "agent_renamed" || ev.kind === "subagent_started") return "";
  return [ev.toolName, ev.target].filter(Boolean).join(" · ");
}

/** Same format as AgentView.key: `harness:session:agent`. */
export function eventAgentKey(ev: AgentEvent): string {
  return `${ev.harness}:${ev.sessionId}:${ev.agentId}`;
}

/** How long ago, in the largest whole unit: "just now", "42 s ago", "5 min ago", "3 h ago", "2 days ago". */
export function formatAgo(ms: number, now: number): string {
  const s = Math.floor((now - ms) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  const days = Math.floor(s / 86_400);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

export function formatTime(ms: number): string {
  const d = new Date(ms);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
}

/** Last folder name of a Windows or POSIX path ("" for none). */
export const folderName = (path: string | null): string => (path ? (path.split(/[\\/]/).filter(Boolean).pop() ?? path) : "");
