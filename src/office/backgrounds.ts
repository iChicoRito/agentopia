/**
 * Office backgrounds (prompt-10): animated pixel patterns drawn around the office, never on its floor. A pattern is one
 * small tile in art pixels that repeats seamlessly, drawn in a tint's four colours, that drifts and may cycle a few
 * frames. My Office picks one and saves it with the office; both offices draw it (backdrop.ts), and My Office's
 * swatches draw the same pixels.
 *
 * Tints are dark and quiet on purpose: each comes from one ramp of the art palette (tools/pixel-art/palette.ts), its
 * line shade on a ground darkened from it, so the office stays the brightest thing on screen.
 */

import { LOGO_THEMES } from "../ui/logo/logoCore";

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
  | "code"
  | "bricks"
  | "triangles"
  | "scales"
  | "plaid"
  | "metro"
  | "terminal"
  | "arcade"
  | "grove"
  | "skyline"
  | "topography";
export type TintId = "black" | "graphite" | "night" | "ocean" | "teal" | "forest" | "sage" | "sand" | "gold" | "ember" | "wine" | "rose" | "violet" | "plum";
export type Motion = "still" | "slow" | "normal";

/** A background kind outside PATTERNS (prompt-13): an Agentopia logo theme's gradient, particles and click sparkles. */
export const AGENTOPIA_PATTERN = "agentopia";
/** How an Agentopia background paints behind the office: the theme's scene, that scene in the gradient's colours, or the gradient. */
export type BackgroundVariant = "gradient" | "scene" | "matched";
/** The variant choices in panel order; missing or unknown is `gradient`, so older offices look unchanged. */
export const BACKGROUND_VARIANTS: readonly { id: BackgroundVariant; label: string }[] = [
  { id: "scene", label: "Scene" },
  { id: "matched", label: "Matched" },
  { id: "gradient", label: "Gradient" },
];
/** `Background.theme`: follow the logo theme chosen in Settings → Logo theme. */
export const ACTIVE_LOGO_THEME = "active";
/** The particle amount for `agentopia`: 0 is off (clicks still sparkle), 1 is 100%, 2 is 200%. */
export const PARTICLES_MIN = 0;
export const PARTICLES_MAX = 2;
export const PARTICLES_DEFAULT = 1;

/** The background an office keeps: the pattern ("none" is the plain backdrop), its colours and its speed. */
export interface Background {
  pattern: PatternId | typeof AGENTOPIA_PATTERN;
  tint: TintId;
  motion: Motion;
  /** Only for `agentopia`: a logo theme id, or `active` to follow the one picked in Settings. */
  theme?: string;
  /** Only for `agentopia`: the ambient particle amount, `PARTICLES_MIN` to `PARTICLES_MAX` (1 is 100%). */
  particles?: number;
  /** Only for `agentopia`: the backdrop painting; missing or unknown is `gradient`. */
  variant?: BackgroundVariant;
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

/** Which of the tile's four bricks (row by row, two per row) catch a glint on their top-left corner. */
const BRICKS_LIT: readonly boolean[] = [true, false, false, true];

/** Scale centres in one 32×16 tile: two rows 8 px apart, the second half a scale (8 px) over. */
const SCALES_CENTRES: readonly [number, number][] = [
  [0, 0],
  [16, 0],
  [8, 8],
  [24, 8],
];

/** A pixel belongs to the lowest scale over it (lower rows overlap upper ones), so only each scale's top arc shows. */
function scalesAt(x: number, y: number): number {
  const px = x + 0.5;
  const py = y + 0.5;
  let front = -Infinity;
  let dx = 0;
  let dy = 0;
  for (const [cx, cy] of SCALES_CENTRES) {
    for (const oy of [-16, 0, 16]) {
      const ex = mod(px - cx + 16, 32) - 16;
      const ey = py - cy - oy;
      if (ex * ex + ey * ey < 64 && cy + oy > front) {
        front = cy + oy;
        dx = ex;
        dy = ey;
      }
    }
  }
  const d = Math.hypot(dx, dy);
  if (dy >= 0 || d < 5) return 0;
  if (d < 6.5) return 1;
  // The rim catches the light on the upper left, about 30° to 60° above the scale's left side.
  return d >= 7 && dx < 0 && -dy > -dx * 0.6 && -dy < -dx * 1.7 ? 3 : 2;
}

/** Station ticks [x, y], one art pixel beside a route; the second blinks off in frame 1. */
const METRO_TICKS: readonly [number, number][] = [
  [6, 17],
  [11, 28],
];

/** Three lines of terminal output, 8 px apart: runs of text [start, end) after a 2 px margin, then the caret's x. */
const TERMINAL_ROWS = (() => {
  const r = seeded(61);
  return Array.from({ length: 3 }, () => {
    const end = 2 + 8 + Math.floor(r() * 17);
    const runs: [number, number][] = [];
    for (let x = 2; x < end; ) {
      const stop = Math.min(x + 2 + Math.floor(r() * 5), end);
      runs.push([x, stop]);
      x = stop + 2;
    }
    return { runs, caret: end + 2 };
  });
})();

/** Two poses of a 5×4 invader, row by row (0 empty, 2 body, 3 the eye): the legs step out, then in. */
const ARCADE_POSES: readonly (readonly string[])[] = [
  ["02020", "22322", "22222", "20002"],
  ["02020", "22322", "22222", "02020"],
];
const ARCADE_INVADERS = (() => {
  const r = seeded(67);
  // 4 columns × 2 rows of 6×8 cells: four distinct cells, each creature dropped a few pixels down inside its cell.
  const cells = Array.from({ length: 8 }, (_, i) => i);
  return Array.from({ length: 4 }, () => {
    const cell = cells.splice(Math.floor(r() * cells.length), 1)[0];
    return { x: (cell % 4) * 6, y: Math.floor(cell / 4) * 8 + Math.floor(r() * 4) };
  });
})();

/**
 * Trees and bushes for the grove: one per cell of a 4×2 grid of 8×12 px cells, with one cell left empty, each moved a
 * little at random so the grid does not show. Every shape keeps at least a pixel of ground inside its cell's edge.
 */
const GROVE = (() => {
  const r = seeded(67);
  const empty = Math.floor(r() * 8);
  return Array.from({ length: 8 }, (_, i) => {
    const tree = i % 3 !== 1;
    const x = (i % 4) * 8 + (tree ? 3 + Math.floor(r() * 2) : 2 + Math.floor(r() * 4));
    const y = Math.floor(i / 4) * 12 + (tree ? 3 + Math.floor(r() * 6) : 2 + Math.floor(r() * 8));
    return { x, y, tree };
  }).filter((_, i) => i !== empty);
})();

/** Buildings side by side [left x, width, height], the last one crossing the right edge into the first. */
const SKYLINE_BUILDINGS: readonly [number, number, number][] = [
  [6, 10, 10],
  [16, 8, 14],
  [24, 12, 20],
  [36, 9, 12],
  [45, 7, 16],
  [52, 10, 9],
  [62, 8, 19],
];
const SKYLINE_WINDOWS = (() => {
  const r = seeded(67);
  const list: { x: number; y: number; on: number; lit: boolean; flips: boolean }[] = [];
  for (const [bx, bw, bh] of SKYLINE_BUILDINGS) {
    for (let y = 26 - bh; y < 23; y += 3) {
      for (let u = 2; u < bw - 2; u += 2) {
        list.push({ x: mod(bx + u, 64), y, on: r() < 0.3 ? 3 : 2, lit: r() < 0.45, flips: false });
      }
    }
  }
  // Two lit windows that go dark in frame 1, and two dark ones that light up.
  const lit = list.filter((w) => w.lit);
  const dark = list.filter((w) => !w.lit);
  for (const w of [lit[2], lit[lit.length - 3], dark[1], dark[dark.length - 2]]) w.flips = true;
  return list;
})();
/** A building's body, its outline and rooftop line, or the sky above it. */
function skylineAt(x: number, y: number): number {
  for (const [bx, bw, bh] of SKYLINE_BUILDINGS) {
    const u = mod(x - bx, 64);
    if (u >= bw) continue;
    const top = 24 - bh;
    return y < top ? 0 : y === top || u === 0 || u === bw - 1 ? 2 : 1;
  }
  return 0;
}

/** Heights for the contour map: one broad hill and hollow plus two small ripples, every wave a whole number of cycles. */
const TOPOGRAPHY_FIELD = Array.from({ length: 48 * 32 }, (_, i) => {
  const u = (2 * Math.PI * (i % 48)) / 48;
  const v = (2 * Math.PI * Math.floor(i / 48)) / 32;
  const hill = Math.cos(u - 2.2) + 0.6 * Math.cos(v - 2.6);
  // Gentle ripples only: a steeper field crosses its levels so often that the contours become noise.
  return hill + 0.05 * Math.sin(2 * u + v + 0.6) + 0.025 * Math.sin(3 * u - 2 * v + 2.3);
});
/** How many of the four evenly spaced levels lie below each pixel's height (0 to 4). */
const TOPOGRAPHY_BANDS = (() => {
  const lo = Math.min(...TOPOGRAPHY_FIELD);
  const hi = Math.max(...TOPOGRAPHY_FIELD);
  return TOPOGRAPHY_FIELD.map((h) => Math.min(4, Math.floor((5 * (h - lo)) / (hi - lo))));
})();
const topographyBand = (x: number, y: number) => TOPOGRAPHY_BANDS[mod(y, 32) * 48 + mod(x, 48)];
/** The level a contour crosses at a pixel, or -1: the line sits on the uphill side, where a neighbour is a band lower. */
function topographyLevel(x: number, y: number): number {
  const b = topographyBand(x, y);
  const low = Math.min(topographyBand(x + 1, y), topographyBand(x - 1, y), topographyBand(x, y + 1), topographyBand(x, y - 1));
  return low < b ? b - 1 : -1;
}
/** The steepest pixel on each of the two highest contours, by how much the height changes across its neighbours. */
const TOPOGRAPHY_PEAKS = [2, 3].map((level) => {
  let best = -1;
  let at = -1;
  for (let i = 0; i < 48 * 32; i++) {
    const x = i % 48;
    const y = Math.floor(i / 48);
    if (topographyLevel(x, y) !== level) continue;
    const h = (dx: number, dy: number) => TOPOGRAPHY_FIELD[mod(y + dy, 32) * 48 + mod(x + dx, 48)];
    const slope = Math.hypot(h(1, 0) - h(-1, 0), h(0, 1) - h(0, -1));
    if (slope > best) {
      best = slope;
      at = i;
    }
  }
  return at;
});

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

  {
    // A running-bond brick wall: each brick a soft fill with a shaded bottom and right edge, a few with a glint.
    id: "bricks",
    label: "Bricks",
    w: 32,
    h: 16,
    frames: 1,
    fps: 0,
    drift: [2, 0],
    paint: () =>
      tile(32, 16, (x, y) => {
        const row = Math.floor(y / 8);
        // Every other row sits half a brick over; mod carries the split brick across the tile's edge.
        const u = mod(x - row * 8, 32);
        const bx = u % 16;
        const by = y % 8;
        if (bx >= 14 || by >= 6) return 0;
        if (bx === 0 && by === 0 && BRICKS_LIT[row * 2 + Math.floor(u / 16)]) return 3;
        return bx === 13 || by === 5 ? 2 : 1;
      }),
  },
  {
    // Cells cut on the floor's 2:1 slant into right triangles, the up ones filled, bright where four corners meet.
    id: "triangles",
    label: "Triangles",
    w: 32,
    h: 16,
    frames: 1,
    fps: 0,
    drift: [-2, -2],
    paint: () =>
      tile(32, 16, (x, y) => {
        if (mod(x + 1, 16) < 2 && mod(y + 1, 8) < 2) return 3;
        const k = mod(x, 16) - 2 * mod(y, 8);
        return k === 0 || k === 1 ? 2 : k < 0 ? 1 : 0;
      }),
  },
  {
    // Overlapping fish scales in rows, each row half a scale over, every arc lit on its upper left.
    id: "scales",
    label: "Scales",
    w: 32,
    h: 16,
    frames: 1,
    fps: 0,
    drift: [2, 0],
    paint: () => tile(32, 16, scalesAt),
  },
  {
    // A tartan: two wide bands crossing, darker where they overlap, each with a thin bright twill stripe, on a faint sett.
    id: "plaid",
    label: "Plaid",
    w: 32,
    h: 32,
    frames: 1,
    fps: 0,
    drift: [3, 3],
    paint: () =>
      tile(32, 32, (x, y) => {
        // The thin stripes skip every other pixel, like a twill weave, so the accent stays rare.
        if ((x === 14 && y % 2 === 0) || (y === 14 && x % 2 === 1)) return 3;
        const down = x >= 4 && x < 12;
        const across = y >= 4 && y < 12;
        if (down && across) return 2;
        return down || across || x % 16 === 0 || y % 16 === 0 ? 1 : 0;
      }),
  },
  {
    // A subway map over faint city blocks: two routes, each with one bend, meet at a ring station that lights up.
    id: "metro",
    label: "Metro",
    w: 32,
    h: 32,
    frames: 2,
    fps: 2,
    drift: [0, 0],
    paint: (f) =>
      tile(32, 32, (x, y) => {
        const dx = Math.abs(x - 22);
        const dy = Math.abs(y - 6);
        if (dx <= 1 && dy <= 1) return dx + dy === 0 ? 0 : f === 0 ? 2 : 3;
        if (METRO_TICKS.some(([tx, ty], i) => tx === x && ty === y && !(i === 1 && f === 1))) return 3;
        const first = (y === 18 && x >= 2 && x <= 22) || (x === 22 && y >= 2 && y <= 18);
        // The second route runs down through the bottom edge and on from the top into its bend.
        const second = (x === 10 && mod(y - 24, 32) <= 14) || (y === 6 && x >= 10 && x <= 28);
        if (first || second) return 2;
        return x % 8 === 0 || y % 8 === 0 ? 1 : 0;
      }),
  },
  {
    // Lines of terminal output scrolling up on faint scanlines, a block caret at each line's end, one of them blinking.
    id: "terminal",
    label: "Terminal",
    w: 32,
    h: 24,
    frames: 2,
    fps: 2,
    drift: [0, -2],
    paint: (f) =>
      tile(32, 24, (x, y) => {
        const i = Math.floor(y / 8);
        const row = TERMINAL_ROWS[i];
        const k = y % 8;
        // The middle line's caret is off in frame 1, so frame 0 shows three carets and frame 1 two.
        const caretOn = f === 0 || i !== 1;
        // The caret is the pattern's one bright thing: it reads as a cursor, and it shows at any tint.
        if (caretOn && k >= 1 && k <= 6 && x >= row.caret && x < row.caret + 4) return 3;
        if ((k === 4 || k === 5) && row.runs.some(([a, b]) => x >= a && x < b)) return 2;
        return y % 2 === 1 ? 1 : 0;
      }),
  },
  {
    // Tiny one-eyed invaders scattered on a grid, stepping their legs in and out as they creep down.
    id: "arcade",
    label: "Arcade",
    w: 24,
    h: 16,
    frames: 2,
    fps: 2,
    drift: [0, 2],
    paint: (f) => {
      const px = new Uint8Array(24 * 16);
      for (const c of ARCADE_INVADERS) {
        ARCADE_POSES[f].forEach((row, dy) => {
          for (let dx = 0; dx < 5; dx++) {
            if (row[dx] !== "0") px[mod(c.y + dy, 16) * 24 + mod(c.x + dx, 24)] = Number(row[dx]);
          }
        });
      }
      return px;
    },
  },
  {
    // Little trees and bushes seen from far above: round canopies with a lit leaf, and dark bushes between them.
    id: "grove",
    label: "Grove",
    w: 32,
    h: 24,
    frames: 1,
    fps: 0,
    drift: [2, 0],
    paint: () =>
      tile(32, 24, (x, y) => {
        for (const g of GROVE) {
          const dx = x - g.x;
          const dy = y - g.y;
          if (!g.tree) {
            if (dx >= 0 && dx <= 1 && dy >= 0 && dy <= 1) return 2;
            continue;
          }
          const d = Math.max(Math.abs(dx), Math.abs(dy));
          if (d <= 1) return dx === -1 && dy === -1 ? 3 : 1;
          // The outline ring without its four corners, so the canopy reads round.
          if (d === 2 && Math.abs(dx) + Math.abs(dy) < 4) return 2;
        }
        return 0;
      }),
  },
  {
    // A city skyline at night, two towers above the rest, a few windows going dark and others lighting up.
    id: "skyline",
    label: "Skyline",
    w: 64,
    h: 24,
    frames: 2,
    fps: 1,
    drift: [4, 0],
    paint: (f) => {
      const px = tile(64, 24, skylineAt);
      for (const w of SKYLINE_WINDOWS) if (w.lit !== (w.flips && f === 1)) px[w.y * 64 + w.x] = w.on;
      return px;
    },
  },
  {
    // A contour map of gentle hills: four terrace lines, each shaded underneath, the two highest lit where steepest.
    id: "topography",
    label: "Topography",
    w: 48,
    h: 32,
    frames: 1,
    fps: 0,
    drift: [3, 0],
    paint: () =>
      tile(48, 32, (x, y) => {
        if (TOPOGRAPHY_PEAKS.includes(y * 48 + x)) return 3;
        if (topographyLevel(x, y) >= 0) return 2;
        return topographyLevel(x, y - 1) >= 0 ? 1 : 0;
      }),
  },
];

export const patternById = (id: string): Pattern | undefined => PATTERNS.find((p) => p.id === id);
export const tintById = (id: string): Tint => TINTS.find((t) => t.id === id) ?? TINTS.find((t) => t.id === DEFAULT_BACKGROUND.tint)!;

/** What a new office size does to the Agentopia particle field. */
export type FieldAction = "keep" | "build" | "defer";

/**
 * Keep the field when the size is unchanged; build the first one at once (there is nothing to keep on screen);
 * otherwise defer, so a panel drag that resizes the office every frame rebuilds the field once, after it settles.
 */
export function fieldAction(current: { width: number; height: number } | null, width: number, height: number): FieldAction {
  if (!current) return "build";
  return current.width === width && current.height === height ? "keep" : "defer";
}

/**
 * The scene backdrop's size in scene pixels. One scene pixel covers `k` whole office art pixels, so the longest side
 * stays at most `maxSide` and the backdrop upscales with nearest-neighbour without smoothing.
 */
export function sceneBackdropSize(cssWidth: number, cssHeight: number, art: number, maxSide = 400) {
  const artWidth = Math.max(1, Math.ceil(cssWidth / art));
  const artHeight = Math.max(1, Math.ceil(cssHeight / art));
  const k = Math.max(1, Math.ceil(Math.max(artWidth, artHeight) / maxSide));
  return { k, artWidth, artHeight, width: Math.ceil(artWidth / k), height: Math.ceil(artHeight / k) };
}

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
 * pattern (a newer app's) is the plain backdrop and an unknown tint, speed, logo theme, particle amount or variant the
 * default, never an error, because a background is decoration and must not stop an office from opening.
 */
export function readBackground(pattern: unknown, tint: unknown, motion: unknown, theme?: unknown, particles?: unknown, variant?: unknown): Background | undefined {
  if (pattern !== AGENTOPIA_PATTERN && (typeof pattern !== "string" || !patternById(pattern))) return undefined;
  const background: Background = {
    pattern: pattern as Background["pattern"],
    tint: TINTS.some((t) => t.id === tint) ? (tint as TintId) : DEFAULT_BACKGROUND.tint,
    motion: MOTIONS.some((m) => m.id === motion) ? (motion as Motion) : DEFAULT_BACKGROUND.motion,
  };
  if (pattern === AGENTOPIA_PATTERN) {
    background.theme = typeof theme === "string" && LOGO_THEMES.some((t) => t.id === theme) ? theme : ACTIVE_LOGO_THEME;
    background.particles =
      typeof particles === "number" && Number.isFinite(particles)
        ? Math.min(PARTICLES_MAX, Math.max(PARTICLES_MIN, Math.round(particles * 10) / 10))
        : PARTICLES_DEFAULT;
    background.variant = variant === "scene" || variant === "matched" ? variant : "gradient";
  }
  return background;
}
