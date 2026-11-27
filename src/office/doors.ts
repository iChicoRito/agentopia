import type { Facing } from "./tiled";

const STEP: Record<Facing, [number, number]> = { ne: [0, -1], sw: [0, 1], nw: [-1, 0], se: [1, 0] };

/** How long a door stays open after the last person has left its tiles, so it does not flap shut between two steps. */
export const DOOR_HOLD_MS = 400;

/** The tiles where someone opens a door: the doorway's own tile and the tile across the door's wall (`side`). */
export function doorTiles(tx: number, ty: number, side: Facing): [number, number][] {
  return [[tx, ty], [tx + STEP[side][0], ty + STEP[side][1]]];
}

/** Whether anyone stands on one of a door's tiles; positions are tile coordinates, fractional while walking. */
export function someoneAt(tiles: readonly [number, number][], at: Iterable<{ x: number; y: number }>): boolean {
  for (const p of at) if (tiles.some(([x, y]) => Math.floor(p.x) === x && Math.floor(p.y) === y)) return true;
  return false;
}
