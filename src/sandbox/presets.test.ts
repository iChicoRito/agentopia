import { describe, expect, it } from "vitest";
import { DEFAULT_TSJ } from "../office/layout";
import { ASSETS } from "./catalog";
import { editOffice, existingName, isDeviceName, NAME_HINT, nameProblem, newOffice, OFFICE_TYPES, SIZE_PRESETS, uniqueName } from "./presets";
import { OFFICE_MAX_SIDE, OFFICE_MIN_SIDE, type SandboxOffice } from "./types";

const names = new Set(((DEFAULT_TSJ as { tiles: { properties: { name: string; value: unknown }[] }[] }).tiles.map((t) => t.properties.find((p) => p.name === "name")!.value as string)));

const WINDOWED = OFFICE_TYPES.filter((t) => t.windows);

describe("presets", () => {
  it("office_types_are_five_and_unique", () => {
    expect(OFFICE_TYPES).toHaveLength(5);
    expect(new Set(OFFICE_TYPES.map((t) => t.id)).size).toBe(5);
  });

  it("size_presets_are_three_with_ruled_sizes", () => {
    expect(SIZE_PRESETS).toHaveLength(3);
    expect(SIZE_PRESETS.map(({ id, width, height }) => [id, width, height])).toEqual([
      ["small", 12, 12],
      ["medium", 20, 20],
      ["large", 32, 24],
    ]);
  });

  it("every_type_fills_the_floor_with_a_tileset_material", () => {
    for (const type of OFFICE_TYPES) {
      const floor = newOffice("X", 12, 12, type.id).floor;
      expect(floor).toHaveLength(144);
      expect(floor.every((id) => id === type.floor)).toBe(true);
      expect(names.has(type.floor)).toBe(true);
    }
  });

  it("every_type_uses_a_tileset_wall_theme", () => {
    for (const type of OFFICE_TYPES) {
      expect(names.has(`wall_x_${type.theme}`)).toBe(true);
      expect(names.has(`wall_y_${type.theme}`)).toBe(true);
    }
  });

  it("walls_are_only_on_row_0_and_column_0", () => {
    const { width, walls } = newOffice("X", 7, 5, "startup");
    walls.forEach((wall, i) => {
      if (wall) expect(i % width === 0 || Math.floor(i / width) === 0).toBe(true);
    });
    for (let tx = 0; tx < 7; tx++) expect(walls[tx]).not.toBeNull();
    for (let ty = 0; ty < 5; ty++) expect(walls[ty * width]).not.toBeNull();
  });

  it("blank_has_no_windows", () => {
    const { walls } = newOffice("X", 12, 12, "blank");
    expect(walls.every((wall) => !wall?.window)).toBe(true);
  });

  it("windowed_types_put_windows_every_third_cell", () => {
    for (const type of WINDOWED) {
      const { width, walls } = newOffice("X", 12, 12, type.id);
      const expected = new Set<number>();
      for (let tx = 1; tx < 12; tx++) if (tx % 3 === 0) expected.add(tx);
      for (let ty = 1; ty < 12; ty++) if (ty % 3 === 0) expected.add(ty * width);
      const actual = new Set(walls.flatMap((wall, i) => (wall?.window ? [i] : [])));
      expect(actual).toEqual(expected);
    }
  });

  it("sides_are_clamped_to_the_allowed_range", () => {
    const small = newOffice("X", 1, 999, "blank");
    expect(small.width).toBe(OFFICE_MIN_SIDE);
    expect(small.height).toBe(OFFICE_MAX_SIDE);
  });

  it("sides_are_whole_numbers", () => {
    const office = newOffice("X", 12.6, 12.2, "blank");
    expect(Number.isInteger(office.width)).toBe(true);
    expect(Number.isInteger(office.height)).toBe(true);
  });

  it("new_office_is_empty_and_fresh", () => {
    const one = newOffice("Mine", 12, 12, "lab");
    expect(one.assets).toEqual([]);
    expect(one.nextUid).toBe(1);
    expect(one.name).toBe("Mine");
    one.floor[0] = "floor_wood";
    one.walls[0] = null;
    const two = newOffice("Mine", 12, 12, "lab");
    expect(two.floor[0]).toBe("floor_lab");
    expect(two.walls[0]).not.toBeNull();
  });

  it("refuses_the_names_windows_keeps_for_devices", () => {
    // save_office refuses these too (src-tauri/src/layouts.rs is_device_name): CON.tmj is the console.
    for (const bad of ["con", "CON", "Nul", "com1", "LPT9", "aux", "prn"]) expect(isDeviceName(bad)).toBe(true);
    for (const ok of ["Console", "com0", "lpt10", "My office"]) expect(isDeviceName(ok)).toBe(false);
  });

  it("an_empty_or_whitespace_name_is_a_problem", () => {
    // The backend refuses "" (valid_name), so the dialogs must refuse it before Create or Save is enabled.
    expect(nameProblem("")).toBe(NAME_HINT);
    expect(nameProblem(" ")).toBe(NAME_HINT);
    expect(nameProblem("   \t ")).toBe(NAME_HINT);
  });

  it("name_problems_are_checked_on_the_trimmed_name", () => {
    // A name is trimmed where it is typed, so " lab " is the same office as "lab".
    expect(nameProblem("lab")).toBeNull();
    expect(nameProblem(" lab ")).toBeNull();
    expect(nameProblem("My office")).toBeNull();
    expect(nameProblem(" lab/7 ")).toBe(NAME_HINT);
    expect(nameProblem(" .hidden ")).toBe(NAME_HINT);
  });

  it("refuses_a_device_name_even_padded_with_spaces", () => {
    for (const bad of ["con", " con ", "NUL\t", " com1 "]) expect(nameProblem(bad)).toContain("Windows keeps for devices");
    // The message names the trimmed name, not the padded one.
    expect(nameProblem(" con ")).toContain("“con”");
  });

  it("an_existing_name_is_matched_case_insensitively", () => {
    // saveFlow must find "Lab 1" when the user types "lab 1", and write "Lab 1" back.
    expect(existingName(["Lab 1", "Lab 2"], "lab 1")).toBe("Lab 1");
    expect(existingName(["lab 1"], "LAB 1")).toBe("lab 1");
    expect(existingName(["Lab 1", "Lab 2"], "LAB 2")).toBe("Lab 2");
    expect(existingName([], "Lab 1")).toBeNull();
    expect(existingName(["Studio"], "Lab 1")).toBeNull();
  });

  it("the_name_rule_matches_the_backend", () => {
    // Mirror of valid_name in src-tauri/src/layouts.rs: first char alnum, then alnum/space/_/./-, <= 64.
    for (const ok of ["A", "lab 2", "a.b-c_d", "x".repeat(64)]) expect(nameProblem(ok)).toBeNull();
    for (const bad of ["x".repeat(65), "9/7", "a:b", "a\\b", "a\nb"]) expect(nameProblem(bad)).toBe(NAME_HINT);
  });
});

describe("editOffice", () => {
  const desk = ASSETS.find((a) => a.layer === "object" && a.views.sw?.w === 2 && a.views.sw?.h === 1)!;
  const chair = ASSETS.find((a) => a.layer === "object" && a.views.sw?.w === 1 && a.views.sw?.h === 1)!;
  /** A 12×12 Startup office with a desk in the far corner, a chair near the front and two rooms. */
  const built = (): SandboxOffice => ({
    ...newOffice("Loft", 12, 12, "startup"),
    assets: [
      { uid: 1, asset: desk.id, facing: "sw", tx: 1, ty: 1 },
      { uid: 2, asset: chair.id, facing: "sw", tx: 10, ty: 10 },
    ],
    nextUid: 3,
    rooms: [
      { area: "engineering", tx: 1, ty: 1, w: 4, h: 4 },
      { area: "lounge", tx: 8, ty: 8, w: 4, h: 4 },
    ],
  });

  it("growing keeps everything and gives the new cells the type's floor and walls", () => {
    const { office, cut } = editOffice(built(), { name: "Loft", width: 20, height: 16, type: "startup" });
    expect(cut).toEqual({ assets: 0, rooms: 0, clipped: 0 });
    expect([office.width, office.height]).toEqual([20, 16]);
    expect(office.floor).toHaveLength(20 * 16);
    expect(office.floor.every((f) => f === "floor_wood")).toBe(true);
    expect(office.walls[15], "a new back-wall cell on row 0").toEqual({ theme: "lounge", window: true });
    expect(office.assets).toEqual(built().assets);
    expect(office.rooms).toEqual(built().rooms);
    expect(office.nextUid, "uids keep counting").toBe(3);
  });

  it("shrinking cuts what no longer fits and clips rooms at the new edge", () => {
    const { office, cut } = editOffice(built(), { name: "Loft", width: 10, height: 9, type: "startup" });
    expect(office.assets.map((a) => a.uid), "the chair at 10,10 is outside").toEqual([1]);
    expect(office.rooms, "the lounge at 8,8 keeps 2×1 of its cells").toEqual([
      { area: "engineering", tx: 1, ty: 1, w: 4, h: 4 },
      { area: "lounge", tx: 8, ty: 8, w: 2, h: 1 },
    ]);
    expect(cut).toEqual({ assets: 1, rooms: 0, clipped: 1 });
    expect(editOffice(built(), { name: "Loft", width: 8, height: 8, type: "startup" }).cut, "the lounge goes").toEqual({ assets: 1, rooms: 1, clipped: 0 });
  });

  it("a new type repaints only the cells still on the old type's floor and walls", () => {
    const office = built();
    office.floor[13] = "floor_carpet";
    office.walls[3] = { theme: "hall", window: false };
    const { office: next } = editOffice(office, { name: "Loft", width: 12, height: 12, type: "lab" });
    expect(next.type).toBe("lab");
    expect(next.floor[13], "the user's own carpet stays").toBe("floor_carpet");
    expect(next.floor.filter((f) => f === "floor_lab")).toHaveLength(143);
    expect(next.walls[3], "the user's own wall stays").toEqual({ theme: "hall", window: false });
    expect(next.walls[6], "a Startup wall becomes a Tech Lab wall and keeps its window").toEqual({ theme: "research", window: true });
  });

  it("renames without touching anything else", () => {
    const { office } = editOffice(built(), { name: "Studio", width: 12, height: 12, type: "startup" });
    expect(office).toEqual({ ...built(), name: "Studio" });
  });
});

describe("uniqueName", () => {
  it("is the base name while it is free, then counts up, ignoring case", () => {
    expect(uniqueName([], "My office")).toBe("My office");
    expect(uniqueName(["my office"], "My office")).toBe("My office 2");
    expect(uniqueName(["My office", "MY OFFICE 2", "Lab"], "My office")).toBe("My office 3");
  });
});
