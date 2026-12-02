/**
 * My Office rooms (prompt-09, ADR-0017): the rooms a user can mark, and the spots agents use in them.
 * A room is a rectangle per area id. Its seats, the cells in front of its shelves (Library) and a few free cells
 * (Reception) become interaction points, written to the saved file's `interactions` layer, so the live office reads a
 * saved office like any layout. Pure: no store, no Pixi.
 */
import { STEP_FACING, type AreaId, type Facing, type Interaction, type SpotRole } from "../office/tiled";
import type { SeatSource } from "../office/seats";
import { faceOfGid, tileMeta } from "./catalog";
import type { OfficeDoc, Room } from "./types";

export interface RoomKind {
  id: AreaId;
  label: string;
  /** The live office needs every required room, each with at least one spot. */
  required: boolean;
  /** Overlay and swatch colour. */
  color: number;
  /** What an agent plays on a seat here (the anims tools/pixel-art/default.ts gives the same rooms). */
  anim: string;
}

/** Required rooms first, in REQUIRED_AREAS order. The `server` area has no state that goes there, so it is not offered. */
export const ROOMS: readonly RoomKind[] = [
  { id: "entrance", label: "Reception", required: true, color: 0x38bdf8, anim: "spawn" },
  { id: "engineering", label: "Engineering", required: true, color: 0x34d399, anim: "coding" },
  { id: "conference", label: "Meeting room", required: true, color: 0xa78bfa, anim: "planning" },
  { id: "research", label: "Library", required: true, color: 0xfbbf24, anim: "reading" },
  { id: "lounge", label: "Lounge", required: true, color: 0xf472b6, anim: "resting" },
  { id: "planning", label: "Planning", required: false, color: 0x818cf8, anim: "planning" },
  { id: "architecture", label: "Architecture", required: false, color: 0x2dd4bf, anim: "architecting" },
  { id: "testing", label: "Testing", required: false, color: 0xa3e635, anim: "testing" },
  { id: "review", label: "Review", required: false, color: 0xfb923c, anim: "reviewing" },
  { id: "break", label: "Break room", required: false, color: 0xe879f9, anim: "resting" },
];

const KIND = new Map(ROOMS.map((r) => [r.id, r]));

/** A room's kind; undefined for an area id My Office does not offer. */
export const roomKind = (id: string): RoomKind | undefined => KIND.get(id as AreaId);

/** A room's colour as CSS. */
export const roomColor = (id: AreaId): string => `#${(KIND.get(id)?.color ?? 0x94a3b8).toString(16).padStart(6, "0")}`;

type Rect = { tx: number; ty: number; w: number; h: number };

export const inRect = (r: Rect, tx: number, ty: number): boolean => tx >= r.tx && ty >= r.ty && tx < r.tx + r.w && ty < r.ty + r.h;

/** Whether two rectangles share a cell. */
export const overlaps = (a: Rect, b: Rect): boolean => a.tx < b.tx + b.w && b.tx < a.tx + a.w && a.ty < b.ty + b.h && b.ty < a.ty + a.h;

/** The rectangle between two cells, both included, whichever way it was dragged. */
export function rectBetween(area: AreaId, a: { tx: number; ty: number }, b: { tx: number; ty: number }): Room {
  const tx = Math.min(a.tx, b.tx);
  const ty = Math.min(a.ty, b.ty);
  return { area, tx, ty, w: Math.abs(a.tx - b.tx) + 1, h: Math.abs(a.ty - b.ty) + 1 };
}

/** The other room a rectangle would overlap. Its own area's old rectangle does not count: drawing a room again moves it. */
export function roomsOverlap(rooms: readonly Room[], room: Room): Room | undefined {
  return rooms.find((r) => r.area !== room.area && overlaps(r, room));
}

/** One grid step in a facing (iso.ts): sw is +y, se +x, ne -y, nw -x. */
const STEP: Record<Facing, [number, number]> = { sw: [0, 1], se: [1, 0], ne: [0, -1], nw: [-1, 0] };
const OPPOSITE: Record<Facing, Facing> = { sw: "ne", ne: "sw", se: "nw", nw: "se" };
/** The pieces an agent stands in front of to look for a book. */
const SHELVES = new Set(["bookshelf", "card_catalog"]);
/** Reception gets this many arrival spots; the first is the door agents come and go by. */
const RECEPTION_SPOTS = 4;

/**
 * The interaction points the marked rooms give, in the order the live office reads them (Reception first: its first
 * spot is the door). A seat inside a room is a spot facing the way the seat faces, with the room's anim (Library seats
 * are `read` spots). A shelf whose front cell lies in the Library gives a `look` spot there, facing the shelf. Reception
 * takes its front-most free cells. Blocked cells, cells outside the rooms and a second spot on one cell are skipped:
 * the same rules `validateLayout` checks.
 */
export function spotsFor(doc: Pick<OfficeDoc, "width" | "height" | "walls" | "furniture" | "areas">): Interaction[] {
  const { width: W, height: H, areas } = doc;
  const inside = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < W && ty < H;
  // As loadOffice: a wall blocks unless its tile says otherwise, furniture only when its tile says so.
  const blocked = new Uint8Array(W * H);
  const seat = new Uint8Array(W * H);
  doc.walls.forEach((gid, i) => {
    if (gid && tileMeta(gid)?.blocks !== false) blocked[i] = 1;
  });
  for (const f of doc.furniture) {
    const meta = tileMeta(f.gid);
    for (let y = f.ty; y < f.ty + f.h; y++)
      for (let x = f.tx; x < f.tx + f.w; x++) {
        if (!inside(x, y)) continue;
        if (meta?.blocks === true) blocked[y * W + x] = 1;
        if (meta?.seat) seat[y * W + x] = 1;
      }
  }

  const out: Interaction[] = [];
  const taken = new Set<number>();
  const add = (room: Room, tx: number, ty: number, facing: Facing, anim: string, role?: SpotRole) => {
    if (!inside(tx, ty) || !inRect(room, tx, ty) || blocked[ty * W + tx] || taken.has(ty * W + tx)) return;
    taken.add(ty * W + tx);
    out.push({ area: room.area, tx, ty, facing, anim, ...(role ? { role } : {}) });
  };

  const reception = areas.find((r) => r.area === "entrance");
  if (reception) {
    const free: [number, number][] = [];
    for (let y = reception.ty; y < reception.ty + reception.h; y++)
      for (let x = reception.tx; x < reception.tx + reception.w; x++) if (inside(x, y) && !blocked[y * W + x] && !seat[y * W + x]) free.push([x, y]);
    // Front-most first: agents walk in from the viewer's side of the office.
    free.sort((a, b) => b[0] + b[1] - (a[0] + a[1]) || b[1] - a[1]);
    for (const [x, y] of free.slice(0, RECEPTION_SPOTS)) add(reception, x, y, "ne", "spawn");
  }

  const roomAt = (tx: number, ty: number) => areas.find((r) => inRect(r, tx, ty));
  for (const f of doc.furniture) {
    if (!tileMeta(f.gid)?.seat) continue;
    const facing = faceOfGid(f.gid)?.facing ?? "ne";
    for (let y = f.ty; y < f.ty + f.h; y++)
      for (let x = f.tx; x < f.tx + f.w; x++) {
        const room = roomAt(x, y);
        const kind = room && room.area !== "entrance" ? KIND.get(room.area) : undefined;
        if (room && kind) add(room, x, y, facing, kind.anim, room.area === "research" ? "read" : undefined);
      }
  }

  const library = areas.find((r) => r.area === "research");
  if (library) {
    for (const f of doc.furniture) {
      const face = faceOfGid(f.gid);
      if (!face || !SHELVES.has(face.asset)) continue;
      const [dx, dy] = STEP[face.facing];
      // The row or column of cells just in front of the footprint.
      const front: [number, number][] = [];
      if (dy !== 0) for (let x = f.tx; x < f.tx + f.w; x++) front.push([x, dy > 0 ? f.ty + f.h : f.ty - 1]);
      else for (let y = f.ty; y < f.ty + f.h; y++) front.push([dx > 0 ? f.tx + f.w : f.tx - 1, y]);
      for (const [x, y] of front) if (inside(x, y) && !seat[y * W + x]) add(library, x, y, OPPOSITE[face.facing], "researching", "look");
    }
  }
  return out;
}

/** No edges: a cell outside the office, or one no furniture stands on. */
const NO_EDGES: readonly Facing[] = [];

/**
 * An office document as the core seat derivation reads it (src/office/seats.ts): the same blocked cells, seat tiles
 * and edge crossings `loadOffice` builds, from the doc's walls and furniture gids. The builder passes `spotsFor(doc)`
 * as the stored points, so a seat a room already covers keeps exactly that spot and is never derived twice.
 */
export function seatSourceOf(doc: Pick<OfficeDoc, "width" | "height" | "walls" | "furniture" | "areas">): SeatSource {
  const { width: W, height: H } = doc;
  const inside = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < W && ty < H;
  // As loadOffice: a painted wall blocks unless its tile says otherwise; furniture only when its tile says so.
  const blocked = new Uint8Array(W * H);
  const sides: (Facing[] | undefined)[] = new Array(W * H);
  const tiles = new Map<number, { seat: boolean; facing: Facing | null }>();
  doc.walls.forEach((gid, i) => {
    if (gid && tileMeta(gid)?.blocks !== false) blocked[i] = 1;
  });
  const edgesAt = (tx: number, ty: number): readonly Facing[] => (inside(tx, ty) ? sides[ty * W + tx] ?? NO_EDGES : NO_EDGES);
  for (const f of doc.furniture) {
    if (!tiles.has(f.gid)) tiles.set(f.gid, { seat: tileMeta(f.gid)?.seat === true, facing: faceOfGid(f.gid)?.facing ?? null });
    const meta = tileMeta(f.gid);
    for (let y = f.ty; y < f.ty + f.h; y++)
      for (let x = f.tx; x < f.tx + f.w; x++) {
        if (!inside(x, y)) continue;
        if (meta?.blocks === true) blocked[y * W + x] = 1;
        if (!meta?.edges.length) continue;
        const at = (sides[y * W + x] ??= []);
        for (const e of meta.edges) if (!at.includes(e)) at.push(e);
      }
  }
  return {
    width: W,
    height: H,
    furniture: doc.furniture,
    tiles,
    areaAt: (tx, ty) => doc.areas.find((r) => inRect(r, tx, ty))?.area,
    isBlocked: (tx, ty) => !inside(tx, ty) || blocked[ty * W + tx] === 1,
    // The seat's own back and arms, and the neighbour's facing side, block the step (see loadOffice's crosses).
    crosses: (tx, ty, dx, dy) => {
      const f = STEP_FACING(dx, dy);
      return !edgesAt(tx, ty).includes(f) && !edgesAt(tx + dx, ty + dy).includes(OPPOSITE[f]);
    },
  };
}

/** One room's line in the Rooms checklist. */
export interface RoomStatus {
  kind: RoomKind;
  room: Room | undefined;
  spots: number;
}

/** Every offered room with its rectangle (if marked) and how many spots it gives. */
export function roomStatus(rooms: readonly Room[], spots: readonly Interaction[]): RoomStatus[] {
  return ROOMS.map((kind) => ({ kind, room: rooms.find((r) => r.area === kind.id), spots: spots.filter((s) => s.area === kind.id).length }));
}

/** The area ids in a layout error, as the room names the user sees ("the research point" → "a Library spot"). */
export function friendlyError(error: string): string {
  const label = (id: string) => KIND.get(id as AreaId)?.label ?? id;
  return error
    .replace(/^the (\w+) point at/, (_, id: string) => `A ${label(id)} spot at`)
    .replace(/from the entrance$/, "from Reception")
    .replace(/"(\w+)"/g, (whole, id: string) => (KIND.has(id as AreaId) ? label(id) : whole));
}
