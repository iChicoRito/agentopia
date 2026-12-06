// Scene 03b plan (prompt-24): activity monitoring. One live operations floor for the whole scene; the crew is
// already at work, and on the beat they change work, hand off to helpers, finish replies and leave. The Activity
// feed lists the same changes. Pure data plus the cast builder; the scene resolves every cue through the beat map.
import type {CueRef} from "../../timing/types.ts";
import type {AgentState} from "../../../../src/types/agent";
import type {AgentScript} from "../../office/sim.ts";

export type LiveShot = {
  office: string;
  /** Where the camera glides, in tiles. */
  focus: [number, number];
  from: CueRef;
  to: CueRef;
  leads: number;
  helpers: number;
  /** Frames before the shot when the first agent arrives (negative: after the cut, so they walk in on screen). */
  warmup: number;
};

// The builder stinger covers bar 20, so the office shows three bars.
export const SCENE_03B_LIVE: readonly LiveShot[] = [
  {office: "Server Ops", focus: [9, 2], from: {kind: "bar", bar: 17}, to: {kind: "bar", bar: 21}, leads: 4, helpers: 3, warmup: 70},
];

/** What happens on each beat of the shot (0 = its first beat). `key` is a cast key; "helper-new-N" is a new helper. */
export type Activity =
  | {beat: number; key: string; state: AgentState; evidence?: "inferred"}
  | {beat: number; key: string; leave: true}
  | {beat: number; key: string; parentKey: string; agentType: string; state: AgentState};

export const ACTIVITY: readonly Activity[] = [
  {beat: 1, key: "lead-0", state: "reading"},
  {beat: 2, key: "helper-new-0", parentKey: "lead-1", agentType: "Explore", state: "researching"},
  {beat: 3, key: "lead-1", state: "executing"},
  {beat: 4, key: "lead-2", state: "coding", evidence: "inferred"},
  {beat: 5, key: "helper-0", state: "completed"},
  {beat: 6, key: "lead-3", state: "testing"},
  {beat: 7, key: "lead-0", state: "idle"},
  {beat: 8, key: "helper-0", leave: true},
  {beat: 8, key: "lead-1", state: "reading"},
  {beat: 9, key: "lead-3", leave: true},
  {beat: 10, key: "lead-2", state: "executing"},
  {beat: 11, key: "helper-new-0", state: "completed"},
];

/** The shot's cast: the settled office cast, plus every activity at its beat frame (shot-local `beats`). */
export function scene03bCast(base: readonly AgentScript[], beats: readonly number[]): AgentScript[] {
  const cast = base.map((script) => ({...script, states: [...script.states]}));
  for (const step of ACTIVITY) {
    const at = beats[step.beat];
    if (at === undefined) continue;
    if ("parentKey" in step) {
      cast.push({key: step.key, color: (cast.length * 5) % 16, parentKey: step.parentKey, agentType: step.agentType, states: [{at, state: step.state}]});
      continue;
    }
    const script = cast.find((entry) => entry.key === step.key);
    if (!script) throw new Error(`Scene 03b: no cast member ${step.key}`);
    if ("leave" in step) script.leaveAt = at;
    else script.states.push({at, state: step.state, evidence: step.evidence});
  }
  return cast;
}
