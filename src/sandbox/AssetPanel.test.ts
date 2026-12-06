import { describe, expect, it } from "vitest";
import { isSwatchActive, isVariantActive, logoThemeGroups, slotTool, variantTool, wallGroupOf, wallGroupsOf } from "./AssetPanel";
import { ASSETS, WALL_THEMES, assetById } from "./catalog";
import { THEME_GROUPS } from "../ui/logo/logoCore";
import type { CatalogAsset, Tool } from "./types";

const place: Tool = { kind: "place", asset: "workstation_oak", facing: "se" };
const paint: Tool = { kind: "paint", asset: "workstation_oak" };

describe("the asset panel's logo theme groups", () => {
  it("shows Classic then Agentopia Office, each theme exactly once", () => {
    const groups = logoThemeGroups();
    expect(groups.map((g) => g.label)).toEqual(["Classic", "Agentopia Office"]);
    expect(groups.map((g) => g.themes.length)).toEqual([50, 15]);
    const ids = groups.flatMap((g) => g.themes.map((t) => t.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("hq");
    expect(ids).toContain("golden");
  });

  it("keeps the kit's group order and shows every theme's name", () => {
    const groups = logoThemeGroups();
    expect(groups.map((g) => g.themes.map((t) => t.id))).toEqual([THEME_GROUPS.classic, THEME_GROUPS.office]);
    for (const group of groups) for (const theme of group.themes) expect(theme.label).not.toBe(theme.id);
  });
});

describe("the asset panel's paint strip", () => {
  it("keeps_placing_when_a_variant_is_clicked_mid_placement", () => {
    // W4: clicking a variant under `place` used to arm `paint` and drop the ghost (store.ts clears it for a
    // non-place tool). With nothing of the family placed yet it must stay a placement, same facing.
    expect(variantTool(place, "workstation_dark")).toEqual({ kind: "place", asset: "workstation_dark", facing: "se" });
    // Every other tool still arms the brush.
    expect(variantTool(paint, "workstation_white")).toEqual({ kind: "paint", asset: "workstation_white" });
    expect(variantTool({ kind: "select" }, "workstation_white")).toEqual({ kind: "paint", asset: "workstation_white" });
    expect(variantTool({ kind: "floor", material: "floor_wood" }, "workstation_white")).toEqual({ kind: "paint", asset: "workstation_white" });
    expect(variantTool({ kind: "wall", theme: "hall", window: false }, "workstation_white")).toEqual({ kind: "paint", asset: "workstation_white" });
  });

  it("arms_the_brush_once_a_piece_of_that_family_stands_in_the_office", () => {
    // Phase 5 item 6: a placed desk must be repaintable from the strip. With one placed, a variant click arms
    // `paint` even under the place tool — otherwise the strip could never reach the brush (no other control sets it).
    expect(variantTool(place, "workstation_dark", true)).toEqual({ kind: "paint", asset: "workstation_dark" });
    // And an unarmed tool behaves as before.
    expect(variantTool({ kind: "select" }, "workstation_dark", true)).toEqual({ kind: "paint", asset: "workstation_dark" });
  });

  it("presses_the_swatch_only_for_place", () => {
    expect(isSwatchActive(place, "workstation_oak")).toBe(true);
    // Under the brush the same asset must not also mark its list swatch: two tools cannot look like one.
    expect(isSwatchActive(paint, "workstation_oak")).toBe(false);
    expect(isSwatchActive({ kind: "select" }, "workstation_oak")).toBe(false);
    // The floor and wall brushes still mark their own swatches.
    expect(isSwatchActive({ kind: "floor", material: "floor_wood" }, "floor_wood")).toBe(true);
    expect(isSwatchActive({ kind: "wall", theme: "lounge", window: true }, "lounge")).toBe(true);
  });

  it("presses_the_variant_chip_only_for_paint", () => {
    expect(isVariantActive(paint, "workstation_oak")).toBe(true);
    expect(isVariantActive(paint, "workstation_dark")).toBe(false);
    expect(isVariantActive(place, "workstation_oak")).toBe(false);
  });

  it("marks_exactly_one_of_the_swatch_and_the_chip", () => {
    // The state W4 reproduced: under paint the swatch and the chip were both pressed for one asset.
    for (const tool of [place, paint]) {
      const both = isSwatchActive(tool, "workstation_oak") && isVariantActive(tool, "workstation_oak");
      expect(both, tool.kind).toBe(false);
    }
  });
});

describe("the asset panel's slots (prompt-09)", () => {
  it("puts_the_slot_in_hand_down_when_it_is_clicked_again", () => {
    const next: Tool = { kind: "place", asset: "workstation_oak", facing: "sw" };
    expect(slotTool(place, "workstation_oak", next)).toEqual({ kind: "select" });
    expect(slotTool({ kind: "floor", material: "floor_wood" }, "floor_wood", { kind: "floor", material: "floor_wood" })).toEqual({ kind: "select" });
    // Any other slot, or the same asset under the brush, arms what was clicked.
    expect(slotTool(place, "workstation_dark", next)).toBe(next);
    expect(slotTool(paint, "workstation_oak", next)).toBe(next);
    expect(slotTool({ kind: "select" }, "workstation_oak", next)).toBe(next);
  });
});

describe("the asset panel's Walls accordion groups", () => {
  it("files_each_wall_piece_under_its_kind", () => {
    // The original department pieces carry a family but no fitting.
    expect(wallGroupOf(assetById("half_wall_research")!)).toBe("walls");
    expect(wallGroupOf(assetById("half_wall_corner_research")!)).toBe("corners");
    expect(wallGroupOf(assetById("room_door_research")!)).toBe("doors");
    // The collection's full-height pieces carry only their fitting.
    expect(wallGroupOf(assetById("wall_corner_glazed_brick")!)).toBe("corners");
    expect(wallGroupOf(assetById("wall_door_glazed_brick")!)).toBe("doors");
    expect(wallGroupOf(assetById("half_wall_glazed_brick")!)).toBe("walls");
    // Front walls have no matching group of their own, so they are Others.
    expect(wallGroupOf(assetById("front_wall_cream")!)).toBe("others");
    // The entrance and the old glass doors carry only their ids.
    expect(wallGroupOf(assetById("entrance_door")!)).toBe("doors");
    expect(wallGroupOf(assetById("door_blue")!)).toBe("doors");
    expect(wallGroupOf(assetById("door_x_cream")!)).toBe("doors");
    // Anything the metadata does not name falls back to Others.
    expect(wallGroupOf({ id: "mystery_wall", family: "unknown", fitting: undefined } as unknown as CatalogAsset)).toBe("others");
  });

  it("classifies_every_wall_asset_and_keeps_wallpapers_apart", () => {
    const walls = ASSETS.filter((a) => a.category === "walls");
    expect(walls).toHaveLength(154);
    for (const a of walls) {
      const group = wallGroupOf(a);
      expect(["walls", "doors", "corners", "others"], a.id).toContain(group);
      // Every full-height piece says its kind; the department and low pieces say their family.
      if (a.fitting?.kind === "corner") expect(group, a.id).toBe("corners");
      if (a.fitting?.kind === "door") expect(group, a.id).toBe("doors");
      if (a.fitting?.kind === "partition") expect(group, a.id).toBe("walls");
    }
    // No asset ever lands in Wallpapers: that group holds the 42 themes instead.
    for (const a of ASSETS) expect(wallGroupOf(a), a.id).not.toBe("wallpapers");
    expect(WALL_THEMES).toHaveLength(42);
  });

  it("groups_every_wall_asset_exactly_once", () => {
    const walls = ASSETS.filter((a) => a.category === "walls");
    const grouped = wallGroupsOf(walls);
    const all = [...grouped.walls, ...grouped.doors, ...grouped.corners, ...grouped.others];
    expect(all).toHaveLength(walls.length);
    expect(new Set(all.map((a) => a.id)).size).toBe(walls.length);
    // 25 collection themes: 25 low partitions, 50 doors and corners (low and full-height);
    // the department pieces; the legacy pieces. Only the two front walls are left over.
    expect(grouped.walls).toHaveLength(34);
    expect(grouped.doors).toHaveLength(61);
    expect(grouped.corners).toHaveLength(57);
    expect(grouped.others.map((a) => a.id)).toEqual(["front_wall_cream", "front_wall_blue"]);
    for (const id of ["walls", "doors", "corners", "others"] as const) {
      for (const a of grouped[id]) expect(wallGroupOf(a), a.id).toBe(id);
    }
  });
});
