// Single-piece inspector at high zoom: node tools/pixel-art/prove-gaming.ts --one arcade
import { mkdirSync, writeFileSync } from "node:fs";
import process from "node:process";
import { arcade, beanBag, console as gameConsole, lavaLamp, tv } from "./furniture.ts";
import { Grid } from "./grid.ts";
import { TILE, type Origin } from "./iso.ts";
import { C, outlineOf } from "./palette.ts";
import { encodePng } from "./png.ts";

const SCRATCH = 200;

function render(w: number, h: number, draw: (g: Grid, o: Origin) => void): Grid {
  const o: Origin = { ox: SCRATCH / 2 - (w - h) * TILE, oy: SCRATCH * 0.78 - ((w + h) * TILE) / 2 };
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

const PIECES: Record<string, { w: number; h: number; draw: (g: Grid, o: Origin) => void }> = {
  tv: { w: 2, h: 1, draw: (g, o) => tv(g, o, 0, 0) },
  console: { w: 1, h: 1, draw: (g, o) => gameConsole(g, o, 0, 0) },
  lavaLamp: { w: 1, h: 1, draw: (g, o) => lavaLamp(g, o, 0, 0) },
  beanBag: { w: 1, h: 1, draw: (g, o) => beanBag(g, o, 0, 0) },
  arcade: { w: 1, h: 1, draw: (g, o) => arcade(g, o, 0, 0) },
};

const name = process.argv[process.argv.indexOf("--one") + 1] ?? "arcade";
const p = PIECES[name] ?? PIECES.arcade;
const grid = render(p.w, p.h, p.draw);
const k = 8;
const pad = 10;
const sheet = new Grid(grid.width * k + pad * 2, grid.height * k + pad * 2);
sheet.rect(0, 0, sheet.width, sheet.height, C.void.base);
sheet.blit(grid.scale(k), pad, pad);

const dir = new URL("../../docs/art/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL(`prove-${name}@8x.png`, dir), encodePng(sheet.width, sheet.height, sheet.toRgba()));
console.log(`wrote docs/art/prove-${name}@8x.png (${sheet.width}x${sheet.height})`);
