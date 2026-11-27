import type { Design } from "./characters.ts";
import { B, C } from "./palette.ts";

/** DeepSeek: the blue whale facing left (light back stripe, eye, white belly, dark rear, raised tail). Bobs and moves its tail. */
export const DEEPSEEK: Design = {
  front: {
    base: [
      "...............aa.",
      "......aaa.....aaaa",
      "....aabbbaa...aaaa",
      "..aabbbbbbbaa.aaa.",
      ".abbbbbbbbbbbaaa..",
      "aaaaaaaawwaaaaaa..",
      "aaaaaaaawkaaaaa...",
      "adddaaaaaaaaaee...",
      "addddddaaaaaee....",
      ".adddddddddee.....",
      "...aaddddeee......",
      ".....aaeee........",
    ],
    // Tail flap: the fluke tips over to the right.
    accent: [
      "...............__.",
      "..............__aa",
      "..............aaaa",
    ],
    closed: [
      "..................",
      "..................",
      "..................",
      "..................",
      "..................",
      "........aa........",
      "........kk........",
    ],
  },
  back: {
    base: [
      "...............aa.",
      "......aaa.....aaaa",
      "....aabbbaa...aaaa",
      "..aabbbbbbbaa.aaa.",
      ".abbbbbbbbbbbaaa..",
      "aaaaaaaaaaaaaaaa..",
      "aaaaaaaaaaaaaaa...",
      "aaaaaaaaaaaaaee...",
      "aaaaaaaaaaaaee....",
      ".aaaaaaaaaaee.....",
      "...aaaaaaeee......",
      ".....aaeee........",
    ],
    accent: [
      "...............__.",
      "..............__aa",
      "..............aaaa",
    ],
  },
  colors: { a: B.whale.base, b: B.whale.light, e: B.whale.shadow, d: B.belly.base, w: B.belly.light, k: C.void.outline },
  legRows: 0,
  hover: 1,
  hold: [5, 5],
};
