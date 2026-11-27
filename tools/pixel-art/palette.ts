import { REFERENCE_ROBOT_ART } from "./reference-robot-art.ts";

/**
 * The one palette every asset uses (docs/art/style-guide.md). Colors come in ramps of
 * four shades: light (top faces), base (left-front faces), shadow (right-front faces),
 * outline (1 px silhouette). Grid pixels hold palette indices; -1 is transparent.
 */
export const TRANSPARENT = -1;

type Ramp = readonly [light: string, base: string, shadow: string, outline: string];

/** Environment ramps, picked from references/reference-1..4.png. */
const ENV = {
  void: ["#2a3354", "#1f2742", "#181e33", "#11162a"], // background around the cutaway
  floorWood: ["#c98b55", "#b0733f", "#8a5530", "#5a351d"], // warm plank floor
  deskWood: ["#e8a868", "#cc8247", "#9c5d31", "#4f2c16"], // orange desks (ref 4)
  cream: ["#f2e4c4", "#dcc79f", "#b89f78", "#6e5a40"], // warm walls (ref 1)
  blueWall: ["#a7bddf", "#7d98c4", "#5a73a1", "#2c3a5e"], // cool walls (refs 2-4)
  blueTile: ["#93a1b8", "#77859d", "#5d6982", "#323a52"], // cool tiled floor
  chair: ["#5f72a8", "#45558a", "#323f69", "#1b2340"], // navy office chairs
  screen: ["#b4f4f7", "#5fd3e8", "#2f9cc4", "#1a5a7a"], // monitor glow
  device: ["#5a6275", "#3e4556", "#2c313f", "#171a23"], // monitor frames, dark plastic
  metal: ["#e3e7ee", "#b3bbc8", "#868fa0", "#4a5160"], // stands, racks
  leaf: ["#9ad673", "#62a94d", "#3f7a3a", "#22432a"], // plants
  pot: ["#d97b52", "#b65b3a", "#8a4129", "#4d2316"], // terracotta pots
  paper: ["#fbf8ef", "#ebe5d4", "#cfc7b0", "#7a735f"], // papers, boards
  code: ["#c3f5a0", "#86dd6a", "#4fa84a", "#24552a"], // code lines on screens
  carpet: ["#9fb197", "#82967b", "#667a61", "#36442f"], // sage carpet (lounge, research, review)
  fabric: ["#6fb3ad", "#4f938e", "#3a716e", "#1f403f"], // teal sofas
  alert: ["#ff9a8a", "#e5534b", "#a8323a", "#5a1a22"], // error indicator, test LEDs
  spark: ["#fff2a8", "#ffd34d", "#d9a020", "#7a5410"], // attention and completion indicators
} as const satisfies Record<string, Ramp>;

/** Agent color bases by AgentView.color (0-15); index 0 is the Claude orange (src/ui/palette.ts). */
const AGENT_BASES = [
  "#d97757", "#4f9dde", "#5dbb63", "#e5b94e", "#a77bdb", "#45b8ac", "#e56b8f", "#8fbf3f",
  "#6c7fe0", "#e08e3c", "#3fa7d6", "#c75bb1", "#7fb8a4", "#d9644a", "#b8a04f", "#5e9bb0",
];

const hex = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function mix(a: string, b: string, t: number): string {
  const [x, y] = [rgb(a), rgb(b)];
  return "#" + x.map((v, i) => hex(v + (y[i] - v) * t)).join("");
}
// Light toward warm white, shadow toward the navy void: hue-shifted ramps, as in the references.
const agentRamp = (base: string): Ramp => [mix(base, "#fff4dc", 0.35), base, mix(base, "#1c2140", 0.32), mix(base, "#11162a", 0.68)];

/** Fixed character colours (references/pixe-agent-bots), after the agent ramps so every older index stays the same. Never palette-swapped. */
const BRAND = {
  cloudTop: ["#b8b7f2", "#9291e9", "#7a78dc", "#2c2876"], // Codex terminal cloud: dome
  cloud: ["#7d7cdf", "#6564d1", "#4f4dbd", "#241f66"], // Codex: face
  cloudBase: ["#5a56c4", "#4843b0", "#38339a", "#1d1958"], // Codex: dark underside
  whale: ["#7e93f8", "#536af5", "#364cc5", "#1b2570"], // DeepSeek whale
  belly: ["#ffffff", "#eaeffe", "#c3cdf0", "#59669f"], // whale belly, Codex prompt, eye whites
  gemLav: ["#cec2f5", "#b4a1ea", "#9584d7", "#453b86"], // Gemini sparkle: lavender
  gemSky: ["#ccdcfc", "#99baf9", "#7198ed", "#2c3f8c"], // Gemini: light blue
  gemDeep: ["#7689ee", "#5971d7", "#4459b8", "#222f6e"], // Gemini: deep blue
} as const satisfies Record<string, Ramp>;

const rampList: Ramp[] = [...Object.values(ENV), ...AGENT_BASES.map(agentRamp), ...Object.values(BRAND)];

export const PALETTE: readonly string[] = [
  ...rampList.flat(),
  // The imported robots already have their shading and outlines drawn.
  ...Object.values(REFERENCE_ROBOT_ART).flatMap((art) => art.colors),
];

type RampIdx = { light: number; base: number; shadow: number; outline: number };
const idx = (r: number): RampIdx => ({ light: r * 4, base: r * 4 + 1, shadow: r * 4 + 2, outline: r * 4 + 3 });

/** Named environment ramps, as palette indices. */
export const C = Object.fromEntries(Object.keys(ENV).map((k, i) => [k, idx(i)])) as Record<keyof typeof ENV, RampIdx>;

/** 16 agent ramps, by AgentView.color. */
export const AGENT_RAMPS: readonly RampIdx[] = AGENT_BASES.map((_, i) => idx(Object.keys(ENV).length + i));

/** Fixed character ramps (Codex, DeepSeek, Gemini), as palette indices. */
export const B = Object.fromEntries(Object.keys(BRAND).map((k, i) => [k, idx(Object.keys(ENV).length + AGENT_BASES.length + i)])) as Record<keyof typeof BRAND, RampIdx>;

/** The outline shade of the ramp a color belongs to (style guide: outline = darkest shade of the object's own ramp). */
export const outlineOf = (c: number): number => c - (c % 4) + 3;
