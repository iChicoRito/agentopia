import type { Tag } from "./aseprite.ts";
import { Grid } from "./grid.ts";
import { C, outlineOf } from "./palette.ts";

/** Indicator frames are 12x14; drawn above the mascot's head. Bottom centre is the anchor. */
export const INDICATOR = { w: 12, h: 14 } as const;

// Pixel masks ('#' = fill). Kept tiny and readable at 1x.
const ICONS: Record<string, { ramp: { light: number; base: number; shadow: number; outline: number }; rows: string[] }> = {
  permission: { ramp: C.spark, rows: ["  ##  ", "  ##  ", "  ##  ", "  ##  ", "  ##  ", "      ", "  ##  ", "  ##  "] },
  error: { ramp: C.alert, rows: ["##  ##", "### ##", " #### ", "  ##  ", " #### ", "## ###", "##  ##"] },
  waiting: { ramp: C.paper, rows: ["## ## ##", "## ## ##"] },
  completed: { ramp: C.spark, rows: ["   #   ", "   #   ", "  ###  ", "#######", "  ###  ", "   #   ", "   #   "] },
  inferred: { ramp: C.paper, rows: [" #### ", "##  ##", "    ##", "   ## ", "  ##  ", "      ", "  ##  "] },
};

function icon(name: string, lift: number, hollow: boolean, dots = 3): Grid {
  const { ramp, rows } = ICONS[name];
  const g = new Grid(INDICATOR.w, INDICATOR.h);
  const w = rows[0].length;
  const x0 = Math.floor((INDICATOR.w - w) / 2);
  const y0 = INDICATOR.h - 2 - rows.length - lift;
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      // waiting: only the first `dots` dots are drawn (the animation counts up)
      if (ch === "#" && !(name === "waiting" && Math.floor(x / 3) >= dots)) g.set(x0 + x, y0 + y, y === 0 ? ramp.light : ramp.base);
    }),
  );
  g.outline(outlineOf);
  if (hollow) for (let i = 0; i < g.px.length; i++) if (g.px[i] === ramp.base || g.px[i] === ramp.light) g.px[i] = -1;
  return g;
}

// Chat bubbles between agents (prompt-02): white balloon with a tail, an icon inside. 11 wide, 9 tall plus the tail.
const BUBBLE = [
  ".#########.",
  "###########",
  "###########",
  "###########",
  "###########",
  "###########",
  ".#########.",
  "...##......",
  "...#.......",
];
const BUBBLE_ICONS: Record<string, string[]> = {
  talk: ["#.#.#"], // ...
  handoff: ["#..", ".#.", "..#", ".#.", "#.."], // >
  done: ["....#", "...#.", "#.#..", ".#..."], // check
  ask: [".##.", "#..#", "..#.", "....", "..#."], // ?
};

function bubble(name: string, pop: boolean): Grid {
  const g = new Grid(INDICATOR.w, INDICATOR.h);
  const y0 = INDICATOR.h - BUBBLE.length - 1;
  BUBBLE.forEach((row, y) => [...row].forEach((ch, x) => ch === "#" && g.set(x, y0 + y, y === 0 ? C.paper.light : C.paper.light)));
  g.outline(outlineOf);
  const icon = BUBBLE_ICONS[name];
  const ix = Math.floor((11 - icon[0].length) / 2);
  const iy = y0 + 1 + Math.floor((5 - icon.length) / 2);
  const color = name === "done" ? C.code.shadow : name === "ask" ? C.spark.shadow : C.chair.base;
  icon.forEach((row, y) => [...row].forEach((ch, x) => ch === "#" && g.set(ix + x, iy + y, color)));
  if (!pop) return g;
  // Pop-in frame: the balloon one pixel lower (it rises into place).
  const p = new Grid(INDICATOR.w, INDICATOR.h);
  p.blit(g, 0, 1);
  return p;
}

/** Indicator sheet: tags `<name>` (observed) and `<name>_hollow` (inferred), plus `inferred` (the "?" mark) and the `bubble_<kind>` chat bubbles. */
export function indicatorFrames(): { frames: { name: string; grid: Grid; ms: number }[]; tags: Tag[] } {
  const frames: { name: string; grid: Grid; ms: number }[] = [];
  const tags: Tag[] = [];
  const add = (tag: string, grids: Grid[], ms: number) => {
    tags.push({ name: tag, from: frames.length, to: frames.length + grids.length - 1, direction: "forward" });
    grids.forEach((grid, i) => frames.push({ name: `${tag}_${i}`, grid, ms }));
  };
  for (const hollow of [false, true]) {
    const s = hollow ? "_hollow" : "";
    add(`permission${s}`, [icon("permission", 0, hollow), icon("permission", 1, hollow)], 250);
    add(`error${s}`, [icon("error", 0, hollow), icon("error", 0, hollow)], 300);
    add(`waiting${s}`, [1, 2, 3].map((n) => icon("waiting", 0, hollow, n)), 400);
    add(`completed${s}`, [icon("completed", 0, hollow), icon("completed", 2, hollow)], 200);
  }
  add("inferred", [icon("inferred", 0, false)], 1000);
  for (const kind of Object.keys(BUBBLE_ICONS)) add(`bubble_${kind}`, [bubble(kind, true), bubble(kind, false)], 120);
  return { frames, tags };
}
