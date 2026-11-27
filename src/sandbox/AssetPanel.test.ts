import { describe, expect, it } from "vitest";
import { isSwatchActive, isVariantActive, slotTool, variantTool } from "./AssetPanel";
import type { Tool } from "./types";

const place: Tool = { kind: "place", asset: "workstation_oak", facing: "se" };
const paint: Tool = { kind: "paint", asset: "workstation_oak" };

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
