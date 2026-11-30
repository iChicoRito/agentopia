// The default app icon: the golden "A" of the Agentopia wordmark, drawn with the same composition as the runtime
// icon renderer in src/ui/logo/appIcon.ts (ADR-0023).
import { BACKGROUNDS, LOGO } from "../../src/ui/logo/logoCore.ts";
import { encodePng } from "./png.ts";

/** Sizes inside icon.ico (Windows picks one per DPI; 16 is the tray at 100 %). */
export const ICO_SIZES = [16, 24, 32, 48, 64, 256] as const;

/** A computed RGBA image; unlike Grid its colors include gradients, so they are not palette indices. */
export interface IconImage {
  width: number;
  height: number;
  rgba: Uint8Array;
}

/** Same padding and corner radius as the runtime icon (src/ui/logo/appIcon.ts). */
const PADDING = 0.14;
const RADIUS = 0.18;
/** The whole-pixel master the smaller sizes are downscaled from. */
const MASTER = 256;

type Rgb = readonly [number, number, number];
const ALPH = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

const hexRgb = (hex: string): Rgb => {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};

/** Every non-transparent cell of the single "A", in the golden palette. */
function glyphCells(): { x: number; y: number; rgb: Rgb }[] {
  const cells: { x: number; y: number; rgb: Rgb }[] = [];
  LOGO.solo.rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch !== ".") cells.push({ x, y, rgb: hexRgb(LOGO.themes.golden[ALPH.indexOf(ch)]) });
    });
  });
  return cells;
}

const GLYPH = glyphCells();

/** 4x4-supersampled coverage of the rounded square, so the corners match the canvas clip's antialiasing. */
function roundedCoverage(cx: number, cy: number, size: number, radius: number): number {
  let inside = 0;
  for (let sy = 0; sy < 4; sy++) {
    for (let sx = 0; sx < 4; sx++) {
      const x = cx - 0.5 + (sx + 0.5) / 4;
      const y = cy - 0.5 + (sy + 0.5) / 4;
      if (x < 0 || y < 0 || x > size || y > size) continue;
      const dx = x < radius ? radius - x : x > size - radius ? x - (size - radius) : 0;
      const dy = y < radius ? radius - y : y > size - radius ? y - (size - radius) : 0;
      if (dx * dx + dy * dy <= radius * radius) inside++;
    }
  }
  return inside / 16;
}

/**
 * The icon at its natural size: the golden theme's gradient (linear, radial glow and vignette, the maths of
 * paintBackground) inside a rounded square, then the "A" at a whole-pixel scale.
 */
function renderMaster(size: number): IconImage {
  const px = Math.max(1, Math.round(size));
  const pad = Math.round(px * PADDING);
  const k = Math.min((px - 2 * pad) / LOGO.solo.w, (px - 2 * pad) / LOGO.solo.h);
  const scale = Math.max(1, Math.floor(k));
  const glyphX = Math.round((px - LOGO.solo.w * scale) / 2);
  const glyphY = Math.round((px - LOGO.solo.h * scale) / 2);
  const radius = Math.min(Math.round(px * RADIUS), px / 2);
  const top = hexRgb(BACKGROUNDS.golden[0]), bottom = hexRgb(BACKGROUNDS.golden[1]), glow = hexRgb(BACKGROUNDS.golden[2]);
  const rgba = new Uint8Array(px * px * 4);
  for (let y = 0; y < px; y++) {
    for (let x = 0; x < px; x++) {
      const cover = roundedCoverage(x + 0.5, y + 0.5, px, radius);
      if (cover === 0) continue;
      const t = (y + 0.5) / px;
      let r = top[0] + (bottom[0] - top[0]) * t;
      let g = top[1] + (bottom[1] - top[1]) * t;
      let b = top[2] + (bottom[2] - top[2]) * t;
      const glowT = Math.min(1, Math.hypot(x + 0.5 - px / 2, y + 0.5 - px * 0.48) / (px * 0.55));
      const glowA = (0x8c / 255) * (1 - glowT);
      r = r * (1 - glowA) + glow[0] * glowA;
      g = g * (1 - glowA) + glow[1] * glowA;
      b = b * (1 - glowA) + glow[2] * glowA;
      const vigT = Math.min(1, Math.max(0, (Math.hypot(x + 0.5 - px / 2, y + 0.5 - px / 2) - px * 0.35) / (px * 0.4)));
      const vig = 1 - 0.28 * vigT;
      const o = (y * px + x) * 4;
      rgba[o] = Math.round(r * vig);
      rgba[o + 1] = Math.round(g * vig);
      rgba[o + 2] = Math.round(b * vig);
      rgba[o + 3] = Math.round(cover * 255);
    }
  }
  for (const cell of GLYPH) {
    for (let dy = 0; dy < scale; dy++) {
      for (let dx = 0; dx < scale; dx++) {
        const o = ((glyphY + cell.y * scale + dy) * px + glyphX + cell.x * scale + dx) * 4;
        rgba[o] = cell.rgb[0];
        rgba[o + 1] = cell.rgb[1];
        rgba[o + 2] = cell.rgb[2];
        rgba[o + 3] = 255;
      }
    }
  }
  return { width: px, height: px, rgba };
}

/** Fractional-area box downscale in premultiplied sRGB, so the rounded-corner alpha stays clean. */
function downscale(src: IconImage, size: number): IconImage {
  const step = src.width / size;
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const x0 = x * step;
      const x1 = x0 + step;
      const y0 = y * step;
      const y1 = y0 + step;
      let wr = 0, wg = 0, wb = 0, wa = 0, wsum = 0;
      for (let sy = Math.floor(y0); sy < Math.ceil(y1); sy++) {
        const fy = Math.min(y1, sy + 1) - Math.max(y0, sy);
        for (let sx = Math.floor(x0); sx < Math.ceil(x1); sx++) {
          const fx = Math.min(x1, sx + 1) - Math.max(x0, sx);
          const w = fx * fy;
          const o = (sy * src.width + sx) * 4;
          const a = src.rgba[o + 3] / 255;
          wr += w * src.rgba[o] * a;
          wg += w * src.rgba[o + 1] * a;
          wb += w * src.rgba[o + 2] * a;
          wa += w * a;
          wsum += w;
        }
      }
      if (wa === 0) continue;
      const o = (y * size + x) * 4;
      rgba[o] = Math.round(wr / wa);
      rgba[o + 1] = Math.round(wg / wa);
      rgba[o + 2] = Math.round(wb / wa);
      rgba[o + 3] = Math.round((wa / wsum) * 255);
    }
  }
  return { width: size, height: size, rgba };
}

/** Light 3x3 unsharp on opaque pixels: small entries lose the A's edge contrast without it. */
function sharpen(img: IconImage, amount = 0.4): void {
  const { width: w, height: h, rgba } = img;
  const src = rgba.slice();
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (rgba[o + 3] < 250) continue;
      let sr = 0, sg = 0, sb = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const p = (Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))) * 4;
          sr += src[p];
          sg += src[p + 1];
          sb += src[p + 2];
        }
      }
      rgba[o] = clamp(src[o] + (src[o] - sr / 9) * amount);
      rgba[o + 1] = clamp(src[o + 1] + (src[o + 1] - sg / 9) * amount);
      rgba[o + 2] = clamp(src[o + 2] + (src[o + 2] - sb / 9) * amount);
    }
  }
}

/** The golden-A icon at a pixel size. Below the 256 px master it is a downscale; above it, drawn at that size. */
export function appIcon(size: number): IconImage {
  const px = Math.max(1, Math.round(size));
  if (px >= MASTER) return renderMaster(px);
  const small = downscale(renderMaster(MASTER), px);
  sharpen(small);
  return small;
}

/** An .ico file whose entries are PNG images (supported since Windows Vista). */
export function encodeIco(images: { size: number; png: Uint8Array }[]): Uint8Array {
  const head = 6 + images.length * 16;
  const out = new Uint8Array(head + images.reduce((n, i) => n + i.png.length, 0));
  const v = new DataView(out.buffer);
  v.setUint16(2, 1, true); // type: icon
  v.setUint16(4, images.length, true);
  let offset = head;
  images.forEach(({ size, png }, i) => {
    const e = 6 + i * 16;
    out[e] = out[e + 1] = size >= 256 ? 0 : size; // 0 means 256
    v.setUint16(e + 4, 1, true); // color planes
    v.setUint16(e + 6, 32, true); // bits per pixel
    v.setUint32(e + 8, png.length, true);
    v.setUint32(e + 12, offset, true);
    out.set(png, offset);
    offset += png.length;
  });
  return out;
}

export function appIco(): Uint8Array {
  return encodeIco(
    ICO_SIZES.map((size) => {
      const img = appIcon(size);
      return { size, png: encodePng(img.width, img.height, img.rgba) };
    }),
  );
}
