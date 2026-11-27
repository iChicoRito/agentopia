/** A name tag's box in screen pixels: x is its centre, y its bottom edge (the tag's anchor). */
export type PlateBox = { x: number; y: number; w: number; h: number };

/**
 * Moves overlapping name tags apart: the tag lowest on screen keeps its place, each one above it moves up until it
 * clears every tag already placed. Returns the y of each tag, in input order.
 */
export function spreadPlates(boxes: PlateBox[], gap = 1): number[] {
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[b].y - boxes[a].y);
  const placed: PlateBox[] = [];
  const ys = boxes.map((b) => b.y);
  for (const i of order) {
    const b = { ...boxes[i] };
    for (let moved = true; moved; ) {
      moved = false;
      for (const p of placed) {
        const overlapX = Math.abs(b.x - p.x) < (b.w + p.w) / 2;
        const overlapY = b.y > p.y - p.h - gap && b.y - b.h < p.y;
        if (overlapX && overlapY) {
          b.y = p.y - p.h - gap;
          moved = true;
        }
      }
    }
    placed.push(b);
    ys[i] = b.y;
  }
  return ys;
}
