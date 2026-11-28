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

type Ramp = (typeof C)[keyof typeof C];

/** One round puff of a ramp, lit from the upper left like every other asset (style guide: Light). */
function disc(g: Grid, cx: number, cy: number, r: number, ramp: Ramp): void {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx;
      const dy = y - cy;
      // A little over r² keeps small pixel circles round instead of diamond-shaped.
      if (dx * dx + dy * dy > r * r + r * 0.5) continue;
      const side = dx + dy;
      g.set(x, y, side <= -r * 0.7 ? ramp.light : side >= r * 0.7 ? ramp.shadow : ramp.base);
    }
  }
}

/**
 * The smoke sheet, one frame per step of the puff, each outlined in the ramp's own outline shade: tag `smoke` in the
 * paper ramp (placement), or `darkSmoke` in the grey metal ramp, a little darker, for a removed asset.
 */
export function smokeFrames(dark = false): { frames: { name: string; grid: Grid; ms: number }[]; tags: Tag[] } {
  const tag = dark ? "darkSmoke" : "smoke";
  const ramp = dark ? C.metal : C.paper;
  const frames = PUFF.map((discs, i) => {
    const g = new Grid(SMOKE.w, SMOKE.h);
    for (const [x, y, r] of discs) disc(g, x, y, r, ramp);
    g.outline(outlineOf);
    return { name: `${tag}_${i}`, grid: g, ms: SMOKE.ms };
  });
  return { frames, tags: [{ name: tag, from: 0, to: frames.length - 1, direction: "forward" }] };
}

/**
 * The pop My Office plays where an asset is removed: a bright flash and a shockwave, a comic "POP!" that bounces in, and twelve particles that
 * burst out, arc down under gravity, shrink and thin out. A frame is 31×31; the app centres it on the removed
 * footprint. Eight frames at 60 ms: just under half a second.
 */
export const POP = { w: 31, h: 31, ms: 60 } as const;
const POP_FRAMES = 8;

/**
 * The particles: angle (degrees, 0 = right, 90 = down), how far each flies (art px) and what it is. Sparkles are
 * crosses, chips are paper flakes, dots are sparks; the angles are uneven so the burst does not look stamped.
 */
const PARTICLES: readonly { deg: number; reach: number; kind: "sparkle" | "chip" | "dot" }[] = [
  { deg: -90, reach: 10, kind: "sparkle" },
  { deg: -62, reach: 12, kind: "dot" },
  { deg: -30, reach: 11, kind: "chip" },
  { deg: 0, reach: 12, kind: "sparkle" },
  { deg: 28, reach: 10, kind: "dot" },
  { deg: 58, reach: 9, kind: "chip" },
  { deg: 90, reach: 7, kind: "dot" },
  { deg: 122, reach: 9, kind: "chip" },
  { deg: 152, reach: 10, kind: "dot" },
  { deg: 180, reach: 12, kind: "sparkle" },
  { deg: -150, reach: 11, kind: "chip" },
  { deg: -118, reach: 12, kind: "dot" },
];

/** A cross of the spark ramp: a light heart and `arm` pixels of base each way. */
function sparkle(g: Grid, x: number, y: number, arm: number): void {
  for (let k = 1; k <= arm; k++) for (const [dx, dy] of [[k, 0], [-k, 0], [0, k], [0, -k]]) g.set(x + dx, y + dy, C.spark.base);
  g.set(x, y, C.spark.light);
}

/** "POP!" in a 3×5 pixel font, one string per row ("#" = ink). */
const POP_TEXT = ["### ### ### #", "# # # # # # #", "### # # ### #", "#   # # #    ", "#   ### #   #"];
/** Top row of the text per frame: it pops in, bounces up past its place, settles and rises; gone on the last frame. */
const TEXT_TOP: readonly (number | null)[] = [null, 5, 3, 4, 4, 3, 3, null];

/** Whether (x, y) lies under the text, its outline and a pixel around it on frame `f`. */
function underText(f: number, x: number, y: number): boolean {
  const top = TEXT_TOP[f];
  const x0 = Math.floor((POP.w - POP_TEXT[0].length) / 2);
  return top !== null && x >= x0 - 3 && x <= x0 + POP_TEXT[0].length + 2 && y >= top - 3 && y <= top + POP_TEXT.length + 2;
}

/** The comic "POP!" over the burst: spark light on top, spark base below, outlined with the rest. */
function popText(g: Grid, top: number): void {
  const x0 = Math.floor((POP.w - POP_TEXT[0].length) / 2);
  POP_TEXT.forEach((row, y) => [...row].forEach((ch, x) => ch === "#" && g.set(x0 + x, top + y, y < 2 ? C.spark.light : C.spark.base)));
}

/**
 * The pop sheet: tag `pop` with the "POP!" text (removal), or tag `sparks` without it (placement, with the smoke). Same
 * flash, ring and particles either way.
 */
export function popFrames(text = true): { frames: { name: string; grid: Grid; ms: number }[]; tags: Tag[] } {
  const tag = text ? "pop" : "sparks";
  const c = Math.floor(POP.w / 2);
  const frames = Array.from({ length: POP_FRAMES }, (_, f) => {
    const g = new Grid(POP.w, POP.h);
    // The flash (frames 0 and 1) and the shockwave ring (frame 1).
    const flash = [3, 1][f] ?? 0;
    const ring = [0, 4][f] ?? 0;
    for (let y = 0; y < POP.h; y++)
      for (let x = 0; x < POP.w; x++) {
        const d = Math.hypot(x - c, y - c);
        if (flash && d <= flash + 0.4) g.set(x, y, d < flash - 0.5 ? C.spark.light : C.spark.base);
        else if (ring && Math.abs(d - ring) < 0.7) g.set(x, y, C.spark.light);
      }
    // Particles leave as the ring breaks: fast at first, slowing (ease-out), falling a little more each frame.
    if (f >= 2) {
      const k = (f - 1) / (POP_FRAMES - 2);
      const out = 1 - (1 - k) ** 2;
      const fall = Math.round(5 * k * k);
      PARTICLES.forEach((p, i) => {
        // The last frame keeps every other particle, so the burst fades out instead of stopping.
        if (f === POP_FRAMES - 1 && i % 2) return;
        const a = (p.deg * Math.PI) / 180;
        // They start just outside the shockwave, so the ring seems to break into them.
        const dist = 4 + (p.reach - 4) * out;
        const x = Math.round(c + dist * Math.cos(a));
        const y = Math.round(c + dist * Math.sin(a)) + fall;
        // A particle under the text would blur it: the text covers that spot this frame.
        if (text && underText(f, x, y)) return;
        const big = f <= 5;
        if (p.kind === "sparkle") sparkle(g, x, y, big ? (f <= 3 ? 2 : 1) : 0);
        else if (p.kind === "chip") g.rect(x, y, big ? 2 : 1, big ? 2 : 1, f % 2 ? C.paper.base : C.paper.light);
        else g.set(x, y, big ? C.spark.light : C.spark.base);
      });
    }
    // Drawn last, so the text reads over any particle under it.
    const top = TEXT_TOP[f];
    if (text && top !== null) popText(g, top);
    g.outline(outlineOf);
    return { name: `${tag}_${f}`, grid: g, ms: POP.ms };
  });
  return { frames, tags: [{ name: tag, from: 0, to: frames.length - 1, direction: "forward" }] };
}

/** Every My Office effect in one sheet: the smoke, the pop, the sparks, then the dark smoke. */
export function effectFrames(): { frames: { name: string; grid: Grid; ms: number }[]; tags: Tag[] } {
  const parts = [smokeFrames(), popFrames(), popFrames(false), smokeFrames(true)];
  const frames: { name: string; grid: Grid; ms: number }[] = [];
  const tags: Tag[] = [];
  for (const part of parts) {
    tags.push(...part.tags.map((t) => ({ ...t, from: t.from + frames.length, to: t.to + frames.length })));
    frames.push(...part.frames);
  }
  return { frames, tags };
}
