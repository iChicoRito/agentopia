/** The title screen's version label as pixels: the START button's 5x7 font, laid out one pixel at a time. */
import { FONT } from "./logo/buttonCore";

/** The font's cell, the blank column between glyphs, and one pixel of room for the label's outline. */
export const VERSION_TEXT = { glyphW: 5, glyphH: 7, gap: 1, pad: 1 } as const;

/** One pixel of the label, in the label's own pixels (1 = one art pixel). */
export interface VersionPixel {
  x: number;
  y: number;
}

/** The label's bitmap: its size includes the outline's one-pixel margin. */
export interface VersionBitmap {
  w: number;
  h: number;
  pixels: readonly VersionPixel[];
}

/** A character the font does not know draws as "?", the same fallback the START button uses. */
const MISSING = "?";

/**
 * `v0.1.2` as whole pixels. One pixel per glyph pixel and one blank pixel between glyphs, so the badge is the
 * same pixel art as the START button. `w` and `h` leave one pixel on each side for the outline.
 */
export function versionPixels(label: string): VersionBitmap {
  const chars = [...label];
  const advance = VERSION_TEXT.glyphW + VERSION_TEXT.gap;
  const w = chars.length * advance - VERSION_TEXT.gap + VERSION_TEXT.pad * 2;
  const h = VERSION_TEXT.glyphH + VERSION_TEXT.pad * 2;
  const pixels: VersionPixel[] = [];
  chars.forEach((ch, i) => {
    const glyph = FONT[ch] ?? FONT[MISSING];
    const left = VERSION_TEXT.pad + i * advance;
    for (let y = 0; y < VERSION_TEXT.glyphH; y++) {
      for (let x = 0; x < VERSION_TEXT.glyphW; x++) {
        if (glyph[y * VERSION_TEXT.glyphW + x] === "#") pixels.push({ x: left + x, y: VERSION_TEXT.pad + y });
      }
    }
  });
  return { w, h, pixels };
}
