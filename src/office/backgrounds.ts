/**
 * Office backgrounds (prompt-10): animated pixel patterns drawn around the office, never on its floor. A pattern is one
 * small tile in art pixels that repeats seamlessly, drawn in a tint's four colours, that drifts and may cycle a few
 * frames. My Office picks one and saves it with the office; both offices draw it (backdrop.ts), and My Office's
 * swatches draw the same pixels.
 *
 * Tints are dark and quiet on purpose: each comes from one ramp of the art palette (tools/pixel-art/palette.ts), its
 * line shade on a ground darkened from it, so the office stays the brightest thing on screen.
 */

export type PatternId =
  | "none"
  | "checker"
  | "blueprint"
  | "honeycomb"
  | "circuit"
  | "stripes"
  | "zigzag"
  | "dots"
  | "waves"
  | "clouds"
  | "stars"
  | "snow"
  | "rain"
  | "bubbles"
  | "confetti"
  | "code";
export type TintId = "black" | "graphite" | "night" | "ocean" | "teal" | "forest" | "sage" | "sand" | "gold" | "ember" | "wine" | "rose" | "violet" | "plum";
export type Motion = "still" | "slow" | "normal";

/** The background an office keeps: the pattern ("none" is the plain backdrop), its colours and its speed. */
export interface Background {
  pattern: PatternId;
  tint: TintId;
  motion: Motion;
}

export const DEFAULT_BACKGROUND: Background = { pattern: "none", tint: "night", motion: "slow" };

/** A colour per pixel index: 0 ground, 1 second ground, 2 line, 3 accent. */
export interface Tint {
  id: TintId;
  label: string;
  colors: readonly [string, string, string, string];
}

export interface Pattern {
  id: Exclude<PatternId, "none">;
  label: string;
  /** Tile size in art pixels; the tile repeats seamlessly. */
  w: number;
  h: number;
  /** Frames the tile cycles through, and how many per second at Normal speed. */
  frames: number;
  fps: number;
  /** Art pixels per second the pattern moves at Normal speed (x right, y down). */
  drift: readonly [number, number];
  /** Pixel indexes (0 to 3) of one frame, row by row. */
  paint(frame: number): Uint8Array;
}

export const MOTIONS: readonly { id: Motion; label: string; speed: number }[] = [
  { id: "still", label: "Still", speed: 0 },
  { id: "slow", label: "Slow", speed: 0.5 },
  { id: "normal", label: "Normal", speed: 1 },
];

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const darken = (hex: string, k: number) => "#" + rgb(hex).map((v) => Math.round(v * k).toString(16).padStart(2, "0")).join("");

/**
 * [id, label, line, accent, ground darkness]: the line is a ramp's dark shade, the accent a lighter one of the same ramp,
 * and the two grounds are the line darkened (62% and 80% unless given). In panel order: the darkest neutrals, then cool to
 * warm to violet.
 */
const TINT_SPEC: readonly [TintId, string, string, string, (readonly [number, number])?][] = [
  ["black", "Black", "#171a23", "#3e4556", [0.4, 0.7]], // dark device plastic: outline and base, near black
  ["graphite", "Graphite", "#4a5160", "#868fa0"], // metal outline and shadow
  ["night", "Night", "#2a3354", "#5a73a1"], // void light, blue wall shadow
  ["ocean", "Ocean", "#1a5a7a", "#2f9cc4"], // screen outline and shadow
  ["teal", "Teal", "#1f403f", "#3a716e"], // sofa fabric outline and shadow
  ["forest", "Forest", "#22432a", "#3f7a3a"], // leaf outline and shadow
  ["sage", "Sage", "#36442f", "#667a61"], // carpet outline and shadow
  ["sand", "Sand", "#6e5a40", "#b89f78"], // cream wall outline and shadow
  ["gold", "Gold", "#7a5410", "#d9a020"], // spark outline and shadow
  ["ember", "Ember", "#4d2316", "#8a4129"], // terracotta outline and shadow
  ["wine", "Wine", "#5a1a22", "#a8323a"], // alert outline and shadow
  ["rose", "Rose", "#55314a", "#a55376"], // the pink agent ramp's outline and shadow
  ["violet", "Violet", "#413663", "#7b5ea9"], // the violet agent ramp's outline and shadow
  ["plum", "Plum", "#2c2876", "#7a78dc"], // Codex cloud dome outline and shadow
];

export const TINTS: readonly Tint[] = TINT_SPEC.map(([id, label, line, accent, depth = [0.62, 0.8]]) => ({
  id,
  label,
  colors: [darken(line, depth[0]), darken(line, depth[1]), line, accent],
}));

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** One tile's pixels from a rule per pixel. */
function tile(w: number, h: number, at: (x: number, y: number) => number): Uint8Array {
  const px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = at(x, y);
  return px;
}

/** A seeded generator, so scattered stars, drops and glyphs are the same on every run. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

/** Distance along one axis of a tile that wraps, so shapes near an edge continue on the other side. */
const wrapped = (a: number, b: number, n: number) => Math.min(Math.abs(a - b), n - Math.abs(a - b));

const STARS = (() => {
  const r = seeded(7);
  return Array.from({ length: 14 }, () => ({ x: Math.floor(r() * 64), y: Math.floor(r() * 64), phase: Math.floor(r() * 4), big: r() < 0.35 }));
})();

const FLAKES = (() => {
  const r = seeded(41);
  return Array.from({ length: 11 }, () => ({ x: Math.floor(r() * 48), y: Math.floor(r() * 48), big: r() < 0.35 }));
})();

const DROPS = (() => {
  const r = seeded(11);
  return Array.from({ length: 8 }, () => ({ x: Math.floor(r() * 32), y: Math.floor(r() * 32) }));
})();

const CONFETTI = (() => {
  const r = seeded(53);
  return Array.from({ length: 14 }, () => ({ x: Math.floor(r() * 48), y: Math.floor(r() * 48), color: r() < 0.5 ? 3 : 2, flat: r() < 0.5 }));
})();

/** 3×4 glyphs for the code rain, one string of 12 bits per glyph, row by row. */
const GLYPHS = ["111101101111", "010110010111", "111001111100", "101101111001", "110101110101", "111100111001", "011100100011", "101010101010"];
const CODE = (() => {
  const r = seeded(23);
  // 8 columns × 8 rows of glyph cells: whether a cell shows a glyph, which one, and whether it is a bright one.
  return Array.from({ length: 64 }, () => ({ on: r() < 0.55, glyph: Math.floor(r() * GLYPHS.length), bright: r() < 0.18, flips: r() < 0.4 }));
})();

const BUBBLES = (() => {
  const r = seeded(31);
  return Array.from({ length: 7 }, () => ({ x: Math.floor(r() * 48), y: Math.floor(r() * 48), r: 2 + Math.floor(r() * 3) }));
})();

/** Clouds as overlapping discs [x, y, radius], each cloud well inside the tile. */
const CLOUDS: readonly [number, number, number][] = [
  [11, 21, 4],
  [17, 18, 6],
  [24, 20, 5],
  [29, 22, 3],
  [44, 9, 3],
  [49, 7, 5],
  [55, 9, 4],
];
const inCloud = (x: number, y: number) => CLOUDS.some(([cx, cy, r]) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r);

/** Cell centres of a honeycomb that repeats every 32×28 art pixels (rows 14 apart, every other row half a cell over). */
const HEX: readonly [number, number][] = [
  [0, 0],
  [16, 0],
  [8, 14],
  [24, 14],
];

/** A 2:1 zigzag (the floor's slope), 4 px deep, repeating every 16 px. */
const zig = (x: number) => Math.floor(Math.abs((x % 16) - 8) / 2);

export const PATTERNS: readonly Pattern[] = [
  {
    // The office's own grid: diamonds of a floor tile, two grounds alternating.
    id: "checker",
    label: "Checker",
    w: 32,
    h: 16,
    frames: 1,
    fps: 0,
    drift: [4, 2],
    paint: () => tile(32, 16, (x, y) => (Math.abs(x + 0.5 - 16) / 16 + Math.abs(y + 0.5 - 8) / 8 < 1 ? 1 : 0)),
  },
  {
    // A blueprint of the floor grid: 2:1 lines, brighter where they cross.
    id: "blueprint",
    label: "Blueprint",
    w: 32,
    h: 16,
    frames: 1,
    fps: 0,
    drift: [-4, 2],
    paint: () =>
      tile(32, 16, (x, y) => {
        const a = mod(x - 2 * y, 32) < 2;
        const b = mod(x + 2 * y, 32) < 2;
        return a && b ? 3 : a || b ? 2 : 0;
      }),
  },
  {
    // Hexagon cells: where two cells meet a line, where three meet a bright corner.
    id: "honeycomb",
    label: "Honeycomb",
    w: 32,
    h: 28,
    frames: 1,
    fps: 0,
    drift: [2, -2],
    paint: () =>
      tile(32, 28, (x, y) => {
        const d = HEX.map(([cx, cy]) => Math.hypot(wrapped(x, cx, 32), wrapped(y, cy, 28))).sort((a, b) => a - b);
        return d[2] - d[0] < 1.6 ? 3 : d[1] - d[0] < 1 ? 2 : 0;
      }),
  },
  {
    // A circuit board: traces that run on into the next tile, two pads, and faint board dots.
    id: "circuit",
    label: "Circuit",
    w: 32,
    h: 32,
    frames: 1,
    fps: 0,
    drift: [-3, 0],
    paint: () =>
      tile(32, 32, (x, y) => {
        const pad = (cx: number, cy: number) => Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 1;
        if (pad(16, 12) || pad(16, 26)) return 3;
        const trace =
          (y === 6 && (x <= 10 || x >= 22)) ||
          ((x === 10 || x === 22) && y >= 6 && y <= 20) ||
          (y === 20 && x >= 10 && x <= 22) ||
          (x === 16 && (y >= 26 || y <= 12));
        if (trace) return 2;
        return x % 8 === 4 && y % 8 === 2 ? 1 : 0;
      }),
  },
  {
    // Wide bands on the floor's 2:1 slant, each with a lit edge.
    id: "stripes",
    label: "Stripes",
    w: 32,
    h: 16,
    frames: 1,
    fps: 0,
    drift: [6, 0],
    paint: () =>
      tile(32, 16, (x, y) => {
        const k = mod(x + 2 * y, 32);
        return k < 2 ? 2 : k < 16 ? 1 : 0;
      }),
  },
  {
    // Rows of 2:1 zigzags, the first with bright peaks.
    id: "zigzag",
    label: "Zigzag",
    w: 16,
    h: 12,
    frames: 1,
    fps: 0,
    drift: [-6, 0],
    paint: () => tile(16, 12, (x, y) => (y === zig(x) ? (x === 8 ? 3 : 2) : y === 6 + zig(x) ? 1 : 0)),
  },
  {
    // Staggered 2×2 dots in two shades.
    id: "dots",
    label: "Dots",
    w: 16,
    h: 16,
    frames: 1,
    fps: 0,
    drift: [3, 3],
    paint: () =>
      tile(16, 16, (x, y) => {
        const near = (v: number, c: number) => v === c || v === c + 1;
        return near(x, 3) && near(y, 3) ? 2 : near(x, 11) && near(y, 11) ? 1 : 0;
      }),
  },
  {
    // Two rows of pixel waves rolling sideways.
    id: "waves",
    label: "Waves",
    w: 32,
    h: 16,
    frames: 1,
    fps: 0,
    drift: [-8, 0],
    paint: () =>
      tile(32, 16, (x, y) => {
        const crest = 4 + Math.round(2 * Math.sin((2 * Math.PI * x) / 32));
        const second = 12 + Math.round(2 * Math.sin((2 * Math.PI * (x + 16)) / 32));
        return y === crest ? 2 : y === crest + 1 || y === second ? 1 : 0;
      }),
  },
  {
    // Puffy clouds with a lit top edge, drifting past.
    id: "clouds",
    label: "Clouds",
    w: 64,
    h: 32,
    frames: 1,
    fps: 0,
    drift: [5, 0],
    paint: () => tile(64, 32, (x, y) => (!inCloud(x, y) ? 0 : inCloud(x, y - 1) ? 1 : 2)),
  },
  {
    // Scattered stars that twinkle as the sky drifts by.
    id: "stars",
    label: "Starfield",
    w: 64,
    h: 64,
    frames: 4,
    fps: 3,
    drift: [-2, 0],
    paint: (f) => {
      const px = new Uint8Array(64 * 64);
      for (const s of STARS) {
        const level = (s.phase + f) % 4;
        px[s.y * 64 + s.x] = level === 1 || level === 2 ? 3 : 2;
        if (level !== 2 || !s.big) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) px[mod(s.y + dy, 64) * 64 + mod(s.x + dx, 64)] = 2;
      }
      return px;
    },
  },
  {
    // Snowflakes, small dots and bright crosses, falling and drifting with the wind.
    id: "snow",
    label: "Snow",
    w: 48,
    h: 48,
    frames: 1,
    fps: 0,
    drift: [3, 10],
    paint: () => {
      const px = new Uint8Array(48 * 48);
      for (const f of FLAKES) {
        px[f.y * 48 + f.x] = f.big ? 3 : 2;
        if (f.big) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) px[mod(f.y + dy, 48) * 48 + mod(f.x + dx, 48)] = 2;
      }
      return px;
    },
  },
  {
    // Short falling streaks with a bright drop at the front.
    id: "rain",
    label: "Rain",
    w: 32,
    h: 32,
    frames: 1,
    fps: 0,
    drift: [-4, 40],
    paint: () => {
      const px = new Uint8Array(32 * 32);
      for (const d of DROPS) for (let k = 0; k < 4; k++) px[mod(d.y + k, 32) * 32 + d.x] = k === 3 ? 3 : 2;
      return px;
    },
  },
  {
    // Rings rising, each with a glint.
    id: "bubbles",
    label: "Bubbles",
    w: 48,
    h: 48,
    frames: 1,
    fps: 0,
    drift: [0, -10],
    paint: () => {
      const px = tile(48, 48, (x, y) => (BUBBLES.some((b) => Math.abs(Math.hypot(wrapped(x, b.x, 48), wrapped(y, b.y, 48)) - b.r) < 0.5) ? 2 : 0));
      // The glint: one bright pixel inside each ring, up and to the left, where the light comes from.
      for (const b of BUBBLES) px[mod(b.y - 1, 48) * 48 + mod(b.x - 1, 48)] = 3;
      return px;
    },
  },
  {
    // Bits of confetti in two colours, tumbling (flat, then upright) as they fall.
    id: "confetti",
    label: "Confetti",
    w: 48,
    h: 48,
    frames: 2,
    fps: 3,
    drift: [2, 8],
    paint: (f) => {
      const px = new Uint8Array(48 * 48);
      for (const c of CONFETTI) {
        const flat = c.flat !== (f === 1);
        px[c.y * 48 + c.x] = c.color;
        px[mod(c.y + (flat ? 0 : 1), 48) * 48 + mod(c.x + (flat ? 1 : 0), 48)] = c.color;
      }
      return px;
    },
  },
  {
    // Columns of glyphs scrolling down, a few of them flickering: the agents' code.
    id: "code",
    label: "Code rain",
    w: 48,
    h: 40,
    frames: 2,
    fps: 2,
    drift: [0, 16],
    paint: (f) => {
      const px = new Uint8Array(48 * 40);
      CODE.forEach((c, i) => {
        if (!c.on) return;
        const col = i % 8;
        const row = Math.floor(i / 8);
        const bits = GLYPHS[(c.glyph + (c.flips ? f : 0)) % GLYPHS.length];
        for (let b = 0; b < 12; b++) if (bits[b] === "1") px[(row * 5 + Math.floor(b / 3)) * 48 + col * 6 + 1 + (b % 3)] = c.bright ? 3 : 2;
      });
      return px;
    },
  },
];

export const patternById = (id: string): Pattern | undefined => PATTERNS.find((p) => p.id === id);
export const tintById = (id: string): Tint => TINTS.find((t) => t.id === id) ?? TINTS.find((t) => t.id === DEFAULT_BACKGROUND.tint)!;

/** One frame of a pattern as RGBA bytes in a tint, for a canvas. */
export function tileRgba(pattern: Pattern, tint: Tint, frame: number): Uint8ClampedArray<ArrayBuffer> {
  const colors = tint.colors.map(rgb);
  const px = pattern.paint(mod(frame, pattern.frames));
  const out = new Uint8ClampedArray(px.length * 4);
  px.forEach((c, i) => out.set([...colors[c], 255], i * 4));
  return out;
}

/** One frame of a pattern on a canvas of its tile's size (browser only). */
export function tileCanvas(pattern: Pattern, tint: Tint, frame: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = pattern.w;
  canvas.height = pattern.h;
  canvas.getContext("2d")!.putImageData(new ImageData(tileRgba(pattern, tint, frame), pattern.w, pattern.h), 0, 0);
  return canvas;
}

/**
 * The background stored in a saved office's map properties, or undefined for the plain backdrop. Lenient: an unknown
 * pattern (a newer app's) is the plain backdrop and an unknown tint or speed the default, never an error, because a
 * background is decoration and must not stop an office from opening.
 */
export function readBackground(pattern: unknown, tint: unknown, motion: unknown): Background | undefined {
  if (typeof pattern !== "string" || !patternById(pattern)) return undefined;
  return {
    pattern: pattern as PatternId,
    tint: TINTS.some((t) => t.id === tint) ? (tint as TintId) : DEFAULT_BACKGROUND.tint,
    motion: MOTIONS.some((m) => m.id === motion) ? (motion as Motion) : DEFAULT_BACKGROUND.motion,
  };
}
