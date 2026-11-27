import type { AgentEvent, AgentView } from "../types/agent";

/** Mirror of src-tauri/src/history.rs ReplayFrame: an `agents://changed`-shaped step plus its events. */
export type ReplayFrame = { tMs: number; agents: AgentView[]; removed: string[]; events: AgentEvent[] };

export const SPEEDS = [1, 4, 16] as const;
export type Speed = (typeof SPEEDS)[number];
/** Session time with nothing happening longer than this is skipped. */
export const GAP_SKIP_MS = 30_000;

/** The replay clock after `dtMs` of wall time at `speed`. A long idle stretch before the next frame is skipped (the clock jumps to 1 s before it). */
export function advance(clockMs: number, dtMs: number, speed: number, nextFrameMs?: number): number {
  if (nextFrameMs !== undefined && nextFrameMs - clockMs > GAP_SKIP_MS) return nextFrameMs - 1_000;
  return clockMs + dtMs * speed;
}

/** Index of the first frame after the clock, starting at `from`: frames before it are due now. */
export function dueUntil(frames: ReplayFrame[], from: number, clockMs: number): number {
  let i = from;
  while (i < frames.length && frames[i].tMs <= clockMs) i++;
  return i;
}
