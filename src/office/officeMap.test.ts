import { describe, expect, it } from "vitest";
import tmj from "../assets/office/office.tmj?raw";
import tsj from "../assets/office/tiles.tsj?raw";
import { validateLayout } from "./layout";
import { loadOffice, REQUIRED_AREAS } from "./tiled";

const map = loadOffice(JSON.parse(tmj), JSON.parse(tsj));
const count = (area: string) => map.interactions.filter((p) => p.area === area).length;
/** The ten rooms of the 40 x 26 Central Operations Hub; the five required ones plus the planned and rest rooms. */
const TEN_AREAS = ["entrance", "engineering", "planning", "architecture", "research", "conference", "testing", "review", "lounge", "break"];

describe("the office map", () => {
  it("passes every layout check: the five departments, free and unique points inside their areas, all reachable from the door", () => {
    expect(validateLayout(map)).toEqual([]);
    for (const id of REQUIRED_AREAS) expect(map.areas.has(id), `required area ${id}`).toBe(true);
    expect([...map.areas.keys()].sort()).toEqual([...TEN_AREAS].sort());
  });

  it("has a seat for everyone: 40 desks, 8+ meeting seats, 6+ lounge seats, 4+ reading seats, 6+ planning seats, 2+ architecture, 4+ testing, 4+ review, 7+ break seats, the door first in Reception", () => {
    expect(count("engineering")).toBeGreaterThanOrEqual(40);
    expect(count("conference")).toBeGreaterThanOrEqual(8);
    expect(count("lounge")).toBeGreaterThanOrEqual(6);
    // The Library counts its reading seats and its shelf spots (a "look" spot is a standing place by a bookshelf).
    expect(map.interactions.filter((p) => p.area === "research" && p.role !== "look").length).toBeGreaterThanOrEqual(4);
    expect(map.interactions.filter((p) => p.area === "research" && p.role === "look").length).toBeGreaterThanOrEqual(2);
    expect(count("entrance")).toBeGreaterThanOrEqual(4);
    expect(count("planning")).toBeGreaterThanOrEqual(6);
    expect(count("architecture")).toBeGreaterThanOrEqual(2);
    expect(count("testing")).toBeGreaterThanOrEqual(4);
    expect(count("review")).toBeGreaterThanOrEqual(4);
    expect(count("break")).toBeGreaterThanOrEqual(7);
    const door = map.interactions.find((p) => p.area === "entrance")!;
    expect([door.tx, door.ty]).toEqual([20, 24]);
  });

  it("lays out the ten rooms of the Central Operations Hub as on the floor plan, with the cream door on the front wall", () => {
    // prompt-05: the front rooms start right behind their wall (row 13) and end on one line (row 21); Reception is a
    // lobby centred on the door, between two walkways.
    expect(Object.fromEntries(map.areas)).toEqual({
      research: { tx: 1, ty: 1, w: 5, h: 8 },
      planning: { tx: 6, ty: 1, w: 5, h: 8 },
      conference: { tx: 11, ty: 1, w: 16, h: 8 },
      architecture: { tx: 27, ty: 1, w: 13, h: 8 },
      lounge: { tx: 1, ty: 13, w: 5, h: 9 },
      break: { tx: 6, ty: 13, w: 4, h: 9 },
      engineering: { tx: 10, ty: 13, w: 21, h: 9 },
      testing: { tx: 31, ty: 13, w: 4, h: 9 },
      review: { tx: 35, ty: 13, w: 5, h: 9 },
      entrance: { tx: 13, ty: 22, w: 15, h: 3 },
    });
    expect(map.furniture.some((f) => f.tile === "door_x_cream" && f.tx === 20 && f.ty === 25)).toBe(true);
  });

  it("reads every door with its open tile and its side, and no door blocks the way", () => {
    const doors = map.furniture.filter((f) => map.tiles.get(f.gid)!.open);
    expect(doors).toHaveLength(22); // 21 doorways and the main entrance
    const names = new Set([...map.tiles.values()].map((t) => t.name));
    for (const f of doors) {
      const info = map.tiles.get(f.gid)!;
      expect(names.has(info.open!), f.tile).toBe(true);
      expect(["ne", "nw"], f.tile).toContain(info.door);
      expect(map.isBlocked(f.tx, f.ty), `${f.tile} at ${f.tx},${f.ty}`).toBe(false);
    }
  });

  it("keeps the three bands apart and the corridor free of interaction points", () => {
    const rear = ["research", "planning", "conference", "architecture"];
    const front = ["lounge", "break", "engineering", "testing", "review"];
    for (const p of map.interactions) {
      if (rear.includes(p.area)) expect(p.ty, `${p.area} band`).toBeLessThan(9);
      if (front.includes(p.area)) expect(p.ty, `${p.area} band`).toBeGreaterThan(13);
      if (p.area === "entrance") expect(p.ty, "entrance band").toBeGreaterThanOrEqual(23);
      if (p.area === "entrance") expect(p.ty, "entrance band").toBeLessThanOrEqual(24);
      expect(p.ty < 10 || p.ty > 12, `corridor point at ${p.tx},${p.ty}`).toBe(true);
    }
  });
});
