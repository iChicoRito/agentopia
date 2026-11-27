import { officeMap } from "../../tools/pixel-art/tiled.ts";

/**
 * Small map for engine tests (5 x 4 tiles):
 *   y\x 0 1 2 3 4
 *   0   . D D . .     D = desk (gid 2, 2x1), blocked
 *   1   . . . . .
 *   2   . . X . .     X = wall tile (gid 3), blocked
 *   3   . . . . .
 * Areas: engineering = x 0-2, y 0-1; lounge = x 3-4, y 0-3; entrance = x 0, y 3.
 */
export function testMapJson() {
  const walls = new Array(20).fill(0);
  walls[2 * 5 + 2] = 3;
  return officeMap({
    width: 5,
    height: 4,
    tileset: "tiles.tsj",
    floor: new Array(20).fill(1),
    walls,
    furniture: [{ gid: 2, tx: 1, ty: 0, w: 2, h: 1 }],
    areas: [
      { name: "engineering", tx: 0, ty: 0, w: 3, h: 2 },
      { name: "lounge", tx: 3, ty: 0, w: 2, h: 4 },
      { name: "entrance", tx: 0, ty: 3, w: 1, h: 1 },
    ],
    interactions: [
      { area: "engineering", tx: 1, ty: 1, facing: "ne", anim: "coding" },
      { area: "engineering", tx: 2, ty: 1, facing: "ne", anim: "coding" },
      { area: "lounge", tx: 4, ty: 1, facing: "sw", anim: "resting" },
    ],
  });
}

export const testTilesetJson = {
  type: "tileset",
  tiles: [
    { id: 0, x: 0, y: 0, width: 34, height: 18, properties: [{ name: "name", value: "floor" }, { name: "footprint", value: "1x1" }] },
    { id: 1, x: 34, y: 0, width: 66, height: 50, properties: [{ name: "name", value: "desk" }, { name: "footprint", value: "2x1" }, { name: "blocks", value: true }] },
    { id: 2, x: 100, y: 0, width: 34, height: 60, properties: [{ name: "name", value: "wall" }, { name: "footprint", value: "1x1" }, { name: "blocks", value: true }] },
    { id: 3, x: 0, y: 60, width: 22, height: 22, properties: [{ name: "name", value: "chair" }, { name: "footprint", value: "1x1" }, { name: "seat", value: true }, { name: "front", value: "chair_front" }] },
    { id: 4, x: 22, y: 60, width: 10, height: 9, properties: [{ name: "name", value: "chair_front" }, { name: "footprint", value: "1x1" }, { name: "layer", value: "front" }] },
    { id: 5, x: 32, y: 60, width: 19, height: 34, properties: [{ name: "name", value: "glass" }, { name: "footprint", value: "1x1" }, { name: "edges", value: "ne" }] },
    { id: 6, x: 51, y: 60, width: 31, height: 32, properties: [{ name: "name", value: "sofa" }, { name: "footprint", value: "1x1" }, { name: "seat", value: true }, { name: "edges", value: "ne,nw,se" }] },
    { id: 7, x: 82, y: 60, width: 45, height: 44, properties: [{ name: "name", value: "workstation" }, { name: "footprint", value: "2x1" }, { name: "blocks", value: true }, { name: "screens", value: "-30,-34;-16,-27" }] },
    { id: 8, x: 127, y: 60, width: 30, height: 15, properties: [{ name: "name", value: "rug" }, { name: "footprint", value: "1x1" }, { name: "layer", value: "ground" }] },
  ],
};

/** Open w x h floor (no walls) with the given furniture, for path and seat tests; areas cover the whole map. */
export function openMapJson(w: number, h: number, furniture: { gid: number; tx: number; ty: number; w?: number; h?: number }[] = []) {
  return officeMap({
    width: w,
    height: h,
    tileset: "tiles.tsj",
    floor: new Array(w * h).fill(1),
    walls: new Array(w * h).fill(0),
    furniture: furniture.map((f) => ({ w: 1, h: 1, ...f })),
    areas: [
      { name: "engineering", tx: 0, ty: 0, w, h },
      { name: "entrance", tx: 0, ty: 0, w: 1, h: 1 },
    ],
    interactions: [{ area: "entrance", tx: 0, ty: 0, facing: "sw", anim: "spawn" }],
  });
}

/**
 * Small office with every place kind (8 x 6 tiles, gids from testTilesetJson):
 *   y\x 0 1 2 3 4 5 6 7
 *   0   . W W . . . . .    W = workstation (gid 8, 2x1, monitors face +y), engineering x0-3 y0-2
 *   1   . c c . . m m .    c = desk chairs facing ne; m = meeting chairs facing sw (conference x4-7 y0-2)
 *   2   . . . . . . . .
 *   3   . . . . . . . d    d = door (Reception x7 y3-5, first point)
 *   4   . s . . . r . d    s = sofa (lounge x0-3 y3-5), r = library chair (research x4-6 y3-5), l = its look spot
 *   5   . . . . . l . d
 */
export function officeTestMapJson() {
  return officeMap({
    width: 8,
    height: 6,
    tileset: "tiles.tsj",
    floor: new Array(48).fill(1),
    walls: new Array(48).fill(0),
    furniture: [
      { gid: 8, tx: 1, ty: 0, w: 2, h: 1 },
      { gid: 4, tx: 1, ty: 1, w: 1, h: 1 },
      { gid: 4, tx: 2, ty: 1, w: 1, h: 1 },
      { gid: 4, tx: 5, ty: 1, w: 1, h: 1 },
      { gid: 4, tx: 6, ty: 1, w: 1, h: 1 },
      { gid: 7, tx: 1, ty: 4, w: 1, h: 1 },
      { gid: 4, tx: 5, ty: 4, w: 1, h: 1 },
      { gid: 4, tx: 6, ty: 4, w: 1, h: 1 },
    ],
    areas: [
      { name: "engineering", tx: 0, ty: 0, w: 4, h: 3 },
      { name: "conference", tx: 4, ty: 0, w: 4, h: 3 },
      { name: "lounge", tx: 0, ty: 3, w: 4, h: 3 },
      { name: "research", tx: 4, ty: 3, w: 3, h: 3 },
      { name: "entrance", tx: 7, ty: 3, w: 1, h: 3 },
    ],
    interactions: [
      { area: "entrance", tx: 7, ty: 4, facing: "nw", anim: "spawn" },
      { area: "entrance", tx: 7, ty: 3, facing: "nw", anim: "spawn" },
      { area: "entrance", tx: 7, ty: 5, facing: "nw", anim: "spawn" },
      { area: "engineering", tx: 1, ty: 1, facing: "ne", anim: "coding" },
      { area: "engineering", tx: 2, ty: 1, facing: "ne", anim: "coding" },
      { area: "conference", tx: 5, ty: 1, facing: "sw", anim: "planning" },
      { area: "conference", tx: 6, ty: 1, facing: "sw", anim: "planning" },
      { area: "lounge", tx: 1, ty: 4, facing: "sw", anim: "resting" },
      { area: "research", tx: 5, ty: 4, facing: "se", anim: "reading", role: "read" },
      { area: "research", tx: 6, ty: 4, facing: "se", anim: "reading", role: "read" },
      { area: "research", tx: 5, ty: 5, facing: "nw", anim: "researching", role: "look" },
    ],
  });
}
