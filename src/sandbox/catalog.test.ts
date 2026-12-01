import { describe, expect, it } from "vitest";
import {
  ASSETS,
  ATLAS_SIZE,
  FLOORS,
  FRONT_TILES,
  SOFA_HALVES,
  TILE_VIEWS,
  WALL_THEMES,
  assetById,
  assetOfGid,
  bothJoinGid,
  cornerJoinGid,
  faceOfGid,
  floorById,
  floorGids,
  forwardJoinGid,
  frontGid,
  gidOfView,
  joinGid,
  openGid,
  tileRect,
  tileSize,
  wallPiece,
  wallPieces,
  wallThemeById,
} from "./catalog";
import type { CategoryId, Facing } from "./types";

const FACINGS: readonly Facing[] = ["sw", "se", "ne", "nw"];

/** Every tile in the tileset, with the bucket it came from. A gid in two buckets is a bug. */
function ledger(): Map<number, string> {
  const out = new Map<number, string>();
  const add = (gid: number, bucket: string) => {
    expect(out.has(gid), `gid ${gid} appears twice: ${out.get(gid)} and ${bucket}`).toBe(false);
    out.set(gid, bucket);
  };
  for (const t of TILE_VIEWS) add(t.gid, "asset view");
  for (const t of SOFA_HALVES) add(t.gid, "sofa half");
  for (const t of FRONT_TILES) add(t.gid, "front");
  for (const f of FLOORS) {
    const g = floorGids(f.id)!;
    for (const gid of [g.base, g.l, g.r, g.lr]) add(gid, "floor");
  }
  for (const w of WALL_THEMES) {
    const p = wallPieces(w.id)!;
    for (const facing of FACINGS) {
      add(p.plain[facing], "wall plain");
      add(p.win[facing], "wall win");
      add(p.corner[facing], "wall corner");
      if (p.edge) add(p.edge[facing], "wall edge");
    }
  }
  for (const a of ASSETS)
    for (const facing of FACINGS) {
      const j = joinGid(a.id, facing);
      if (j !== undefined) add(j, "join");
      const f = forwardJoinGid(a.id, facing);
      if (f !== undefined) add(f, "join forward");
      const b = bothJoinGid(a.id, facing);
      if (b !== undefined) add(b, "join both");
      if (a.family === "half_wall_corner")
        for (const mask of ["x", "y", "xy"]) {
          const c = cornerJoinGid(a.id, mask, facing);
          if (c !== undefined) add(c, "corner join");
        }
      const o = openGid(a.id, facing);
      if (o !== undefined) add(o, "open");
    }
  return out;
}

const countOf = (bucket: string) => [...ledger().values()].filter((b) => b === bucket).length;

describe("catalog", () => {
  it("accounts_for_every_atlas_tile_exactly_once", () => {
    const all = ledger();
    // 416 joint variants appended for prompt-16 follow-up 2 (128 forward + 128 both twins + 160 corner variants),
    // plus the 224 corner variants that join behind arms, appended later so no saved id moved.
    const tileCount = 3096 + (FRONT_TILES.length - 32) + 416 + 224;
    expect(all.size).toBe(tileCount);
    expect([...all.keys()].sort((a, b) => a - b)).toEqual(Array.from({ length: tileCount }, (_, i) => i + 1));
    expect(countOf("asset view")).toBe(1844); // Includes the half-wall end pieces.
    expect(countOf("sofa half")).toBe(8);
    expect(countOf("floor")).toBe(184);
    expect(countOf("wall plain") + countOf("wall win") + countOf("wall corner") + countOf("wall edge")).toBe(664);
    expect(countOf("join")).toBe(132);
    expect(countOf("join forward")).toBe(128);
    expect(countOf("join both")).toBe(128);
    expect(countOf("corner join")).toBe(384);
    expect(countOf("open")).toBe(232);
    expect(countOf("front")).toBeGreaterThan(32);
    expect(ATLAS_SIZE.width).toBeLessThanOrEqual(4096);
    expect(ATLAS_SIZE.height).toBeLessThanOrEqual(4096);
  });

  it("has_the_ledger_counts_per_wall_kind", () => {
    expect(countOf("wall plain")).toBe(168); // 42 themes x 4 facings
    expect(countOf("wall win")).toBe(168);
    expect(countOf("wall edge")).toBe(160); // The two legacy themes have none.
    expect(countOf("wall corner")).toBe(168);
  });

  it("keeps_legacy_assets_available_alongside_new_assets", () => {
    expect(ASSETS).toHaveLength(350);
    expect(ASSETS.filter((a) => !a.legacy)).toHaveLength(290);
    expect(ASSETS.filter((a) => a.legacy)).toHaveLength(60);
    expect(ASSETS.filter((a) => a.legacy && !a.fitting).map((a) => a.id)).toEqual([
      "half_wall_blue",
      "half_wall_cream",
      "front_wall_blue",
      "door_blue",
      "door_cream",
      "door_x_cream",
      "sofa",
      "glass",
      "plant",
      "plant_tall",
    ]);
  });

  it("has_42_wall_themes_and_2_are_legacy", () => {
    expect(WALL_THEMES).toHaveLength(42);
    expect(WALL_THEMES.filter((w) => w.legacy).map((w) => w.id)).toEqual(["blue", "cream"]);
    expect(WALL_THEMES.filter((w) => !w.legacy).slice(0, 15).map((w) => w.id)).toEqual(["research", "conference", "architecture", "lounge", "hall", "exposed_brick", "timber_slats", "acoustic_panels", "board_formed_concrete", "subway_tile", "corrugated_steel", "wainscoting", "fluted_plaster", "stacked_stone", "perforated_metal"]);
    for (const w of WALL_THEMES) expect(wallPieces(w.id)!.edge === null).toBe(w.legacy);
    expect(wallPieces("nope")).toBeUndefined();
  });

  it("has_46_floor_materials_with_edge_tiles", () => {
    expect(FLOORS).toHaveLength(46);
    for (const f of FLOORS) {
      expect(f.legacy).toBe(false);
      const g = floorGids(f.id)!;
      for (const gid of [g.base, g.l, g.r, g.lr]) expect(tileRect(gid)).not.toBeNull();
      expect(floorById(f.id)).toBe(f);
    }
    expect(floorGids("floor_nope")).toBeUndefined();
    expect(floorById("floor_nope")).toBeUndefined();
  });

  it("keeps_families_equal_in_every_facing", () => {
    const families = new Map<string, (typeof ASSETS)[number][]>();
    for (const a of ASSETS) if (a.family) families.set(a.family, [...(families.get(a.family) ?? []), a]);
    expect([...families.keys()].sort()).toEqual(["board", "desk", "door", "front_wall", "half_wall", "half_wall_corner", "sign"]);
    for (const [id, members] of families) {
      expect(members.length, id).toBeGreaterThan(1);
      for (const facing of FACINGS) {
        // A family may lack a facing (signs hang only on sw/se), but never only part of it.
        const present = members.filter((m) => m.views[facing]);
        expect(present.length === 0 || present.length === members.length, `${id} at ${facing}`).toBe(true);
        if (present.length === 0) continue;
        const sizes = new Set(present.map((m) => `${m.views[facing]!.w}x${m.views[facing]!.h}`));
        expect(sizes.size, `${id} at ${facing}`).toBe(1);
      }
    }
  });

  it("hangs_wall_signs_on_sw_and_se_only", () => {
    const walls = ASSETS.filter((a) => a.layer === "wall");
    expect(walls).toHaveLength(7);
    for (const a of walls) expect(Object.keys(a.views).sort()).toEqual(["se", "sw"]);
    // Every other asset has all four facings.
    for (const a of ASSETS.filter((x) => x.layer !== "wall")) expect(Object.keys(a.views).sort()).toEqual(["ne", "nw", "se", "sw"]);
    expect(ASSETS.filter((a) => a.layer === "ground").map((a) => a.id)).toEqual(["mat"]);
  });

  it("keeps_composite_parts_inside_the_footprint_and_apart", () => {
    for (const a of ASSETS)
      for (const [facing, view] of Object.entries(a.views)) {
        const seen = new Set<string>();
        for (const p of view.parts) {
          expect(p.dx + p.w, `${a.id} at ${facing}`).toBeLessThanOrEqual(view.w);
          expect(p.dy + p.h, `${a.id} at ${facing}`).toBeLessThanOrEqual(view.h);
          expect(tileSize(p.gid)).toEqual({ w: p.w, h: p.h });
          for (let dy = 0; dy < p.h; dy++)
            for (let dx = 0; dx < p.w; dx++) {
              const cell = `${p.dx + dx},${p.dy + dy}`;
              expect(seen.has(cell), `${a.id} covers ${cell} twice`).toBe(false);
              seen.add(cell);
            }
        }
        expect(seen.size).toBe(view.w * view.h);
      }
  });

  it("puts_the_sofa_halves_side_by_side_or_stacked", () => {
    const sofa = assetById("sofa_pair")!;
    expect(sofa.views.sw).toMatchObject({ w: 2, h: 1 });
    expect(sofa.views.se).toMatchObject({ w: 1, h: 2 });
    expect(sofa.views.sw!.parts.map((p) => [p.dx, p.dy])).toEqual([[0, 0], [1, 0]]);
    expect(sofa.views.se!.parts.map((p) => [p.dx, p.dy])).toEqual([[0, 0], [0, 1]]);
    expect(sofa.views.ne!.parts.map((p) => [p.dx, p.dy])).toEqual([[0, 0], [1, 0]]);
    expect(sofa.views.nw!.parts.map((p) => [p.dx, p.dy])).toEqual([[0, 0], [0, 1]]);
    expect(sofa.layer).toBe("object");
    expect(sofa.family).toBeNull();
  });

  it("has_every_category_covered", () => {
    const ids: CategoryId[] = ["floors", "walls", "seating", "furniture", "decor", "equipment"];
    for (const id of ids) {
      // `floors` is not an ASSETS category: the panel's Floors tab is filled from FLOORS.
      const n = id === "floors" ? FLOORS.length : ASSETS.filter((a) => a.category === id).length;
      expect(n, id).toBeGreaterThan(0);
    }
    expect(ASSETS.some((a) => a.category === "floors")).toBe(false);
    expect(ASSETS.filter((a) => a.category === "walls")).toHaveLength(154); // Earlier pieces plus 75 low pieces.
    expect(ASSETS.filter((a) => a.category === "seating")).toHaveLength(41);
    expect(ASSETS.filter((a) => a.category === "furniture")).toHaveLength(60);
    expect(ASSETS.filter((a) => a.category === "decor")).toHaveLength(52);
    expect(ASSETS.filter((a) => a.category === "equipment")).toHaveLength(43);
  });

  it("labels_are_short_and_unique", () => {
    const labels = new Set<string>();
    const ids = new Set<string>();
    for (const a of ASSETS) {
      expect(a.label.length, a.id).toBeGreaterThan(0);
      if (!a.fitting) expect(a.label.length, a.id).toBeLessThanOrEqual(24);
      expect(labels.has(a.label), `two assets are called "${a.label}"`).toBe(false);
      expect(ids.has(a.id), `two assets share the id ${a.id}`).toBe(false);
      labels.add(a.label);
      ids.add(a.id);
    }
    expect(assetById("workstation_oak")!.label).toBe("Oak desk");
    expect(assetById("sign_code")!.label).toBe("</> sign");
    expect(assetById("sofa_pair")!.label).toBe("Sofa");
  });

  it("looks_up_assets_and_rectangles", () => {
    expect(assetById("chair")!.label).toBe("Chair");
    expect(assetById("nope")).toBeUndefined();
    expect(wallThemeById("lounge")!.label).toBe("Lounge");
    expect(wallThemeById("nope")).toBeUndefined();
    expect(tileRect(0)).toBeNull();
    const tileCount = ledger().size;
    expect(tileRect(tileCount + 1)).toBeNull();
    expect(tileSize(0)).toBeNull();
    for (let gid = 1; gid <= tileCount; gid++) {
      const r = tileRect(gid)!;
      expect(r.w).toBeGreaterThan(0);
      expect(r.h).toBeGreaterThan(0);
    }
  });

  it("maps_gids_back_to_their_asset", () => {
    for (const a of ASSETS)
      for (const [facing, view] of Object.entries(a.views)) {
        for (const p of view.parts) {
          // A theme gid is not a panel asset. The composite's halves keep their own tileset asset id.
          if (wallPiece(p.gid)) expect(assetOfGid(p.gid)).toBeUndefined();
          else if (a.id === "sofa_pair") expect(["sofa_far", "sofa_near"]).toContain(assetOfGid(p.gid));
          else expect(assetOfGid(p.gid)).toBe(a.id);
          expect(faceOfGid(p.gid)?.facing).toBe(facing);
        }
      }
    // A join maps to its twin-less asset, an open and a front to their asset.
    expect(assetOfGid(joinGid("half_wall_qa", "sw")!)).toBe("half_wall_qa");
    expect(assetOfGid(openGid("room_door_qa", "sw")!)).toBe("room_door_qa");
    expect(assetOfGid(frontGid("armchair", "sw")!)).toBe("armchair");
    expect(assetOfGid(0)).toBeUndefined();
    expect(faceOfGid(joinGid("half_wall_qa", "sw")!)).toEqual({ asset: "half_wall_qa", facing: "sw" });
    expect(gidOfView("room_door_qa", "sw")).toBe(497);
    expect(gidOfView("sofa_pair", "sw")).toBeUndefined();
    expect(gidOfView("nope", "sw")).toBeUndefined();
    // The legacy half walls have no join twin.
    expect(joinGid("half_wall_blue", "sw")).toBeUndefined();
    expect(joinGid("front_wall_blue", "sw")).toBeUndefined();
    expect(joinGid("front_wall_cream", "sw")).toBe(332);
  });
});
