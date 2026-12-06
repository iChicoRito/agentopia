import { describe, expect, it } from "vitest";
import { STINGERS, renderStinger } from "./kit/agentopia-stingers.js";

const SIZES: [number, number][] = [[160, 90], [90, 160], [320, 180]];

describe("vendored stingers", () => {
  it("draw nothing at p=0 and p=1, and cover every pixel at p=0.5", { timeout: 120_000 }, () => {
    for (const theme of Object.keys(STINGERS)) {
      for (const [W, H] of SIZES) {
        expect(renderStinger(theme, 0, W, H).every((v) => v === 0), `${theme} p=0 ${W}x${H}`).toBe(true);
        expect(renderStinger(theme, 1, W, H).every((v) => v === 0), `${theme} p=1 ${W}x${H}`).toBe(true);
        expect(renderStinger(theme, 0.5, W, H).every((v) => v !== 0), `${theme} p=0.5 ${W}x${H}`).toBe(true);
      }
    }
  });
});
