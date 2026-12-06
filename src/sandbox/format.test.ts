import { describe, expect, test } from "vitest";
import { DEFAULT_TSJ } from "../office/layout";
import { parseLayout } from "../office/layout";
import { loadOffice } from "../office/tiled";
import { FORMAT_VERSION, fromTmj, toTmj } from "./format";
import type { OfficeDoc, Room } from "./types";

type Json = Record<string, unknown> & {
  layers: { name: string; data?: number[]; objects?: Json[] }[];
  properties?: { name: string; type?: string; value: unknown }[];
};
const layer = (m: Json, name: string) => m.layers.find((l) => l.name === name)!;

/** A 12×10 office: walls on row 0 and column 0, three objects, one of them without a uid. */
function office(): OfficeDoc {
  const width = 12;
  const height = 10;
  const floor = Array.from({ length: width * height }, (_, i) => (i % 5 === 0 ? 9 : 1));
  const walls = Array.from({ length: width * height }, (_, i) => (i % width === 0 || i < width ? 269 : 0));
  return {
    width,
    height,
    officeType: "studio",
    floor,
    walls,
    furniture: [
      { gid: 56, tx: 3, ty: 4, w: 1, h: 1, uid: 1 },
      { gid: 33, tx: 6, ty: 5, w: 2, h: 1, uid: 2 },
      { gid: 76, tx: 1, ty: 2, w: 2, h: 1, uid: null },
    ],
    areas: [],
  };
}

const mapOf = (doc: OfficeDoc): Json => JSON.parse(toTmj(doc));

describe("My Office format", () => {
  test("round_trips_an_office", () => {
    const doc = office();
    const result = fromTmj(toTmj(doc));
    expect("errors" in result).toBe(false);
    if ("errors" in result) return;
    expect(result.doc).toEqual(doc);
    expect(FORMAT_VERSION).toBe(1);
  });

  test("loadOffice_reads_what_toTmj_writes", () => {
    const doc = office();
    const map = loadOffice(JSON.parse(toTmj(doc)), DEFAULT_TSJ);
    expect(map.width).toBe(doc.width);
    expect(map.height).toBe(doc.height);
    expect(map.floor).toEqual(doc.floor);
    expect(map.walls).toEqual(doc.walls);
    expect(map.furniture.length).toBe(doc.furniture.length);
    expect(map.furniture.map((f) => [f.gid, f.tx, f.ty, f.w, f.h])).toEqual(doc.furniture.map((f) => [f.gid, f.tx, f.ty, f.w, f.h]));
  });

  test("parseLayout_rejects_a_saved_office", () => {
    // a saved office has no rooms, so it is not a Settings layout
    const result = parseLayout(toTmj(office()), DEFAULT_TSJ);
    expect("errors" in result).toBe(true);
  });

  test("bad_input_gives_errors_and_does_not_throw", () => {
    const base = mapOf(office());
    const shorten = (m: Json) => {
      layer(m, "floor").data = layer(m, "floor").data!.slice(0, 5);
      return m;
    };
    const cases: [string, string | Json | Record<string, unknown>][] = [
      ["empty text", ""],
      ["broken JSON", "{oops"],
      ["null", "null"],
      ["no layers", { type: "map" }],
      ["short layer", shorten(base)],
      ["unknown floor gid", { ...base, layers: base.layers.map((l) => (l.name === "floor" ? { ...l, data: [999, ...l.data!.slice(1)] } : l)) }],
      ["too large", { ...base, width: 100, height: 100 }],
      ["a furniture object outside the map", { ...base, layers: base.layers.map((l) => (l.name === "furniture" ? { ...l, objects: [{ ...l.objects![0], x: 20_000, y: 20_000 }] } : l)) }],
      ["a furniture gid not in the tileset", { ...base, layers: base.layers.map((l) => (l.name === "furniture" ? { ...l, objects: [{ ...l.objects![0], gid: 9_999 }] } : l)) }],
    ];
    for (const [why, input] of cases) {
      const text = typeof input === "string" ? input : JSON.stringify(input);
      expect(() => fromTmj(text), why).not.toThrow();
      const result = fromTmj(text);
      expect("errors" in result && result.errors.length > 0, why).toBe(true);
    }
  });

  test("a_newer_format_is_refused", () => {
    const m = mapOf(office());
    const version = m.properties!.find((p) => p.name === "formatVersion")!;
    version.value = 2;
    const result = fromTmj(JSON.stringify(m));
    expect("errors" in result).toBe(true);
    if ("errors" in result) expect(result.errors.some((e) => e.includes("newer Agentopia"))).toBe(true);
  });

  test("uids_survive", () => {
    const m = mapOf(office());
    // two halves of one sofa (same uid) and a tile My Office did not write (no uid property)
    const first = layer(m, "furniture").objects![0];
    const { properties: _ignored, ...plain } = first;
    layer(m, "furniture").objects = [
      { ...first, properties: [{ name: "uid", type: "int", value: 7 }] },
      { ...plain, id: 2, properties: [{ name: "uid", type: "int", value: 7 }] },
      { ...plain, id: 3 },
    ];
    const result = fromTmj(JSON.stringify(m));
    expect("errors" in result).toBe(false);
    if ("errors" in result) return;
    expect(result.doc.furniture.map((f) => f.uid)).toEqual([7, 7, null]);
  });

  test("uids_outside_the_int32_range_read_as_null", () => {
    // A uid near 2^53 makes docToOffice's nextUid (max + 1) unrepresentable, so two placements would share one.
    const m = mapOf(office());
    const first = layer(m, "furniture").objects![0];
    const uids = [Number.MAX_SAFE_INTEGER, 2147483648, 0, -3, 1.5, 1, 2147483647];
    layer(m, "furniture").objects = uids.map((value, i) => ({
      ...first,
      id: i + 1,
      properties: [{ name: "uid", type: "int", value }],
    }));
    const result = fromTmj(JSON.stringify(m));
    expect("errors" in result).toBe(false);
    if ("errors" in result) return;
    // Only a positive int32 survives; everything else is "no uid" so the reader assigns a fresh one.
    expect(result.doc.furniture.map((f) => f.uid)).toEqual([null, null, null, null, null, 1, 2147483647]);
  });

  test("a full-size office stays under 2 MiB", () => {
    const side = 48;
    const doc: OfficeDoc = {
      width: side,
      height: side,
      officeType: "blank",
      floor: Array(side * side).fill(1),
      walls: Array(side * side).fill(0),
      furniture: [],
      areas: [],
    };
    const text = toTmj(doc);
    expect(text.length).toBeLessThan(2 * 1024 * 1024);
    const result = fromTmj(text);
    expect("errors" in result).toBe(false);
    if ("errors" in result) return;
    expect(result.doc).toEqual(doc);
  });
});

describe("My Office format: rooms (ADR-0017)", () => {
  /** The 12×10 office with a chair in a marked Engineering room and an empty Lounge. */
  function withRooms(): OfficeDoc {
    const doc = office();
    // gid 56 is the task chair (ne) at (3, 4); the Engineering room holds it.
    return { ...doc, areas: [{ area: "engineering", tx: 2, ty: 3, w: 3, h: 3 }, { area: "lounge", tx: 6, ty: 6, w: 4, h: 3 }] };
  }

  test("round_trips_the_rooms", () => {
    const doc = withRooms();
    const result = fromTmj(toTmj(doc));
    expect("errors" in result ? result.errors : []).toEqual([]);
    if ("errors" in result) return;
    expect(result.doc.areas).toEqual(doc.areas);
  });

  test("writes_rooms_as_tiled_rectangles_and_the_derived_spots_as_points", () => {
    const map = mapOf(withRooms());
    expect(layer(map, "areas").objects?.map((o) => [o.name, o.x, o.y, o.width, o.height])).toEqual([
      ["engineering", 32, 48, 48, 48],
      ["lounge", 96, 96, 64, 48],
    ]);
    // The live loader reads them back where the rules put them: the chair's own cell, its facing, the room's anim.
    const live = loadOffice(map, DEFAULT_TSJ);
    expect(live.areas.get("engineering")).toEqual({ tx: 2, ty: 3, w: 3, h: 3 });
    expect(live.interactions).toEqual([{ area: "engineering", tx: 3, ty: 4, facing: "ne", anim: "coding" }]);
  });

  test("a_file_without_rooms_loads_with_none", () => {
    const result = fromTmj(toTmj(office()));
    expect("errors" in result).toBe(false);
    if ("errors" in result) return;
    expect(result.doc.areas).toEqual([]);
  });

  test("refuses_unknown_outside_doubled_and_overlapping_rooms", () => {
    const withAreas = (objects: Json[]) => {
      const map = mapOf(office());
      layer(map, "areas").objects = objects;
      return fromTmj(JSON.stringify(map));
    };
    const rect = (name: string, tx: number, ty: number, w: number, h: number): Json =>
      ({ name, x: tx * 16, y: ty * 16, width: w * 16, height: h * 16 }) as unknown as Json;
    const errorsOf = (r: ReturnType<typeof fromTmj>) => ("errors" in r ? r.errors : []);
    expect(errorsOf(withAreas([rect("server", 1, 1, 2, 2)]))).toEqual(['unknown room "server"']);
    expect(errorsOf(withAreas([rect("lounge", 10, 8, 4, 4)]))).toEqual(['room "lounge" is outside the 12×10 office']);
    expect(errorsOf(withAreas([{ ...rect("lounge", 1, 1, 2, 2), x: 8 } as Json]))).toEqual(['room "lounge" is not on whole tiles']);
    expect(errorsOf(withAreas([rect("lounge", 1, 1, 2, 2), rect("lounge", 5, 5, 2, 2)]))).toEqual(['room "lounge" is marked twice']);
    expect(errorsOf(withAreas([rect("lounge", 1, 1, 3, 3), rect("research", 3, 3, 2, 2)]))).toEqual(['rooms "research" and "lounge" overlap']);
  });

  test("a_saved_office_with_its_rooms_is_a_usable_layout_only_when_every_required_room_has_a_spot", () => {
    // Only Engineering and the Lounge: parseLayout names the missing rooms, as Settings would.
    const result = parseLayout(toTmj(withRooms()), DEFAULT_TSJ);
    expect("errors" in result ? result.errors : []).toContain('no "entrance" area');
  });
});

describe("My Office format: placed seating (W12)", () => {
  /** The 12×10 office made Reception: its room spots are standing spots, so a seat there has no spot yet. */
  const reception: Room = { area: "entrance", tx: 1, ty: 1, w: 10, h: 8 };
  const TASK_CHAIR_NE = 56; // facing ne
  const TASK_CHAIR_SW = 58; // the same chair turned two steps clockwise
  const SOFA_SW_FAR = 62; // facing sw, edges ne,nw: its sw and se sides are open

  /** The 12×10 office with one placed seat and these rooms. */
  const withSeat = (gid: number, tx: number, ty: number, rooms: Room[] = []): OfficeDoc => ({
    ...office(),
    furniture: [{ gid, tx, ty, w: 1, h: 1, uid: 1 }],
    areas: rooms,
  });

  /** Every interaction point the saved file holds, as the live office reads it. */
  const pointsOf = (doc: OfficeDoc) => {
    const m = mapOf(doc);
    return (layer(m, "interactions").objects ?? []).map((o) => {
      const p = Object.fromEntries(((o.properties as { name: string; value: unknown }[] | undefined) ?? []).map((x) => [x.name, x.value]));
      return {
        area: p.area as string,
        tx: Math.floor(Number(o.x) / 16),
        ty: Math.floor(Number(o.y) / 16),
        facing: p.facing as string,
        anim: p.anim as string,
        ...(p.role ? { role: p.role as string } : {}),
      };
    });
  };
  const at = (doc: OfficeDoc, tx: number, ty: number) => pointsOf(doc).filter((p) => p.tx === tx && p.ty === ty);

  test("saves_a_placed_reception_seat_as_a_resting_spot_with_the_assets_facing", () => {
    const saved = mapOf(withSeat(TASK_CHAIR_NE, 3, 4, [reception]));
    expect(at(withSeat(TASK_CHAIR_NE, 3, 4, [reception]), 3, 4)).toEqual([
      { area: "entrance", tx: 3, ty: 4, facing: "ne", anim: "resting" },
    ]);
    // The live loader keeps the saved spot and derives no second one on that tile.
    expect(loadOffice(saved, DEFAULT_TSJ).interactions.filter((p) => p.tx === 3 && p.ty === 4)).toEqual([
      { area: "entrance", tx: 3, ty: 4, facing: "ne", anim: "resting" },
    ]);
  });

  test("follows_a_rotation: the saved spot faces the chairs new way", () => {
    expect(at(withSeat(TASK_CHAIR_NE, 3, 4, [reception]), 3, 4).map((p) => p.facing)).toEqual(["ne"]);
    expect(at(withSeat(TASK_CHAIR_SW, 3, 4, [reception]), 3, 4).map((p) => p.facing)).toEqual(["sw"]);
  });

  test("moves_with_the_seat: the old tile loses its spot and the new one gets it", () => {
    const moved = withSeat(TASK_CHAIR_NE, 3, 5, [reception]);
    expect(at(moved, 3, 4)).toEqual([]);
    expect(at(moved, 3, 5)).toEqual([{ area: "entrance", tx: 3, ty: 5, facing: "ne", anim: "resting" }]);
  });

  test("a_deleted_seat_leaves_no_spot", () => {
    const without = withSeat(TASK_CHAIR_NE, 3, 4, [reception]);
    without.furniture = [];
    expect(at(without, 3, 4)).toEqual([]);
  });

  test("a_room_spot_wins_on_its_seat_and_is_neither_changed_nor_doubled", () => {
    const engineering: Room = { area: "engineering", tx: 1, ty: 1, w: 9, h: 7 };
    const desk = withSeat(TASK_CHAIR_NE, 3, 4, [engineering]);
    expect(at(desk, 3, 4)).toEqual([{ area: "engineering", tx: 3, ty: 4, facing: "ne", anim: "coding" }]);
    expect(loadOffice(mapOf(desk), DEFAULT_TSJ).interactions.filter((p) => p.tx === 3 && p.ty === 4)).toEqual([
      { area: "engineering", tx: 3, ty: 4, facing: "ne", anim: "coding" },
    ]);
    const research: Room = { area: "research", tx: 1, ty: 1, w: 9, h: 7 };
    expect(at(withSeat(TASK_CHAIR_NE, 3, 4, [research]), 3, 4)).toEqual([
      { area: "research", tx: 3, ty: 4, facing: "ne", anim: "reading", role: "read" },
    ]);
  });

  test("a_seat_outside_every_room_gives_no_spot", () => {
    // Choice (W12): an interaction point needs an area, so a seat in no marked room is not derived.
    expect(pointsOf(withSeat(TASK_CHAIR_NE, 3, 4))).toEqual([]);
  });

  test("a_seat_with_every_approach_blocked_gives_no_spot", () => {
    const doc = withSeat(TASK_CHAIR_NE, 3, 4, [reception]);
    for (const [tx, ty] of [[2, 4], [4, 4], [3, 3], [3, 5]]) doc.walls[ty * 12 + tx] = 269; // a blocking wall piece
    expect(loadOffice(mapOf(doc), DEFAULT_TSJ).isBlocked(3, 4)).toBe(false); // the seat is free: its approach sides are walled
    expect(at(doc, 3, 4)).toEqual([]);
  });

  test("a_seat_tile_that_is_blocked_gets_no_spot", () => {
    // A chair on a back-wall cell, as the Default office's decorative seats are: the wall keeps the tile blocked.
    const doc = withSeat(TASK_CHAIR_NE, 2, 0, [{ area: "entrance", tx: 0, ty: 0, w: 5, h: 5 }]);
    expect(at(doc, 2, 0)).toEqual([]);
    expect(loadOffice(mapOf(doc), DEFAULT_TSJ).interactions.some((p) => p.tx === 2 && p.ty === 0)).toBe(false);
  });

  test("a_reception_seat_walled_off_from_the_door_gets_no_spot", () => {
    // A two-cell pocket: the chair at (2,2) and floor at (3,2), sealed off from the rest of Reception.
    const pocket = [[1, 2], [2, 1], [2, 3], [3, 1], [3, 3], [4, 2]];
    const sealed = withSeat(TASK_CHAIR_NE, 2, 2, [reception]);
    for (const [tx, ty] of pocket) sealed.walls[ty * 12 + tx] = 269;
    expect(at(sealed, 2, 2)).toEqual([]);
    expect(loadOffice(mapOf(sealed), DEFAULT_TSJ).interactions.some((p) => p.tx === 2 && p.ty === 2)).toBe(false);
    // A doorway at (4,2) connects the pocket: saved and loaded, the chair gets its one resting point.
    const connected = withSeat(TASK_CHAIR_NE, 2, 2, [reception]);
    for (const [tx, ty] of pocket) connected.walls[ty * 12 + tx] = 269;
    connected.walls[2 * 12 + 4] = 0;
    expect(at(connected, 2, 2)).toEqual([{ area: "entrance", tx: 2, ty: 2, facing: "ne", anim: "resting" }]);
    expect(loadOffice(mapOf(connected), DEFAULT_TSJ).interactions.filter((p) => p.tx === 2 && p.ty === 2)).toEqual([
      { area: "entrance", tx: 2, ty: 2, facing: "ne", anim: "resting" },
    ]);
  });

  test("an_edge_seat_saves_the_spot_the_loader_derives, and none when its sides are closed", () => {
    // sofa_sw_far (edges ne,nw) has its sw and se sides open; a wall at (6,5) leaves only sw.
    const withSofa = (wallCells: number[][]): OfficeDoc => {
      const doc: OfficeDoc = { ...office(), furniture: [{ gid: SOFA_SW_FAR, tx: 5, ty: 5, w: 1, h: 1, uid: 1 }], areas: [reception] };
      for (const [tx, ty] of wallCells) doc.walls[ty * 12 + tx] = 269;
      return doc;
    };
    /** The saved file without any point on the sofa's tile, so the loader has to derive it from the edges. */
    const derivedByLoader = (doc: OfficeDoc) => {
      const bare = mapOf(doc);
      layer(bare, "interactions").objects = layer(bare, "interactions").objects!.filter(
        (o) => !(Math.floor(Number(o.x) / 16) === 5 && Math.floor(Number(o.y) / 16) === 5),
      );
      return loadOffice(bare, DEFAULT_TSJ).interactions.filter((p) => p.tx === 5 && p.ty === 5);
    };
    const oneOpen = withSofa([[6, 5]]);
    expect(at(oneOpen, 5, 5)).toEqual([{ area: "entrance", tx: 5, ty: 5, facing: "sw", anim: "resting" }]);
    expect(derivedByLoader(oneOpen)).toEqual([{ area: "entrance", tx: 5, ty: 5, facing: "sw", anim: "resting" }]);
    // Both open sides walled: the save writes no point (the ne/nw sides stay edge-blocked), and neither does the loader.
    const closed = withSofa([[6, 5], [5, 6]]);
    expect(at(closed, 5, 5)).toEqual([]);
    expect(derivedByLoader(closed)).toEqual([]);
  });
});

describe("My Office format: background (prompt-10)", () => {
  test("a background round-trips as three map properties, and the version stays", () => {
    const doc: OfficeDoc = { ...office(), background: { pattern: "stars", tint: "plum", motion: "normal" } };
    const text = toTmj(doc);
    const props = (JSON.parse(text) as Json).properties!;
    expect(props.filter((p) => p.name.startsWith("background")).map((p) => [p.name, p.value])).toEqual([
      ["background", "stars"],
      ["backgroundTint", "plum"],
      ["backgroundMotion", "normal"],
    ]);
    expect(props.find((p) => p.name === "formatVersion")?.value).toBe(FORMAT_VERSION);
    const back = fromTmj(text);
    expect("doc" in back && back.doc).toEqual(doc);
  });

  test("the plain backdrop writes nothing and reads back as no background", () => {
    const text = toTmj({ ...office(), background: { pattern: "none", tint: "night", motion: "slow" } });
    expect((JSON.parse(text) as Json).properties!.some((p) => p.name.startsWith("background"))).toBe(false);
    const back = fromTmj(text);
    expect("doc" in back && back.doc.background).toBeUndefined();
  });

  test("a pattern this app does not know opens the office with the plain backdrop", () => {
    const map = JSON.parse(toTmj(office())) as Json;
    map.properties!.push({ name: "background", type: "string", value: "lava-lamp" }, { name: "backgroundTint", type: "string", value: "plum" });
    const back = fromTmj(JSON.stringify(map));
    expect("doc" in back, "still opens").toBe(true);
    expect("doc" in back && back.doc.background).toBeUndefined();
  });

  test("the live office reads the background with the office, and draws none for a map without one", () => {
    const text = toTmj({ ...office(), background: { pattern: "rain", tint: "ocean", motion: "slow" } });
    expect(loadOffice(JSON.parse(text), DEFAULT_TSJ).background).toEqual({ pattern: "rain", tint: "ocean", motion: "slow" });
    expect(loadOffice(JSON.parse(toTmj(office())), DEFAULT_TSJ).background).toBeUndefined();
  });

  test("an Agentopia background round-trips with its theme and particle amount, and an older file still loads", () => {
    const active: OfficeDoc = { ...office(), background: { pattern: "agentopia", tint: "plum", motion: "normal", theme: "active", particles: 0, variant: "gradient" } };
    const text = toTmj(active);
    const props = (JSON.parse(text) as Json).properties!;
    expect(props.filter((p) => p.name.startsWith("background")).map((p) => [p.name, p.value])).toEqual([
      ["background", "agentopia"],
      ["backgroundTint", "plum"],
      ["backgroundMotion", "normal"],
      ["backgroundTheme", "active"],
      ["backgroundParticles", 0],
      ["backgroundVariant", "gradient"],
    ]);
    expect(fromTmj(text)).toEqual({ doc: active });

    const fixed: OfficeDoc = { ...office(), background: { pattern: "agentopia", tint: "night", motion: "slow", theme: "winter", particles: 0.6, variant: "gradient" } };
    expect(fromTmj(toTmj(fixed))).toEqual({ doc: fixed });

    // Saved before backgroundTheme, backgroundParticles and backgroundVariant existed: it still opens with the defaults.
    const older = JSON.parse(text) as Json;
    older.properties = older.properties!.filter((p) => !["backgroundTheme", "backgroundParticles", "backgroundVariant"].includes(p.name));
    const back = fromTmj(JSON.stringify(older));
    expect("doc" in back && back.doc.background).toEqual({ pattern: "agentopia", tint: "plum", motion: "normal", theme: "active", particles: 1, variant: "gradient" });
  });

  test("an Agentopia background round-trips its backdrop variant, and the version stays 1", () => {
    for (const variant of ["scene", "matched"] as const) {
      const doc: OfficeDoc = { ...office(), background: { pattern: "agentopia", tint: "plum", motion: "normal", theme: "active", particles: 1, variant } };
      const text = toTmj(doc);
      expect((JSON.parse(text) as Json).properties!.find((p) => p.name === "backgroundVariant")?.value).toBe(variant);
      expect(fromTmj(text)).toEqual({ doc });
    }
  });

  test("an unknown backgroundVariant is Gradient, never an error", () => {
    const map = JSON.parse(toTmj({ ...office(), background: { pattern: "agentopia", tint: "plum", motion: "normal", theme: "active", particles: 1 } })) as Json;
    map.properties!.find((p) => p.name === "backgroundVariant")!.value = "poster";
    const back = fromTmj(JSON.stringify(map));
    expect("doc" in back && back.doc.background?.variant).toBe("gradient");
  });

  test("the live office reads the Agentopia background, its theme, particle amount and variant", () => {
    const text = toTmj({ ...office(), background: { pattern: "agentopia", tint: "ocean", motion: "slow", theme: "aurora", particles: 1.4, variant: "scene" } });
    expect(loadOffice(JSON.parse(text), DEFAULT_TSJ).background).toEqual({ pattern: "agentopia", tint: "ocean", motion: "slow", theme: "aurora", particles: 1.4, variant: "scene" });
  });
});
