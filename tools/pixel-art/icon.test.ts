import { describe, expect, it } from "vitest";
import { LOGO } from "../../src/ui/logo/logoCore.ts";
import { appIco, appIcon, ICO_SIZES, type IconImage } from "./icon.ts";

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const be32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

const ALPH = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const golden = LOGO.themes.golden.map((hex) => {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
});
const rgbKey = (c: readonly number[]) => `${c[0]},${c[1]},${c[2]}`;
const used = new Set<string>();
let cells = 0;
for (const row of LOGO.solo.rows) {
  for (const ch of row) {
    if (ch === ".") continue;
    cells++;
    used.add(rgbKey(golden[ALPH.indexOf(ch)]));
  }
}

function pixel(img: IconImage, x: number, y: number): [number, number, number, number] {
  const o = (y * img.width + x) * 4;
  return [img.rgba[o], img.rgba[o + 1], img.rgba[o + 2], img.rgba[o + 3]];
}

describe("app icon", () => {
  it("ico lists 16, 24, 32, 48, 64 and 256 px PNG entries", () => {
    const ico = appIco();
    expect([u16(ico, 0), u16(ico, 2)]).toEqual([0, 1]); // reserved, type icon
    const count = u16(ico, 4);
    const sizes: number[] = [];
    for (let i = 0; i < count; i++) {
      const entry = 6 + i * 16;
      const size = ico[entry] || 256; // 0 means 256
      sizes.push(size);
      expect(ico[entry + 1] || 256).toBe(size);
      const png = ico.subarray(u32(ico, entry + 12), u32(ico, entry + 12) + u32(ico, entry + 8));
      expect([...png.subarray(0, 8)], `entry ${size}`).toEqual(PNG_SIGNATURE);
      expect([be32(png, 16), be32(png, 20)], `IHDR of ${size}`).toEqual([size, size]);
    }
    expect(sizes).toEqual([16, 24, 32, 48, 64, 256]);
  });

  it("the 256 px master is the golden A, on the golden palette, centred", () => {
    const icon = appIcon(256);
    expect([icon.width, icon.height]).toEqual([256, 256]);
    for (const [x, y] of [[0, 0], [255, 0], [0, 255], [255, 255]]) expect(pixel(icon, x, y)[3]).toBe(0);

    let [x0, y0, x1, y1] = [256, 256, -1, -1];
    let glyph = 0;
    const found = new Set<string>();
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const p = pixel(icon, x, y);
        const key = rgbKey(p);
        if (p[3] !== 255 || !used.has(key)) continue;
        glyph++;
        found.add(key);
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      }
    }
    // The glyph sits at a whole-pixel scale of 4, centred; no background pixel matches a golden palette colour.
    expect([...found].sort()).toEqual([...used].sort());
    expect(glyph).toBe(cells * 16);
    expect([x0, y0, x1, y1]).toEqual([52, 42, 203, 213]);
    expect(Math.abs((x0 + x1 + 1) / 2 - 128)).toBeLessThanOrEqual(1);
    expect(Math.abs((y0 + y1 + 1) / 2 - 128)).toBeLessThanOrEqual(1);
  });

  it("every icon size is square, transparent at the corners, with the A in the middle", () => {
    for (const size of [...ICO_SIZES, 30, 50, 128, 512]) {
      const icon = appIcon(size);
      expect([icon.width, icon.height], `size ${size}`).toEqual([size, size]);
      expect(pixel(icon, 0, 0)[3], `corner of ${size}`).toBeLessThan(64);
      expect(pixel(icon, size - 1, 0)[3], `corner of ${size}`).toBeLessThan(64);
      expect(pixel(icon, 0, size - 1)[3], `corner of ${size}`).toBeLessThan(64);
      expect(pixel(icon, size - 1, size - 1)[3], `corner of ${size}`).toBeLessThan(64);
      expect(pixel(icon, size >> 1, size >> 1)[3], `centre of ${size}`).toBe(255);

      // Bright gold pixels only: the glyph stands well above the dark gradient and its glow.
      let [x0, y0, x1, y1] = [size, size, -1, -1];
      let bright = 0;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const [r, g, b, a] = pixel(icon, x, y);
          if (a < 200 || 0.2126 * r + 0.7152 * g + 0.0722 * b <= 100) continue;
          bright++;
          [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
        }
      }
      expect(bright, `A visible at ${size}`).toBeGreaterThan(10);
      if (size <= 128) {
        expect(Math.abs((x0 + x1 + 1) / 2 - size / 2), `A horizontal at ${size}`).toBeLessThanOrEqual(2);
        expect(Math.abs((y0 + y1 + 1) / 2 - size / 2), `A vertical at ${size}`).toBeLessThanOrEqual(2);
      }
    }
  });
});
