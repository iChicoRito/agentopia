import { describe, expect, test } from "vitest";
import { DEFAULT_TSJ } from "../office/layout";
import { parseLayout } from "../office/layout";
import { loadOffice } from "../office/tiled";
import { FORMAT_VERSION, fromTmj, toTmj } from "./format";
import type { OfficeDoc } from "./types";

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
    };
    const text = toTmj(doc);
    expect(text.length).toBeLessThan(2 * 1024 * 1024);
    const result = fromTmj(text);
    expect("errors" in result).toBe(false);
    if ("errors" in result) return;
    expect(result.doc).toEqual(doc);
  });
});
