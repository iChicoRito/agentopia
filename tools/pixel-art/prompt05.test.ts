import { describe, expect, it } from "vitest";
import { HALF_THEMES } from "./furniture";
import { DOOR, LANE_ROW, officeSpec, WING_LANE_ROW } from "./office";
import { officeTiles, PROMPT05_PROPS } from "./tiles";

const tiles = officeTiles();
const spec = officeSpec(tiles);
const { width: W, height: H } = spec;
const name = (gid: number) => tiles[gid - 1].name;
const prop = (gid: number, k: string) => tiles[gid - 1].props?.[k];
const byName = (n: string) => tiles.find((t) => t.name === n)!;
const covers = (f: { tx: number; ty: number; w: number; h: number }, x: number, y: number) => x >= f.tx && y >= f.ty && x < f.tx + f.w && y < f.ty + f.h;
const areaAt = (x: number, y: number) => spec.areas.find((a) => covers(a, x, y))?.name;
/** The seven visual rooms: three of them carry two area ids. */
const ROOM: Record<string, string> = { research: "research", planning: "research", conference: "conference", architecture: "architecture", lounge: "lounge", break: "lounge", engineering: "engineering", testing: "qa", review: "qa", entrance: "reception" };
const roomAt = (x: number, y: number): string | undefined => ROOM[areaAt(x, y) ?? ""];
const isBand = (x: number, y: number) => x === 0 || y === 0;
const floorKind = (x: number, y: number) => name(spec.floor[y * W + x]).replace(/^floor_/, "").replace(/_(l|r|lr)$/, "");

/**
 * The room a wall piece on a tile's back ("x") or left ("y") edge belongs to: the room on its tile (the side the camera
 * sees), else the room behind it; a piece in the wall band looks one tile along its run.
 */
function roomOfWall(side: "x" | "y", tx: number, ty: number): string | undefined {
  const along = side === "x" ? [tx + 1, ty] : [tx, ty + 1];
  const candidates = side === "x" ? [[tx, ty], [tx, ty - 1], along, [along[0], along[1] - 1]] : [[tx, ty], [tx - 1, ty], along, [along[0] - 1, along[1]]];
  return candidates.map(([x, y]) => roomAt(x, y)).find(Boolean);
}

type Piece = { side: "x" | "y"; theme: string; join: boolean; tx: number; ty: number };
const halfWalls: Piece[] = spec.furniture
  .filter((f) => name(f.gid).startsWith("half_wall_"))
  .map((f) => {
    const m = /^half_wall_([xy])_([a-z]+?)(_join)?$/.exec(name(f.gid));
    if (!m) throw new Error(`unthemed half wall ${name(f.gid)} at ${f.tx},${f.ty}`);
    return { side: m[1] as "x" | "y", theme: m[2], join: !!m[3], tx: f.tx, ty: f.ty };
  });

describe("prompt-05 office: continuous themed walls, walkways and room props", () => {
  it("joins a half wall to the piece before it only when that piece continues the same run in the same theme", () => {
    for (const p of halfWalls) {
      const before = halfWalls.some((q) => q.side === p.side && q.theme === p.theme && (p.side === "x" ? q.tx === p.tx - 1 && q.ty === p.ty : q.tx === p.tx && q.ty === p.ty - 1));
      expect(p.join, `${p.side} ${p.theme} at ${p.tx},${p.ty}`).toBe(before);
    }
  });

  it("dresses each half wall in the room it encloses (the room the camera sees, between two rooms)", () => {
    for (const p of halfWalls) expect(p.theme, `${p.side} piece at ${p.tx},${p.ty}`).toBe(roomOfWall(p.side, p.tx, p.ty));
  });

  it("puts a door in every doorway, in its wall's style, shut in the map with an open twin", () => {
    const doors = spec.furniture.filter((f) => name(f.gid).startsWith("room_door_"));
    // With its doors counted, every run is whole: a wall piece or a door on every one of its tiles.
    const has = (side: "x" | "y", x: number, y: number) =>
      halfWalls.some((p) => p.side === side && p.tx === x && p.ty === y) || doors.some((f) => f.tx === x && f.ty === y && name(f.gid).startsWith(`room_door_${side}_`));
    for (const ty of [9, 13, 22]) for (let tx = 0; tx < W; tx++) expect(has("x", tx, ty), `${tx},${ty}`).toBe(true);
    for (const [tx, from, to] of [[11, 0, 8], [27, 0, 8], [10, 13, 21], [31, 13, 21], [13, 22, 24], [28, 22, 24]])
      for (let ty = from; ty <= to; ty++) expect(has("y", tx, ty), `${tx},${ty}`).toBe(true);
    expect(doors).toHaveLength(21);
    for (const f of doors) {
      const n = name(f.gid);
      const m = /^room_door_([xy])_([a-z]+)$/.exec(n);
      expect(m, n).not.toBeNull();
      expect(m![2], `${n} at ${f.tx},${f.ty}`).toBe(roomOfWall(m![1] as "x" | "y", f.tx, f.ty));
      expect(prop(f.gid, "open"), n).toBe(`${n}_open`);
      expect(prop(f.gid, "door"), n).toBe(m![1] === "x" ? "ne" : "nw");
      expect(tiles.some((t) => t.name === `${n}_open`), n).toBe(true);
    }
    // The main entrance has its glass door in the frame.
    const entrance = spec.furniture.filter((f) => name(f.gid) === "entrance_door");
    expect(entrance.map((f) => [f.tx, f.ty])).toEqual([[DOOR.tx, H - 1]]);
    expect(prop(entrance[0].gid, "open")).toBe("entrance_door_open");
  });

  it("gives every visual room one floor up to its walls, and every public tile the walkway with its dashed lanes", () => {
    const floors = new Map<string, Set<string>>();
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const room = roomAt(x, y);
        if (room) floors.set(room, (floors.get(room) ?? new Set()).add(floorKind(x, y)));
        else if (!isBand(x, y)) expect(["walk", "walk_lane", "walk_lane_mid"], `public floor at ${x},${y}`).toContain(floorKind(x, y));
      }
    expect(Object.fromEntries([...floors].map(([room, kinds]) => [room, [...kinds]]))).toEqual({
      research: ["carpet"], conference: ["navy"], architecture: ["slate"], lounge: ["cream"], engineering: ["wood"], qa: ["lab"], reception: ["blue"],
    });
    // The corridor's lane runs its whole length on the centre line; each front walkway has one through its middle row.
    for (let x = 1; x < W; x++) expect(floorKind(x, LANE_ROW), `corridor lane at ${x}`).toBe("walk_lane");
    for (let x = 1; x < W; x++) if (!roomAt(x, WING_LANE_ROW)) expect(floorKind(x, WING_LANE_ROW), `walkway lane at ${x}`).toBe("walk_lane_mid");
  });

  it("themes the tall back walls per room, starts each room's stretch at a pilaster, and makes the wall band solid", () => {
    expect(name(spec.walls[0])).toBe("wall_corner_research");
    const theme = (x: number, y: number) => roomAt(x, y) ?? "hall";
    const check = (gid: number, expected: string, starts: boolean, at: string) => {
      const m = /^wall_[xy]_([a-z]+?)(_win|_edge)?$/.exec(name(gid));
      expect(m, `${name(gid)} at ${at}`).not.toBeNull();
      expect(m![1], at).toBe(expected);
      expect(m![2] === "_edge", `${name(gid)} at ${at}`).toBe(starts);
    };
    // The corner piece before tx 1 and ty 1 is Research & Planning's.
    for (let x = 1; x < W; x++) check(spec.walls[x], theme(x, 1), theme(x, 1) !== (x === 1 ? "research" : theme(x - 1, 1)), `${x},0`);
    for (let y = 1; y < H; y++) check(spec.walls[y * W], theme(1, y), theme(1, y) !== (y === 1 ? "research" : theme(1, y - 1)), `0,${y}`);
    for (const gid of spec.walls) if (gid) expect(prop(gid, "blocks"), name(gid)).toBe(true);
  });

  it("closes both front edges with seamless low walls, outlined only where a run starts and beside the door", () => {
    const low = spec.furniture.filter((f) => name(f.gid).startsWith("front_wall_"));
    expect(low).toHaveLength(W - 1 + H);
    for (const f of low) {
      const n = name(f.gid);
      const start = n.startsWith("front_wall_x") ? f.tx === 0 || f.tx === DOOR.tx + 1 : f.ty === 0;
      expect(n.endsWith("_join"), `${n} at ${f.tx},${f.ty}`).toBe(!start);
    }
  });

  it("stands every new prop in the room it serves, its front open to that room, and nothing new in a walkway", () => {
    const HOME: Record<string, string[]> = {
      card_catalog: ["research"], globe: ["research"], filing_cabinet: ["research", "engineering"], credenza: ["conference"],
      plan_cabinet: ["architecture"], model_table: ["architecture"], vending_machine: ["lounge"], standing_lamp: ["lounge"],
      printer: ["engineering"], device_rack: ["qa"], bug_board: ["qa"], waiting_bench: ["reception"],
    };
    /** Props used from the front: that side must stay free. */
    const USED = new Set(["card_catalog", "filing_cabinet", "credenza", "plan_cabinet", "vending_machine", "printer", "device_rack", "bug_board", "waiting_bench"]);
    const blocking = spec.furniture.filter((f) => prop(f.gid, "blocks") === true || prop(f.gid, "seat") === true);
    for (const asset of PROMPT05_PROPS) {
      const placed = spec.furniture.filter((f) => prop(f.gid, "asset") === asset);
      expect(placed.length, `${asset} is placed`).toBeGreaterThan(0);
      for (const f of placed) {
        const facing = String(prop(f.gid, "facing"));
        const front: [number, number][] = facing === "sw" ? Array.from({ length: f.w }, (_, i) => [f.tx + i, f.ty + f.h])
          : facing === "ne" ? Array.from({ length: f.w }, (_, i) => [f.tx + i, f.ty - 1])
            : facing === "se" ? Array.from({ length: f.h }, (_, i) => [f.tx + f.w, f.ty + i])
              : Array.from({ length: f.h }, (_, i) => [f.tx - 1, f.ty + i]);
        const room = roomAt(f.tx, f.ty) ?? roomAt(...front[0]);
        expect(HOME[asset], `${name(f.gid)} at ${f.tx},${f.ty} stands in ${room}`).toContain(room);
        for (const [x, y] of front) {
          expect(roomAt(x, y), `${name(f.gid)} at ${f.tx},${f.ty} faces out of its room`).toBe(room);
          if (USED.has(asset)) expect(blocking.some((b) => b !== f && covers(b, x, y)), `${name(f.gid)} at ${f.tx},${f.ty} faces a piece at ${x},${y}`).toBe(false);
        }
      }
    }
    // The corridor and the walkways hold no body piece at all.
    for (const f of blocking)
      for (let y = f.ty; y < f.ty + f.h; y++)
        for (let x = f.tx; x < f.tx + f.w; x++) expect(!roomAt(x, y) && !isBand(x, y), `${name(f.gid)} at ${x},${y} stands in a walkway`).toBe(false);
  });

  it("keeps the tile behind every desk's monitors clear, so nothing is crammed against a desk", () => {
    const blocks = spec.furniture.filter((f) => prop(f.gid, "blocks") === true);
    for (const desk of spec.furniture.filter((f) => /^workstation_/.test(name(f.gid))))
      for (let x = desk.tx; x < desk.tx + desk.w; x++) expect(blocks.some((b) => covers(b, x, desk.ty - 1)), `behind the desk at ${desk.tx},${desk.ty}`).toBe(false);
  });

  it("gives every department its own PC desk style, and Engineering three team pods", () => {
    const styleAt = (x: number, y: number) => name(spec.furniture.find((f) => /^workstation_/.test(name(f.gid)) && covers(f, x, y))!.gid);
    for (const ty of [14, 16, 18, 20]) {
      // Pods of two desk columns: oak at x12-16, white at x18-22, slate at x24-28.
      for (const tx of [12, 15]) expect(styleAt(tx, ty), `${tx},${ty}`).toBe("workstation_oak");
      for (const tx of [18, 21]) expect(styleAt(tx, ty), `${tx},${ty}`).toBe("workstation_white");
      for (const tx of [24, 27]) expect(styleAt(tx, ty), `${tx},${ty}`).toBe("workstation_slate");
    }
    for (const ty of [16, 19]) {
      expect(styleAt(32, ty), `QA testing desk at 32,${ty}`).toBe("workstation_test");
      expect(styleAt(35, ty), `QA review desk at 35,${ty}`).toBe("workstation_review");
    }
    // The plain dark workstation stays in the tileset for old layouts but no longer stands in the office.
    expect(spec.furniture.some((f) => name(f.gid) === "workstation_dark")).toBe(false);
  });

  it("draws a joined piece without the outline its closed twin has at the shared end", () => {
    // Outline shades are the darkest of each ramp (index 3 of 4). Count them in the two image columns at the joining end:
    // the run's start is the left edge for an x wall and the right edge for a y wall.
    const outlineAt = (n: string, fromLeft: boolean) => {
      const g = byName(n).grid;
      let count = 0;
      for (const dx of [0, 1])
        for (let y = 0; y < g.height; y++) {
          const c = g.get(fromLeft ? dx : g.width - 1 - dx, y);
          if (c >= 0 && c % 4 === 3) count++;
        }
      return count;
    };
    for (const theme of HALF_THEMES)
      for (const [side, fromLeft] of [["x", true], ["y", false]] as const) {
        const closed = outlineAt(`half_wall_${side}_${theme}`, fromLeft);
        expect(outlineAt(`half_wall_${side}_${theme}_join`, fromLeft), `half_wall_${side}_${theme}_join`).toBeLessThan(closed / 2);
      }
    for (const side of ["x", "y"] as const) expect(outlineAt(`front_wall_${side}_cream_join`, side === "x")).toBeLessThan(outlineAt(`front_wall_${side}_cream`, side === "x") / 2);
  });
});
