import { describe, expect, it } from "vitest";
import { clampZoom, fitZoom, zoomAt } from "./camera";
import { depthOf, LAYER, mascotDepth } from "./depth";

const desk = { tx: 2, ty: 2, w: 2, h: 1 };

describe("depth", () => {
  it("depth_character_behind_desk_drawn_first", () => {
    expect(depthOf({ x: 2.5, y: 1.5 }, LAYER.character)).toBeLessThan(depthOf(desk, LAYER.furniture));
  });

  it("depth_character_in_front_of_desk_drawn_last", () => {
    expect(depthOf({ x: 2.5, y: 3.5 }, LAYER.character)).toBeGreaterThan(depthOf(desk, LAYER.furniture));
    expect(depthOf({ x: 4.5, y: 2.5 }, LAYER.character)).toBeGreaterThan(depthOf(desk, LAYER.furniture));
  });

  it("walking moves depth smoothly forward", () => {
    expect(depthOf({ x: 1.6, y: 1.5 }, LAYER.character)).toBeGreaterThan(depthOf({ x: 1.5, y: 1.5 }, LAYER.character));
  });
});

describe("camera", () => {
  it("zoom_is_integer_and_clamped", () => {
    expect(clampZoom(0)).toBe(1);
    expect(clampZoom(2.6)).toBe(3);
    expect(clampZoom(9)).toBe(6);
  });

  it("fit_picks_largest_zoom_that_fits", () => {
    expect(fitZoom(400, 200, 1300, 700)).toBe(3);
    expect(fitZoom(400, 200, 300, 100)).toBe(1);
    expect(fitZoom(100, 50, 5000, 5000)).toBe(6);
  });

  it("zooming keeps the point under the cursor fixed, on whole pixels", () => {
    const cam = { x: 10, y: 20, zoom: 2 };
    const next = zoomAt(cam, 3, 110, 220);
    // World point under the cursor before: ((110-10)/2, (220-20)/2) = (50, 100).
    expect(next.zoom).toBe(3);
    expect([(110 - next.x) / 3, (220 - next.y) / 3]).toEqual([50, 100]);
    expect(Number.isInteger(next.x) && Number.isInteger(next.y)).toBe(true);
  });
});

import { wheelZoom } from "./camera";

describe("wheel zoom", () => {
  it("a burst of small touchpad deltas zooms one step, not six", () => {
    let acc = 0;
    let steps = 0;
    for (let i = 0; i < 10; i++) {
      const r = wheelZoom(acc, -12);
      acc = r.acc;
      steps += r.steps;
    }
    expect(steps).toBe(1);
  });

  it("one mouse notch (100) zooms one step each way", () => {
    expect(wheelZoom(0, -100)).toEqual({ steps: 1, acc: 0 });
    expect(wheelZoom(0, 100)).toEqual({ steps: -1, acc: 0 });
  });
});

import { LAYER as L } from "./depth";

describe("seat layering (prompt-02)", () => {
  it("a seated agent draws over its seat and under the seat's front part (backrest or sofa arm)", () => {
    const seat = { tx: 4, ty: 6, w: 1, h: 1 };
    const agent = { x: 4.5, y: 6.5 };
    expect(depthOf(seat, L.furniture)).toBeLessThan(depthOf(agent, L.character));
    expect(depthOf(agent, L.character)).toBeLessThan(depthOf(seat, L.front));
    // ...and a desk's screen sits right above its desk, under the agent in the chair in front of it.
    const desk = { tx: 3, ty: 5, w: 2, h: 1 };
    expect(depthOf(desk, L.furniture)).toBeLessThan(depthOf(desk, L.screen));
    expect(depthOf(desk, L.screen)).toBeLessThan(depthOf({ x: 3.5, y: 6.5 }, L.character));
  });

  it("an agent one tile closer to the viewer draws over another seat's front part", () => {
    expect(depthOf({ tx: 4, ty: 6, w: 1, h: 1 }, L.front)).toBeLessThan(depthOf({ x: 4.5, y: 7.5 }, L.character));
  });

  it("a multi-tile seat footprint does not move the seated character's depth", () => {
    const sofa = { tx: 4, ty: 6, w: 3, h: 2 };
    const at = { x: 4.5, y: 6.5 };
    expect(mascotDepth(at, sofa)).toBe(depthOf(at, L.character));
    expect(mascotDepth(at, sofa)).toBe(mascotDepth(at));
    expect(mascotDepth(at, sofa)).toBeLessThan(depthOf(sofa, L.character));
    expect(mascotDepth(at, sofa)).toBeLessThan(depthOf(sofa, L.front));
  });
});
