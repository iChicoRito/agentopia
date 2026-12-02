import { describe, expect, it } from "vitest";
import { defaultSpec, DOOR } from "./default.ts";
import { officeTiles } from "./tiles.ts";

const tiles = officeTiles();
const spec = defaultSpec(tiles);
const { width: W, height: H } = spec;
const prop = (gid: number, k: string) => tiles[gid - 1].props?.[k];
const name = (gid: number) => tiles[gid - 1].name;
const body = spec.furniture.filter((f) => prop(f.gid, "blocks") === true || prop(f.gid, "seat") === true);
const covers = (f: { tx: number; ty: number; w: number; h: number }, x: number, y: number) => x >= f.tx && y >= f.ty && x < f.tx + f.w && y < f.ty + f.h;

const STEP = { ne: [0, -1], sw: [0, 1], nw: [-1, 0], se: [1, 0] } as const;
const OPPOSITE = { ne: "sw", sw: "ne", nw: "se", se: "nw" } as const;
type Dir = keyof typeof STEP;
const edgesAt = (x: number, y: number) => new Set(spec.furniture.filter((f) => covers(f, x, y)).flatMap((f) => String(prop(f.gid, "edges") ?? "").split(",").filter(Boolean)));
const blocked = (x: number, y: number) =>
  x < 0 || y < 0 || x >= W || y >= H || spec.walls[y * W + x] !== 0 || spec.furniture.some((f) => prop(f.gid, "blocks") === true && covers(f, x, y));
const isSeat = (x: number, y: number) => spec.furniture.some((f) => prop(f.gid, "seat") === true && covers(f, x, y));
const crosses = (x: number, y: number, d: Dir) => !edgesAt(x, y).has(d) && !edgesAt(x + STEP[d][0], y + STEP[d][1]).has(OPPOSITE[d]);

/** Tiles reachable from the door with the 4 grid moves; seats are never walked through, only sat on. */
function reach(): Set<string> {
  const seen = new Set([`${DOOR.tx},${DOOR.ty}`]);
  const queue: [number, number][] = [[DOOR.tx, DOOR.ty]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const d of Object.keys(STEP) as Dir[]) {
      const [nx, ny] = [x + STEP[d][0], y + STEP[d][1]];
      if (blocked(nx, ny) || seen.has(`${nx},${ny}`) || !crosses(x, y, d)) continue;
      seen.add(`${nx},${ny}`);
      if (!isSeat(nx, ny)) queue.push([nx, ny]);
    }
  }
  return seen;
}

/** Tiles reachable from the door without stepping on any seat: where an agent may stand to enter one. */
function reachableStandingTiles(): Set<string> {
  const seen = new Set([`${DOOR.tx},${DOOR.ty}`]);
  const queue: [number, number][] = [[DOOR.tx, DOOR.ty]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const d of Object.keys(STEP) as Dir[]) {
      const [nx, ny] = [x + STEP[d][0], y + STEP[d][1]];
      if (blocked(nx, ny) || isSeat(nx, ny) || seen.has(`${nx},${ny}`) || !crosses(x, y, d)) continue;
      seen.add(`${nx},${ny}`);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

const AREAS = ["research", "planning", "conference", "architecture", "lounge", "engineering", "testing", "review", "entrance"];
/** Wall pieces, doors and low walls: edge decor that is not furniture standing in a room. */
const isWallPiece = (n: string) => /^(half_wall_|room_door_|front_wall_|door_x_|entrance_door)/.test(n);
/** The walkway cross between the four quadrants. */
const walkway = (x: number, y: number) => x > 0 && y > 0 && (x === 9 || x === 10 || y === 9 || y === 10);

describe("Default office layout", () => {
  it("is a 20x20 square with every department of the Example office", () => {
    expect([W, H]).toEqual([20, 20]);
    expect(spec.areas.map((a) => a.name).sort()).toEqual([...AREAS].sort());
  });

  it("areas never overlap and stay off the back walls", () => {
    for (const a of spec.areas) {
      expect(a.tx, a.name).toBeGreaterThanOrEqual(1);
      expect(a.ty, a.name).toBeGreaterThanOrEqual(1);
      expect(a.tx + a.w, a.name).toBeLessThanOrEqual(W);
      expect(a.ty + a.h, a.name).toBeLessThanOrEqual(H);
    }
    for (let i = 0; i < spec.areas.length; i++)
      for (let j = i + 1; j < spec.areas.length; j++) {
        const [a, b] = [spec.areas[i], spec.areas[j]];
        expect(a.tx < b.tx + b.w && b.tx < a.tx + a.w && a.ty < b.ty + b.h && b.ty < a.ty + a.h, `${a.name} and ${b.name}`).toBe(false);
      }
  });

  it("furniture never overlaps", () => {
    for (let i = 0; i < body.length; i++)
      for (let j = i + 1; j < body.length; j++) {
        const [a, b] = [body[i], body[j]];
        const overlap = a.tx < b.tx + b.w && b.tx < a.tx + a.w && a.ty < b.ty + b.h && b.ty < a.ty + a.h;
        expect(overlap, `${name(a.gid)} at ${a.tx},${a.ty} and ${name(b.gid)} at ${b.tx},${b.ty}`).toBe(false);
      }
  });

  it("every point lies in its area on a free tile; seat points are on seats, look spots face a shelf, desk seats face a desk", () => {
    const tiles = new Set<string>();
    for (const p of spec.interactions) {
      const a = spec.areas.find((r) => r.name === p.area)!;
      expect(covers(a, p.tx, p.ty), `${p.area} ${p.tx},${p.ty}`).toBe(true);
      expect(blocked(p.tx, p.ty), `${p.area} ${p.tx},${p.ty} is blocked`).toBe(false);
      expect(tiles.has(`${p.tx},${p.ty}`), `two points on ${p.tx},${p.ty}`).toBe(false);
      tiles.add(`${p.tx},${p.ty}`);
      if (p.area !== "entrance" && p.role !== "look") expect(isSeat(p.tx, p.ty), `${p.area} ${p.tx},${p.ty} has no seat`).toBe(true);
      if (p.role === "look") expect(spec.furniture.some((f) => name(f.gid) === "bookshelf" && covers(f, p.tx + STEP[p.facing][0], p.ty + STEP[p.facing][1])), `${p.tx},${p.ty} has no shelf`).toBe(true);
      if (["engineering", "testing", "review"].includes(p.area)) {
        expect(p.facing, `${p.area} ${p.tx},${p.ty}`).toBe("ne");
        expect(spec.furniture.some((f) => /^workstation_(oak|test|review)$/.test(name(f.gid)) && f.ty === p.ty - 1 && covers(f, p.tx, f.ty)), `${p.area} ${p.tx},${p.ty} has no desk ahead`).toBe(true);
      }
    }
  });

  it("every seat point faces what it sits at, never a wall or an empty tile behind it", () => {
    for (const p of spec.interactions.filter((q) => q.area !== "entrance" && q.role !== "look" && q.area !== "lounge")) {
      const [ax, ay] = [p.tx + STEP[p.facing][0], p.ty + STEP[p.facing][1]];
      const ahead = spec.furniture.find((f) => prop(f.gid, "blocks") === true && covers(f, ax, ay));
      expect(ahead, `${p.area} ${p.tx},${p.ty} faces ${p.facing} at nothing`).toBeDefined();
      expect(name(ahead!.gid), `${p.area} ${p.tx},${p.ty}`).toMatch(/^(workstation_|meeting_table|reading_desk|drafting_table)/);
    }
  });

  it("has enough seats for a small team: 18 desks in Engineering and every room seated", () => {
    const count = (area: string) => spec.interactions.filter((p) => p.area === area).length;
    expect(count("engineering")).toBe(18);
    expect(count("conference")).toBe(8);
    expect(count("planning")).toBe(6);
    expect(count("lounge")).toBe(6);
    expect(count("architecture")).toBe(4);
    expect(count("testing")).toBe(4);
    expect(count("review")).toBe(4);
    expect(count("entrance")).toBeGreaterThanOrEqual(4);
    expect(spec.interactions.filter((p) => p.area === "research" && p.role === "look")).toHaveLength(3);
    expect(spec.interactions.filter((p) => p.area === "research" && p.role === "read")).toHaveLength(4);
  });

  it("every point can be reached from the door, and every seat has a free tile beside it", () => {
    const r = reach();
    for (const p of spec.interactions) expect(r.has(`${p.tx},${p.ty}`), `${p.area} ${p.tx},${p.ty}`).toBe(true);
    for (const p of spec.interactions.filter((q) => isSeat(q.tx, q.ty))) {
      const free = (Object.keys(STEP) as Dir[]).some((d) => {
        const [nx, ny] = [p.tx + STEP[d][0], p.ty + STEP[d][1]];
        return !blocked(nx, ny) && !isSeat(nx, ny) && crosses(p.tx, p.ty, d);
      });
      expect(free, `${p.area} seat ${p.tx},${p.ty} is boxed in`).toBe(true);
    }
  });

  it("every sofa seat stands on a seat and is entered from a reachable, allowed side", () => {
    // A sofa half is a seat with edge masks: its back and arms cannot be crossed. If both open sides face a wall, a
    // lamp or another sofa, the spot can never be sat on even though it sits on a `seat: true` tile. Pin that here.
    const standing = reachableStandingTiles();
    const isSofaHalf = (gid: number) => /^sofa_(sw|se|ne|nw)_(far|near)$/.test(name(gid));
    const sofaSeats = spec.interactions.filter((p) => spec.furniture.some((f) => covers(f, p.tx, p.ty) && isSofaHalf(f.gid)));
    expect(sofaSeats.length).toBeGreaterThan(0);
    for (const p of sofaSeats) {
      const seat = spec.furniture.find((f) => covers(f, p.tx, p.ty) && isSofaHalf(f.gid))!;
      expect(isSeat(p.tx, p.ty), `sofa spot ${p.tx},${p.ty} is not on a seat`).toBe(true);
      expect(prop(seat.gid, "facing"), `sofa ${p.tx},${p.ty} art facing`).toBe(p.facing);
      const approach = (Object.keys(STEP) as Dir[]).some((d) => {
        const [nx, ny] = [p.tx + STEP[d][0], p.ty + STEP[d][1]];
        return standing.has(`${nx},${ny}`) && crosses(p.tx, p.ty, d);
      });
      expect(approach, `sofa seat ${p.tx},${p.ty} has no reachable approach tile on an allowed side`).toBe(true);
    }
  });

  it("the arrival point is Reception's first point, by the front edge", () => {
    const first = spec.interactions.find((p) => p.area === "entrance")!;
    expect(spec.interactions[0]).toBe(first);
    expect([first.tx, first.ty]).toEqual([DOOR.tx, DOOR.ty]);
    expect(DOOR.ty).toBe(H - 1);
  });

  it("has its own plan: four quadrants round a walkway cross, not the old banded plan", () => {
    const at = (id: string) => spec.areas.find((a) => a.name === id)!;
    const quadrant = (id: string) => `${at(id).tx < 9 ? "left" : "right"}-${at(id).ty < 9 ? "back" : "front"}`;
    expect(quadrant("research")).toBe("left-back");
    expect(quadrant("lounge")).toBe("left-back");
    expect(quadrant("engineering")).toBe("right-back");
    expect(quadrant("conference")).toBe("left-front");
    expect(quadrant("planning")).toBe("left-front");
    for (const id of ["testing", "review", "architecture", "entrance"]) expect(quadrant(id), id).toBe("right-front");
  });

  it("is open plan: no half walls, doors or low walls, and no lane markings on the walkway", () => {
    expect(spec.furniture.map((f) => name(f.gid)).filter(isWallPiece)).toEqual([]);
    const floors = new Set(spec.floor.map(name));
    expect([...floors].filter((n) => n.startsWith("floor_walk_lane"))).toEqual([]);
  });

  it("keeps the walkway cross clear", () => {
    for (const f of body) for (let x = f.tx; x < f.tx + f.w; x++) for (let y = f.ty; y < f.ty + f.h; y++) expect(walkway(x, y), `${name(f.gid)} at ${x},${y}`).toBe(false);
    for (const p of spec.interactions) expect(walkway(p.tx, p.ty), `${p.area} ${p.tx},${p.ty}`).toBe(false);
  });

  it("faces every piece one way: desks sw, back-wall pieces sw, left-wall pieces se, right-edge pieces nw", () => {
    for (const f of spec.furniture) {
      const n = name(f.gid);
      if (isWallPiece(n)) continue;
      const facing = prop(f.gid, "facing");
      if (/^(workstation|reading_desk|drafting_table|meeting_table|reception_desk)/.test(n)) expect(facing, `${n} at ${f.tx},${f.ty}`).toBe("sw");
      if (f.ty === 0) expect(facing, `${n} on the back wall`).toBe("sw");
      if (f.tx === 0) expect(facing, `${n} on the left wall`).toBe("se");
      if (f.tx === W - 1 && prop(f.gid, "blocks") === true) expect(facing, `${n} on the right edge`).toBe("nw");
    }
  });

  it("uses only desks with screens, real seats, and no plants or glass", () => {
    const names = spec.furniture.map((f) => name(f.gid));
    expect(names.filter((n) => /^(plant|glass)/.test(n))).toEqual([]);
    expect(names.filter((n) => n === "workstation" || n === "sofa" || /^chair_/.test(n) || n === "review_desk" || n === "test_bench")).toEqual([]);
    for (const f of spec.furniture.filter((g) => /^workstation_/.test(name(g.gid)))) expect(prop(f.gid, "screens"), name(f.gid)).toBeTruthy();
  });
});
