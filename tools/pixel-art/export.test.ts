import { describe, expect, it } from "vitest";
import { sheet } from "./aseprite.ts";
import { Grid } from "./grid.ts";
import { officeMap, tileset } from "./tiled.ts";

const g = (w: number, h: number) => {
  const x = new Grid(w, h);
  x.rect(0, 0, w, h, 1);
  return x;
};

describe("exporters", () => {
  it("aseprite json has frames and tags in order", () => {
    const { json, png } = sheet(
      "mascot.png",
      [
        { name: "idle_0", grid: g(4, 3) },
        { name: "idle_1", grid: g(4, 3) },
        { name: "walk_0", grid: g(4, 3) },
      ],
      [
        { name: "idle", from: 0, to: 1, direction: "pingpong" },
        { name: "walk", from: 2, to: 2, direction: "forward" },
      ],
      150,
    );
    expect(Object.keys(json.frames)).toEqual(["idle_0", "idle_1", "walk_0"]);
    expect(json.frames.idle_1.frame).toEqual({ x: 4, y: 0, w: 4, h: 3 });
    expect(json.frames.idle_1.duration).toBe(150);
    expect(json.meta.size).toEqual({ w: 12, h: 3 });
    expect(json.meta.image).toBe("mascot.png");
    expect(json.meta.frameTags.map((t) => t.name)).toEqual(["idle", "walk"]);
    expect(png[25]).toBe(6);
  });

  it("tileset tile count matches image", () => {
    const { tsj } = tileset("tiles", "tiles.png", [
      { name: "floor", grid: g(34, 18), footprint: [1, 1] },
      { name: "desk", grid: g(66, 50), footprint: [2, 1], props: { blocks: true } },
    ]);
    expect(tsj.type).toBe("tileset");
    expect(tsj.tilecount).toBe(2);
    expect(tsj.tiles).toHaveLength(2);
    const desk = tsj.tiles[1];
    expect(desk.image).toBe("tiles.png");
    expect(desk.width).toBe(66);
    expect(desk.properties).toContainEqual({ name: "footprint", type: "string", value: "2x1" });
    expect(desk.properties).toContainEqual({ name: "name", type: "string", value: "desk" });
    // Tiles never overlap in the atlas.
    const [a, b] = tsj.tiles;
    expect(a.x + a.width <= b.x || a.y + a.height <= b.y).toBe(true);
  });

  it("tiled map lists the five layers", () => {
    const tmj = officeMap({
      width: 3,
      height: 2,
      tileset: "tiles.tsj",
      floor: [1, 1, 1, 1, 1, 1],
      walls: [0, 0, 0, 0, 0, 0],
      furniture: [{ gid: 2, tx: 0, ty: 0, w: 2, h: 1 }],
      areas: [{ name: "lounge", tx: 0, ty: 0, w: 3, h: 2 }],
      interactions: [{ area: "lounge", tx: 2, ty: 1, facing: "nw", anim: "resting" }],
    });
    expect(tmj.type).toBe("map");
    expect(tmj.orientation).toBe("isometric");
    expect([tmj.tilewidth, tmj.tileheight]).toEqual([32, 16]);
    expect(tmj.layers.map((l) => l.name)).toEqual(["floor", "walls", "furniture", "areas", "interactions"]);
    const furn = tmj.layers[2] as { objects: { gid: number; x: number; y: number }[] };
    // Tile objects sit at the front corner of their footprint (Tiled iso units = tileheight).
    expect(furn.objects[0]).toMatchObject({ gid: 2, x: 32, y: 16 });
    const inter = tmj.layers[4] as { objects: { point: boolean; x: number; y: number }[] };
    expect(inter.objects[0]).toMatchObject({ point: true, x: 40, y: 24 });
  });
});
