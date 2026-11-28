import type { Tag } from "./aseprite.ts";
import { Grid } from "./grid.ts";
import { C, outlineOf } from "./palette.ts";

/**
 * The smoke puff My Office plays where an asset lands (prompt-10). A frame is 27×16; the app stands its bottom centre on
 * the ground at the footprint's corners. Six frames at 80 ms: under half a second.
 */
export const SMOKE = { w: 27, h: 16, ms: 80 } as const;

/** Each frame's discs [x, y, radius], drawn back to front: the puff swells, splits and thins out as it rises. */
const PUFF: readonly (readonly (readonly [number, number, number])[])[] = [
  [[9, 11, 2], [17, 11, 2], [13, 11, 3]],
  [[7, 10, 3], [19, 10, 3], [13, 10, 4]],
  [[6, 10, 3], [20, 10, 3], [13, 6, 2], [13, 9, 5]],
  [[5, 9, 3], [21, 9, 3], [13, 7, 4]],
  [[4, 8, 2], [22, 8, 2], [13, 6, 3]],
  [[3, 7, 1], [23, 7, 1], [13, 5, 2]],
];

/** One round puff of the paper ramp, lit from the upper left like every other asset (style guide: Light). */
function disc(g: Grid, cx: number, cy: number, r: number): void {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx;
      const dy = y - cy;
      // A little over r² keeps small pixel circles round instead of diamond-shaped.
      if (dx * dx + dy * dy > r * r + r * 0.5) continue;
      const side = dx + dy;
      g.set(x, y, side <= -r * 0.7 ? C.paper.light : side >= r * 0.7 ? C.paper.shadow : C.paper.base);
    }
  }
}

/** The smoke sheet: tag `smoke`, one frame per step of the puff, each outlined in the ramp's own outline shade. */
export function smokeFrames(): { frames: { name: string; grid: Grid; ms: number }[]; tags: Tag[] } {
  const frames = PUFF.map((discs, i) => {
    const g = new Grid(SMOKE.w, SMOKE.h);
    for (const [x, y, r] of discs) disc(g, x, y, r);
    g.outline(outlineOf);
    return { name: `smoke_${i}`, grid: g, ms: SMOKE.ms };
  });
  return { frames, tags: [{ name: "smoke", from: 0, to: frames.length - 1, direction: "forward" }] };
}
