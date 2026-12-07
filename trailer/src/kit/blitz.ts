import { mainSceneStarts, overlayCues } from "../effects/cues.ts";
import { cueFrame, getBeatMap } from "../timing/map.ts";
import type { BlitzSlot, ThemeLayer } from "./types.ts";
import { themeLabel } from "./themeLabels.ts";

// All 65 themes. Keep the office artwork in the longer slots while alternating palettes where possible.
const THEMES_IN_ORDER = [
  "golden",
  "corporate",
  "neon",
  "loft",
  "command",
  "servers",
  "sakura",
  "nightshift",
  "hq",
  "circuit",
  "robots",
  "cowork",
  "diorama",
  "kanban",
  "skycampus",
  "library",
  "lounge",
  "retro90s",
  "ice",
  "halloween",
  "matrix",
  "volcano",
  "ocean",
  "desert",
  "arcade",
  "lemonade",
  "candy",
  "summer",
  "valentine",
  "winter",
  "emerald",
  "strawberry",
  "christmas",
  "blueprint",
  "coral",
  "pirate",
  "chocolate",
  "fire",
  "sunflower",
  "vaporwave",
  "easter",
  "newyear",
  "rosegold",
  "egypt",
  "slime",
  "aurora",
  "lunar",
  "gameboy",
  "autumn",
  "tropical",
  "sunrise",
  "blackhole",
  "glitch",
  "galaxy",
  "holo",
  "forest",
  "rainbow",
  "jungle",
  "storm",
  "stone",
  "abyss",
  "tokyo",
  "starry",
  "rainy",
  "noir",
] as const;

/** The social cuts cycle every theme in this order, one per beat. */
export const CUT_THEMES: readonly { theme: string; label: string }[] =
  THEMES_IN_ORDER.map((theme) => ({ theme, label: themeLabel(theme) }));

/** The main trailer's showcase (prompt-23): 15 themes, then the grid of all 65 says "50+ more themes". */
export const SHOWCASE_THEMES = [
  "golden", "neon", "sakura", "corporate", "matrix", "ocean", "halloween", "command", "winter", "vaporwave",
  "arcade", "volcano", "galaxy", "skycampus", "tokyo",
] as const;

/** Every theme for the grid: the showcase first, so its last theme is tile 14, where the zoom-out starts. */
export const GRID_THEMES: readonly string[] = [
  ...SHOWCASE_THEMES, ...THEMES_IN_ORDER.filter((theme) => !(SHOWCASE_THEMES as readonly string[]).includes(theme)),
];

/** The showcase's backdrop (prompt-27, ruling 9): the moving scene in each theme's own gradient colours. */
export const SHOWCASE_BACKDROP: ThemeLayer = "moving-matched";

/**
 * The showcase's local frame where the grid takes over. The grid's first tile is painted at this frame, so the
 * zoom-out opens on the same background phase as the blitz's last frame and the cut does not jump.
 */
export function showcaseHandoffFrame(): number {
  const map = getBeatMap("main");
  return cueFrame(map, overlayCues.gridStart) - cueFrame(map, mainSceneStarts["06"]);
}

// Bars 33-39 of the v2 track (prompt-24): the "CHOOSE YOUR THEMES" card holds bar 32, then two themes a bar from
// the pickup and three in the last bar (a three-theme bar has one gap of a single beat, so only one gets three).
const FIRST_BAR = 33;
const slotsPerBar = [2, 2, 2, 2, 2, 2, 3];
const beats = [1, 2, 3, 4] as const;
export const BLITZ_SLOTS: readonly BlitzSlot[] = slotsPerBar.flatMap((count, bar) => {
  const first = slotsPerBar.slice(0, bar).reduce((sum, size) => sum + size, 0);
  return Array.from({ length: count }, (_, index) => {
    const subdivision = Math.round(index * 8 / count);
    const theme = SHOWCASE_THEMES[first + index];
    return {
      theme, label: themeLabel(theme), bar: FIRST_BAR + bar,
      beatInBar: beats[Math.floor(subdivision / 2)], half: subdivision % 2 === 1,
    };
  });
});
