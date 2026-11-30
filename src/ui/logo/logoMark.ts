import { createLogoCanvas, LOGO, paintBackground, resolveLogoTheme } from "./logoCore";

/** Padding around the glyph, as a fraction of the smaller thumbnail side, in device pixels (at least 1). */
const PAD = 0.06;

export interface LogoMarkFit {
  /** Output canvas size in device pixels. */
  width: number;
  height: number;
  /** Device pixels per logo pixel: a whole number of 1 or more when the box is big enough. */
  scale: number;
  /** Glyph top-left in the output, device pixels. */
  x: number;
  y: number;
  /** True only when the box is too small for a whole-pixel scale: the glyph is fitted smoothly. */
  smooth: boolean;
}

/** The crisp fit of the single "A" in a cssWidth x cssHeight box at a device pixel ratio. */
export function logoMarkFit(cssWidth: number, cssHeight: number, dpr: number): LogoMarkFit {
  const width = Math.max(1, Math.round(cssWidth * dpr));
  const height = Math.max(1, Math.round(cssHeight * dpr));
  const gw = LOGO.solo.w, gh = LOGO.solo.h;
  const pad = Math.max(1, Math.round(Math.min(width, height) * PAD));
  const k = Math.min((width - 2 * pad) / gw, (height - 2 * pad) / gh);
  if (k >= 1) {
    const scale = Math.floor(k);
    return { width, height, scale, x: Math.round((width - gw * scale) / 2), y: Math.round((height - gh * scale) / 2), smooth: false };
  }
  // Tiny box: no whole-pixel scale fits (small row icons), so the glyph shrinks continuously.
  const scale = Math.max(0.05, k);
  return { width, height, scale, x: Math.round((width - gw * scale) / 2), y: Math.round((height - gh * scale) / 2), smooth: true };
}

const cache = new Map<string, string>();

/**
 * A PNG data URL of the single "A" in a theme, centred on the theme's gradient, for theme-list
 * thumbnails. Whole-pixel crisp at the device scale; cached per theme, size and dpr.
 */
export function logoMarkURL(theme: string, cssWidth: number, cssHeight: number): string {
  const id = resolveLogoTheme(theme);
  const dpr = window.devicePixelRatio || 1;
  const fit = logoMarkFit(cssWidth, cssHeight, dpr);
  const key = `${id}|${fit.width}x${fit.height}@${dpr}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const out = document.createElement("canvas");
  out.width = fit.width; out.height = fit.height;
  const ctx = out.getContext("2d")!;
  paintBackground(ctx, id, fit.width, fit.height);
  const mark = createLogoCanvas({ theme: id, mode: "A", bounce: false, shine: false, particles: false });
  const gw = mark.glyphWidth, gh = mark.glyphHeight;
  ctx.imageSmoothingEnabled = !fit.smooth;
  ctx.drawImage(mark.canvas, mark.marginX, mark.marginY, gw, gh, fit.x, fit.y, gw * fit.scale, gh * fit.scale);
  const url = out.toDataURL("image/png");
  cache.set(key, url);
  return url;
}
