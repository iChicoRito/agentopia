import { describe, expect, test } from "vitest";
import { plan } from "./soak.ts";

const KINDS = ["session_started", "prompt_submitted", "tool_started", "tool_finished", "turn_completed", "subagent_started", "subagent_finished", "session_ended"];
const STATES = ["reading", "coding", "executing", "researching", "testing", "planning"];
const events = plan({ seed: 7, sessions: 6, subagents: 4, minutes: 10 });

describe("soak plan", () => {
  test("peak live agents is sessions × (1 + subagents)", () => {
    const live = new Set<string>();
    let peak = 0;
    for (const { payload: p } of events) {
      const key = `${p.session}:${p.agent ?? "main"}`;
      if (p.kind === "session_started" || p.kind === "subagent_started") live.add(key);
      if (p.kind === "session_ended" || p.kind === "subagent_finished") live.delete(key);
      peak = Math.max(peak, live.size);
    }
    expect(peak).toBe(6 * (1 + 4));
    expect(live.size, "everything ends").toBe(0);
  });

  test("every payload has a valid kind and state", () => {
    expect(events.length, "30 agents changing state every few seconds for 10 min").toBeGreaterThan(1_000);
    for (const { payload: p } of events) {
      expect(KINDS).toContain(p.kind);
      if (p.state !== undefined) expect(STATES).toContain(p.state);
      expect(p.tool).toBe("soak");
      expect(p.evidence).toBe("inferred");
      if (p.name !== undefined) expect(p.name.startsWith("SOAK")).toBe(true);
    }
  });

  test("every subagent that starts finishes", () => {
    const started = events.filter((e) => e.payload.kind === "subagent_started").map((e) => `${e.payload.session}:${e.payload.agent}`);
    const finished = events.filter((e) => e.payload.kind === "subagent_finished").map((e) => `${e.payload.session}:${e.payload.agent}`);
    expect(started.length).toBeGreaterThan(24);
    expect([...finished].sort()).toEqual([...started].sort());
  });

  test("ids are unique", () => {
    const ids = events.map((e) => e.payload.id);
    expect(ids.length).toBeGreaterThan(1_000);
    expect(new Set(ids).size).toBe(ids.length);
    expect(events.every((e, i) => i === 0 || events[i - 1].atMs <= e.atMs), "in time order").toBe(true);
  });
});
