import { PALETTE, TRANSPARENT } from "./palette.ts";

/** A pixel grid of palette indices. Every color must come from PALETTE. */
export class Grid {
  readonly width: number;
  readonly height: number;
  readonly px: Int16Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.px = new Int16Array(width * height).fill(TRANSPARENT);
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  get(x: number, y: number): number {
    return this.inside(x, y) ? this.px[y * this.width + x] : TRANSPARENT;
  }

  /** Pixels outside the grid are ignored; colors outside the palette throw. */
  set(x: number, y: number, c: number): void {
    if (!Number.isInteger(c) || c < TRANSPARENT || c >= PALETTE.length) throw new Error(`color ${c} is not in the palette`);
    if (this.inside(x, y)) this.px[y * this.width + x] = c;
  }

  rect(x: number, y: number, w: number, h: number, c: number): void {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
  }

  /** Fills every pixel whose center lies inside the polygon (edges included). */
  poly(pts: readonly (readonly [number, number])[], c: number): void {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++)
        if (insidePoly(pts, x + 0.5, y + 0.5)) this.set(x, y, c);
  }

  /** Copies the opaque pixels of src with its top-left at (x, y). */
  blit(src: Grid, x: number, y: number, flipX = false): void {
    for (let j = 0; j < src.height; j++)
      for (let i = 0; i < src.width; i++) {
        const c = src.get(flipX ? src.width - 1 - i : i, j);
        if (c !== TRANSPARENT) this.set(x + i, y + j, c);
      }
  }

  /** Paints each transparent pixel that touches an opaque one (4 neighbours) with outlineOf(that pixel). */
  outline(outlineOf: (c: number) => number): void {
    const src = this.px.slice();
    const at = (x: number, y: number) => (this.inside(x, y) ? src[y * this.width + x] : TRANSPARENT);
    for (let y = 0; y < this.height; y++)
      for (let x = 0; x < this.width; x++) {
        if (at(x, y) !== TRANSPARENT) continue;
        const n = [at(x, y - 1), at(x - 1, y), at(x + 1, y), at(x, y + 1)].find((c) => c !== TRANSPARENT);
        if (n !== undefined) this.set(x, y, outlineOf(n));
      }
  }

  toRgba(): Uint8Array {
    const out = new Uint8Array(this.width * this.height * 4);
    this.px.forEach((c, i) => {
      if (c === TRANSPARENT) return;
      const h = PALETTE[c];
      out.set([parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255], i * 4);
    });
    return out;
  }

  /** Nearest-neighbour upscale by an integer factor. */
  scale(k: number): Grid {
    const g = new Grid(this.width * k, this.height * k);
    for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) g.px[y * g.width + x] = this.px[Math.floor(y / k) * this.width + Math.floor(x / k)];
    return g;
  }
}

function insidePoly(pts: readonly (readonly [number, number])[], x: number, y: number): boolean {
  // Edge points count as inside, so shared edges between faces leave no gaps.
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j];
    const [bx, by] = pts[i];
    const cross = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (Math.abs(cross) < 1e-9 && x >= Math.min(ax, bx) && x <= Math.max(ax, bx) && y >= Math.min(ay, by) && y <= Math.max(ay, by)) return true;
  }
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
