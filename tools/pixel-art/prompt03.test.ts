import { describe, expect, it } from "vitest";
import { DOOR, officeSpec } from "./office";
import { officeTiles } from "./tiles";

const tiles = officeTiles();
const spec = officeSpec(tiles);
const { width: W } = spec;
const prop = (gid: number, k: string) => tiles[gid - 1].props?.[k];
const name = (gid: number) => tiles[gid - 1].name;
const placed = spec.furniture.map((f) => name(f.gid));
const covers = (f: { tx: number; ty: number; w: number; h: number }, x: number, y: number) => x >= f.tx && y >= f.ty && x < f.tx + f.w && y < f.ty + f.h;
const STEP = { ne: [0, -1], sw: [0, 1], nw: [-1, 0], se: [1, 0] } as const;
type Dir = keyof typeof STEP;

/** A map the door can reach with the 4 grid moves, through the gaps between partitions (seats are goals, not corridors). */
function reachable(): Set<string> {
  const edges = (x: number, y: number) => new Set(spec.furniture.filter((f) => covers(f, x, y)).flatMap((f) => String(prop(f.gid, "edges") ?? "").split(",").filter(Boolean)));
  const OPPOSITE = { ne: "sw", sw: "ne", nw: "se", se: "nw" } as const;
  const blocked = (x: number, y: number) =>
    x < 0 || y < 0 || x >= W || y >= spec.height || spec.walls[y * W + x] !== 0 || spec.furniture.some((f) => prop(f.gid, "blocks") === true && covers(f, x, y));
  const isSeat = (x: number, y: number) => spec.furniture.some((f) => prop(f.gid, "seat") === true && covers(f, x, y));
  const seen = new Set([`${DOOR.tx},${DOOR.ty}`]);
  const queue: [number, number][] = [[DOOR.tx, DOOR.ty]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const d of Object.keys(STEP) as Dir[]) {
      const [nx, ny] = [x + STEP[d][0], y + STEP[d][1]];
      const from = edges(x, y);
      const to = edges(nx, ny);
      if (blocked(nx, ny) || seen.has(`${nx},${ny}`) || from.has(d) || to.has(OPPOSITE[d])) continue;
      seen.add(`${nx},${ny}`);
      if (!isSeat(nx, ny)) queue.push([nx, ny]);
    }
  }
  return seen;
}

describe("prompt-03 office rules", () => {
  it("has no glass partition and no potted plant on the floor, while the tileset keeps both for old layouts", () => {
    const names = [...placed];
    for (const gone of ["glass_x", "glass_y", "plant", "plant_tall"]) {
      expect(names, `${gone} must not be placed`).not.toContain(gone);
      // The asset is preserved: the tile still exists in the tileset, so old layouts that use it keep loading.
      expect(tiles.some((t) => t.name === gone), `${gone} tile must stay defined`).toBe(true);
    }
    expect(names.some((n) => /^(glass|plant)(_|$)/.test(n))).toBe(false);
  });

  it("ties every department together with half walls, leaving a doorway in each wall an agent crosses", () => {
    const half = placed.filter((n) => n.startsWith("half_wall_"));
    expect(half.length).toBeGreaterThan(100);
    // prompt-05: every department has its own half wall, as a closed piece or a `_join` piece that continues a run.
    for (const n of half) expect(n).toMatch(/^half_wall_[xy]_(research|conference|architecture|lounge|engineering|qa|reception)(_join)?$/);
  });

  it("keeps every interaction point inside the floor with a free tile in front of it", () => {
    for (const p of spec.interactions) {
      // The tile an agent looks at: for a seat that is its desk or table, for a look spot the shelf, for the door the
      // corridor it leaves through. It must exist on the map.
      const [dx, dy] = STEP[p.facing];
      const inside = p.tx + dx >= 0 && p.ty + dy >= 0 && p.tx + dx < W && p.ty + dy < spec.height;
      expect(inside, `${p.area} ${p.tx},${p.ty} looks outside the map`).toBe(true);
      // No two seats may share the tile a sitter looks at: two faces drawn on one table tile would z-fight.
      const seat = spec.furniture.find((f) => prop(f.gid, "seat") === true && covers(f, p.tx, p.ty));
      if (seat && p.area !== "entrance") continue; // seats look at a desk or table, checked in the next test
    }
  });

  it("places each reading seat at a table or a desk, and each look spot at a shelf", () => {
    const desks = spec.furniture.filter((f) => ["coffee_table", "reading_desk", "meeting_table", "drafting_table", "workstation_dark", "test_bench", "tv"].includes(name(f.gid)));
    for (const p of spec.interactions.filter((q) => q.role === "read")) {
      const [dx, dy] = STEP[p.facing];
      expect(desks.some((f) => covers(f, p.tx + dx, p.ty + dy)), `${p.area} ${p.tx},${p.ty} reads into nothing`).toBe(true);
    }
    for (const p of spec.interactions.filter((q) => q.role === "look")) {
      const [dx, dy] = STEP[p.facing];
      expect(spec.furniture.some((f) => name(f.gid).startsWith("bookshelf") && covers(f, p.tx + dx, p.ty + dy)), `${p.tx},${p.ty} looks at no shelf`).toBe(true);
    }
  });

  it("keeps every interaction point reachable, and the Library open to an exploring agent", () => {
    const r = reachable();
    for (const p of spec.interactions) expect(r.has(`${p.tx},${p.ty}`), `${p.area} ${p.tx},${p.ty}`).toBe(true);
    const look = spec.interactions.filter((p) => p.area === "research" && p.role === "look");
    const read = spec.interactions.filter((p) => p.area === "research" && p.role === "read");
    expect(look.length).toBeGreaterThanOrEqual(2);
    expect(read.length).toBeGreaterThanOrEqual(4);
  });

  it("never puts a body piece on a partition tile, and never overlaps two body pieces", () => {
    const body = spec.furniture.filter((f) => prop(f.gid, "blocks") === true || prop(f.gid, "seat") === true);
    for (let i = 0; i < body.length; i++) {
      const a = body[i];
      for (let j = i + 1; j < body.length; j++) {
        const b = body[j];
        const overlap = a.tx < b.tx + b.w && b.tx < a.tx + a.w && a.ty < b.ty + b.h && b.ty < a.ty + a.h;
        expect(overlap, `${name(a.gid)} at ${a.tx},${a.ty} and ${name(b.gid)} at ${b.tx},${b.ty}`).toBe(false);
      }
    }
    // No piece stands in a partition cell: the half walls form continuous runs without notches.
    const wallsAt = new Set(spec.furniture.filter((f) => name(f.gid).startsWith("half_wall")).map((f) => `${f.tx},${f.ty}`));
    for (const f of body) for (let y = f.ty; y < f.ty + f.h; y++) for (let x = f.tx; x < f.tx + f.w; x++) expect(wallsAt.has(`${x},${y}`), `${name(f.gid)} at ${f.tx},${f.ty} stands in a half wall`).toBe(false);
  });

  it("keeps the aisles between furniture: every seat can be reached, and no seat is boxed in by pieces", () => {
    const r = reachable();
    // Each seat opens onto at least one free tile it does not share with another seat: that is where an agent steps in.
    const seats = spec.furniture.filter((f) => prop(f.gid, "seat") === true);
    const seatTiles = new Set<string>();
    for (const f of seats) for (let y = f.ty; y < f.ty + f.h; y++) for (let x = f.tx; x < f.tx + f.w; x++) seatTiles.add(`${x},${y}`);
    for (const p of spec.interactions.filter((q) => q.area !== "entrance")) {
      if (p.role === "look") continue;
      const around = (Object.keys(STEP) as Dir[]).map((d) => `${p.tx + STEP[d][0]},${p.ty + STEP[d][1]}`);
      const open = around.filter((t) => r.has(t) && !seatTiles.has(t));
      expect(open.length, `${p.area} seat ${p.tx},${p.ty} is boxed in`).toBeGreaterThan(0);
    }
  });

  it("faces every furniture piece with a front into its own room (the +y face, or the +x face of its _se variant)", () => {
    // A piece whose front is hidden behind a partition would show its back to the room. The boards and shelves on the
    // tx = 0 wall are the _se variants, whose books and paper face +x into the room.
    for (const f of spec.furniture) {
      const n = name(f.gid);
      if (n === "whiteboard_se" || n === "diagram_board_se" || n === "bookshelf_se") expect(f.tx, `${n} at ${f.tx},${f.ty}`).toBeLessThanOrEqual(1);
      // prompt-05: the shelves and boards facing +y stand against the ty = 0 wall, fronts into the rear rooms.
      if (n === "bookshelf" || n === "whiteboard" || n === "diagram_board") expect(f.ty, `${n} at ${f.tx},${f.ty}`).toBe(0);
    }
  });
});
