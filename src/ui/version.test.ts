import { describe, expect, it } from "vitest";
import { FONT } from "./logo/buttonCore";
import { APP_VERSION } from "./version";
import { VERSION_TEXT, versionPixels } from "./versionText";

describe("the title screen version label", () => {
  it("has a glyph for every character of the version", () => {
    for (const ch of `v${APP_VERSION}`) expect(FONT[ch], ch).toBeDefined();
  });

  it("lays the label out as whole pixels with a one-pixel outline margin", () => {
    const label = `v${APP_VERSION}`;
    const bitmap = versionPixels(label);
    expect(bitmap.w).toBe(label.length * (VERSION_TEXT.glyphW + VERSION_TEXT.gap) - VERSION_TEXT.gap + VERSION_TEXT.pad * 2);
    expect(bitmap.h).toBe(VERSION_TEXT.glyphH + VERSION_TEXT.pad * 2);
    expect(bitmap.pixels.length).toBeGreaterThan(0);
    for (const { x, y } of bitmap.pixels) {
      expect(x).toBeGreaterThanOrEqual(VERSION_TEXT.pad);
      expect(x).toBeLessThan(bitmap.w - VERSION_TEXT.pad);
      expect(y).toBeGreaterThanOrEqual(VERSION_TEXT.pad);
      expect(y).toBeLessThan(bitmap.h - VERSION_TEXT.pad);
    }
  });

  it("keeps every font glyph a 5x7 cell", () => {
    for (const [ch, glyph] of Object.entries(FONT)) {
      expect(glyph, ch).toHaveLength(VERSION_TEXT.glyphW * VERSION_TEXT.glyphH);
      expect(glyph, ch).toMatch(/^[.#]+$/);
    }
  });

  it("draws a character the font does not know as a question mark", () => {
    expect(versionPixels("@")).toEqual(versionPixels("?"));
  });
});
