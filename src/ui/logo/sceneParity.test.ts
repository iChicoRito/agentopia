import { describe, expect, it } from "vitest";
// @ts-expect-error the reference copies are verbatim and have no declaration files
import * as original from "./original/agentopia-logo.js";
// @ts-expect-error the reference copies are verbatim and have no declaration files
import * as originalStingers from "./original/agentopia-stingers.js";
import * as kit from "./kit/agentopia-logo.js";
import * as kitStingers from "./kit/agentopia-stingers.js";

const SIZES: [number, number][] = [
  [60, 40], [90, 160], [128, 72], [160, 90], [217, 122], [236, 81], [250, 79], [320, 180], [400, 400],
];
const STINGER_SIZES: [number, number][] = [[160, 90], [90, 160], [320, 180]];
const STINGER_STEPS = [0.25, 0.5, 0.75];
/** Only the hq, library and lounge scene painters are replaced at runtime, by the room plates. The stingers are never replaced. */
const TOUCHED = new Set(["hq", "library", "lounge"]);
const UNTOUCHED = kit.THEMES.filter((theme) => !TOUCHED.has(theme));

function hash(buf: Uint32Array): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < buf.length; i++) h = Math.imul(h ^ buf[i], 16777619) >>> 0;
  return h;
}

describe("kit vs original parity", () => {
  it("paints the same scenes and matched scenes for the 62 untouched themes", { timeout: 120_000 }, () => {
    for (const theme of UNTOUCHED) {
      for (const [W, H] of SIZES) {
        expect(hash(kit.paintScene(theme, W, H)), `${theme} ${W}x${H}`).toBe(hash(original.paintScene(theme, W, H)));
        expect(hash(kit.paintSceneMatched(theme, W, H)), `${theme} matched ${W}x${H}`).toBe(
          hash(original.paintSceneMatched(theme, W, H)),
        );
      }
    }
  });

  it("renders the same stingers for all 65 themes", { timeout: 120_000 }, () => {
    for (const theme of kit.THEMES) {
      for (const p of STINGER_STEPS) {
        for (const [W, H] of STINGER_SIZES) {
          // renderStinger reuses a cached buffer, so copy before the next call.
          const kitFrame = kitStingers.renderStinger(theme, p, W, H).slice();
          const originalFrame = originalStingers.renderStinger(theme, p, W, H).slice();
          expect(hash(kitFrame), `${theme} p=${p} ${W}x${H}`).toBe(hash(originalFrame));
        }
      }
    }
  });
});
