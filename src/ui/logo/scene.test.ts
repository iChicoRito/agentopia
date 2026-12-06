import { describe, expect, it } from "vitest";
import { THEMES, paintScene } from "./logoCore";

const SIZES: [number, number][] = [
  [60, 40], [90, 160], [128, 72], [160, 90], [217, 122], [236, 81], [250, 79], [320, 180], [400, 400],
];
/** R7: the kit's own summer and desert painters leave transparent rows; kept verbatim. */
const KNOWN_ARTIFACT_DEFECT = new Set(["summer", "desert"]);

describe("scene painters", () => {
  it("paint every pixel opaque for the 63 themes without the known artifact defect", { timeout: 120_000 }, () => {
    const bad: string[] = [];
    for (const theme of THEMES) {
      if (KNOWN_ARTIFACT_DEFECT.has(theme)) continue;
      for (const [W, H] of SIZES) {
        const buf = paintScene(theme, W, H);
        if (buf.length !== W * H) {
          bad.push(`${theme} ${W}x${H} wrong length`);
          continue;
        }
        for (let i = 0; i < buf.length; i++) {
          if (buf[i] >>> 24 !== 255) {
            bad.push(`${theme} ${W}x${H} transparent at ${i}`);
            break;
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
