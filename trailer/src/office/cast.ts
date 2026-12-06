// A working cast for an office, reported the way the app's backend reports agents: lead agents with a model
// (drawn as Claude, Codex, Gemini or DeepSeek) and sub-agents with a harness agent type (drawn as the robot
// for that task). Each one is sent to work its office has a room for. Deterministic.
import type {AreaId, OfficeMap as AppMap} from "../../../src/office/tiled";
import type {AgentState, Harness} from "../../../src/types/agent";
import type {AgentScript} from "./sim.ts";

export const LEADS: readonly {model: string; harness: Harness}[] = [
  {model: "claude-opus-5-5", harness: "claude_code"},
  {model: "gpt-5.5-codex", harness: "codex"},
  {model: "gemini-3-pro", harness: "gemini_cli"},
  {model: "deepseek-chat", harness: "open_code"},
];

/** Lead work and the room it sends the agent to (src/office/activityMap.ts). */
const LEAD_WORK: readonly [AgentState, string][] = [
  ["coding", "engineering"], ["reviewing", "review"], ["testing", "testing"], ["planning", "planning"],
  ["architecting", "architecture"], ["debugging", "engineering"], ["researching", "research"],
  ["collaborating", "conference"], ["executing", "engineering"], ["coding", "engineering"],
];

/** Sub-agent tasks: the agent type picks the robot (robotFor), the state picks the room. */
export const HELPER_WORK: readonly {agentType: string; state: AgentState}[] = [
  {agentType: "Explore", state: "researching"}, // astronaut
  {agentType: "test-runner", state: "testing"}, // goggles
  {agentType: "code-reviewer", state: "reviewing"}, // glasses
  {agentType: "Plan", state: "planning"}, // wizard
  {agentType: "implement feature", state: "coding"}, // hard-hat
  {agentType: "debug failing build", state: "debugging"}, // cat
  {agentType: "web research", state: "researching"}, // antenna
  {agentType: "write docs", state: "collaborating"}, // bow-tie
  {agentType: "run shell commands", state: "executing"}, // terminal
  {agentType: "set up project", state: "coding"}, // sprout
  {agentType: "monitor logs", state: "waiting"}, // headphones
  {agentType: "general-purpose", state: "coding"}, // orange
];

export type CastOptions = {
  leads: number;
  helpers: number;
  /** Frames before the scene when the first agent arrives; the cast is settled by frame 0 when this is long enough. */
  warmup: number;
  /** Frames between arrivals. */
  every?: number;
  /** Rotates the lead models and helper tasks, so offices in a montage differ. */
  offset?: number;
};

/** Leads first (each with a helper or two once it works), arriving in turn before the scene starts. */
export function workingCast(map: AppMap, {leads, helpers, warmup, every = 12, offset = 0}: CastOptions): AgentScript[] {  const work = LEAD_WORK.filter(([, room]) => map.areas.has(room as AreaId));
  const scripts: AgentScript[] = [];
  for (let i = 0; i < leads; i++) {
    const at = -warmup + i * every;
    const lead = LEADS[(i + offset) % LEADS.length];
    const [state] = work[(i + offset) % work.length];
    scripts.push({key: `lead-${i}`, color: (i + offset) % 16, ...lead, states: [{at, state: "discovered"}, {at: at + 2, state}]});
  }
  for (let j = 0; j < helpers; j++) {
    const task = HELPER_WORK[(j + offset) % HELPER_WORK.length];
    const at = -warmup + (leads + j) * every;
    scripts.push({
      key: `helper-${j}`, color: (leads + j + offset) % 16, parentKey: `lead-${j % Math.max(1, leads)}`,
      agentType: task.agentType, states: [{at, state: task.state}],
    });
  }
  return scripts;
}

/**
 * How many leads and helpers this office can seat. Leads need an engineering desk; helpers take the other
 * rooms, then any free engineering desks. A bigger cast would only stand around the furniture.
 */
export function castSizes(map: AppMap, leads = 4, helpers = 4): {leads: number; helpers: number} {
  const spots = (area: AreaId) => map.interactions.filter((p) => p.area === area).length;
  const engineering = spots("engineering");
  const other = (["research", "conference", "testing", "review", "planning", "architecture", "lounge", "break"] as AreaId[])
    .reduce((sum, area) => sum + spots(area), 0);
  const leadCount = Math.max(1, Math.min(leads, engineering));
  const helperCount = Math.max(0, Math.min(helpers, other + Math.max(0, engineering - leadCount)));
  return {leads: leadCount, helpers: helperCount};
}

/** A working cast sized to the office, so no one is left standing without a place to work. */
export function officeCast(map: AppMap, opts: CastOptions): AgentScript[] {
  const size = castSizes(map, opts.leads, opts.helpers);
  return workingCast(map, {...opts, leads: size.leads, helpers: size.helpers});
}

/** Warmup frames for an office whose cast should already be working: walks across a big floor take several seconds. */
export function settleWarmup(map: AppMap): number {
  return Math.max(90, (map.width + map.height) * 6);
}
