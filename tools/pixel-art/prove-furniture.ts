// Proof sheet: two furniture pieces drawn as code, rendered at 6x for inspection.
// Run: node tools/pixel-art/prove-furniture.ts  ->  docs/art/prove-furniture@6x.png
// This file is a demo only; it is not part of the art build (build.ts does not import it).
import { mkdirSync, writeFileSync } from "node:fs";
import { Grid } from "./grid.ts";
import { isoBox, isoLine, TILE, type Origin } from "./iso.ts";
import { C, outlineOf } from "./palette.ts";
import { encodePng } from "./png.ts";

const SCRATCH = 128;

function render(w: number, h: number, draw: (g: Grid, o: Origin) => void): Grid {
  const o: Origin = { ox: SCRATCH / 2 - (w - h) * TILE, oy: SCRATCH * 0.75 - ((w + h) * TILE) / 2 };
  const g = new Grid(SCRATCH, SCRATCH);
  draw(g, o);
  g.outline(outlineOf);
  let [x0, y0, x1, y1] = [SCRATCH, SCRATCH, -1, -1];
  for (let y = 0; y < SCRATCH; y++)
    for (let x = 0; x < SCRATCH; x++)
      if (g.get(x, y) !== -1) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  const out = new Grid(x1 - x0 + 1, y1 - y0 + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.px[(y - y0) * out.width + (x - x0)] = g.get(x, y);
  return out;
}

/** Filing cabinet: 1x1 footprint, two-drawer tower with handles and a paper tray. */
function cabinet(g: Grid, o: Origin): void {
  const r = C.metal;
  const dk = C.device;
  isoBox(g, o, { x: 3, y: 3, z: 0, w: 10, d: 10, h: 24 }, r);
  for (const z of [8, 15]) {
    isoLine(g, o, [3, 13, z], [13, 13, z], r.outline);
    isoLine(g, o, [13, 3, z], [13, 13, z], r.outline);
  }
  isoLine(g, o, [6, 13, 20], [10, 13, 20], dk.base);
  isoLine(g, o, [6, 13, 12], [10, 13, 12], dk.base);
  isoLine(g, o, [13, 6, 20], [13, 10, 20], dk.shadow);
  isoLine(g, o, [13, 6, 12], [13, 10, 12], dk.shadow);
  isoBox(g, o, { x: 5, y: 5, z: 24, w: 6, d: 6, h: 1 }, C.paper);
}

/** Office printer: 2x1 footprint, wide body, paper feed, output slot, status light. */
function printer(g: Grid, o: Origin): void {
  const body = C.device;
  isoBox(g, o, { x: 2, y: 3, z: 0, w: 26, d: 12, h: 9 }, body);
  isoBox(g, o, { x: 4, y: 5, z: 9, w: 10, d: 8, h: 3 }, C.paper);
  isoLine(g, o, [8, 15, 5], [22, 15, 5], body.outline);
  isoLine(g, o, [8, 15, 6], [22, 15, 6], C.screen.light);
  isoLine(g, o, [20, 15, 7], [23, 15, 7], C.code.base);
}

const cab = render(1, 1, cabinet);
const prn = render(2, 1, printer);

const k = 6;
const gap = 8;
const W = cab.width * k + gap + prn.width * k;
const H = Math.max(cab.height * k, prn.height * k);
const sheet = new Grid(W + 16, H + 16);
sheet.rect(0, 0, sheet.width, sheet.height, C.void.base);
sheet.blit(cab.scale(k), 8, 8);
sheet.blit(prn.scale(k), 8 + cab.width * k + gap, 8);

const dir = new URL("../../docs/art/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("prove-furniture@6x.png", dir), encodePng(sheet.width, sheet.height, sheet.toRgba()));
console.log(`wrote docs/art/prove-furniture@6x.png (${sheet.width}x${sheet.height})`);
