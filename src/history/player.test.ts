import { describe, expect, test } from "vitest";
import { view } from "../test/fixtures";
import { advance, dueUntil, GAP_SKIP_MS, type ReplayFrame } from "./player";

const frame = (tMs: number): ReplayFrame => ({ tMs, agents: [view(`a${tMs}`)], removed: [], events: [] });

describe("replay player", () => {
  test("speed multiplies elapsed time", () => {
    expect(advance(10_000, 100, 1, 20_000)).toBe(10_100);
    expect(advance(10_000, 100, 4, 20_000)).toBe(10_400);
    expect(advance(10_000, 100, 16, 20_000)).toBe(11_600);
  });

  test("long idle gaps jump to just before the next frame", () => {
    // 2 h of session time with nothing happening: skipped, so a replay never sits still
    expect(advance(0, 100, 1, 7_200_000)).toBe(7_200_000 - 1_000);
    expect(GAP_SKIP_MS).toBe(30_000);
    expect(advance(0, 100, 1, 29_000), "a short gap plays in real time").toBe(100);
    expect(advance(5_000, 100, 4, undefined), "after the last frame the clock just runs").toBe(5_400);
  });

  test("frames up to the clock are due in order", () => {
    const frames = [frame(100), frame(200), frame(200), frame(500)];
    expect(dueUntil(frames, 0, 50)).toBe(0);
    expect(dueUntil(frames, 0, 200)).toBe(3);
    expect(dueUntil(frames, 3, 499)).toBe(3);
    expect(dueUntil(frames, 3, 500)).toBe(4);
  });
});
