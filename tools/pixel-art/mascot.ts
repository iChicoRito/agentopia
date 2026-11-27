import type { Tag } from "./aseprite.ts";
import { Grid } from "./grid.ts";
import { C, outlineOf } from "./palette.ts";

/** The Claude Code terminal mascot, exactly as the terminal prints it. */
export const GLYPH = [" ▐▛███▜▌", "▝▜█████▛▘", "  ▘▘ ▝▝"] as const;

// Quadrant blocks: [top-left, top-right, bottom-left, bottom-right].
const QUADS: Record<string, readonly [number, number, number, number]> = {
  " ": [0, 0, 0, 0],
  "█": [1, 1, 1, 1],
  "▐": [0, 1, 0, 1],
  "▌": [1, 0, 1, 0],
  "▛": [1, 1, 1, 0],
  "▜": [1, 1, 0, 1],
  "▝": [0, 1, 0, 0],
  "▘": [1, 0, 0, 0],
};

/** The glyph as a grid of half-cells (2 per character each way), cropped to the drawn columns. */
export function glyphCells(): boolean[][] {
  const width = Math.max(...GLYPH.map((l) => l.length)) * 2;
  const rows = Array.from({ length: GLYPH.length * 2 }, () => new Array<boolean>(width).fill(false));
  GLYPH.forEach((line, l) =>
    [...line].forEach((ch, i) => {
      const q = QUADS[ch];
      if (!q) throw new Error(`unknown glyph char ${ch}`);
      rows[l * 2][i * 2] = !!q[0];
      rows[l * 2][i * 2 + 1] = !!q[1];
      rows[l * 2 + 1][i * 2] = !!q[2];
      rows[l * 2 + 1][i * 2 + 1] = !!q[3];
    }),
  );
  const used = rows.flatMap((r) => r.flatMap((on, x) => (on ? [x] : [])));
  const [min, max] = [Math.min(...used), Math.max(...used)];
  return rows.map((r) => r.slice(min, max + 1));
}

export type Ramp = { light: number; base: number; shadow: number; outline: number };

/**
 * One frame's pose. dy: body lift (negative = up). armL/armR: arm lift in px. dx: lean.
 * lift: how far each of the 4 feet is off the ground. eyes: open, closed (line) or none (back view).
 * reveal: only the bottom N rows are drawn (spawn and exit). prop: a paper held in front.
 */
export type Pose = { dy?: number; dx?: number; armL?: number; armR?: number; lift?: readonly [number, number, number, number]; eyes?: "open" | "closed" | "none"; reveal?: number; prop?: "paper" };

/** Every frame is 24x28 (room below the feet for the floor ring); the feet stand on the bottom edge of row ay - 1, centred on column ax. */
export const FRAME = { w: 24, h: 28, ax: 11, ay: 22 } as const;

const OX = 3; // left edge of the 16 px front face
const GROUND = FRAME.ay - 1; // last row of the feet
const LEG_PX = 2; // visible leg length below the body outline
const BODY_TOP = GROUND - LEG_PX - 8; // 8 body rows above the outline row
/** Depth of the body, drawn up and right along the 2:1 iso axis (style guide). */
const DEPTH: readonly (readonly [number, number])[] = [
  [1, 0],
  [2, -1],
];

/**
 * The mascot in one pose: one glyph half-cell = 1 px wide x 2 px tall (terminal cells are about 1:2).
 * Front face = base, top = light, right side = shadow, eyes and outline = the ramp's outline shade.
 * Drawn facing south-west; the back view (eyes "none") faces north-west. The other two are mirrors.
 */
export function mascotGrid(ramp: Ramp, pose: Pose = {}): Grid {
  const cells = glyphCells();
  const { dy = 0, dx = 0, armL = 0, armR = 0, lift = [0, 0, 0, 0], eyes = "open" } = pose;
  const top = BODY_TOP + dy;
  const ox = OX + dx;
  // Front face: body rows 0-3 of the glyph (8 px), arms moved by their lift.
  const front: [number, number][] = [];
  cells.slice(0, 4).forEach((row, cy) =>
    row.forEach((on, x) => {
      if (!on) return;
      const arm = cy === 2 && (x === 0 || x === row.length - 1);
      const ay = arm ? -(x === 0 ? armL : armR) : 0;
      front.push([ox + x, top + cy * 2 + ay], [ox + x, top + cy * 2 + 1 + ay]);
    }),
  );
  const eyeCols = cells[1].flatMap((on, x) => (!on && cells[0][x] && cells[2][x] ? [x] : []));
  if (eyes !== "open") for (const x of eyeCols) front.push([ox + x, top + 2], [ox + x, top + 3]); // closed or back: body fills the notch
  const g = new Grid(FRAME.w, FRAME.h);
  const isFront = new Set(front.map(([x, y]) => y * FRAME.w + x));
  for (const [ddx, ddy] of [...DEPTH].reverse())
    for (const [x, y] of front) if (!isFront.has((y + ddy) * FRAME.w + x + ddx)) g.set(x + ddx, y + ddy, y + ddy < top ? ramp.light : ramp.shadow);
  for (const [x, y] of front) g.set(x, y, ramp.base);
  if (eyes === "open") for (const x of eyeCols) g.rect(ox + x, top + 2, 1, 2, ramp.outline);
  if (eyes === "closed") for (const x of eyeCols) g.set(ox + x, top + 3, ramp.outline);
  g.outline(outlineOf);
  // Legs after the outline, so the 1 px gaps between them stay open. They reach from the body to the ground.
  cells[4].flatMap((on, x) => (on ? [x] : [])).forEach((x, i) => {
    const from = top + 8;
    const to = GROUND - lift[i];
    if (to >= from) g.rect(ox + x, from, 1, to - from + 1, ramp.shadow);
  });
  if (pose.prop === "paper") paper(g, ox, top);
  if (pose.reveal !== undefined) for (let y = 0; y < GROUND + 1 - pose.reveal; y++) for (let x = 0; x < g.width; x++) g.set(x, y, -1);
  return g;
}

// A sheet of paper held in front of the body (reading, reviewing).
export function paper(g: Grid, ox: number, top: number): void {
  const P = C.paper;
  g.rect(ox + 5, top + 4, 6, 4, P.light);
  g.rect(ox + 6, top + 5, 4, 1, P.shadow);
  g.rect(ox + 6, top + 7, 3, 1, P.shadow);
  for (let x = ox + 4; x <= ox + 11; x++) {
    if (g.get(x, top + 3) !== P.light) g.set(x, top + 3, P.outline);
  }
  g.rect(ox + 4, top + 4, 1, 4, P.outline);
  g.rect(ox + 11, top + 4, 1, 4, P.outline);
}


type Anim = { name: string; ms: number; poses: Pose[] };

const L = (a: number, b: number, c: number, d: number) => [a, b, c, d] as const;

/** All mascot animations (spec Phase 6). walk_front and walk_back are their own directions. */
export const ANIMS: readonly Anim[] = [
  { name: "idle", ms: 300, poses: [{}, {}, {}, {}, {}, { eyes: "closed" }] },
  { name: "spawn", ms: 90, poses: [{ reveal: 3 }, { reveal: 6 }, { reveal: 9 }, { reveal: 12 }, { reveal: 15 }, { dy: -2 }, { dy: -1 }, {}] },
  { name: "exit", ms: 90, poses: [{}, { dy: -1 }, { dy: -2 }, { reveal: 15 }, { reveal: 12 }, { reveal: 9 }, { reveal: 6 }, { reveal: 3 }, { reveal: 0 }] },
  { name: "processing", ms: 260, poses: [{ armL: 1 }, { dy: -1 }, { armR: 1 }, { dy: -1 }] },
  { name: "coding", ms: 110, poses: [{ armL: 1 }, { armR: 1 }, { armL: 1 }, { armR: 1, dy: -1 }] },
  { name: "planning", ms: 380, poses: [{ armR: 2 }, { armR: 2, dy: -1 }, { armR: 2 }, { armR: 1 }] },
  { name: "architecting", ms: 340, poses: [{ armL: 2, armR: 2 }, { armL: 1, armR: 1 }, { armL: 2, armR: 2, dy: -1 }, { armL: 1, armR: 1 }] },
  { name: "reading", ms: 480, poses: [{ prop: "paper" }, { prop: "paper", dy: -1 }] },
  { name: "researching", ms: 320, poses: [{ dx: -1 }, {}, { dx: 1 }, {}] },
  { name: "executing", ms: 150, poses: [{ armL: 1, armR: 1 }, { dy: -1 }, { armL: 1, armR: 1 }, {}] },
  { name: "testing", ms: 160, poses: [{}, { dy: -1, lift: L(1, 1, 1, 1) }, { dy: -2, lift: L(2, 2, 2, 2) }, { dy: -1, lift: L(1, 1, 1, 1) }] },
  { name: "debugging", ms: 240, poses: [{ dx: -1, armL: 1 }, { dx: -1 }, { dx: 1, armR: 1 }, { dx: 1 }] },
  { name: "reviewing", ms: 420, poses: [{ prop: "paper" }, { prop: "paper", dx: 1 }, { prop: "paper" }, { prop: "paper", dx: -1 }] },
  { name: "delegating", ms: 230, poses: [{ armR: 2 }, {}, { armR: 2 }, { armL: 1 }] },
  { name: "collaborating", ms: 280, poses: [{ armL: 2 }, { armR: 2 }, { armL: 2, dy: -1 }, { armR: 2, dy: -1 }] },
  { name: "waiting", ms: 420, poses: [{}, {}, { dy: -1 }, {}] },
  { name: "permission", ms: 120, poses: [{}, { dy: -1, lift: L(1, 1, 1, 1) }, { dy: -2, lift: L(2, 2, 2, 2), armL: 2, armR: 2 }, { dy: -1, lift: L(1, 1, 1, 1) }] },
  { name: "error", ms: 70, poses: [{ dx: -1 }, { dx: 1 }, { dx: -1 }, { dx: 1 }, {}, {}] },
  { name: "completed", ms: 160, poses: [{ dy: -1, lift: L(1, 1, 1, 1) }, { dy: -2, lift: L(2, 2, 2, 2), armL: 2, armR: 2 }, { dy: -1, lift: L(1, 1, 1, 1), armL: 1, armR: 1 }, {}] },
  { name: "resting", ms: 700, poses: [{ eyes: "closed" }, { eyes: "closed", armL: 1, armR: 1 }] },
  { name: "walk", ms: 110, poses: [{ lift: L(1, 0, 1, 0) }, { dy: -1 }, { lift: L(0, 1, 0, 1) }, { dy: -1 }] },
];

/** Floor rings under a mascot: parent (larger) or subagent; solid = observed, dotted = inferred. */
function ring(ramp: Ramp, rx: number, ry: number, dotted: boolean): Grid {
  const g = new Grid(FRAME.w, FRAME.h);
  const cx = FRAME.ax;
  const cy = FRAME.ay - 1;
  let i = 0;
  for (let a = 0; a < 360; a += 2) {
    const x = Math.round(cx + rx * Math.cos((a * Math.PI) / 180) - 0.5);
    const y = Math.round(cy + ry * Math.sin((a * Math.PI) / 180));
    if (g.get(x, y) !== -1) continue;
    i++;
    if (!dotted || i % 4 < 2) g.set(x, y, y < cy ? ramp.light : ramp.base);
  }
  return g;
}

/** Frames and Aseprite tags of the mascot sheet: `<anim>_front`, `<anim>_back`, `walk_front`, `walk_back`, rings. */
export function mascotFrames(ramp: Ramp): { frames: { name: string; grid: Grid; ms: number }[]; tags: Tag[] } {
  const frames: { name: string; grid: Grid; ms: number }[] = [];
  const tags: Tag[] = [];
  for (const a of ANIMS)
    for (const view of ["front", "back"] as const) {
      const tag = a.name === "walk" ? `walk_${view}` : `${a.name}_${view}`;
      const from = frames.length;
      a.poses.forEach((p, i) => frames.push({ name: `${tag}_${i}`, grid: mascotGrid(ramp, view === "back" ? { ...p, eyes: "none", prop: undefined } : p), ms: a.ms }));
      tags.push({ name: tag, from, to: frames.length - 1, direction: "forward" });
    }
  for (const [name, rx, ry, dotted] of [
    ["ring_parent", 10, 4, false],
    ["ring_parent_dotted", 10, 4, true],
    ["ring_sub", 7, 3, false],
    ["ring_sub_dotted", 7, 3, true],
  ] as const) {
    tags.push({ name, from: frames.length, to: frames.length, direction: "forward" });
    frames.push({ name, grid: ring(ramp, rx, ry, dotted), ms: 1000 });
  }
  return { frames, tags };
}
