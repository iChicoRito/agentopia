import { describe, expect, it } from "vitest";
import { findPath, reachableFrom } from "./astar";
import { loadOffice } from "./tiled";
import { openMapJson, testMapJson, testTilesetJson } from "./testMap";
import { Reservations } from "./characters/reservations";

const map = () => loadOffice(testMapJson(), testTilesetJson);

describe("findPath", () => {
  it("astar_avoids_blocked_tiles", () => {
    const m = map();
    const path = findPath(m, { tx: 0, ty: 0 }, { tx: 3, ty: 0 })!;
    expect(path[0]).toEqual({ tx: 0, ty: 0 });
    expect(path[path.length - 1]).toEqual({ tx: 3, ty: 0 });
    for (const p of path) expect(m.isBlocked(p.tx, p.ty)).toBe(false);
    for (let i = 1; i < path.length; i++) {
      expect(Math.abs(path[i].tx - path[i - 1].tx)).toBeLessThanOrEqual(1);
      expect(Math.abs(path[i].ty - path[i - 1].ty)).toBeLessThanOrEqual(1);
    }
  });

  it("astar_no_corner_cutting", () => {
    const m = map();
    const path = findPath(m, { tx: 1, ty: 2 }, { tx: 2, ty: 3 })!;
    // A diagonal step from (1,2) to (2,3) would cut the corner of the wall at (2,2).
    expect(path).toEqual([{ tx: 1, ty: 2 }, { tx: 1, ty: 3 }, { tx: 2, ty: 3 }]);
  });

  it("astar_returns_null_when_unreachable", () => {
    const m = map();
    expect(findPath(m, { tx: 0, ty: 0 }, { tx: 2, ty: 2 })).toBeNull();
    expect(findPath(m, { tx: 0, ty: 0 }, { tx: 9, ty: 9 })).toBeNull();
  });

  it("every step moves along one grid axis (the four screen diagonals the facings show)", () => {
    const m = loadOffice(openMapJson(6, 6), testTilesetJson);
    const path = findPath(m, { tx: 0, ty: 0 }, { tx: 4, ty: 3 })!;
    expect(path).toHaveLength(8);
    for (let i = 1; i < path.length; i++) expect(Math.abs(path[i].tx - path[i - 1].tx) + Math.abs(path[i].ty - path[i - 1].ty)).toBe(1);
  });

  it("open floor gives an L-shaped path (one turn), not a zig-zag that flips the facing every tile", () => {
    const m = loadOffice(openMapJson(8, 8), testTilesetJson);
    for (const to of [{ tx: 5, ty: 4 }, { tx: 7, ty: 7 }, { tx: 2, ty: 6 }]) {
      const path = findPath(m, { tx: 0, ty: 0 }, to)!;
      let turns = 0;
      for (let i = 2; i < path.length; i++) {
        const [a, b] = [[path[i - 1].tx - path[i - 2].tx, path[i - 1].ty - path[i - 2].ty], [path[i].tx - path[i - 1].tx, path[i].ty - path[i - 1].ty]];
        if (a[0] !== b[0] || a[1] !== b[1]) turns++;
      }
      expect(turns, JSON.stringify(to)).toBeLessThanOrEqual(1);
    }
  });

  it("a glass edge blocks crossing while both tiles stay walkable; the doorway gap is used", () => {
    // Glass on the back edge of row 2 for x 0-3; x 4 is the doorway.
    const m = loadOffice(openMapJson(5, 5, [0, 1, 2, 3].map((tx) => ({ gid: 6, tx, ty: 2 }))), testTilesetJson);
    expect(m.isBlocked(1, 2)).toBe(false);
    expect(m.crosses(1, 1, 0, 1)).toBe(false);
    expect(m.crosses(1, 2, 0, -1)).toBe(false);
    expect(m.crosses(4, 1, 0, 1)).toBe(true);
    const path = findPath(m, { tx: 0, ty: 0 }, { tx: 0, ty: 4 })!;
    for (let i = 1; i < path.length; i++) if (path[i].ty === 2 && path[i - 1].ty === 1) expect(path[i].tx).toBe(4);
    expect(path.some((p) => p.tx === 4 && p.ty === 2)).toBe(true);
  });

  it("reachableFrom uses the same moves and edges: a closed glass row cuts the map in two", () => {
    const m = loadOffice(openMapJson(5, 5, [0, 1, 2, 3, 4].map((tx) => ({ gid: 6, tx, ty: 2 }))), testTilesetJson);
    const r = reachableFrom(m, { tx: 0, ty: 0 });
    expect(r.has(1 * 5 + 3)).toBe(true);
    expect(r.has(4 * 5 + 0)).toBe(false);
    expect(findPath(m, { tx: 0, ty: 0 }, { tx: 0, ty: 4 })).toBeNull();
  });

  it("start equals goal gives a one-tile path", () => {
    expect(findPath(map(), { tx: 0, ty: 0 }, { tx: 0, ty: 0 })).toEqual([{ tx: 0, ty: 0 }]);
  });
});

describe("Reservations", () => {
  it("reservations_unique", () => {
    const r = new Reservations(map());
    const a = r.claim("a", "engineering")!;
    const b = r.claim("b", "engineering")!;
    expect(a).toMatchObject({ tx: 1, ty: 1, anim: "coding" });
    expect(b).toMatchObject({ tx: 2, ty: 1, anim: "coding" });
  });

  it("full_area_gives_overflow_tiles", () => {
    const m = map();
    const r = new Reservations(m);
    r.claim("a", "engineering");
    r.claim("b", "engineering");
    const c = r.claim("c", "engineering")!;
    const d = r.claim("d", "engineering")!;
    for (const s of [c, d]) {
      expect(m.areaAt(s.tx, s.ty)).toBe("engineering");
      expect(m.isBlocked(s.tx, s.ty)).toBe(false);
      expect(s.overflow).toBe(true);
    }
    expect([c.tx, c.ty]).not.toEqual([d.tx, d.ty]);
  });

  it("claiming again keeps the same spot; release_frees_the_point", () => {
    const r = new Reservations(map());
    const a = r.claim("a", "engineering");
    expect(r.claim("a", "engineering")).toEqual(a);
    r.release("a");
    expect(r.claim("b", "engineering")).toEqual(a);
  });

  it("claiming a new area releases the old spot", () => {
    const r = new Reservations(map());
    r.claim("a", "engineering");
    r.claim("a", "lounge");
    expect(r.claim("b", "engineering")).toMatchObject({ tx: 1, ty: 1 });
  });

  it("a role picks only that kind of point, and an area without one still gives a free tile", () => {
    const m = map();
    const r = new Reservations(m);
    // This fixture has no roles: a "look" claim falls back to its free tiles, never a seat; a "read" claim gets none.
    const look = r.claim("a", "engineering", "look")!;
    expect([m.isSeat(look.tx, look.ty), m.isBlocked(look.tx, look.ty)]).toEqual([false, false]);
    expect(r.claim("b", "engineering", "read")).toBeNull();
    expect(r.claim("c", "lounge")).not.toBeNull();
  });
});
