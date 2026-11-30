import { Grid } from "./grid.ts";
import { encodePng } from "./png.ts";

type Prop = { name: string; type: "string" | "bool"; value: string | boolean };
export type TileSpec = { name: string; grid: Grid; footprint: [number, number]; props?: Record<string, string | boolean> };
type TsjTile = { id: number; image: string; imagewidth: number; imageheight: number; x: number; y: number; width: number; height: number; properties: Prop[] };
export type Tsj = { type: "tileset"; version: "1.10"; tiledversion: string; name: string; tilewidth: number; tileheight: number; tilecount: number; columns: 0; objectalignment: "bottom"; tiles: TsjTile[] };

const ATLAS_WIDTH = 2048;
const TILE_H = 16; // Tiled stores isometric object positions in tileheight units on both axes.

/**
 * Image-collection tileset with sub-rectangles of one atlas (Tiled 1.9+). Each image is drawn with its
 * bottom center on the front corner of its footprint (style guide), which matches objectalignment "bottom".
 */
export function tileset(name: string, image: string, tiles: TileSpec[]): { png: Uint8Array; tsj: Tsj } {
  const placed: { x: number; y: number }[] = [];
  let x = 0;
  let y = 0;
  let row = 0;
  for (const t of tiles) {
    if (t.grid.width > ATLAS_WIDTH) throw new Error(`${t.name} wider than the atlas`);
    if (x + t.grid.width > ATLAS_WIDTH) [x, y, row] = [0, y + row, 0];
    placed.push({ x, y });
    x += t.grid.width;
    row = Math.max(row, t.grid.height);
  }
  const atlas = new Grid(ATLAS_WIDTH, y + row);
  tiles.forEach((t, i) => atlas.blit(t.grid, placed[i].x, placed[i].y));
  const props = (t: TileSpec): Prop[] => [
    { name: "name", type: "string", value: t.name },
    { name: "footprint", type: "string", value: `${t.footprint[0]}x${t.footprint[1]}` },
    ...Object.entries(t.props ?? {}).map(([k, v]): Prop => ({ name: k, type: typeof v === "boolean" ? "bool" : "string", value: v })),
  ];
  const tsj: Tsj = {
    type: "tileset",
    version: "1.10",
    tiledversion: "1.10.2",
    name,
    tilewidth: Math.max(...tiles.map((t) => t.grid.width)),
    tileheight: Math.max(...tiles.map((t) => t.grid.height)),
    tilecount: tiles.length,
    columns: 0,
    objectalignment: "bottom",
    tiles: tiles.map((t, i) => ({ id: i, image, imagewidth: atlas.width, imageheight: atlas.height, x: placed[i].x, y: placed[i].y, width: t.grid.width, height: t.grid.height, properties: props(t) })),
  };
  return { png: encodePng(atlas.width, atlas.height, atlas.toRgba()), tsj };
}

export type MapSpec = {
  width: number;
  height: number;
  tileset: string;
  floor: number[];
  walls: number[];
  furniture: { gid: number; tx: number; ty: number; w: number; h: number }[];
  areas: { name: string; tx: number; ty: number; w: number; h: number }[];
  interactions: { area: string; tx: number; ty: number; facing: "ne" | "nw" | "se" | "sw"; anim: string; role?: "look" | "read" }[];
};

/** Tiled 1.10 isometric map JSON with the five layers the office loader reads. */
export function officeMap(m: MapSpec) {
  for (const l of [m.floor, m.walls]) if (l.length !== m.width * m.height) throw new Error("layer size does not match the map");
  let id = 1;
  const str = (name: string, value: string) => ({ name, type: "string", value });
  const objects = (name: string, objs: object[]) => ({ type: "objectgroup", name, id: id++, visible: true, opacity: 1, x: 0, y: 0, objects: objs });
  const tiles = (name: string, data: number[]) => ({ type: "tilelayer", name, id: id++, visible: true, opacity: 1, x: 0, y: 0, width: m.width, height: m.height, data });
  let oid = 1;
  const layers = [
    tiles("floor", m.floor),
    tiles("walls", m.walls),
    objects(
      "furniture",
      m.furniture.map((f) => ({ id: oid++, gid: f.gid, x: (f.tx + f.w) * TILE_H, y: (f.ty + f.h) * TILE_H, width: 0, height: 0, rotation: 0, visible: true, name: "", type: "" })),
    ),
    objects(
      "areas",
      m.areas.map((a) => ({ id: oid++, name: a.name, type: "", x: a.tx * TILE_H, y: a.ty * TILE_H, width: a.w * TILE_H, height: a.h * TILE_H, rotation: 0, visible: true })),
    ),
    objects(
      "interactions",
      m.interactions.map((p) => ({
        id: oid++, name: "", type: "", point: true, rotation: 0, visible: true, width: 0, height: 0,
        x: (p.tx + 0.5) * TILE_H, y: (p.ty + 0.5) * TILE_H,
        properties: [str("area", p.area), str("facing", p.facing), str("anim", p.anim), ...(p.role ? [str("role", p.role)] : [])],
      })),
    ),
  ];
  return {
    type: "map", version: "1.10", tiledversion: "1.10.2", orientation: "isometric", renderorder: "right-down",
    width: m.width, height: m.height, tilewidth: 32, tileheight: TILE_H, infinite: false,
    nextlayerid: id, nextobjectid: oid, layers, tilesets: [{ firstgid: 1, source: m.tileset }],
  };
}
