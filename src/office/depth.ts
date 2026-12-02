/**
 * Tie-break inside one depth: furniture, then characters, so a mascot level with a desk's front tile draws in front;
 * then a seat's front part (a backrest or sofa arm between a seated agent and the viewer). Screens sit just above their desk.
 */
export const LAYER = { furniture: 1, screen: 1.5, character: 2, front: 3 } as const;

type Footprint = { tx: number; ty: number; w: number; h: number };
type Point = { x: number; y: number }; // tile coordinates of a character's centre
/** What the depth rule needs from the map: the full-height wall on each cell and the side it stands on. */
type WallPlaneMap = { width: number; walls: readonly number[]; tiles: ReadonlyMap<number, { facing: string | null }> };

/** Painter's order key: sum of the centre of the front-most footprint tile (or the character's centre). */
export function depthOf(item: Footprint | Point, layer: number): number {
  const sum = "tx" in item ? item.tx + item.w - 0.5 + (item.ty + item.h - 0.5) : item.x + item.y;
  return sum * 10 + layer;
}

/**
 * Whether a footprint stands on a cell whose full-height wall is on its back (`sw`) or left (`se`) edge. A wall there
 * leaves no floor behind the piece, so the piece hangs on the wall plane rather than standing in the room.
 */
export function onWallPlane(f: Footprint, map: WallPlaneMap): boolean {
  for (let ty = f.ty; ty < f.ty + f.h; ty++)
    for (let tx = f.tx; tx < f.tx + f.w; tx++) {
      const gid = map.walls[ty * map.width + tx];
      const facing = gid ? map.tiles.get(gid)?.facing : null;
      if (facing === "sw" || facing === "se") return true;
    }
  return false;
}

/**
 * Furniture's painter key. A piece on a back or left wall is keyed by that wall plane (its back-left tile), not by its
 * front-most tile: a 2-tile board would otherwise out-sort a character on the tile in front of its far half, and at
 * the shared tile's corners even a character right in front of its near half. Floor-standing furniture keeps the
 * front-most tile, so a character behind it stays behind (src/office/wallDepth.test.ts).
 */
export function furnitureDepth(f: Footprint, onWall: boolean, layer: number = LAYER.furniture): number {
  const sum = onWall ? f.tx + 0.5 + f.ty + 0.5 : f.tx + f.w - 0.5 + (f.ty + f.h - 0.5);
  return sum * 10 + layer;
}

/** A character's painter key: its own point, never its seat's footprint (approved preview rule). */
export function mascotDepth(at: Point, seat?: Footprint): number {
  void seat; // the seat's front overlay is a separate higher layer
  return depthOf(at, LAYER.character);
}
