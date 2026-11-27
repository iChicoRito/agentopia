/** Tile 32x16 (2:1). Tile (tx, ty) -> screen point of the diamond's top corner (docs/art/style-guide.md). */
export const TILE_W = 32;
export const TILE_H = 16;

export type Tile = { tx: number; ty: number };

export const tileToScreen = (tx: number, ty: number) => ({ x: (tx - ty) * (TILE_W / 2), y: (tx + ty) * (TILE_H / 2) });

export function screenToTile(x: number, y: number): Tile {
  const a = x / (TILE_W / 2);
  const b = y / (TILE_H / 2);
  return { tx: Math.floor((a + b) / 2), ty: Math.floor((b - a) / 2) };
}

/** Screen px reserved above the map for the back walls. */
export const WALL_ROOM = 64;
export type Bounds = { x: number; y: number; w: number; h: number };

/** Map size in art pixels (with room for walls above). */
export function mapBounds(width: number, height: number): Bounds {
  return { x: -height * (TILE_W / 2), y: -WALL_ROOM, w: (width + height) * (TILE_W / 2), h: (width + height) * (TILE_H / 2) + WALL_ROOM + 8 };
}
