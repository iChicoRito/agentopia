import { describe, expect, it } from "vitest";
import { bubbleFor, HANDOFF_MS, iconFor, TALK_CYCLE_MS } from "./bubbles";

const base = { state: "coding" as const, helper: false, liveHelpers: 0, handoffAt: null, now: 10_000 };

describe("chat bubbles (real signals only)", () => {
  it("handoff shows on a parent for a few seconds after one of its helpers appears", () => {
    expect(bubbleFor({ ...base, state: "delegating", handoffAt: 9_000 })).toBe("handoff");
    expect(bubbleFor({ ...base, state: "delegating", handoffAt: 10_000 - HANDOFF_MS - 1 })).toBeNull();
  });

  it("a helper that finished reports back with done; a lead agent that finished shows its own sparkle", () => {
    expect(bubbleFor({ ...base, state: "completed", helper: true })).toBe("done");
    expect(bubbleFor({ ...base, state: "disconnected", helper: true })).toBe("done");
    expect(bubbleFor({ ...base, state: "completed" })).toBeNull();
  });

  it("ask while waiting on its own helpers; nothing while waiting for the user", () => {
    expect(bubbleFor({ ...base, state: "waiting", liveHelpers: 2 })).toBe("ask");
    expect(bubbleFor({ ...base, state: "waiting" })).toBeNull();
  });

  it("talk blinks while it messages another agent", () => {
    expect(bubbleFor({ ...base, state: "collaborating", now: TALK_CYCLE_MS * 3 + 100 })).toBe("talk");
    expect(bubbleFor({ ...base, state: "collaborating", now: TALK_CYCLE_MS * 3 + TALK_CYCLE_MS / 2 + 100 })).toBeNull();
  });

  it("approval and error marks always win", () => {
    for (const state of ["permission_required", "error"] as const) expect(bubbleFor({ ...base, state, handoffAt: 9_900, liveHelpers: 1 })).toBeNull();
  });

  it("iconFor: the indicator unless a bubble says it better (waiting dots give way to bubbles, the sparkle to done)", () => {
    expect(iconFor("permission", null, true)).toBe("permission_hollow");
    expect(iconFor("error", null, false)).toBe("error");
    expect(iconFor("waiting", "ask", false)).toBe("bubble_ask");
    expect(iconFor("waiting", null, false)).toBe("waiting");
    expect(iconFor("completed", "done", false)).toBe("bubble_done");
    expect(iconFor("completed", null, false)).toBe("completed");
    expect(iconFor("delegating", "handoff", false)).toBe("bubble_handoff");
    expect(iconFor("coding", null, false)).toBe("");
  });
});
