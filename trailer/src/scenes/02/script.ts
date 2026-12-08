// Scene 02 shot plan: three approved offices in the full-groove bars, two bars each. Each office lights up and
// fills with a working cast while the camera, centred on the whole office, zooms in and out on the beat: in on the
// desks, back out, in on a second room, back out. Pure data plus the camera helpers; the scene resolves every cue
// through the beat map. No hand-typed frames.
import type {CueRef} from "../../timing/types.ts";
import type {AgentState, Harness} from "../../../../src/types/agent";
import type {Camera} from "../../office/types.ts";
import {officeCast, settleWarmup} from "../../office/cast.ts";
import type {AgentScript} from "../../office/sim.ts";
import {cameraAt, DEFAULT_DESIGN, fitCamera, fitZoom, frameOn, type CameraKey, type DesignSize} from "../../office/camera.ts";

export type Scene02Shot = {
  office: string;
  /** The scene-local frame the office appears (the wipe hides the cut). */
  from: CueRef;
  /** The next office's cue, or the scene cut for the last one. */
  to: CueRef;
  /** Where the camera looks, in tiles (centre of the working desks). */
  focus: [number, number];
  /** The two rooms the camera zooms in on, in tiles. */
  zooms: readonly [[number, number], [number, number]];
  /** Leads and helpers to send in (capped by the office's own desks: officeCast). */
  leads: number;
  helpers: number;
  /** Frames between arrivals. */
  every: number;
};

/** The three offices, in order: a garage, a cafe and a studio. Zoom targets are room centres (engineering first). */
export const SCENE_02_OFFICES: readonly Scene02Shot[] = [
  {office: "Garage Startup", from: {kind: "bar", bar: 6}, to: {kind: "bar", bar: 8}, focus: [4, 2], zooms: [[6, 1], [5, 5]], leads: 4, helpers: 2, every: 12},
  {office: "Corner Cafe", from: {kind: "bar", bar: 8}, to: {kind: "bar", bar: 10}, focus: [5, 2], zooms: [[8, 1], [6, 6]], leads: 4, helpers: 3, every: 12},
  {office: "Design Studio", from: {kind: "bar", bar: 10}, to: {kind: "bar", bar: 12}, focus: [5, 2], zooms: [[10, 1], [3, 6]], leads: 4, helpers: 3, every: 12},
];

/** Shot beats (0-based) the camera arrives on: in on the first room, out, in on the second room, out. */
export const ZOOM_BEATS = [{beat: 1, room: 0}, {beat: 3}, {beat: 4, room: 1}, {beat: 6}] as const;

/**
 * The shot's camera keys. It opens on the whole office, centred, and each zoom lands on a beat: a punch in one whole
 * zoom step past the fit, then an eased return to the centred office. `beats` are the shot-local beat frames.
 */
export function shotCameraKeys(shot: Scene02Shot, map: {width: number; height: number}, beats: readonly number[], design: DesignSize = DEFAULT_DESIGN): CameraKey[] {
  const fit = fitCamera(map, fitZoom(map, design), design);
  const close = fitZoom(map, design) + 1;
  const keys: CameraKey[] = [{at: 0, camera: fit}];
  for (const step of ZOOM_BEATS) {
    const at = beats[step.beat];
    if (at === undefined) continue;
    keys.push("room" in step
      ? {at, camera: frameOn(shot.zooms[step.room][0], shot.zooms[step.room][1], close, design), move: 8, punch: true}
      : {at, camera: fit, move: 10});
  }
  return keys;
}

export function shotCamera(shot: Scene02Shot, map: {width: number; height: number}, beats: readonly number[], local: number, design: DesignSize = DEFAULT_DESIGN): Camera {
  return cameraAt(shotCameraKeys(shot, map, beats, design), local, design);
}

/** Who walks in during each office's shot: one agent at a time, alternating a lead and a robot, to rooms that do
 * not funnel every walker down the same desk corridor. The rest of the cast is already at work. */
type Entering = {kind: "lead" | "helper"; model?: string; harness?: Harness; agentType?: string; state: AgentState};

const ENTERING: readonly Entering[] = [
  {kind: "lead", model: "claude-opus-5-5", harness: "claude_code", state: "coding"},
  {kind: "helper", agentType: "Explore", state: "researching"},
  {kind: "lead", model: "gemini-3-pro", harness: "gemini_cli", state: "debugging"},
  {kind: "helper", agentType: "Plan", state: "planning"},
  {kind: "helper", agentType: "web research", state: "researching"},
];

/**
 * Scene 02 cast for one office: three leads and their robot sub-agents already settled (warmup well before the
 * shot), plus exactly one agent entering from Reception. The Agents panel lists the same cast. One walker at a
 * time keeps the sprite paths from piling up.
 */
export function scene02Cast(map: Parameters<typeof officeCast>[0], shot: Scene02Shot, index: number): AgentScript[] {
  const settled = officeCast(map, {
    leads: Math.max(1, shot.leads - 1), helpers: shot.helpers, warmup: Math.max(180, settleWarmup(map) * 2), every: 18, offset: index * 2,
  });
  const plan = ENTERING[index % ENTERING.length];
  const at = 4 + index * 2;
  const entering: AgentScript = plan.kind === "lead"
    ? {
        key: `enter-${index}`, color: (index + 7) % 16, model: plan.model, harness: plan.harness,
        states: [{at, state: "discovered"}, {at: at + 2, state: plan.state}],
      }
    : {
        key: `enter-${index}`, color: (index + 7) % 16, parentKey: "lead-0", agentType: plan.agentType,
        states: [{at, state: plan.state}],
      };
  return [...settled, entering];
}

