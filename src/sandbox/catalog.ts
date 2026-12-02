/** My Office catalog. Existing tile IDs are stable. Collection entries come from atlas metadata. */
import { DEFAULT_TSJ } from "../office/layout";
import type { AssetLayer, AssetView, CatalogAsset, CategoryId, Facing, FloorMaterial, WallFitting, WallTheme } from "./types";

/** The tileset's facing order (tools/pixel-art/tiles.ts). */
const FACINGS: readonly Facing[] = ["sw", "se", "ne", "nw"];

interface RawTile {
  imagewidth: number;
  imageheight: number;
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  properties: { name: string; value: unknown }[];
}

const RAW = (DEFAULT_TSJ as { tiles: RawTile[] }).tiles;
const key = (asset: string, facing: Facing) => `${asset}|${facing}`;

/** gid → atlas rectangle, footprint, tileset asset and facing. */
const RECT = new Map<number, { x: number; y: number; w: number; h: number }>();
const SIZE = new Map<number, { w: number; h: number }>();
const TILE_ASSET = new Map<number, string>();
const TILE_FACE = new Map<number, Facing>();
/** Every tile that carries an asset and a facing: `asset|facing` → gid. Covers `_join`/`_open` twins too. */
const VIEW_GID = new Map<string, number>();

const materials: [string,string,number][] = [];
const themeIds = new Set<string>();
const collectionGroups: [CategoryId, string | null, string[]][] = [];
const seatFronts: [number,string,Facing][] = [];
const wallFittings = new Map<string, WallFitting>();
const title = (id: string) => id.replace(/_/g, " ").replace(/\b(?:esd|nas|pcb|ups)\b|^./g, (word) => word.toUpperCase());
export const ATLAS_SIZE = { width: RAW[0].imagewidth, height: RAW[0].imageheight };

for (const t of RAW) {
  const gid = t.id + 1;
  const p = new Map(t.properties.map((x) => [x.name, x.value]));
  RECT.set(gid, { x: t.x, y: t.y, w: t.width, h: t.height });
  const [w, h] = String(p.get("footprint") ?? "1x1").split("x").map(Number);
  SIZE.set(gid, { w, h });
  const asset = p.get("asset");
  const facing = p.get("facing");
  const material = p.get("material");
  if (typeof material === "string") materials.push(["floor_"+material,title(material),gid]);
  const theme = p.get("theme");
  if (typeof theme === "string") themeIds.add(theme);
  const category = p.get("category");
  if (typeof asset === "string" && category && facing === "sw") {
    const family = p.get("family");
    collectionGroups.push([category as CategoryId, typeof family === "string" ? family : null, [asset]]);
    const kind = p.get("wallFitting");
    const wallTheme = p.get("wallTheme");
    const floor = p.get("matchingFloor");
    if ((kind === "partition" || kind === "door" || kind === "corner") && typeof wallTheme === "string" && typeof floor === "string") {
      wallFittings.set(asset, { kind, theme: wallTheme, floor, ...(p.get("lowWall") === true ? { low: true } : {}) });
    }
  }
  const owner = p.get("seatOwner");
  if (typeof owner === "string") seatFronts.push([gid,owner,facing as Facing]);
  if (typeof asset !== "string" || typeof facing !== "string" || !FACINGS.includes(facing as Facing)) continue;
  TILE_ASSET.set(gid, asset);
  TILE_FACE.set(gid, facing as Facing);
  VIEW_GID.set(key(asset, facing as Facing), gid);
}

/**
 * Per-tile facts a doc does not carry. ax/ay: where the footprint's front corner falls inside the tile image.
 * layer: "ground" draws under every object, "front" over its tile. front: a seat's overlay (backrest, sofa arm).
 * seat and blocks as `loadOffice` reads them: `blocks` stays undefined when the tile does not say.
 */
export interface TileMeta {
  ax: number;
  ay: number;
  layer: "ground" | "front" | null;
  front: number | null;
  seat: boolean;
  blocks: boolean | undefined;
  /** The sides (by the facing crossed in) that block a step, as `loadOffice` reads them. */
  edges: Facing[];
}

const META = new Map<number, TileMeta>();
{
  const byName = new Map<string, number>();
  for (const t of RAW) {
    const name = t.properties.find((p) => p.name === "name")?.value;
    if (typeof name === "string") byName.set(name, t.id + 1);
  }
  for (const t of RAW) {
    const p = new Map(t.properties.map((x) => [x.name, x.value]));
    const layer = p.get("layer");
    const front = p.get("front");
    const blocks = p.get("blocks");
    const edges = String(p.get("edges") ?? "").split(",").filter((e): e is Facing => FACINGS.includes(e as Facing));
    META.set(t.id + 1, {
      ax: Number(p.get("ax")),
      ay: Number(p.get("ay")),
      layer: layer === "ground" || layer === "front" ? layer : null,
      front: typeof front === "string" ? (byName.get(front) ?? null) : null,
      seat: p.get("seat") === true,
      blocks: typeof blocks === "boolean" ? blocks : undefined,
      edges,
    });
  }
}

/** The renderer's and the room rules' facts about one tile; undefined for a gid the tileset lacks. */
export function tileMeta(gid: number): TileMeta | undefined {
  return META.get(gid);
}

// ---- floors: base gid, then _l, _r, _lr (all verified contiguous in FACTS-P3.md)

const FLOOR_SPEC: readonly [id: string, label: string, base: number][] = [
  ["floor_wood", "Wood", 1],
  ["floor_blue", "Blue tile", 5],
  ["floor_carpet", "Carpet", 9],
  ["floor_stone", "Stone", 44],
  ["floor_navy", "Navy", 48],
  ["floor_cream", "Cream", 52],
  ["floor_walk", "Walkway", 249],
  ["floor_walk_lane", "Walkway + lane", 253],
  ["floor_walk_lane_mid", "Walkway lane, middle", 257],
  ["floor_slate", "Slate", 261],
  ["floor_lab", "Lab tile", 265],
  ...materials,
];

/** The floor materials. `gid` is the base tile; resolve.ts picks the edge tile from the cell. */
export const FLOORS: readonly FloorMaterial[] = FLOOR_SPEC.map(([id, label, gid]) => ({ id, label, gid, legacy: false }));

const FLOOR_BY_ID = new Map(FLOORS.map((f) => [f.id, f]));

/** A material's four tiles. */
export function floorGids(id: string): { base: number; l: number; r: number; lr: number } | undefined {
  const f = FLOOR_BY_ID.get(id);
  return f ? { base: f.gid, l: f.gid + 1, r: f.gid + 2, lr: f.gid + 3 } : undefined;
}

export function floorById(id: string): FloorMaterial | undefined {
  return FLOOR_BY_ID.get(id);
}

// ---- wall themes: four piece kinds per theme, gids in FACINGS order

type Pieces = {
  plain: Record<Facing, number>;
  win: Record<Facing, number>;
  edge: Record<Facing, number> | null;
  corner: Record<Facing, number>;
};
const g4 = (sw: number, se: number, ne: number, nw: number): Record<Facing, number> => ({ sw, se, ne, nw });

function themeRecord(id: string): [string,string,boolean,Pieces] {
  const piece = (kind: string) => Object.fromEntries(FACINGS.map(facing =>
    [facing, VIEW_GID.get(key(`wall_${id}_${kind}`, facing))!])) as Record<Facing,number>;
  return [id,title(id),false,{plain:piece("plain"),win:piece("win"),edge:piece("edge"),corner:piece("corner")}];
}
const WALL_SPEC: readonly [id: string, label: string, legacy: boolean, pieces: Pieces][] = [
  ["research", "Research", false, { plain: g4(269, 272, 346, 347), win: g4(270, 273, 348, 349), edge: g4(271, 274, 350, 351), corner: g4(275, 352, 353, 354) }],
  ["conference", "Conference", false, { plain: g4(276, 279, 355, 356), win: g4(277, 280, 357, 358), edge: g4(278, 281, 359, 360), corner: g4(282, 361, 362, 363) }],
  ["architecture", "Architecture", false, { plain: g4(283, 286, 364, 365), win: g4(284, 287, 366, 367), edge: g4(285, 288, 368, 369), corner: g4(289, 370, 371, 372) }],
  ["lounge", "Lounge", false, { plain: g4(290, 293, 373, 374), win: g4(291, 294, 375, 376), edge: g4(292, 295, 377, 378), corner: g4(296, 379, 380, 381) }],
  ["hall", "Hall", false, { plain: g4(297, 300, 382, 383), win: g4(298, 301, 384, 385), edge: g4(299, 302, 386, 387), corner: g4(303, 388, 389, 390) }],
  ...Array.from(themeIds,themeRecord),
  ["blue", "Blue", true, { plain: g4(13, 15, 123, 124), win: g4(14, 16, 125, 126), edge: null, corner: g4(17, 127, 128, 129) }],
  ["cream", "Cream", true, { plain: g4(18, 20, 130, 131), win: g4(19, 21, 132, 133), edge: null, corner: g4(22, 134, 135, 136) }],
];

/** Wall themes, including legacy blue and cream. */
export const WALL_THEMES: readonly WallTheme[] = WALL_SPEC.map(([id, label, legacy]) => ({ id, label, legacy }));

const PIECES = new Map(WALL_SPEC.map(([id, , , pieces]) => [id, pieces]));
/** Every wall piece gid → its theme and whether it is the window piece. */
const WALL_PIECE = new Map<number, { theme: string; window: boolean }>();
for (const [theme, , , pieces] of WALL_SPEC) {
  for (const facing of FACINGS) {
    WALL_PIECE.set(pieces.plain[facing], { theme, window: false });
    WALL_PIECE.set(pieces.win[facing], { theme, window: true });
    if (pieces.edge) WALL_PIECE.set(pieces.edge[facing], { theme, window: false });
    WALL_PIECE.set(pieces.corner[facing], { theme, window: false });
  }
}

/** A theme's four piece kinds, gids per facing; `edge` is null for the legacy themes. */
export function wallPieces(theme: string): Pieces | undefined {
  return PIECES.get(theme);
}

export function wallThemeById(id: string): WallTheme | undefined {
  return WALL_THEMES.find((w) => w.id === id);
}

// ---- front overlays: renderer-only tiles that sit over a seat

/** gid, the seat it covers, its facing. */
const FRONT_SPEC: readonly [gid: number, asset: string, facing: Facing][] = [
  [60, "task_chair", "ne"],
  [61, "task_chair", "nw"],
  [64, "sofa_near", "sw"],
  [67, "sofa_near", "se"],
  [108, "armchair", "ne"],
  [110, "armchair", "nw"],
  [112, "armchair", "sw"],
  [114, "armchair", "se"],
  [116, "sofa_far", "ne"],
  [118, "sofa_near", "ne"],
  [120, "sofa_far", "nw"],
  [122, "sofa_near", "nw"],
  ...seatFronts,
];

const FRONT = new Map(FRONT_SPEC.map(([gid, asset, facing]) => [key(asset, facing), gid]));
const FRONT_BY_GID = new Map(FRONT_SPEC.map(([gid, asset, facing]) => [gid, { asset, facing }]));

/** The front overlays: renderer-only tiles drawn over a seat, never a placed asset. */
export const FRONT_TILES: readonly { gid: number; asset: string; facing: Facing }[] = FRONT_SPEC.map(([gid, asset, facing]) => ({ gid, asset, facing }));

/** The overlay a seat's front is drawn with, if the tileset has one. */
export function frontGid(asset: string, facing: Facing): number | undefined {
  return FRONT.get(key(asset, facing));
}

export function isFrontGid(gid: number): boolean {
  return FRONT_BY_GID.has(gid);
}

// ---- panel assets

/** The 10 legacy panel assets (the other 6 legacy ids are wall themes, not assets). */
export const LEGACY_IDS: readonly string[] = ["half_wall_blue", "half_wall_cream", "front_wall_blue", "door_blue", "door_cream", "door_x_cream", "sofa", "glass", "plant", "plant_tall"];
const LEGACY = new Set(LEGACY_IDS);

/** id lists by category and family, in panel order; layer, views and legacy are derived from them. */
const GROUPS: readonly [CategoryId, string | null, string[]][] = [
  ["walls", "half_wall", ["half_wall_research", "half_wall_conference", "half_wall_architecture", "half_wall_lounge", "half_wall_engineering", "half_wall_qa", "half_wall_reception"]],
  ["walls", "half_wall_corner", ["half_wall_corner_research", "half_wall_corner_conference", "half_wall_corner_architecture", "half_wall_corner_lounge", "half_wall_corner_engineering", "half_wall_corner_qa", "half_wall_corner_reception"]],
  ["walls", "door", ["room_door_research", "room_door_conference", "room_door_architecture", "room_door_lounge", "room_door_engineering", "room_door_qa", "room_door_reception"]],
  ["walls", null, ["entrance_door"]],
  ...collectionGroups,
  ["walls", "front_wall", ["front_wall_cream"]],
  ["walls", "half_wall", ["half_wall_blue", "half_wall_cream"]],
  ["walls", "front_wall", ["front_wall_blue"]],
  ["walls", null, ["door_blue", "door_cream", "door_x_cream"]],
  ["seating", null, ["chair", "task_chair", "armchair", "bean_bag", "sofa_pair", "sofa"]],
  ["furniture", "desk", ["workstation", "workstation_dark", "workstation_oak", "workstation_white", "workstation_slate", "workstation_test", "workstation_review"]],
  ["furniture", null, ["test_bench", "review_desk", "reading_desk", "drafting_table", "reception_desk", "coffee_table", "meeting_table", "bookshelf", "card_catalog", "credenza", "device_rack", "filing_cabinet", "plan_cabinet", "rack"]],
  ["furniture", "board", ["bug_board", "diagram_board"]],
  ["furniture", null, ["tv"]],
  ["furniture", "board", ["whiteboard"]],
  ["decor", "sign", ["sign_board", "sign_book", "sign_code", "sign_compass", "sign_cup", "sign_flask", "sign_magnifier"]],
  ["decor", null, ["sign_stand_cup", "sign_stand_flask", "sign_stand_magnifier", "globe", "mat", "model_table", "waiting_bench", "glass", "plant", "plant_tall"]],
  ["equipment", null, ["arcade", "coffee_machine", "game_console", "lava_lamp", "printer", "standing_lamp", "vending_machine", "water_cooler"]],
];
const ASSET_SPEC = GROUPS.flatMap(([category, family, ids]) => ids.map((id) => [id, category, family] as const));

/** Short user-facing labels that the id alone cannot say well; the rest are title-cased. */
const LABELS: Readonly<Record<string, string>> = {
  printer_3d: "3D printer",
  bottle_rack_dispenser: "Bottle rack dispenser",
  half_wall_research: "Research partition",
  half_wall_conference: "Conference partition",
  half_wall_architecture: "Architecture partition",
  half_wall_lounge: "Lounge partition",
  half_wall_engineering: "Engineering partition",
  half_wall_qa: "QA partition",
  half_wall_reception: "Reception partition",
  half_wall_corner_research: "Research corner",
  half_wall_corner_conference: "Conference corner",
  half_wall_corner_architecture: "Architecture corner",
  half_wall_corner_lounge: "Lounge corner",
  half_wall_corner_engineering: "Engineering corner",
  half_wall_corner_qa: "QA corner",
  half_wall_corner_reception: "Reception corner",
  half_wall_blue: "Blue partition",
  half_wall_cream: "Cream partition",
  room_door_research: "Research door",
  room_door_conference: "Conference door",
  room_door_architecture: "Architecture door",
  room_door_lounge: "Lounge door",
  room_door_engineering: "Engineering door",
  room_door_qa: "QA door",
  room_door_reception: "Reception door",
  entrance_door: "Entrance door",
  front_wall_cream: "Cream front wall",
  front_wall_blue: "Blue front wall",
  door_blue: "Blue door",
  door_cream: "Cream door",
  door_x_cream: "Glass door",
  sofa: "Old sofa",
  sofa_pair: "Sofa",
  workstation: "Plain desk",
  workstation_dark: "Dark desk",
  workstation_oak: "Oak desk",
  workstation_white: "White desk",
  workstation_slate: "Slate desk",
  workstation_test: "Test desk",
  workstation_review: "QA review desk",
  review_desk: "Review desk",
  test_bench: "Test bench",
  card_catalog: "Card catalogue",
  device_rack: "Server rack",
  bug_board: "Kanban board",
  diagram_board: "Diagram board",
  tv: "Screen",
  sign_board: "Board sign",
  sign_book: "Book sign",
  sign_code: "</> sign",
  sign_compass: "Compass sign",
  sign_cup: "Cup sign",
  sign_flask: "Flask sign",
  sign_magnifier: "Search sign",
  sign_stand_cup: "Cup post sign",
  sign_stand_flask: "Flask post sign",
  sign_stand_magnifier: "Search post sign",
  glass: "Glass divider",
  plant_tall: "Tall plant",
};

/** mat is the only ground asset; the seven plaque signs hang on a back wall. */
function layerOf(id: string): AssetLayer {
  if (id === "mat") return "ground";
  if (/^sign_(board|book|code|compass|cup|flask|magnifier)$/.test(id)) return "wall";
  return "object";
}

/** The composite Sofa: two 1x1 halves, side by side along row 0 or stacked along column 0. */
function sofaViews(): Partial<Record<Facing, AssetView>> {
  const view = (facing: Facing, w: number, h: number, dx: number, dy: number): AssetView => ({
    w,
    h,
    parts: [
      { gid: VIEW_GID.get(key("sofa_far", facing))!, dx: 0, dy: 0, w: 1, h: 1 },
      { gid: VIEW_GID.get(key("sofa_near", facing))!, dx, dy, w: 1, h: 1 },
    ],
  });
  return { sw: view("sw", 2, 1, 1, 0), se: view("se", 1, 2, 0, 1), ne: view("ne", 2, 1, 1, 0), nw: view("nw", 1, 2, 0, 1) };
}

function viewsOf(id: string, layer: AssetLayer): Partial<Record<Facing, AssetView>> {
  if (id === "sofa_pair") return sofaViews();
  const out: Partial<Record<Facing, AssetView>> = {};
  for (const facing of FACINGS) {
    // Wall signs only hang on row 0 (sw) and column 0 (se); the tileset's ne/nw twins are never placeable.
    if (layer === "wall" && facing !== "sw" && facing !== "se") continue;
    const gid = VIEW_GID.get(key(id, facing));
    if (gid === undefined) continue;
    const size = SIZE.get(gid)!;
    out[facing] = { w: size.w, h: size.h, parts: [{ gid, dx: 0, dy: 0, w: size.w, h: size.h }] };
  }
  return out;
}

/** Placeable panel items, including the composite sofa and legacy assets. */
export const ASSETS: readonly CatalogAsset[] = ASSET_SPEC.map(([id, category, family]) => {
  const fitting = wallFittings.get(id);
  const layer = layerOf(id);
  return {
    id,
    label: fitting ? title(fitting.theme) + (fitting.low ? " " : " full-height ") + fitting.kind : LABELS[id] ?? title(id),
    category,
    layer,
    views: viewsOf(id, layer),
    family,
    legacy: LEGACY.has(id) || Boolean(fitting && !fitting.low),
    ...(fitting ? { fitting } : {}),
  };
});

const ASSET_BY_ID = new Map(ASSETS.map((a) => [a.id, a]));

export function assetById(id: string): CatalogAsset | undefined {
  return ASSET_BY_ID.get(id);
}

/** The atlas rectangle of one tile, for Thumb. */
export function tileRect(gid: number): { x: number; y: number; w: number; h: number } | null {
  return RECT.get(gid) ?? null;
}

/** The footprint of one tile, independent of the atlas rectangle. */
export function tileSize(gid: number): { w: number; h: number } | null {
  return SIZE.get(gid) ?? null;
}

/** The gid of the tile that draws a single-tile asset at this facing. Undefined for the two-part Sofa. */
export function gidOfView(asset: string, facing: Facing): number | undefined {
  return VIEW_GID.get(key(asset, facing));
}

/**
 * Base object views, including unused sign facings. The composite sofa owns its two halves.
 */
export const TILE_VIEWS: readonly { gid: number; asset: string; facing: Facing }[] = RAW.flatMap((t) => {
  const gid = t.id + 1;
  const asset = TILE_ASSET.get(gid);
  const facing = TILE_FACE.get(gid);
  if (asset === undefined || facing === undefined) return [];
  if (/_(join[a-z]*|open)$/.test(asset)) return [];
  if (asset === "sofa_far" || asset === "sofa_near") return [];
  // A theme piece is a wall tile, not an asset view.
  if (WALL_PIECE.has(gid)) return [];
  return [{ gid, asset, facing }];
});

/** The 8 tiles of the two sofa halves: the composite Sofa owns them, so they are not panel assets. */
export const SOFA_HALVES: readonly { gid: number; asset: string; facing: Facing }[] = RAW.flatMap((t) => {
  const gid = t.id + 1;
  const asset = TILE_ASSET.get(gid);
  const facing = TILE_FACE.get(gid);
  if ((asset !== "sofa_far" && asset !== "sofa_near") || facing === undefined) return [];
  return [{ gid, asset, facing }];
});

// ---- derived tiles: the `_join` twins, their forward/both variants, the corner variants and the `_open` twin

/** The `_join` twin of a half wall or the low front wall, if the tileset has one: its back end joins. */
export function joinGid(asset: string, facing: Facing): number | undefined {
  return VIEW_GID.get(key(`${asset}_join`, facing));
}

/** The twin whose front end joins the piece ahead, for a wall that continues forward (prompt-16 follow-up 2). */
export function forwardJoinGid(asset: string, facing: Facing): number | undefined {
  return VIEW_GID.get(key(`${asset}_joinf`, facing));
}

/** The twin whose two ends both join, for a wall between two pieces. */
export function bothJoinGid(asset: string, facing: Facing): number | undefined {
  return VIEW_GID.get(key(`${asset}_joinb`, facing));
}

/** A half-wall corner variant whose given forward arms (mask "x", "y" or "xy") ghost the wall ahead, if the tileset has one. */
export function cornerJoinGid(asset: string, mask: string, facing: Facing): number | undefined {
  return VIEW_GID.get(key(`${asset}_join${mask}`, facing));
}

/** A half wall's end piece for a code like "nv" (tools/pixel-art/tiles.ts halfWallEnds), if the tileset has one. */
export function endGid(asset: string, facing: Facing, code: string): number | undefined {
  return VIEW_GID.get(key(`${asset}_end_${code}`, facing));
}

/** The `_open` twin of a door, if the tileset has one. */
export function openGid(asset: string, facing: Facing): number | undefined {
  return VIEW_GID.get(key(`${asset}_open`, facing));
}

// ---- gid → asset

/** The base asset a gid belongs to: join twins (and their variants) and opens map to their base id, fronts to their seat. */
export function assetOfGid(gid: number): string | undefined {
  const front = FRONT_BY_GID.get(gid);
  if (front) return front.asset;
  const asset = TILE_ASSET.get(gid);
  if (!asset) return undefined;
  if (/_(join[a-z]*|open)$/.test(asset)) return asset.replace(/_(join[a-z]*|open)$/, "");
  // Wall pieces are tileset tiles, not panel assets: use wallPieces() for those.
  return WALL_PIECE.has(gid) ? undefined : asset;
}

/** The base asset and facing of a gid that draws one. Theme pieces keep their own piece id. */
export function faceOfGid(gid: number): { asset: string; facing: Facing } | undefined {
  const front = FRONT_BY_GID.get(gid);
  if (front) return front;
  const asset = TILE_ASSET.get(gid);
  const facing = TILE_FACE.get(gid);
  if (asset === undefined || facing === undefined) return undefined;
  return { asset: asset.replace(/_(join[a-z]*|open|end_[ncj][nvs])$/, ""), facing };
}

/** A wall piece gid → its theme and kind, for reading a saved doc. */
export function wallPiece(gid: number): { theme: string; window: boolean } | undefined {
  return WALL_PIECE.get(gid);
}
