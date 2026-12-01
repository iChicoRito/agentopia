import { describe, expect, it } from "vitest";
import { screenToTile, tileToScreen } from "./iso";
import { loadOffice } from "./tiled";
import { openMapJson, testMapJson, testTilesetJson } from "./testMap";

describe("iso", () => {
  it("iso round trip for tile centers", () => {
    for (const [tx, ty] of [[0, 0], [3, 1], [7, 9], [0, 5]]) {
      const { x, y } = tileToScreen(tx + 0.5, ty + 0.5);
      expect(screenToTile(x, y)).toEqual({ tx, ty });
    }
    expect(tileToScreen(1, 0)).toEqual({ x: 16, y: 8 });
    expect(tileToScreen(0, 1)).toEqual({ x: -16, y: 8 });
  });
});

describe("loadOffice", () => {
  const map = loadOffice(testMapJson(), testTilesetJson);

  it("tiled_loader_reads_areas_and_interactions", () => {
    expect([map.width, map.height]).toEqual([5, 4]);
    expect(map.areas.get("engineering")).toEqual({ tx: 0, ty: 0, w: 3, h: 2 });
    expect(map.areas.get("entrance")).toEqual({ tx: 0, ty: 3, w: 1, h: 1 });
    expect(map.interactions).toHaveLength(3);
    expect(map.interactions[2]).toEqual({ area: "lounge", tx: 4, ty: 1, facing: "sw", anim: "resting" });
  });

  it("furniture footprint blocks its tiles", () => {
    expect(map.furniture).toEqual([{ gid: 2, tile: "desk", tx: 1, ty: 0, w: 2, h: 1 }]);
    expect(map.isBlocked(1, 0)).toBe(true);
    expect(map.isBlocked(2, 0)).toBe(true);
    expect(map.isBlocked(0, 0)).toBe(false);
    expect(map.isBlocked(2, 2)).toBe(true); // wall tile
    expect(map.isBlocked(-1, 0)).toBe(true); // outside the map
  });

  it("unknown area name is rejected", () => {
    const bad = testMapJson();
    (bad.layers[3] as { objects: { name: string }[] }).objects[0].name = "kitchen";
    expect(() => loadOffice(bad, testTilesetJson)).toThrow(/kitchen/);
  });
});

describe("tile properties (prompt-02)", () => {
  // chair (seat, front part) at 1,1; glass (edge ne) at 2,2; sofa (seat, edges ne,nw,se) at 3,1; workstation at 0,3; rug (ground) at 4,4
  const map = loadOffice(openMapJson(5, 5, [{ gid: 4, tx: 1, ty: 1 }, { gid: 6, tx: 2, ty: 2 }, { gid: 7, tx: 3, ty: 1 }, { gid: 8, tx: 0, ty: 3, w: 2 }, { gid: 9, tx: 4, ty: 4 }]), testTilesetJson);
  const tile = (name: string) => [...map.tiles.values()].find((t) => t.name === name)!;

  it("reads seat, edges, front, layer and screens", () => {
    expect(tile("chair")).toMatchObject({ seat: true, front: "chair_front", edges: [], layer: null });
    expect(tile("chair_front")).toMatchObject({ seat: false, layer: "front" });
    expect(tile("glass")).toMatchObject({ seat: false, edges: ["ne"] });
    expect(tile("sofa")).toMatchObject({ seat: true, edges: ["ne", "nw", "se"] });
    expect(tile("workstation").screens).toEqual([[-30, -34], [-16, -27]]);
    expect(tile("rug").layer).toBe("ground");
    expect(tile("floor")).toMatchObject({ seat: false, edges: [], front: null, layer: null, screens: null });
  });

  it("reads a seat's facing from its tileset", () => {
    const tsj = structuredClone(testTilesetJson);
    const chair = tsj.tiles.find((t) => t.properties.some((p) => p.name === "name" && p.value === "chair")) as { properties: { name: string; value: unknown }[] };
    chair.properties.push({ name: "facing", value: "se" });
    const m = loadOffice(testMapJson(), tsj);
    expect([...m.tiles.values()].find((t) => t.name === "chair")?.facing).toBe("se");
    expect([...m.tiles.values()].find((t) => t.name === "sofa")?.facing).toBeNull();
  });

  it("seats are found by tile and stay walkable; edges block one side only", () => {
    expect(map.isSeat(1, 1)).toBe(true);
    expect(map.isSeat(3, 1)).toBe(true);
    expect(map.isSeat(2, 1)).toBe(false);
    expect(map.isBlocked(1, 1)).toBe(false);
    expect(map.seatAt(3, 1)?.tile).toBe("sofa");
    // sofa: back (ne) and both arms (nw, se) blocked, front (sw) open
    expect(map.crosses(3, 1, 0, -1)).toBe(false);
    expect(map.crosses(3, 1, -1, 0)).toBe(false);
    expect(map.crosses(3, 1, 1, 0)).toBe(false);
    expect(map.crosses(3, 1, 0, 1)).toBe(true);
    expect(map.crosses(2, 1, 1, 0)).toBe(false); // entering the sofa through its arm
    expect(map.crosses(3, 2, 0, -1)).toBe(true); // entering it from the front
  });
});
