import { expect, test } from "vitest";
import { characterFor } from "./office/characters/identity";
import { replayFrame } from "./replay";

const STATES = new Set(["discovered", "idle", "processing", "planning", "architecting", "researching", "reading", "coding", "refactoring", "executing", "testing", "debugging", "reviewing", "delegating", "collaborating", "waiting", "permission_required", "error", "completed", "disconnected"]);

test("stress replay has 30 agents with valid states and stable colours", () => {
  const a = replayFrame("stress", 0);
  const b = replayFrame("stress", 40_000);
  expect(a).toHaveLength(30);
  expect(new Set(a.map((v) => v.key)).size).toBe(30);
  for (const v of [...a, ...b]) expect(STATES.has(v.state), v.state).toBe(true);
  expect(b.map((v) => v.color)).toEqual(a.map((v) => v.color));
  expect(b.some((v, i) => v.state !== a[i].state)).toBe(true); // states change over time
});

test("demo replay walks one session through its states, with a subagent while delegating", () => {
  const seen = new Set<string>();
  let sub = false;
  for (let t = 0; t < 120_000; t += 1000) {
    const f = replayFrame("demo", t);
    seen.add(f[0].state);
    if (f.some((v) => v.parentKey === f[0].key)) sub = true;
  }
  for (const s of ["discovered", "planning", "reading", "coding", "testing", "delegating", "permission_required", "completed", "idle"]) expect(seen.has(s), s).toBe(true);
  expect(sub).toBe(true);
});

test("replay agents are labelled as replay", () => {
  for (const v of replayFrame("demo", 0)) expect(v.name.startsWith("REPLAY")).toBe(true);
});

test("the demo shows every character and helpers handing work back and forth", () => {
  const characters = new Set<string>();
  const parents = new Set<string>();
  const states = new Set<string>();
  for (let t = 0; t < 100_000; t += 500)
    for (const v of replayFrame("demo", t)) {
      characters.add(characterFor(v.model, v.harness));
      if (v.parentKey) parents.add(v.parentKey);
      states.add(v.state);
    }
  expect([...characters].sort()).toEqual(["claude", "codex", "deepseek", "gemini", "robot"]);
  expect(parents.size).toBe(2);
  for (const s of ["collaborating", "waiting", "researching", "executing", "error", "processing"]) expect(states.has(s), s).toBe(true);
});

test("stress replay mixes every character", () => {
  expect(new Set(replayFrame("stress", 5000).map((v) => characterFor(v.model, v.harness))).size).toBe(5);
});
