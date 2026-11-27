import type { AgentEvent, AgentView } from "../types/agent";

export function view(key: string, extra: Partial<AgentView> = {}): AgentView {
  return {
    key,
    harness: "claude_code",
    sessionId: "s1",
    agentId: key,
    parentKey: null,
    depth: 0,
    name: key,
    title: null,
    agentType: null,
    model: null,
    workspace: null,
    state: "idle",
    evidence: "observed",
    toolName: null,
    target: null,
    color: 0,
    startedAtMs: 0,
    updatedAtMs: 0,
    ...extra,
  };
}

export function event(tsMs: number, extra: Partial<AgentEvent> = {}): AgentEvent {
  return {
    id: `e${tsMs}`,
    dedupeKey: `k${tsMs}`,
    harness: "claude_code",
    model: null,
    workspace: null,
    sessionId: "s1",
    agentId: "main",
    parentAgentId: null,
    agentName: null,
    agentType: null,
    kind: "tool_started",
    state: "reading",
    status: "started",
    toolName: "Read",
    target: null,
    tsMs,
    source: "transcript",
    evidence: "observed",
    ...extra,
  };
}
