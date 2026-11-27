import type { AgentState } from "../types/agent";
import type { AreaId } from "./tiled";

/** What a workstation screen shows (src/assets/sprites/screens.json tags `screen_<kind>`). */
export type ScreenKind = "off" | "thinking" | "code" | "reading" | "diff" | "terminal" | "tests" | "errors";

/**
 * dest: the department the state sends the agent to ("current": stays where it is; "exit": leaves by the door).
 * fallback: room to use when the map has no area for dest (custom layouts without the new rooms).
 * alts: rest rooms this state may use; the controller picks one per agent so it keeps the same room.
 * screen: what its desk's monitor shows while it sits there (null: keeps what it showed).
 * then: a second place in the same room, taken after a pause at the first (prompt-03: look for a book, then read it).
 */
export type Activity = {
  dest: AreaId | "current" | "exit";
  anim: string;
  screen: ScreenKind | null;
  /** Room to use when the map has no area for `dest` (custom layouts without the new rooms). */
  fallback?: AreaId;
  /** Rest rooms this state may use; the controller picks one per agent so it keeps the same room. */
  alts?: AreaId[];
  /** A seat in the same room to walk to after pausing at the first spot, and the anim to play once seated. */
  then?: { anim: string; pauseMs: number; screen: ScreenKind | null };
};

/** prompt-02: computer work at the agent's desk (the screen tells which), planning in the Planning room, architecture in the Architecture room, tests in Testing, reviews in Review, reading files at the desk, web research in the Library, rest in the Lounge or Break room, arrive and leave at Reception. */
const TABLE: Record<AgentState, Activity> = {
  discovered: { dest: "entrance", anim: "spawn", screen: null },
  idle: { dest: "lounge", alts: ["lounge", "break"], anim: "resting", screen: "off" },
  processing: { dest: "current", anim: "processing", screen: "thinking" },
  planning: { dest: "planning", fallback: "conference", anim: "planning", screen: null },
  architecting: { dest: "architecture", fallback: "conference", anim: "architecting", screen: null },
  researching: { dest: "research", anim: "researching", screen: null, then: { anim: "reading", pauseMs: 1400, screen: null } },
  // A file read during work happens at the agent's own desk: writing and reading alternate all the time, and walking
  // across the office on every switch would look broken. Codebase exploration is a helper's reading (see EXPLORE).
  reading: { dest: "engineering", anim: "reading", screen: "reading" },
  coding: { dest: "engineering", anim: "coding", screen: "code" },
  refactoring: { dest: "engineering", anim: "coding", screen: "code" },
  executing: { dest: "engineering", anim: "executing", screen: "terminal" },
  testing: { dest: "testing", fallback: "engineering", anim: "testing", screen: "tests" },
  debugging: { dest: "engineering", anim: "debugging", screen: "errors" },
  reviewing: { dest: "review", fallback: "engineering", anim: "reviewing", screen: "diff" },
  delegating: { dest: "conference", anim: "delegating", screen: null },
  collaborating: { dest: "conference", anim: "collaborating", screen: null },
  waiting: { dest: "current", anim: "waiting", screen: null },
  permission_required: { dest: "current", anim: "permission", screen: null },
  error: { dest: "current", anim: "error", screen: null },
  completed: { dest: "lounge", alts: ["lounge", "break"], anim: "completed", screen: "off" },
  disconnected: { dest: "exit", anim: "exit", screen: "off" },
};

export const activityFor = (state: AgentState): Activity => TABLE[state];

/**
 * prompt-03: codebase exploration is a Library visit. It walks to a bookshelf, looks for a book, then sits at a
 * reading seat and reads. The app's exploration agents are the helpers (an Explore subagent's baseline state is
 * Reading), so a helper's `reading` plays this; a lead agent's `reading` stays at its desk.
 */
export const EXPLORE: Activity = { dest: "research", anim: "researching", screen: null, then: { anim: "reading", pauseMs: 1400, screen: null } };

/** States that act at once instead of waiting for the dwell time. */
export const URGENT: ReadonlySet<AgentState> = new Set(["permission_required", "error", "completed", "disconnected"]);

/** Places an agent rests or arrives in: thinking there walks to a desk instead of staying (busy agents never look idle). */
export const IDLE_PLACES: ReadonlySet<AreaId> = new Set(["lounge", "entrance", "break"]);
