import { describe, expect, it } from "vitest";
import { DEFAULT_MAP } from "../office/layout";
import { mapBounds, tileToScreen } from "../office/iso";
import { gidOfView, tileMeta } from "./catalog";
import { newOffice } from "./presets";
import { officeToDoc } from "./resolve";
import { drawList } from "./picture";

const doc = (w: number, h: number) => officeToDoc(newOffice("pic", w, h, "startup"));

describe("office pictures", () => {
  it("draws_the_floor_then_the_walls_then_the_furniture", () => {
    const d = doc(8, 8);
    const chair = gidOfView("task_chair", "ne")!;
    const mat = gidOfView("mat", "sw")!;
    d.furniture = [
      { gid: chair, tx: 3, ty: 3, w: 1, h: 1, uid: 1 },
      { gid: mat, tx: 2, ty: 5, w: 2, h: 1, uid: 2 },
    ];
    const { draws } = drawList(d);
    const walls = d.walls.filter(Boolean).length;
    expect(draws.slice(0, 64).every((x, i) => x.gid === d.floor[i])).toBe(true);
    expect(draws.slice(64, 64 + walls).every((x) => d.walls.includes(x.gid))).toBe(true);
    // The mat is a ground object: before every other object, wherever it stands.
    const rest = draws.slice(64 + walls).map((x) => x.gid);
    expect(rest[0]).toBe(mat);
    // The chair, then its backrest over whoever sits in it.
    expect(rest.slice(1)).toEqual([chair, tileMeta(chair)!.front]);
  });

  it("anchors_each_tile_at_its_footprints_front_corner_inside_the_picture", () => {
    const d = doc(8, 8);
    const { bounds, draws } = drawList(d);
    expect(bounds).toEqual(mapBounds(8, 8));
    const first = draws[0];
    const p = tileToScreen(1, 1);
    expect(first.x).toBe(p.x - tileMeta(first.gid)!.ax - bounds.x);
    expect(first.y).toBe(p.y - tileMeta(first.gid)!.ay - bounds.y);
  });

  it("centres_a_small_office_in_a_bigger_frame_so_sizes_compare", () => {
    const small = drawList(doc(12, 12), { width: 32, height: 24 });
    const alone = drawList(doc(12, 12));
    expect(small.bounds).toEqual(mapBounds(32, 24));
    const dx = small.draws[0].x - alone.draws[0].x;
    expect(dx).toBe(Math.round((small.bounds.w - alone.bounds.w) / 2));
    // A frame smaller than the office never crops it.
    expect(drawList(doc(40, 40), { width: 32, height: 24 }).bounds).toEqual(mapBounds(40, 40));
  });

  it("draws_a_live_map_too", () => {
    const { draws } = drawList(DEFAULT_MAP);
    expect(draws.length).toBeGreaterThan(DEFAULT_MAP.width * DEFAULT_MAP.height);
  });
});
