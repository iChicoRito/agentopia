/**
 * Tie-break inside one depth: furniture, then characters, so a mascot level with a desk's front tile draws in front;
 * then a seat's front part (a backrest or sofa arm between a seated agent and the viewer). Screens sit just above their desk.
 */
export const LAYER = { furniture: 1, screen: 1.5, character: 2, front: 3 } as const;

type Footprint = { tx: number; ty: number; w: number; h: number };
type Point = { x: number; y: number }; // tile coordinates of a character's centre

/** Painter's order key: sum of the centre of the front-most footprint tile (or the character's centre). */
export function depthOf(item: Footprint | Point, layer: number): number {
  const sum = "tx" in item ? item.tx + item.w - 0.5 + (item.ty + item.h - 0.5) : item.x + item.y;
  return sum * 10 + layer;
}
