import { describe, expect, it } from "vitest";
import { HALF_THEMES } from "./furniture";
import { Grid } from "./grid";
import { C } from "./palette";
import { officeTiles } from "./tiles";

/**
 * Wall runs must read as one piece: across a join the top edge keeps the outline the rest of the run has, and the
 * silhouette stays a 2:1 staircase (two screen columns per row). A cream tooth where the outline should be, or a
 * three-column step, is the 1 px bump the owner saw at every junction.
 */
const tiles = officeTiles();
const byName = (name: string) => {
  const t = tiles.find((x) => x.name === name);
  if (!t) throw new Error(`no tile ${name}`);
  return t;
};

/** Blits 1 x 1 tiles at their map cells, placed as stage.ts and the app place them (anchor at the footprint's front corner). */
function scene(pieces: { name: string; tx: number; ty: number }[]): Grid {
  const g = new Grid(260, 220);
  const ox = 110;
  const oy = 60;
  for (const { name, tx, ty } of pieces) {
    const t = byName(name);
    g.blit(t.grid, ox + (tx - ty) * 16 - Number(t.props!.ax), oy + (tx + ty) * 8 + 16 - Number(t.props!.ay));
  }
  return g;
}

/** A straight run of two pieces: the closed piece that starts it, then a `_join` piece continuing it. */
function run(pieces: string[], side: "x" | "y"): Grid {
  return scene(pieces.map((name, i) => ({ name, tx: side === "x" ? i : 0, ty: side === "x" ? 0 : i })));
}

type Edge = { x: number; y: number; c: number };

/** The topmost opaque pixel of every drawn column of the run. */
function topEdge(g: Grid): Edge[] {
  const edge: Edge[] = [];
  for (let x = 0; x < g.width; x++)
    for (let y = 0; y < g.height; y++) {
      const c = g.get(x, y);
      if (c !== -1) {
        edge.push({ x, y, c });
        break;
      }
    }
  return edge;
}

/** Lengths of consecutive columns that share a top row; a 2:1 edge makes runs of at most two. */
function rowRuns(edge: Edge[]): number[] {
  const runs: number[] = [];
  let n = 0;
  let prev: number | null = null;
  for (const e of edge) {
    if (e.y === prev) n++;
    else {
      if (prev !== null) runs.push(n);
      prev = e.y;
      n = 1;
    }
  }
  runs.push(n);
  return runs;
}

/** Drops the run's free ends (its closed caps), which keep their wider top face and outline by design. */
function inner(edge: Edge[]): Edge[] {
  const first = edge[0].x + 8;
  const last = edge[edge.length - 1].x - 8;
  return edge.filter((e) => e.x > first && e.x < last);
}

/** Asserts an unbroken outline along the top edge, and no 1 px plateau in the staircase. */
function expectSeamless(edge: Edge[], label: string): void {
  for (const e of inner(edge)) expect(e.c, `${label}: top pixel at x=${e.x} is not the cap outline`).toBe(C.cream.outline);
  for (const n of rowRuns(inner(edge))) expect(n, `${label}: ${n} columns share a top row`).toBeLessThanOrEqual(2);
}

describe("wall seams: connected pieces read as one wall", () => {
  it("joins a department half wall without a bump on its cream cap", () => {
    for (const theme of HALF_THEMES)
      for (const side of ["x", "y"] as const)
        expectSeamless(topEdge(run([`half_wall_${side}_${theme}`, `half_wall_${side}_${theme}_join`], side)), `half_wall_${side}_${theme}`);
  });

  it("keeps a run of full-height back walls straight", () => {
    for (const side of ["x", "y"] as const) expectSeamless(topEdge(run([`wall_${side}_research`, `wall_${side}_research`], side)), `wall_${side}_research`);
  });

  it("keeps a run of cream front low walls straight", () => {
    for (const side of ["x", "y"] as const)
      expectSeamless(topEdge(run([`front_wall_${side}_cream`, `front_wall_${side}_cream_join`], side)), `front_wall_${side}_cream`);
  });

  it("keeps the cap outline where a corner arm joins a run", () => {
    for (const [corner, piece, tx, ty] of [
      ["half_wall_corner_research_joinx_sw", "half_wall_x_research", 1, 0],
      ["half_wall_corner_research_joiny_sw", "half_wall_y_research", 0, 1],
    ] as const) {
      // A half wall's whole top edge is outline, so any other colour is the cream tooth.
      const edge = topEdge(scene([{ name: corner, tx: 0, ty: 0 }, { name: piece, tx, ty }]));
      expect(edge.length).toBeGreaterThan(0);
      for (const e of edge) expect(e.c, `${corner}: top pixel at x=${e.x} is not the cap outline`).toBe(C.cream.outline);
    }
  });
});
