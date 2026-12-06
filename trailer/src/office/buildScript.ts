// W1 scene 04 construction order. Pure data: every frame comes from the caller's cue map.
import type { BuildCue, Furniture, OfficeMap, TileMeta } from "./types.ts";

export type BuildFrames = {
  floor: number;
  floorDuration: number;
  walls: number;
  wallsDuration: number;
  structure: number;
  desks: number;
  seating: number;
  storage: number;
  decor: number;
  equipment: number;
  other: number;
  rooms: number;
};

type Group = "structure" | "desks" | "seating" | "storage" | "decor" | "equipment" | "other";

const has = (name: string, ...words: string[]) => words.some((w) => name.includes(w));

/** Furniture group from its tile name. Every name maps to exactly one group. */
export function furnitureGroup(name: string): Group {
  if (has(name, "half_wall", "room_door", "front_wall", "door_")) return "structure";
  if (has(name, "workstation", "desk", "meeting_table", "table")) return "desks";
  if (has(name, "chair", "sofa", "bean_bag", "bench", "stool", "rocking")) return "seating";
  if (has(name, "bookshelf", "credenza", "filing", "cabinet", "shelving", "locker", "cupboard", "shelf"))
    return "storage";
  if (has(name, "plant", "lamp", "clock", "sign", "board", "poster", "rug", "trophy", "aquarium", "dinosaur", "hourglass", "sculpture", "terrarium", "mobile", "totem", "garden", "model"))
    return "decor";
  if (has(name, "rack", "printer", "console", "game", "softbox", "nas", "multimeter", "arcade", "tv", "monitor", "device"))
    return "equipment";
  return "other";
}

const byFurniturePosition = (tiles: Map<number, TileMeta>) => (a: Furniture, b: Furniture) => {
  const an = tiles.get(a.gid)?.name ?? "";
  const bn = tiles.get(b.gid)?.name ?? "";
  return a.ty - b.ty || a.tx - b.tx || an.localeCompare(bn);
};

/** The construction cues for the default office, with groups snapped on their beat frames. */
export function buildCues(map: OfficeMap, tiles: Map<number, TileMeta>, at: BuildFrames): BuildCue[] {
  const floor: [number, number][] = [];
  const walls: [number, number][] = [];
  for (let ty = 0; ty < map.height; ty++)
    for (let tx = 0; tx < map.width; tx++) {
      if (map.floor[ty * map.width + tx]) floor.push([tx, ty]);
      if (map.walls[ty * map.width + tx]) walls.push([tx, ty]);
    }
  floor.sort((a, b) => a[0] + a[1] - (b[0] + b[1]) || a[0] - b[0]);
  walls.sort((a, b) => a[1] - b[1] || a[0] - b[0]);

  const groups: Record<Group, number[]> = {
    structure: [], desks: [], seating: [], storage: [], decor: [], equipment: [], other: [],
  };
  const sorted = [...map.furniture].sort(byFurniturePosition(tiles));
  for (const f of sorted) groups[furnitureGroup(tiles.get(f.gid)?.name ?? "")].push(f.uid);

  const cue = (kind: Group): BuildCue => ({
    kind: "furniture",
    uids: groups[kind],
    at: at[kind],
    step: 2,
  });

  return [
    { kind: "floor", cells: floor, at: at.floor, duration: at.floorDuration },
    { kind: "walls", cells: walls, at: at.walls, duration: at.wallsDuration },
    ...(["structure", "desks", "seating", "storage", "decor", "equipment", "other"] as Group[]).map(cue),
    ...map.areas.map((area, i): BuildCue => ({ kind: "room", area: area.id, at: at.rooms + i * 2 })),
  ];
}

/** Every floor cell, wall cell and furniture uid must be revealed exactly once. */
export function assertBuildCoversMap(map: OfficeMap, cues: BuildCue[]): void {
  const seenFloor = new Set<string>();
  const seenWalls = new Set<string>();
  const seenUids = new Set<number>();
  const duplicate = (set: Set<unknown>, value: unknown, what: string) => {
    if (set.has(value)) throw new Error(`${what} revealed twice: ${String(value)}`);
    set.add(value);
  };
  for (const cue of cues) {
    if (cue.kind === "floor") for (const [tx, ty] of cue.cells) duplicate(seenFloor, `${tx},${ty}`, "floor cell");
    if (cue.kind === "walls") for (const [tx, ty] of cue.cells) duplicate(seenWalls, `${tx},${ty}`, "wall cell");
    if (cue.kind === "furniture") for (const uid of cue.uids) duplicate(seenUids, uid, "furniture uid");
  }
  const expectedFloor = map.floor.reduce((n, gid) => n + (gid ? 1 : 0), 0);
  const expectedWalls = map.walls.reduce((n, gid) => n + (gid ? 1 : 0), 0);
  if (seenFloor.size !== expectedFloor) throw new Error(`build reveals ${seenFloor.size} floor cells, map has ${expectedFloor}`);
  if (seenWalls.size !== expectedWalls) throw new Error(`build reveals ${seenWalls.size} wall cells, map has ${expectedWalls}`);
  if (seenUids.size !== map.furniture.length) throw new Error(`build reveals ${seenUids.size} furniture, map has ${map.furniture.length}`);
  for (const f of map.furniture) if (!seenUids.has(f.uid)) throw new Error(`furniture ${f.uid} is never revealed`);
}
