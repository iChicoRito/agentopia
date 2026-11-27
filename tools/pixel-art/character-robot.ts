import type { Design } from "./characters.ts";
import { AGENT_RAMPS, C } from "./palette.ts";

const R = AGENT_RAMPS[0]; // drawn in agent ramp 0; the app swaps it for the agent's own colour

/** Custom Agent: the robot for every other or unknown model (antenna, dark visor, two eyes, ear bumps, two legs). Walks. */
export const ROBOT: Design = {
  front: {
    base: [
      "......TTT......",
      ".......s.......",
      ".......s.......",
      "...LLLLLLLLL...",
      ".BBBBBBBBBBBBB.",
      ".BBVVVVVVVVVBB.",
      "SBBVVYVVVYVVBBS",
      "SBBVVYVVVYVVBBS",
      ".BBVVVVVVVVVBB.",
      ".BBBBBBBBBBBBB.",
      "...SSS...SSS...",
      "...SSS...SSS...",
      "...SSS...SSS...",
    ],
    // Antenna light on action frames.
    accent: ["......AAA......"],
    closed: [
      "...............",
      "...............",
      "...............",
      "...............",
      "...............",
      "...............",
      ".....V...V.....",
      ".....y...y.....",
    ],
  },
  back: {
    base: [
      "......TTT......",
      ".......s.......",
      ".......s.......",
      "...LLLLLLLLL...",
      ".BBBBBBBBBBBBB.",
      ".BBBBBBBBBBBBB.",
      "SBBBBBBBBBBBBBS",
      "SBBBBSSSSSBBBBS",
      ".BBBBBBBBBBBBB.",
      ".BBBBBBBBBBBBB.",
      "...SSS...SSS...",
      "...SSS...SSS...",
      "...SSS...SSS...",
    ],
    accent: ["......AAA......"],
  },
  colors: { T: R.light, A: C.spark.base, s: C.metal.shadow, L: R.light, B: R.base, S: R.shadow, V: C.device.shadow, Y: C.screen.light, y: C.screen.shadow },
  legRows: 3,
  hover: 0,
  hold: [5, 7],
};
