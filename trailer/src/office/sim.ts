// The app's own agent movement, run frame by frame for the trailer (prompt-22). CharacterController,
// Reservations and A* from src/office walk every agent; the app's bubble, indicator and door rules
// pick what shows. One fixed 1000/30 ms step per frame, so every pose is a pure function of the frame.
import {bubbleFor, iconFor} from "../../../src/office/bubbles";
import {CharacterController, EXIT_MS, needsMascot} from "../../../src/office/characters/controller";
import {characterFor, robotFor, type CharacterId} from "../../../src/office/characters/identity";
import {Reservations} from "../../../src/office/characters/reservations";
import {DOOR_HOLD_MS, doorTiles, someoneAt} from "../../../src/office/doors";
import type {Facing, OfficeMap as AppMap} from "../../../src/office/tiled";
import type {AgentState, AgentView, Harness} from "../../../src/types/agent";

export const FRAME_MS = 1000 / 30;
/** One hover cycle of the floating characters (src/office/OfficeView.tsx). */
const HOVER_MS = 1600;

export type StateChange = {at: number; state: AgentState; evidence?: "observed" | "inferred"};

/** One agent as a harness reports it: who it is and its states by frame (scene frames; negative = before the scene). */
export type AgentScript = {
  key: string;
  /** The agent's colour index (agent-ramps.json): its floor ring. */
  color: number;
  /** A lead agent is drawn by its model, then its app (characterFor). */
  model?: string;
  harness?: Harness;
  /** A sub-agent: its lead's key. It is drawn as the robot for its task (robotFor). */
  parentKey?: string;
  agentType?: string;
  title?: string;
  /** The first change makes the agent appear at Reception. */
  states: StateChange[];
  /** The frame it leaves the snapshot (it walks out like a disconnect). */
  leaveAt?: number;
};

export type AgentPose = {
  key: string;
  character: CharacterId;
  color: number;
  helper: boolean;
  /** Tile coordinates of the feet, tile centres at .5 (CharacterController.x/y). */
  x: number;
  y: number;
  dir: Facing;
  /** Sheet tag and mirroring (sprites.ts tagFor); the tag restarts its animation when it changes. */
  tag: string;
  flip: boolean;
  loop: boolean;
  bodyMs: number;
  seated: boolean;
  inferred: boolean;
  /** Monitor kind while seated, else "". */
  screen: string;
  screenMs: number;
  /** Indicator or bubble tag above the head, else "". */
  icon: string;
  iconMs: number;
  /** The hover bob in px (only floating characters use it). */
  bob: number;
  /** 1, or the stepped fade of the exit at the door. */
  fade: number;
};

export type Simulation = {
  /** The first simulated frame (0, or earlier when a script starts before the scene). */
  start: number;
  poses: AgentPose[][];
  /** Furniture indices of the doors shown open, per frame. */
  doors: Set<number>[];
};

/** Sheet tag for an animation seen from a direction: a copy of tagFor in src/office/characters/sprites.ts. */
export function spriteTag(character: CharacterId, anim: string, dir: Facing): {tag: string; flip: boolean} {
  const front = dir === "sw" || dir === "se";
  const a = anim === "exit" ? (front ? "walk_front" : "walk_back") : anim;
  if (character === "claude") return {tag: a.startsWith("walk_") ? a : `${a}_${front ? "front" : "back"}`, flip: dir === "se" || dir === "ne"};
  return {tag: a.startsWith("walk_") ? `walk_${dir}` : `${a}_${dir}`, flip: false};
}

export function characterOf(s: AgentScript): CharacterId {
  return s.parentKey ? robotFor(s.agentType ?? null, s.title ?? null) : characterFor(s.model ?? null, s.harness ?? "generic");
}

function hash(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

type Live = {
  script: AgentScript;
  character: CharacterId;
  ctrl: CharacterController;
  state: AgentState;
  left: boolean;
  handoffAt: number | null;
  phase: number;
  shown: {tag: string; tagAt: number; screen: string; screenAt: number; icon: string; iconAt: number};
};

/** Runs the scripts through the app's controller for `length` frames from frame 0 (plus any earlier start). */
export function simulate(map: AppMap, scripts: readonly AgentScript[], length: number): Simulation {
  const start = Math.min(0, ...scripts.flatMap((s) => s.states.map((c) => c.at)));
  const res = new Reservations(map);
  const live = new Map<string, Live>();
  const doors = map.furniture.flatMap((f, index) => {
    const info = map.tiles.get(f.gid);
    return info?.door && info.open ? [{index, tiles: doorTiles(f.tx, f.ty, info.door), until: -Infinity}] : [];
  });
  const poses: AgentPose[][] = [];
  const open: Set<number>[] = [];
  for (let f = start; f < length; f++) {
    const now = (f - start) * FRAME_MS;
    // A snapshot arrives (OfficeView.sync): the changes due on this frame, in script order.
    for (const s of scripts) {
      const change = s.states.find((c) => c.at === f);
      let m = live.get(s.key);
      if (change && !m?.left) {
        const view = {key: s.key, state: change.state, evidence: change.evidence ?? "observed", parentKey: s.parentKey ?? null} as AgentView;
        if (!m) {
          if (!needsMascot(view)) continue;
          m = {
            script: s, character: characterOf(s), ctrl: new CharacterController(s.key, map, res), state: change.state, left: false,
            handoffAt: null, phase: hash(s.key) % HOVER_MS, shown: {tag: "", tagAt: f, screen: "", screenAt: f, icon: "", iconAt: f},
          };
          live.set(s.key, m);
          // A new helper: its parent hands the work over (chat bubble).
          const parent = s.parentKey ? live.get(s.parentKey) : undefined;
          if (parent) parent.handoffAt = now;
        }
        m.state = change.state;
        m.ctrl.setView(view, now);
      }
      if (m && s.leaveAt === f && !m.left) {
        m.left = true;
        m.ctrl.leave(now);
      }
    }
    const helpers = new Map<string, number>();
    for (const m of live.values()) {
      const parent = m.script.parentKey;
      if (parent && !m.left && m.state !== "disconnected") helpers.set(parent, (helpers.get(parent) ?? 0) + 1);
    }
    for (const [key, m] of live) {
      m.ctrl.update(FRAME_MS, now);
      if (!m.ctrl.gone) continue;
      res.forget(key);
      live.delete(key);
    }
    const at = [...live.values()].map((m) => m.ctrl);
    const shownDoors = new Set<number>();
    for (const d of doors) {
      if (someoneAt(d.tiles, at)) d.until = now + DOOR_HOLD_MS;
      if (now < d.until) shownDoors.add(d.index);
    }
    open.push(shownDoors);
    poses.push([...live.values()].map((m) => pose(m, f, now, helpers.get(m.script.key) ?? 0)));
  }
  return {start, poses, doors: open};
}

function pose(m: Live, f: number, now: number, liveHelpers: number): AgentPose {
  const {ctrl, script: s, shown} = m;
  const {tag, flip} = spriteTag(m.character, ctrl.anim, ctrl.dir);
  if (tag !== shown.tag) [shown.tag, shown.tagAt] = [tag, f];
  const screen = ctrl.seated ? ctrl.screen : "";
  if (screen !== shown.screen) [shown.screen, shown.screenAt] = [screen, f];
  const bubble = bubbleFor({state: ctrl.shownState, helper: s.parentKey !== undefined, liveHelpers, handoffAt: m.handoffAt, now});
  const icon = ctrl.anim.startsWith("walk_") || ctrl.anim === "exit" ? (bubble ? `bubble_${bubble}` : "") : iconFor(ctrl.anim, bubble, ctrl.inferred);
  if (icon !== shown.icon) [shown.icon, shown.iconAt] = [icon, f];
  const fade = ctrl.exitStartedAt === null ? 1 : 1 - Math.min(3, Math.floor(((now - ctrl.exitStartedAt) / EXIT_MS) * 4)) / 3;
  return {
    key: s.key, character: m.character, color: s.color, helper: s.parentKey !== undefined,
    x: ctrl.x, y: ctrl.y, dir: ctrl.dir, tag, flip, loop: ctrl.anim !== "spawn", bodyMs: (f - shown.tagAt) * FRAME_MS,
    seated: ctrl.seated, inferred: ctrl.inferred,
    screen, screenMs: (f - shown.screenAt) * FRAME_MS,
    icon, iconMs: (f - shown.iconAt) * FRAME_MS,
    bob: Math.round(Math.sin(((now + m.phase) / HOVER_MS) * Math.PI * 2)),
    fade,
  };
}

/** The poses and open doors on a scene frame (clamped to the simulated range). */
export function frameOf(sim: Simulation, frame: number): {poses: AgentPose[]; doors: Set<number>} {
  const i = Math.max(0, Math.min(sim.poses.length - 1, frame - sim.start));
  return {poses: sim.poses[i] ?? [], doors: sim.doors[i] ?? new Set()};
}

/** One looping (or one-shot) animation frame from per-frame durations, the way a Pixi AnimatedSprite plays it. */
export function frameIndex(durations: readonly number[], elapsedMs: number, loop: boolean): number {
  const total = durations.reduce((sum, d) => sum + d, 0);
  if (!durations.length || total <= 0) return 0;
  let t = Math.max(0, elapsedMs);
  if (t >= total) {
    if (!loop) return durations.length - 1;
    t %= total;
  }
  for (let i = 0; i < durations.length; i++) {
    if (t < durations[i]) return i;
    t -= durations[i];
  }
  return durations.length - 1;
}
