import defaultTmjRaw from "../assets/office/default.tmj?raw";
import builtinTmjRaw from "../assets/office/office.tmj?raw";
import tsjRaw from "../assets/office/tiles.tsj?raw";
import { reachableFrom } from "./astar";
import { loadOffice, MAX_SIDE, REQUIRED_AREAS, type OfficeMap } from "./tiled";

/** Custom layouts always use the built-in tileset (the starter copy in the layouts folder). */
export const DEFAULT_TSJ: unknown = JSON.parse(tsjRaw);
/** The Default office (20x20, prompt-07): the office shown unless Settings picks another. */
export const DEFAULT_MAP: OfficeMap = loadOffice(JSON.parse(defaultTmjRaw), DEFAULT_TSJ);
/** The Built-in office (40x26, the Central Operations Hub). */
export const BUILTIN_MAP: OfficeMap = loadOffice(JSON.parse(builtinTmjRaw), DEFAULT_TSJ);
/** Error lines shown for one broken layout. */
const MAX_ERRORS = 20;

/** Why a map cannot be the office: missing areas, points that are blocked, outside their area, doubled or unreachable, unknown tiles, a wrong size. Empty when it is usable. */
export function validateLayout(map: OfficeMap): string[] {
  const errors: string[] = [];
  const { width, height } = map;
  if (!(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 && width <= MAX_SIDE && height <= MAX_SIDE)) {
    return [`the map is ${width}×${height} tiles: too large or not a size (at most ${MAX_SIDE}×${MAX_SIDE})`];
  }
  for (const [name, tiles] of [["floor", map.floor], ["walls", map.walls]] as const) {
    if (!Array.isArray(tiles) || tiles.length !== width * height) {
      errors.push(`the ${name} layer has ${Array.isArray(tiles) ? tiles.length : 0} tiles, not ${width}×${height}`);
      continue;
    }
    tiles.forEach((gid, i) => {
      if (gid && !map.tiles.has(gid)) errors.push(`${name} tile ${gid} at ${i % width},${Math.floor(i / width)} is not in the tileset`);
    });
  }
  // a broken grid makes the path checks meaningless
  if (errors.length) return errors.slice(0, MAX_ERRORS);
  for (const id of REQUIRED_AREAS) {
    if (!map.areas.has(id)) errors.push(`no "${id}" area`);
    else if (!map.interactions.some((p) => p.area === id)) errors.push(`area "${id}" has no interaction point`);
  }
  const seen = new Set<string>();
  for (const p of map.interactions) {
    const at = `${p.tx},${p.ty}`;
    if (seen.has(at)) errors.push(`two interaction points at ${at}`);
    seen.add(at);
    if (map.isBlocked(p.tx, p.ty) || map.areaAt(p.tx, p.ty) !== p.area) errors.push(`the ${p.area} point at ${at} is not on a free tile of its area`);
  }
  const start = map.interactions.find((p) => p.area === "entrance");
  if (start) {
    const reachable = reachableFrom(map, start);
    for (const p of map.interactions) {
      if (map.isBlocked(p.tx, p.ty) || !reachable.has(p.ty * width + p.tx)) errors.push(`the ${p.area} point at ${p.tx},${p.ty} cannot be reached from the entrance`);
    }
  }
  return errors.slice(0, MAX_ERRORS);
}

/** A layout file's text as an office map, or why it cannot be one. Never throws. */
export function parseLayout(text: string, tsj: unknown): { map: OfficeMap } | { errors: string[] } {
  let map: OfficeMap;
  try {
    map = loadOffice(JSON.parse(text), tsj);
  } catch (e) {
    return { errors: [`not a usable Tiled map: ${e instanceof Error ? e.message : String(e)}`] };
  }
  const errors = validateLayout(map);
  return errors.length ? { errors } : { map };
}
