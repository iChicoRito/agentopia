import { DEFAULT_TSJ, parseLayout } from "../office/layout";
import { ACTIVE_LOGO_THEME, AGENTOPIA_PATTERN, PARTICLES_DEFAULT, readBackground } from "../office/backgrounds";
import { deriveSeatSpots } from "../office/seats";
import type { OfficeMap } from "../office/tiled";
import { roomKind, roomsOverlap, seatSourceOf, spotsFor } from "./rooms";
import { OFFICE_MAX_SIDE, OFFICE_MIN_SIDE, type DocObject, type OfficeDoc, type Room } from "./types";

/**
 * The saved form of a My Office office: the same five-layer Tiled map the art tool writes (`tools/pixel-art/tiled.ts`).
 * The office loader (`src/office/tiled.ts`) must read it too, which is why the furniture position is `(tx + w) * 16`
 * and the gids are the tileset's ids plus one. The file names `tiles.tsj` but `offices\` holds no tileset, so opening
 * one in Tiled needs `tiles.tsj` and `tiles.png` beside it (copy both from the layouts folder).
 *
 * Rooms (ADR-0017): `areas` holds the marked rooms, and `interactions` the spots derived from them (`spotsFor`),
 * plus a resting spot for every further seat the core derivation finds (src/office/seats.ts), so the live office
 * reads a saved office like any layout. Interactions are never read back: the rooms are the truth.
 */
export const FORMAT_VERSION = 1;

/** Tiled stores isometric object positions in tileheight units on both axes. */
const TH = 16;
/** Error lines shown for one broken office file (as src/office/layout.ts). */
const MAX_ERRORS = 20;
/** Longest accepted office type: any of OFFICE_TYPES fits. */
const MAX_TYPE = 64;
/** A furniture uid must be a positive int32: `docToOffice` derives nextUid from the largest one. */
const UID_MAX = 2147483647;

type Json = Record<string, unknown>;
type Prop = { name: string; value: unknown };

/** gid → footprint, read once from the tileset: a stored size is never the truth (it swaps with the facing). */
const FOOTPRINT = new Map<number, [number, number]>();
for (const t of (DEFAULT_TSJ as { tiles: { id: number; properties: Prop[] }[] }).tiles) {
  const p = Object.fromEntries(t.properties.map((x) => [x.name, x.value]));
  const [w, h] = String(p.footprint ?? "1x1").split("x").map(Number);
  FOOTPRINT.set(t.id + 1, [w, h]);
}

const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const propsOf = (o: Json): Record<string, unknown> => Object.fromEntries(array(o.properties as Prop[]).map((p) => [(p as Prop).name, (p as Prop).value]));

/**
 * The office as Tiled JSON. Throws if the doc cannot be serialized, and the caller must show that error
 * and write nothing: a fallback file would silently replace the user's office.
 */
export function toTmj(doc: OfficeDoc): string {
  const { width, height } = doc;
  const layer = (name: string, data: unknown[]) => ({ type: "tilelayer", name, id: 0, visible: true, opacity: 1, x: 0, y: 0, width, height, data });
  const group = (name: string, objects: object[]) => ({ type: "objectgroup", name, id: 0, visible: true, opacity: 1, x: 0, y: 0, objects });
  let oid = 1;
  const furniture = array(doc.furniture).map((f) => {
    const o = f as DocObject;
    const properties = [];
    if (o.uid !== null) properties.push({ name: "uid", type: "int", value: o.uid });
    if (o.coveredWall !== undefined) properties.push({ name: "coveredWall", type: "int", value: o.coveredWall });
    return {
      id: oid++,
      gid: o.gid,
      x: (o.tx + o.w) * TH,
      y: (o.ty + o.h) * TH,
      width: 0,
      height: 0,
      rotation: 0,
      visible: true,
      name: "",
      type: "",
      ...(properties.length ? { properties } : {}),
    };
  });
  // As the art tool writes them (tools/pixel-art/tiled.ts): rectangles and points in tileheight units.
  const areas = array(doc.areas).map((a) => {
    const r = a as Room;
    return { id: oid++, name: r.area, type: "", x: r.tx * TH, y: r.ty * TH, width: r.w * TH, height: r.h * TH, rotation: 0, visible: true };
  });
  const str = (name: string, value: string) => ({ name, type: "string", value });
  const walls = array(doc.walls) as number[];
  const docFurniture = array(doc.furniture) as DocObject[];
  const docRooms = array(doc.areas) as Room[];
  // Room spots first (desk coding, library reading, roles), then a resting spot for every seat they miss.
  const roomSpots = spotsFor({ width, height, walls, furniture: docFurniture, areas: docRooms });
  const interactions = [...roomSpots, ...deriveSeatSpots(seatSourceOf({ width, height, walls, furniture: docFurniture, areas: docRooms }), roomSpots)].map((p) => ({
    id: oid++,
    name: "",
    type: "",
    point: true,
    rotation: 0,
    visible: true,
    width: 0,
    height: 0,
    x: (p.tx + 0.5) * TH,
    y: (p.ty + 0.5) * TH,
    properties: [str("area", p.area), str("facing", p.facing), str("anim", p.anim), ...(p.role ? [str("role", p.role)] : [])],
  }));
  const layers = [
    layer("floor", array(doc.floor)),
    layer("walls", array(doc.walls)),
    group("furniture", furniture),
    group("areas", areas),
    group("interactions", interactions),
  ];
  layers.forEach((l, i) => (l.id = i + 1));
  const tmj = {
    type: "map",
    version: "1.10",
    tiledversion: "1.10.2",
    orientation: "isometric",
    renderorder: "right-down",
    width,
    height,
    tilewidth: 32,
    tileheight: TH,
    infinite: false,
    nextlayerid: layers.length + 1,
    nextobjectid: oid,
    layers,
    tilesets: [{ firstgid: 1, source: "tiles.tsj" }],
    properties: [
      { name: "officeType", type: "string", value: doc.officeType },
      { name: "formatVersion", type: "int", value: FORMAT_VERSION },
      // Optional decoration (prompt-10, prompt-13, prompt-20): an older app ignores these and shows the plain backdrop,
      // so the version stays. The tint and speed are kept for the Agentopia background too, so switching back keeps them.
      ...(doc.background && doc.background.pattern !== "none"
        ? [
            str("background", doc.background.pattern),
            str("backgroundTint", doc.background.tint),
            str("backgroundMotion", doc.background.motion),
            ...(doc.background.pattern === AGENTOPIA_PATTERN
              ? [
                  str("backgroundTheme", doc.background.theme ?? ACTIVE_LOGO_THEME),
                  { name: "backgroundParticles", type: "float", value: doc.background.particles ?? PARTICLES_DEFAULT },
                  str("backgroundVariant", doc.background.variant ?? "gradient"),
                ]
              : []),
          ]
        : []),
    ],
  };
  return JSON.stringify(tmj);
}

/** A saved office file as an OfficeDoc, or why it cannot be one. Never throws. */
export function fromTmj(text: string): { doc: OfficeDoc } | { errors: string[] } {
  try {
    const map = JSON.parse(text) as Json | null;
    if (!map || typeof map !== "object" || !Array.isArray(map.layers)) return { errors: [`not a Tiled map: no layers`] };
    // sizes first: a hand-made file can claim any size, and the loops below allocate width × height
    const width = map.width;
    const height = map.height;
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      (width as number) < OFFICE_MIN_SIDE ||
      (height as number) < OFFICE_MIN_SIDE ||
      (width as number) > OFFICE_MAX_SIDE ||
      (height as number) > OFFICE_MAX_SIDE
    ) {
      return { errors: [`the map is ${String(width)}×${String(height)} tiles: offices are ${OFFICE_MIN_SIDE} to ${OFFICE_MAX_SIDE} tiles a side`] };
    }
    const w = width as number;
    const h = height as number;
    const layers = map.layers as Json[];
    const layer = (name: string) => layers.find((l) => l && l.name === name);
    const errors: string[] = [];
    const grid: Record<string, number[] | null> = { floor: null, walls: null };
    for (const name of ["floor", "walls"]) {
      const l = layer(name);
      if (!l) {
        errors.push(`map has no "${name}" layer`);
        continue;
      }
      if (!Array.isArray(l.data)) {
        errors.push(`the ${name} layer has no data`);
        continue;
      }
      const data = l.data as unknown[];
      if (data.length !== w * h) {
        errors.push(`the ${name} layer has ${data.length} tiles, not ${w}×${h}`);
        continue;
      }
      data.forEach((gid, i) => {
        const at = `${i % w},${Math.floor(i / w)}`;
        if (!Number.isInteger(gid) || (gid as number) < 0) errors.push(`the ${name} layer has ${String(gid)} at ${at}: not a gid`);
        else if (gid !== 0 && !FOOTPRINT.has(gid as number)) errors.push(`${name} tile ${gid} at ${at} is not in the tileset`);
      });
      grid[name] = data as number[];
    }
    // Interactions are derived from the rooms on every save, so they are never read back.
    const rooms: Room[] = [];
    for (const o of array(layer("areas")?.objects as unknown[])) {
      const obj = o as Json;
      const kind = roomKind(String(obj.name));
      if (!kind) {
        errors.push(`unknown room "${String(obj.name)}"`);
        continue;
      }
      const [rx, ry, rw, rh] = [obj.x, obj.y, obj.width, obj.height].map((v) => Number(v) / TH);
      if (![rx, ry, rw, rh].every(Number.isInteger) || rw < 1 || rh < 1) {
        errors.push(`room "${kind.id}" is not on whole tiles`);
        continue;
      }
      if (rx < 0 || ry < 0 || rx + rw > w || ry + rh > h) {
        errors.push(`room "${kind.id}" is outside the ${w}×${h} office`);
        continue;
      }
      const room: Room = { area: kind.id, tx: rx, ty: ry, w: rw, h: rh };
      // One rectangle per room, no shared cell: the live office must know which room a spot is in.
      if (rooms.some((r) => r.area === room.area)) {
        errors.push(`room "${kind.id}" is marked twice`);
        continue;
      }
      const hit = roomsOverlap(rooms, room);
      if (hit) {
        errors.push(`rooms "${kind.id}" and "${hit.area}" overlap`);
        continue;
      }
      rooms.push(room);
    }
    const furniture: DocObject[] = [];
    for (const o of array(layer("furniture")?.objects as unknown[])) {
      const obj = o as Json;
      const gid = obj.gid;
      const size = Number.isInteger(gid) ? FOOTPRINT.get(gid as number) : undefined;
      if (!size) {
        errors.push(`furniture uses unknown gid ${String(gid)}`);
        continue;
      }
      const [fw, fh] = size;
      const tx = Number(obj.x) / TH - fw;
      const ty = Number(obj.y) / TH - fh;
      if (!Number.isInteger(tx) || !Number.isInteger(ty)) {
        errors.push(`furniture ${gid} is not on whole tiles`);
        continue;
      }
      if (tx < 0 || ty < 0 || tx + fw > w || ty + fh > h) {
        errors.push(`furniture ${gid} at ${tx},${ty} is outside the ${w}×${h} office`);
        continue;
      }
      // A uid is a stable handle the store reuses (both sofa halves share one), so it must be a positive
      // int32: `docToOffice` sets nextUid = max(uid) + 1, and a value near 2^53 would make two placements
      // share one uid.
      const { uid, coveredWall } = propsOf(obj);
      furniture.push({
        gid: gid as number, tx, ty, w: fw, h: fh,
        uid: typeof uid === "number" && Number.isInteger(uid) && uid >= 1 && uid <= UID_MAX ? uid : null,
        ...(typeof coveredWall === "number" && FOOTPRINT.has(coveredWall) ? { coveredWall } : {}),
      });
    }
    const props = propsOf(map);
    const officeType = props.officeType;
    if (typeof officeType !== "string" || !officeType || officeType.length > MAX_TYPE) {
      errors.push(officeType === undefined ? `no "officeType" property` : `"officeType" is not a name of 1 to ${MAX_TYPE} characters`);
    }
    const version = props.formatVersion;
    if (version !== undefined) {
      if (!Number.isInteger(version)) errors.push(`"formatVersion" is not an integer`);
      else if ((version as number) > FORMAT_VERSION) errors.push(`the office was saved by a newer Agentopia (format ${String(version)}, this app reads ${FORMAT_VERSION})`);
      else if ((version as number) <= 0) errors.push(`"formatVersion" is ${String(version)}: not a version`);
    }
    if (errors.length) return { errors: errors.slice(0, MAX_ERRORS) };
    const doc: OfficeDoc = {
      width: w,
      height: h,
      officeType: officeType as string,
      floor: grid.floor as number[],
      walls: grid.walls as number[],
      furniture,
      areas: rooms,
    };
    // Never an error: a background the app does not know is the plain backdrop.
    const background = readBackground(props.background, props.backgroundTint, props.backgroundMotion, props.backgroundTheme, props.backgroundParticles, props.backgroundVariant);
    if (background) doc.background = background;
    return { doc };
  } catch (e) {
    return { errors: [`not a Tiled map: ${e instanceof Error ? e.message : String(e)}`] };
  }
}

/**
 * The office as the live office would load it, or why it cannot be one: the same `parseLayout` (and so
 * `validateLayout`) Settings runs on a layout. Never throws.
 */
export function asLayout(doc: OfficeDoc): { map: OfficeMap } | { errors: string[] } {
  try {
    return parseLayout(toTmj(doc), DEFAULT_TSJ);
  } catch (e) {
    return { errors: [e instanceof Error ? e.message : String(e)] };
  }
}
