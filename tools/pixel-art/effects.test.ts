import { describe, expect, it } from "vitest";
import { SMOKE, smokeFrames } from "./effects.ts";
import { C, TRANSPARENT } from "./palette.ts";

const drawn = (px: Int16Array) => px.filter((c) => c !== TRANSPARENT).length;

describe("smoke puff (prompt-10)", () => {
  const { frames, tags } = smokeFrames();

  it("is one short tag of same-size frames", () => {
    expect(tags).toEqual([{ name: "smoke", from: 0, to: frames.length - 1, direction: "forward" }]);
    expect(frames.length).toBeGreaterThanOrEqual(5);
    for (const f of frames) expect([f.grid.width, f.grid.height, f.ms]).toEqual([SMOKE.w, SMOKE.h, SMOKE.ms]);
    expect(frames.length * SMOKE.ms, "brief: under half a second or so").toBeLessThanOrEqual(600);
  });

  it("swells, then thins out to almost nothing", () => {
    const sizes = frames.map((f) => drawn(f.grid.px));
    const peak = sizes.indexOf(Math.max(...sizes));
    expect(sizes.every((n) => n > 0), "every frame shows smoke").toBe(true);
    expect(peak, "it grows first").toBeGreaterThan(0);
    expect(sizes[sizes.length - 1], "it ends small").toBeLessThan(sizes[peak] / 3);
  });

  it("uses only the paper ramp, outline included, as the style guide asks", () => {
    const ramp = new Set([C.paper.light, C.paper.base, C.paper.shadow, C.paper.outline]);
    for (const f of frames) for (const c of f.grid.px) if (c !== TRANSPARENT) expect(ramp.has(c), f.name).toBe(true);
    expect(frames.some((f) => f.grid.px.includes(C.paper.outline)), "outlined").toBe(true);
  });

  it("keeps every frame inside its box, so no edge is cut off", () => {
    for (const f of frames) {
      for (let x = 0; x < SMOKE.w; x++) expect(f.grid.get(x, 0), `${f.name} top row`).toBe(TRANSPARENT);
      for (let y = 0; y < SMOKE.h; y++) {
        expect(f.grid.get(0, y), `${f.name} left column`).toBe(TRANSPARENT);
        expect(f.grid.get(SMOKE.w - 1, y), `${f.name} right column`).toBe(TRANSPARENT);
      }
    }
  });
});
