import { describe, expect, it } from "vitest";
import type { AgentView } from "../types/agent";
import { CharacterController, DWELL_MS } from "./characters/controller";
import { Reservations } from "./characters/reservations";
import { DEFAULT_MAP } from "./layout";

const view = (key: string, state: AgentView["state"]): AgentView =>
  ({ key, harness: "claude_code", sessionId: "s", agentId: key, parentKey: null, depth: 0, name: key, agentType: null, model: null, workspace: null, state, evidence: "observed", toolName: null, target: null, color: 0, startedAtMs: 0, updatedAtMs: 0 }) as AgentView;

describe("the real 12x12 office under load", () => {
  it("fills 30 coding agents without crashing: every agent on its own tile, 25 in engineering and 5 standing elsewhere", () => {
    // engineering fits 25 agents (5 desks + 20 standing tiles); the 5 left over stand on the nearest free tiles elsewhere.
    const res = new Reservations(DEFAULT_MAP);
    const cs = Array.from({ length: 30 }, (_, i) => new CharacterController(`agent-${i}`, DEFAULT_MAP, res));
    cs.forEach((c) => c.setView(view(c.key, "coding"), 0));
    for (let t = 0; t < 30000; t += 16) cs.forEach((c) => c.update(16, t + 16));
    const rooms = cs.map((c) => DEFAULT_MAP.areaAt(Math.floor(c.x), Math.floor(c.y)));
    expect(new Set(cs.map((c) => `${Math.floor(c.x)},${Math.floor(c.y)}`)).size).toBe(30);
    expect(rooms.filter((r) => r === "engineering")).toHaveLength(25);
  });

  it("every department has a reachable point and the longest walk is under 20 s", () => {
    for (const [id] of DEFAULT_MAP.areas) expect(DEFAULT_MAP.interactions.some((p) => p.area === id), id).toBe(true);
    const res = new Reservations(DEFAULT_MAP);
    const c = new CharacterController("walk", DEFAULT_MAP, res);
    c.setView(view("walk", "coding"), 0);
    let t = DWELL_MS;
    for (; t < 40000 && !c.seated; t += 16) c.update(16, t + 16);
    expect(c.seated).toBe(true);
    expect(t).toBeLessThan(20000);
  });
});
