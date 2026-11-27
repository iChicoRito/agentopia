import { describe, expect, it } from "vitest";
import { ROBOT } from "./character-robot.ts";
import { characterGrid } from "./characters.ts";
import { Grid } from "./grid.ts";
import { appIco, appIcon, ICO_SIZES } from "./icon.ts";
import { AGENT_RAMPS, B, PALETTE, TRANSPARENT } from "./palette.ts";

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const be32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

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

  it("uses the front-facing robot sprite with a white body at 32 px", () => {
    const expected = new Grid(32, 32);
    expected.blit(characterGrid(ROBOT, "sw"), -1, -5);
    const orange = AGENT_RAMPS[0];
    const white = expected.px.map((c) =>
      c >= orange.light && c <= orange.outline ? c - orange.light + B.belly.light : c,
    );
    expect(appIcon(32).px).toEqual(white);
  });

  it("every icon is square, on palette, with the robot centered", () => {
    for (const size of [...ICO_SIZES, 128, 512]) {
      const g = appIcon(size);
      expect([g.width, g.height]).toEqual([size, size]);
      let [x0, y0, x1, y1] = [size, size, -1, -1];
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const c = g.get(x, y);
          expect(c === TRANSPARENT || (c >= 0 && c < PALETTE.length)).toBe(true);
          if (c === TRANSPARENT) continue;
          [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
        }
      expect(x1, `size ${size} draws nothing`).toBeGreaterThan(x0);
      expect(Math.abs(x0 + x1 + 1 - size), `size ${size} horizontal`).toBeLessThanOrEqual(1);
      expect(Math.abs(y0 + y1 + 1 - size), `size ${size} vertical`).toBeLessThanOrEqual(1);
    }
  });
});
