// Hand-written types for the vendored Agentopia stinger kit. Only what the app imports.

export type StingerColour = string | number | number[];

/** The drawing surface a stinger receives (`stingerKit` in the kit). */
export interface StingerContext {
  readonly W: number;
  readonly H: number;
  readonly buf: Uint32Array;
  readonly cx: number;
  readonly cy: number;
  readonly diag: number;
  readonly T: {
    prim: number;
    sec: number;
    ext: number;
    out: number;
    hi: number;
    top: number;
    bot: number;
    glow: number;
    fx: number[];
    burst: number[];
  };
  c(v: StingerColour): number;
  mix(a: StingerColour, b: StingerColour, k: number): number;
  hash(x: number, y?: number, z?: number): number;
  noise(x: number, f?: number, sd?: number): number;
  noise2(x: number, y: number, f?: number, sd?: number): number;
  bay(x: number, y: number): number;
  clear(): void;
  px(x: number, y: number, v: StingerColour): void;
  rect(x: number, y: number, w: number, h: number, v: StingerColour): void;
  disc(cx: number, cy: number, r: number, v: StingerColour): void;
  line(x0: number, y0: number, x1: number, y1: number, v: StingerColour, w?: number): void;
  spr(rows: string[], col: StingerColour, x: number, y: number): void;
  each(fn: (x: number, y: number) => StingerColour | 0 | null | undefined | void): void;
}

export interface Stinger {
  name: string;
  desc: string;
  dur: number;
  draw(g: StingerContext, p: number): void;
}

/** Mutable, so the app can swap hq/library/lounge draws for real-asset versions. */
export const STINGERS: Record<string, Stinger>;
export const STINGER_NAMES: string[];
export const EASE: Record<string, (t: number) => number>;

export function renderStinger(theme: string, p: number, W: number, H: number): Uint32Array;
export function drawStinger(canvas: HTMLCanvasElement, theme: string, p: number, w?: number, h?: number): HTMLCanvasElement;

export interface StingerPlayOptions {
  onCut?: () => void;
  onDone?: (cancelled: boolean) => void;
  onFrame?: (p: number) => void;
  speed?: number;
  hold?: number;
  duration?: number;
}

export interface StingerPlayer {
  readonly canvas: HTMLCanvasElement;
  speed: number;
  pixel: number;
  readonly playing: boolean;
  readonly theme: string | undefined;
  readonly cutDone: boolean;
  play(theme: string, opts?: StingerPlayOptions): Promise<boolean>;
  cancel(): void;
  destroy(): void;
}

export function createStingerPlayer(
  host?: HTMLElement | "screen",
  opts?: { zIndex?: number; speed?: number; pixel?: number; grid?: number; hold?: number },
): StingerPlayer;
