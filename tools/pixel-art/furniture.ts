import { Grid } from "./grid.ts";
import { isoBox, isoLine, showsBack, showsFace, TILE, toScreen, toWorld, type Box, type Origin } from "./iso.ts";
import type { Ramp } from "./mascot.ts";
import { C, TRANSPARENT } from "./palette.ts";

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Floor material: fills each pixel of the w x d top face from a pattern of world coordinates. */
type Pattern = (wx: number, wy: number, above: [number, number]) => number;

function fillTop(g: Grid, o: Origin, x0: number, y0: number, W: number, D: number, pattern: Pattern): void {
  const top = [toScreen(o, x0, y0), toScreen(o, x0 + W, y0), toScreen(o, x0 + W, y0 + D), toScreen(o, x0, y0 + D)];
  const xs = top.map((p) => p[0]);
  const ys = top.map((p) => p[1]);
  for (let sy = Math.floor(Math.min(...ys)); sy < Math.max(...ys); sy++)
    for (let sx = Math.floor(Math.min(...xs)); sx < Math.max(...xs); sx++) {
      const [wx, wy] = toWorld(o, sx + 0.5, sy + 0.5);
      if (wx < x0 || wy < y0 || wx >= x0 + W || wy >= y0 + D) continue;
      g.set(sx, sy, pattern(wx, wy, toWorld(o, sx + 0.5, sy - 0.5)));
    }
}

// Boards 4 units wide run along y; 24-unit planks, ends staggered per board. Seams compare with the pixel above.
const plank = (px: number, py: number) => {
  const board = Math.floor(px / 4);
  return [board, Math.floor((py + mod(board * 9, 24)) / 24)];
};
export const WOOD: Pattern = (wx, wy, above) => {
  const r = C.floorWood;
  const [b, n] = plank(wx, wy);
  const [ab, an] = plank(...above);
  if (ab !== b || an !== n) return r.shadow;
  return mod(b * 5 + n * 3, 4) === 0 ? r.light : r.base;
};
// Square 8-unit tiles (2x2 per floor tile) with shadow grout lines.
export const BLUE_TILE: Pattern = (wx, wy, above) => {
  const r = C.blueTile;
  const cell = (x: number, y: number) => `${Math.floor(x / 8)},${Math.floor(y / 8)}`;
  if (cell(wx, wy) !== cell(...above) || mod(wx, 8) < 0.5) return r.shadow;
  return mod(Math.floor(wx / 8) + Math.floor(wy / 8), 2) ? r.light : r.base;
};
// Carpet: base with a sparse light weave.
export const CARPET: Pattern = (wx, wy) => {
  const r = C.carpet;
  return mod(Math.floor(wx) + Math.floor(wy) * 3, 7) === 0 ? r.light : r.base;
};

/** Wood plank floor of w x d tiles with a 4 px slab edge, world origin at (0, 0) (style sample). */
export function woodFloor(g: Grid, o: Origin, w: number, d: number): void {
  const r = C.floorWood;
  isoBox(g, o, { x: 0, y: 0, z: -4, w: w * TILE, d: d * TILE, h: 4 }, r, { top: r.base, left: r.shadow, right: r.outline });
  fillTop(g, o, 0, 0, w * TILE, d * TILE, WOOD);
}

/** One floor tile; `edge` adds the slab side on the front-left (+y) and/or front-right (+x) map edge. */
export function floorTile(g: Grid, o: Origin, pattern: Pattern, ramp: Ramp, edge: { left: boolean; right: boolean }): void {
  if (edge.left) {
    isoBox(g, o, { x: 0, y: 0, z: -4, w: TILE, d: TILE, h: 4 }, ramp, { top: ramp.base, left: ramp.shadow, right: ramp.outline });
    isoLine(g, o, [0, TILE, -4], [TILE, TILE, -4], ramp.outline);
  }
  if (edge.right) {
    isoBox(g, o, { x: 0, y: 0, z: -4, w: TILE, d: TILE, h: 4 }, ramp, { top: ramp.base, left: edge.left ? ramp.shadow : ramp.base, right: ramp.outline });
    isoLine(g, o, [TILE, 0, -4], [TILE, TILE, -4], ramp.outline);
  }
  fillTop(g, o, 0, 0, TILE, TILE, pattern);
}

/** Back wall segment: "x" runs along the tile's back (-y) edge, "y" along its left (-x) edge. 48 px high, 3 units thick. */
export function wall(g: Grid, o: Origin, side: "x" | "y", ramp: Ramp, window: boolean): void {
  const H = 48;
  const T = 3;
  if (side === "x") isoBox(g, o, { x: 0, y: -T, z: 0, w: TILE, d: T, h: H }, ramp);
  else isoBox(g, o, { x: -T, y: 0, z: 0, w: T, d: TILE, h: H }, ramp);
  const face = showsFace(o, side === "x" ? "y" : "x") ? 0 : -T;
  const P = (a: number, z: number): [number, number, number] => side === "x" ? [a, face, z] : [face, a, z];
  // Skirting board along the floor.
  isoLine(g, o, P(0, 1), P(TILE, 1), side === "x" ? ramp.shadow : ramp.outline);
  if (!window) return;
  const s = C.screen;
  const p = (a: number, z: number) => toScreen(o, ...P(a, z));
  g.poly([p(3, 16), p(13, 16), p(13, 38), p(3, 38)], C.metal.light); // frame
  g.poly([p(4, 17), p(12, 17), p(12, 37), p(4, 37)], s.light); // glass
  g.poly([p(8, 17), p(12, 17), p(12, 37), p(8, 37)], s.base);
  isoLine(g, o, P(3, 27), P(13, 27), C.metal.light);
}

/** Desk: top slab, drawer pedestal and panel leg. axis "x": 2 tiles along x, sitter on +y; "y": along y, sitter on +x. */
export function desk(g: Grid, o: Origin, x: number, y: number, axis: "x" | "y" = "x", ramps: { body: Ramp; top: Ramp } = { body: C.deskWood, top: C.deskWood }): void {
  const r = ramps.body;
  if (axis === "x") {
    const front = showsFace(o, "y");
    const panel = () => isoBox(g, o, { x: x + 2, y: y + 3, z: 4, w: 26, d: 2, h: 7 }, r);
    if (front) panel();
    isoBox(g, o, { x: x + 2, y: y + 2, z: 0, w: 9, d: 12, h: 11 }, r); // drawers
    isoBox(g, o, { x: x + 26, y: y + 2, z: 0, w: 3, d: 12, h: 11 }, r); // leg panel
    if (!front) panel();
    isoBox(g, o, { x: x + 1, y: y + 1, z: 11, w: 29, d: 14, h: 2 }, ramps.top); // top
    if (!front) return;
    for (const z of [4, 8]) isoLine(g, o, [x + 2, y + 14, z], [x + 10, y + 14, z], r.shadow);
    for (const z of [2.5, 6.5]) isoLine(g, o, [x + 5, y + 14, z], [x + 7, y + 14, z], r.light);
  } else {
    const front = showsFace(o, "x");
    const panel = () => isoBox(g, o, { x: x + 3, y: y + 2, z: 4, w: 2, d: 26, h: 7 }, r);
    if (front) panel();
    isoBox(g, o, { x: x + 2, y: y + 2, z: 0, w: 12, d: 3, h: 11 }, r);
    isoBox(g, o, { x: x + 2, y: y + 19, z: 0, w: 12, d: 9, h: 11 }, r);
    if (!front) panel();
    isoBox(g, o, { x: x + 1, y: y + 1, z: 11, w: 14, d: 29, h: 2 }, ramps.top);
    if (!front) return;
    for (const z of [4, 8]) isoLine(g, o, [x + 14, y + 19, z], [x + 14, y + 27, z], r.outline);
  }
}

/** Monitor standing on a surface at height z; its screen faces +y (axis "x") or +x (axis "y"). */
export function monitor(g: Grid, o: Origin, x: number, y: number, z: number, axis: "x" | "y" = "x", wide = 11, glow: Ramp = C.screen): void {
  const s = glow;
  if (axis === "x") {
    isoBox(g, o, { x: x + wide / 2 - 1.5, y: y + 1, z, w: 3, d: 2, h: 1 }, C.metal);
    isoBox(g, o, { x: x + wide / 2 - 0.5, y: y + 1, z: z + 1, w: 1, d: 1, h: 2 }, C.metal);
    isoBox(g, o, { x, y, z: z + 3, w: wide, d: 1, h: 8 }, C.device);
    if (!showsFace(o, "y")) return;
    const p = (wx: number, wz: number) => toScreen(o, x + wx, y + 1, z + 3 + wz);
    g.poly([p(1, 1), p(wide - 1, 1), p(wide - 1, 7), p(1, 7)], s.base);
    isoLine(g, o, [x + 2, y + 1, z + 9], [x + wide - 5, y + 1, z + 9], s.light);
    isoLine(g, o, [x + 3, y + 1, z + 7.5], [x + wide - 3, y + 1, z + 7.5], C.code.base);
    isoLine(g, o, [x + 2, y + 1, z + 6], [x + wide - 6, y + 1, z + 6], s.light);
  } else {
    isoBox(g, o, { x: x + 1, y: y + wide / 2 - 1.5, z, w: 2, d: 3, h: 1 }, C.metal);
    isoBox(g, o, { x: x + 1, y: y + wide / 2 - 0.5, z: z + 1, w: 1, d: 1, h: 2 }, C.metal);
    isoBox(g, o, { x, y, z: z + 3, w: 1, d: wide, h: 8 }, C.device);
    if (!showsFace(o, "x")) return;
    const p = (wy: number, wz: number) => toScreen(o, x + 1, y + wy, z + 3 + wz);
    g.poly([p(1, 1), p(wide - 1, 1), p(wide - 1, 7), p(1, 7)], s.base);
    isoLine(g, o, [x + 1, y + 2, z + 9], [x + 1, y + wide - 5, z + 9], s.light);
    isoLine(g, o, [x + 1, y + 3, z + 7.5], [x + 1, y + wide - 3, z + 7.5], C.code.base);
  }
}

/** Office chair; `facing` is where the sitter looks. The backrest is on the opposite side. */
export function chair(g: Grid, o: Origin, x: number, y: number, facing: "ne" | "nw" | "sw" | "se" = "ne"): void {
  isoBox(g, o, { x: x + 1, y: y + 1, z: 0, w: 8, d: 8, h: 1 }, C.device);
  isoBox(g, o, { x: x + 4, y: y + 4, z: 1, w: 2, d: 2, h: 4 }, C.metal);
  const back = { ne: { x: x + 1, y: y + 8, w: 8, d: 2 }, sw: { x: x + 1, y: y - 1, w: 8, d: 2 }, nw: { x: x + 8, y: y + 1, w: 2, d: 8 }, se: { x: x - 1, y: y + 1, w: 2, d: 8 } }[facing];
  const far = facing === "sw" || facing === "se"; // backrest behind the seat: draw it first
  if (far) isoBox(g, o, { ...back, z: 7, h: 9 }, C.chair);
  isoBox(g, o, { x, y, z: 5, w: 10, d: 9, h: 2 }, C.chair);
  if (!far) isoBox(g, o, { ...back, z: 7, h: 9 }, C.chair);
}

/** Server rack, one tile, 40 px high, with blinking-light rows on its +y face. */
export function rack(g: Grid, o: Origin, x: number, y: number): void {
  isoBox(g, o, { x: x + 2, y: y + 2, z: 0, w: 12, d: 12, h: 40 }, C.device);
  if (showsFace(o, "y")) for (let z = 6; z < 38; z += 5) {
    isoLine(g, o, [x + 3, y + 14, z], [x + 13, y + 14, z], C.device.outline);
    g.set(...px(toScreen(o, x + 4, y + 14, z + 2)), mod(z, 3) ? C.code.light : C.screen.light);
    g.set(...px(toScreen(o, x + 6, y + 14, z + 2)), mod(z, 2) ? C.code.base : C.alert.base);
  }
  if (showsFace(o, "x")) for (let z = 6; z < 38; z += 5) isoLine(g, o, [x + 14, y + 3, z], [x + 14, y + 13, z], C.device.outline);
  // prompt-05: the NE and NW views show the rack's back, so it reads as a server there too, not as a blank box.
  if (showsBack(o, "y")) rackBack(g, o, x, y);
}

/** The back of a rack: two fan grilles, a colour-coded cable bundle and a column of port lights. */
function rackBack(g: Grid, o: Origin, x: number, y: number): void {
  const P = (a: number, z: number) => toScreen(o, x + a, y + 2, z);
  const quad = (a0: number, z0: number, a1: number, z1: number, c: number) => g.poly([P(a0, z0), P(a1, z0), P(a1, z1), P(a0, z1)], c);
  for (const a of [3, 8]) {
    quad(a, 31, a + 4, 36, C.device.shadow); // fan
    g.set(...px(P(a + 2, 33.5)), C.metal.shadow); // hub
  }
  // The bundle runs down from the top ports to the floor.
  for (const [a, c] of [[6, C.chair.light], [7, C.alert.base], [8, C.code.base], [9, C.spark.base]] as const) isoLine(g, o, [x + a, y + 2, 4], [x + a, y + 2, 27], c);
  for (let z = 6; z <= 26; z += 5) {
    g.set(...px(P(12, z)), z % 2 ? C.code.light : C.screen.light);
    g.set(...px(P(4, z + 2)), C.code.base);
  }
}

const px = ([a, b]: [number, number]): [number, number] => [Math.floor(a), Math.floor(b)];

/** Standing board 2 tiles along x against the back wall: whiteboard (plan) or diagram (architecture). */
export function board(g: Grid, o: Origin, x: number, y: number, kind: "whiteboard" | "diagram" | "kanban"): void {
  isoBox(g, o, { x: x + 4, y: y + 2, z: 0, w: 2, d: 2, h: 10 }, C.metal);
  isoBox(g, o, { x: x + 26, y: y + 2, z: 0, w: 2, d: 2, h: 10 }, C.metal);
  isoBox(g, o, { x: x + 2, y: y + 2, z: 10, w: 28, d: 2, h: 22 }, C.metal);
  if (!showsFace(o, "y")) return;
  const p = (wx: number, wz: number) => toScreen(o, x + wx, y + 4, wz);
  g.poly([p(4, 12), p(28, 12), p(28, 30), p(4, 30)], C.paper.light);
  const L = (a: number, b: number, z1: number, z2: number, c: number) => isoLine(g, o, [x + a, y + 4, z1], [x + b, y + 4, z2], c);
  if (kind === "whiteboard") {
    L(6, 16, 27, 27, C.chair.base);
    L(6, 20, 24, 24, C.chair.light);
    L(6, 13, 21, 21, C.alert.base);
    L(18, 26, 18, 18, C.code.shadow);
    L(6, 18, 15, 15, C.chair.light);
  } else if (kind === "kanban") {
    // prompt-05 bug board: to do, doing and done columns under coloured headers, a card stack in each.
    const card = (a: number, z: number, c: number) => g.poly([p(a, z), p(a + 5, z), p(a + 5, z + 2), p(a, z + 2)], c);
    for (const [col, head, ink, cards] of [[0, C.alert.base, C.alert.light, 3], [1, C.spark.base, C.spark.light, 2], [2, C.code.base, C.code.light, 3]] as const) {
      const a = 5 + col * 8;
      g.poly([p(a, 27), p(a + 6, 27), p(a + 6, 29), p(a, 29)], head);
      for (let i = 0; i < cards; i++) card(a + (i % 2), 23 - i * 4, ink);
    }
    for (const a of [12, 20]) L(a, a, 13, 29, C.metal.base);
  } else {
    // Boxes and arrows.
    for (const [a, z] of [[6, 22], [19, 25], [19, 15]] as const) {
      g.poly([p(a, z), p(a + 6, z), p(a + 6, z + 4), p(a, z + 4)], C.blueWall.base);
    }
    L(12, 19, 24, 27, C.blueWall.outline);
    L(12, 19, 24, 17, C.blueWall.outline);
  }
}

/** Drafting table, 2 tiles along x, tilted top with a blueprint. */
export function draftingTable(g: Grid, o: Origin, x: number, y: number): void {
  isoBox(g, o, { x: x + 3, y: y + 3, z: 0, w: 2, d: 2, h: 10 }, C.metal);
  isoBox(g, o, { x: x + 27, y: y + 3, z: 0, w: 2, d: 2, h: 10 }, C.metal);
  isoBox(g, o, { x: x + 3, y: y + 11, z: 0, w: 2, d: 2, h: 10 }, C.metal);
  isoBox(g, o, { x: x + 27, y: y + 11, z: 0, w: 2, d: 2, h: 10 }, C.metal);
  isoBox(g, o, { x: x + 1, y: y + 1, z: 10, w: 30, d: 14, h: 2 }, C.deskWood);
  const P = (wx: number, wy: number) => toScreen(o, x + wx, y + wy, 12);
  g.poly([P(6, 3), P(24, 3), P(24, 13), P(6, 13)], C.blueWall.light);
  isoLine(g, o, [x + 8, y + 6, 12], [x + 20, y + 6, 12], C.paper.light);
  isoLine(g, o, [x + 14, y + 6, 12], [x + 14, y + 11, 12], C.paper.light);
}

/** Bookshelf, one tile, 32 px high, books on its +y face. */
export function bookshelf(g: Grid, o: Origin, x: number, y: number): void {
  isoBox(g, o, { x: x + 1, y: y + 2, z: 0, w: 14, d: 10, h: 32 }, C.deskWood);
  if (!showsFace(o, "y")) return;
  const spines = [C.alert, C.chair, C.leaf, C.spark, C.fabric, C.pot, C.paper];
  for (const [i, z] of [6, 16, 26].entries()) {
    const p = (wx: number, wz: number) => toScreen(o, x + wx, y + 12, wz);
    g.poly([p(2, z - 4), p(14, z - 4), p(14, z + 3), p(2, z + 3)], C.deskWood.outline);
    for (let b = 0; b < 6; b++) {
      const ramp = spines[(b + i * 3) % spines.length];
      const a = 2 + b * 2;
      const h = 5 + ((b + i) % 3 === 0 ? 0 : 1);
      g.poly([p(a, z - 4), p(a + 2, z - 4), p(a + 2, z - 4 + h), p(a, z - 4 + h)], b % 2 ? ramp.base : ramp.light);
    }
  }
}

/** Meeting table, 2x2 tiles. */
export function meetingTable(g: Grid, o: Origin, x: number, y: number): void {
  isoBox(g, o, { x: x + 12, y: y + 12, z: 0, w: 8, d: 8, h: 10 }, C.deskWood);
  isoBox(g, o, { x: x + 2, y: y + 2, z: 10, w: 28, d: 28, h: 2 }, C.deskWood);
  const P = (wx: number, wy: number) => toScreen(o, x + wx, y + wy, 12);
  g.poly([P(8, 8), P(13, 8), P(13, 12), P(8, 12)], C.paper.light);
  g.poly([P(20, 19), P(24, 19), P(24, 24), P(20, 24)], C.paper.light);
  isoBox(g, o, { x: x + 16, y: y + 10, z: 12, w: 2, d: 2, h: 3 }, C.paper); // mug
}

/** Sofa 2 tiles along x, seat facing +y (backrest on the -y side), so a resting mascot faces the viewer. */
export function sofa(g: Grid, o: Origin, x: number, y: number): void {
  const r = C.fabric;
  const back = () => isoBox(g, o, { x: x + 1, y: y + 1, z: 0, w: 30, d: 4, h: 16 }, r);
  if (showsFace(o, "y")) back();
  isoBox(g, o, { x: x + 1, y: y + 5, z: 0, w: 30, d: 10, h: 7 }, r); // seat
  isoBox(g, o, { x: x + 1, y: y + 3, z: 0, w: 3, d: 12, h: 10 }, r); // arm left
  isoBox(g, o, { x: x + 28, y: y + 3, z: 0, w: 3, d: 12, h: 10 }, r); // arm right
  isoLine(g, o, [x + 16, y + 5, 7], [x + 16, y + 15, 7], r.shadow);
  if (!showsFace(o, "y")) back();
}

export function coffeeTable(g: Grid, o: Origin, x: number, y: number): void {
  isoBox(g, o, { x: x + 3, y: y + 3, z: 0, w: 10, d: 10, h: 5 }, C.deskWood);
  isoBox(g, o, { x: x + 6, y: y + 6, z: 5, w: 2, d: 2, h: 2 }, C.paper);
}

export function coffeeMachine(g: Grid, o: Origin, x: number, y: number): void {
  isoBox(g, o, { x: x + 2, y: y + 2, z: 0, w: 12, d: 12, h: 10 }, C.deskWood);
  const tray = () => isoBox(g, o, { x: x + 5, y: y + 9, z: 12, w: 5, d: 3, h: 3 }, C.device);
  if (!showsFace(o, "y")) tray();
  isoBox(g, o, { x: x + 4, y: y + 4, z: 10, w: 8, d: 8, h: 12 }, C.metal);
  if (showsFace(o, "y")) tray();
  if (showsFace(o, "x")) g.set(...px(toScreen(o, x + 12, y + 7, 19)), C.alert.base);
}

export function waterCooler(g: Grid, o: Origin, x: number, y: number): void {
  const tap = () => isoBox(g, o, { x: x + 6, y: y + 12, z: 10, w: 2, d: 1, h: 2 }, C.chair);
  if (!showsFace(o, "y")) tap();
  isoBox(g, o, { x: x + 4, y: y + 4, z: 0, w: 8, d: 8, h: 18 }, C.paper);
  isoBox(g, o, { x: x + 5, y: y + 5, z: 18, w: 6, d: 6, h: 9 }, C.screen);
  if (showsFace(o, "y")) tap();
}

export function plant(g: Grid, o: Origin, x: number, y: number, tall = false): void {
  isoBox(g, o, { x: x + 4, y: y + 4, z: 0, w: 8, d: 8, h: 7 }, C.pot);
  const L = C.leaf;
  const h = tall ? 26 : 16;
  const c = toScreen(o, x + 8, y + 8, 7);
  // Leaf clusters: shaded discs, light on the upper left.
  for (const [dx, dz, rr, col] of [
    [0, h - 6, 5, L.base], [-4, h - 9, 4, L.shadow], [4, h - 10, 4, L.base], [-2, h - 3, 3, L.light], [3, h - 4, 3, L.base], [0, h - 13, 4, L.shadow],
  ] as const) {
    for (let yy = -rr; yy <= rr; yy++)
      for (let xx = -rr; xx <= rr; xx++) if (xx * xx + yy * yy <= rr * rr) g.set(Math.floor(c[0] + dx + xx), Math.floor(c[1] - dz + 7 + yy), xx + yy < -rr / 2 ? L.light : col);
  }
}

/** Entrance mat, 2 tiles along x, flat. */
export function mat(g: Grid, o: Origin, x: number, y: number): void {
  isoBox(g, o, { x: x + 2, y: y + 3, z: 0, w: 28, d: 10, h: 1 }, C.chair, { top: C.chair.base, left: C.chair.shadow, right: C.chair.outline });
  isoLine(g, o, [x + 4, y + 8, 1], [x + 28, y + 8, 1], C.chair.light);
}

/** Draws into a fresh scene-sized layer, outlines it, and stacks it on the scene (painter's order). */
export function layer(scene: Grid, outlineOf: (c: number) => number, draw: (g: Grid) => void): void {
  const g = new Grid(scene.width, scene.height);
  draw(g);
  g.outline(outlineOf);
  scene.blit(g, 0, 0);
}

// ---- prompt-02 pieces (appended to the tileset; see tiles.ts) ----

// Stone pathway: 8-unit slabs in the metal ramp with shadow joints.
export const STONE: Pattern = (wx, wy, above) => {
  const r = C.metal;
  const cell = (x: number, y: number) => `${Math.floor(x / 8)},${Math.floor((y + (Math.floor(x / 8) % 2) * 4) / 8)}`;
  if (cell(wx, wy) !== cell(...above) || mod(wx, 8) < 0.5) return r.shadow;
  return r.base;
};
// Navy carpet (meeting room): base with a sparse light weave.
export const NAVY: Pattern = (wx, wy) => (mod(Math.floor(wx) * 2 + Math.floor(wy) * 3, 9) === 0 ? C.chair.light : C.chair.base);
// Cream checker tiles (lounge).
export const CREAM: Pattern = (wx, wy, above) => {
  const r = C.cream;
  const cell = (x: number, y: number) => `${Math.floor(x / 8)},${Math.floor(y / 8)}`;
  if (cell(wx, wy) !== cell(...above) || mod(wx, 8) < 0.5) return r.shadow;
  return mod(Math.floor(wx / 8) + Math.floor(wy / 8), 2) ? r.light : r.base;
};

export type Facing = "ne" | "nw" | "sw" | "se";
/** The side of a tile behind someone who looks `facing` (where a backrest goes). */
export const BEHIND: Record<Facing, Facing> = { ne: "sw", sw: "ne", nw: "se", se: "nw" };
/** World box of a tile side, `t` units thick, `w` units long, centred on the side. */
function sideBox(side: Facing, t: number, len: number): { x: number; y: number; w: number; d: number } {
  const a = (TILE - len) / 2;
  return {
    ne: { x: a, y: 0, w: len, d: t }, // -y side
    sw: { x: a, y: TILE - t, w: len, d: t }, // +y side
    nw: { x: 0, y: a, w: t, d: len }, // -x side
    se: { x: TILE - t, y: a, w: t, d: len }, // +x side
  }[side];
}

/**
 * Low-back task chair: seat top at z 7, backrest only 4 px higher and 6 units wide, so a seated character stays
 * visible above and beside it. `part` "front" draws only a backrest that stands between the sitter and the viewer.
 */
export function taskChair(g: Grid, o: Origin, facing: Facing, part: "base" | "front"): void {
  const back = BEHIND[facing];
  const towardViewer = back === "sw" || back === "se";
  const b = sideBox(back, 2, 6);
  if (part === "front") {
    if (towardViewer) isoBox(g, o, { ...b, z: 7, h: 4 }, C.chair);
    return;
  }
  isoBox(g, o, { x: 4, y: 4, z: 0, w: 8, d: 8, h: 1 }, C.device);
  isoBox(g, o, { x: 7, y: 7, z: 1, w: 2, d: 2, h: 4 }, C.metal);
  if (!towardViewer) isoBox(g, o, { ...b, z: 7, h: 4 }, C.chair);
  isoBox(g, o, { x: 3, y: 3, z: 5, w: 10, d: 10, h: 2 }, C.chair);
}

/**
 * Armchair facing `facing` (the side its sitter looks at). Drawn in sofa coordinates: u runs sideways, v from the
 * backrest to the front. The two "toward the viewer" facings (sw, se) look like a single sofa piece; the two "away"
 * facings (ne, nw) show their back to the camera, so the base leaves the viewer-side near arm and backrest to the
 * front part, which draws them over the sitter (a near arm; for the away facings also the backrest seen from behind).
 */
export function armchair(g: Grid, o: Origin, facing: Facing, part: "base" | "front", r = C.fabric): void {
  const away = facing === "ne" || facing === "nw";
  const along = facing === "sw" || facing === "ne" ? "x" : "y"; // the axis the backrest lies on
  const box = (u0: number, v0: number, z: number, lu: number, lv: number, h: number) =>
    isoBox(g, o, along === "x" ? { x: u0, y: v0, z, w: lu, d: lv, h } : { x: v0, y: u0, z, w: lv, d: lu, h }, r);
  if (part === "front") {
    box(12, 3, 0, 3, 12, 10); // the near arm
    if (away) box(1, 11, 0, 14, 4, 16); // the backrest, seen from behind
    return;
  }
  if (!away) {
    box(1, 1, 0, 14, 4, 16); // backrest, at the far side
    box(1, 5, 0, 14, 10, 7); // seat, top at z 7
    box(1, 3, 0, 3, 12, 10); // far arm
  } else {
    box(1, 5, 0, 14, 10, 7); // seat
    box(1, 3, 0, 3, 12, 10); // far arm
  }
}

/**
 * Sofa piece in any facing. "sw"/"ne" run along x; "se"/"nw" run along y.
 * "far"/"near": the half at the far or near end of a 2-seat sofa (each has one arm); "single": an armchair.
 * `part` "front" draws the near arm and any backrest between the sitter and the viewer.
 */
export function sofaPiece(g: Grid, o: Origin, facing: Facing, piece: "far" | "near" | "single", part: "base" | "front", r = C.fabric): void {
  const along = facing === "sw" || facing === "ne" ? "x" : "y";
  const away = facing === "ne" || facing === "nw";
  // Box in sofa coordinates (u along the sofa, v from back to front) -> world.
  const box = (u: number, v: number, z: number, lu: number, lv: number, h: number) => {
    if (away) v = TILE - v - lv;
    isoBox(g, o, along === "x" ? { x: u, y: v, z, w: lu, d: lv, h } : { x: v, y: u, z, w: lv, d: lu, h }, r);
  };
  const farArm = piece !== "near";
  const nearArm = piece !== "far";
  const u0 = farArm ? 1 : 0;
  const u1 = nearArm ? 15 : 16;
  const back = () => box(u0, 1, 0, u1 - u0, 4, 16);
  if (part === "front") {
    if (nearArm) box(12, 3, 0, 3, 12, 10);
    if (away) back();
    return;
  }
  if (!away) back();
  box(u0, 5, 0, u1 - u0, 10, 7); // seat, top at z 7
  if (farArm) box(1, 3, 0, 3, 12, 10);
}

/**
 * Glass partition on a tile's back ("x": -y side) or left ("y": -x side) edge: thin light posts and rails, no fill and
 * no outline, one pale streak per pane.
 */
export function glass(g: Grid, o: Origin, side: "x" | "y"): void {
  const H = 22;
  const box = (a: number, z: number, len: number, h: number) =>
    isoBox(g, o, side === "x" ? { x: a, y: 0, z, w: len, d: 1, h } : { x: 0, y: a, z, w: 1, d: len, h }, C.metal);
  box(0, 0, 1, H); // posts
  box(15, 0, 1, H);
  box(0, H - 1, TILE, 1); // top rail
  box(0, 0, TILE, 1); // bottom rail
  // No dark outline: a light frame reads as glass, a dark one as a cabinet.
  const P = (a: number, z: number) => (side === "x" ? toScreen(o, a, 0.5, z) : toScreen(o, 0.5, a, z));
  const [ax, ay] = P(5, 7);
  const [bx, by] = P(8, 15);
  const n = Math.round(Math.abs(by - ay));
  for (let i = 0; i <= n; i++) g.set(Math.floor(ax + ((bx - ax) * i) / n), Math.floor(ay + ((by - ay) * i) / n), C.paper.light);
}

/**
 * Half wall on a tile's back ("x": -y side) or left ("y": -x side) edge: a waist-high solid partition, one tile long,
 * with a cap course and a skirting shadow. Height 16 px: a third of the 48 px back wall, low enough that a character
 * standing behind it keeps its head and shoulders.
 */
export function halfWall(g: Grid, o: Origin, side: "x" | "y", ramp: Ramp): void {
  const H = 14;
  const T = 2;
  if (side === "x") {
    isoBox(g, o, { x: 0, y: -T, z: 0, w: TILE, d: T, h: H }, ramp, undefined, true);
    isoBox(g, o, { x: 0, y: -T - 1, z: H, w: TILE, d: T + 2, h: 2 }, ramp, { top: ramp.light, left: ramp.base, right: ramp.shadow }, true, true);
    const y = showsFace(o, "y") ? 0 : -T;
    isoLine(g, o, [0, y, 1], [TILE, y, 1], ramp.shadow);
  } else {
    isoBox(g, o, { x: -T, y: 0, z: 0, w: T, d: TILE, h: H }, ramp, undefined, true);
    isoBox(g, o, { x: -T - 1, y: 0, z: H, w: T + 2, d: TILE, h: 2 }, ramp, { top: ramp.light, left: ramp.base, right: ramp.shadow }, true, true);
    const x = showsFace(o, "x") ? 0 : -T;
    isoLine(g, o, [x, 0, 1], [x, TILE, 1], ramp.outline);
  }
}

/** Low wall on a tile's front edge ("x": +y side, "y": +x side), cut down like the references' front walls. */
export function lowWall(g: Grid, o: Origin, side: "x" | "y", ramp: Ramp): void {
  if (side === "x") isoBox(g, o, { x: 0, y: TILE - 3, z: 0, w: TILE, d: 3, h: 6 }, ramp, undefined, true);
  else isoBox(g, o, { x: TILE - 3, y: 0, z: 0, w: 3, d: TILE, h: 6 }, ramp, undefined, true);
}

/** Door frame in a front wall on the tile's +x edge: two posts and a lintel around an open doorway. */
export function doorFrame(g: Grid, o: Origin, ramp: Ramp): void {
  isoBox(g, o, { x: TILE - 3, y: 1, z: 0, w: 3, d: 2, h: 30 }, ramp);
  isoBox(g, o, { x: TILE - 3, y: TILE - 3, z: 0, w: 3, d: 2, h: 30 }, ramp);
  isoBox(g, o, { x: TILE - 3, y: 1, z: 30, w: 3, d: TILE - 2, h: 4 }, ramp);
}

/** Reception counter, 2 tiles along x, with a small sign (a door and an arrow) on top. */
export function receptionDesk(g: Grid, o: Origin): void {
  const r = C.deskWood;
  isoBox(g, o, { x: 2, y: 4, z: 0, w: 28, d: 10, h: 12 }, r);
  isoBox(g, o, { x: 1, y: 3, z: 12, w: 30, d: 12, h: 2 }, r);
  if (showsFace(o, "y")) isoLine(g, o, [3, 14, 4], [29, 14, 4], r.shadow);
  // Sign plaque standing on the counter.
  isoBox(g, o, { x: 18, y: 8, z: 14, w: 10, d: 2, h: 8 }, C.paper);
  if (!showsFace(o, "y")) return;
  const p = (a: number, z: number) => toScreen(o, 18 + a, 10, 14 + z);
  g.poly([p(2, 1), p(5, 1), p(5, 7), p(2, 7)], C.chair.base); // door
  isoLine(g, o, [24, 10, 18], [27, 10, 18], C.code.shadow); // arrow out
  g.set(...px(toScreen(o, 26, 10, 19)), C.code.shadow);
  g.set(...px(toScreen(o, 26, 10, 17)), C.code.shadow);
}

// Sign icons, 7x5, drawn on a plaque on a back wall ('#' = the icon colour).
const SIGNS = {
  code: ["..#...#", ".#...#.", "#...#.#", ".#.#.#.", "..#...#"], // </> 
  board: ["#######", "#.....#", "#.##..#", "#....##", "#######"],
  book: [".##.##.", "#..#..#", "#..#..#", "#..#..#", ".##.##."],
  cup: ["#####..", "#...###", "#...#.#", "#...###", ".###..."],
  flask: ["...#...", "...#...", "..#.#..", ".#...#.", "#######"], // Erlenmeyer: neck, flare, flat base
  magnifier: ["..###..", ".#...#.", ".#...#.", "..###..", "....##."], // lens ring, handle at lower right
  compass: ["...#...", "..#.#..", ".#...#.", "#.....#", "#.###.#"], // drafting compass: hinge, two legs, small arc
} as const;

/** Sign plaque on a back wall ("x": the ty = 0 wall, "y": the tx = 0 wall), at eye height, with a department icon. */
export function sign(g: Grid, o: Origin, side: "x" | "y", icon: keyof typeof SIGNS): void {
  const P = (a: number, z: number): [number, number] => (side === "x" ? toScreen(o, 3 + a, 0.5, z) : toScreen(o, 0.5, 3 + a, z));
  g.poly([P(0, 26), P(10, 26), P(10, 37), P(0, 37)], C.deskWood.outline);
  if (!showsFace(o, side === "x" ? "y" : "x")) {
    g.poly([P(1, 27), P(9, 27), P(9, 36), P(1, 36)], C.deskWood.base);
    return;
  }
  g.poly([P(1, 27), P(9, 27), P(9, 36), P(1, 36)], C.paper.light);
  SIGNS[icon].forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch !== "#") return;
      const [x, y] = P(1.5 + i, 34 - j - 1);
      g.set(Math.floor(x), Math.floor(y), C.chair.base);
    }),
  );
}

/**
 * Freestanding department sign: a small plaque on a post, standing on the floor of a room with no drawn wall.
 * The post is 2 units square; the wall sign's 10x11 plaque face sits on it. The whole piece is 34 px tall with its
 * outline and 14 px wide, so it fits one 16x16 tile and does not tower over the 1-tile furniture.
 */
export function signStand(g: Grid, o: Origin, icon: keyof typeof SIGNS): void {
  isoBox(g, o, { x: 7, y: 7, z: 0, w: 2, d: 2, h: 17 }, C.metal); // post
  isoBox(g, o, { x: 3, y: 7, z: 17, w: 10, d: 2, h: 11 }, C.deskWood); // plaque body
  if (!showsFace(o, "y")) return;
  const P = (a: number, z: number): [number, number] => toScreen(o, 3 + a, 9, z);
  g.poly([P(0, 17), P(10, 17), P(10, 28), P(0, 28)], C.deskWood.outline); // frame
  g.poly([P(1, 18), P(9, 18), P(9, 27), P(1, 27)], C.paper.light); // face
  SIGNS[icon].forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch !== "#") return;
      const [x, y] = P(1.5 + i, 25 - j);
      g.set(Math.floor(x), Math.floor(y), C.chair.base);
    }),
  );
}

/** Dark-screen monitor standing at height z, screen facing +y; returns nothing (the screen content is a separate overlay). */
export function darkMonitor(g: Grid, o: Origin, x: number, y: number, z: number): void {
  isoBox(g, o, { x: x + MON.w / 2 - 2, y: y + 1, z, w: 4, d: 3, h: 1 }, C.metal);
  isoBox(g, o, { x: x + MON.w / 2 - 0.5, y: y + 1, z: z + 1, w: 1, d: 1, h: 2 }, C.metal);
  isoBox(g, o, { x, y, z: z + 3, w: MON.w, d: 1, h: MON.h }, C.device);
  if (showsFace(o, "y")) g.poly(screenQuad(o, x, y, z), C.void.base);
}

/** Monitor size (world units) and its screen inset. */
export const MON = { w: 12, h: 9 } as const;

/** Screen polygon of a dark monitor standing at (x, y, z), in screen pixels. */
export function screenQuad(o: Origin, x: number, y: number, z: number): [number, number][] {
  const p = (wx: number, wz: number) => toScreen(o, x + wx, y + 1, z + 3 + wz);
  return [p(1, 1), p(MON.w - 1, 1), p(MON.w - 1, MON.h - 1), p(1, MON.h - 1)];
}

/** Workstation for prompt-02: the desk with two dark monitors (one per seat), each showing the seated agent's work. */
export const WORKSTATION_MONITORS = [3, 17] as const; // x of each monitor; seats are the tiles at tx and tx + 1 on the +y side
export function darkWorkstation(g: Grid, o: Origin): void {
  desk(g, o, 0, 0);
  for (const x of WORKSTATION_MONITORS) darkMonitor(g, o, x, 4, 13);
}

// ---- Break room: TV wall, game console, lava lamp, bean bag, arcade cabinet ----

/** Wall-mounted TV on low legs, 2 tiles along x, screen facing +y. `glow` tints the picture. */
export function tv(g: Grid, o: Origin, x: number, y: number, glow: Ramp = C.screen): void {
  const stand = C.device;
  isoBox(g, o, { x: x + 3, y: y + 8, z: 0, w: 2, d: 2, h: 9 }, C.metal); // left leg
  isoBox(g, o, { x: x + 27, y: y + 8, z: 0, w: 2, d: 2, h: 9 }, C.metal); // right leg
  isoBox(g, o, { x: x + 2, y: y + 6, z: 9, w: 28, d: 3, h: 19 }, stand); // bezel
  if (!showsFace(o, "y")) return;
  // The picture sits on the bezel's +y face, inset one unit.
  const p = (wx: number, wz: number) => toScreen(o, x + wx, y + 9, 11 + wz);
  g.poly([p(4, 0), p(26, 0), p(26, 15), p(4, 15)], glow.base);
  // Two scan bands and a bright corner read as a picture at 1x.
  g.poly([p(4, 5), p(26, 5), p(26, 8), p(4, 8)], glow.light);
  g.poly([p(16, 0), p(19, 0), p(19, 4), p(16, 4)], C.spark.light);
  g.poly([p(22, 11), p(26, 11), p(26, 15), p(22, 15)], glow.shadow);
  // Power light on the bezel's bottom right.
  g.set(...px(toScreen(o, x + 27, y + 9, 10)), C.code.light);
}

/** Game console: 2 tiles along x: the box, its disc slot and two pads on the floor in front. */
export function console(g: Grid, o: Origin, x: number, y: number): void {
  const body = C.device;
  const front = showsFace(o, "y");
  const box = () => {
    isoBox(g, o, { x: x + 5, y: y + 2, z: 0, w: 18, d: 7, h: 6 }, body);
    isoBox(g, o, { x: x + 7, y: y + 3, z: 6, w: 7, d: 4, h: 1 }, C.metal); // vent plate
  };
  if (front) {
    box();
    isoLine(g, o, [x + 8, y + 9, 3], [x + 20, y + 9, 3], body.outline); // disc slot
    isoLine(g, o, [x + 18, y + 9, 5], [x + 20, y + 9, 5], C.code.light); // LED
  }
  // Two pads on the floor in front, each with a stick and a button.
  for (const [dx, clean] of [
    [5, false],
    [18, true],
  ] as const) {
    isoBox(g, o, { x: x + dx, y: y + 11, z: 0, w: 7, d: 4, h: 2 }, C.chair);
    g.set(...px(toScreen(o, x + dx + 2, y + 12.5, 2)), C.metal.light); // stick
    g.set(...px(toScreen(o, x + dx + 5, y + 13, 2)), clean ? C.code.light : C.alert.base); // button
  }
  if (!front) box();
}

/**
 * Lava lamp: metal base and cap, a slender glass cone drawn row by row in screen space, and wax blobs inside.
 * The glass is cool (the screen ramp) so the warm wax stands out; a warm glass reads as a candle.
 * `phase` 0-2 moves the wax up the cone.
 */
export function lavaLamp(g: Grid, o: Origin, x: number, y: number, phase = 0): void {
  const base = C.metal;
  const glass = C.screen;
  isoBox(g, o, { x: x + 4, y: y + 4, z: 0, w: 8, d: 8, h: 2 }, base); // foot
  isoBox(g, o, { x: x + 5, y: y + 5, z: 2, w: 6, d: 6, h: 2 }, base); // collar
  const [cxs, bys] = toScreen(o, x + 8, y + 8, 4);
  const cx = Math.floor(cxs);
  const by = Math.floor(bys);
  const H = 20; // glass height in px
  // Slender cone: widest at the foot, narrowing steadily to a thin neck.
  const halfAt = (row: number) => Math.max(1, Math.round(4.6 - 3.4 * (row / (H - 1))));
  for (let row = 0; row < H; row++) {
    const half = halfAt(row);
    for (let dx = -half; dx <= half; dx++) {
      // Glass: lit on the left, darker on the right, never brighter than the wax.
      const col = dx <= -half + 1 ? glass.light : dx >= half - 1 ? glass.shadow : glass.base;
      g.set(cx + dx, by - row, col);
    }
  }
  // Wax: a pool at the foot and two masses climbing, each clipped to the glass width.
  const wax = (z0: number, r: number, dx0: number, top: Ramp) => {
    for (let dy = -r; dy <= r; dy++) {
      const row = Math.round(z0) + dy;
      if (row < 0 || row >= H) continue;
      const half = halfAt(row) - 1;
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const px2 = cx + dx0 + dx;
        if (Math.abs(px2 - cx) > half) continue;
        g.set(px2, by - row, dy < 0 ? C.pot.light : dy > 0 ? C.pot.shadow : top.base);
      }
    }
  };
  wax(2 + ((phase * 2) % 3), 2, -1, C.pot); // pool at the bottom
  wax(11 - (phase % 2), 2, 1, C.pot); // main rising mass
  wax(16 + ((phase * 2) % 2), 1, -1, C.pot); // small blob near the neck
  isoBox(g, o, { x: x + 7, y: y + 7, z: 24, w: 2, d: 2, h: 2 }, base); // cap
}

/**
 * Bean bag: a squashed dome. Each floor pixel inside the ellipse rises to the dome height there, then every pixel is
 * shaded by its height (dark at the hem, lit at the crown) and by which side it faces.
 */
export function beanBag(g: Grid, o: Origin, x: number, y: number, ramp: Ramp = C.fabric): void {
  const [cxs, bys] = toScreen(o, x + 8, y + 8, 0);
  const cx = Math.floor(cxs);
  const by = Math.floor(bys);
  const rx = 13;
  const ry = 6;
  const h = 7; // crown at seat height: a sitter's body rests 7 px above the floor
  for (let yy = -ry; yy <= ry; yy++)
    for (let xx = -rx; xx <= rx; xx++) {
      const n = Math.hypot(xx / rx, yy / ry);
      if (n > 1) continue;
      const H = Math.round(h * Math.sqrt(1 - n * n));
      for (let z = 0; z <= H; z++) {
        const t = H === 0 ? 1 : z / H;
        // Height bands: dark hem, base body, lit crown. The left half catches the light.
        const col =
          t > 0.82 ? (xx < 1 ? ramp.light : ramp.base) : t > 0.45 ? (xx > 4 ? ramp.shadow : ramp.base) : xx > 2 ? ramp.shadow : ramp.base;
        g.set(cx + xx, by + yy - z, col);
      }
    }
  // The gathered seam at the front where the fabric spills.
  if (showsFace(o, "y")) {
    const [sx, sy] = px(toScreen(o, x + 13, y + 11));
    const [tx, ty] = px(toScreen(o, x + 10.5, y + 13.5));
    for (let z = 0; z < 4; z++) g.set(sx, sy - z, ramp.outline);
    for (let z = 0; z < 3; z++) g.set(tx, ty - z, ramp.shadow);
  }
}

/**
 * Arcade cabinet: one tall body, 1 tile along x, with everything painted on its front (+y) face: a lit marquee strip
/**
 * Arcade cabinet: 1 tile along x. One dark body with a marquee at the head, a bright screen, and a control panel that
 * protrudes on the +y side. That notch in the silhouette is what makes it read as a cabinet rather than a bin.
 */
export function arcade(g: Grid, o: Origin, x: number, y: number): void {
  const body = C.chair;
  const dk = C.device;
  const dark = { top: body.shadow, left: body.base, right: body.shadow };
  const P = (wy: number, wx: number, wz: number) => toScreen(o, x + wx, y + wy, wz);
  /** A rectangle on the plane y = `wy`. */
  const face = (wy: number, x0: number, z0: number, x1: number, z1: number, c: number) =>
    g.poly([P(wy, x0, z0), P(wy, x1, z0), P(wy, x1, z1), P(wy, x0, z1)], c);

  const front = showsFace(o, "y");
  const panel = () => isoBox(g, o, { x: x + 2, y: y + 10, z: 8, w: 12, d: 3, h: 2 }, dk);
  if (!front) panel();
  isoBox(g, o, { x: x + 3, y: y + 5, z: 0, w: 10, d: 6, h: 27 }, body, dark);
  if (!front) return;
  panel();

  const F = y + 11; // the body front face
  // Marquee: bright panel near the top.
  face(F, 4, 20, 12, 26, dk.base);
  face(F, 5, 21, 8, 25, C.spark.base);
  face(F, 9, 21, 11, 25, C.code.base);
  // Screen: dark bezel, then the picture.
  face(F, 3, 11, 13, 19, dk.shadow);
  face(F, 4, 12, 12, 18, C.screen.base);
  face(F, 4, 15, 12, 16, C.screen.light);
  g.set(...px(P(F, 6, 14)), C.spark.light);
  g.set(...px(P(F, 7, 17)), C.code.base);
  // Coin slot: one bright line, no grey blocks.
  face(F, 5, 4, 11, 6, dk.base);
  g.set(...px(P(F, 8, 5)), C.spark.light);
  // Joystick and buttons, sitting on the panel top face.
  g.set(...px(P(y + 12, 4, 10)), C.metal.light);
  g.set(...px(P(y + 12, 8, 10)), C.alert.light);
  g.set(...px(P(y + 12, 10, 10)), C.code.light);
}

// ---- prompt-05: department wall themes, seamless runs, walkway floors and twelve room props ----

/** A department's wall look; the hall is the neutral wall of the corridor and the front walkways. */
export type WallTheme = "research" | "conference" | "architecture" | "lounge" | "engineering" | "qa" | "reception" | "hall";
export type BackTheme = "research" | "conference" | "architecture" | "lounge" | "hall";
/** Half-wall themes, one per department, in tile order. */
export const HALF_THEMES: readonly WallTheme[] = ["research", "conference", "architecture", "lounge", "engineering", "qa", "reception"];
/** Back-wall themes: the rooms that touch the ty = 0 or tx = 0 edge, and the hall, in tile order. */
export const BACK_THEMES: readonly BackTheme[] = ["research", "conference", "architecture", "lounge", "hall"];

type Ink = { face: number; dark: number; light: number };
/** A ramp as it reads on a face: the lit +y plane (base) or the shaded +x plane (shadow), with a darker and a lighter ink. */
const inkOf = (r: Ramp, shaded: boolean): Ink => (shaded ? { face: r.shadow, dark: r.outline, light: r.base } : { face: r.base, dark: r.shadow, light: r.light });
const turnOf = (o: Origin) => o.rotation?.turn ?? 0;
/** Ink for a piece's front (+y) or back (-y) face, on whichever plane its facing turns that face to. */
const frontInk = (o: Origin, r: Ramp) => inkOf(r, turnOf(o) === 1);
const backInk = (o: Origin, r: Ramp) => inkOf(r, turnOf(o) === 3);
/** Whether a piece's +x end is the end nearer the camera (the SW and NW views); the -x end is nearer in SE and NE. */
const highXNear = (o: Origin) => turnOf(o) === 0 || turnOf(o) === 3;

/** Where a wall on `side` shows its long face: the plane (0, or -t for the back) and whether that is the shaded plane. */
function wallFace(o: Origin, side: "x" | "y", t: number): { at: number; shaded: boolean } | null {
  const shaded = (side === "x") === (turnOf(o) % 2 === 1);
  const normal = side === "x" ? "y" : "x";
  if (showsFace(o, normal)) return { at: 0, shaded };
  if (showsBack(o, normal)) return { at: -t, shaded };
  return null;
}

/** A point on an upright face: `a` runs along it (world x for an "x" face on the plane y = at, world y for a "y" face), `z` up. */
type FacePt = (a: number, z: number) => [number, number];
const facePt = (o: Origin, side: "x" | "y", at: number): FacePt => (a, z) => (side === "x" ? toScreen(o, a, at, z) : toScreen(o, at, a, z));
const fill = (g: Grid, P: FacePt, a0: number, z0: number, a1: number, z1: number, c: number) => g.poly([P(a0, z0), P(a1, z0), P(a1, z1), P(a0, z1)], c);
function stroke(g: Grid, P: FacePt, a0: number, z0: number, a1: number, z1: number, c: number): void {
  const [ax, ay] = P(a0, z0);
  const [bx, by] = P(a1, z1);
  const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
  for (let i = 0; i <= n; i++) g.set(Math.floor(ax + ((bx - ax) * i) / n), Math.floor(ay + ((by - ay) * i) / n), c);
}

/** A line along a whole wall face at height z, half a unit short of each end so it never pokes past a closed end. */
const along = (g: Grid, P: FacePt, z: number, c: number) => stroke(g, P, 0.5, z, TILE - 0.5, z, c);

type Paint = (g: Grid, P: FacePt, shaded: boolean) => void;
export type PartitionTheme = WallTheme | keyof typeof expansionWalls;
type PartitionFinish = { ramp: Ramp; skirt?: Ramp; paint?: Paint };
const PARTITION_H = 14;

/** Each department's half-wall face. Patterns repeat within 16 units and keep off the tile ends, so a run lines up. */
const HALF_FACE: Record<WallTheme, PartitionFinish> = {
  // Library: dark wood panels, a groove every 8 units, a lit top rail.
  research: {
    ramp: C.floorWood,
    paint: (g, P, s) => {
      const k = inkOf(C.floorWood, s);
      for (const a of [4, 12]) stroke(g, P, a, 2, a, 10, k.dark);
      along(g, P, 11, k.light);
    },
  },
  // Conference: the blue wall over a navy wainscot.
  conference: {
    ramp: C.blueWall,
    skirt: C.chair,
    paint: (g, P, s) => {
      const n = inkOf(C.chair, s);
      fill(g, P, 0, 0, TILE, 6, n.face);
      along(g, P, 6, n.light);
    },
  },
  // Architecture: drafting grey with a blueprint rule and its ticks.
  architecture: {
    ramp: C.metal,
    paint: (g, P, s) => {
      const b = inkOf(C.blueWall, s);
      along(g, P, 7, b.face);
      for (const a of [2, 6, 10, 14]) stroke(g, P, a, 7, a, a % 8 === 6 ? 10 : 9, b.face);
    },
  },
  // Lounge: terracotta with cream pinstripes.
  lounge: { ramp: C.pot, paint: (g, P, s) => { for (const a of [4, 12]) stroke(g, P, a, 3, a, 12, inkOf(C.cream, s).light); } },
  engineering: { ramp: C.cream },
  // QA: teal lab tiles with light grout, the middle course offset.
  qa: {
    ramp: C.fabric,
    paint: (g, P, s) => {
      const k = inkOf(C.fabric, s);
      for (const z of [5, 10]) along(g, P, z, k.light);
      for (const a of [4, 12]) {
        stroke(g, P, a, 1, a, 5, k.light);
        stroke(g, P, a, 10, a, 13.5, k.light);
      }
      stroke(g, P, 8, 5, 8, 10, k.light);
    },
  },
  // Reception: navy with a gold line.
  reception: { ramp: C.chair, paint: (g, P, s) => along(g, P, 9, inkOf(C.spark, s).face) },
  hall: { ramp: C.cream },
};

function partitionFinish(theme: PartitionTheme): PartitionFinish {
  const existing = HALF_FACE[theme as WallTheme];
  if (existing) return existing;
  const finish: WallFinish = expansionWalls[theme as keyof typeof expansionWalls];
  return {
    ramp: finish.upper, skirt: finish.wainscot,
    paint: (g, P, shaded) => {
      const skirt = finish.wainscot;
      const top = skirt ? 5 : 1;
      finish.paint?.(g, (a, z) => P(a, top + z * (PARTITION_H - 1 - top) / 48), shaded);
      if (skirt) {
        const ink = inkOf(skirt, shaded);
        fill(g, P, 0, 0, TILE, 4, ink.face);
        if (finish.grooves) for (const a of [4, 12]) stroke(g, P, a, 1, a, 4, ink.dark);
        along(g, P, 4, inkOf(C.cream, shaded).light);
      }
    },
  };
}

/**
 * A department's half wall on a tile's back ("x") or left ("y") edge: the shape of `halfWall` (14 px body, 2 units thick)
 * with the room's own face and the cream cap every department shares.
 */
export function themedHalfWall(
  g: Grid, o: Origin, side: "x" | "y", theme: PartitionTheme, ext: { lo?: boolean; hi?: boolean } = {}, floor?: Pattern,
): void {
  const th = partitionFinish(theme);
  const T = 2;
  const H = PARTITION_H;
  if (floor) fillTop(g, o, 0, 0, side === "x" ? TILE : 2, side === "x" ? 2 : TILE, floor);
  // `ext`: the cap runs one unit past the low or high end, where a crossing half wall meets this one, so the two caps meet square.
  const a0 = ext.lo ? -1 : 0;
  const len = TILE - a0 + (ext.hi ? 1 : 0);
  isoBox(g, o, side === "x" ? { x: 0, y: -T, z: 0, w: TILE, d: T, h: H } : { x: -T, y: 0, z: 0, w: T, d: TILE, h: H }, th.ramp, undefined, true);
  isoBox(g, o, side === "x" ? { x: a0, y: -T - 1, z: H, w: len, d: T + 2, h: 2 } : { x: -T - 1, y: a0, z: H, w: T + 2, d: len, h: 2 }, C.cream, { top: C.cream.light, left: C.cream.base, right: C.cream.shadow }, true, true);
  const f = wallFace(o, side, T);
  if (!f) return;
  const base = facePt(o, side, f.at);
  // The brick pattern must run the same way in the world whichever facing draws it, or a run of two facings shows a
  // phase break (a 1px line) at the joint. Sample it in the face's world direction, not the tile's local one.
  const P = faceMirrored(o, side) ? (a: number, z: number) => base(TILE - a, z) : base;
  th.paint?.(g, P, f.shaded);
  along(g, P, 1, inkOf(th.skirt ?? th.ramp, f.shaded).dark); // skirting
}

/** Whether drawing a face locally at increasing `a` runs the pattern toward the negative world axis (a turned tile). */
export function faceMirrored(o: Origin, side: "x" | "y"): boolean {
  const turn = o.rotation?.turn ?? 0;
  return turn === 2 || (side === "x" ? turn === 1 : turn === 3);
}

/**
 * Repaint a joined half wall's cap over the tile's baked outline, after the outline pass: the end it shares with its
 * run borders a wall, not empty space, so its end outline and shading must not show whichever piece is drawn on top.
 * The cap is drawn one unit further at each joined end than the tile draws it, and a short top-only strip there hides
 * the outline the pass ringed just beyond it. A free end is untouched.
 */
export function repaintHalfWallCap(g: Grid, o: Origin, side: "x" | "y", ext: { lo?: boolean; hi?: boolean }): void {
  const T = 2;
  const H = PARTITION_H;
  const top = { top: C.cream.light, left: C.cream.light, right: C.cream.light };
  const a0 = ext.lo ? -2 : 0;
  const len = TILE - a0 + (ext.hi ? 2 : 0);
  const box = side === "x"
    ? { x: a0, y: -T - 1, z: H, w: len, d: T + 2, h: 2 }
    : { x: -T - 1, y: a0, z: H, w: T + 2, d: len, h: 2 };
  isoBox(g, o, box, C.cream, { top: C.cream.light, left: C.cream.base, right: C.cream.shadow }, true, true);
  isoBox(g, o, { ...box, z: H + 2, h: 0 }, C.cream, top);
  const z = H + 2;
  // The top-only strip covers the outline ring beside each joined end; four units is enough to hide it under the run.
  // Its back edge stays on the cap's own back edge (y/x = -T-1): running it one unit further back erases the run's top
  // outline there, and the cream then shows a 1 px bump above the piece beside it. In front it still runs one unit on.
  if (ext.lo) {
    if (side === "x") isoBox(g, o, { x: a0, y: -T - 1, z, w: 4, d: T + 3, h: 0 }, C.cream, top);
    else isoBox(g, o, { x: -T - 1, y: a0, z, w: T + 3, d: 4, h: 0 }, C.cream, top);
  }
  if (ext.hi) {
    const end = a0 + len;
    if (side === "x") isoBox(g, o, { x: end - 4, y: -T - 1, z, w: 4, d: T + 3, h: 0 }, C.cream, top);
    else isoBox(g, o, { x: -T - 1, y: end - 4, z, w: T + 3, d: 4, h: 0 }, C.cream, top);
  }
}

/**
 * Where two half walls meet at a right angle, drawn as one L so no outline runs through the corner: an arm on the tile's
 * back edge (it also fills the corner square) and one on its left edge, the farther arm first, then one cream cap over both.
 */
export function themedHalfCorner(g: Grid, o: Origin, theme: PartitionTheme, floor?: Pattern, ext: CornerExt = {}): void {
  const th = partitionFinish(theme);
  const T = 2;
  if (floor) {
    fillTop(g, o, 0, 0, TILE, 2, floor);
    fillTop(g, o, 0, 0, 2, TILE, floor);
  }
  const arms = cornerArms(o, ext);
  for (const arm of arms) {
    isoBox(g, o, arm.body, th.ramp, undefined, true);
    const f = wallFace(o, arm.side, T);
    if (!f) continue;
    const base = facePt(o, arm.side, f.at);
    // Same world-aligned pattern as a straight piece, so the arm's bricks match the run it meets.
    const P = faceMirrored(o, arm.side) ? (a: number, z: number) => base(TILE - a, z) : base;
    th.paint?.(g, P, f.shaded);
    along(g, P, 1, inkOf(th.skirt ?? th.ramp, f.shaded).dark); // skirting
  }
  paintCornerCaps(g, o, arms);
}

/** Which arm ends of a corner run on into a wall ahead: x = the back-edge arm, y = the left-edge arm. */
export type CornerExt = { x?: boolean; y?: boolean };

/** The two arms of a half-wall corner, farther from the camera first. A joining arm's cap runs one unit further. */
function cornerArms(o: Origin, ext: CornerExt) {
  const T = 2;
  const H = PARTITION_H;
  return [
    { side: "x" as const, body: { x: -T, y: -T, z: 0, w: TILE + T, d: T, h: H }, cap: { x: -T - 1, y: -T - 1, z: H, w: TILE + T + 1 + (ext.x ? 1 : 0), d: T + 2, h: 2 }, mid: [7, -1] },
    { side: "y" as const, body: { x: -T, y: 0, z: 0, w: T, d: TILE, h: H }, cap: { x: -T - 1, y: 1, z: H, w: T + 2, d: TILE - 1 + (ext.y ? 1 : 0), h: 2 }, mid: [-1, 8] },
  ].sort((a, b) => toScreen(o, a.mid[0], a.mid[1])[1] - toScreen(o, b.mid[0], b.mid[1])[1]);
}

/** One cream cap over both arms, the tops painted last so neither arm's side face shows across the other's top. */
function paintCornerCaps(g: Grid, o: Origin, arms: ReturnType<typeof cornerArms>): void {
  const cap = { top: C.cream.light, left: C.cream.base, right: C.cream.shadow };
  for (const arm of arms) isoBox(g, o, arm.cap, C.cream, cap, true, true);
  for (const arm of arms) isoBox(g, o, { ...arm.cap, z: PARTITION_H + 2, h: 0 }, C.cream, { top: cap.top, left: cap.top, right: cap.top });
}

/**
 * Repaint a joined corner's caps over the tile's baked outline. The joining end of a cap borders the wall it meets,
 * not empty space, so neither its outline nor its end face may show: drawing the caps again after outlining hides
 * the end they share with the run, while the caps' true outside edges keep the outline drawn around them.
 */
export function repaintHalfCornerCaps(g: Grid, o: Origin, ext: CornerExt): void {
  // One unit further again at each joined end: the extra cream covers the end outline the outline pass baked just
  // beyond the cap, and its own edge has no outline, because it lies on the wall the cap meets.
  const arms = cornerArms(o, ext).map((arm) => {
    if (arm.side === "x" && ext.x) return { ...arm, cap: { ...arm.cap, w: arm.cap.w + 1 } };
    if (arm.side === "y" && ext.y) return { ...arm, cap: { ...arm.cap, d: arm.cap.d + 1 } };
    return arm;
  });
  paintCornerCaps(g, o, arms);
  // The outline pass also ringed the cap's outer top edge beside the joined end, where it borders the wall it meets
  // rather than empty space. A short top-only cream strip there hides that ring without touching the free edge. It
  // stops at the cap's own back edge (one unit less than the cap's front extension), or it would paint out the run's
  // top outline and show a 1 px cream bump where the cap meets the piece beside it.
  const all = { top: C.cream.light, left: C.cream.light, right: C.cream.light };
  const z = PARTITION_H + 2;
  for (const arm of arms) {
    if (arm.side === "x" && ext.x) isoBox(g, o, { x: arm.cap.x + arm.cap.w - 8, y: arm.cap.y, z, w: 9, d: arm.cap.d + 1, h: 0 }, C.cream, all);
    if (arm.side === "y" && ext.y) isoBox(g, o, { x: arm.cap.x, y: arm.cap.y + arm.cap.d - 8, z, w: arm.cap.w + 1, d: 9, h: 0 }, C.cream, all);
  }
}

/** Each back wall: the upper wall, a 16 px wainscot (none in the hall) and an optional pattern on the upper wall. */
function courses(ramp: Ramp, height: number, width: number): Paint {
  return (g, P, shaded) => {
    const mortar = inkOf(ramp, shaded).dark;
    for (let z = 2, row = 0; z < 47; z += height, row++) {
      along(g, P, z, mortar);
      for (let a = row % 2 ? width / 2 : 0.5; a < TILE; a += width)
        stroke(g, P, a, z, a, Math.min(47, z + height), mortar);
    }
  };
}

function ribs(ramp: Ramp, spacing: number): Paint {
  return (g, P, shaded) => {
    for (let a = 1; a < TILE; a += spacing) {
      stroke(g, P, a, 2, a, 47, inkOf(ramp, shaded).dark);
      stroke(g, P, a + 1, 2, a + 1, 47, inkOf(ramp, shaded).light);
    }
  };
}

export const collectionWalls = {
  exposed_brick: {upper:C.pot, paint:courses(C.pot,5,8)},
  timber_slats: {upper:C.deskWood, paint:ribs(C.floorWood,4)},
  acoustic_panels: {upper:C.carpet, paint:courses(C.carpet,14,8)},
  board_formed_concrete: {upper:C.blueTile, paint:courses(C.metal,7,16)},
  subway_tile: {upper:C.paper, paint:courses(C.metal,4,8)},
  corrugated_steel: {upper:C.metal, paint:ribs(C.blueTile,3)},
  wainscoting: {upper:C.paper, wainscot:C.deskWood, grooves:true},
  fluted_plaster: {upper:C.cream, paint:ribs(C.cream,5)},
  stacked_stone: {upper:C.blueTile, paint:courses(C.blueTile,3,8)},
  perforated_metal: {upper:C.metal, paint: (g: Grid,P: FacePt,s: boolean) => {
    for(let z=3;z<47;z+=4) for(let a=1;a<16;a+=4) stroke(g,P,a,z,a+0.5,z,inkOf(C.metal,s).dark);
  }},
};
type WallFinish = { upper: Ramp; wainscot?: Ramp; grooves?: boolean; paint?: Paint };

const horizontalJoints = (ramp: Ramp, spacing: number, start = 4): Paint => (g, P, shaded) => {
  const ink = inkOf(ramp, shaded);
  for (let z = start; z < 47; z += spacing) {
    along(g, P, z, ink.dark);
    along(g, P, z + 1, ink.light);
  }
};

const framedPanels = (rim: Ramp, field: Ramp, spacing: number): Paint => (g, P, shaded) => {
  const edge = inkOf(rim, shaded);
  const inside = inkOf(field, shaded);
  for (let z = 3; z + spacing - 2 < 47; z += spacing) {
    fill(g, P, 2, z, 14, z + spacing - 2, edge.dark);
    fill(g, P, 3, z + 1, 13, z + spacing - 3, inside.face);
    stroke(g, P, 3, z + spacing - 3, 12.5, z + spacing - 3, edge.light);
  }
};

export const expansionWalls = {
  glazed_brick: { upper: C.fabric, paint: (g, P, s) => {
    courses(C.fabric, 6, 8)(g, P, s);
    for (let z = 7; z < 47; z += 12) stroke(g, P, 2, z, 7, z, inkOf(C.fabric, s).light);
  } },
  bullnose_ceramic: { upper: C.cream, wainscot: C.blueWall, paint: (g, P, s) => {
    const glaze = inkOf(C.blueWall, s);
    fill(g, P, 0, 16, TILE, 26, glaze.face);
    along(g, P, 25, glaze.light);
    along(g, P, 23, glaze.dark);
    for (const a of [4, 12]) stroke(g, P, a, 17, a, 22, glaze.dark);
  } },
  square_porcelain: { upper: C.paper, paint: (g, P, s) => {
    const grout = inkOf(C.metal, s);
    for (let z = 2; z < 47; z += 8) along(g, P, z, grout.face);
    stroke(g, P, 8, 2, 8, 46, grout.face);
    stroke(g, P, 9, 2, 9, 46, inkOf(C.paper, s).light);
  } },
  frosted_glass_block: { upper: C.blueWall, paint: (g, P, s) => {
    const frost = inkOf(C.screen, s);
    const grout = inkOf(C.blueWall, s);
    for (let z = 3; z < 44; z += 10) {
      along(g, P, z, grout.dark);
      for (const a of [1, 9]) {
        fill(g, P, a, z + 2, a + 6, z + 8, frost.face);
        stroke(g, P, a + 1, z + 6, a + 4, z + 7, frost.light);
      }
    }
    stroke(g, P, 8, 3, 8, 46, grout.dark);
  } },
  scalloped_tile: { upper: C.fabric, paint: (g, P, s) => {
    const glaze = inkOf(C.fabric, s);
    for (let z = 3, row = 0; z < 43; z += 8, row++) {
      const starts = row % 2 ? [0.5, 4, 12] : [0.5, 8];
      for (const a of starts) {
        const length = Math.min(8, 15.5 - a, row % 2 && a < 4 ? 3.5 : 8);
        const mid = a + length / 2;
        stroke(g, P, a, z + 2, mid, z, glaze.dark);
        stroke(g, P, mid, z, a + length, z + 2, glaze.dark);
        stroke(g, P, mid, z + 1, a + length - 1, z + 2, glaze.light);
      }
    }
  } },
  sandstone_ashlar: { upper: C.cream, paint: (g, P, s) => {
    courses(C.cream, 11, 8)(g, P, s);
    for (const z of [5, 17, 27, 38]) stroke(g, P, 2, z, 6, z, inkOf(C.cream, s).light);
  } },
  rusticated_limestone: { upper: C.paper, paint: (g, P, s) => {
    horizontalJoints(C.paper, 13)(g, P, s);
    for (const [a, z] of [[10, 4], [5, 17], [9, 30]]) {
      stroke(g, P, a, z + 1, a, z + 13, inkOf(C.paper, s).dark);
      stroke(g, P, a + 1, z + 2, a + 1, z + 12, inkOf(C.paper, s).light);
    }
  } },
  tadelakt_plaster: { upper: C.pot, wainscot: C.cream, paint: (g, P, s) => {
    const plaster = inkOf(C.pot, s);
    for (const [a, z] of [[2, 19], [7, 27], [3, 35], [9, 42]]) {
      stroke(g, P, a, z, a + 3, z + 1, plaster.light);
      stroke(g, P, a + 3, z + 1, a + 5, z + 1, plaster.face);
    }
  } },
  raked_render: { upper: C.metal, paint: (g, P, s) => {
    const render = inkOf(C.blueTile, s);
    for (let z = 4; z < 40; z += 7) {
      stroke(g, P, 0.5, z, 15.5, z + 7, render.face);
      stroke(g, P, 0.5, z + 1, 15.5, z + 8, inkOf(C.metal, s).light);
    }
  } },
  exposed_aggregate: { upper: C.blueTile, paint: (g, P, s) => {
    const gravel = inkOf(C.metal, s);
    for (let z = 4; z < 47; z += 4) {
      const a = (z * 7 + z / 4) % 12 + 2;
      stroke(g, P, a, z, a + 1, z, gravel.light);
      stroke(g, P, 15 - a, z + 1, 16 - a, z + 1, gravel.dark);
    }
  } },
  beadboard: { upper: C.paper, wainscot: C.fabric, grooves: true, paint: (g, P, s) => {
    const enamel = inkOf(C.paper, s);
    for (const a of [2, 6, 10, 14]) {
      stroke(g, P, a, 17, a, 46, enamel.light);
      stroke(g, P, a + 1, 17, a + 1, 46, enamel.dark);
    }
  } },
  shiplap: { upper: C.deskWood, paint: horizontalJoints(C.deskWood, 7) },
  coffered_oak: { upper: C.floorWood, paint: framedPanels(C.floorWood, C.deskWood, 15) },
  plywood_seams: { upper: C.deskWood, paint: (g, P, s) => {
    const grain = inkOf(C.deskWood, s);
    courses(C.deskWood, 12, 16)(g, P, s);
    for (const [a, z] of [[3, 7], [6, 18], [2, 30], [5, 42]]) stroke(g, P, a, z, a + 6, z + 1, grain.light);
  } },
  pegboard: { upper: C.deskWood, paint: (g, P, s) => {
    const holes = inkOf(C.floorWood, s);
    for (let z = 3; z < 47; z += 5)
      for (const a of [2, 6, 10, 14]) stroke(g, P, a, z, a + 0.5, z, holes.dark);
    along(g, P, 30, holes.light);
  } },
  felt_strips: { upper: C.carpet, paint: (g, P, s) => {
    const felt = inkOf(C.carpet, s);
    for (const a of [1, 9]) fill(g, P, a, 2, a + 4, 47, felt.dark);
    for (const a of [5, 13]) stroke(g, P, a, 2, a, 47, felt.light);
  } },
  woven_cane: { upper: C.cream, paint: (g, P, s) => {
    const weave = inkOf(C.deskWood, s);
    for (let z = 4, row = 0; z < 46; z += 3, row++)
      for (let a = row % 2 ? 1 : 5; a + 3 < TILE; a += 8) stroke(g, P, a, z, a + 3, z, weave.face);
    for (const a of [0.5, 8]) stroke(g, P, a, 2, a, 46, weave.light);
  } },
  framed_linen: { upper: C.blueTile, paint: framedPanels(C.blueTile, C.cream, 14) },
  pinstripe_wallpaper: { upper: C.blueWall, wainscot: C.chair, paint: (g, P, s) => {
    const ink = inkOf(C.blueWall, s);
    for (const a of [1, 5, 9, 13]) stroke(g, P, a, 17, a, 46, ink.light);
    for (const a of [3, 11]) stroke(g, P, a, 17, a, 46, ink.dark);
  } },
  botanical_wallpaper: { upper: C.carpet, wainscot: C.cream, paint: (g, P, s) => {
    const leaf = inkOf(C.leaf, s);
    for (const [a, z] of [[4, 25], [10, 38]]) {
      stroke(g, P, a, z - 5, a, z + 6, leaf.dark);
      g.poly([P(a, z - 2), P(a - 3, z + 1), P(a - 2, z + 3), P(a, z + 1)], leaf.face);
      g.poly([P(a, z + 1), P(a + 3, z + 3), P(a + 2, z + 5), P(a, z + 4)], leaf.light);
    }
  } },
  riveted_steel: { upper: C.device, paint: (g, P, s) => {
    const steel = inkOf(C.metal, s);
    for (const z of [5, 19, 34]) {
      fill(g, P, 0, z, TILE, z + 3, steel.dark);
      along(g, P, z + 3, steel.face);
      for (const a of [2, 13]) stroke(g, P, a, z + 1, a + 1, z + 1, steel.light);
    }
  } },
  translucent_ribs: { upper: C.blueWall, paint: (g, P, s) => {
    const frosted = inkOf(C.screen, s);
    for (const a of [1, 5, 9, 13]) {
      fill(g, P, a, 2, a + 2, 47, frosted.face);
      stroke(g, P, a, 20, a, 44, frosted.light);
    }
  } },
  enamel_panels: { upper: C.paper, paint: (g, P, s) => {
    const seam = inkOf(C.metal, s);
    framedPanels(C.metal, C.paper, 15)(g, P, s);
    for (const z of [11, 26, 41]) {
      stroke(g, P, 4, z, 7, z, seam.dark);
      stroke(g, P, 10, z, 11, z, inkOf(C.pot, s).face);
    }
  } },
  wire_mesh_panels: { upper: C.device, paint: (g, P, s) => {
    const wire = inkOf(C.metal, s);
    for (let z = 3; z < 41; z += 8) {
      stroke(g, P, 0.5, z, 15.5, z + 7, wire.dark);
      stroke(g, P, 0.5, z + 7, 15.5, z, wire.face);
    }
    along(g, P, 45, wire.face);
  } },
  acoustic_foam: { upper: C.chair, paint: (g, P, s) => {
    const foam = inkOf(C.chair, s);
    for (let z = 4, row = 0; z < 44; z += 8, row++)
      for (let a = 0.5; a + 6 < TILE; a += 8) {
        const tip = row % 2 ? a + 2 : a + 5;
        g.poly([P(a, z), P(a + 6, z), P(tip, z + 6)], foam.dark);
        stroke(g, P, a + 1, z + 1, tip, z + 6, foam.light);
      }
  } },
} satisfies Record<string, WallFinish>;

type FullWall = BackTheme | keyof typeof collectionWalls | keyof typeof expansionWalls;
const BACK_FACE: Record<FullWall, WallFinish> = {
  ...collectionWalls,
  ...expansionWalls,
  // Library: wood panelling to the rail, sage above.
  research: { upper: C.carpet, wainscot: C.floorWood, grooves: true },
  conference: { upper: C.blueWall, wainscot: C.chair },
  // Architecture: drafting grey with a faint blueprint grid over a slate wainscot.
  architecture: {
    upper: C.metal,
    wainscot: C.blueTile,
    paint: (g, P, s) => {
      const b = inkOf(C.blueWall, s);
      for (const z of [27, 37]) along(g, P, z, b.light);
      for (const a of [4, 12]) stroke(g, P, a, 18, a, 46, b.light);
    },
  },
  // Lounge: cream with terracotta stripes over a terracotta wainscot.
  lounge: { upper: C.cream, wainscot: C.pot, paint: (g, P, s) => { for (const a of [4, 12]) stroke(g, P, a, 18, a, 46, inkOf(C.pot, s).light); } },
  hall: { upper: C.cream },
};

const WALL_H = 48;
const WALL_T = 3;
/**
 * A department's back wall on a tile's back ("x") or left ("y") edge, 48 px high like `wall`: the upper wall, the
 * wainscot, the cream chair rail and crown every wall shares, a skirting line; optionally a window, or a cream pilaster at
 * the start of the piece (where a room's stretch of wall begins, in line with the half wall that meets it).
 */
export function themedWall(g: Grid, o: Origin, side: "x" | "y", theme: FullWall, opts: { window?: boolean; pilaster?: boolean } = {}): void {
  const th = BACK_FACE[theme];
  const box = side === "x" ? { x: 0, y: -WALL_T, z: 0, w: TILE, d: WALL_T, h: WALL_H } : { x: -WALL_T, y: 0, z: 0, w: WALL_T, d: TILE, h: WALL_H };
  isoBox(g, o, box, th.upper, { top: C.cream.light, left: th.upper.base, right: th.upper.shadow });
  const f = wallFace(o, side, WALL_T);
  if (f) {
    const P = facePt(o, side, f.at);
    th.paint?.(g, P, f.shaded);
    if (th.wainscot) {
      const w = inkOf(th.wainscot, f.shaded);
      fill(g, P, 0, 0, TILE, 16, w.face);
      if (th.grooves) for (const a of [4, 12]) stroke(g, P, a, 3, a, 14, w.dark);
    }
    along(g, P, 16, inkOf(C.cream, f.shaded).light); // chair rail
    along(g, P, 1, inkOf(th.wainscot ?? th.upper, f.shaded).dark); // skirting
    if (opts.window) {
      fill(g, P, 3, 16, 13, 38, C.metal.light); // frame
      fill(g, P, 4, 17, 12, 37, C.screen.light); // glass
      fill(g, P, 8, 17, 12, 37, C.screen.base);
      stroke(g, P, 3, 27, 13, 27, C.metal.light);
    }
  }
  if (opts.pilaster) isoBox(g, o, side === "x" ? { x: 0, y: -WALL_T, z: 0, w: 3, d: WALL_T + 2, h: WALL_H } : { x: -WALL_T, y: 0, z: 0, w: WALL_T + 2, d: 3, h: WALL_H }, C.cream);
}

/** The corner of a themed back wall: both segments, the nearer one drawn last. */
export function themedCorner(g: Grid, o: Origin, theme: FullWall): void {
  for (const side of turnOf(o) === 1 ? (["x", "y"] as const) : (["y", "x"] as const)) themedWall(g, o, side, theme);
}

export type DoorStyle = "panel" | "window" | "glass";

/** Full-height casing keeps the wall finish. The leaf swings inward over the floor threshold. */
export function matchingDoor(
  g: Grid, o: Origin, theme: FullWall, floor: Pattern, style: DoorStyle, open: boolean,
): void {
  const finish = BACK_FACE[theme];
  const leafRamp = finish.wainscot ?? finish.upper;
  const openingHeight = 36;
  themedWall(g, o, "x", theme);
  isoBox(g, o, { x: 2, y: -WALL_T, z: 0, w: 12, d: WALL_T, h: openingHeight }, finish.upper,
    { top: TRANSPARENT, left: TRANSPARENT, right: TRANSPARENT });
  fillTop(g, o, 2, 0, 12, 3, floor);

  const jamb = (x: number) => isoBox(g, o, { x, y: -WALL_T, z: 0, w: 1, d: WALL_T, h: openingHeight }, C.cream);
  const nearHigh = highXNear(o);
  jamb(nearHigh ? 1.5 : 13.5);
  const leaf = open
    ? { x: 2.25, y: -1.75, z: 0, w: 1, d: 11, h: 34 }
    : { x: 2.5, y: -2, z: 0, w: 11, d: 1, h: 34 };
  isoBox(g, o, leaf, leafRamp);
  const side = open ? "y" : "x";
  const face = wallFace(o, side, 1);
  if (face) {
    const plane = (open ? leaf.x : leaf.y) + 1 + face.at;
    const alongLeaf = open ? leaf.y : leaf.x;
    const P: FacePt = (a, z) => open ? toScreen(o, plane, alongLeaf + a, z) : toScreen(o, alongLeaf + a, plane, z);
    const panel = inkOf(leafRamp, face.shaded);
    const glass = inkOf(C.screen, face.shaded);
    if (style !== "glass") {
      fill(g, P, 1.5, 4, 9.5, 13, panel.dark);
      fill(g, P, 2.5, 5, 8.5, 12, panel.face);
    }
    if (style === "panel") {
      fill(g, P, 1.5, 18, 9.5, 31, panel.dark);
      fill(g, P, 2.5, 19, 8.5, 30, panel.face);
      stroke(g, P, 2.5, 30, 8.5, 30, panel.light);
    } else {
      fill(g, P, 1.5, style === "glass" ? 3 : 19, 9.5, 31, glass.dark);
      fill(g, P, 2, style === "glass" ? 4 : 20, 9, 30, glass.face);
      stroke(g, P, 3, 23, 7, 26, glass.light);
    }
    stroke(g, P, 8, 16, 10, 16, inkOf(C.metal, face.shaded).light);
  }
  jamb(nearHigh ? 13.5 : 1.5);
  isoBox(g, o, { x: 1.5, y: -WALL_T, z: openingHeight - 1, w: 13, d: WALL_T, h: 2 }, C.cream);
}

/** A placeable L turns the same wall pattern as the brush and carries its paired floor along the feet. */
export function matchingCorner(g: Grid, o: Origin, theme: FullWall, floor: Pattern): void {
  themedCorner(g, o, theme);
  fillTop(g, o, 0, 0, TILE, 2, floor);
  fillTop(g, o, 0, 0, 2, TILE, floor);
}

/** Walkway: one hall tile per floor tile, a shadow joint along its two back edges and a lit bevel inside it. */
export const WALK: Pattern = (wx, wy) => {
  const r = C.metal;
  const square = (k: number) => `${Math.floor((wx - k) / TILE)},${Math.floor((wy - k) / TILE)}`;
  if (square(1) !== square(0)) return r.shadow;
  if (square(2) !== square(0)) return r.light;
  return r.base;
};
/**
 * The walkway with the floor plan's dashed lane: one 8-unit white dash along x on the tile's back edge, so a row of them
 * draws the line between two rows of tiles (the corridor's centre line, as on the floor plan).
 */
export const WALK_LANE: Pattern = (wx, wy, above) => {
  const [ex, ey] = [mod(wx, TILE), mod(wy, TILE)];
  return ex >= 4 && ex < 12 && ey < 2 ? C.paper.light : WALK(wx, wy, above);
};
/** The same dashed lane through the middle of the tile, for a walkway with an odd number of rows (the front walkways). */
export const WALK_LANE_MID: Pattern = (wx, wy, above) => {
  const [ex, ey] = [mod(wx, TILE), mod(wy, TILE)];
  return ex >= 4 && ex < 12 && ey >= 7 && ey < 9 ? C.paper.light : WALK(wx, wy, above);
};
/** Slate carpet (Architecture): the carpet weave in the cool tile ramp, unlike Reception's checker. */
export const SLATE: Pattern = (wx, wy) => (mod(Math.floor(wx) + Math.floor(wy) * 3, 7) === 0 ? C.blueTile.light : C.blueTile.base);
/** Lab vinyl (QA & Testing): 8-unit tiles, teal and grey in a checker, with dark joints. */
export const LAB: Pattern = (wx, wy, above) => {
  const cell = (x: number, y: number) => `${Math.floor(x / 8)},${Math.floor(y / 8)}`;
  if (cell(wx, wy) !== cell(...above)) return C.device.base;
  return mod(Math.floor(wx / 8) + Math.floor(wy / 8), 2) ? C.fabric.shadow : C.device.light;
};

/** Boxes on one level, drawn back to front for whichever way the origin turns them. */
function boxesByDepth(g: Grid, o: Origin, list: readonly (readonly [Box, Ramp])[]): void {
  const depth = (b: Box) => toScreen(o, b.x + b.w / 2, b.y + b.d / 2)[1];
  [...list].sort(([a], [b]) => depth(a) - depth(b)).forEach(([b, r]) => isoBox(g, o, b, r));
}

/** Library card catalogue: a wooden case of small drawers with brass pulls on a dark plinth; a panelled back. */
export function cardCatalog(g: Grid, o: Origin): void {
  const w = C.deskWood;
  isoBox(g, o, { x: 2, y: 4, z: 0, w: 12, d: 9, h: 2 }, C.floorWood); // plinth
  isoBox(g, o, { x: 2, y: 4, z: 2, w: 12, d: 9, h: 16 }, w); // drawer case
  isoBox(g, o, { x: 1, y: 3, z: 18, w: 14, d: 11, h: 2 }, C.floorWood); // top
  if (showsFace(o, "y")) {
    const k = frontInk(o, w);
    const P = facePt(o, "x", 13);
    for (const a of [6, 10]) stroke(g, P, a, 3, a, 17, k.dark);
    for (const z of [6, 10, 14]) stroke(g, P, 2.5, z, 13.5, z, k.dark);
    for (const a of [4, 8, 12]) for (const z of [4, 8, 12, 16]) g.set(...px(P(a, z)), C.spark.base);
  }
  if (showsBack(o, "y")) stroke(g, facePt(o, "x", 4), 2.5, 10, 13.5, 10, backInk(o, w).dark);
}

/** Study globe on a turned stand: blue sea, green land that turns with the facing, a brass meridian. */
export function globe(g: Grid, o: Origin): void {
  isoBox(g, o, { x: 5, y: 5, z: 0, w: 6, d: 6, h: 2 }, C.floorWood); // foot
  isoBox(g, o, { x: 7, y: 7, z: 2, w: 2, d: 2, h: 8 }, C.floorWood); // stem
  const [sx, sy] = px(toScreen(o, 8, 8, 16));
  const R = 5;
  const spin = turnOf(o) * 3; // each view shows another side of the world
  const land = (u: number, v: number) => {
    const m = mod(u + spin, 12) - 6;
    return (m >= -4 && m <= -1 && v >= -3 && v <= 0) || (m >= 1 && m <= 3 && v >= 1 && v <= 3) || (m === 4 && v === -2);
  };
  for (let v = -R; v <= R; v++)
    for (let u = -R; u <= R; u++) {
      if (u * u + v * v > R * R + 1) continue;
      const shade = u + v < -3 ? "light" : u + v > 3 ? "shadow" : "base";
      g.set(sx + u, sy + v, (land(u, v) ? C.leaf : C.screen)[shade]);
    }
  for (let a = -90; a <= 90; a += 10) {
    const t = (a * Math.PI) / 180;
    g.set(sx + Math.round((R + 1) * Math.cos(t)), sy + Math.round((R + 1) * Math.sin(t)), C.spark.shadow);
  }
}

/** Metal filing cabinet: three drawers with handles and label cards; a vented back. */
export function filingCabinet(g: Grid, o: Origin): void {
  const r = C.metal;
  isoBox(g, o, { x: 3, y: 4, z: 0, w: 10, d: 9, h: 21 }, r);
  if (showsFace(o, "y")) {
    const k = frontInk(o, r);
    const P = facePt(o, "x", 13);
    for (const z of [7, 14]) stroke(g, P, 3.5, z, 12.5, z, k.dark);
    for (const z of [4, 11, 18]) {
      stroke(g, P, 6, z, 10, z, C.device.base);
      g.set(...px(P(8, z + 1.5)), C.paper.light);
    }
  }
  if (showsBack(o, "y")) for (const z of [15, 17]) stroke(g, facePt(o, "x", 4), 5, z, 11, z, backInk(o, r).dark);
}

/** Conference sideboard: three doors with brass knobs, and on top a tray with a water carafe, two cups and a folder. */
export function credenza(g: Grid, o: Origin): void {
  const w = C.deskWood;
  isoBox(g, o, { x: 2, y: 4, z: 0, w: 28, d: 9, h: 2 }, C.floorWood); // plinth
  isoBox(g, o, { x: 2, y: 4, z: 2, w: 28, d: 9, h: 9 }, w); // cupboard
  isoBox(g, o, { x: 1, y: 3, z: 11, w: 30, d: 11, h: 2 }, C.floorWood); // top
  if (showsFace(o, "y")) {
    const k = frontInk(o, w);
    const P = facePt(o, "x", 13);
    for (const a of [11, 21]) stroke(g, P, a, 3, a, 10, k.dark);
    for (const a of [9, 13, 23]) g.set(...px(P(a, 7)), C.spark.base);
  }
  if (showsBack(o, "y")) stroke(g, facePt(o, "x", 4), 3, 7, 29, 7, backInk(o, w).dark);
  isoBox(g, o, { x: 5, y: 5, z: 13, w: 11, d: 7, h: 1 }, C.metal); // tray
  boxesByDepth(g, o, [
    [{ x: 7, y: 7, z: 14, w: 3, d: 3, h: 6 }, C.screen], // carafe
    [{ x: 12, y: 6, z: 14, w: 2, d: 2, h: 3 }, C.paper], // cups
    [{ x: 12, y: 9, z: 14, w: 2, d: 2, h: 3 }, C.paper],
    [{ x: 21, y: 6, z: 13, w: 6, d: 5, h: 1 }, C.paper], // folder
  ]);
}

/** Blueprint flat file: four wide, shallow drawers with long pulls and rolled plans on top. */
export function planCabinet(g: Grid, o: Origin): void {
  const r = C.metal;
  isoBox(g, o, { x: 2, y: 3, z: 0, w: 28, d: 10, h: 12 }, r);
  isoBox(g, o, { x: 1, y: 2, z: 12, w: 30, d: 12, h: 1 }, C.device); // top
  if (showsFace(o, "y")) {
    const k = frontInk(o, r);
    const P = facePt(o, "x", 13);
    for (const z of [4, 8]) stroke(g, P, 2.5, z, 29.5, z, k.dark);
    for (const z of [2, 6, 10]) stroke(g, P, 15, z, 17, z, C.device.base);
  }
  if (showsBack(o, "y")) stroke(g, facePt(o, "x", 3), 4, 6, 28, 6, backInk(o, r).dark);
  boxesByDepth(g, o, [
    [{ x: 5, y: 5, z: 13, w: 16, d: 2, h: 2 }, C.blueWall],
    [{ x: 9, y: 9, z: 13, w: 17, d: 2, h: 2 }, C.blueWall],
  ]);
  isoBox(g, o, { x: 8, y: 6, z: 15, w: 12, d: 2, h: 2 }, C.paper); // a white roll on top
}

/** Architecture model on a white plinth: a tower, a block, a low wing and a tree on a wooden base board. */
export function modelTable(g: Grid, o: Origin): void {
  isoBox(g, o, { x: 3, y: 3, z: 0, w: 10, d: 10, h: 10 }, C.paper); // plinth
  isoBox(g, o, { x: 2, y: 2, z: 10, w: 12, d: 12, h: 1 }, C.floorWood); // base board
  boxesByDepth(g, o, [
    [{ x: 3, y: 3, z: 11, w: 3, d: 3, h: 10 }, C.paper], // tower
    [{ x: 7, y: 3, z: 11, w: 5, d: 4, h: 5 }, C.blueWall], // block
    [{ x: 3, y: 8, z: 11, w: 6, d: 3, h: 3 }, C.metal], // low wing
    [{ x: 10, y: 10, z: 11, w: 2, d: 2, h: 3 }, C.leaf], // tree
  ]);
}

/** Vending machine: a tall red cabinet, a glass front with three rows of drinks and snacks, buttons and the pickup slot. */
export function vendingMachine(g: Grid, o: Origin): void {
  const r = C.alert;
  isoBox(g, o, { x: 2, y: 4, z: 0, w: 12, d: 9, h: 30 }, r);
  if (showsFace(o, "y")) {
    const P = facePt(o, "x", 13);
    fill(g, P, 3, 9, 10, 27, C.screen.light); // glass
    const goods = [C.spark.base, C.code.base, C.chair.light, C.pot.light];
    for (const [row, z] of [25, 20, 15].entries()) {
      stroke(g, P, 3, z - 4, 10, z - 4, C.screen.shadow); // shelf
      for (let i = 0; i < 3; i++) fill(g, P, 3.5 + i * 2.3, z - 3, 5 + i * 2.3, z, goods[(i + row) % goods.length]);
    }
    fill(g, P, 11, 12, 13, 26, C.device.base); // selection strip
    for (const z of [14, 17, 20, 23]) g.set(...px(P(12, z)), C.spark.light);
    fill(g, P, 4, 3, 10, 6, C.device.shadow); // pickup slot
    stroke(g, P, 2.5, 28, 13.5, 28, frontInk(o, r).light); // marquee lip
  }
  if (showsBack(o, "y")) for (const z of [22, 24, 26]) stroke(g, facePt(o, "x", 4), 4, z, 12, z, backInk(o, r).dark);
}

/** Standing lamp: a round foot, a thin pole, a drum shade with its warm rim, and a pull cord on one side. */
export function standingLamp(g: Grid, o: Origin): void {
  isoBox(g, o, { x: 5, y: 5, z: 0, w: 6, d: 6, h: 1 }, C.metal); // foot
  isoBox(g, o, { x: 7.5, y: 7.5, z: 1, w: 1, d: 1, h: 20 }, C.metal); // pole
  // The shade is drawn row by row in screen space, like the lava lamp's glass: lit left, shaded right.
  const [cx, by] = px(toScreen(o, 8, 8, 21));
  for (let row = 0; row < 8; row++) {
    const half = Math.round(5 - row * 0.35);
    for (let dx = -half; dx <= half; dx++) g.set(cx + dx, by - row, dx <= -half + 1 ? C.paper.light : dx >= half - 1 ? C.paper.shadow : C.paper.base);
  }
  for (let dx = -4; dx <= 4; dx++) g.set(cx + dx, by + 1, C.spark.light);
  const [qx, qy] = px(toScreen(o, 12, 8, 21));
  for (let i = 1; i <= 3; i++) g.set(qx, qy + i, C.spark.shadow);
}

/** Office copier: a dark base cabinet, the grey machine with its paper drawer, a scanner lid, a lit panel and the output tray. */
export function printer(g: Grid, o: Origin): void {
  const tray = () => isoBox(g, o, { x: 14, y: 6, z: 8, w: 2, d: 6, h: 1 }, C.paper); // output tray on the +x side
  if (!highXNear(o)) tray();
  isoBox(g, o, { x: 2, y: 3, z: 0, w: 12, d: 11, h: 7 }, C.device); // base cabinet
  isoBox(g, o, { x: 2, y: 3, z: 7, w: 12, d: 11, h: 8 }, C.metal); // machine
  isoBox(g, o, { x: 3, y: 4, z: 15, w: 10, d: 9, h: 1 }, C.device); // scanner lid
  isoBox(g, o, { x: 8, y: 11, z: 15, w: 4, d: 2, h: 1 }, C.screen); // lit panel
  if (showsFace(o, "y")) {
    const P = facePt(o, "x", 14);
    stroke(g, P, 3, 10, 13, 10, frontInk(o, C.metal).dark); // paper drawer seam
    stroke(g, P, 6, 9, 10, 9, C.device.base); // drawer handle
    stroke(g, P, 7, 4, 9, 4, frontInk(o, C.device).light); // cabinet pull
  }
  if (showsBack(o, "y")) for (const z of [10, 12]) stroke(g, facePt(o, "x", 3), 4, z, 12, z, backInk(o, C.metal).dark);
  if (highXNear(o)) tray();
}

/** Test-device shelf: a metal shelf unit with phones and a tablet on charging docks, a green charge light per shelf. */
export function deviceRack(g: Grid, o: Origin): void {
  const m = C.metal;
  const back = () => isoBox(g, o, { x: 3, y: 4, z: 0, w: 10, d: 1, h: 24 }, m);
  const side = (x: number) => isoBox(g, o, { x, y: 4, z: 0, w: 1, d: 7, h: 24 }, m);
  const [far, near] = highXNear(o) ? [3, 12] : [12, 3];
  const behind = showsBack(o, "y");
  side(far);
  if (!behind) back();
  for (const z of [0, 8, 16]) {
    isoBox(g, o, { x: 4, y: 5, z, w: 8, d: 6, h: 1 }, m); // shelf
    for (const [x, w, h, glow] of [[4.5, 4, 5, C.screen], [9.5, 2, 4, C.code]] as const) {
      isoBox(g, o, { x, y: 7, z: z + 1, w, d: 1, h }, C.device);
      if (showsFace(o, "y")) fill(g, facePt(o, "x", 8), x + 0.5, z + 2, x + w - 0.5, z + h, glow.light);
    }
    g.set(...px(toScreen(o, 11, 10.5, z + 1)), C.code.light);
  }
  isoBox(g, o, { x: 3, y: 4, z: 24, w: 10, d: 7, h: 1 }, m); // top
  if (behind) back();
  side(near);
}

/** Lobby bench: a navy cushion and backrest (on the -y side) on metal legs, with an arm at each end and a seam between the two places. */
export function waitingBench(g: Grid, o: Origin): void {
  const m = C.metal;
  const s = C.chair;
  const backrest = () => isoBox(g, o, { x: 3, y: 3, z: 7, w: 26, d: 2, h: 7 }, s);
  const arm = (x: number) => isoBox(g, o, { x, y: 4, z: 0, w: 2, d: 9, h: 10 }, m);
  const [far, near] = highXNear(o) ? [1, 29] : [29, 1];
  for (const x of [5, 25]) for (const y of [6, 11]) isoBox(g, o, { x, y, z: 0, w: 2, d: 2, h: 5 }, m); // legs
  arm(far);
  if (!showsBack(o, "y")) backrest();
  isoBox(g, o, { x: 3, y: 5, z: 5, w: 26, d: 8, h: 2 }, s); // cushion
  isoLine(g, o, [16, 5, 7], [16, 13, 7], s.shadow);
  if (showsBack(o, "y")) backrest();
  arm(near);
}

// ---- PC desk styles: every department's own workstation, with the same two monitors ----

/** The desk styles: three for Engineering's team pods, one for QA testing, one for QA review. */
export type DeskStyle = "oak" | "white" | "slate" | "test" | "review";
export const DESK_STYLES: readonly DeskStyle[] = ["oak", "white", "slate", "test", "review"];

/** A desk on four slim legs instead of a pedestal, top at z 13 like `desk`; a bench also gets a low shelf. */
function legDesk(g: Grid, o: Origin, top: Ramp, legs: Ramp, shelf: boolean): void {
  const behind = showsBack(o, "y");
  const leg = (lx: number, ly: number) => isoBox(g, o, { x: lx, y: ly, z: 0, w: 2, d: 2, h: 11 }, legs);
  // The pair of legs further from the camera first, then the shelf, then the nearer pair.
  for (const lx of [2, 27]) leg(lx, behind ? 12 : 2);
  if (shelf) isoBox(g, o, { x: 3, y: 4, z: 3, w: 25, d: 8, h: 1 }, legs);
  for (const lx of [2, 27]) leg(lx, behind ? 2 : 12);
  isoBox(g, o, { x: 1, y: 1, z: 11, w: 29, d: 14, h: 2 }, top);
}

/**
 * A PC workstation in one of the department styles: the same two dark monitors as `darkWorkstation` (one per seat, at
 * `WORKSTATION_MONITORS`, where the live screen overlay goes), on the department's own desk with a keyboard per seat
 * and a few low things on top. Nothing in front of the monitors stands more than 3 px high, so nothing reaches into a
 * screen the overlay covers; QA's status beacons sit on top of the monitors instead.
 */
export function pcWorkstation(g: Grid, o: Origin, style: DeskStyle): void {
  if (style === "oak") desk(g, o, 0, 0);
  else if (style === "slate") desk(g, o, 0, 0, "x", { body: C.device, top: C.blueTile });
  else if (style === "review") desk(g, o, 0, 0, "x", { body: C.cream, top: C.cream });
  else if (style === "white") legDesk(g, o, C.paper, C.metal, false);
  else legDesk(g, o, C.metal, C.device, true);
  const on = (b: Omit<Box, "z">, r: Ramp, z = 13) => isoBox(g, o, { ...b, z }, r);
  const things = () => {
    for (const x of [5, 19]) on({ x, y: 10, w: 7, d: 3, h: 1 }, C.device); // keyboards
    if (style === "oak") {
      on({ x: 13.5, y: 10, w: 2, d: 2, h: 3 }, C.paper); // mug
      on({ x: 26.5, y: 9.5, w: 3.5, d: 4, h: 1 }, C.paper); // papers
    } else if (style === "white") {
      on({ x: 13.5, y: 10, w: 2, d: 2, h: 3 }, C.metal); // pencil cup
      for (const [dx, c] of [[0.5, C.alert.base], [1.5, C.code.base]] as const) g.set(...px(toScreen(o, 13.5 + dx, 11, 16)), c);
      on({ x: 26, y: 9.5, w: 4, d: 4.5, h: 1 }, C.chair); // notebook
    } else if (style === "slate") {
      on({ x: 13.5, y: 10.5, w: 2.5, d: 2, h: 1.5 }, C.spark); // the rubber duck for debugging: body
      on({ x: 13.5, y: 10.5, w: 1.5, d: 1.5, h: 1.5 }, C.spark, 14.5); // and head
      on({ x: 27, y: 10, w: 2, d: 2, h: 3 }, C.paper); // mug
    } else if (style === "test") {
      on({ x: 13.5, y: 10, w: 4, d: 3, h: 1 }, C.device); // device dock
      for (const x of [14, 16]) {
        on({ x, y: 10.5, w: 1.5, d: 1, h: 3 }, C.device, 14); // phone on charge
        if (showsFace(o, "y")) g.set(...px(toScreen(o, x + 0.75, 11.5, 16)), C.screen.light);
      }
      on({ x: 26.5, y: 10, w: 3, d: 3, h: 1 }, C.paper); // test log
    } else {
      on({ x: 12.5, y: 9.5, w: 4.5, d: 5, h: 1 }, C.paper); // checklist
      for (const ly of [10.5, 12, 13.5]) isoLine(g, o, [13.5, ly, 14], [15.5, ly, 14], C.chair.light);
      g.set(...px(toScreen(o, 16, 13.5, 14)), C.code.base); // a tick
      on({ x: 26, y: 11, w: 4, d: 1, h: 1 }, C.alert); // red pen
    }
  };
  // Seen from behind, the things on the desk are further away than the monitors.
  const behind = showsBack(o, "y");
  if (behind) things();
  for (const x of WORKSTATION_MONITORS) darkMonitor(g, o, x, 4, 13);
  if (!behind) things();
  // QA's status beacons on top of the monitors: tests passing on one screen, failing on the other.
  if (style === "test") for (const [x, r] of [[8, C.code], [22, C.alert]] as const) on({ x, y: 4, w: 2, d: 1, h: 2 }, r, 25);
}

// ---- Doors: one in every doorway, closed and open, in the department's own style ----

/** A line across the whole 13-unit door leaf at height z, kept off its ends. */
const along13 = (g: Grid, P: FacePt, z: number, c: number) => stroke(g, P, 0.5, z, 12.5, z, c);

/** A department's door leaf: its ramp and the face (`a` 0-13 from the hinge along the leaf, `z` 0-13 up). */
const DOOR_FACE: Record<WallTheme, { ramp: Ramp; paint: Paint }> = {
  // Library: panelled wood with a brass knob.
  research: {
    ramp: C.floorWood,
    paint: (g, P, s) => {
      const k = inkOf(C.floorWood, s);
      for (const [z0, z1] of [[2, 6], [7.5, 11.5]]) {
        for (const z of [z0, z1]) stroke(g, P, 2, z, 10, z, k.dark);
        for (const a of [2, 10]) stroke(g, P, a, z0, a, z1, k.dark);
      }
      g.set(...px(P(11.5, 6.5)), C.spark.base);
    },
  },
  // Conference: blue over a navy kick panel, a window and a long handle.
  conference: {
    ramp: C.blueWall,
    paint: (g, P, s) => {
      fill(g, P, 0.5, 0.5, 12.5, 5, inkOf(C.chair, s).face);
      fill(g, P, 3, 8, 10, 11.5, C.screen.light);
      stroke(g, P, 10.5, 6.5, 12, 6.5, C.metal.light);
    },
  },
  // Architecture: drafting grey with a blueprint-blue glass strip and a rule line.
  architecture: {
    ramp: C.metal,
    paint: (g, P, s) => {
      fill(g, P, 4.5, 4, 8.5, 11.5, C.blueWall.light);
      stroke(g, P, 0.5, 2.5, 12.5, 2.5, inkOf(C.blueWall, s).face);
      stroke(g, P, 10.5, 6.5, 12, 6.5, C.device.base);
    },
  },
  // Lounge: terracotta with cream stripes and a brass knob.
  lounge: {
    ramp: C.pot,
    paint: (g, P, s) => {
      for (const a of [3, 6.5, 10]) stroke(g, P, a, 1.5, a, 11.5, inkOf(C.cream, s).light);
      g.set(...px(P(11.5, 6.5)), C.spark.base);
    },
  },
  // Engineering: cream with a wooden kick plate and a narrow window.
  engineering: {
    ramp: C.cream,
    paint: (g, P, s) => {
      fill(g, P, 0.5, 0.5, 12.5, 3, inkOf(C.deskWood, s).face);
      fill(g, P, 5, 6.5, 8, 11.5, C.screen.light);
      stroke(g, P, 10.5, 6.5, 12, 6.5, C.metal.shadow);
    },
  },
  // QA: a teal lab door with a metal-ringed vision window and a push plate.
  qa: {
    ramp: C.fabric,
    paint: (g, P) => {
      fill(g, P, 4.5, 6.5, 8.5, 11, C.metal.light);
      fill(g, P, 5.25, 7.25, 7.75, 10.25, C.screen.light);
      fill(g, P, 9.5, 4.5, 11.5, 7.5, C.metal.light);
    },
  },
  // Reception: navy with a gold line and a glass panel.
  reception: {
    ramp: C.chair,
    paint: (g, P, s) => {
      along13(g, P, 4, inkOf(C.spark, s).face);
      fill(g, P, 3, 6, 10, 11.5, C.screen.light);
      stroke(g, P, 10.5, 8, 12, 8, C.metal.light);
    },
  },
  hall: { ramp: C.cream, paint: () => {} },
};
/**
 * A department door in a doorway on a tile's back ("x") or left ("y") edge: two cream jambs at the cap height of the half
 * walls (the trim every wall shares) and a 13 px leaf in the department's style. Closed, the leaf fills the doorway along
 * the wall. Open, it has swung 90 degrees about its hinge on the back or left jamb into the doorway tile, so it lies
 * along the tile's side and the way through stays clear.
 */
export function roomDoor(
  g: Grid, o: Origin, side: "x" | "y", theme: PartitionTheme, open: boolean, match?: { floor: Pattern; style: DoorStyle },
): void {
  const partition = partitionFinish(theme);
  const ramp = partition.skirt ?? partition.ramp;
  const th = DOOR_FACE[theme as WallTheme] ?? { ramp, paint: (g: Grid, P: FacePt, shaded: boolean) => {
    const leaf = inkOf(ramp, shaded);
    if (!match || match.style === "panel") {
      fill(g, P, 2, 2, 10, 11, leaf.dark);
      fill(g, P, 3, 3, 9, 10, leaf.face);
      stroke(g, P, 3, 10, 9, 10, leaf.light);
    } else {
      const glass = inkOf(C.screen, shaded);
      const bottom = match.style === "glass" ? 2 : 6;
      fill(g, P, 2, bottom, 10, 11, glass.dark);
      fill(g, P, 3, bottom + 1, 9, 10, glass.face);
      stroke(g, P, 4, 8, 7, 9, glass.light);
    }
    stroke(g, P, 10.5, 5.5, 12, 5.5, inkOf(C.metal, shaded).light);
  }};
  if (match) fillTop(g, o, side === "x" ? 1.5 : 0, side === "x" ? 0 : 1.5,
    side === "x" ? 13 : 2, side === "x" ? 2 : 13, match.floor);
  const jamb = (a: number) => isoBox(g, o, side === "x" ? { x: a, y: -2.5, z: 0, w: 1.5, d: 3, h: 16 } : { x: -2.5, y: a, z: 0, w: 3, d: 1.5, h: 16 }, C.cream);
  const nearHigh = side === "x" ? highXNear(o) : !showsBack(o, "y");
  jamb(nearHigh ? 0 : 14.5); // the jamb further from the camera first
  const along: "x" | "y" = open ? (side === "x" ? "y" : "x") : side; // the axis the leaf runs along
  const box: Box = open
    ? side === "x" ? { x: 1.5, y: -0.5, z: 0, w: 1, d: 13, h: 13 } : { x: -0.5, y: 1.5, z: 0, w: 13, d: 1, h: 13 }
    : side === "x" ? { x: 1.5, y: -1.5, z: 0, w: 13, d: 1, h: 13 } : { x: -1.5, y: 1.5, z: 0, w: 1, d: 13, h: 13 };
  isoBox(g, o, box, th.ramp);
  const face = wallFace(o, along, 1); // the near or far side of the 1-unit leaf, whichever faces the camera
  if (face) {
    const plane = (along === "x" ? box.y : box.x) + 1 + face.at;
    const hinge = along === "x" ? box.x : box.y;
    th.paint(g, (a, z) => (along === "x" ? toScreen(o, hinge + a, plane, z) : toScreen(o, plane, hinge + a, z)), face.shaded);
  }
  jamb(nearHigh ? 14.5 : 0);
}

/**
 * The main entrance's glass double door, in the front wall's door frame (the tile's +y edge, opening x3-13): navy frames
 * round clear glass, Reception's style. Open, both leaves have swung inward against the frame's sides. The frame's near
 * post is drawn again over the leaves, so the leaves sit inside the frame.
 */
export function entranceDoor(g: Grid, o: Origin, open: boolean): void {
  const leaves: Box[] = open
    ? [{ x: 3, y: 9, z: 0, w: 1, d: 5, h: 29 }, { x: 12, y: 9, z: 0, w: 1, d: 5, h: 29 }]
    : [{ x: 3, y: 14, z: 0, w: 5, d: 1, h: 29 }, { x: 8, y: 14, z: 0, w: 5, d: 1, h: 29 }];
  const along: "x" | "y" = open ? "y" : "x";
  for (const b of leaves) {
    isoBox(g, o, b, C.chair);
    const face = wallFace(o, along, 1);
    if (!face) continue;
    const plane = (along === "x" ? b.y : b.x) + 1 + face.at;
    const start = along === "x" ? b.x : b.y;
    const P: FacePt = (a, z) => (along === "x" ? toScreen(o, start + a, plane, z) : toScreen(o, plane, start + a, z));
    fill(g, P, 0.75, 2, 4.25, 27, C.screen.light); // glass
    fill(g, P, 2.5, 2, 4.25, 27, C.screen.base);
    fill(g, P, 1.5, 13, 3.5, 14, C.metal.light); // push bar
  }
  isoBox(g, o, { x: 13, y: 13, z: 0, w: 2, d: 3, h: 30 }, C.cream);
}
