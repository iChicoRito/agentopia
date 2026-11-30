import { describe, expect, it } from "vitest";
import { DEFAULT_MAP, validateLayout } from "./layout";

const map = DEFAULT_MAP;

describe("the real office map", () => {
  it("passes every layout check: the five departments, free and unique points inside their areas, all reachable from the door", () => {
    expect(validateLayout(map)).toEqual([]);
    expect("background" in map).toBe(false);
  });

  it("has the five departments as exact rectangles", () => {
    expect(Object.fromEntries(map.areas)).toEqual({
      research: { tx: 0, ty: 0, w: 5, h: 5 },
      engineering: { tx: 5, ty: 0, w: 7, h: 5 },
      conference: { tx: 6, ty: 5, w: 6, h: 5 },
      entrance: { tx: 6, ty: 10, w: 6, h: 2 },
      lounge: { tx: 0, ty: 5, w: 6, h: 7 },
    });
  });

  it("has 14 seats and 4 doors", () => {
    expect(map.furniture.filter((f) => map.tiles.get(f.gid)!.seat)).toHaveLength(14);
    expect(map.furniture.filter((f) => map.tiles.get(f.gid)!.open)).toHaveLength(4);
  });

  it("puts every interaction point on its own tile inside its area, the door first at (11,11)", () => {
    const seen = new Set<string>();
    for (const p of map.interactions) {
      expect(map.areaAt(p.tx, p.ty), `${p.area} point at ${p.tx},${p.ty}`).toBe(p.area);
      const at = `${p.tx},${p.ty}`;
      expect(seen.has(at), `two points at ${at}`).toBe(false);
      seen.add(at);
    }
    const door = map.interactions.find((p) => p.area === "entrance")!;
    expect([door.tx, door.ty]).toEqual([11, 11]);
  });
});
