import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assetById, floorGids, joinGid, openGid, tileRect, wallPieces } from "../../src/sandbox/catalog";

const root = new URL("../../src/assets/office/sheets/", import.meta.url);
const categories = ["floors", "walls", "seating", "furniture", "decor", "equipment"] as const;

type SheetEntry = {
  id: string;
  category: (typeof categories)[number];
  file: string;
  rows: string[];
  fitting?: { theme: string; floor: string; kind: "partition" | "door" | "corner"; low?: boolean };
};
const readIndex = () => JSON.parse(new TextDecoder().decode(readFileSync(new URL("index.json", root)))) as { sheets: SheetEntry[] };

function checkPng({ file, rows }: SheetEntry) {
  const png = readFileSync(new URL(file, root));
  const header = new DataView(png.buffer, png.byteOffset, png.byteLength);
  expect(header.getUint32(16), file).toBe(256);
  expect(header.getUint32(20), file).toBe(rows.length * 80);
  expect(png[25], file).toBe(6); // RGBA
}

describe("My Office sprite sheet exports", () => {
  it("ships 25 sheets per category with four columns and corresponding catalog entries", () => {
    const index = readIndex();
    expect(index).toMatchObject({
      cell: { width: 64, height: 80 },
      anchor: { x: 32, y: 72 },
      facings: ["sw", "se", "ne", "nw"],
    });
    expect(index.sheets).toHaveLength(275);
    expect(new Set(index.sheets.map((sheet) => sheet.id)).size).toBe(275);

    for (const category of categories) {
      const sheets = index.sheets.filter((sheet) => sheet.category === category && !sheet.fitting);
      expect(sheets).toHaveLength(25);
      expect(readdirSync(new URL(category + "/", root)).filter((file) => file.endsWith(".png")).sort()).toEqual(
        sheets.map((sheet) => sheet.id + ".png").sort(),
      );
      for (const entry of sheets) {
        const { id, file, rows } = entry;
        expect(file).toBe(category + "/" + id + ".png");
        checkPng(entry);
        if (category === "floors") {
          expect(rows).toEqual(["base", "left", "right", "both"]);
          expect(floorGids("floor_" + id)).toBeDefined();
        } else if (category === "walls") {
          expect(rows).toEqual(["plain", "window", "pilaster", "corner"]);
          expect(wallPieces(id)?.edge).toBeTruthy();
        } else {
          expect(rows).toEqual(rows.length === 2 && category === "seating" ? ["base", "foreground"] : ["base"]);
          expect(assetById(id)).toMatchObject({ category, legacy: false });
          expect(Object.keys(assetById(id)!.views).sort()).toEqual(["ne", "nw", "se", "sw"]);
        }
      }
    }
  });

  it("ships placeable doors and corners for all new wall themes paired with all new floors", () => {
    const { sheets } = readIndex();
    const themes = sheets.filter((entry) => entry.category === "walls" && !entry.fitting).map((entry) => entry.id).sort();
    const floors = sheets.filter((entry) => entry.category === "floors").map((entry) => "floor_" + entry.id).sort();
    for (const kind of ["door", "corner"] as const) {
      const fittings = sheets.filter((entry) => entry.fitting?.kind === kind && !entry.fitting.low);
      expect(fittings).toHaveLength(25);
      expect(fittings.map(({ fitting }) => fitting!.theme).sort()).toEqual(themes);
      expect(fittings.map(({ fitting }) => fitting!.floor).sort()).toEqual(floors);
      expect(readdirSync(new URL("walls/" + kind + "s/", root)).filter((file) => file.endsWith(".png")).sort()).toEqual(
        themes.map((theme) => theme + ".png"),
      );
      for (const entry of fittings) {
        const { id, fitting } = entry;
        expect(entry.file).toBe("walls/" + kind + "s/" + fitting!.theme + ".png");
        expect(entry.rows).toEqual(kind === "door" ? ["closed", "open"] : ["corner"]);
        expect(assetById(id)).toMatchObject({ category: "walls", layer: "object", legacy: true, fitting });
        for (const facing of ["sw", "se", "ne", "nw"] as const) {
          expect(assetById(id)?.views[facing]).toMatchObject({ w: 1, h: 1 });
          if (kind === "door") expect(openGid(id, facing)).toBeDefined();
        }
        const door = sheets.find((sheet) => sheet.id === "wall_door_" + fitting!.theme);
        expect(door?.fitting?.floor).toBe(fitting!.floor);
        checkPng(entry);
      }
    }
  });

  it("exports 25 low matched sets of partitions, corners and short doors", () => {
    const { sheets } = readIndex();
    const themes = sheets.filter((entry) => entry.category === "walls" && !entry.fitting).map((entry) => entry.id).sort();
    const floors = sheets.filter((entry) => entry.category === "floors").map((entry) => "floor_" + entry.id).sort();
    for (const [kind, family, rows, referenceId] of [
      ["partition", "half_wall", ["base", "joined"], "half_wall_research"],
      ["corner", "half_wall_corner", ["corner"], "half_wall_corner_research"],
      ["door", "door", ["closed", "open"], "room_door_research"],
    ] as const) {
      const fittings = sheets.filter((entry) => entry.fitting?.low && entry.fitting.kind === kind);
      const folder = "walls/low/" + kind + "s/";
      expect(fittings).toHaveLength(25);
      expect(fittings.map(({ fitting }) => fitting!.theme).sort()).toEqual(themes);
      expect(fittings.map(({ fitting }) => fitting!.floor).sort()).toEqual(floors);
      expect(readdirSync(new URL(folder, root)).filter((file) => file.endsWith(".png")).sort()).toEqual(themes.map((theme) => theme + ".png"));
      for (const entry of fittings) {
        const { id, fitting } = entry;
        expect(entry.file).toBe(folder + fitting!.theme + ".png");
        expect(entry.rows).toEqual(rows);
        const asset = assetById(id);
        expect(asset).toMatchObject({ category: "walls", layer: "object", family, legacy: false, fitting });
        for (const face of ["sw", "se", "ne", "nw"] as const) {
          expect(asset?.views[face]).toMatchObject({ w: 1, h: 1 });
          const reference = tileRect(assetById(referenceId)!.views[face]!.parts[0].gid)!;
          expect(tileRect(asset!.views[face]!.parts[0].gid)!.h).toBeLessThanOrEqual(reference.h + 2);
          if (kind === "door") expect(openGid(id, face)).toBeDefined();
          if (kind === "partition") expect(joinGid(id, face)).toBeDefined();
        }
        const door = sheets.find((sheet) => sheet.id === "room_door_" + fitting!.theme);
        expect(door?.fitting?.floor).toBe(fitting!.floor);
        checkPng(entry);
      }
    }
  });
});
