import { describe, expect, it } from "vitest";
import { GLYPH, glyphCells } from "./mascot.ts";

describe("mascot", () => {
  it("mascot matches the glyphs", () => {
    expect(GLYPH).toEqual([" ▐▛███▜▌", "▝▜█████▛▘", "  ▘▘ ▝▝"]);
    const rows = glyphCells();
    const xs = (r: number) => rows[r].flatMap((on, x) => (on ? [x] : []));
    // Row 0: body 12 cells wide.
    expect(xs(0)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    // Row 1: eye notches at cells 4 and 11 (0-based; 5 and 12 counted from 1).
    expect(xs(1)).toEqual([2, 3, 5, 6, 7, 8, 9, 10, 12, 13]);
    // Row 2: body plus one arm cell on each side, 16 wide.
    expect(xs(2)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(xs(3)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    // Row 4: four legs.
    expect(xs(4)).toEqual([3, 5, 10, 12]);
    expect(xs(5)).toEqual([]);
  });
});

import { ANIMS, FRAME, mascotFrames, mascotGrid } from "./mascot.ts";
import { AGENT_RAMPS } from "./palette.ts";

describe("mascot animations", () => {
  const frames = mascotFrames(AGENT_RAMPS[0]);

  it("mascot sheet has every frame tag", () => {
    const tags = new Set(frames.tags.map((t) => t.name));
    for (const a of ["spawn", "idle", "processing", "coding", "planning", "architecting", "reading", "researching", "executing", "testing", "debugging", "reviewing", "delegating", "collaborating", "waiting", "permission", "error", "completed", "resting", "exit"]) {
      expect(tags.has(`${a}_front`), a).toBe(true);
      expect(tags.has(`${a}_back`), a).toBe(true);
    }
    expect(tags.has("walk_front")).toBe(true);
    expect(tags.has("walk_back")).toBe(true);
    expect(ANIMS.length).toBeGreaterThanOrEqual(21);
    for (const f of frames.frames) expect([f.grid.width, f.grid.height]).toEqual([FRAME.w, FRAME.h]);
  });

  it("every frame keeps the glyph silhouette", () => {
    const base = AGENT_RAMPS[0].base;
    for (const f of frames.frames) {
      if (f.name.startsWith("spawn") || f.name.startsWith("exit") || f.name.startsWith("ring")) continue;
      // The widest base-coloured row is the arm row: 16 px (body 12 + 2 arms of 1 px... plus arm cells), never wider.
      let widest = 0;
      for (let y = 0; y < f.grid.height; y++) {
        let n = 0;
        for (let x = 0; x < f.grid.width; x++) if (f.grid.get(x, y) === base) n++;
        widest = Math.max(widest, n);
      }
      expect(widest, f.name).toBeGreaterThanOrEqual(12);
      expect(widest, f.name).toBeLessThanOrEqual(16);
    }
  });

  it("feet stand on the anchor row in every walking and working frame", () => {
    for (const f of frames.frames) {
      if (f.name.startsWith("spawn") || f.name.startsWith("exit") || f.name.startsWith("ring")) continue;
      let bottom = -1;
      for (let y = 0; y < f.grid.height; y++) for (let x = 0; x < f.grid.width; x++) if (f.grid.get(x, y) >= 0) bottom = y;
      expect(bottom, f.name).toBeLessThanOrEqual(FRAME.ay - 1);
      expect(bottom, f.name).toBeGreaterThanOrEqual(FRAME.ay - 3); // hops lift the feet at most 2 px
    }
  });

  it("back view has no eyes", () => {
    const back = mascotGrid(AGENT_RAMPS[0], { eyes: "none" });
    const front = mascotGrid(AGENT_RAMPS[0]);
    const count = (g: typeof back) => g.px.filter((c) => c === AGENT_RAMPS[0].outline).length;
    expect(count(front) - count(back)).toBe(4);
  });
});
