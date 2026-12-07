import { readFileSync } from "node:fs";
import type { TileSpec } from "./tiled.ts";

// Tile ids are saved in offices (Tiled gid = id + 1), so an id may never move. This is the tile name per id at the
// last release; new tiles must be appended after it.
const NAMES = new TextDecoder().decode(readFileSync(new URL("./tile-id-baseline.txt", import.meta.url))).trim().split(/\r?\n/);
const BASELINE_IDS = new Map(NAMES.map((name, id) => [name, id]));

/**
 * Puts every baseline tile back at its baseline id and appends new tiles after them, keeping the order in which the
 * new tiles were generated. Throws if a baseline tile is missing, because saved offices still refer to its id.
 */
export function appendOnly(tiles: TileSpec[]): TileSpec[] {
  const present = new Set(tiles.map((t) => t.name));
  const missing = NAMES.filter((name) => !present.has(name));
  if (missing.length) throw new Error(`Baseline tiles missing, saved office ids would break: ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? ", ..." : ""}`);
  return [...tiles].sort((a, b) => {
    const aId = BASELINE_IDS.get(a.name);
    const bId = BASELINE_IDS.get(b.name);
    if (aId === undefined && bId === undefined) return 0;
    if (aId === undefined) return 1;
    if (bId === undefined) return -1;
    return aId - bId;
  });
}
