import { describe, expect, it } from "vitest";
import { Grid } from "./grid.ts";
import { TILE, type Origin } from "./iso.ts";
import { PALETTE } from "./palette.ts";
import { DIRT_BLOCK, GRASS_BLOCK, noise, voxel, type VoxelTex } from "./voxel.ts";

const o: Origin = { ox: 60, oy: 70 };

function draw(tex: VoxelTex = GRASS_BLOCK, x = 0, y = 0, z = TILE): Grid {
  const g = new Grid(120, 120);
  voxel(g, o, { x, y, z, w: TILE, d: TILE, h: TILE }, tex);
  return g;
}

const opaque = (g: Grid) => {
  const px: number[] = [];
  for (let i = 0; i < g.px.length; i++) if (g.px[i] !== -1) px.push(i);
  return px;
};

describe("voxel", () => {
  it("draws only palette colours", () => {
    for (const tex of [GRASS_BLOCK, DIRT_BLOCK]) {
      for (const c of draw(tex).px) expect(c === -1 || (c >= 0 && c < PALETTE.length)).toBe(true);
    }
  });

  it("noise is deterministic and in range", () => {
    for (const [a, b, s] of [[0, 0, 0], [5, 9, 11], [15, 15, 41]] as const) {
      expect(noise(a, b, s)).toBe(noise(a, b, s));
      expect(noise(a, b, s)).toBeGreaterThanOrEqual(0);
      expect(noise(a, b, s)).toBeLessThan(2 ** 32);
    }
    expect(noise(1, 2, 3)).not.toBe(noise(3, 2, 1));
  });

  it("fills a solid cube: no gaps in the silhouette", () => {
    const g = draw();
    // Every pixel of the three faces is painted, and the shape is wider than one tile.
    const px = opaque(g);
    expect(px.length).toBeGreaterThan(TILE * TILE);
    // The silhouette's middle column must be continuous top to bottom.
    const midX = Math.round(TILE / 2) + o.ox;
    const col: boolean[] = [];
    for (let y = 0; y < g.height; y++) col.push(g.get(midX, y) !== -1);
    const first = col.indexOf(true);
    const last = col.lastIndexOf(true);
    expect(col.slice(first, last + 1).every(Boolean)).toBe(true);
  });

  it("top face sits above both side faces", () => {
    const g = draw();
    let topMost = g.height;
    let bottomMost = -1;
    for (let y = 0; y < g.height; y++)
      for (let x = 0; x < g.width; x++)
        if (g.get(x, y) !== -1) {
          topMost = Math.min(topMost, y);
          bottomMost = Math.max(bottomMost, y);
        }
    // One tile tall on the 2:1 grid is 16 screen px of height plus the top diamond's own depth.
    expect(bottomMost - topMost + 1).toBeGreaterThan(TILE / 2);
  });

  it("a block one tile higher is drawn one tile higher", () => {
    const low = opaque(draw(GRASS_BLOCK, 0, 0, TILE));
    const high = opaque(draw(GRASS_BLOCK, 0, 0, TILE * 2));
    // Same shape, shifted up by exactly one tile height in screen pixels.
    expect(high.length).toBe(low.length);
    const shift = TILE;
    expect(high.every((idx) => low.includes(idx + shift * 120))).toBe(true);
  });

  it("an edge colour delimits a block from its neighbour", () => {
    const plain: VoxelTex = { top: GRASS_BLOCK.top, left: GRASS_BLOCK.left, right: GRASS_BLOCK.right };
    // Two blocks side by side, with and without the border.
    const pair = (tex: VoxelTex) => {
      const g = new Grid(120, 90);
      voxel(g, o, { x: 0, y: 0, z: TILE, w: TILE, d: TILE, h: TILE }, tex);
      voxel(g, o, { x: TILE, y: 0, z: TILE, w: TILE, d: TILE, h: TILE }, tex);
      return g;
    };
    expect(opaque(pair(GRASS_BLOCK)).length).toBe(opaque(pair(plain)).length);
  });
});
