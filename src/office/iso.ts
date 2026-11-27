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
