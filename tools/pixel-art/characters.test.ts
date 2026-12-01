import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sheet } from "./aseprite.ts";
import { CODEX } from "./character-codex.ts";
import { DEEPSEEK } from "./character-deepseek.ts";
import { GEMINI } from "./character-gemini.ts";
import { ROBOT } from "./character-robot.ts";
import { CFRAME, characterFrames, characterGrid, characterMeta, FACINGS, type Design } from "./characters.ts";
import type { Grid } from "./grid.ts";
import { ANIMS, FRAME, mascotFrames, mascotGrid } from "./mascot.ts";
import { REFERENCE_ROBOT_ART } from "./reference-robot-art.ts";
import { LEG_ROWS, referenceRobotFrame, type RobotName } from "./reference-robots.ts";
import { SEAT_Z } from "./stage.ts";
import { AGENT_RAMPS, B, C, PALETTE, TRANSPARENT } from "./palette.ts";

const ALL: Record<string, Design> = { codex: CODEX, deepseek: DEEPSEEK, gemini: GEMINI, robot: ROBOT };

const colors = (g: Grid) => new Set([...g.px].filter((c) => c !== TRANSPARENT));
const box = (g: Grid) => {
  let [x0, y0, x1, y1] = [g.width, g.height, -1, -1];
  for (let y = 0; y < g.height; y++)
    for (let x = 0; x < g.width; x++)
      if (g.get(x, y) !== TRANSPARENT) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
};
const agentRamp = (c: number) => AGENT_RAMPS.findIndex((r) => c >= r.light && c <= r.outline);

describe("characters", () => {
  it("each sheet has the mascot's animations in all 4 facings, 32x32 frames on the palette", () => {
    for (const [name, d] of Object.entries(ALL)) {
      const { frames, tags } = characterFrames(d);
      const names = new Set(tags.map((t) => t.name));
      for (const a of ANIMS) for (const f of FACINGS) expect(names.has(`${a.name}_${f}`), `${name} ${a.name}_${f}`).toBe(true);
      for (const t of tags) expect(t.to - t.from + 1, t.name).toBe(ANIMS.find((a) => t.name.startsWith(a.name + "_"))!.poses.length);
      for (const f of frames) {
        expect([f.grid.width, f.grid.height], f.name).toEqual([CFRAME.w, CFRAME.h]);
        for (const c of colors(f.grid)) expect(c >= 0 && c < PALETTE.length, f.name).toBe(true);
      }
    }
  });

  it("feet stand on the ground row; floating characters hover above it", () => {
    for (const [name, d] of Object.entries(ALL)) {
      // The ring and the app's pivot assume the lowest pixel is the floor (minus the hover).
      expect(box(characterGrid(d, "sw")).y1, name).toBe(CFRAME.ay - 1 - d.hover);
      expect(box(characterGrid(d, "ne")).y1, name).toBe(CFRAME.ay - 1 - d.hover);
    }
  });

  it("every sheet's lowest seated pixel lands exactly on the -6 seat line in all four facings", () => {
    const lowest = (g: Grid) => {
      let row = -1;
      for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) if (g.get(x, y) !== TRANSPARENT) row = y;
      return row;
    };
    // Where the app puts a seated sprite: the lowest pixel, lifted by SEAT_Z - legRows above the tile centre.
    const seatLine = (g: Grid, pivotY: number, legRows: number) => lowest(g) - pivotY - (SEAT_Z - legRows);
    // The Claude sheet's leg rows (src/office/characters/sprites.ts).
    expect(seatLine(mascotGrid(AGENT_RAMPS[0]), FRAME.ay, 2), "claude").toBe(-6);
    for (const [name, d] of Object.entries(ALL)) {
      const meta = characterMeta(d);
      for (const facing of FACINGS) expect(seatLine(characterGrid(d, facing), meta.pivot.y, meta.legRows), `${name} ${facing}`).toBe(-6);
    }
    const robots = Object.keys(REFERENCE_ROBOT_ART) as RobotName[];
    expect(robots).toHaveLength(12);
    for (const name of robots)
      for (const facing of FACINGS)
        expect(seatLine(referenceRobotFrame(name, facing), CFRAME.ay, LEG_ROWS), `${name} ${facing}`).toBe(-6);
  });

  it("drawn size is close to the Claude mascot's (20x13)", () => {
    for (const [name, d] of Object.entries(ALL)) {
      const b = box(characterGrid(d, "sw"));
      expect(b.w, name).toBeGreaterThanOrEqual(16);
      expect(b.w, name).toBeLessThanOrEqual(24);
      expect(b.h, name).toBeGreaterThanOrEqual(12);
      expect(b.h, name).toBeLessThanOrEqual(20);
    }
  });

  it("back facings show no face", () => {
    const face: Record<string, number[]> = {
      codex: [B.belly.light], // the prompt
      deepseek: [B.belly.light, B.belly.base, C.void.outline], // eye and belly
      gemini: [C.void.base], // eyes
      robot: [C.screen.light, C.device.shadow], // eyes and visor
    };
    for (const [name, d] of Object.entries(ALL))
      for (const f of ["nw", "ne"] as const) for (const c of face[name]) expect(colors(characterGrid(d, f)).has(c), `${name} ${f}`).toBe(false);
  });

  it("the Codex prompt reads '>_' in both front facings (never mirrored)", () => {
    const shape = (g: Grid) => {
      const px: [number, number][] = [];
      for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) if (g.get(x, y) === B.belly.light) px.push([x, y]);
      const mx = Math.min(...px.map((p) => p[0]));
      return px.map(([x, y]) => `${x - mx},${y}`).sort();
    };
    const sw = shape(characterGrid(CODEX, "sw"));
    expect(sw.length).toBeGreaterThan(10);
    expect(shape(characterGrid(CODEX, "se"))).toEqual(sw);
    // The chevron's point is to the right of its arms: '>' not '<'.
    const g = characterGrid(CODEX, "se");
    const prompt = [...Array(g.width * g.height).keys()].filter((i) => g.px[i] === B.belly.light).map((i) => [i % g.width, Math.floor(i / g.width)]);
    const top = Math.min(...prompt.map((p) => p[1]));
    const armX = Math.min(...prompt.filter((p) => p[1] === top).map((p) => p[0]));
    const tipX = Math.min(...prompt.filter((p) => p[1] === top + 2).map((p) => p[0]));
    expect(tipX).toBeGreaterThan(armX);
  });

  it("only the robot uses an agent ramp (ramp 0, swapped per agent); Codex, DeepSeek and Gemini keep fixed colours", () => {
    for (const [name, d] of Object.entries(ALL)) {
      const used = new Set(characterFrames(d).frames.flatMap((f) => [...colors(f.grid)].map(agentRamp)).filter((r) => r >= 0));
      expect([...used], name).toEqual(name === "robot" ? [0] : []);
    }
  });

  it("the Claude mascot sheet is unchanged (the committed PNG is regenerated byte for byte)", () => {
    const m = mascotFrames(AGENT_RAMPS[0]);
    const png = sheet("mascot.png", m.frames, m.tags).png;
    expect([...png]).toEqual([...readFileSync(new URL("../../src/assets/sprites/mascot.png", import.meta.url))]);
  });
});
