import type { Design } from "./characters.ts";
import { B } from "./palette.ts";

/** Codex / GPT: the purple terminal cloud (lavender dome, purple face with a white ">_", dark underside, two feet). Floats. */
export const CODEX: Design = {
  front: {
    base: [
      ".....LLLLLL.....",
      "...LLLLLLLLLL...",
      ".LLPPLLLLLLLLLL.",
      "MMMPPMMMMMMMMMMM",
      "MMMMMPPMMMMMMMMM",
      "MMMMMPPMMMMMMMMM",
      "MMMPPMMMQQQQQMMM",
      "MMMPPMMMQQQQQMMM",
      "DDDDDDDDDDDDDDDD",
      ".DDDDDDDDDDDDDD.",
      "....DD....DD....",
    ],
    // Cursor blink on action frames.
    accent: [
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "........MMMMM...",
      "........MMMMM...",
    ],
    // Resting: only the cursor is left.
    closed: [
      "................",
      "................",
      "...LL...........",
      "...MM...........",
      ".....MM.........",
      ".....MM.........",
      "...MM...........",
      "...MM...........",
    ],
  },
  back: {
    base: [
      ".....LLLLLL.....",
      "...LLLLLLLLLL...",
      ".LLLLLLLLLLLLLL.",
      "MMMMMMMMMMMMMMMM",
      "MMMMMMMMMMMMMMMM",
      "MMMMMMMMMMMMMMMM",
      "MMMMMMMMMMMMMMMM",
      "MMMMMMMMMMMMMMMM",
      "DDDDDDDDDDDDDDDD",
      ".DDDDDDDDDDDDDD.",
      "....DD....DD....",
    ],
  },
  colors: { L: B.cloudTop.base, M: B.cloud.base, D: B.cloudBase.base, P: B.belly.light, Q: B.belly.light },
  glyph: "PQ",
  glyphBg: "M",
  legRows: 0,
  hover: 2,
  hold: [6, 5],
};
