import { describe, expect, it } from "vitest";
import type { AgentState, AgentView } from "../types/agent";
import { CharacterController, DWELL_MS } from "./characters/controller";
import { Reservations } from "./characters/reservations";
import { BUILTIN_MAP } from "./layout";

const view = (key: string, state: AgentState): AgentView =>
  ({ key, harness: "claude_code", sessionId: "s", agentId: key, parentKey: null, depth: 0, name: key, agentType: null, model: null, workspace: null, state, evidence: "observed", toolName: null, target: null, color: 0, startedAtMs: 0, updatedAtMs: 0 }) as AgentView;

describe("the real 40x26 office", () => {
  it("seats 30 coding agents at 30 desks", () => {
    const res = new Reservations(BUILTIN_MAP);
    const cs = Array.from({ length: 30 }, (_, i) => new CharacterController(`agent-${i}`, BUILTIN_MAP, res));
    cs.forEach((c) => c.setView(view(c.key, "coding"), 0));
    for (let t = 0; t < 30000; t += 16) cs.forEach((c) => c.update(16, t + 16));
    const rooms = cs.map((c) => BUILTIN_MAP.areaAt(Math.floor(c.x), Math.floor(c.y)));
    expect(rooms.every((r) => r === "engineering")).toBe(true);
    expect(cs.filter((c) => c.seated)).toHaveLength(30);
    expect(cs.every((c) => c.screen === "code")).toBe(true);
    // one agent per tile
    expect(new Set(cs.map((c) => `${Math.floor(c.x)},${Math.floor(c.y)}`)).size).toBe(30);
  });

  it("sends planning, architecting, testing and reviewing agents to their own rooms", () => {
    const res = new Reservations(BUILTIN_MAP);
    const cases: [AgentState, string][] = [["planning", "planning"], ["architecting", "architecture"], ["testing", "testing"], ["reviewing", "review"]];
    const cs = cases.map(([state, room], i) => {
      const c = new CharacterController(`t-${i}`, BUILTIN_MAP, res);
      c.setView(view(`t-${i}`, state), 0);
      return { c, room };
    });
    for (let t = 0; t < 30000; t += 16) cs.forEach(({ c }) => c.update(16, t + 16));
    for (const { c, room } of cs) expect(BUILTIN_MAP.areaAt(Math.floor(c.x), Math.floor(c.y)), c.key).toBe(room);
  });

  it("rests 30 idle agents across the Lounge and the Break room without walking on finish", () => {
    const res = new Reservations(BUILTIN_MAP);
    const cs = Array.from({ length: 30 }, (_, i) => new CharacterController(`rest-${i}`, BUILTIN_MAP, res));
    cs.forEach((c) => c.setView(view(c.key, "idle"), 0));
    let t = 0;
    for (; t < 40000; t += 16) cs.forEach((c) => c.update(16, t + 16));
    const rooms = cs.map((c) => BUILTIN_MAP.areaAt(Math.floor(c.x), Math.floor(c.y)));
    expect(rooms.filter((r) => r === "lounge").length).toBeGreaterThan(5);
    expect(rooms.filter((r) => r === "break").length).toBeGreaterThan(5);
    // finishing does not move anyone
    const before = cs.map((c) => [c.x, c.y]);
    cs.forEach((c) => c.setView(view(c.key, "completed"), t));
    for (const c of cs) for (let i = 0; i < 200; i++) c.update(16, (t += 16));
    expect(cs.map((c) => [c.x, c.y])).toEqual(before);
  });

  it("every department has a reachable point and the longest walk is under 20 s", () => {
    for (const [id] of BUILTIN_MAP.areas) expect(BUILTIN_MAP.interactions.some((p) => p.area === id), id).toBe(true);
    const res = new Reservations(BUILTIN_MAP);
    const c = new CharacterController("walk", BUILTIN_MAP, res);
    c.setView(view("walk", "coding"), 0);
    let t = DWELL_MS;
    for (; t < 40000 && !c.seated; t += 16) c.update(16, t + 16);
    expect(c.seated).toBe(true);
    expect(t).toBeLessThan(20000);
  });
});
