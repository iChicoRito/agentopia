import { describe, expect, test } from "vitest";
import { event } from "../test/fixtures";
import type { AgentState, EventKind } from "../types/agent";
import { EVIDENCE_LABELS, eventAgentKey, eventDetail, eventLabel, formatAgo, formatTime, stateLabel, stateTone } from "./labels";

describe("labels", () => {
  test("state labels are plain words that keep the meaning", () => {
    expect(stateLabel("permission_required")).toBe("Needs your approval");
    expect(stateLabel("coding")).toBe("Writing code");
    expect(stateLabel("executing")).toBe("Running commands");
    expect(stateLabel("processing")).toBe("Thinking");
    expect(stateLabel("disconnected")).toBe("Left");
  });

  test("every state and event kind has a plain label without machine words", () => {
    const states: AgentState[] = ["discovered", "idle", "processing", "planning", "architecting", "researching", "reading", "coding", "refactoring", "executing", "testing", "debugging", "reviewing", "delegating", "collaborating", "waiting", "permission_required", "error", "completed", "disconnected"];
    const kinds: EventKind[] = ["session_started", "session_ended", "prompt_submitted", "tool_started", "tool_finished", "tool_failed", "permission_requested", "subagent_started", "subagent_finished", "turn_completed", "waiting", "mode_changed", "status_changed", "agent_renamed"];
    const labels = [...states.map(stateLabel), ...kinds.map((kind) => eventLabel(event(1, { kind, state: "planning" })))];
    for (const l of labels) {
      expect(l.length, l).toBeGreaterThan(0);
      expect(l, l).not.toMatch(/harness|subagent|inferred|observed|hook|passive|_/i);
    }
  });

  test("states that need the user stand apart from work, thinking and rest", () => {
    expect(stateTone("permission_required")).toBe("attention");
    expect(stateTone("error")).toBe("error");
    expect(stateTone("coding")).toBe("working");
    expect(stateTone("processing")).toBe("thinking");
    expect(stateTone("idle")).toBe("waiting");
    expect(stateTone("completed")).toBe("done");
    expect(stateTone("disconnected")).toBe("gone");
  });

  test("labels both kinds of evidence explicitly", () => {
    expect(EVIDENCE_LABELS).toEqual({ observed: "Observed", inferred: "Inferred" });
  });

  test("event labels describe what happened", () => {
    expect(eventLabel(event(1, { kind: "tool_started", state: "testing" }))).toBe("Running tests");
    expect(eventLabel(event(1, { kind: "tool_failed" }))).toBe("Failed");
    expect(eventLabel(event(1, { kind: "mode_changed", state: "planning" }))).toBe("Planning mode on");
    expect(eventLabel(event(1, { kind: "mode_changed", state: null }))).toBe("Planning mode off");
    expect(eventLabel(event(1, { kind: "subagent_started" }))).toBe("Helper started");
    expect(eventLabel(event(1, { kind: "prompt_submitted" }))).toBe("New request");
    expect(eventLabel(event(1, { kind: "turn_completed" }))).toBe("Reply finished");
  });

  test("event detail joins action and details, never a harness's own agent names", () => {
    expect(eventDetail(event(1, { toolName: "Read", target: "src/a.ts" }))).toBe("Read · src/a.ts");
    expect(eventDetail(event(1, { kind: "agent_renamed", toolName: null, agentName: "Fix login" }))).toBe("");
    expect(eventDetail(event(1, { kind: "subagent_started", toolName: null, agentName: "Explore: find auth" }))).toBe("");
    expect(eventDetail(event(1, { toolName: null, target: null }))).toBe("");
  });

  test("event agent key matches the view key format", () => {
    expect(eventAgentKey(event(1, { agentId: "a7" }))).toBe("claude_code:s1:a7");
  });

  test("time is local hh:mm:ss", () => {
    expect(formatTime(new Date(2026, 10, 24, 9, 5, 7).getTime())).toBe("09:05:07");
  });

  test("formatAgo picks the unit", () => {
    const now = 1_000_000_000;
    expect(formatAgo(now - 2_000, now)).toBe("just now");
    expect(formatAgo(now + 5_000, now)).toBe("just now");
    expect(formatAgo(now - 42_000, now)).toBe("42 s ago");
    expect(formatAgo(now - 5 * 60_000, now)).toBe("5 min ago");
    expect(formatAgo(now - 3 * 3_600_000, now)).toBe("3 h ago");
    expect(formatAgo(now - 86_400_000, now)).toBe("1 day ago");
    expect(formatAgo(now - 2 * 86_400_000, now)).toBe("2 days ago");
  });
});
