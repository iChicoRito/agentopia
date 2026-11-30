import { describe, expect, it } from "vitest";
import defaultTmj from "../assets/office/default.tmj?raw";
import { FLOORS, assetById, endGid, floorGids, gidOfView, wallPieces } from "./catalog";
import { docToOffice, officeToDoc } from "./resolve";
import { fromTmj, toTmj } from "./format";
import { OFFICE_TYPES } from "./presets";
import { OFFICE_MAX_SIDE, type OfficeDoc, type PlacedAsset, type SandboxOffice, type WallPaint } from "./types";

const gid = (asset: string, facing: "sw" | "se" | "ne" | "nw") => gidOfView(asset, facing)!;
const SOFA_FAR_SW = gid("sofa_far", "sw");
const SOFA_NEAR_SW = gid("sofa_near", "sw");

/** An office with the type's floor everywhere and no walls or assets; the caller fills them in. */
function office(width: number, height: number, floor = "floor_wood", type: SandboxOffice["type"] = "blank"): SandboxOffice {
  return {
    name: "Test office",
    type,
    width,
    height,
    floor: new Array(width * height).fill(floor),
    walls: new Array(width * height).fill(null),
    assets: [],
    nextUid: 1,
    rooms: [],
  };
}

/** A wall on every row-0 and column-0 cell, no windows. */
function wallsAll(office: SandboxOffice, theme: string): SandboxOffice {
  office.walls = office.walls.map((_, i) => (i % office.width === 0 || i < office.width ? { theme, window: false } : null));
  return office;
}

const paint = (theme: string, window = false): WallPaint => ({ theme, window });

/** Sort assets by uid so a legitimately different order still compares equal. */
const normalise = (office: SandboxOffice): SandboxOffice => ({
  ...office,
  assets: [...office.assets].sort((a, b) => a.uid - b.uid),
});

const read = (doc: OfficeDoc) => {
  const result = docToOffice(doc, "Test office");
  if ("errors" in result) throw new Error(`unexpected errors: ${result.errors.join("; ")}`);
  return result.office;
};

const errorsOf = (doc: OfficeDoc): string[] => {
  const result = docToOffice(doc, "Test office");
  if (!("errors" in result)) throw new Error("expected errors, got an office");
  return result.errors;
};

describe("officeToDoc and docToOffice", () => {
  it("joins matching partitions to their low corner and saves short doors alongside painted back walls", () => {
    const theme = "glazed_brick";
    const o = wallsAll(office(8, 8, "floor_glazed_mosaic"), theme);
    o.assets = [
      { uid: 1, asset: "half_wall_corner_glazed_brick", facing: "sw", tx: 2, ty: 2 },
      { uid: 2, asset: "half_wall_glazed_brick", facing: "sw", tx: 3, ty: 2 },
      { uid: 3, asset: "half_wall_glazed_brick", facing: "se", tx: 2, ty: 3 },
      { uid: 4, asset: "room_door_glazed_brick", facing: "sw", tx: 3, ty: 0 },
    ];
    o.nextUid = 5;
    const doc = officeToDoc(o);
    expect(doc.furniture.map(({ gid }) => gid)).toEqual([
      gid("half_wall_corner_glazed_brick", "sw"), gid("half_wall_glazed_brick_join", "sw"),
      gid("half_wall_glazed_brick_join", "se"), gid("room_door_glazed_brick", "sw"),
    ]);
    expect(doc.walls[3]).toBe(wallPieces(theme)!.plain.sw);
    expect(doc.furniture.some((piece) => piece.coveredWall !== undefined)).toBe(false);
    const decoded = fromTmj(toTmj(doc));
    if ("errors" in decoded) throw new Error(decoded.errors.join(", "));
    expect(read(decoded.doc)).toEqual(o);
  });

  it("fits a door on each back-wall run and a corner at the junction, and restores the covered paint after reopening", () => {
    const theme = "glazed_brick";
    const o = wallsAll(office(8, 8, "floor_glazed_mosaic"), theme);
    o.walls[2] = paint(theme, true);
    o.assets = [
      { uid: 1, asset: "wall_door_glazed_brick", facing: "sw", tx: 2, ty: 0 },
      { uid: 2, asset: "wall_door_glazed_brick", facing: "se", tx: 0, ty: 2 },
      { uid: 3, asset: "wall_corner_glazed_brick", facing: "sw", tx: 0, ty: 0 },
      { uid: 4, asset: "wall_door_glazed_brick", facing: "nw", tx: 0, ty: 4 },
    ];
    o.nextUid = 5;
    const doc = officeToDoc(o);
    expect(doc.furniture.map((entry) => entry.gid)).toEqual(o.assets.map((a) => gid(a.asset, a.facing)));
    expect(doc.walls[2]).toBe(0);
    expect(doc.walls[16]).toBe(0);
    expect(doc.walls[0]).toBe(0);
    expect(doc.walls[32]).toBe(wallPieces(theme)!.plain.se);
    const decoded = fromTmj(toTmj(doc));
    if ("errors" in decoded) throw new Error(decoded.errors.join(", "));
    const reopened = read(decoded.doc);
    expect(reopened).toEqual(o);
    reopened.assets = [];
    expect(officeToDoc(reopened).walls[2]).toBe(wallPieces(theme)!.win.sw);
    expect(officeToDoc(reopened).walls[0]).toBe(wallPieces(theme)!.corner.sw);
  });

  it("round_trips_hand_built_offices", () => {
    const cases: SandboxOffice[] = [];

    // Every floor material, with the edge tiles at the last row, last column and corner.
    for (const f of FLOORS) {
      const o = office(12, 8, f.id);
      o.assets = [{ uid: 1, asset: "workstation_oak", facing: "sw", tx: 2, ty: 3 }];
      o.nextUid = 2;
      cases.push(o);
    }

    // The preset shapes.
    const startup = wallsAll(office(12, 12, "floor_wood", "startup"), "lounge");
    startup.assets = [
      { uid: 1, asset: "chair", facing: "se", tx: 3, ty: 3 },
      { uid: 2, asset: "task_chair", facing: "nw", tx: 4, ty: 5 },
      { uid: 3, asset: "sofa_pair", facing: "sw", tx: 6, ty: 7 },
    ];
    startup.nextUid = 4;
    cases.push(startup);
    cases.push(wallsAll(office(20, 20, "floor_carpet", "corporate"), "conference"));
    cases.push(wallsAll(office(32, 24, "floor_slate", "studio"), "architecture"));

    // 1x1: outside the office side range, so it is written but refused on the way back (see the next test).
    const tiny = wallsAll(office(1, 1), "research");
    cases.push(tiny);

    for (const input of cases) {
      const doc = officeToDoc(input);
      expect(doc.width).toBe(input.width);
      expect(doc.height).toBe(input.height);
      expect(doc.floor).toHaveLength(input.width * input.height);
      expect(doc.walls).toHaveLength(input.width * input.height);
      expect(doc.officeType).toBe(input.type);
      if (input.width < 8) continue;
      const back = read(doc);
      expect(normalise(back)).toEqual(normalise(input));
      expect(back.nextUid).toBe(Math.max(0, ...input.assets.map((a) => a.uid)) + 1);
    }
  });

  it("writes_a_one_by_one_office_but_refuses_to_read_one", () => {
    const doc = officeToDoc(wallsAll(office(1, 1), "research"));
    // One cell is both the last row and the last column, so it takes the _lr tile.
    expect(doc.floor).toEqual([floorGids("floor_wood")!.lr]);
    expect(doc.walls).toEqual([wallPieces("research")!.corner.sw]);
    // OFFICE_MIN_SIDE is 8: a 1x1 office cannot be opened, so this is the shortest possible office.
    expect(errorsOf(doc)[0]).toBe(`the office is 1×1 tiles: offices are 8 to 48 tiles a side`);
  });

  it("loses_a_window_that_falls_on_an_edge_cell", () => {
    // A theme change starts an `_edge`; the edge tile has no window, so the flag cannot survive.
    const o = office(12, 8);
    o.walls[0] = paint("research");
    o.walls[1] = paint("conference", true);
    const doc = officeToDoc(o);
    expect(doc.walls[1]).toBe(wallPieces("conference")!.edge!.sw);
    const back = read(doc);
    expect(back.walls[1]).toEqual({ theme: "conference", window: false });
    // Expected: the doc holds tiles, not the user's window flag. Only `_win` tiles read back as windows.
  });

  it("loses_a_window_at_the_corner_too_and_reads_any_facing", () => {
    // The corner piece has no window variant either.
    const o = office(12, 8);
    o.walls[0] = paint("research", true);
    o.walls[1] = paint("research");
    const doc = officeToDoc(o);
    expect(doc.walls[0]).toBe(wallPieces("research")!.corner.sw);
    expect(read(doc).walls[0]).toEqual({ theme: "research", window: false });
    // Reading accepts the same theme's piece from any facing, not just the cell's own.
    doc.walls[1] = wallPieces("research")!.plain.ne;
    expect(read(doc).walls[1]).toEqual({ theme: "research", window: false });
    doc.walls[1] = wallPieces("research")!.win.nw;
    expect(read(doc).walls[1]).toEqual({ theme: "research", window: true });
  });

  it("starts_an_edge_where_the_theme_changes", () => {
    const o = office(12, 8);
    o.walls[0] = paint("research");
    o.walls[1] = paint("research");
    o.walls[2] = paint("conference");
    o.walls[3] = paint("conference");
    o.walls[12] = paint("lounge");
    o.walls[24] = paint("lounge");
    const doc = officeToDoc(o);
    const p = (theme: string) => wallPieces(theme)!;
    expect(doc.walls[0]).toBe(p("research").corner.sw); // the corner piece at (0,0)
    expect(doc.walls[1]).toBe(p("research").plain.sw); // the first cell after the corner keeps its theme
    expect(doc.walls[2]).toBe(p("conference").edge!.sw); // the first cell of a new stretch
    expect(doc.walls[3]).toBe(p("conference").plain.sw);
    expect(doc.walls[12]).toBe(p("lounge").edge!.se); // column 0 uses the se pieces
    expect(doc.walls[24]).toBe(p("lounge").plain.se);
  });

  it("changes_to_the_corner_theme_do_not_need_an_edge", () => {
    const o = office(12, 8);
    o.walls[0] = paint("research");
    o.walls[1] = paint("hall");
    o.walls[2] = paint("research"); // back to the corner's theme: a change, so `_edge`
    const doc = officeToDoc(o);
    expect(doc.walls[2]).toBe(wallPieces("research")!.edge!.sw);
  });

  it("keeps_plain_where_a_legacy_theme_changes", () => {
    // blue and cream have no `_edge` tile: the plain (or window) piece stands in.
    for (const theme of ["blue", "cream"]) {
      const o = office(12, 8);
      o.walls[0] = paint("research");
      o.walls[1] = paint(theme);
      o.walls[2] = paint(theme, true);
      const doc = officeToDoc(o);
      expect(wallPieces(theme)!.edge).toBeNull();
      expect(doc.walls[1]).toBe(wallPieces(theme)!.plain.sw);
      expect(doc.walls[2]).toBe(wallPieces(theme)!.win.sw);
      expect(read(doc).walls[1]).toEqual({ theme, window: false });
      expect(read(doc).walls[2]).toEqual({ theme, window: true });
    }
  });

  it("writes_a_window_only_inside_a_run", () => {
    const o = office(12, 8);
    o.walls[0] = paint("hall");
    o.walls[1] = paint("hall", true);
    o.walls[2] = paint("hall");
    const doc = officeToDoc(o);
    expect(doc.walls[1]).toBe(wallPieces("hall")!.win.sw);
    expect(doc.walls[2]).toBe(wallPieces("hall")!.plain.sw);
    expect(read(doc).walls[1]).toEqual({ theme: "hall", window: true });
  });

  it("keeps_the_wall_run_going_across_an_empty_cell", () => {
    // A null cell draws 0 but does not change the previous theme for the cell after it.
    const o = office(12, 8);
    o.walls[0] = paint("research");
    o.walls[1] = paint("research");
    o.walls[2] = null;
    o.walls[3] = paint("research", true);
    o.walls[4] = paint("conference");
    const doc = officeToDoc(o);
    expect(doc.walls[1]).toBe(wallPieces("research")!.plain.sw);
    expect(doc.walls[2]).toBe(0);
    expect(doc.walls[3]).toBe(wallPieces("research")!.win.sw);
    expect(doc.walls[4]).toBe(wallPieces("conference")!.edge!.sw);
  });

  it("joins_half_walls_that_continue_along_row_0", () => {
    const o = office(12, 8);
    o.assets = [
      { uid: 1, asset: "half_wall_qa", facing: "sw", tx: 1, ty: 0 },
      { uid: 2, asset: "half_wall_qa", facing: "sw", tx: 2, ty: 0 },
      { uid: 3, asset: "half_wall_qa", facing: "sw", tx: 4, ty: 0 }, // a gap at x3: no join
    ];
    o.nextUid = 4;
    const furniture = officeToDoc(o).furniture;
    expect(furniture.map((f) => f.gid)).toEqual([gid("half_wall_qa", "sw"), gid("half_wall_qa_join", "sw"), gid("half_wall_qa", "sw")]);
    expect(read(officeToDoc(o)).assets).toHaveLength(3);
  });

  it("joins_half_walls_that_continue_a_corner_arm", () => {
    const o = office(12, 8);
    o.assets = [
      { uid: 1, asset: "half_wall_corner_qa", facing: "sw", tx: 3, ty: 3 },
      { uid: 2, asset: "half_wall_qa", facing: "sw", tx: 4, ty: 3 }, // back-edge arm runs on to +x
      { uid: 3, asset: "half_wall_qa", facing: "se", tx: 3, ty: 4 }, // left-edge arm runs on to +y
      { uid: 4, asset: "half_wall_qa", facing: "ne", tx: 4, ty: 3 + 2 }, // no corner behind it
      { uid: 5, asset: "half_wall_lounge", facing: "se", tx: 3, ty: 4 }, // another theme: no join
    ];
    o.nextUid = 6;
    expect(officeToDoc(o).furniture.map((f) => f.gid)).toEqual([
      gid("half_wall_corner_qa", "sw"),
      gid("half_wall_qa_join", "sw"),
      gid("half_wall_qa_join", "se"),
      gid("half_wall_qa", "ne"),
      gid("half_wall_lounge", "se"),
    ]);
    expect(read(officeToDoc(o)).assets).toHaveLength(5);
  });

  it("gives_half_walls_that_meet_at_a_corner_end_pieces", () => {
    const o = office(12, 8);
    const end = (code: string, facing: "sw" | "se") => endGid("half_wall_qa", facing, code)!;
    o.assets = [
      // The front wall (sw, row 4) and the right wall (se, column 3) meet at the outer corner (3,4): v.
      { uid: 1, asset: "half_wall_qa", facing: "sw", tx: 1, ty: 4 },
      { uid: 2, asset: "half_wall_qa", facing: "sw", tx: 2, ty: 4 },
      { uid: 3, asset: "half_wall_qa", facing: "se", tx: 3, ty: 2 },
      { uid: 4, asset: "half_wall_qa", facing: "se", tx: 3, ty: 3 },
      // The left wall (se, column 1) ends on the front wall's first piece: c on sw (1,4), s on se (1,3).
      { uid: 5, asset: "half_wall_qa", facing: "se", tx: 1, ty: 3 },
      { uid: 6, asset: "half_wall_lounge", facing: "se", tx: 5, ty: 3 }, // another theme: never a corner
    ];
    o.nextUid = 7;
    expect(officeToDoc(o).furniture.map((f) => f.gid)).toEqual([
      end("cn", "sw"),
      end("jv", "sw"),
      gid("half_wall_qa", "se"),
      end("jv", "se"),
      end("ns", "se"),
      gid("half_wall_lounge", "se"),
    ]);
    // End pieces read back as the plain asset.
    expect(read(officeToDoc(o)).assets.map((a) => [a.asset, a.facing, a.tx, a.ty])).toEqual(o.assets.map((a) => [a.asset, a.facing, a.tx, a.ty]));
  });

  it("joins_half_walls_that_continue_along_column_0", () => {
    const o = office(12, 8);
    o.assets = [
      { uid: 1, asset: "half_wall_reception", facing: "se", tx: 0, ty: 1 },
      { uid: 2, asset: "half_wall_lounge", facing: "se", tx: 0, ty: 2 },
    ];
    o.nextUid = 3;
    // The ids differ: no join. Same id and facing: join.
    expect(officeToDoc(o).furniture.map((f) => f.gid)).toEqual([gid("half_wall_reception", "se"), gid("half_wall_lounge", "se")]);
    o.assets[0] = { uid: 1, asset: "half_wall_lounge", facing: "se", tx: 0, ty: 1 };
    expect(officeToDoc(o).furniture.map((f) => f.gid)).toEqual([gid("half_wall_lounge", "se"), gid("half_wall_lounge_join", "se")]);
    expect(read(officeToDoc(o)).assets.map((a) => [a.asset, a.tx, a.ty])).toEqual([
      ["half_wall_lounge", 0, 1],
      ["half_wall_lounge", 0, 2],
    ]);
  });

  it("joins_a_front_wall_run_and_never_a_legacy_one", () => {
    const o = office(12, 8);
    o.assets = [
      { uid: 1, asset: "front_wall_cream", facing: "sw", tx: 1, ty: 0 },
      { uid: 2, asset: "front_wall_cream", facing: "sw", tx: 2, ty: 0 },
      { uid: 3, asset: "front_wall_blue", facing: "sw", tx: 4, ty: 0 },
      { uid: 4, asset: "front_wall_blue", facing: "sw", tx: 5, ty: 0 },
      { uid: 5, asset: "half_wall_blue", facing: "sw", tx: 7, ty: 0 },
      { uid: 6, asset: "half_wall_blue", facing: "sw", tx: 8, ty: 0 },
    ];
    o.nextUid = 7;
    expect(officeToDoc(o).furniture.map((f) => f.gid)).toEqual([
      gid("front_wall_cream", "sw"),
      gid("front_wall_cream_join", "sw"),
      gid("front_wall_blue", "sw"),
      gid("front_wall_blue", "sw"),
      gid("half_wall_blue", "sw"),
      gid("half_wall_blue", "sw"),
    ]);
  });

  it("writes_the_sofa_as_two_objects_sharing_a_uid", () => {
    const o = office(12, 8);
    o.assets = [
      { uid: 1, asset: "sofa_pair", facing: "sw", tx: 2, ty: 3 },
      { uid: 2, asset: "sofa_pair", facing: "se", tx: 8, ty: 2 },
    ];
    o.nextUid = 3;
    const furniture = officeToDoc(o).furniture;
    expect(furniture.slice(0, 2).map((f) => [f.gid, f.tx, f.ty, f.uid])).toEqual([
      [SOFA_FAR_SW, 2, 3, 1],
      [SOFA_NEAR_SW, 3, 3, 1],
    ]);
    expect(furniture.slice(2).map((f) => [f.gid, f.tx, f.ty, f.uid])).toEqual([
      [gid("sofa_far", "se"), 8, 2, 2],
      [gid("sofa_near", "se"), 8, 3, 2],
    ]);
    // Two drawn objects, one placed asset per sofa.
    expect(read(officeToDoc(o)).assets).toEqual([
      { uid: 1, asset: "sofa_pair", facing: "sw", tx: 2, ty: 3 },
      { uid: 2, asset: "sofa_pair", facing: "se", tx: 8, ty: 2 },
    ]);
  });

  it("refuses_a_lone_sofa_half", () => {
    const doc = officeToDoc(office(12, 8));
    doc.furniture = [{ gid: SOFA_FAR_SW, tx: 2, ty: 3, w: 1, h: 1, uid: 1 }];
    expect(errorsOf(doc)).toEqual(["a sofa half at 2,3 has no partner"]);
  });

  it("turns_a_stored_join_and_an_open_door_back_into_their_asset", () => {
    const doc = officeToDoc(office(12, 8));
    doc.furniture = [
      { gid: gid("half_wall_qa_join", "sw"), tx: 1, ty: 0, w: 1, h: 1, uid: 1 },
      { gid: gid("room_door_qa_open", "sw"), tx: 3, ty: 0, w: 1, h: 1, uid: 2 },
    ];
    doc.walls[0] = wallPieces("research")!.corner.sw;
    expect(read(doc).assets).toEqual([
      { uid: 1, asset: "half_wall_qa", facing: "sw", tx: 1, ty: 0 },
      { uid: 2, asset: "room_door_qa", facing: "sw", tx: 3, ty: 0 },
    ]);
  });

  it("always_writes_doors_shut", () => {
    const o = office(12, 8);
    o.assets = [{ uid: 1, asset: "room_door_research", facing: "sw", tx: 1, ty: 0 }];
    o.nextUid = 2;
    expect(officeToDoc(o).furniture[0].gid).toBe(gid("room_door_research", "sw"));
    expect(officeToDoc(o).furniture.some((f) => f.gid === gid("room_door_research_open", "sw"))).toBe(false);
  });

  it("picks_the_floor_edge_tile_from_the_cell", () => {
    const o = office(12, 8, "floor_lab");
    const g = floorGids("floor_lab")!;
    const doc = officeToDoc(o);
    const at = (tx: number, ty: number) => doc.floor[ty * 12 + tx];
    expect(at(0, 0)).toBe(g.base);
    expect(at(11, 7)).toBe(g.lr); // the corner: both last row and last column
    expect(at(5, 7)).toBe(g.l); // the last row
    expect(at(11, 4)).toBe(g.r); // the last column
    expect(at(3, 4)).toBe(g.base);
    // Reading maps all four tiles back to the material.
    expect(read(doc).floor.every((id) => id === "floor_lab")).toBe(true);
  });

  it("falls_back_to_the_first_floor_material", () => {
    const o = office(12, 8, "floor_nope");
    expect(officeToDoc(o).floor[0]).toBe(floorGids(FLOORS[0].id)!.base);
    expect(officeToDoc(o).floor.every((g) => g !== 0)).toBe(true);
  });

  it("reads_the_walls_and_leaves_the_rest_of_the_grid_null", () => {
    const o = wallsAll(office(12, 8), "lounge");
    o.walls[1 * 12 + 1] = paint("hall"); // off the back rows: ignored on the way out? No, written as 0.
    const doc = officeToDoc(o);
    expect(doc.walls[13]).toBe(0);
    const back = read(doc);
    expect(back.walls[13]).toBeNull();
    expect(back.walls[0]).toEqual({ theme: "lounge", window: false });
    // A hand-made file may hold a wall theme in the middle of the grid: that is an error.
    doc.walls[5 * 12 + 5] = wallPieces("hall")!.plain.sw;
    expect(errorsOf(doc)).toContain("tile 297 at 5,5 stands off the back rows");
  });

  it("refuses_each_broken_document_without_throwing", () => {
    const bad: [string, (doc: OfficeDoc) => void][] = [
      ["a floor gid in the walls", (d) => (d.walls[1] = floorGids("floor_wood")!.base)],
      ["a front overlay as furniture", (d) => d.furniture.push({ gid: 60, tx: 2, ty: 2, w: 1, h: 1, uid: 1 })],
      ["an unknown gid as furniture", (d) => d.furniture.push({ gid: 9999, tx: 2, ty: 2, w: 1, h: 1, uid: 1 })],
      ["a tile outside the office", (d) => d.furniture.push({ gid: gid("chair", "sw"), tx: 20, ty: 2, w: 1, h: 1, uid: 1 })],
      ["a stored size that disagrees with the tile", (d) => d.furniture.push({ gid: gid("chair", "sw"), tx: 2, ty: 2, w: 9, h: 9, uid: 1 })],
    ];
    // The stored-size case is not broken: the tile's footprint wins.
    for (const [name, damage] of bad) {
      const doc = officeToDoc(office(12, 8));
      damage(doc);
      if (name === "a stored size that disagrees with the tile") {
        expect(read(doc).assets).toEqual([{ uid: 1, asset: "chair", facing: "sw", tx: 2, ty: 2 }]);
        continue;
      }
      expect(errorsOf(doc).length, name).toBeGreaterThan(0);
    }
  });

  it("refuses_a_bad_shape_without_throwing", () => {
    const doc = officeToDoc(office(12, 8));
    const cases: OfficeDoc[] = [
      { ...doc, width: 3 },
      { ...doc, height: 100 },
      { ...doc, floor: [1, 2, 3] },
      { ...doc, walls: [] },
      { ...doc, width: 12.5 },
    ];
    for (const d of cases) expect(errorsOf(d).length).toBeGreaterThan(0);
  });

  it("maps_an_unknown_office_type_to_blank", () => {
    const doc = officeToDoc({ ...office(12, 8), type: "lab" });
    expect(read(doc).type).toBe("lab");
    // The contract: an unknown type maps to "blank" and is not an error, so the office still loads.
    doc.officeType = "spaceship";
    expect(read(doc).type).toBe("blank");
  });

  it("keeps_every_preset_type", () => {
    // Iterates the real preset list, so a sixth office type cannot silently be downgraded to "blank".
    for (const preset of OFFICE_TYPES) {
      const doc = officeToDoc({ ...office(12, 8), type: preset.id });
      expect(read(doc).type, preset.id).toBe(preset.id);
    }
  });

  it("gives_fresh_uids_to_objects_without_one", () => {
    const doc = officeToDoc(office(12, 8));
    doc.furniture = [
      { gid: gid("chair", "sw"), tx: 1, ty: 1, w: 1, h: 1, uid: 5 },
      { gid: gid("chair", "se"), tx: 2, ty: 1, w: 1, h: 1, uid: null },
      { gid: gid("chair", "ne"), tx: 3, ty: 1, w: 1, h: 1, uid: null },
    ];
    const back = read(doc);
    // Fresh uids continue after the highest uid in the file, in document order.
    expect(back.assets.map((a) => [a.asset, a.facing, a.uid])).toEqual([
      ["chair", "sw", 5],
      ["chair", "se", 6],
      ["chair", "ne", 7],
    ]);
    expect(back.nextUid).toBe(8);
  });

  it("has_next_uid_one_when_the_office_has_no_assets", () => {
    expect(read(officeToDoc(office(12, 8))).nextUid).toBe(1);
  });

  it("keeps_every_uid_through_a_round_trip", () => {
    const o = office(20, 20, "floor_stone", "corporate");
    o.assets = [
      { uid: 3, asset: "meeting_table", facing: "se", tx: 2, ty: 2 },
      { uid: 7, asset: "armchair", facing: "nw", tx: 9, ty: 12 },
      { uid: 11, asset: "sofa_pair", facing: "nw", tx: 15, ty: 3 },
      { uid: 12, asset: "plant", facing: "sw", tx: 1, ty: 18 },
    ];
    o.nextUid = 13;
    const back = read(officeToDoc(o));
    expect(back.assets.map((a) => a.uid)).toEqual([3, 7, 11, 12]);
    expect(back.nextUid).toBe(13);
    const uids = back.assets.flatMap((a: PlacedAsset) => [a.uid]);
    expect(new Set(uids).size).toBe(uids.length);
    expect(assetById(back.assets[2].asset)!.id).toBe("sofa_pair");
    expect(OFFICE_MAX_SIDE).toBe(48);
  });
});

// ---- P4 fixes: hand-made and copied files must load (W4's cross-review of resolve.ts)

describe("docToOffice accepts hand-made furniture arrangements", () => {
  /** The shipped default office as a saved file: it holds the sofa as two unpaired halves and no uids at all. */
  it("loads_the_shipped_default_office_sofa_without_uid", () => {
    const tmj = JSON.parse(defaultTmj);
    // A copied file only has the two map properties added; its furniture keeps the halves separate, as Tiled wrote them.
    tmj.properties = [
      { name: "officeType", type: "string", value: "startup" },
      { name: "formatVersion", type: "int", value: 1 },
    ];
    const parsed = fromTmj(JSON.stringify(tmj));
    if ("errors" in parsed) throw new Error(`unexpected errors: ${parsed.errors.join("; ")}`);
    const made = docToOffice(parsed.doc, "default");
    if ("errors" in made) throw new Error(`unexpected errors: ${made.errors.join("; ")}`);
    // Four halves in the map = two sofas, each written as one asset.
    const sofas = made.office.assets.filter((a) => a.asset === "sofa_pair");
    expect(sofas.map((a) => [a.facing, a.tx, a.ty])).toEqual([["sw", 2, 5], ["se", 1, 6]]);
    expect(new Set(made.office.assets.map((a) => a.uid)).size).toBe(made.office.assets.length);
  });

  it("pairs_a_sofa_split_across_two_uids", () => {
    const doc = officeToDoc(office(12, 8));
    doc.furniture = [
      { gid: SOFA_FAR_SW, tx: 2, ty: 3, w: 1, h: 1, uid: 1 },
      { gid: SOFA_NEAR_SW, tx: 3, ty: 3, w: 1, h: 1, uid: 5 },
    ];
    expect(read(doc).assets).toEqual([{ uid: 1, asset: "sofa_pair", facing: "sw", tx: 2, ty: 3 }]);
  });

  it("pairs_a_sofa_whose_halves_have_no_uid", () => {
    const doc = officeToDoc(office(12, 8));
    doc.furniture = [
      { gid: SOFA_FAR_SW, tx: 2, ty: 3, w: 1, h: 1, uid: null },
      { gid: SOFA_NEAR_SW, tx: 3, ty: 3, w: 1, h: 1, uid: null },
    ];
    const back = read(doc);
    expect(back.assets).toEqual([{ uid: 1, asset: "sofa_pair", facing: "sw", tx: 2, ty: 3 }]);
    expect(back.nextUid).toBe(2);
  });

  it("loads_two_unrelated_assets_that_share_one_uid", () => {
    const doc = officeToDoc(office(12, 8));
    doc.furniture = [
      { gid: gid("chair", "sw"), tx: 2, ty: 2, w: 1, h: 1, uid: 9 },
      { gid: gid("bean_bag", "sw"), tx: 6, ty: 2, w: 1, h: 1, uid: 9 },
    ];
    const back = read(doc);
    // The first keeps its uid; the other gets a fresh one so its identity stays unique.
    expect(back.assets.map((a) => [a.asset, a.uid])).toEqual([["chair", 9], ["bean_bag", 10]]);
    expect(back.nextUid).toBe(11);
  });

  it("refuses_a_sign_that_hangs_off_its_side", () => {
    // A sign is a wall item: sw hangs on row 0 only, se on column 0 only (grid.ts's placement rule).
    const at = (asset: string, facing: "sw" | "se", tx: number, ty: number) => {
      const doc = officeToDoc(office(12, 8));
      doc.furniture = [{ gid: gid(asset, facing), tx, ty, w: 1, h: 1, uid: 1 }];
      return doc;
    };
    expect(errorsOf(at("sign_code", "sw", 5, 5))).toEqual(["a sign at 5,5 must hang on row 0 (sw) or column 0 (se)"]);
    expect(errorsOf(at("sign_code", "se", 4, 0))).toEqual(["a sign at 4,0 must hang on row 0 (sw) or column 0 (se)"]);
    // The right sides load.
    expect(read(at("sign_code", "sw", 5, 0)).assets[0]).toMatchObject({ asset: "sign_code", facing: "sw", tx: 5, ty: 0 });
    expect(read(at("sign_code", "se", 0, 4)).assets[0]).toMatchObject({ asset: "sign_code", facing: "se", tx: 0, ty: 4 });
    // The ne/nw twins a hand-made file may hold get the same line, not "is not furniture".
    const ne = officeToDoc(office(12, 8));
    ne.furniture = [{ gid: gid("sign_code", "ne"), tx: 1, ty: 1, w: 1, h: 1, uid: 1 }];
    expect(errorsOf(ne)).toEqual(["a sign at 1,1 must hang on row 0 (sw) or column 0 (se)"]);
  });

  it("gives_a_bad_uid_a_fresh_one_instead_of_poisoning_next_uid", () => {
    for (const bad of [-3, 0, 1.5, 2_147_483_648, 3e9, Number.NaN]) {
      const doc = officeToDoc(office(12, 8));
      doc.furniture = [{ gid: gid("chair", "sw"), tx: 2, ty: 2, w: 1, h: 1, uid: bad }];
      const back = read(doc);
      expect(back.assets[0].uid, String(bad)).toBe(1);
      expect(back.nextUid, String(bad)).toBe(2);
    }
    // The largest allowed uid is still honoured.
    const doc = officeToDoc(office(12, 8));
    doc.furniture = [{ gid: gid("chair", "sw"), tx: 2, ty: 2, w: 1, h: 1, uid: 2_147_483_647 }];
    expect(read(doc).assets[0].uid).toBe(2_147_483_647);
  });
});

describe("rooms in the doc (ADR-0017)", () => {
  it("carries_the_rooms_both_ways_as_copies", () => {
    const o = { ...office(10, 10), rooms: [{ area: "lounge" as const, tx: 1, ty: 1, w: 3, h: 2 }] };
    const doc = officeToDoc(o);
    expect(doc.areas).toEqual(o.rooms);
    // A copy: editing the doc must never reach the office in the store.
    expect(doc.areas[0]).not.toBe(o.rooms[0]);
    const back = docToOffice(doc, "x");
    expect("errors" in back).toBe(false);
    if ("errors" in back) return;
    expect(back.office.rooms).toEqual(o.rooms);
  });

  it("reads_a_doc_without_rooms_as_an_office_without_rooms", () => {
    const doc = officeToDoc(office(10, 10));
    const back = docToOffice({ ...doc, areas: undefined as unknown as OfficeDoc["areas"] }, "x");
    expect("errors" in back ? back.errors : back.office.rooms).toEqual([]);
  });
});
