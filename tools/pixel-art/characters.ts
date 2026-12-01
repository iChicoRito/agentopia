import type { Tag } from "./aseprite.ts";
import { Grid } from "./grid.ts";
import { ANIMS, paper, type Pose } from "./mascot.ts";
import { outlineOf, TRANSPARENT } from "./palette.ts";

/**
 * Characters other than the Claude mascot (references/pixe-agent-bots): letter grids drawn by hand at the
 * mascot's scale, given the mascot's iso depth (2 px up and to the right: top = light, right side = shadow)
 * and its own-ramp outline. Every character plays the mascot's 21 animations (same names, frames and timing).
 */

export type Facing = "sw" | "se" | "nw" | "ne";
export const FACINGS: readonly Facing[] = ["sw", "se", "nw", "ne"];

/** Every character frame is 32x32; the feet (or, for floating characters, the floor below them) are on row ay - 1, centred on column ax. */
export const CFRAME = { w: 32, h: 32, ax: 15, ay: 28 } as const;

/** One view: the fill rows, and overlays drawn on top of them ('.' keeps the pixel, '_' clears it). */
type View = { base: readonly string[]; accent?: readonly string[]; closed?: readonly string[] };

export type Design = {
  /** Drawn facing south-west (front) and north-west (back); the east facings are mirrors. */
  front: View;
  back: View;
  /** Letter -> palette index. */
  colors: Readonly<Record<string, number>>;
  /** Letters that must never be mirrored (the Codex prompt); in east facings they are re-drawn unmirrored over `glyphBg`. */
  glyph?: string;
  glyphBg?: string;
  /** Leg rows at the bottom of the fill (lifted while walking, cropped when seated); 0 for floating characters. */
  legRows: number;
  /** Gap in px between the lowest body pixel and the floor (floating characters). */
  hover: number;
  /** Top-left of the paper prop, in fill coordinates. */
  hold: readonly [number, number];
};

const rows = (v: readonly string[]) => v.map((r) => [...r]);

/** The fill of one view in one pose: base, then the accent overlay (action frames), then closed eyes. */
function fill(view: View, accent: boolean, closed: boolean): string[][] {
  const out = rows(view.base);
  for (const [on, overlay] of [[accent, view.accent], [closed, view.closed]] as const) {
    if (!on || !overlay) continue;
    overlay.forEach((r, y) => [...r].forEach((ch, x) => ch !== "." && (out[y][x] = ch === "_" ? "." : ch)));
  }
  return out;
}

const RAMP = (c: number) => c - (c % 4); // first index of the ramp a colour belongs to
const light = (c: number) => RAMP(c);
const shadow = (c: number) => RAMP(c) + 2;

/** Draws a fill at (ox, oy) with the mascot's iso depth and outline. Leg rows (if any) are drawn after the outline, like the mascot's legs. */
function draw(g: Grid, cells: string[][], colors: Design["colors"], ox: number, oy: number, legRows: number, lift: readonly [number, number]): void {
  const body = cells.length - legRows;
  const front = new Map<number, number>();
  cells.slice(0, body).forEach((r, y) => r.forEach((ch, x) => ch !== "." && front.set((oy + y) * g.width + ox + x, colors[ch])));
  const at = (x: number, y: number) => front.has(y * g.width + x);
  // Depth: one pixel right (side) and one up-right (top), like the mascot.
  for (const [k, c] of front) {
    const x = k % g.width;
    const y = Math.floor(k / g.width);
    for (const [dx, dy] of [[2, -1], [1, 0]] as const) {
      if (at(x + dx, y + dy) || g.get(x + dx, y + dy) !== TRANSPARENT) continue;
      g.set(x + dx, y + dy, dy < 0 && !at(x, y - 1) ? light(c) : shadow(c));
    }
  }
  for (const [k, c] of front) g.set(k % g.width, Math.floor(k / g.width), c);
  g.outline(outlineOf);
  // Legs: two columns groups split at the middle; each lifts by its own amount.
  const mid = cells[0].length / 2;
  for (let y = body; y < cells.length; y++)
    cells[y].forEach((ch, x) => {
      if (ch === ".") return;
      const up = x < mid ? lift[0] : lift[1];
      if (y + up >= cells.length) return; // lifted off: the leg is shorter by `up` pixels at the bottom
      g.set(ox + x, oy + y, colors[ch]);
    });
}

/** One frame of a character: the view's fill in a pose, placed so its feet stand on the frame's ground row. */
export function characterGrid(d: Design, facing: Facing, pose: Pose = {}, accent = false): Grid {
  const backView = facing === "nw" || facing === "ne";
  const view = backView ? d.back : d.front;
  const closed = !backView && pose.eyes === "closed";
  const cells = fill(view, accent, closed);
  const glyph = d.glyph ?? "";
  // Glyph letters are drawn after mirroring, so they always read the same way round.
  const glyphCells = cells.flatMap((r, y) => r.flatMap((ch, x) => (glyph && glyph.includes(ch) ? [[x, y] as const] : [])));
  const bodyCells = cells.map((r) => r.map((ch) => (glyph && glyph.includes(ch) ? (d.glyphBg ?? ".") : ch)));
  const w = cells[0].length;
  // Height up to the last drawn row of the front view (grids may keep empty margin rows for accents).
  const h = d.front.base.map((r) => /[^.]/.test(r)).lastIndexOf(true) + 1;
  const ox = CFRAME.ax - Math.floor(w / 2) + (pose.dx ?? 0);
  // Legs end on the ground row (drawn after the outline); a body without legs ends on its outline row.
  const oy = CFRAME.ay - d.hover - h - (d.legRows ? 0 : 1) + (pose.dy ?? 0);
  const lift = pose.lift ? ([pose.lift[0], pose.lift[1]] as const) : ([0, 0] as const);
  const g = new Grid(CFRAME.w, CFRAME.h);
  draw(g, bodyCells, d.colors, ox, oy, d.legRows, lift);
  if (pose.prop === "paper" && !backView) paper(g, ox + d.hold[0] - 4, oy + d.hold[1] - 4);
  if (pose.reveal !== undefined) for (let y = 0; y < CFRAME.ay - pose.reveal; y++) for (let x = 0; x < g.width; x++) g.set(x, y, TRANSPARENT);
  const east = facing === "se" || facing === "ne";
  const out = east ? mirror(g) : g;
  if (glyphCells.length) {
    // East facings: the glyph keeps its shape and moves to the mirrored side of the face.
    const minX = Math.min(...glyphCells.map((p) => p[0]));
    const maxX = Math.max(...glyphCells.map((p) => p[0]));
    for (const [x, y] of glyphCells) {
      if (pose.reveal !== undefined && oy + y < CFRAME.ay - pose.reveal) continue;
      const px = east ? CFRAME.w - 1 - (ox + w - 1) + (w - 1 - maxX) + (x - minX) : ox + x;
      out.set(px, oy + y, d.colors[cells[y][x]]);
    }
  }
  return out;
}

function mirror(g: Grid): Grid {
  const m = new Grid(g.width, g.height);
  m.blit(g, 0, 0, true);
  return m;
}

/** An action frame (arms busy, or the first step of a walk) shows the character's accent: cursor blink, tail flap, pulse, antenna light. */
const isAccent = (p: Pose) => (p.armL ?? 0) > 0 || (p.armR ?? 0) > 0 || (p.lift?.[0] ?? 0) > 0;

/** Frames and tags of one character sheet: `<anim>_<facing>` for the mascot's 21 animations (walk included). */
export function characterFrames(d: Design): { frames: { name: string; grid: Grid; ms: number }[]; tags: Tag[] } {
  const frames: { name: string; grid: Grid; ms: number }[] = [];
  const tags: Tag[] = [];
  for (const a of ANIMS)
    for (const facing of FACINGS) {
      const tag = `${a.name}_${facing}`;
      const from = frames.length;
      a.poses.forEach((p, i) => frames.push({ name: `${tag}_${i}`, grid: characterGrid(d, facing, d.legRows ? p : { ...p, lift: undefined }, isAccent(p)), ms: a.ms }));
      tags.push({ name: tag, from, to: frames.length - 1, direction: "forward" });
    }
  return { frames, tags };
}

/** Sheet meta the app needs: pivot, the leg rows a sitter is lifted by, head height above the pivot, hover. */
export function characterMeta(d: Design): { pivot: { x: number; y: number }; legRows: number; hover: number; top: number } {
  const g = characterGrid(d, "sw");
  let top: number = CFRAME.h;
  let bottom = -1;
  for (let y = 0; y < g.height; y++)
    for (let x = 0; x < g.width; x++)
      if (g.get(x, y) !== TRANSPARENT) {
        if (top === CFRAME.h) top = y;
        bottom = y;
      }
  // Seated, the app lifts a sprite by SEAT_Z - legRows; set legRows so the sheet's lowest pixel (feet, or a floating
  // body's belly) lands on Claude's seat line, whatever its hover gap.
  return { pivot: { x: CFRAME.ax, y: CFRAME.ay }, legRows: Math.max(0, CFRAME.ay - bottom + 1), hover: d.hover, top: CFRAME.ay - top };
}
