import { describe, expect, it } from "vitest";
import { DOOR, officeSpec } from "./office.ts";
import { officeTiles } from "./tiles.ts";

const tiles = officeTiles();
const spec = officeSpec(tiles);
const { width: W, height: H } = spec;
const prop = (gid: number, k: string) => tiles[gid - 1].props?.[k];
const name = (gid: number) => tiles[gid - 1].name;
const body = spec.furniture.filter((f) => prop(f.gid, "blocks") === true || prop(f.gid, "seat") === true);
const covers = (f: { tx: number; ty: number; w: number; h: number }, x: number, y: number) => x >= f.tx && y >= f.ty && x < f.tx + f.w && y < f.ty + f.h;
const seatAt = (x: number, y: number) => spec.furniture.find((f) => prop(f.gid, "seat") === true && covers(f, x, y));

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

const REQUIRED_AREAS = ["conference", "engineering", "entrance", "lounge", "research"];
const TEN_AREAS = [...REQUIRED_AREAS, "planning", "architecture", "testing", "review", "break"];
/** Tiles a break-room point may stand on: the room's seats, including the bean bag (a seat with no backrest). */
const BREAK_SEATS = ["bean_bag", "armchair_sw", "armchair_se", "armchair_ne", "armchair_nw", "sofa_sw_far", "sofa_sw_near", "sofa_se_far", "sofa_se_near", "task_chair_ne", "task_chair_nw", "task_chair_sw", "task_chair_se"];

const area = (id: string) => spec.areas.find((a) => a.name === id)!;
const areaTiles = (id: string) => {
  const a = area(id);
  return a.w * a.h;
};
/** The stretch of central corridor that once held the navy landmark platform (x17-22, ty10-12); now bare stone floor. */
const inHub = (x: number, y: number) => x >= 17 && x <= 22 && y >= 10 && y <= 12;

describe("office layout", () => {
  it("is 40x26 with the ten departments", () => {
    expect([W, H]).toEqual([40, 26]);
    const names = spec.areas.map((a) => a.name);
    for (const id of REQUIRED_AREAS) expect(names, `required area ${id}`).toContain(id);
    expect([...names].sort()).toEqual([...TEN_AREAS].sort());
  });

  it("furniture never overlaps (glass, rugs, signs and front walls are edge or wall decor)", () => {
    for (let i = 0; i < body.length; i++)
      for (let j = i + 1; j < body.length; j++) {
        const [a, b] = [body[i], body[j]];
        const overlap = a.tx < b.tx + b.w && b.tx < a.tx + a.w && a.ty < b.ty + b.h && b.ty < a.ty + a.h;
        expect(overlap, `${name(a.gid)} at ${a.tx},${a.ty} and ${name(b.gid)} at ${b.tx},${b.ty}`).toBe(false);
      }
  });

  it("every point lies in its area; every seat point is on a seat, and every desk seat faces a workstation", () => {
    for (const p of spec.interactions) {
      const a = spec.areas.find((r) => r.name === p.area)!;
      expect(covers(a, p.tx, p.ty), `${p.area} ${p.tx},${p.ty}`).toBe(true);
      // A "look" point is a standing spot in front of a shelf (prompt-03); every other point is a seat.
      if (p.area !== "entrance" && p.role !== "look") expect(isSeat(p.tx, p.ty), `${p.area} ${p.tx},${p.ty} has no seat`).toBe(true);
      if (p.role === "look") expect(spec.furniture.some((f) => name(f.gid).startsWith("bookshelf") && covers(f, p.tx + STEP[p.facing][0], p.ty + STEP[p.facing][1])), `${p.tx},${p.ty} has no shelf`).toBe(true);
      if (p.area === "engineering") expect(spec.furniture.some((f) => /^workstation_/.test(name(f.gid)) && f.ty === p.ty - 1 && covers(f, p.tx, f.ty)), `${p.tx},${p.ty}`).toBe(true);
    }
  });

  it("every break-room point sits on one of the room's seats", () => {
    const points = spec.interactions.filter((p) => p.area === "break");
    expect(points.length).toBeGreaterThan(0);
    for (const p of points) {
      const s = seatAt(p.tx, p.ty);
      expect(s, `break ${p.tx},${p.ty} has no seat`).toBeDefined();
      expect(BREAK_SEATS, `break ${p.tx},${p.ty} is on ${name(s!.gid)}`).toContain(name(s!.gid));
    }
  });

  it("every point can be reached from the door with 4-way moves, through doorways only", () => {
    const r = reach();
    for (const p of spec.interactions) expect(r.has(`${p.tx},${p.ty}`), `${p.area} ${p.tx},${p.ty}`).toBe(true);
  });

  it("the door is Reception's first point, on the front edge", () => {
    const first = spec.interactions.find((p) => p.area === "entrance")!;
    expect([first.tx, first.ty]).toEqual([DOOR.tx, DOOR.ty]);
    expect(spec.interactions[0]).toBe(first);
    expect([DOOR.tx, DOOR.ty]).toEqual([20, 24]);
    expect(DOOR.ty).toBe(H - 2);
    // The door tile sits in the low front wall, one row below the door point.
    const door = spec.furniture.filter((f) => name(f.gid) === "door_x_cream");
    expect(door, "door_x_cream is placed once").toHaveLength(1);
    expect([door[0].tx, door[0].ty]).toEqual([DOOR.tx, H - 1]);
    expect(prop(door[0].gid, "layer")).toBe("front");
    // Row 25 is the door tile plus 39 low-wall pieces at tx 0-39 (prompt-05: x0 too, so the run meets the back wall).
    const isLowX = (n: string) => n === "front_wall_x_cream" || n === "front_wall_x_cream_join";
    const frontRow = spec.furniture.filter((f) => f.ty === H - 1 && (isLowX(name(f.gid)) || name(f.gid) === "door_x_cream"));
    expect(frontRow).toHaveLength(40);
    const walls = frontRow.filter((f) => isLowX(name(f.gid))).map((f) => f.tx).sort((a, b) => a - b);
    expect(walls).toEqual(Array.from({ length: 40 }, (_, i) => i).filter((tx) => tx !== DOOR.tx));
    // prompt-05: the right front edge has a low wall too, one piece per row on column 39, so the cutaway is closed on
    // both front edges. No other low wall stands anywhere, and the old +x door stays gone.
    const lowY = spec.furniture.filter((f) => name(f.gid) === "front_wall_y_cream" || name(f.gid) === "front_wall_y_cream_join");
    expect(lowY.map((f) => `${f.tx},${f.ty}`)).toEqual(Array.from({ length: H }, (_, ty) => `${W - 1},${ty}`));
    expect(spec.furniture.filter((f) => name(f.gid).startsWith("front_wall_") && f.ty !== H - 1 && f.tx !== W - 1), "no low wall inside the floor").toHaveLength(0);
    expect(spec.furniture.filter((f) => name(f.gid).startsWith("door_") && name(f.gid) !== "door_x_cream"), "the old right-edge door is gone").toHaveLength(0);
  });

  it("stands the ten areas in three bands around a public corridor", () => {
    for (const id of ["research", "planning", "conference", "architecture"]) {
      const a = area(id);
      expect(a.ty, `${id} rear band`).toBeGreaterThanOrEqual(1);
      expect(a.ty + a.h - 1, `${id} rear band`).toBeLessThanOrEqual(8);
    }
    for (const id of ["lounge", "break", "engineering", "testing", "review"]) {
      const a = area(id);
      // prompt-05: the front rooms start on row 13, right behind their wall, so no strip of corridor floor sits inside them.
      expect(a.ty, `${id} front band`).toBe(13);
      expect(a.ty + a.h - 1, `${id} front band`).toBe(21);
    }
    for (const a of spec.areas) {
      const overlapsCorridor = a.ty <= 12 && a.ty + a.h - 1 >= 9;
      expect(overlapsCorridor, `${a.name} claims corridor row 9-12`).toBe(false);
    }
    const entrance = area("entrance");
    expect([entrance.tx, entrance.ty, entrance.w, entrance.h], "Reception is the x13-27, ty 22-24 lobby").toEqual([13, 22, 15, 3]);
    // The corridor is public floor: one continuous walkway from wall to wall, with the dashed lane on row 11 (its centre
    // line), no platform in it and no wall on it.
    for (let ty = 10; ty <= 12; ty++)
      for (let tx = 1; tx < W - 1; tx++) {
        expect(spec.walls[ty * W + tx], `wall on the corridor at ${tx},${ty}`).toBe(0);
        expect(name(spec.floor[ty * W + tx]), `corridor floor at ${tx},${ty}`).toBe(ty === 11 ? "floor_walk_lane" : "floor_walk");
      }
  });

  it("keeps the area rectangles apart and off the outer walls", () => {
    for (const a of spec.areas) {
      expect(a.tx, `${a.name} touches column 0`).toBeGreaterThan(0);
      expect(a.ty, `${a.name} touches row 0`).toBeGreaterThan(0);
      expect(a.ty + a.h - 1, `${a.name} touches row 25`).toBeLessThan(H - 1);
      expect(a.tx + a.w, `${a.name} runs off the map`).toBeLessThanOrEqual(W);
    }
    for (let i = 0; i < spec.areas.length; i++)
      for (let j = i + 1; j < spec.areas.length; j++) {
        const [a, b] = [spec.areas[i], spec.areas[j]];
        const overlap = a.tx < b.tx + b.w && b.tx < a.tx + a.w && a.ty < b.ty + b.h && b.ty < a.ty + a.h;
        expect(overlap, `${a.name} overlaps ${b.name}`).toBe(false);
      }
  });

  it("makes Engineering the largest room by tile count", () => {
    expect(areaTiles("engineering")).toBe(189);
    expect(areaTiles("conference")).toBe(128);
    for (const id of TEN_AREAS) if (id !== "engineering") expect(areaTiles("engineering"), `engineering vs ${id}`).toBeGreaterThan(areaTiles(id));
  });

  it("places 24 Engineering double workstations as 48 seats with clear aisles", () => {
    const engDesks = spec.furniture.filter((f) => /^workstation_/.test(name(f.gid)) && f.ty >= 14 && f.ty <= 21 && f.tx >= 10 && f.tx <= 30);
    const expected: string[] = [];
    for (const ty of [14, 16, 18, 20]) for (const tx of [12, 15, 18, 21, 24, 27]) expected.push(`${tx},${ty},${tx + 1},${ty}`);
    const actual = engDesks.map((f) => `${f.tx},${f.ty},${f.tx + 1},${f.ty}`);
    expect(actual.sort()).toEqual(expected.sort());
    // Every desk covers its two columns; the aisle columns and the chair rows stay clear of desks.
    for (const ty of [14, 15, 16, 17, 18, 19, 20, 21]) for (const tx of [10, 11, 14, 17, 20, 23, 26, 29, 30]) expect(engDesks.some((f) => covers(f, tx, ty)), `desk in the aisle at ${tx},${ty}`).toBe(false);
    for (const f of engDesks) expect([14, 15, 16, 17, 18, 19, 20, 21], `${f.tx},${f.ty}`).toContain(f.ty);
    // Four desk rows, six columns: 24 desks, and the room's 48 points are all Engineering seats.
    expect(engDesks).toHaveLength(24);
    const points = spec.interactions.filter((p) => p.area === "engineering");
    expect(points).toHaveLength(48);
    for (const p of points) expect(isSeat(p.tx, p.ty), `${p.tx},${p.ty}`).toBe(true);
    expect(spec.furniture.filter((f) => name(f.gid) === "task_chair_ne" && f.tx >= 10 && f.tx <= 30 && f.ty >= 15 && f.ty <= 21)).toHaveLength(48);
  });

  it("keeps the whole corridor, rows 10-12, free of body pieces", () => {
    // The hub's furniture was removed at the user's request, so the corridor is open floor from wall to wall: nothing
    // blocks a walk through it, and row 12 stays a clear through-lane.
    for (const f of body)
      for (let y = f.ty; y < f.ty + f.h; y++)
        for (let x = f.tx; x < f.tx + f.w; x++)
          expect(y >= 10 && y <= 12, `${name(f.gid)} at ${x},${y} stands in the corridor`).toBe(false);
  });

  it("leaves the whole corridor bare, with no furniture and no interaction point", () => {
    // The navy platform, its consoles and its chairs were all removed at the user's request, so the corridor is one
    // continuous stone run with nothing standing in it.
    expect(spec.furniture.filter((f) => inHub(f.tx, f.ty))).toHaveLength(0);
    for (const p of spec.interactions) expect(inHub(p.tx, p.ty), `${p.area} point ${p.tx},${p.ty} stands in the corridor`).toBe(false);
  });

  it("draws the half walls in nine exact runs, 141 pieces on 137 tiles", () => {
    const half = spec.furniture.filter((f) => name(f.gid).startsWith("half_wall_"));
    expect(half.length).toBeGreaterThan(100);
    expect(half).toHaveLength(141);
    // Group the pieces by covered cell: four corners hold one piece from each of two runs.
    const cells = new Map<string, Set<string>>();
    for (const f of half) {
      const key = `${f.tx},${f.ty}`;
      const edges = cells.get(key) ?? new Set<string>();
      for (const e of String(prop(f.gid, "edges") ?? "").split(",").filter(Boolean)) edges.add(e);
      cells.set(key, edges);
    }
    expect(cells.size).toBe(137);
    // A run along x blocks the "ne" side, a run along y blocks the "nw" side.
    const xRun = [...cells].filter(([, e]) => e.has("ne")).map(([k]) => k.split(",").map(Number));
    const yRun = [...cells].filter(([, e]) => e.has("nw")).map(([k]) => k.split(",").map(Number));
    // The tile's own name agrees with the edge it blocks, so either grouping gives the same runs.
    for (const f of half) {
      const edges = String(prop(f.gid, "edges") ?? "");
      expect(edges, `${name(f.gid)} at ${f.tx},${f.ty}`).toBe(/^half_wall_x_/.test(name(f.gid)) ? "ne" : "nw");
    }
    const span = (from: number, to: number, gaps: number[] = []) => Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((n) => !gaps.includes(n));
    const rowRun = (ty: number) => xRun.filter(([, y]) => y === ty).map(([x]) => x).sort((a, b) => a - b);
    const colRun = (tx: number) => yRun.filter(([x]) => x === tx).map(([, y]) => y).sort((a, b) => a - b);
    // 35 + 34 + 34 + 9 + 9 + 8 + 8 + 2 + 2 = 141. The row runs start at x0 and the dividers at row 0, so every run meets
    // an outer wall (prompt-05).
    expect(rowRun(9)).toEqual(span(0, 39, [3, 8, 15, 22, 31])); // 35, a doorway into each rear room
    expect(rowRun(13)).toEqual(span(0, 39, [5, 11, 20, 29, 32, 36])); // 34, a doorway into each front room
    expect(rowRun(22)).toEqual(span(0, 39, [5, 11, 17, 23, 29, 34])); // 34, the front band onto the walkways and the lobby
    expect(colRun(11)).toEqual(span(0, 8)); // 9, Research & Planning | Conference
    expect(colRun(27)).toEqual(span(0, 8)); // 9, Conference | Architecture
    expect(colRun(10)).toEqual(span(13, 21, [17])); // 8, Lounge & Break | Engineering
    expect(colRun(31)).toEqual(span(13, 21, [18])); // 8, Engineering | QA & Testing
    expect(colRun(13)).toEqual(span(22, 24, [23])); // 2, left walkway | Reception, with its side door
    expect(colRun(28)).toEqual(span(22, 24, [23])); // 2, Reception | right walkway, with its side door
    for (const [, y] of xRun) expect([9, 13, 22], `${y}`).toContain(y);
    for (const [x] of yRun) expect([10, 11, 13, 27, 28, 31], `${x}`).toContain(x);
    // Four corners take one piece from each of two runs.
    for (const corner of ["10,13", "31,13", "13,22", "28,22"]) expect(cells.get(corner), corner).toEqual(new Set(["ne", "nw"]));
  });

  it("places no glass and no plant", () => {
    const placed = spec.furniture.map((f) => name(f.gid));
    for (const gone of ["glass_x", "glass_y", "plant", "plant_tall"]) expect(placed, `${gone} must not be placed`).not.toContain(gone);
    expect(placed.some((n) => /^(glass|plant)(_|$)/.test(n))).toBe(false);
  });

  it("gives every room at least one point, with the exact counts", () => {
    const counts = Object.fromEntries(TEN_AREAS.map((id) => [id, spec.interactions.filter((p) => p.area === id).length]));
    expect(counts).toEqual({ engineering: 48, conference: 10, planning: 6, architecture: 6, lounge: 8, break: 7, testing: 4, review: 4, entrance: 9, research: 7 });
    for (const id of TEN_AREAS) expect(counts[id], `${id} has no point`).toBeGreaterThan(0);
    const research = spec.interactions.filter((p) => p.area === "research");
    expect(research.filter((p) => p.role === "look")).toHaveLength(3);
    expect(research.filter((p) => p.role === "read")).toHaveLength(4);
  });
});
