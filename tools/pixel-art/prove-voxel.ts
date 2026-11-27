// Preview of the voxel block renderer: node tools/pixel-art/prove-voxel.ts
// Writes docs/art/prove-voxel@6x.png and docs/art/prove-voxel-terrain@4x.png
import { mkdirSync, writeFileSync } from "node:fs";
import { Grid } from "./grid.ts";
import { TILE, type Origin } from "./iso.ts";
import { C, outlineOf } from "./palette.ts";
import { encodePng } from "./png.ts";
import { DIRT_BLOCK, GRASS_BLOCK, voxel } from "./voxel.ts";

/** Crops a scene to its opaque bounds. */
function crop(g: Grid): Grid {
  let [x0, y0, x1, y1] = [g.width, g.height, -1, -1];
  for (let y = 0; y < g.height; y++)
    for (let x = 0; x < g.width; x++)
      if (g.get(x, y) !== -1) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  const out = new Grid(x1 - x0 + 1, y1 - y0 + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.px[(y - y0) * out.width + (x - x0)] = g.get(x, y);
  return out;
}

const SCRATCH = 200;

/** One block, outlined like every other tile in the tileset. */
function oneBlock(): Grid {
  const o: Origin = { ox: SCRATCH / 2, oy: SCRATCH * 0.8 };
  const g = new Grid(SCRATCH, SCRATCH);
  voxel(g, o, { x: 0, y: 0, z: TILE, w: TILE, d: TILE, h: TILE }, GRASS_BLOCK);
  g.outline(outlineOf);
  return crop(g);
}

/** A 3x3 patch of ground, one block tall, with a raised block on top: shows stacking and shared edges. */
function terrain(): Grid {
  const o: Origin = { ox: SCRATCH / 2, oy: SCRATCH * 0.78 };
  const g = new Grid(SCRATCH, SCRATCH);
  // Painted back to front so nearer blocks overlap the ones behind them.
  const cells: [number, number, number][] = [];
  for (let ty = 0; ty < 3; ty++) for (let tx = 0; tx < 3; tx++) cells.push([tx, ty, 0]);
  cells.push([1, 1, TILE]);
  for (const [tx, ty, z] of cells) {
    voxel(g, o, { x: tx * TILE, y: ty * TILE, z: z + TILE, w: TILE, d: TILE, h: TILE }, GRASS_BLOCK);
  }
  g.outline(outlineOf);
  return crop(g);
}

/** A column of two blocks at 8x: shows that a raised block's top face really is grass. */
function column(): Grid {
  const o: Origin = { ox: SCRATCH / 2, oy: SCRATCH * 0.85 };
  const g = new Grid(SCRATCH, SCRATCH);
  voxel(g, o, { x: 0, y: 0, z: 0, w: TILE, d: TILE, h: TILE }, DIRT_BLOCK);
  voxel(g, o, { x: 0, y: 0, z: TILE, w: TILE, d: TILE, h: TILE }, GRASS_BLOCK);
  g.outline(outlineOf);
  return crop(g);
}

const blocks = oneBlock();
const land = terrain();
const col = column();

const k1 = 6;
const k2 = 4;
const pad = 14;
const gap = 18;
const H = Math.max(blocks.height * k1, land.height * k2, col.height * k1);
const W = blocks.width * k1 + gap + land.width * k2 + gap + col.width * k1;
const sheet = new Grid(W + pad * 2, H + pad * 2);
sheet.rect(0, 0, sheet.width, sheet.height, C.void.base);
sheet.blit(blocks.scale(k1), pad, pad + H - blocks.height * k1);
sheet.blit(land.scale(k2), pad + blocks.width * k1 + gap, pad + H - land.height * k2);
sheet.blit(col.scale(k1), pad + blocks.width * k1 + gap + land.width * k2 + gap, pad + H - col.height * k1);

const dir = new URL("../../docs/art/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("prove-voxel@4x.png", dir), encodePng(sheet.width, sheet.height, sheet.toRgba()));
console.log(
  `wrote docs/art/prove-voxel@4x.png (${sheet.width}x${sheet.height}); block ${blocks.width}x${blocks.height}, ` +
    `terrain ${land.width}x${land.height}, column ${col.width}x${col.height}`,
);
