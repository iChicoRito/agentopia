// Hand-written types for the vendored Agentopia logo kit. Only what the app imports.

export type SceneColour = string | number | number[];

/** The drawing surface a scene painter receives (`sceneKit` in the kit). */
export interface SceneKit {
  readonly W: number;
  readonly H: number;
  readonly buf: Uint32Array;
  readonly cx: number;
  readonly cy: number;
  rnd(): number;
  hash(x: number, y?: number, z?: number): number;
  noise(x: number, f: number, sd?: number): number;
  bay(x: number, y: number): number;
  c(v: SceneColour): number;
  mix(a: SceneColour, b: SceneColour, k: number): number;
  rgb(v: SceneColour): number[];
  px(x: number, y: number, v: SceneColour): void;
  get(x: number, y: number): number;
  fill(v: SceneColour): void;
  vg(stops: SceneColour[], y0?: number, y1?: number, steps?: number): void;
  hg(stops: SceneColour[], x0?: number, x1?: number, y0?: number, y1?: number, steps?: number): void;
  rect(x: number, y: number, w: number, h: number, v: SceneColour): void;
  ell(cx: number, cy: number, rx: number, ry: number, v: SceneColour): void;
  disc(cx: number, cy: number, r: number, v: SceneColour): void;
  ring(cx: number, cy: number, r: number, v: SceneColour, th?: number): void;
  line(x0: number, y0: number, x1: number, y1: number, v: SceneColour, w?: number): void;
  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, v: SceneColour): void;
  ridge(base: number, amp: number, f: number, sd: number, v: SceneColour, rough?: number, to?: number): number[];
  tint(x: number, y: number, v: SceneColour, k: number): void;
  dt(x: number, y: number, v: SceneColour, k: number): void;
  stars(n: number, y0: number, y1: number, cols: SceneColour[], big?: number): void;
  spr(rows: string[], map: Record<string, SceneColour>, x: number, y: number): void;
  each(fn: (x: number, y: number, current: number) => SceneColour | null | undefined | void): void;
  calm(k?: number, rx?: number, ry?: number, to?: SceneColour): void;
  /** Starts a new parallax layer for the moving scene; 0 = fixed, 1 = nearest and fastest. Does nothing for the still scene. */
  layer(speed?: number, period?: number): void;
  /** Sets the speed (and tile period) of the current parallax layer. */
  speed(speed?: number, period?: number): void;
  /** CRT scanlines over the whole scene. */
  scanlines(k?: number): void;
}

export type ScenePainter = (K: SceneKit) => void;

export const LOGO: {
  w: number;
  h: number;
  rows: string[];
  letters: string[];
  roles: number[];
  swatch: number[];
  solo: { w: number; h: number; rows: string[] };
  ui: { outline: number; hi: number; primary: number; extr: number; second: number };
  themes: Record<string, string[]>;
};

export interface KitFxPreset {
  glitch?: boolean;
  burst: string[];
  emit: { type: string; rate: number; colors: string[] }[];
}

export const FX: Record<string, KitFxPreset>;
export const BACKGROUNDS: Record<string, [string, string, string, string?]>;
export const THEMES: string[];
export const THEME_GROUPS: { classic: string[]; office: string[] };
export const SCENE_NAMES: Record<string, string>;
/** The kit's button table: [shape, material, decoration, emblem] per theme. */
export const BUTTON_STYLES: Record<string, readonly [string, string, string, string]>;

export function sceneRamp(theme: string): number[][];
export function paintScene(theme: string, W: number, H: number): Uint32Array;
export function paintSceneMatched(theme: string, W: number, H: number): Uint32Array;
/** One frame of the moving (parallax) scene at time t ms; speed 1 is normal, negative scrolls right to left. The array is reused between calls. */
export function sceneFrame(theme: string, W: number, H: number, t?: number, matched?: boolean, speed?: number): Uint32Array;

/** App patch: override a theme's painter, or restore the kit's own with null. */
export function setScenePainter(theme: string, painter: ScenePainter | null): void;
/** App patch: drop cached normal and matched scenes for these themes. */
export function clearSceneCache(themes: readonly string[]): void;
