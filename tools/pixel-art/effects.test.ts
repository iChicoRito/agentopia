import { describe, expect, it } from "vitest";
import { effectFrames, POP, popFrames, SMOKE, smokeFrames } from "./effects.ts";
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

  it("has a darker twin for removal: the same puff in the grey metal ramp", () => {
    const dark = smokeFrames(true);
    const grey = new Set([C.metal.light, C.metal.base, C.metal.shadow, C.metal.outline]);
    expect(dark.tags[0].name).toBe("darkSmoke");
    dark.frames.forEach((f, i) => {
      expect([...f.grid.px].every((c) => c === TRANSPARENT || grey.has(c)), f.name).toBe(true);
      expect(drawn(f.grid.px), "same shape as the light smoke").toBe(drawn(frames[i].grid.px));
    });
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

describe("pop (removal)", () => {
  const { frames, tags } = popFrames();
  const all = effectFrames();

  it("bursts, then scatters to almost nothing, inside its box", () => {
    expect(tags[0].name).toBe("pop");
    const sizes = frames.map((f) => drawn(f.grid.px));
    expect(sizes.every((n) => n > 0)).toBe(true);
    expect(sizes[sizes.length - 1]).toBeLessThan(Math.max(...sizes) / 2);
    for (const f of frames) for (let i = 0; i < POP.w; i++) expect([f.grid.get(i, 0), f.grid.get(0, i), f.grid.get(i, POP.h - 1), f.grid.get(POP.w - 1, i)].every((c) => c === TRANSPARENT), f.name).toBe(true);
  });

  it("shows the POP! text while it bursts, and not on the last frame", () => {
    const text = (f: (typeof frames)[number]) => [...f.grid.px].filter((c) => c === C.spark.light || c === C.spark.base).length;
    expect(text(frames[3]), "text and sparks in the middle of the burst").toBeGreaterThan(text(frames[frames.length - 1]) + 20);
  });

  it("shares one sheet with the smoke, each tag on its own frames", () => {
    expect(all.tags.map((t) => [t.name, t.from, t.to])).toEqual([
      ["smoke", 0, 5],
      ["pop", 6, 6 + frames.length - 1],
      ["sparks", 6 + frames.length, 5 + 2 * frames.length],
      ["darkSmoke", 6 + 2 * frames.length, 11 + 2 * frames.length],
    ]);
    // The placement sparks are the pop without its text: the same frames wherever the text is not.
    const sparks = popFrames(false).frames;
    expect(sparks[0].grid.px).toEqual(frames[0].grid.px);
  });
});
