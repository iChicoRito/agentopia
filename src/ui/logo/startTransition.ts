// Timing and geometry for the START pixel shutter. The screen closes over the title in
// coloured pixel tiles, the title unmounts under full cover, then the same tiles open onto Home.
// Pure functions only: the component and its RAF live in StartShutter.tsx.

import { BACKGROUNDS, FX, resolveLogoTheme } from "./logoCore";

/** The title screen's existing sparkle-burst wait; the shutter starts when it ends. */
export const START_BURST_MS = 300;

/** Close, hold under cover, open, then a short tail for the last accent pixels. */
export const SHUTTER = { close: 120, hold: 40, open: 320, tail: 20 } as const;
export const SHUTTER_TOTAL_MS = SHUTTER.close + SHUTTER.hold + SHUTTER.open + SHUTTER.tail;

/** One tile is about this many CSS pixels; it is snapped to whole device pixels at render time. */
export const CELL_CSS_PX = 10;
/** Cap the backing store so a 4K/200%-plus screen does not allocate an unnecessarily large canvas. */
export const MAX_RENDER_SCALE = 2;

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export type RevealPattern = "default" | "grid" | "scan" | "glitch";

export interface ShutterPalette {
  /** The resolved theme id. */
  id: string;
  top: string;
  bottom: string;
  glow: string;
  pattern: RevealPattern;
  /** Normalised `#rrggbb` burst colours used by the theme. */
  burst: string[];
}

export interface CellGrid {
  cols: number;
  rows: number;
  cell: number;
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** Device pixels per CSS pixel, kept between 1 and 2. */
export function renderScale(dpr: number): number {
  const value = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  return Math.min(MAX_RENDER_SCALE, Math.max(1, value));
}

/** Tile edge in whole device pixels. */
export function cellSize(dpr: number): number {
  return Math.max(1, Math.round(CELL_CSS_PX * renderScale(dpr)));
}

/** Columns and rows needed to cover the device-pixel canvas, with a whole-pixel tile edge. */
export function gridSize(width: number, height: number, cell: number): CellGrid {
  const size = Math.max(1, Math.floor(cell));
  return {
    cols: Math.max(1, Math.ceil(Math.max(1, width) / size)),
    rows: Math.max(1, Math.ceil(Math.max(1, height) / size)),
    cell: size,
  };
}

/** FNV-1a over the theme id, so each theme keeps a fixed tile pattern. */
export function themeSeed(theme: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < theme.length; i++) {
    hash ^= theme.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A stable 0..1 number for one input. */
export function hash01(n: number): number {
  let x = n | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/**
 * Where a cell sits in the wave: 0 is the first cell covered or revealed, 1 the last.
 * The default wave leaves the centre first; grid sweeps from the top-left, scan from the
 * middle row, and glitch clears seeded rows left to right.
 */
export function rankAt(col: number, row: number, cols: number, rows: number, pattern: RevealPattern, seed: number): number {
  const safeCols = Math.max(1, cols);
  const safeRows = Math.max(1, rows);

  if (pattern === "grid") {
    const x = safeCols > 1 ? col / (safeCols - 1) : 0;
    const y = safeRows > 1 ? row / (safeRows - 1) : 0;
    return clamp01((x + y) / 2);
  }

  if (pattern === "scan") {
    const middle = (safeRows - 1) / 2;
    return clamp01(Math.abs(row - middle) / Math.max(1, middle));
  }

  if (pattern === "glitch") {
    const rowDelay = hash01(seed ^ Math.imul(row + 1, 0x9e3779b1));
    const x = safeCols > 1 ? col / (safeCols - 1) : 0;
    return clamp01(rowDelay * 0.75 + x * 0.25);
  }

  const cx = (safeCols - 1) / 2;
  const cy = (safeRows - 1) / 2;
  const distance = Math.max(Math.abs(col - cx), Math.abs(row - cy)) / Math.max(1, cx, cy);
  const jitter = (hash01(seed ^ Math.imul(col + 1, 0x9e3779b1) ^ Math.imul(row + 1, 0x85ebca6b)) - 0.5) * 0.12;
  return clamp01(distance + jitter);
}

/** Closing covers the far cells first and the centre last. */
export function coveredAt(rank: number, progress: number): boolean {
  return clamp01(progress) >= 1 - clamp01(rank);
}

/** Opening reveals the near cells first and the far cells last. */
export function revealedAt(rank: number, progress: number): boolean {
  return clamp01(progress) >= clamp01(rank);
}

/** 0..1 through the close phase. */
export function closeProgress(elapsedMs: number): number {
  return clamp01(elapsedMs / SHUTTER.close);
}

/** 0..1 through the open phase, after the close and the hold under cover. */
export function openProgress(elapsedMs: number): number {
  return clamp01((elapsedMs - SHUTTER.close - SHUTTER.hold) / SHUTTER.open);
}

/** True once the whole shutter (close, hold, open and tail) has run. */
export function isDone(elapsedMs: number): boolean {
  return elapsedMs >= SHUTTER_TOTAL_MS;
}

const normalizedHex = (color: string): string => (color.startsWith("#") ? color : `#${color}`);

/** The theme backdrop colours and burst accents the shutter paints with. */
export function transitionPalette(theme: string): ShutterPalette {
  const id = resolveLogoTheme(theme);
  const [top, bottom, glow, rawPattern] = BACKGROUNDS[id] ?? BACKGROUNDS.golden;
  const preset = FX[id] ?? FX.golden;
  const pattern: RevealPattern =
    rawPattern === "grid" || rawPattern === "scan" || rawPattern === "glitch" ? rawPattern : "default";
  return {
    id,
    top,
    bottom,
    glow,
    pattern,
    burst: (preset.burst.length > 0 ? preset.burst : FX.golden.burst).map(normalizedHex),
  };
}
