import { expect, test } from "vitest";
import ramps from "../assets/agent-ramps.json";
import { AGENT_COLORS, agentColor } from "./palette";

test("ui colors equal the ramp base colors", () => {
  expect(AGENT_COLORS).toEqual(ramps.map((r) => r[1]));
  expect(agentColor(17)).toBe(ramps[1][1]);
});

test("16 ramps are distinct", () => {
  expect(ramps).toHaveLength(16);
  expect(new Set(ramps.map((r) => r.join())).size).toBe(16);
});
