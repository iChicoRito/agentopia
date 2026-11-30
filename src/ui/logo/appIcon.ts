import { createLogoCanvas, LOGO, paintBackground, resolveLogoTheme } from "./logoCore";

/** The applied icon: the single "A" on the theme gradient, in a rounded square with transparent corners. */
export const APP_ICON_SIZE = 256;

/** Padding around the glyph, as a fraction of the icon side; 14% leaves the A at a whole-pixel 4x. */
const PADDING = 0.14;
/** Corner radius of the rounded square, as a fraction of the icon side. */
const RADIUS = 0.18;

export interface AppIconFit {
  size: number;
  /** Icon pixels per glyph pixel, a whole number so the art stays crisp. */
  scale: number;
  /** Glyph top-left in the icon. */
  x: number;
  y: number;
  /** Corner radius in icon pixels. */
  radius: number;
}

/** The whole-pixel glyph fit of the icon at a pixel size (256 in the applied icon). */
export function appIconFit(size: number = APP_ICON_SIZE): AppIconFit {
  const px = Math.max(1, Math.round(size));
  const pad = Math.round(px * PADDING);
  const k = Math.min((px - 2 * pad) / LOGO.solo.w, (px - 2 * pad) / LOGO.solo.h);
  const scale = Math.max(1, Math.floor(k));
  return {
    size: px,
    scale,
    x: Math.round((px - LOGO.solo.w * scale) / 2),
    y: Math.round((px - LOGO.solo.h * scale) / 2),
    radius: Math.round(px * RADIUS),
  };
}

function clipRoundedSquare(ctx: CanvasRenderingContext2D, size: number, radius: number) {
  const r = Math.min(radius, size / 2);
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(size, 0, size, size, r);
  ctx.arcTo(size, size, 0, size, r);
  ctx.arcTo(0, size, 0, 0, r);
  ctx.arcTo(0, 0, size, 0, r);
  ctx.closePath();
  ctx.clip();
}

function iconCanvas(theme: string): HTMLCanvasElement {
  const fit = appIconFit(APP_ICON_SIZE);
  const out = document.createElement("canvas");
  out.width = fit.size;
  out.height = fit.size;
  const ctx = out.getContext("2d")!;
  clipRoundedSquare(ctx, fit.size, fit.radius);
  paintBackground(ctx, theme, fit.size, fit.size);
  // A field of the glyph plus its minimum margin; only the glyph pixels are copied out.
  const mark = createLogoCanvas({
    theme,
    mode: "A",
    bounce: false,
    shine: false,
    particles: false,
    width: LOGO.solo.w + 8,
    height: LOGO.solo.h + 8,
  });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    mark.canvas,
    mark.marginX,
    mark.marginY,
    mark.glyphWidth,
    mark.glyphHeight,
    fit.x,
    fit.y,
    mark.glyphWidth * fit.scale,
    mark.glyphHeight * fit.scale,
  );
  return out;
}

const cache = new Map<string, Promise<Uint8Array>>();

/** PNG bytes of the applied app icon: static, no particles, rounded corners. Cached per theme and size. */
export function renderAppIconPNG(theme: string, size: number = APP_ICON_SIZE): Promise<Uint8Array> {
  const id = resolveLogoTheme(theme);
  const px = Math.max(1, Math.round(size));
  const key = `${id}|${px}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const render = compose(id, px);
  cache.set(key, render);
  render.catch(() => cache.delete(key));
  return render;
}

async function compose(theme: string, size: number): Promise<Uint8Array> {
  const base = iconCanvas(theme);
  const out = document.createElement("canvas");
  out.width = size;
  out.height = size;
  const ctx = out.getContext("2d")!;
  // Small previews show what Windows makes of the 256 icon: one smooth high-quality downscale.
  ctx.imageSmoothingEnabled = size < APP_ICON_SIZE;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(base, 0, 0, size, size);
  const blob = await new Promise<Blob>((res, rej) =>
    out.toBlob((b) => (b ? res(b) : rej(new Error("PNG encode failed"))), "image/png"),
  );
  return new Uint8Array(await blob.arrayBuffer());
}
