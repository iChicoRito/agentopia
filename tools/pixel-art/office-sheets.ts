import type { WallFitting } from "../../src/sandbox/types.ts";
import { expansionWalls } from "./furniture.ts";
import { Grid } from "./grid.ts";
import type { Turn } from "./iso.ts";
import { expansionFloors } from "./office-floors.ts";
import type { TileSpec } from "./tiled.ts";
import { expansionFloorTiles, expansionModels, FACINGS, wallFloorPairs } from "./tiles.ts";

export const officeSheetLayout = {
  cell: { width: 64, height: 80 },
  anchor: { x: 32, y: 72 },
  facings: FACINGS,
};

type Category = "floors" | "walls" | keyof typeof expansionModels;
type SheetRow = { name: string; tiles: (TileSpec | undefined)[] };

function makeSheet(id: string, category: Category, rows: SheetRow[], fitting?: WallFitting) {
  const { cell, anchor } = officeSheetLayout;
  const grid = new Grid(cell.width * FACINGS.length, cell.height * rows.length);
  rows.forEach(({ tiles }, row) => {
    tiles.forEach((tile, column) => {
      if (!tile) return; // Some facings of a seat have no foreground.
      const left = anchor.x - Number(tile.props?.ax);
      const top = anchor.y - Number(tile.props?.ay);
      if (left < 0 || top < 0 || left + tile.grid.width > cell.width || top + tile.grid.height > cell.height) {
        throw new Error("Tile does not fit the sheet cell: " + tile.name);
      }
      grid.blit(tile.grid, column * cell.width + left, row * cell.height + top);
    });
  });
  const file = fitting
    ? `walls/${fitting.low ? "low/" : ""}${fitting.kind}s/${fitting.theme}.png`
    : category + "/" + id + ".png";
  return { grid, entry: { id, category, file, rows: rows.map(({ name }) => name), ...(fitting ? { fitting } : {}) } };
}

export function renderOfficeSheets(tiles: TileSpec[]) {
  const atlas = new Map(tiles.map((tile) => [tile.name, tile]));
  const tile = (name: string) => {
    const found = atlas.get(name);
    if (!found) throw new Error("Missing atlas tile: " + name);
    return found;
  };
  const sheets: ReturnType<typeof makeSheet>[] = [];

  for (const id of Object.keys(expansionFloors) as (keyof typeof expansionFloors)[]) {
    const edges = ["", "_l", "_r", "_lr"];
    const facingTiles = FACINGS.map((facing, turn) => facing === "sw"
      ? edges.map((edge) => tile("floor_" + id + edge))
      : expansionFloorTiles(id, turn as Turn));
    sheets.push(makeSheet(id, "floors", ["base", "left", "right", "both"].map((name, row) => ({
      name, tiles: facingTiles.map((variants) => variants[row]),
    }))));
  }

  for (const id of Object.keys(expansionWalls) as (keyof typeof expansionWalls)[]) {
    const pieces = { plain: "plain", window: "win", pilaster: "edge", corner: "corner" };
    sheets.push(makeSheet(id, "walls", Object.entries(pieces).map(([name, piece]) => ({
      name, tiles: FACINGS.map((facing) => tile("wall_" + id + "_" + piece + "_" + facing)),
    }))));
    const door = "wall_door_" + id;
    const corner = "wall_corner_" + id;
    const match = { theme: id, floor: "floor_" + wallFloorPairs[id][0] };
    sheets.push(makeSheet(door, "walls", [
      { name: "closed", tiles: FACINGS.map((facing) => tile(door + "_" + facing)) },
      { name: "open", tiles: FACINGS.map((facing) => tile(door + "_open_" + facing)) },
    ], { ...match, kind: "door" }));
    sheets.push(makeSheet(corner, "walls", [
      { name: "corner", tiles: FACINGS.map((facing) => tile(corner + "_" + facing)) },
    ], { ...match, kind: "corner" }));
    const low = { ...match, low: true } as const;
    const partition = "half_wall_" + id;
    const shortDoor = "room_door_" + id;
    const lowCorner = "half_wall_corner_" + id;
    sheets.push(makeSheet(partition, "walls", [
      { name: "base", tiles: FACINGS.map((facing) => tile(partition + "_" + facing)) },
      { name: "joined", tiles: FACINGS.map((facing) => tile(partition + "_join_" + facing)) },
    ], { ...low, kind: "partition" }));
    sheets.push(makeSheet(shortDoor, "walls", [
      { name: "closed", tiles: FACINGS.map((facing) => tile(shortDoor + "_" + facing)) },
      { name: "open", tiles: FACINGS.map((facing) => tile(shortDoor + "_open_" + facing)) },
    ], { ...low, kind: "door" }));
    sheets.push(makeSheet(lowCorner, "walls", [
      { name: "corner", tiles: FACINGS.map((facing) => tile(lowCorner + "_" + facing)) },
    ], { ...low, kind: "corner" }));
  }

  for (const category of Object.keys(expansionModels) as (keyof typeof expansionModels)[]) {
    for (const id of Object.keys(expansionModels[category])) {
      const base = FACINGS.map((facing) => tile(id + "_" + facing));
      const rows: SheetRow[] = [{ name: "base", tiles: base }];
      const front = base.map((view) => {
        const name = view.props?.front;
        return typeof name === "string" ? tile(name) : undefined;
      });
      if (front.some(Boolean)) rows.push({ name: "foreground", tiles: front });
      sheets.push(makeSheet(id, category, rows));
    }
  }
  return sheets;
}
