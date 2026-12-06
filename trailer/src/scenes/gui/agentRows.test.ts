import assert from "node:assert/strict";
import {test} from "node:test";
import type {AgentScript} from "../../office/sim.ts";
import {activityRows, agentRows} from "./agentRows.ts";

const cast: AgentScript[] = [
  {key: "lead-0", color: 0, model: "claude-opus-5-5", harness: "claude_code", states: [{at: -20, state: "discovered"}, {at: -18, state: "coding"}, {at: 10, state: "idle"}]},
  {key: "lead-1", color: 1, model: "gpt-5.5-codex", harness: "codex", states: [{at: -10, state: "discovered"}, {at: 5, state: "executing"}], leaveAt: 30},
  {key: "helper-0", color: 2, parentKey: "lead-0", agentType: "Explore", states: [{at: 3, state: "researching"}, {at: 20, state: "completed"}]},
];

test("the Agents panel lists each lead with its sub-agents under it, once they show up", () => {
  assert.deepEqual(agentRows(cast, 0).map((row) => [row.name, row.depth, row.brand, row.state]), [
    ["Atlas", 0, "claude", "coding"],
    ["Nova", 0, "codex", "discovered"],
  ]);
  const later = agentRows(cast, 30);
  assert.deepEqual(later.map((row) => [row.key, row.depth, row.harness, row.state]), [
    ["lead-0", 0, "claude_code", "idle"],
    ["helper-0", 1, "claude_code", "completed"],
    ["lead-1", 0, "codex", "disconnected"],
  ]);
});

test("the Activity feed reports every change as the app's event, newest first", () => {
  assert.deepEqual(activityRows(cast, 30, "agentopia").map((row) => [row.at, row.name, row.label, row.detail]), [
    [30, "Nova", "Ended", ""],
    [20, "Orion", "Helper finished", "Explore"],
    [10, "Atlas", "Reply finished", ""],
    [5, "Nova", "Running commands", "Bash · cargo check"],
    [3, "Orion", "Helper started", "Explore"],
    [-10, "Nova", "Started", "agentopia"],
    [-18, "Atlas", "Writing code", "Edit · src/office/doors.ts"],
    [-20, "Atlas", "Started", "agentopia"],
  ]);
  assert.equal(activityRows(cast, 4, "agentopia")[0].label, "Helper started");
});
