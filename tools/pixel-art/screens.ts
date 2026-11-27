import type { Tag } from "./aseprite.ts";
import { darkWorkstation, desk, MON, screenQuad, WORKSTATION_MONITORS } from "./furniture.ts";
import { Grid } from "./grid.ts";
import { TILE, toScreen, type Origin } from "./iso.ts";
import { C } from "./palette.ts";

/**
 * Screen overlays for the desk monitors: what the seated agent is doing, 2-4 frames each.
 * Every frame is cut with the monitor's screen box, so the app draws it at the desk's `screens` offset.
 */
export const SCREEN_KINDS = ["off", "thinking", "code", "reading", "diff", "terminal", "tests", "errors"] as const;
export type ScreenKind = (typeof SCREEN_KINDS)[number];

// A desk tile is drawn with its footprint's front corner at (96, 144) of a 192 px scratch (tiles.ts render),
// whatever its footprint: the origin only depends on the footprint size.
const SCRATCH = 192;
const FRONT = [SCRATCH / 2, SCRATCH * 0.75] as const;
const Z = 13; // desk top

/** The scratch origin tiles.ts `render()` uses for a w x h footprint: the front corner lands on FRONT. */
function scratchOrigin(w: number, h: number): Origin {
  return { ox: SCRATCH / 2 - (w - h) * TILE, oy: SCRATCH * 0.75 - ((w + h) * TILE) / 2 };
}

const O: Origin = scratchOrigin(2, 1); // origin of a 2x1 footprint

/** One line of screen content along the monitor's x axis, at height row `r` (0 = top), from a to b (units inside the screen). */
type Line = { r: number; a: number; b: number; c: number };

function content(kind: ScreenKind, frame: number): { bg: number; lines: Line[] } {
  const K = C.chair.light; // keyword blue
  const G = C.code.base;
  const Y = C.spark.base;
  const W = C.screen.light;
  const T = C.metal.base; // terminal text
  const t = C.metal.shadow;
  const R = C.alert.base;
  const r = C.alert.light;
  switch (kind) {
    case "off":
      return { bg: C.void.base, lines: [{ r: 0, a: 1, b: 2, c: C.device.light }] };
    case "thinking":
      return { bg: C.void.base, lines: [0, 1, 2].map((i) => ({ r: 2, a: 3 + i * 2, b: 3 + i * 2, c: i === frame ? W : C.screen.shadow })) };
    case "code": {
      const typed = [2, 4, 6][frame];
      return { bg: C.void.base, lines: [{ r: 0, a: 1, b: 3, c: K }, { r: 0, a: 4, b: 8, c: G }, { r: 2, a: 2, b: 4, c: Y }, { r: 2, a: 5, b: 9, c: W }, { r: 4, a: 2, b: 2 + typed, c: G }, { r: 4, a: 3 + typed, b: 3 + typed, c: W }] };
    }
    case "reading": {
      const rows = [[K, G], [Y, W], [G, G], [K, Y]];
      return { bg: C.void.base, lines: [0, 1, 2].flatMap((i) => { const [c1, c2] = rows[(i + frame) % rows.length]; return [{ r: i * 2, a: 1, b: 3, c: c1 }, { r: i * 2, a: 4, b: 7 + ((i + frame) % 2), c: c2 }]; }) };
    }
    case "diff":
      return { bg: C.void.base, lines: [{ r: 0, a: 1, b: 7, c: frame ? G : C.code.shadow }, { r: 2, a: 1, b: 8, c: frame ? C.alert.shadow : R }, { r: 4, a: 1, b: 6, c: G }] };
    case "terminal": {
      const lines: Line[] = [{ r: 0, a: 1, b: 1, c: Y }, { r: 0, a: 3, b: 7, c: T }, { r: 2, a: 1, b: 8, c: t }];
      if (frame >= 1) lines.push({ r: 4, a: 1, b: 1, c: Y }, { r: 4, a: 3, b: 3 + frame * 2, c: T });
      if (frame !== 1) lines.push({ r: 4, a: frame ? 4 + frame * 2 : 3, b: frame ? 4 + frame * 2 : 3, c: W });
      return { bg: C.void.outline, lines };
    }
    case "tests":
      return { bg: C.void.outline, lines: [0, 1, 2].filter((i) => i <= frame).flatMap((i) => [{ r: i * 2, a: 1, b: 1, c: C.code.light }, { r: i * 2, a: 3, b: 6 + (i % 2) * 2, c: t }]) };
    case "errors":
      return { bg: C.void.outline, lines: [{ r: 0, a: 1, b: 1, c: frame ? r : R }, { r: 0, a: 3, b: 8, c: R }, { r: 2, a: 2, b: 7, c: C.alert.shadow }, { r: 4, a: 1, b: 1, c: frame ? R : r }, { r: 4, a: 3, b: 6, c: R }] };
  }
}

const FRAMES: Record<ScreenKind, number> = { off: 1, thinking: 3, code: 3, reading: 3, diff: 2, terminal: 3, tests: 3, errors: 2 };
const MS: Record<ScreenKind, number> = { off: 1000, thinking: 300, code: 260, reading: 420, diff: 600, terminal: 380, tests: 360, errors: 300 };

const x0 = WORKSTATION_MONITORS[0];

/** The screen of the first monitor, drawn on the tile's scratch: background, then content lines (iso lines along x). */
function drawScreen(kind: ScreenKind, frame: number): Grid {
  const g = new Grid(SCRATCH, SCRATCH);
  const { bg, lines } = content(kind, frame);
  g.poly(screenQuad(O, x0, 4, Z), bg);
  for (const l of lines)
    for (let u = l.a; u <= l.b; u++) {
      // Screen units: u along x inside the screen (1..10), row r from the top (z 7 down to z 1).
      const [sx, sy] = toScreen(O, x0 + 1 + u, 5, Z + 3 + 7 - l.r);
      g.set(Math.floor(sx), Math.floor(sy), l.c);
    }
  return g;
}

/** Bounding box of the pixels on a scratch grid; w and h are 0 when nothing was drawn. */
function bbox(g: Grid): { x: number; y: number; w: number; h: number } {
  let [a, b, c, d] = [SCRATCH, SCRATCH, -1, -1];
  for (let y = 0; y < SCRATCH; y++) for (let x = 0; x < SCRATCH; x++) if (g.get(x, y) !== -1) [a, b, c, d] = [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)];
  return c < 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: a, y: b, w: c - a + 1, h: d - b + 1 };
}

/** Bounding box of the screen pixels (the same for every kind and frame). */
function screenBox(): { x: number; y: number; w: number; h: number } {
  const g = new Grid(SCRATCH, SCRATCH);
  g.poly(screenQuad(O, x0, 4, Z), C.void.base);
  return bbox(g);
}

/** A monitor on a desk: where it stands and which way its screen faces ("x": +y, along x; "y": +x, along y). */
export type Monitor = { x: number; y: number; z: number; axis?: "x" | "y" };

/** Screen polygon of a dark monitor: `screenQuad` for a monitor facing +y; the same inset and size turned for one facing +x. */
function faceQuad(o: Origin, m: Monitor): [number, number][] {
  if ((m.axis ?? "x") === "x") return screenQuad(o, m.x, m.y, m.z);
  const p = (wy: number, wz: number) => toScreen(o, m.x + 1, m.y + wy, m.z + 3 + wz);
  return [p(1, 1), p(MON.w - 1, 1), p(MON.w - 1, MON.h - 1), p(1, MON.h - 1)];
}

/** Screen offsets for a desk tile drawn by `draw`, one per monitor, relative to the footprint's front corner. */
export function offsetsFor(footprint: [number, number], draw: (g: Grid, o: Origin) => void, monitors: Monitor[], o = scratchOrigin(...footprint)): [number, number][] {
  const tile = new Grid(SCRATCH, SCRATCH);
  draw(tile, o); // the desk itself, at the anchor tiles.ts render() will give it
  if (bbox(tile).w === 0) throw new Error(`empty desk tile ${footprint[0]}x${footprint[1]}`);
  return monitors.map((m) => {
    const g = new Grid(SCRATCH, SCRATCH);
    g.poly(faceQuad(o, m), C.void.base);
    const b = bbox(g);
    if (b.w === 0) throw new Error(`monitor at ${m.x},${m.y},${m.z} has no screen`);
    return [b.x - FRONT[0], b.y - FRONT[1]];
  });
}

/** Where each monitor's screen frame goes on the workstation, relative to its anchor (the footprint's front corner). */
export function screenOffsets(): [number, number][] {
  return offsetsFor([2, 1], darkWorkstation, WORKSTATION_MONITORS.map((x) => ({ x, y: 4, z: Z })));
}

/** Screen offsets for the QA lab's test bench: footprint [1, 2], a monitor over each half, both facing +x. */
export const TEST_BENCH_MONITORS: Monitor[] = [{ x: 4, y: 3, z: Z, axis: "y" }, { x: 4, y: 17, z: Z, axis: "y" }];
export const TEST_BENCH_SCREENS = offsetsFor([1, 2], (g, o) => desk(g, o, 0, 0, "y"), TEST_BENCH_MONITORS);

/** Screen offsets for the review desk: footprint [2, 1], one wide monitor facing +y. */
export const REVIEW_DESK_SCREENS = offsetsFor([2, 1], (g, o) => desk(g, o, 0, 0), [{ x: 6, y: 4, z: Z }]);

/** Monitor descriptors: the workstation's two, and the QA bench's two (which face +x). */
export const WORKSTATION_MONITORS_DESC: Monitor[] = WORKSTATION_MONITORS.map((x) => ({ x, y: 4, z: Z }));

/** The screen frame's plane follows the desk's long axis: wide desks face +y, tall desks face +x. */
export const screenAxis = (deskW: number, deskH: number): "x" | "y" => (deskH > deskW ? "x" : "y");

/** Screen sheet: tags `screen_<kind>` for a +y-facing monitor and `screen_x_<kind>` for a +x-facing one. */
export function screenFrames(): { frames: { name: string; grid: Grid; ms: number }[]; tags: Tag[] } {
  const box = screenBox();
  const frames: { name: string; grid: Grid; ms: number }[] = [];
  const tags: Tag[] = [];
  for (const axis of ["y", "x"] as const)
    for (const kind of SCREEN_KINDS) {
      const from = frames.length;
      for (let i = 0; i < FRAMES[kind]; i++) {
        const src = drawScreen(kind, i);
        const out = new Grid(box.w, box.h);
        for (let y = 0; y < box.h; y++) for (let x = 0; x < box.w; x++) out.px[y * box.w + x] = src.get(box.x + x, box.y + y);
        // A +x-facing monitor is the same plane with its long axis reversed: the frame mirrored left to right.
        frames.push({ name: `${axis === "x" ? "screen_x_" : "screen_"}${kind}_${i}`, grid: axis === "x" ? mirrorX(out) : out, ms: MS[kind] });
      }
      tags.push({ name: `${axis === "x" ? "screen_x_" : "screen_"}${kind}`, from, to: frames.length - 1, direction: "forward" });
    }
  return { frames, tags };
}

function mirrorX(g: Grid): Grid {
  const out = new Grid(g.width, g.height);
  out.blit(g, 0, 0, true);
  return out;
}
