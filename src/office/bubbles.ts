import type { AgentState } from "../types/agent";

export type BubbleKind = "talk" | "handoff" | "done" | "ask";
/** How long the handoff bubble stays after a helper appears. */
export const HANDOFF_MS = 3000;
/** Talk blinks: half of the cycle on, half off. */
export const TALK_CYCLE_MS = 4000;

/**
 * The chat bubble above an agent, from real signals only (the app never stores message text): handoff (one of its
 * helpers just appeared), done (it is a helper that finished and reports back), ask (it waits while its own helpers
 * run), talk (it messages another agent). Approval and error marks always win.
 */
export function bubbleFor(a: { state: AgentState | null; helper: boolean; liveHelpers: number; handoffAt: number | null; now: number }): BubbleKind | null {
  const s = a.state;
  if (!s || s === "permission_required" || s === "error") return null;
  if (a.helper && (s === "completed" || s === "disconnected")) return "done";
  if (a.handoffAt !== null && a.now - a.handoffAt < HANDOFF_MS) return "handoff";
  if (s === "waiting" && a.liveHelpers > 0) return "ask";
  if (s === "collaborating" && a.now % TALK_CYCLE_MS < TALK_CYCLE_MS / 2) return "talk";
  return null;
}

const INDICATOR: Record<string, string> = { permission: "permission", error: "error", waiting: "waiting", completed: "completed" };

/** The tag drawn above the head: the indicator of the animation (hollow when estimated), unless a bubble says it better. */
export function iconFor(anim: string, bubble: BubbleKind | null, inferred: boolean): string {
  const ind = INDICATOR[anim];
  if (ind && !(bubble && (ind === "waiting" || ind === "completed"))) return ind + (inferred ? "_hollow" : "");
  return bubble ? `bubble_${bubble}` : "";
}
