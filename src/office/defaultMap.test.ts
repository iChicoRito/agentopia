import { describe, expect, it } from "vitest";
import type { AgentState, AgentView } from "../types/agent";
import { CharacterController, DWELL_MS } from "./characters/controller";
import { Reservations } from "./characters/reservations";
import { DEFAULT_MAP, validateLayout } from "./layout";

const view = (key: string, state: AgentState): AgentView =>
  ({ key, harness: "claude_code", sessionId: "s", agentId: key, parentKey: null, depth: 0, name: key, agentType: null, model: null, workspace: null, state, evidence: "observed", toolName: null, target: null, color: 0, startedAtMs: 0, updatedAtMs: 0 }) as AgentView;

const run = (cs: CharacterController[], ms: number) => {
  for (let t = 0; t < ms; t += 16) cs.forEach((c) => c.update(16, t + 16));
};

describe("the Default 20x20 office", () => {
  it("is a valid square layout", () => {
    expect([DEFAULT_MAP.width, DEFAULT_MAP.height]).toEqual([20, 20]);
    expect(validateLayout(DEFAULT_MAP)).toEqual([]);
  });

  it("seats 18 coding agents at 18 desks, each at a screen", () => {
    const res = new Reservations(DEFAULT_MAP);
    const cs = Array.from({ length: 18 }, (_, i) => new CharacterController(`agent-${i}`, DEFAULT_MAP, res));
    cs.forEach((c) => c.setView(view(c.key, "coding"), 0));
    run(cs, 30000);
    expect(cs.every((c) => DEFAULT_MAP.areaAt(Math.floor(c.x), Math.floor(c.y)) === "engineering")).toBe(true);
    expect(cs.filter((c) => c.seated)).toHaveLength(18);
    expect(cs.every((c) => c.screen === "code")).toBe(true);
    expect(new Set(cs.map((c) => `${Math.floor(c.x)},${Math.floor(c.y)}`)).size).toBe(18);
  });

  it("sends planning, architecting, testing and reviewing agents to their own rooms", () => {
    const res = new Reservations(DEFAULT_MAP);
    const cases: [AgentState, string][] = [["planning", "planning"], ["architecting", "architecture"], ["testing", "testing"], ["reviewing", "review"]];
    const cs = cases.map(([state], i) => {
      const c = new CharacterController(`t-${i}`, DEFAULT_MAP, res);
      c.setView(view(`t-${i}`, state), 0);
      return c;
    });
    run(cs, 30000);
    cs.forEach((c, i) => expect(DEFAULT_MAP.areaAt(Math.floor(c.x), Math.floor(c.y)), c.key).toBe(cases[i][1]));
  });

  it("rests 8 idle agents in the Lounge, all seated", () => {
    const res = new Reservations(DEFAULT_MAP);
    const cs = Array.from({ length: 8 }, (_, i) => new CharacterController(`rest-${i}`, DEFAULT_MAP, res));
    cs.forEach((c) => c.setView(view(c.key, "idle"), 0));
    run(cs, 40000);
    expect(cs.every((c) => DEFAULT_MAP.areaAt(Math.floor(c.x), Math.floor(c.y)) === "lounge")).toBe(true);
    expect(cs.filter((c) => c.seated)).toHaveLength(8);
  });

  it("walks from the door to a desk in under 20 s", () => {
    const c = new CharacterController("walk", DEFAULT_MAP, new Reservations(DEFAULT_MAP));
    c.setView(view("walk", "coding"), 0);
    let t = DWELL_MS;
    for (; t < 40000 && !c.seated; t += 16) c.update(16, t + 16);
    expect(c.seated).toBe(true);
    expect(t).toBeLessThan(20000);
  });
});
