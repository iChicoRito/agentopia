import type { Tile } from "./iso";

/** What paths need from a map: blocked tiles and, optionally, blocked edges (sofa backs, glass). */
export type Grid = { width: number; height: number; isBlocked(tx: number, ty: number): boolean; crosses?(tx: number, ty: number, dx: number, dy: number): boolean };

/** The 4 grid moves: on screen they are the 4 diagonals, the directions a character can face. */
const DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
] as const;
/** Cost of a change of direction: tiny, so a path is never longer, only the one with the fewest turns among the shortest. */
const TURN = 0.001;

const step = (g: Grid, x: number, y: number, dx: number, dy: number) => !g.isBlocked(x + dx, y + dy) && (g.crosses?.(x, y, dx, dy) ?? true);

/** Every tile reachable from `from` with findPath's moves, as `ty * width + tx`: one flood fill instead of a path search per target. */
export function reachableFrom(g: Grid, from: Tile): Set<number> {
  const key = (x: number, y: number) => y * g.width + x;
  const seen = new Set([key(from.tx, from.ty)]);
  const queue: [number, number][] = [[from.tx, from.ty]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of DIRS) {
      if (!step(g, x, y, dx, dy) || seen.has(key(x + dx, y + dy))) continue;
      seen.add(key(x + dx, y + dy));
      queue.push([x + dx, y + dy]);
    }
  }
  return seen;
}

/**
 * A* over walkable tiles with the 4 grid moves; the state is (tile, direction), so turns can cost a little and open
 * floor gives L-shaped paths. Manhattan heuristic; a binary heap keeps 128x128 custom maps fast.
 */
export function findPath(g: Grid, from: Tile, to: Tile): Tile[] | null {
  if (g.isBlocked(to.tx, to.ty)) return null;
  const W = g.width;
  const S = 5; // directions 0-3, 4 = the start (no direction yet)
  const state = (x: number, y: number, d: number) => (y * W + x) * S + d;
  const h = (x: number, y: number) => Math.abs(x - to.tx) + Math.abs(y - to.ty);
  const cost = new Map<number, number>([[state(from.tx, from.ty, 4), 0]]);
  const came = new Map<number, number>();
  const heap = new Heap();
  heap.push(h(from.tx, from.ty), state(from.tx, from.ty, 4));
  const closed = new Set<number>();
  while (heap.size) {
    const cur = heap.pop();
    if (closed.has(cur)) continue;
    closed.add(cur);
    const d = cur % S;
    const t = (cur - d) / S;
    const x = t % W;
    const y = (t - x) / W;
    if (x === to.tx && y === to.ty) {
      const path: Tile[] = [];
      for (let k: number | undefined = cur; k !== undefined; k = came.get(k)) {
        const tk = Math.floor(k / S);
        path.push({ tx: tk % W, ty: Math.floor(tk / W) });
      }
      return path.reverse();
    }
    const c0 = cost.get(cur)!;
    DIRS.forEach(([dx, dy], nd) => {
      if (!step(g, x, y, dx, dy)) return;
      const next = state(x + dx, y + dy, nd);
      const c = c0 + 1 + (d !== 4 && d !== nd ? TURN : 0);
      if (c < (cost.get(next) ?? Infinity)) {
        cost.set(next, c);
        came.set(next, cur);
        heap.push(c + h(x + dx, y + dy), next);
      }
    });
  }
  return null;
}

/** Min-heap of (priority, value). */
class Heap {
  private p: number[] = [];
  private v: number[] = [];
  get size() {
    return this.p.length;
  }
  push(pri: number, val: number): void {
    const { p, v } = this;
    let i = p.length;
    p.push(pri);
    v.push(val);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (p[up] <= pri) break;
      p[i] = p[up];
      v[i] = v[up];
      i = up;
    }
    p[i] = pri;
    v[i] = val;
  }
  pop(): number {
    const { p, v } = this;
    const top = v[0];
    const lastP = p.pop()!;
    const lastV = v.pop()!;
    if (p.length) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= p.length) break;
        const r = l + 1;
        const m = r < p.length && p[r] < p[l] ? r : l;
        if (p[m] >= lastP) break;
        p[i] = p[m];
        v[i] = v[m];
        i = m;
      }
      p[i] = lastP;
      v[i] = lastV;
    }
    return top;
  }
}
