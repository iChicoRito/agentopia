/**
 * Placed seating (W12): a seat furniture tile that no stored interaction point covers gets one at load, so an office
 * saved from My Office is sittable without editing its file. Stored points always win and are never moved or doubled.
 * Pure: the parts of an office map it needs, no store, no Pixi, no catalog (the builder adapts its document to
 * SeatSource).
 */
import type { AreaId, Facing, Interaction } from "./tiled";

/**
 * What deriving a seat needs. `OfficeMap` satisfies it as is; the built-in office's document adapter
 * (src/sandbox/rooms.ts seatSourceOf) supplies its own `tiles` map, so it never builds a whole TileInfo.
 */
export type SeatSource = {
  width: number;
  height: number;
  furniture: readonly { gid: number; tx: number; ty: number; w: number; h: number }[];
  /** gid → the two tile facts seating uses; a missing gid is not a seat. */
  tiles: ReadonlyMap<number, { seat: boolean; facing: Facing | null }>;
  areaAt(tx: number, ty: number): AreaId | undefined;
  isBlocked(tx: number, ty: number): boolean;
  crosses(tx: number, ty: number, dx: number, dy: number): boolean;
};

/** The four grid steps (iso.ts): sw is +y, se +x, ne -y, nw -x. */
const STEPS: readonly [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];

/**
 * Every walkable cell reachable from `start` with the same 4 moves and edge crossings routes use. The start is the
 * first stored entrance point (the door); a derived seat must be reachable from it, or `validateLayout` would refuse
 * a map that was fine before its seat got a point. Returns an empty set for a start that is blocked or off the map.
 */
function reachableFrom(map: SeatSource, start: Interaction): Uint8Array {
  const { width, height } = map;
  const seen = new Uint8Array(width * height);
  if (start.tx < 0 || start.ty < 0 || start.tx >= width || start.ty >= height || map.isBlocked(start.tx, start.ty)) return seen;
  const queue = [start.ty * width + start.tx];
  seen[queue[0]] = 1;
  for (let i = 0; i < queue.length; i++) {
    const tx = queue[i] % width;
    const ty = (queue[i] - tx) / width;
    for (const [dx, dy] of STEPS) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const at = ny * width + nx;
      if (seen[at] || map.isBlocked(nx, ny) || !map.crosses(tx, ty, dx, dy)) continue;
      seen[at] = 1;
      queue.push(at);
    }
  }
  return seen;
}

/**
 * One "resting" point for every seat furniture tile that has no stored point at its tile, facing the way the seat
 * tile faces (sw when it has no facing). A seat tile that is blocked (a piece placed over a wall cell) or outside
 * every area gives no point, and neither does a seat with no inside, walkable side to be reached across (its own
 * back and arms count through `crosses`). When the stored points include an entrance one (the door), a seat is also
 * skipped when it is walled off from the door, so derivation never makes a reachable-points check fail; a map with
 * no stored entrance point keeps the local side check only, since there is no start to flood from. Points are
 * appended in furniture order; `stored` is only read.
 */
export function deriveSeatSpots(map: SeatSource, stored: readonly Interaction[]): Interaction[] {
  const seen = new Set<number>();
  for (const p of stored) seen.add(p.ty * map.width + p.tx);
  const door = stored.find((p) => p.area === "entrance");
  const reached = door ? reachableFrom(map, door) : null;
  const out: Interaction[] = [];
  for (const f of map.furniture) {
    const tile = map.tiles.get(f.gid);
    if (!tile?.seat) continue;
    const facing: Facing = tile.facing ?? "sw";
    for (let ty = f.ty; ty < f.ty + f.h; ty++)
      for (let tx = f.tx; tx < f.tx + f.w; tx++) {
        const key = ty * map.width + tx;
        if (seen.has(key) || map.isBlocked(tx, ty)) continue;
        const area = map.areaAt(tx, ty);
        if (!area) continue;
        const approaches = STEPS.filter(([dx, dy]) => !map.isBlocked(tx + dx, ty + dy) && map.crosses(tx, ty, dx, dy));
        if (!approaches.length) continue;
        if (reached && reached[key] !== 1 && !approaches.some(([dx, dy]) => reached[(ty + dy) * map.width + tx + dx] === 1)) continue;
        seen.add(key);
        out.push({ area, tx, ty, facing, anim: "resting" });
      }
  }
  return out;
}
