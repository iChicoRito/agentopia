// TypeScript port of the themed START button from the vendored Agentopia logo kit
// (createButtonCanvas). Same pixel grid and code style as logoCore.ts.
// Each theme is a game object: its own shape, material, top decoration and emblem.

import { FX, LOGO } from "./logoCore";

export interface ButtonCore {
  readonly canvas: HTMLCanvasElement;
  readonly width: number;
  readonly height: number;
  state: { hover: boolean; pressed: boolean; animate: boolean };
  draw: (t: number) => void;
  setTheme: (name: string) => void;
  setLabel: (label: string) => void;
  /** The kit's `icon` option: prefix the label with ">". */
  setIcon: (on: boolean) => void;
  /** The clickable area in canvas pixels. */
  face: () => { x: number; y: number; w: number; h: number };
}

/** Palette indices the button uses (same values as the kit's LOGO.ui). */
const UI = { outline: 3, hi: 4, primary: 17, extr: 23, second: 12 } as const;

const M = 12;        // transparent margin around the button
const DEPTH = 4;     // 3D side below the face
const PADY = 5;      // padding above and below the label
const FS = 1;        // font scale
const PADX = 16;     // padding left and right of the label

/** The 5x7 pixel font. The title screen's version label reuses it, with the lowercase v and full stop added here. */
export const FONT: Record<string, string> = {
  A:'.###.#...##...#######...##...##...#',B:'####.#...##...#####.#...##...#####.',C:'.###.#...##....#....#....#...#.###.',D:'####.#...##...##...##...##...#####.',
  E:'######....#....####.#....#....#####',F:'######....#....####.#....#....#....',G:'.###.#...##....#.####...##...#.####',H:'#...##...##...#######...##...##...#',
  I:'.###...#....#....#....#....#...###.',J:'..###...#....#....#.#..#.#..#..##..',K:'#...##..#.#.#..##...#.#..#..#.#...#',L:'#....#....#....#....#....#....#####',
  M:'#...###.###.#.##.#.##...##...##...#',N:'#...###..##.#.##..###...##...##...#',O:'.###.#...##...##...##...##...#.###.',P:'####.#...##...#####.#....#....#....',
  Q:'.###.#...##...##...##.#.##..#..##.#',R:'####.#...##...#####.#.#..#..#.#...#',S:'.#####....#.....###.....#....#####.',T:'#####..#....#....#....#....#....#..',
  U:'#...##...##...##...##...##...#.###.',V:'#...##...##...##...##...#.#.#...#..',W:'#...##...##...##.#.##.#.##.#.#.#.#.',X:'#...##...#.#.#...#...#.#.#...##...#',
  Y:'#...##...#.#.#...#....#....#....#..',Z:'#####....#...#...#...#...#....#####',
  0:'.###.#...##..###.#.###..##...#.###.',1:'..#...##....#....#....#....#...###.',2:'.###.#...#....#..##..#...#....#####',3:'####.....#....#.###.....#....#####.',
  4:'...#...##..#.#.#..#.#####...#....#.',5:'######....####.....#....#....#####.',6:'.###.#....#....####.#...##...#.###.',7:'#####....#...#...#...#....#....#...',
  8:'.###.#...##...#.###.#...##...#.###.',9:'.###.#...##...#.####....#....#.###.',
  ' ':'...................................','!':'..#....#....#....#....#.........#..','?':'.###.#...#....#...#...#.........#..','-':'...............###.................',
  '>':'#....##...###..####.###..##...#....',
  v:'..........#...##...#.#.#..#.#...#..','.':'................................#..',
};

const ICONS: Record<string, string> = {
  snow:'#..#..#.#.#.#...###..#######..###...#.#.#.#..#..#', flame:'...#.....##.....###...##o##..#ooo#..#ooo#...###..',
  pumpkin:'...#....#####.##o#o###########ooo##.#####........', star:'...#......#...#######.#####...###...##.##..#...#.',
  heart:'.##.##.###########.#####...###.....#.............', leaf:'....###..#####.####o#.###o##.#o####o####..#......',
  flower:'...#....#.#.#...ooo..##ooo##..ooo...#.#.#....#...', drop:'...#......#.....###...##o##..#o###..#####...###..',
  coin:'..###...#ooo#.#oo#oo##oo#oo##oo#oo#.#ooo#...###..', gem:'.#####.#o#o#o##########.#####...###.....#........',
  bolt:'....##....##....##....#####....##....##....##....', sun:'#..#..#.#####..#ooo#.##ooo##.#ooo#..#####.#..#..#',
  moon:'..###...##....##.....##.....##......##......###..', skull:'.#####.########oo#oo########.##o##..#####..#.#.#.',
  crown:'.......#..#..###.#.##########o#o#o########.......', cursor:'.......#.......#.......#.....#.....#..###........',
  fish:'........###..##o####.######..####.#..............', gear:'..#.#...#####.###o#####ooo#####o###.#####...#.#..',
  play:'.#......##.....###....####...###....##.....#.....',
};
const ICON_COL: Record<string, [string, string]> = {
  flame:['ffb020','fff3a0'], pumpkin:['ff8a1e','3a1205'], heart:['ff3d6e','ffd6e2'], leaf:['4caf50','a6e83a'], flower:['ffb7d5','ffe066'],
  drop:['5ad8ff','e8fbff'], coin:['b8860b','ffd24a'], gem:['3ad88a','e8fff4'], bolt:['ffe600','ffffff'], sun:['ff9a2a','ffe066'], moon:['fff1a8','fff1a8'],
  skull:['f4f4ec','1a1a1a'], crown:['ffd24a','ff3a5a'], cursor:['33ff77','33ff77'], fish:['ffb020','ffffff'], gear:['dfe9ff','1e5ec8'],
  snow:['ffffff','bfeaff'], star:['ffe066','ffffff'], play:['ffffff','ffffff'],
};

/** [shape, material, decoration, emblem] per theme, copied from the kit. */
type ButtonStyle = readonly [string, string, string, string];

const BTN: Record<string, ButtonStyle> = {
  golden:['round','gold','sparkles','crown'], summer:['pill','water','bubbles','sun'], winter:['round','ice','snowcap','snow'],
  halloween:['blob','slime','wings','pumpkin'], galaxy:['notch','space','stars','star'], christmas:['round','candy','snowcap','star'],
  sakura:['pill','jelly','blossoms','flower'], ocean:['pill','water','bubbles','drop'], autumn:['round','wood','leaves','leaf'],
  neon:['notch','neon','none','bolt'], desert:['block','stone','sparkles','sun'], candy:['pill','candy','drips','heart'],
  jungle:['round','wood','vines','leaf'], volcano:['jagged','lava','flames','flame'], aurora:['jagged','ice','icicles','star'],
  valentine:['pill','jelly','hearts','heart'], lunar:['block','lacquer','sparkles','coin'], easter:['pill','candy','blossoms','flower'],
  newyear:['round','metal','confetti','star'], forest:['round','wood','vines','leaf'], matrix:['block','terminal','none','cursor'],
  ice:['jagged','ice','icicles','snow'], slime:['blob','slime','drips','skull'], vaporwave:['notch','neon','stars','sun'],
  coral:['pill','water','bubbles','fish'], starry:['round','space','stars','moon'], rainy:['cloud','plain','drops','drop'],
  sunflower:['round','jelly','blossoms','sun'], chocolate:['round','choco','drips','heart'], tropical:['pill','jelly','vines','sun'],
  gameboy:['block','console','none','play'], pirate:['block','wood','nails','skull'], noir:['block','film','none','star'],
  rainbow:['pill','rainbow','hearts','heart'], tokyo:['notch','neon','scan','bolt'], egypt:['block','gold','sparkles','sun'],
  abyss:['pill','water','bubbles','fish'], sunrise:['cloud','plain','sparkles','sun'], fire:['jagged','lava','flames','flame'],
  storm:['cloud','space','bolts','bolt'], stone:['jagged','stone','none','gem'], blackhole:['notch','space','stars','moon'],
  strawberry:['pill','berry','leafcap','heart'], lemonade:['pill','water','bubbles','drop'], rosegold:['round','metal','sparkles','gem'],
  emerald:['block','gem','sparkles','gem'], holo:['notch','gem','sparkles','star'], glitch:['notch','neon','glitch','bolt'],
  blueprint:['block','grid','grid','gear'], arcade:['block','arcade','scan','coin'],
  corporate:['pill','metal','sparkles','star'], loft:['block','wood','nails','bolt'], nightshift:['notch','terminal','scan','moon'],
  cowork:['round','choco','leaves','leaf'], command:['notch','neon','grid','star'], servers:['block','console','scan','bolt'],
  circuit:['block','gold','sparkles','gear'], robots:['jagged','metal','bolts','gear'], diorama:['pill','jelly','sparkles','gem'],
  retro90s:['block','plain','none','cursor'], kanban:['block','plain','nails','heart'], skycampus:['cloud','plain','sparkles','sun'],
  hq:['round','plain','sparkles','star'], library:['block','wood','leaves','leaf'], lounge:['pill','jelly','sparkles','coin'],
};

/** Every theme's button style (the kit's export name). */
export const BUTTON_STYLES = BTN;

type RGB = [number, number, number];

interface Colours {
  base: RGB; prim: RGB; sec: RGB; hi: RGB; out: number; outRGB: RGB;
  light: number; mid: number; dark: number; gloss: number; deep: number;
  ext: number; extDark: number; white: number;
  text: number; textOut: number; shadow: number; glow: number; deco: number[];
  /** Emblem badge (behind the icon): body, highlight, and two icon colours. */
  badge: number; badgeHi: number; icon: number; icon2: number;
}

export interface ButtonOptions {
  theme: string;
  label?: string;
  canvas?: HTMLCanvasElement;
  /** Bold glyphs (default true, today's look). */
  bold?: boolean;
  /** Emblem badge on the left edge (default false, today's look). */
  badge?: boolean;
  /** Play-arrow prefix: the label gains "> " (default false). */
  icon?: boolean;
  padX?: number;
  animate?: boolean;
}

export function createButtonCanvas(opts: ButtonOptions): ButtonCore {
  const BOLD = opts.bold ?? true, BADGE = opts.badge ?? false;
  let theme = LOGO.themes[opts.theme] ? opts.theme : "golden";
  let label = "START";
  let canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, img: ImageData, buf: Uint32Array;
  let W = 0, H = 0, w = 0, h = 0, textPx: number[] = [], padL = 0, padR = 0, topPad = 0, textEnd = 0;
  const state = { hover: false, pressed: false, animate: opts.animate ?? true };

  const pack = (r: number, g: number, b: number) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;   // little-endian RGBA
  const rgb = (hx: string): RGB => {
    const h = hx.replace("#", "");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  };
  const mix = (c: RGB, t: RGB, k: number): RGB => [Math.round(c[0] + (t[0] - c[0]) * k), Math.round(c[1] + (t[1] - c[1]) * k), Math.round(c[2] + (t[2] - c[2]) * k)];
  const P = (c: RGB) => pack(c[0], c[1], c[2]);
  const WH: RGB = [255, 255, 255], BK: RGB = [0, 0, 0];
  const lum = (c: RGB) => {
    const f = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const cfg = (): ButtonStyle => BTN[theme] ?? BTN.golden;
  const hsh = (n: number) => {
    n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); n ^= n >>> 13;
    n = Math.imul(n, 0xc2b2ae35); n ^= n >>> 16;
    return (n >>> 0) / 4294967296;
  };
  let C: Colours;

  // material base colours; theme colours where the material should follow the theme
  function colours() {
    const pal = LOGO.themes[theme] ?? LOGO.themes.golden;
    const prim = rgb(pal[UI.primary]), sec = rgb(pal[UI.second]), ext = rgb(pal[UI.extr]);
    const out = rgb(pal[UI.outline]), hi = rgb(pal[UI.hi]);
    const mat = cfg()[1];
    let base = prim, extr = ext, dark = false;
    const MAT: Record<string, RGB> = {
      wood: theme === "forest" ? [122, 104, 60] : theme === "jungle" ? [128, 92, 48] : [150, 92, 52],
      stone: theme === "desert" ? [218, 176, 112] : [128, 126, 122], gold: [244, 190, 60], lava: [70, 40, 36],
      space: theme === "storm" ? [54, 62, 92] : [30, 22, 70],
      neon: [18, 10, 30], terminal: [6, 16, 8], film: [30, 30, 30], choco: [110, 62, 36], console: [196, 194, 184],
      lacquer: [178, 22, 34], grid: [30, 86, 186],
      arcade: [226, 40, 40], metal: theme === "rosegold" ? [232, 168, 150] : theme === "newyear" ? [222, 214, 236] : [180, 190, 205],
    };
    if (MAT[mat]) base = MAT[mat];
    if (["wood", "stone", "gold", "lava", "choco", "metal", "console", "lacquer", "arcade", "grid"].includes(mat)) extr = mix(base, BK, 0.42);
    if (["neon", "terminal", "film", "space"].includes(mat)) { extr = mix(prim, BK, 0.55); dark = true; }
    if (["wood", "lava", "choco", "lacquer", "grid"].includes(mat) || lum(base) < 0.2) dark = true;
    const deco = ((FX[theme] ?? FX.golden).emit[0].colors).map(rgb);
    const white = dark || 1.05 / (lum(base) + 0.05) >= 2.2;
    let text = white ? WH : out, textOut = white ? out : mix(base, WH, 0.6);
    if (mat === "neon") { text = WH; textOut = prim; }
    if (mat === "terminal") { text = prim; textOut = [0, 30, 10]; }
    if (mat === "gold" || mat === "lacquer") {
      text = theme === "egypt" ? [26, 60, 170] : mat === "lacquer" ? [255, 214, 90] : [120, 60, 10];
      textOut = mat === "lacquer" ? [70, 6, 10] : [255, 240, 190];
    }
    const ic = ICON_COL[cfg()[3]] ?? ["ffffff", "ffffff"];
    C = {
      base, prim, sec, hi, out: P(out), outRGB: out,
      light: P(mix(base, WH, 0.25)), mid: P(base), dark: P(mix(base, BK, 0.16)), gloss: P(mix(base, WH, 0.6)), deep: P(mix(base, BK, 0.32)),
      ext: P(extr), extDark: P(mix(extr, BK, 0.35)), white: P(WH),
      text: P(text), textOut: P(textOut), shadow: P(mix(extr, BK, 0.2)),
      badge: P(mix(extr, BK, 0.1)), badgeHi: P(mix(extr, WH, 0.3)), icon: P(rgb(ic[0])), icon2: P(rgb(ic[1])),
      glow: P(mix(prim, BK, 0.35)), deco: deco.map(P),
    };
  }

  // ----- shape -----
  function inShape(x: number, y: number): boolean {
    const s = cfg()[0];
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    if (s === "pill") {
      const r = h / 2; const cx = x < r ? r - 0.5 : x > w - r ? w - r - 0.5 : x;
      const dx = x - cx, dy = y - (h / 2 - 0.5); return dx * dx + dy * dy <= r * r;
    }
    if (s === "notch") { const c = 5; return x + y >= c && (w - 1 - x) + (h - 1 - y) >= c; }
    if (s === "block") return !((x === 0 || x === w - 1) && (y === 0 || y === h - 1));
    if (s === "cloud") {                                            // bumps on top
      if (y < 5) {
        for (const [cx, r] of [[w * 0.22, 4.5], [w * 0.45, 6], [w * 0.7, 5], [w * 0.88, 3.5]]) {
          const dx = x - cx, dy = y - 5.5; if (dx * dx + dy * dy <= r * r) return true;
        }
        return false;
      }
      const k = (yy: number) => (yy === h - 1 ? 2 : yy === h - 2 ? 1 : 0);
      const q = Math.max(k(y), y === 5 ? 1 : 0); return x >= q && x < w - q;
    }
    if (s === "blob") {
      const bump = (n: number) => Math.round(Math.sin(n * 0.55) * 1.2 + 1.2);
      if (y < bump(x)) return false;
      if (y > h - 1 - (x % 9 === 3 ? 1 : 0)) return false;
      const q = (y < 3 || y > h - 3) ? 1 : 0; return x >= q && x < w - q;
    }
    if (s === "jagged") {
      const j = (n: number) => (hsh(n * 31) < 0.3 ? 1 : 0);
      if (y === 0 && j(x)) return false;
      if (y === h - 1 && j(x + 99)) return false;
      if ((x === 0 || x === w - 1) && j(y + 7)) return false;
    }
    const cut = (yy: number) => (yy === 0 ? 2 : yy === 1 ? 1 : 0);
    const k = Math.max(cut(y), cut(h - 1 - y));
    return x >= k && x < w - k;
  }

  function layout() {
    const chars = [...label].map(ch => FONT[ch] ? ch : " ");
    const adv = (ch: string) => (ch === " " ? 3 : BOLD ? 7 : 6) * FS;
    const tw = chars.reduce((a, ch) => a + adv(ch), 0) - FS;
    const px = opts.padX ?? PADX;
    padL = px + (BADGE ? 7 : 0); padR = px;
    topPad = cfg()[0] === "cloud" ? 5 : 0;
    w = tw + padL + padR; h = 7 * FS + PADY * 2 + topPad;
    W = w + M * 2; H = h + DEPTH + M * 2;
    canvas = opts.canvas ?? document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    ctx = canvas.getContext("2d")!;
    img = ctx.createImageData(W, H); buf = new Uint32Array(img.data.buffer);
    textPx = [];
    let pen = 0;
    chars.forEach((ch, ci) => {
      const g = FONT[ch];
      for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) if (g[y * 5 + x] === "#")
        for (let a = 0; a < FS + (BOLD ? 1 : 0); a++) textPx.push(padL + pen + x * FS + a, topPad + PADY + y * FS, ci);   // bold: a second column
      pen += adv(ch);
    });
    textEnd = padL + tw;
  }

  const put = (x: number, y: number, c: number) => {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < W && y < H) buf[y * W + x] = c;
  };

  // ----- material: colour of face pixel (x, y) -----
  function face(x: number, y: number, s: number): number {
    const mat = cfg()[1];
    const yy = y - topPad, hh = h - topPad;
    let c = yy < hh * 0.38 ? C.light : yy < hh * 0.72 ? C.mid : C.dark;
    const top = !inShape(x, y - 1), bottom = !inShape(x, y + 1);
    switch (mat) {
      case "wood": {
        c = C.mid;
        if (((y * 5 + ((x / 11) | 0) * 3) % 7) === 0) c = C.dark;        // grain
        if ((x + 7) % 26 === 0) c = C.deep;                               // plank seam
        const kx = x - w * 0.72, ky = y - h * 0.58; if (kx * kx / 6 + ky * ky / 1.5 < 1) c = C.deep;   // knot
        if (yy < 2) c = C.light;
        break; }
      case "stone": {
        c = C.mid; const r = hsh(x * 97 + y * 13);
        if (r < 0.1) c = C.light; else if (r > 0.9) c = C.dark;
        if (y === Math.floor(h / 2) || (y < h / 2 ? (x % 18 === 9) : (x % 18 === 0))) c = C.deep;      // block seams
        break; }
      case "ice": {
        const f = ((x * 2 + y * 3) % 23);
        c = f < 7 ? C.gloss : f < 15 ? C.light : C.mid;
        if ((x - y * 2) % 17 === 0) c = C.white;
        if (hsh(x * 7 + y * 131 + ((s * 2) | 0) * 977) > 0.985) c = C.white;
        break; }
      case "metal": c = (y % 2 ? C.light : C.mid); if (yy > hh * 0.7) c = C.dark; break;
      case "gold": { c = yy < hh * 0.45 ? C.light : C.mid; if (yy > hh * 0.78) c = C.dark;
        const inset = (x === 2 || x === w - 3) && y >= 2 + topPad && y <= h - 3 || (y === 2 + topPad || y === h - 3) && x >= 2 && x <= w - 3; if (inset) c = C.deep; break; }
      case "lacquer": { c = yy < hh * 0.4 ? C.light : C.mid; const inset = ((x === 2 || x === w - 3) && y >= 2 && y <= h - 3) || ((y === 2 || y === h - 3) && x >= 2 && x <= w - 3); if (inset) c = pack(255, 210, 74); break; }
      case "gem": { const cx = w / 2, cy = h / 2, a = Math.atan2(y - cy, (x - cx) / (w / h)); const k = ((a + Math.PI) / (Math.PI / 4)) | 0;
        c = [C.gloss, C.light, C.mid, C.dark, C.light, C.mid, C.gloss, C.dark][k % 8];
        if (theme === "holo") { const hcols = [pack(255, 176, 232), pack(168, 255, 224), pack(200, 176, 255), pack(255, 240, 168)]; c = hcols[(k + ((s * 2) | 0)) % 4]; }
        break; }
      case "candy": { const stripe = ((x + y + ((s * 6) | 0)) % 8) < 4; c = stripe ? (theme === "christmas" ? C.white : C.mid) : (theme === "christmas" ? pack(226, 34, 46) : C.light); if (theme === "easter") c = [C.light, P(mix(C.sec, WH, 0.3)), C.mid][((x + y) / 4 | 0) % 3]; break; }
      case "jelly": c = yy < hh * 0.5 ? C.light : C.mid; if (yy >= 2 && yy <= 3 && x > 4 && x < w * 0.55) c = C.gloss; break;
      case "slime": { c = yy < hh * 0.45 ? C.light : C.mid; for (let i = 0; i < 4; i++) { const bx = (w * (0.2 + i * 0.2)) | 0, by = h - 2 - (((s * 4 + i * 3) % (h - 2)) | 0); if ((x === bx && Math.abs(y - by) === 1) || (y === by && Math.abs(x - bx) === 1)) c = C.gloss; } break; }
      case "lava": { c = (hsh(x * 13 + y * 71) < 0.15) ? C.dark : C.mid; const crack = ((x * 3 + y * 5) % 19 === 0) || ((x * 5 - y * 3) % 23 === 0);
        if (crack) c = Math.sin(s * 5 + x * 0.3) > 0 ? pack(255, 210, 80) : pack(255, 120, 30); break; }
      case "neon": { c = C.mid; const inset = ((x === 2 || x === w - 3) && y >= 2 && y <= h - 3) || ((y === 2 || y === h - 3) && x >= 2 && x <= w - 3) || (theme !== "glitch" && cfg()[0] === "notch" && (x + y === 7 || (w - 1 - x) + (h - 1 - y) === 7));
        const flick = hsh(((s * 15) | 0) + 7) < 0.06; if (inset && !flick) c = P(C.prim); else if (inset) c = C.glow; break; }
      case "terminal": c = (y % 2 ? C.mid : C.dark); if ((x === 1 || x === w - 2 || y === 1 || y === h - 2)) c = P(mix(C.prim, BK, 0.45)); break;
      case "film": { c = C.mid; if (y <= 2 || y >= h - 3) { c = pack(12, 12, 12); if ((y === 1 || y === h - 2) && x % 4 < 2) c = pack(220, 220, 220); } break; }
      case "space": { c = yy < hh * 0.5 ? C.mid : C.dark; if (hsh(x * 31 + y * 7) > 0.93) c = (Math.sin(s * 4 + x) > 0 ? C.white : C.gloss);
        if (theme === "storm") c = yy < hh * 0.5 ? C.light : C.mid; break; }
      case "choco": { const sx = x % 9, sy = (y - 1) % 7; c = C.mid; if (sx === 0 || sy === 0) c = C.deep; else if (sx === 1 || sy === 1) c = C.light; else if (sx === 8 || sy === 6) c = C.dark; break; }
      case "berry": c = yy < hh * 0.45 ? C.light : C.mid; if ((x + ((y / 3 | 0) % 2) * 3) % 6 === 0 && y % 3 === 1) c = pack(255, 232, 150); break;
      case "rainbow": c = [pack(255, 58, 58), pack(255, 162, 30), pack(255, 224, 42), pack(58, 220, 90), pack(74, 122, 255), pack(176, 42, 216)][Math.min(5, (yy / (hh / 6)) | 0)]; break;
      case "grid": c = (x % 4 === 0 || y % 4 === 0) ? C.light : C.mid; break;
      case "console": c = yy < hh * 0.5 ? C.light : C.mid; break;
      case "arcade": c = yy < hh * 0.45 ? C.light : C.mid; if (y % 2 === 1 && cfg()[2] === "scan") c = yy < hh * 0.45 ? C.mid : C.dark; break;
      case "water": { const wy = topPad + hh * 0.42 + Math.sin(x * 0.35 + s * 3) * 1.3; c = y < wy ? C.light : y < wy + 1 ? C.gloss : C.mid; if (yy > hh * 0.78) c = C.dark; break; }
    }
    if (top && !["neon", "terminal", "film", "space"].includes(mat)) c = C.gloss;   // lit top edge
    if (bottom) c = C.deep;
    return c;
  }

  function draw(t = 0) {
    const s = t / 1000; buf.fill(0);
    const [, mat, deco, emblem] = cfg(), dc = C.deco;
    const press = state.pressed ? DEPTH - 1 : (state.hover ? -1 : 0);
    // idle animation: the button bobs, and the label waves every few seconds (constantly while hovered)
    const anim = state.animate !== false;
    const bob = anim && !state.pressed ? Math.round(Math.sin(s * 2.6)) : 0;
    const waveOn = anim && (state.hover || (s % 3) < 1.1);
    const wave = (ci: number) => waveOn && !state.pressed ? Math.round(Math.sin(s * (state.hover ? 10 : 8) - ci * 0.7) * (state.hover ? 1.4 : 1)) : 0;
    const fx0 = M, fy = M + Math.max(0, press) + Math.min(0, press) + bob;
    const fyb = M + Math.max(0, press) + bob;
    const depth = DEPTH - Math.max(0, press);
    const dm = new Uint8Array(W * H);
    const dput = (x: number, y: number, c: number) => {
      x = Math.round(x); y = Math.round(y);
      if (x >= 0 && y >= 0 && x < W && y < H) { buf[y * W + x] = c; dm[y * W + x] = 1; }
    };
    // behind: wings, glitch ghosts
    if (deco === "wings") {
      const up = Math.sin(s * 6) > 0, c = pack(126, 84, 170);
      for (const side of [-1, 1]) {
        const ox = side < 0 ? fx0 - 1 : fx0 + w, cy = fy + 4;
        const rows = up ? [[0, 6], [1, 5], [2, 4], [3, 2]] : [[2, 6], [3, 5], [4, 3], [5, 2]];
        for (const [r, len] of rows) for (let i = 0; i < len; i++) dput(ox + side * i, cy + r - (up ? 2 : 0), c);
        dput(ox + side * 5, cy + (up ? -1 : 6), c); dput(ox + side * 3, cy + (up ? 2 : 7), c);
      }
    }
    if (deco === "glitch") {
      const j = hsh((s * 12) | 0) < 0.3 ? 3 : 1;
      for (let y = 0; y < h + DEPTH; y++) for (let x = 0; x < w; x++) if (inShape(x, Math.min(y, h - 1))) { put(fx0 + x - j, fy + y, pack(255, 42, 216)); put(fx0 + x + j, fy + y, pack(34, 242, 255)); }
    }
    // 3D base
    for (let d = depth; d >= 1; d--) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inShape(x, y)) put(fx0 + x, fyb + y + d, d === depth ? C.extDark : C.ext);
    // face
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inShape(x, y)) put(fx0 + x, fy + y, face(x, y, s));
    if (!["neon", "terminal", "film", "space", "gem"].includes(mat)) { put(fx0 + 3, fy + topPad + 2, C.white); put(fx0 + 4, fy + topPad + 2, C.gloss); put(fx0 + 3, fy + topPad + 3, C.gloss); }
    // shine sweep: always while hovered, otherwise every 4 s
    const cyc = state.hover ? (s % 1.1) / 0.8 : (s % 4) / 0.9;
    if (cyc < 1) {
      const b = -6 + cyc * (w + 14);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = x + y * 0.7 - b; if (d >= 0 && d < 3 && inShape(x, y)) put(fx0 + x, fy + y, C.gloss); }
    }
    if (deco === "nails") for (const [x, y] of [[3, 3], [w - 4, 3], [3, h - 4], [w - 4, h - 4]]) { put(fx0 + x, fy + y, pack(60, 60, 64)); put(fx0 + x - 1, fy + y - 1, pack(200, 200, 210)); }
    if (deco === "scan") { const yy = ((s * 14) | 0) % (h + 6) - 3; for (let x = 0; x < w; x++) if (inShape(x, yy)) put(fx0 + x, fy + yy, C.gloss); }
    if (mat === "console") { for (let i = 0; i < 3; i++) put(fx0 + w - 6 - i * 2, fy + 2 + i, C.deep); }
    // text: outline, shadow, fill
    const glowText = mat === "neon";
    for (let i = 0; i < textPx.length; i += 3) {
      const x = fx0 + textPx[i], y = fy + textPx[i + 1] + wave(textPx[i + 2]);
      for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 2], [1, 2], [-1, 2]]) put(x + a, y + b, C.textOut);
    }
    if (!glowText) for (let i = 0; i < textPx.length; i += 3) put(fx0 + textPx[i], fy + textPx[i + 1] + 1 + wave(textPx[i + 2]), C.shadow);
    for (let i = 0; i < textPx.length; i += 3) put(fx0 + textPx[i], fy + textPx[i + 1] + wave(textPx[i + 2]), C.text);
    if (mat === "terminal" && Math.sin(s * 6) > 0) for (let y = 0; y < 7; y++) for (let x = 0; x < 4; x++) put(fx0 + textEnd + 3 + x, fy + topPad + PADY + y, C.text);   // blinking cursor
    // emblem badge on the left edge
    if (BADGE && ICONS[emblem]) {
      const bx = fx0 + 1, by = fy + topPad + Math.floor((h - topPad) / 2), r = 7;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = x * x + y * y; if (d <= r * r) put(bx + x, by + y, d >= (r - 1) * (r - 1) ? C.deep : (y < -1 ? C.badgeHi : C.badge)); }
      for (let x = -r + 2; x <= r - 2; x++) put(bx + x, by + r + 1, C.extDark);
      const g = ICONS[emblem];
      for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) { const ch = g[y * 7 + x]; if (ch === '#') put(bx - 3 + x, by - 3 + y, C.icon); else if (ch === 'o') put(bx - 3 + x, by - 3 + y, C.icon2); }
      put(bx - 4, by - 5, C.white);
    }
    // outline around everything drawn so far
    const filled = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) filled[i] = buf[i] ? 1 : 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (filled[y * W + x]) continue;
      if ((x > 0 && filled[y * W + x - 1]) || (x < W - 1 && filled[y * W + x + 1]) || (y > 0 && filled[(y - 1) * W + x]) || (y < H - 1 && filled[(y + 1) * W + x])) buf[y * W + x] = mat === "neon" ? C.glow : C.out;
    }
    dm.fill(0);
    // decorations on top
    const top = fy - 1, bot = fyb + h + depth;
    switch (deco) {
      case "snowcap": {
        const snow = C.white, edge = pack(190, 214, 240);
        for (let x = 1; x < w - 1; x++) { const hh = 1 + ((hsh(x * 13) * 3) | 0) + (x > 2 && x < w - 3 ? 1 : 0); for (let k = 0; k < hh; k++) dput(fx0 + x, top - k + 1, snow); dput(fx0 + x, top + 2, edge); }
        for (const x of [9, Math.floor(w / 2) + 3, w - 8]) { dput(fx0 + x, top + 3, snow); dput(fx0 + x, top + 4, edge); }
        break; }
      case "icicles": {
        const ice = pack(232, 250, 255), ice2 = pack(150, 214, 245);
        for (let x = 3; x < w - 5; x += 6) {
          const L = 3 + ((hsh(x * 7) * 4) | 0);
          for (let k = 0; k < L; k++) { const wd = k < L / 3 ? 3 : k < (2 * L) / 3 ? 2 : 1; for (let q = 0; q < wd; q++) dput(fx0 + x + q + ((3 - wd) >> 1), bot + 1 + k, q === 0 ? ice : ice2); }
        }
        break; }
      case "drips": {
        const c = (theme === "slime") ? P(C.prim) : (theme === "chocolate") ? pack(150, 92, 52) : (theme === "candy") ? pack(255, 143, 208) : C.ext;
        for (const x of [6, 13, Math.floor(w / 2), w - 13, w - 6]) {
          const L = 1 + (((s * 1.6 + hsh(x) * 5) % 5) | 0);
          for (let k = 0; k < L; k++) { dput(fx0 + x, bot + 1 + k, c); dput(fx0 + x + 1, bot + 1 + k, c); }
          dput(fx0 + x, bot + 1 + L, c);
        }
        break; }
      case "flames": {
        const cs = [pack(255, 246, 176), pack(255, 210, 42), pack(255, 122, 26), pack(220, 50, 10)];
        for (let x = 1; x < w - 1; x++) { const f = 1 + ((hsh(x * 31 + ((s * 10) | 0)) * 5) | 0) + (x % 6 === 2 ? 2 : 0); for (let k = 0; k < f; k++) put(fx0 + x, top - k, cs[Math.min(3, ((k / f) * 4) | 0)]); }
        break; }
      case "vines": {
        const g1 = pack(76, 175, 80), g2 = pack(166, 232, 58);
        for (let x = 2; x < w - 2; x++) { const yv = top + Math.round(Math.sin(x * 0.5) * 1); dput(fx0 + x, yv, g1); if (x % 7 === 3) { dput(fx0 + x, yv - 1, g2); dput(fx0 + x + 1, yv - 1, g2); dput(fx0 + x + 1, yv - 2, g1); } }
        for (const x of [5, w - 7]) for (let k = 1; k < 5; k++) dput(fx0 + x + (k % 2), top + k + 1, g1);
        if (theme === "tropical") for (const x of [w * 0.3, w * 0.7]) { dput(fx0 + x, top - 2, pack(255, 74, 106)); dput(fx0 + x + 1, top - 2, pack(255, 154, 30)); }
        break; }
      case "leafcap": { const g = pack(76, 190, 70); for (let x = w / 2 - 6; x < w / 2 + 6; x++) { const k = 2 - Math.abs(Math.round((x - w / 2) / 3)); for (let j = 0; j <= Math.max(0, k); j++) dput(fx0 + x, top - j, g); } dput(fx0 + w / 2, top - 4, pack(60, 120, 40)); dput(fx0 + w / 2, top - 3, pack(60, 120, 40)); break; }
      case "confetti": for (let i = 0; i < 10; i++) { const ph = (s * 0.7 + i / 10) % 1, X = fx0 + (hsh(i * 7) * (w + 10)) - 5, Y = fy - 8 + ph * (h + 16); if (Y < fy - 1 || Y > fy + h + depth) dput(X, Y, dc[i % dc.length]); } break;
      case "leaves": case "blossoms": case "hearts": case "stars": case "sparkles": case "bolts": {
        const spots = [[3, -2], [w - 4, -2], [w + 1, -1], [w + 1, h - 1], [w - 10, h + 3], [12, h + 3]];
        spots.forEach(([x, y], i) => {
          const X = fx0 + x, Y = fy + y, c = dc[i % dc.length];
          const tw = Math.sin(s * 3 + i) > 0;
          if (deco === "leaves") { dput(X, Y, c); dput(X + 1, Y, c); dput(X - 1, Y + 1, c); dput(X, Y + 1, c); dput(X + 1, Y - 1, dc[(i + 1) % dc.length]); }
          else if (deco === "blossoms") { dput(X, Y - 1, c); dput(X - 1, Y, c); dput(X + 1, Y, c); dput(X, Y + 1, c); dput(X, Y, pack(255, 224, 102)); }
          else if (deco === "hearts") { dput(X - 1, Y, c); dput(X + 1, Y, c); dput(X - 1, Y + 1, c); dput(X, Y + 1, c); dput(X + 1, Y + 1, c); dput(X, Y + 2, c); dput(X - 2, Y + 1, c); dput(X + 2, Y + 1, c); dput(X - 1, Y, C.white); }
          else if (deco === "stars" || deco === "sparkles") { if ((i + ((s * 1.5) | 0)) % 2) { put(X, Y, C.white); if (tw) { put(X - 1, Y, c); put(X + 1, Y, c); put(X, Y - 1, c); put(X, Y + 1, c); } } }
          else if (deco === "bolts" && (i === 0 || i === 2) && Math.sin(s * 9 + i * 2) > 0.2) {
            const Y0 = fy + topPad + 1, X0 = i === 0 ? fx0 - 9 : fx0 + w + 2, cy = pack(255, 255, 255), cb = pack(255, 230, 0);
            [[0, 0], [1, 1], [0, 2], [1, 3], [0, 4], [1, 5]].forEach(([a, b]) => { put(X0 + a, Y0 + b * 2, cy); put(X0 + a, Y0 + b * 2 + 1, cb); });
          }
        });
        break; }
      case "bubbles": {
        const bem = (FX[theme] ?? FX.golden).emit.find(e => e.type === "bubble" || e.type === "fizz");
        const bc = bem ? bem.colors.map(hx => P(rgb(hx))) : [pack(191, 246, 255)];
        const ring = (X: number, Y: number, c: number) => { dput(X - 1, Y - 1, c); dput(X, Y - 1, c); dput(X + 1, Y - 1, c); dput(X - 1, Y, c); dput(X + 1, Y, c); dput(X - 1, Y + 1, c); dput(X, Y + 1, c); dput(X + 1, Y + 1, c); dput(X - 1, Y - 1, C.white); };
        for (let i = 0; i < 3; i++) { const ph = (s * 0.5 + i / 3) % 1, X = fx0 + w + 2 + (i % 2) * 2, Y = fy + h + 2 - ph * (h + 10); ring(X, Y, bc[i % bc.length]); }
        break; }
      case "drops": for (let i = 0; i < 6; i++) { const ph = (s * 1.3 + i / 6) % 1, X = fx0 + 10 + i * ((w - 16) / 5), Y = bot + 1 + ph * 7; dput(X, Y, dc[0]); dput(X, Y + 1, dc[1 % dc.length]); } break;
      case "grid": { const c = pack(207, 230, 255); for (let x = -3; x < w + 3; x += 2) { put(fx0 + x, fy - 4, c); put(fx0 + x, bot + 3, c); } for (let y = -3; y < h + depth + 3; y += 2) { put(fx0 - 4, fy + y, c); put(fx0 + w + 3, fy + y, c); } break; }
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!dm[y * W + x]) continue;
      for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < W && Y < H && !buf[Y * W + X]) buf[Y * W + X] = C.out; }
    }
    ctx.putImageData(img, 0, 0);
  }

  function setLabel(l: string) {
    label = (String(l || "START").toUpperCase().replace(/[^A-Z0-9 !?\-]/g, "").slice(0, 14) || "START");
    if (opts.icon) label = ">" + " " + label;
    layout();
    draw(0);
  }

  colours();
  setLabel(opts.label ?? "START");

  return {
    get canvas() { return canvas; },
    get width() { return W; },
    get height() { return H; },
    state,
    draw,
    setTheme(name: string) {
      theme = LOGO.themes[name] ? name : "golden";
      colours();
      layout();
      draw(0);
    },
    setLabel(l: string) { setLabel(l); },
    setIcon(on: boolean) { opts.icon = on; setLabel(label.replace(/^> /, "")); },
    face: () => ({ x: M - (BADGE ? 8 : 0), y: M - 1, w: w + (BADGE ? 8 : 0), h: h + DEPTH + 2 }),
  };
}
