// Reads the app's own Tiled map and sprite JSON into the office composer's model.
// Mirrors the parsing rules in src/office/tiled.ts and src/office/characters/sprites.ts.
import type {
  Anim,
  CharacterId,
  CharacterSheet,
  Facing,
  OfficeAssets,
  OfficeMap,
  SpriteSheet,
  TileMeta,
} from "./types.ts";
import { tileToScreen } from "./iso.ts";
import { ROBOTS, type RobotId } from "../../../src/office/characters/identity";
import { loadOffice as loadAppOffice } from "../../../src/office/tiled";

const TH = 16; // Tiled isometric object units = tileheight
const SIDE = new Set<string>(["ne", "nw", "se", "sw"]);
const ANIMATIONS = new Set<string>([
  "spawn", "exit", "walk", "idle", "processing", "coding", "refactoring", "reading",
  "researching", "resting", "completed", "collaborating", "delegating", "planning",
  "architecting", "executing", "testing", "debugging", "reviewing", "error", "permission", "waiting",
]);
/** The views the app draws: Claude's front/back sheet and the four diagonal facings of the others. */
const VIEWS = new Set<string>(["front", "back", "ne", "nw", "se", "sw"]);
const FACING_DIR: Record<Exclude<Facing, never>, string> = {
  ne: "north-east",
  nw: "north-west",
  se: "south-east",
  sw: "south-west",
};

type Json = Record<string, unknown>;
type Prop = { name: string; value: unknown };

const props = (o: Json): Record<string, unknown> =>
  Object.fromEntries(((o.properties as Prop[] | undefined) ?? []).map((p) => [p.name, p.value]));

/** Tileset tiles keyed by gid (id + 1, the map's firstgid is 1). */
export function parseTiles(tsj: unknown): Map<number, TileMeta> {
  const tiles = new Map<number, TileMeta>();
  for (const raw of ((tsj as Json).tiles as Json[]) ?? []) {
    const p = props(raw);
    const [fw, fh] = String(p.footprint ?? "1x1").split("x").map(Number);
    const screens =
      typeof p.screens === "string"
        ? p.screens.split(";").map((xy) => xy.split(",").map(Number) as [number, number])
        : null;
    const facing = typeof p.facing === "string" && SIDE.has(p.facing) ? (p.facing as Facing) : null;
    tiles.set((raw.id as number) + 1, {
      gid: (raw.id as number) + 1,
      name: String(p.name ?? ""),
      x: raw.x as number,
      y: raw.y as number,
      w: raw.width as number,
      h: raw.height as number,
      ax: Number(p.ax ?? 0),
      ay: Number(p.ay ?? 0),
      footprint: [fw, fh],
      facing,
      asset: typeof p.asset === "string" ? p.asset : null,
      seat: p.seat === true,
      blocks: p.blocks === true,
      layer: p.layer === "ground" || p.layer === "front" ? p.layer : null,
      screens: screens && screens.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)) ? screens : null,
      front: typeof p.front === "string" ? p.front : null,
      open: typeof p.open === "string" ? p.open : null,
      ...(typeof p.category === "string" ? { category: p.category } : {}),
      door: typeof p.door === "string" && SIDE.has(p.door) ? (p.door as Facing) : null,
    });
  }
  return tiles;
}

/** The map model the composer draws, from the same JSON the app reads. */
export function parseMap(tmj: unknown, tsj: unknown): { map: OfficeMap; tiles: Map<number, TileMeta> } {
  const m = tmj as Json;
  const layers = (m.layers as Json[]) ?? [];
  const layer = (name: string): Json => {
    const found = layers.find((l) => l.name === name);
    if (!found) throw new Error(`office map has no "${name}" layer`);
    return found;
  };
  const width = m.width as number;
  const height = m.height as number;
  if (!(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0)) {
    throw new Error(`office map is ${String(width)}x${String(height)}, not a size`);
  }
  const tiles = parseTiles(tsj);

  const furniture = ((layer("furniture").objects as Json[]) ?? []).map((o, index) => {
    const gid = o.gid as number;
    const info = tiles.get(gid);
    if (!info) throw new Error(`furniture uses unknown gid ${gid}`);
    const [w, h] = info.footprint;
    // The map's `uid` property is not unique (two objects share 197), so the composer uses the
    // object's array index as its identity. Order is stable in the committed .tmj.
    return { uid: index, gid, tx: (o.x as number) / TH - w, ty: (o.y as number) / TH - h, w, h };
  });

  const areas = ((layer("areas").objects as Json[]) ?? []).map((o) => ({
    id: String(o.name ?? ""),
    tx: (o.x as number) / TH,
    ty: (o.y as number) / TH,
    w: (o.width as number) / TH,
    h: (o.height as number) / TH,
  }));

  const interactions = ((layer("interactions").objects as Json[]) ?? []).map((o, i) => {
    const p = props(o);
    const area = String(p.area ?? "");
    return {
      id: `${area}-${i}`,
      area,
      tx: Math.floor((o.x as number) / TH),
      ty: Math.floor((o.y as number) / TH),
      facing: (typeof p.facing === "string" && SIDE.has(p.facing) ? p.facing : "sw") as Facing,
      anim: (typeof p.anim === "string" && ANIMATIONS.has(p.anim) ? p.anim : "idle") as Anim,
    };
  });

  return {
    map: {
      width,
      height,
      tileW: 32,
      tileH: 16,
      floor: (layer("floor").data as number[]) ?? [],
      walls: (layer("walls").data as number[]) ?? [],
      furniture,
      areas,
      interactions,
    },
    tiles,
  };
}

/** Atlas JSON (`frames` + `meta.frameTags`) into tag -> frames. */
export function parseAtlasTags(json: unknown): SpriteSheet["tags"] {
  const j = json as {
    frames: Record<string, { frame: { x: number; y: number; w: number; h: number }; duration: number }>;
    meta: { frameTags: { name: string; from: number; to: number }[] };
  };
  const names = Object.keys(j.frames);
  const tags: SpriteSheet["tags"] = {};
  for (const tag of j.meta.frameTags) {
    tags[tag.name] = names.slice(tag.from, tag.to + 1).map((name) => {
      const f = j.frames[name];
      return { x: f.frame.x, y: f.frame.y, w: f.frame.w, h: f.frame.h, duration: f.duration };
    });
  }
  return tags;
}

/**
 * A split-frame character sheet. `frameUrl(tag, index)` resolves the staged PNG for one frame;
 * frame sizes and durations come from the app's own sheet JSON.
 */
export function parseCharacterSheet(
  json: unknown,
  frameUrl: (tag: string, index: number) => string,
): CharacterSheet {
  const j = json as {
    frames: Record<string, { frame: { w: number; h: number }; duration: number }>;
    meta: {
      frameTags: { name: string; from: number; to: number }[];
      pivot?: { x: number; y: number };
      legRows?: number;
      hover?: number;
      top?: number;
    };
  };
  const names = Object.keys(j.frames);
  const frames: CharacterSheet["frames"] = {};
  for (const tag of j.meta.frameTags) {
    const anim = tag.name.split("_")[0];
    if (!ANIMATIONS.has(anim) || !VIEWS.has(tag.name.slice(anim.length + 1))) continue;
    frames[tag.name] = names.slice(tag.from, tag.to + 1).map((name, i) => {
      const f = j.frames[name];
      return { url: frameUrl(tag.name, i), w: f.frame.w, h: f.frame.h, duration: f.duration };
    });
  }
  const first = j.frames[names[0]].frame;
  return {
    frames,
    pivot: j.meta.pivot ?? { x: Math.floor(first.w / 2), y: first.h },
    frame: { w: first.w, h: first.h },
    legRows: j.meta.legRows ?? 0,
    hover: j.meta.hover ?? 0,
    top: j.meta.top ?? first.h,
    mirrorEast: false,
  };
}

export type Resolve = (path: string) => string;
export type FetchJson = (path: string) => Promise<unknown>;

/** Where a tile image's top-left goes: its footprint's front corner minus the tile's anchor. */
export function tileAnchor(
  tiles: Map<number, TileMeta>,
  gid: number,
  tx: number,
  ty: number,
): { x: number; y: number; w: number; h: number; ax: number; ay: number } {
  const tile = tiles.get(gid);
  if (!tile) throw new Error(`unknown tile gid ${gid}`);
  const p = tileToScreen(tx + tile.footprint[0], ty + tile.footprint[1]);
  return { x: p.x - tile.ax, y: p.y - tile.ay, w: tile.w, h: tile.h, ax: tile.ax, ay: tile.ay };
}

const isRobot = (character: CharacterId): character is RobotId => (ROBOTS as readonly string[]).includes(character);

/** The art-library folder of a character: the Custom Agent robot is `custom-agent`, the 12 robots sit in `reference-robots`. */
function characterFolder(character: CharacterId): string {
  if (character === "robot") return "custom-agent";
  return isRobot(character) ? `reference-robots/${character}` : character;
}

/** One staged file path for a split frame. Claude uses `front|back`; the others use four directions. */
export function characterFramePath(character: CharacterId, tag: string, index: number): string {
  const [anim, view] = tag.split("_");
  const dir = character === "claude" ? view : FACING_DIR[view as Facing] ?? view;
  const file = `${anim}-${dir}-${String(index).padStart(2, "0")}.png`;
  return `app/art-library/characters/${characterFolder(character)}/frames/${anim}/${dir}/${file}`;
}

const RINGS = ["ring_parent", "ring_parent_dotted", "ring_sub", "ring_sub_dotted"];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** A copy of an image with ramp 0's shades replaced by another ramp's (swapRamp in src/office/characters/sprites.ts). */
async function recolor(url: string, from: readonly string[], to: readonly string[]): Promise<string> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const swap = new Map(from.map((hex, i) => [rgb(hex).join(","), rgb(to[i])]));
  for (let i = 0; i < data.data.length; i += 4) {
    if (data.data[i + 3] === 0) continue;
    const target = swap.get(`${data.data[i]},${data.data[i + 1]},${data.data[i + 2]}`);
    if (target) [data.data[i], data.data[i + 1], data.data[i + 2]] = target;
  }
  ctx.putImageData(data, 0, 0);
  return canvas.toDataURL("image/png");
}

/** Loads every staged asset the composer needs. Call from a `useEffect`/`delayRender` gate. */
export async function loadOfficeAssets(resolve: Resolve, fetchJson: FetchJson): Promise<OfficeAssets> {
  const [tmj, tsj, screensJson, indicatorsJson, effectsJson, mascotJson, codexJson, deepseekJson, geminiJson] =
    await Promise.all([
      fetchJson("app/office/default.tmj"),
      fetchJson("app/office/tiles.tsj"),
      fetchJson("app/sprites/screens.json"),
      fetchJson("app/sprites/indicators.json"),
      fetchJson("app/sprites/effects.json"),
      fetchJson("app/sprites/mascot.json"),
      fetchJson("app/sprites/codex.json"),
      fetchJson("app/sprites/deepseek.json"),
      fetchJson("app/sprites/gemini.json"),
    ]);

  const { map, tiles } = parseMap(tmj, tsj);
  const robotJsons = await Promise.all(ROBOTS.map((id) => fetchJson(`app/sprites/reference-robots/${id}.json`)));
  const [customJson, ramps, officeNames] = await Promise.all([
    fetchJson("app/sprites/robot.json"),
    fetchJson("app/agent-ramps.json") as Promise<string[][]>,
    fetchJson("app/offices/index.json") as Promise<string[]>,
  ]);
  const offices = Object.fromEntries(await Promise.all(officeNames.map(async (name) => {
    const office = await fetchJson(`app/offices/${name}.tmj`); // staticFile encodes the name
    return [name, { map: parseMap(office, tsj).map, app: loadAppOffice(office, tsj) }] as const;
  })));
  const rings = await Promise.all(ramps.map(async (ramp) => Object.fromEntries(await Promise.all(RINGS.map(async (tag) => {
    const name = tag.replaceAll("_", "-");
    return [tag, await recolor(resolve(`app/art-library/characters/claude/frames/${name}/${name}-00.png`), ramps[0], ramp)] as const;
  })))));
  const atlas = (name: string, json: unknown): SpriteSheet => ({
    url: resolve(`app/sprites/${name}.png`),
    tags: parseAtlasTags(json),
  });
  const character = (name: CharacterId, json: unknown, mirrorEast: boolean): CharacterSheet => {
    const sheet = parseCharacterSheet(json, (tag, i) => resolve(characterFramePath(name, tag, i)));
    // src/office/characters/sprites.ts gives the Claude sheet these numbers (its JSON has none).
    return { ...sheet, mirrorEast, ...(name === "claude" ? { legRows: 2, hover: 0, top: 13 } : {}) };
  };

  return {
    map,
    tiles,
    atlasUrl: resolve("app/office/tiles.png"),
    sprites: {
      screens: atlas("screens", screensJson),
      indicators: atlas("indicators", indicatorsJson),
      effects: atlas("effects", effectsJson),
    },
    characters: {
      claude: character("claude", mascotJson, true),
      codex: character("codex", codexJson, false),
      deepseek: character("deepseek", deepseekJson, false),
      gemini: character("gemini", geminiJson, false),
      robot: character("robot", customJson, false),
      ...Object.fromEntries(ROBOTS.map((id, i) => [id, character(id, robotJsons[i], false)])),
    } as Record<CharacterId, CharacterSheet>,
    rings,
    ringPivot: (mascotJson as { meta: { pivot: { x: number; y: number } } }).meta.pivot,
    offices,
  };
}
