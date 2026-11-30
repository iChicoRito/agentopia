import { describe, expect, it } from "vitest";
import { DEFAULT_BACKGROUND, MOTIONS, PATTERNS, readBackground, tileRgba, TINTS } from "./backgrounds";

/** Relative luminance (WCAG) of a #rrggbb colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("backgrounds", () => {
  it("offers twenty-five patterns, each with its own id and name", () => {
    expect(PATTERNS.length).toBeGreaterThanOrEqual(25);
    expect(new Set(PATTERNS.map((p) => p.id)).size).toBe(PATTERNS.length);
    expect(new Set(PATTERNS.map((p) => p.label)).size).toBe(PATTERNS.length);
  });

  it("draws every frame of every pattern as a full tile of the four colour indexes, more than one of them", () => {
    for (const p of PATTERNS) {
      for (let f = 0; f < p.frames; f++) {
        const px = p.paint(f);
        expect(px, `${p.id} frame ${f}`).toHaveLength(p.w * p.h);
        expect(px.every((c) => c <= 3), `${p.id} uses only the tint's colours`).toBe(true);
        expect(new Set(px).size, `${p.id} shows a pattern`).toBeGreaterThan(1);
      }
    }
  });

  it("makes every pattern look different from every other", () => {
    const looks = PATTERNS.map((p) => `${p.w}x${p.h}:${p.paint(0).join("")}`);
    expect(new Set(looks).size).toBe(PATTERNS.length);
  });

  it("animates every pattern: it moves, or its frames change", () => {
    for (const p of PATTERNS) {
      const moves = p.drift[0] !== 0 || p.drift[1] !== 0;
      const frames = new Set(Array.from({ length: p.frames }, (_, f) => p.paint(f).join("")));
      expect(moves || frames.size > 1, p.id).toBe(true);
      if (p.frames > 1) expect(frames.size, `${p.id} frames differ`).toBe(p.frames);
    }
  });

  it("draws the same pixels every time", () => {
    for (const p of PATTERNS) expect(p.paint(0).join(""), p.id).toBe(p.paint(0).join(""));
  });

  it("offers many colours, black among them", () => {
    expect(TINTS.length).toBeGreaterThanOrEqual(14);
    expect(new Set(TINTS.map((t) => t.id)).size).toBe(TINTS.length);
    const black = TINTS.find((t) => t.id === "black");
    expect(black, "a black tint").toBeDefined();
    expect(luminance(black!.colors[0]), "its ground is near black").toBeLessThan(0.005);
    expect(new Set(TINTS.map((t) => t.colors[0])).size, "every tint has its own ground").toBe(TINTS.length);
  });

  it("keeps every tint dark and quiet, with an accent that still shows", () => {
    for (const t of TINTS) {
      expect(t.colors.every((c) => /^#[0-9a-f]{6}$/.test(c)), t.id).toBe(true);
      const [ground, , line, accent] = t.colors;
      expect(luminance(ground), `${t.id} ground is dark`).toBeLessThan(0.05);
      expect(contrast(line, ground), `${t.id} lines stay subtle`).toBeLessThan(1.8);
      expect(contrast(accent, ground), `${t.id} accent shows`).toBeGreaterThan(1.8);
    }
  });

  it("paints a tile in its tint's colours", () => {
    const p = PATTERNS[0];
    const rgba = tileRgba(p, TINTS[0], 0);
    expect(rgba).toHaveLength(p.w * p.h * 4);
    const ground = [1, 3, 5].map((i) => parseInt(TINTS[0].colors[p.paint(0)[0]].slice(i, i + 2), 16));
    expect([...rgba.slice(0, 4)]).toEqual([...ground, 255]);
  });

  it("reads a saved background leniently: unknown values fall back instead of failing", () => {
    expect(readBackground("stars", "ember", "normal")).toEqual({ pattern: "stars", tint: "ember", motion: "normal" });
    expect(readBackground("stars", "neon", "warp")).toEqual({ pattern: "stars", tint: DEFAULT_BACKGROUND.tint, motion: DEFAULT_BACKGROUND.motion });
    expect(readBackground("lava", "ember", "slow"), "a newer app's pattern is the plain backdrop").toBeUndefined();
    expect(readBackground("none", "ember", "slow")).toBeUndefined();
    expect(readBackground(undefined, undefined, undefined)).toBeUndefined();
    expect(MOTIONS.map((m) => m.id)).toEqual(["still", "slow", "normal"]);
  });
});
