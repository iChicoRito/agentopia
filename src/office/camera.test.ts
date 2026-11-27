import { describe, expect, it } from "vitest";
import { easeCamera, frameOn, MAX_ZOOM, MIN_ZOOM, zoomStep } from "./camera";


describe("zoom buttons", () => {
  it("zoom around the view centre: the world point under the centre stays put", () => {
    const cam = { x: 100, y: 40, zoom: 2 };
    const next = zoomStep(cam, 1, 800, 600);
    expect(next.zoom).toBe(3);
    const before = [(400 - cam.x) / cam.zoom, (300 - cam.y) / cam.zoom];
    const after = [(400 - next.x) / next.zoom, (300 - next.y) / next.zoom];
    expect(after[0]).toBeCloseTo(before[0], 0);
    expect(after[1]).toBeCloseTo(before[1], 0);
    expect(Number.isInteger(next.x) && Number.isInteger(next.y)).toBe(true);
  });

  it("stays within whole steps from 1 to 6", () => {
    expect(zoomStep({ x: 0, y: 0, zoom: MAX_ZOOM }, 1, 800, 600).zoom).toBe(MAX_ZOOM);
    expect(zoomStep({ x: 0, y: 0, zoom: MIN_ZOOM }, -1, 800, 600).zoom).toBe(MIN_ZOOM);
    expect([MIN_ZOOM, MAX_ZOOM]).toEqual([1, 6]);
  });
});

describe("following a selected agent", () => {
  it("frameOn centres the world point in the view, keeping the zoom", () => {
    const cam = { x: 0, y: 0, zoom: 3 };
    const next = frameOn(cam, 200, 100, 800, 600);
    expect(next.zoom).toBe(3);
    expect(next.x).toBe(400 - 600);
    expect(next.y).toBe(300 - 300);
    // The point is under the centre of the view.
    expect((400 - next.x) / next.zoom).toBeCloseTo(200, 6);
    expect((300 - next.y) / next.zoom).toBeCloseTo(100, 6);
  });

  it("easeCamera closes most of the gap in one time constant and snaps when close", () => {
    const target = { x: 1000, y: -400, zoom: 2 };
    let cam = { x: 0, y: 0, zoom: 2 };
    for (let i = 0; i < 10; i++) cam = easeCamera(cam, target, 16);
    expect(cam.x).toBeGreaterThan(500);
    expect(cam.y).toBeLessThan(-200);
    for (let i = 0; i < 60; i++) cam = easeCamera(cam, target, 16);
    expect(cam).toEqual(target);
  });

  it("easeCamera jumps straight to a zoom change and never leaves whole pixels", () => {
    const cam = { x: 10, y: 20, zoom: 2 };
    expect(easeCamera(cam, { x: 0, y: 0, zoom: 3 }, 16)).toEqual({ x: 0, y: 0, zoom: 3 });
    const eased = easeCamera(cam, { x: 1000, y: 1000, zoom: 2 }, 16);
    expect(Number.isInteger(eased.x) && Number.isInteger(eased.y)).toBe(true);
  });
});
