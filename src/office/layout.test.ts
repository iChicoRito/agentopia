import { describe, expect, test } from "vitest";
import defaultRaw from "../assets/office/default.tmj?raw";
import tmjRaw from "../assets/office/office.tmj?raw";
import tsjRaw from "../assets/office/tiles.tsj?raw";
import m5Raw from "./fixtures/m5-office.tmj?raw";
import { parseLayout, validateLayout } from "./layout";
import { loadOffice } from "./tiled";

type Json = Record<string, unknown> & { layers: { name: string; data?: number[]; objects?: Record<string, unknown>[] }[] };
const tsj = JSON.parse(tsjRaw);
const base = (): Json => JSON.parse(tmjRaw);
const layer = (m: Json, name: string) => m.layers.find((l) => l.name === name)!;
const errorsOf = (tmj: unknown) => {
  const r = parseLayout(JSON.stringify(tmj), tsj);
  return "errors" in r ? r.errors : [];
};

describe("custom layouts", () => {
  test("the built-in office passes validation", () => {
    expect(validateLayout(loadOffice(base(), tsj))).toEqual([]);
    expect("map" in parseLayout(tmjRaw, tsj)).toBe(true);
  });

  test("the Default office passes validation", () => {
    expect("map" in parseLayout(defaultRaw, tsj)).toBe(true);
  });

  test("a layout made for the M5 office (ten areas, old tiles) still loads and passes", () => {
    expect(parseLayout(m5Raw, tsj)).toHaveProperty("map");
  });

  test("a layout without an area is refused", () => {
    const m = base();
    layer(m, "areas").objects = layer(m, "areas").objects!.filter((o) => o.name !== "lounge");
    expect(errorsOf(m)).toContain('no "lounge" area');
  });

  test("an unreachable point is refused", () => {
    const m = base();
    const map = loadOffice(m, tsj);
    // close in one point of the Library: the eight tiles around it get a blocking tile (wall
    // tiles do not block; furniture does)
    const p = map.interactions.find((i) => i.area === "research")!;
    const blocker = [...map.tiles.values()].find((t) => t.blocks)!.id + 1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) layer(m, "walls").data![(p.ty + dy) * map.width + p.tx + dx] = blocker;
    expect(errorsOf(m)).toContainEqual(expect.stringContaining(`${p.tx},${p.ty} cannot be reached from the entrance`));
  });

  test("unknown tile ids are refused", () => {
    const m = base();
    layer(m, "floor").data![0] = 99999;
    expect(errorsOf(m).some((e) => e.includes("floor tile 99999"))).toBe(true);
  });

  test("a map larger than 128×128 is refused before it is loaded", () => {
    // the loader allocates width × height: a huge or broken size must stop it first
    expect(() => loadOffice({ ...base(), width: 1_000, height: 1_000 }, tsj)).toThrow(/too large/);
    expect(() => loadOffice({ ...base(), width: "wide" }, tsj)).toThrow(/not a size/);
  });

  test("many unreachable points are checked quickly", () => {
    const m = base();
    const size = 128;
    const gid = layer(m, "floor").data!.find((g) => g)!;
    const blocker = [...loadOffice(base(), tsj).tiles.values()].find((t) => t.blocks)!.id + 1;
    m.width = size;
    m.height = size;
    layer(m, "floor").data = Array(size * size).fill(gid);
    // a closed box of blocking tiles in the far corner, with 50 points inside it
    const walls = Array(size * size).fill(0);
    for (let i = 100; i <= 120; i++) for (const [x, y] of [[i, 100], [i, 120], [100, i], [120, i]]) walls[y * size + x] = blocker;
    layer(m, "walls").data = walls;
    const points = layer(m, "interactions").objects!;
    for (let i = 0; i < 50; i++) points.push({ ...points[0], x: (102 + (i % 10) * 2) * 16, y: (102 + Math.floor(i / 10) * 2) * 16 });
    const t0 = performance.now();
    expect(errorsOf(m).length).toBeGreaterThan(0);
    expect(performance.now() - t0).toBeLessThan(1_000);
  });

  test("bad JSON gives errors instead of throwing", () => {
    expect(errorsOf("{oops").length, "not JSON").toBeGreaterThan(0);
    expect(errorsOf({ type: "map" }).length, "no layers").toBeGreaterThan(0);
    const huge = { ...base(), width: 5_000 };
    expect(errorsOf(huge).some((e) => e.includes("too large"))).toBe(true);
  });
});
