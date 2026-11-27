import { describe, expect, it } from "vitest";
import { Grid } from "./grid.ts";
import { PALETTE, TRANSPARENT } from "./palette.ts";

describe("Grid", () => {
  it("outline only paints the border", () => {
    const g = new Grid(7, 7);
    g.rect(2, 2, 3, 3, 1);
    g.outline(() => 0);
    let inner = 0;
    let border = 0;
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < 7; x++) {
        if (g.get(x, y) === 1) inner++;
        if (g.get(x, y) === 0) border++;
      }
    expect(inner).toBe(9);
    expect(border).toBe(12);
    expect(g.get(1, 1)).toBe(TRANSPARENT);
    expect(g.get(5, 5)).toBe(TRANSPARENT);
  });

  it("set rejects off-palette index", () => {
    const g = new Grid(2, 2);
    expect(() => g.set(0, 0, PALETTE.length)).toThrow();
    expect(() => g.set(0, 0, -2)).toThrow();
  });

  it("toRgba maps palette colors and keeps transparent pixels clear", () => {
    const g = new Grid(2, 1);
    g.set(0, 0, 0);
    const hex = PALETTE[0];
    const rgba = g.toRgba();
    expect([...rgba.slice(0, 4)]).toEqual([parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 255]);
    expect([...rgba.slice(4)]).toEqual([0, 0, 0, 0]);
  });

  it("scale repeats pixels", () => {
    const g = new Grid(1, 1);
    g.set(0, 0, 1);
    const s = g.scale(3);
    expect(s.width).toBe(3);
    expect(s.get(2, 2)).toBe(1);
  });
});
