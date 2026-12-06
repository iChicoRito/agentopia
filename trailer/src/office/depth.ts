// Port of the pure depth rules from src/office/depth.ts (same numbers, no Pixi).
// Tie-break inside one depth: furniture, then characters; a seat's front part draws over a seated agent.

export const LAYER = { furniture: 1, screen: 1.5, character: 2, front: 3 } as const;

export type Footprint = { tx: number; ty: number; w: number; h: number };
export type Point = { x: number; y: number };

type WallPlaneMap = {
  width: number;
  walls: readonly number[];
  tiles: ReadonlyMap<number, { facing: string | null }>;
};

/** Painter's order key: sum of the centre of the front-most footprint tile (or the character's centre). */
export function depthOf(item: Footprint | Point, layer: number): number {
  const sum = "tx" in item ? item.tx + item.w - 0.5 + (item.ty + item.h - 0.5) : item.x + item.y;
  return sum * 10 + layer;
}

/** Whether a footprint stands on a cell whose full-height wall is on its back (`sw`) or left (`se`) edge. */
export function onWallPlane(f: Footprint, map: WallPlaneMap): boolean {
  for (let ty = f.ty; ty < f.ty + f.h; ty++)
    for (let tx = f.tx; tx < f.tx + f.w; tx++) {
      const gid = map.walls[ty * map.width + tx];
      const facing = gid ? map.tiles.get(gid)?.facing : null;
      if (facing === "sw" || facing === "se") return true;
    }
  return false;
}

/** Furniture's painter key; a piece on a back or left wall is keyed by that wall plane. */
export function furnitureDepth(f: Footprint, onWall: boolean, layer: number = LAYER.furniture): number {
  const sum = onWall ? f.tx + 0.5 + f.ty + 0.5 : f.tx + f.w - 0.5 + (f.ty + f.h - 0.5);
  return sum * 10 + layer;
}

/** A character's painter key: its own point, never its seat's footprint. */
export function mascotDepth(at: Point): number {
  return depthOf(at, LAYER.character);
}
