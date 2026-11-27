import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { expect, it } from "vitest";
import type { AsepriteJson } from "./aseprite.ts";
import { ANIMS } from "./mascot.ts";

it("exports all 12 reference robots with eight facings, timed tags, and distinct poses", () => {
  const names = ["orange", "antenna", "cat", "sprout", "headphones", "hard-hat", "glasses", "wizard", "astronaut", "bow-tie", "goggles", "terminal"];
  const dirs = ["s", "se", "e", "ne", "n", "nw", "w", "sw"];
  for (const name of names) {
    const base = new URL(`../../src/assets/sprites/reference-robots/${name}`, import.meta.url).href;
    const json = JSON.parse(new TextDecoder().decode(readFileSync(new URL(base + ".json")))) as AsepriteJson;
    const png = readFileSync(new URL(base + ".png"));
    expect(json.meta).toMatchObject({ image: `${name}.png`, pivot: { x: 15, y: 28 }, legRows: 2, hover: 0 });
    expect(json.meta.frameTags).toHaveLength(168);
    const { w, h } = json.meta.size;
    const header = new DataView(png.buffer, png.byteOffset, png.byteLength);
    expect([header.getUint32(16), header.getUint32(20)]).toEqual([w, h]);
    // The shared PNG exporter writes IHDR followed by one unfiltered IDAT.
    const raw = inflateSync(png.subarray(41, 41 + header.getUint32(33)));
    const stride = w * 4 + 1;
    const frames = Object.values(json.frames);
    const pixels = (frame: typeof frames[number]["frame"]) => {
      const start = frame.y * stride + 1 + frame.x * 4;
      return Array.from({ length: frame.h }, (_, y) => raw.slice(start + y * stride, start + y * stride + frame.w * 4));
    };
    for (const dir of dirs) {
      for (const anim of ANIMS) {
        const tag = json.meta.frameTags.find((t) => t.name === `${anim.name}_${dir}`)!;
        const sequence = frames.slice(tag.from, tag.to + 1);
        expect(sequence.map((f) => f.duration)).toEqual(anim.poses.map(() => anim.ms));
        for (const { frame } of sequence) {
          expect([frame.w, frame.h]).toEqual([32, 32]);
          expect(frame.x + frame.w).toBeLessThanOrEqual(w);
          expect(frame.y + frame.h).toBeLessThanOrEqual(h);
        }
      }
      const idle = json.meta.frameTags.find((t) => t.name === `idle_${dir}`)!;
      const stand = pixels(frames[idle.from].frame);
      expect(stand[27].some((v, i) => i % 4 === 3 && v === 255)).toBe(true);
      expect(stand[28].every((v) => v === 0)).toBe(true);
      const walk = json.meta.frameTags.find((t) => t.name === `walk_${dir}`)!;
      const step = pixels(frames[walk.from].frame);
      expect(step, `${name} ${dir} lifts a foot`).not.toEqual(stand);
      expect(pixels(frames[walk.from + 2].frame), `${name} ${dir} alternates feet`).not.toEqual(step);
      const resting = json.meta.frameTags.find((t) => t.name === `resting_${dir}`)!;
      expect(pixels(frames[resting.from].frame), `${name} ${dir} moves while resting`)
        .not.toEqual(pixels(frames[resting.to].frame));
    }
  }
});
