// Preview of the break-room pieces drawn in furniture.ts.
// Run: node tools/pixel-art/prove-gaming.ts  ->  docs/art/prove-gaming@4x.png
// Demo only: build.ts does not import this.
import { mkdirSync, writeFileSync } from "node:fs";
import { arcade, beanBag, console as gameConsole, lavaLamp, tv } from "./furniture.ts";
import { Grid } from "./grid.ts";
import { TILE, type Origin } from "./iso.ts";
import { C, outlineOf } from "./palette.ts";
import { encodePng } from "./png.ts";

const SCRATCH = 200;

/** Draws one tile on a scratch grid at the footprint's top corner, outlines and crops it. */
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

const pieces = [
  { name: "tv", w: 2, h: 1 },
  { name: "console", w: 2, h: 1 },
  { name: "lavaLamp", w: 1, h: 1 },
  { name: "beanBag", w: 1, h: 1 },
  { name: "arcade", w: 1, h: 1 },
];

const DRAW: Record<string, (g: Grid, o: Origin) => void> = {
  tv: (g, o) => tv(g, o, 0, 0),
  console: (g, o) => gameConsole(g, o, 0, 0),
  lavaLamp: (g, o) => lavaLamp(g, o, 0, 0),
  beanBag: (g, o) => beanBag(g, o, 0, 0),
  arcade: (g, o) => arcade(g, o, 0, 0),
};

const renders = pieces.map((p) => ({ name: p.name, grid: render(p.w, p.h, DRAW[p.name]) }));
const k = 4;
const gap = 14;
const pad = 12;
const tallest = Math.max(...renders.map((p) => p.grid.height));
const totalW = renders.reduce((s, p) => s + p.grid.width * k, 0) + gap * (renders.length - 1);
const sheet = new Grid(totalW + pad * 2, tallest * k + pad * 2);
sheet.rect(0, 0, sheet.width, sheet.height, C.void.base);

let x = pad;
for (const p of renders) {
  // Ground line so each piece's feet are comparable.
  const groundY = pad + tallest * k;
  sheet.rect(x, groundY, p.grid.width * k, 1, C.void.shadow);
  sheet.blit(p.grid.scale(k), x, groundY - p.grid.height * k);
  x += p.grid.width * k + gap;
}

const dir = new URL("../../docs/art/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("prove-gaming@4x.png", dir), encodePng(sheet.width, sheet.height, sheet.toRgba()));
console.log(
  `wrote docs/art/prove-gaming@4x.png (${sheet.width}x${sheet.height})\n` +
    renders.map((p) => `  ${p.name.padEnd(10)} ${p.grid.width}x${p.grid.height}`).join("\n"),
);
