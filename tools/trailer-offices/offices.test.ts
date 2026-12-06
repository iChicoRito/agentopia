/**
 * The trailer offices (prompt-22): every office passes the builder's own placement rules and the live office's own
 * layout check, every free cell is reachable from Reception, and the saved file round-trips. The files in
 * `trailer/offices/` are file snapshots: `npx vitest run tools/trailer-offices -u` rewrites them.
 */
import { describe, expect, test } from "vitest";
import { findPath } from "../../src/office/astar";
import { DEFAULT_TSJ, parseLayout } from "../../src/office/layout";
import type { OfficeMap } from "../../src/office/tiled";
import { fromTmj, toTmj } from "../../src/sandbox/format";
import { check } from "../../src/sandbox/grid";
import { docToOffice, officeToDoc } from "../../src/sandbox/resolve";
import { overlaps } from "../../src/sandbox/rooms";
import { Builder, OFFICES } from "./offices";

/** Cells reachable from Reception's first spot, by the same steps the live office routes with. */
function reachable(map: OfficeMap): Set<number> {
  const start = map.interactions.find((p) => p.area === "entrance")!;
  const seen = new Set([start.ty * map.width + start.tx]);
  const queue = [[start.tx, start.ty]];
  while (queue.length) {
    const [x, y] = queue.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height || map.isBlocked(nx, ny) || !map.crosses(x, y, dx, dy)) continue;
      const i = ny * map.width + nx;
      if (!seen.has(i)) seen.add(i), queue.push([nx, ny]);
    }
  }
  return seen;
}

describe.each(OFFICES.map((spec) => [spec.name, spec] as const))("%s", (_, spec) => {
  const b = new Builder(spec);
  spec.build(b);
  const office = b.office;
  const text = toTmj(officeToDoc(office));

  test("every asset passes the builder's placement check", () => {
    const refused = office.assets
      .map((a) => ({ a, c: check(office, a.asset, a.facing, a.tx, a.ty, a.uid) }))
      .filter(({ c }) => !c.ok)
      .map(({ a, c }) => `${a.asset} ${a.facing} at ${a.tx},${a.ty}: ${c.reason}`);
    expect(refused).toEqual([]);
  });

  test("rooms do not overlap and stay inside the office", () => {
    const bad: string[] = [];
    office.rooms.forEach((r, i) => {
      if (r.tx < 0 || r.ty < 0 || r.tx + r.w > office.width || r.ty + r.h > office.height) bad.push(`${r.area} outside`);
      office.rooms.slice(i + 1).forEach((s) => overlaps(r, s) && bad.push(`${r.area} overlaps ${s.area}`));
    });
    expect(bad).toEqual([]);
  });

  test("the live office accepts it: required rooms, spots on free cells, all reachable from Reception", () => {
    const r = parseLayout(text, DEFAULT_TSJ);
    expect("errors" in r ? r.errors : []).toEqual([]);
  });

  test("every free cell is reachable (no walled-off pockets)", () => {
    const r = parseLayout(text, DEFAULT_TSJ);
    if (!("map" in r)) throw new Error("layout refused");
    const { map } = r;
    const seen = reachable(map);
    const pockets: string[] = [];
    for (let y = 0; y < map.height; y++)
      for (let x = 0; x < map.width; x++) if (!map.isBlocked(x, y) && !seen.has(y * map.width + x)) pockets.push(`${x},${y}`);
    expect(pockets).toEqual([]);
  });

  test("every spot is reached from Reception without crossing another seat (the route an agent takes)", () => {
    const r = parseLayout(text, DEFAULT_TSJ);
    if (!("map" in r)) throw new Error("layout refused");
    const { map } = r;
    const door = map.interactions.find((p) => p.area === "entrance")!;
    const crossing = map.interactions.filter((p) => {
      // CharacterController.route: every seat is blocked except the goal and the one the agent starts from.
      const own = (x: number, y: number) => (x === p.tx && y === p.ty) || (x === door.tx && y === door.ty);
      const grid = { width: map.width, height: map.height, crosses: map.crosses, isBlocked: (x: number, y: number) => map.isBlocked(x, y) || (map.isSeat(x, y) && !own(x, y)) };
      return !findPath(grid, door, p);
    });
    expect(crossing.map((p) => `${p.area} ${p.tx},${p.ty}`)).toEqual([]);
  });

  test("the saved file loads back into the builder unchanged", () => {
    const parsed = fromTmj(text);
    if (!("doc" in parsed)) throw new Error(parsed.errors.join("; "));
    const back = docToOffice(parsed.doc, spec.name);
    if (!("office" in back)) throw new Error(back.errors.join("; "));
    expect(back.office.assets.length).toBe(office.assets.length);
    expect(back.office.rooms).toEqual(office.rooms);
    expect(toTmj(officeToDoc(back.office))).toBe(text);
  });

  test("file", async () => {
    await expect(text).toMatchFileSnapshot(`../../trailer/offices/${spec.name}.tmj`);
  });
});

test("ten distinct offices", () => {
  expect(OFFICES.length).toBeGreaterThanOrEqual(10);
  expect(new Set(OFFICES.map((o) => o.name)).size).toBe(OFFICES.length);
});
