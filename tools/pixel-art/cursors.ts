import { Grid } from "./grid.ts";
import { C } from "./palette.ts";

const COLORS: Record<string, number> = {
  o: C.void.outline,
  w: C.paper.light,
  s: C.paper.shadow,
  a: C.spark.base,
  r: C.alert.light,
};

// Each drawn pixel becomes a 2 × 2 block in the PNG. Dots are transparent.
const GLYPHS = {
  arrow: [
    "o",
    "oo",
    "owo",
    "owwo",
    "owwwo",
    "owwwwwo",
    "owwwwwwo",
    "owwwwwwwo",
    "owwwoooooo",
    "owwo",
    "owo",
    "oo",
    "o",
  ],
  pointer: [
    "...oo",
    "..owwo",
    "..owwo",
    "..owwooo",
    "..owwowooo",
    ".oowwwowowoo",
    "owowwwwwowwo",
    "owwwwwwwwwwo",
    ".owwwwwwwwso",
    "..owwwwwwso",
    "...ossssso",
    "...ooooooo",
  ],
  grab: [
    "....oo.oo",
    "..oowwowwoo",
    ".owowwowwowo",
    ".owowwowwowo",
    ".owowwwwwowo",
    "oowwwwwwwwwo",
    "owowwwwwwwwo",
    "owwwwwwwwwso",
    ".owwwwwwwso",
    "..owwwwwso",
    "...ossssso",
    "...ooooooo",
  ],
  grabbing: [
    "...oo.oo.oo",
    "..owwowwowwoo",
    ".owwwwwwwowwo",
    ".oswoswoswwwo",
    ".oowwowwowwso",
    "ooswwwwwwwso",
    "owwwwwwwwwso",
    "owwwwwwwwso",
    ".owwwwwwso",
    "..oaaaaao",
    "..ooooooo",
  ],
  crosshair: [
    ".....ooo",
    ".....owo",
    ".....owo",
    ".....owo",
    ".....ooo",
    "ooooo...ooooo",
    "owwwo.a.owwwo",
    "ooooo...ooooo",
    ".....ooo",
    ".....owo",
    ".....owo",
    ".....owo",
    ".....ooo",
  ],
  text: [
    "..ooo...ooo",
    "..owwo.owwo",
    "..oowowowoo",
    "....owwo",
    ".....owo",
    ".....owo",
    ".....owo",
    ".....owo",
    ".....owo",
    "....owwo",
    "..oowowowoo",
    "..owwo.owwo",
    "..ooo...ooo",
  ],
  blocked: [
    "....ooooo",
    "..oorrrrroo",
    ".oorrrrrrroo",
    ".orrro.oorro",
    "orrrrro..orro",
    "orrorrro.orro",
    "orr.orrro.rro",
    "orro.orrrorro",
    "orro..orrrrro",
    ".orroo.orrro",
    ".oorrrrrrroo",
    "..oorrrrroo",
    "....ooooo",
  ],
};

export function cursorArt(): [string, Grid][] {
  return Object.entries(GLYPHS).map(([name, rows]) => {
    const grid = new Grid(13, 13);
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] !== ".") grid.set(x, y, COLORS[row[x]]);
      }
    });
    return [name, grid.scale(2)];
  });
}
