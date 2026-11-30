/**
 * The bridge between the office the user builds (SandboxOffice: material ids, wall paint, placed assets)
 * and the office as drawn tiles (OfficeDoc). A saved .tmj holds an OfficeDoc.
 *
 * Rules, in short:
 * - The floor's edge tile (_l last row, _r last column, _lr the corner) is computed from the cell, never stored.
 * - A wall cell gets the corner at (0,0), `_edge` where the theme changes along a run, else `_win` or plain.
 *   `_edge` beats `_win` beats plain; the legacy themes (blue, cream) have no `_edge`.
 * - A window on a cell that becomes `_edge` is lost: the doc holds tiles, and the edge tile has no window.
 *   The same goes for the corner cell (0,0), whose corner piece has no window. Reading such a file back
 *   gives `window: false`. This is expected, not a bug.
 * - A half wall or the low front wall that continues a run of the same asset and facing gets its `_join` twin.
 *   So does a half wall that continues an arm of its theme's corner piece.
 * - A sw or se half wall whose end meets a crossing half wall of the same asset gets an `_end_<code>` piece (see endCode).
 * - Doors are always written shut; `_open` is never emitted.
 * - Reading: any error refuses the whole file (`{ errors }`), so the load dialog never shows half an office.
 *   Never throws. An unknown `officeType` is not an error: it maps to "blank", as the contract says.
 */
import {
  ASSETS,
  FLOORS,
  assetById,
  faceOfGid,
  floorGids,
  gidOfView,
  isFrontGid,
  endGid,
  joinGid,
  tileRect,
  tileSize,
  wallPiece,
  wallPieces,
} from "./catalog";
import {
  OFFICE_MAX_SIDE,
  OFFICE_MIN_SIDE,
  type DocObject,
  type Facing,
  type OfficeDoc,
  type OfficeTypeId,
  type PlacedAsset,
  type SandboxOffice,
  type WallFitting,
  type WallPaint,
} from "./types";
import { OFFICE_TYPES } from "./presets";

/** Error lines shown for one broken office file (as src/sandbox/format.ts). */
const MAX_ERRORS = 20;
const FACINGS: readonly Facing[] = ["sw", "se", "ne", "nw"];
/** The office type ids come from presets.ts, the one place that owns them: a sixth type must not downgrade to blank. */
const TYPE_IDS: readonly string[] = OFFICE_TYPES.map((t) => t.id);
/** The row-0 run faces sw and ne; the column-0 run faces se and nw. */
const alongRow = (facing: Facing) => facing === "sw" || facing === "ne";
/** A half wall corner's arms that run on toward +x or +y, as the facing of the straight piece that continues each (tools/pixel-art/tiles.ts halfCorners). */
const CORNER_RUNS: Record<Facing, Facing[]> = { sw: ["sw", "se"], se: ["ne"], ne: [], nw: ["nw"] };

/** The floor tile for one cell: base, or the edge tile the cell's position calls for. */
function floorGidAt(material: string | undefined, tx: number, ty: number, width: number, height: number): number {
  const g = floorGids(material ?? "") ?? floorGids(FLOORS[0].id)!;
  if (ty === height - 1) return tx === width - 1 ? g.lr : g.l;
  return tx === width - 1 ? g.r : g.base;
}

/**
 * The wall layer. Only row 0 and column 0 can hold a wall; null cells draw 0 without breaking the run.
 * The corner (0,0) is the previous cell of both runs, so a first theme change gets its `_edge`.
 */
function wallGids(office: SandboxOffice): number[] {
  const { width, height } = office;
  const out = new Array<number>(width * height).fill(0);
  const paint = (i: number): WallPaint | null => office.walls?.[i] ?? null;
  const corner = paint(0);
  const cornerPieces = corner ? wallPieces(corner.theme) : undefined;
  if (corner && cornerPieces) out[0] = cornerPieces.corner.sw ?? cornerPieces.plain.sw;
  const run = (length: number, index: (n: number) => number, facing: Facing) => {
    let prev: string | null = corner && cornerPieces ? corner.theme : null;
    for (let n = 1; n < length; n++) {
      const cell = paint(index(n));
      if (!cell) continue;
      const pieces = wallPieces(cell.theme);
      if (!pieces) continue;
      const piece = pieces.edge && prev !== null && prev !== cell.theme ? pieces.edge : cell.window ? pieces.win : pieces.plain;
      out[index(n)] = piece[facing];
      prev = cell.theme;
    }
  };
  run(width, (tx) => tx, "sw");
  run(height, (ty) => ty * width, "se");
  return out;
}

/**
 * The end piece a sw or se half wall needs where a crossing half wall of the same asset (the other of sw/se) meets one
 * of its ends from the next cell, as tools/pixel-art/tiles.ts halfWallEnds names it; null when no crossing piece does.
 * Low end: j when the run continues behind it, else c for a crossing piece one cell back across the wall.
 * High end: v for a crossing piece one cell on and one back (the outer corner), s for one a cell on.
 */
function endCode(placed: readonly PlacedAsset[], a: PlacedAsset, continues: boolean): string | null {
  if (a.facing !== "sw" && a.facing !== "se") return null;
  const cross: Facing = a.facing === "sw" ? "se" : "sw";
  // Offsets along the wall (da) and across it (db): x and y for a sw piece, y and x for a se one.
  const has = (da: number, db: number) => {
    const [tx, ty] = a.facing === "sw" ? [a.tx + da, a.ty + db] : [a.tx + db, a.ty + da];
    return placed.some((q) => q.asset === a.asset && q.facing === cross && q.tx === tx && q.ty === ty);
  };
  const lo = continues ? "j" : has(0, -1) ? "c" : "n";
  const hi = has(1, -1) ? "v" : has(1, 0) ? "s" : "n";
  return lo === "c" || hi !== "n" ? lo + hi : null;
}

/** Only a fitting in the back wall's own plane can cover its paint. */
function coversBackWall(fitting: WallFitting | undefined, facing: Facing, tx: number, ty: number): boolean {
  if (fitting?.low) return false;
  if (fitting?.kind === "corner") return tx === 0 && ty === 0 && facing === "sw";
  return fitting?.kind === "door" && (ty === 0 && tx > 0 && facing === "sw" || tx === 0 && ty > 0 && facing === "se");
}

/** Draw matching fittings in place of their painted walls, retaining the paint on the saved object. */
function furnitureObjects(office: SandboxOffice, walls: number[]): DocObject[] {
  const out: DocObject[] = [];
  const placed = office.assets ?? [];
  for (const a of placed) {
    const asset = assetById(a.asset);
    const view = asset?.views[a.facing];
    if (!asset || !view) continue;
    const joins = asset.family === "half_wall" || asset.family === "front_wall";
    for (const part of view.parts) {
      // The tile just behind this one along the same run: (tx - 1, ty) on row 0, (tx, ty - 1) on column 0.
      const behind = alongRow(a.facing) ? { tx: a.tx - 1, ty: a.ty } : { tx: a.tx, ty: a.ty - 1 };
      const corner = a.asset.replace(/^half_wall_/, "half_wall_corner_");
      const continues = joins && placed.some((q) => q.tx === behind.tx && q.ty === behind.ty &&
        ((q.asset === a.asset && q.facing === a.facing) || (q.asset === corner && CORNER_RUNS[q.facing].includes(a.facing))));
      const code = asset.family === "half_wall" ? endCode(placed, a, continues) : null;
      const gid = (code ? endGid(a.asset, a.facing, code) : undefined) ?? (continues ? (joinGid(a.asset, a.facing) ?? part.gid) : part.gid);
      const tx = a.tx + part.dx;
      const ty = a.ty + part.dy;
      const index = ty * office.width + tx;
      const coveredWall = coversBackWall(asset.fitting, a.facing, tx, ty) ? walls[index] : 0;
      if (coveredWall) walls[index] = 0;
      out.push({ gid, tx, ty, w: part.w, h: part.h, uid: a.uid, ...(coveredWall ? { coveredWall } : {}) });
    }
  }
  return out;
}

/** The office as drawn tiles. An unknown floor material falls back to the first; an unknown wall theme draws no wall. */
export function officeToDoc(office: SandboxOffice): OfficeDoc {
  const { width, height } = office;
  const floor: number[] = [];
  for (let ty = 0; ty < height; ty++)
    for (let tx = 0; tx < width; tx++) floor.push(floorGidAt(office.floor?.[ty * width + tx], tx, ty, width, height));
  const areas = (office.rooms ?? []).map((r) => ({ ...r }));
  const walls = wallGids(office);
  const doc: OfficeDoc = { width, height, officeType: office.type, floor, walls, furniture: furnitureObjects(office, walls), areas };
  if (office.background) doc.background = office.background;
  return doc;
}

// ---- reading a doc

const isSide = (n: unknown): boolean => Number.isInteger(n) && (n as number) >= OFFICE_MIN_SIDE && (n as number) <= OFFICE_MAX_SIDE;

/** Every floor gid (base, _l, _r, _lr) → its material id. */
const FLOOR_OF_GID = new Map<number, string>();
for (const f of FLOORS) for (const gid of [f.gid, f.gid + 1, f.gid + 2, f.gid + 3]) FLOOR_OF_GID.set(gid, f.id);

/** The shut tile of a door, or the base tile of a join. Every other gid stays as it is. */
function normaliseGid(gid: number): number {
  const face = faceOfGid(gid);
  if (!face || !assetById(face.asset)) return gid;
  return gidOfView(face.asset, face.facing) ?? gid;
}

/** A set of doc objects seen as one placed asset at its far corner, or null when they fit no asset. */
function fit(objects: DocObject[]): { asset: string; facing: Facing; tx: number; ty: number } | null {
  const tx = Math.min(...objects.map((o) => o.tx));
  const ty = Math.min(...objects.map((o) => o.ty));
  for (const asset of ASSETS) {
    for (const facing of FACINGS) {
      const view = asset.views[facing];
      if (!view || view.parts.length !== objects.length) continue;
      const used = new Set<number>();
      const matches = view.parts.every((p) => {
        const i = objects.findIndex((o, n) => !used.has(n) && o.gid === p.gid && o.tx === tx + p.dx && o.ty === ty + p.dy);
        if (i < 0) return false;
        used.add(i);
        return true;
      });
      if (matches) return { asset: asset.id, facing, tx, ty };
    }
  }
  return null;
}

/** True for both halves of the composite Sofa: these are never an asset on their own. */
const isSofaHalf = (gid: number) => {
  const id = faceOfGid(gid)?.asset;
  return id === "sofa_far" || id === "sofa_near";
};

/** A saved uid must be a positive 32-bit integer; anything else becomes a fresh uid, never a poisoned `nextUid`. */
const MAX_UID = 2_147_483_647;
const uidOf = (uid: unknown): number | null =>
  Number.isInteger(uid) && (uid as number) >= 1 && (uid as number) <= MAX_UID ? (uid as number) : null;

/** How far the near half sits from the far half, per facing: the composite's own part offsets (catalog.sofaViews). */
const SOFA_STEP: Record<Facing, [number, number]> = { sw: [1, 0], ne: [1, 0], se: [0, 1], nw: [0, 1] };

/** One drawn asset: a sofa's two halves together, every other object alone. */
interface Unit {
  uid: number | null;
  objects: DocObject[];
}

/**
 * The doc's furniture as the assets it draws. A sofa's halves are paired by the composite's own offsets, not by
 * uid, so a hand-made or copied file that gave them separate (or no) uids still loads.
 */
function unitsOf(objects: DocObject[]): Unit[] {
  const units: Unit[] = [];
  const taken = new Set<DocObject>();
  const at = new Map(objects.map((o) => [`${o.tx},${o.ty}`, o]));
  for (const o of objects) {
    if (taken.has(o)) continue;
    taken.add(o);
    const face = faceOfGid(o.gid);
    if (face && (face.asset === "sofa_far" || face.asset === "sofa_near")) {
      const [dx, dy] = SOFA_STEP[face.facing];
      // The far half sits at the smaller cell; the near one a step along the footprint.
      const far = face.asset === "sofa_far" ? o : at.get(`${o.tx - dx},${o.ty - dy}`);
      const near = far ? at.get(`${far.tx + dx},${far.ty + dy}`) : undefined;
      const farFace = far ? faceOfGid(far.gid) : undefined;
      const nearFace = near ? faceOfGid(near.gid) : undefined;
      if (
        far &&
        near &&
        !taken.has(near) &&
        farFace?.asset === "sofa_far" &&
        nearFace?.asset === "sofa_near" &&
        farFace.facing === face.facing &&
        nearFace.facing === face.facing
      ) {
        taken.add(near);
        units.push({ uid: far.uid ?? near.uid, objects: [far, near] });
        continue;
      }
    }
    units.push({ uid: o.uid, objects: [o] });
  }
  return units;
}

/**
 * Why a sign cannot stand here, or null. Signs hang only on their own back run — sw on row 0, se on column 0
 * (`grid.ts`) — and the ne/nw twins the tileset also holds can never be placed, so they get the same line.
 */
function signOffSide(objects: DocObject[]): string | null {
  const o = objects[0];
  const face = faceOfGid(o.gid);
  const def = face ? assetById(face.asset) : undefined;
  if (def?.layer !== "wall") return null;
  const ok = face!.facing === "sw" ? o.ty === 0 : face!.facing === "se" ? o.tx === 0 : false;
  return ok ? null : `a sign at ${o.tx},${o.ty} must hang on row 0 (sw) or column 0 (se)`;
}

/** A saved office as the user's choices, or why it cannot be one. Never throws; any error refuses the whole file. */
export function docToOffice(doc: OfficeDoc, name: string): { office: SandboxOffice } | { errors: string[] } {
  const errors: string[] = [];
  try {
    const width = doc?.width;
    const height = doc?.height;
    if (!isSide(width) || !isSide(height)) {
      return { errors: [`the office is ${String(width)}×${String(height)} tiles: offices are ${OFFICE_MIN_SIDE} to ${OFFICE_MAX_SIDE} tiles a side`] };
    }
    const w = width as number;
    const h = height as number;
    if (!Array.isArray(doc.floor) || doc.floor.length !== w * h) return { errors: [`the floor has ${Array.isArray(doc.floor) ? doc.floor.length : 0} tiles, not ${w}×${h}`] };
    if (!Array.isArray(doc.walls) || doc.walls.length !== w * h) return { errors: [`the walls have ${Array.isArray(doc.walls) ? doc.walls.length : 0} tiles, not ${w}×${h}`] };

    const floor: string[] = [];
    doc.floor.forEach((gid, i) => {
      const id = FLOOR_OF_GID.get(gid);
      if (!id) errors.push(`tile ${String(gid)} at ${i % w},${Math.floor(i / w)} is not a floor`);
      floor.push(id ?? FLOORS[0].id);
    });

    // Walls: only the back rows, and only wall pieces. Everything else is null.
    const walls: (WallPaint | null)[] = new Array(w * h).fill(null);
    doc.walls.forEach((gid, i) => {
      if (gid === 0) return;
      const tx = i % w;
      const ty = Math.floor(i / w);
      const at = `${tx},${ty}`;
      if (tx !== 0 && ty !== 0) return void errors.push(`tile ${String(gid)} at ${at} stands off the back rows`);
      const piece = wallPiece(gid);
      if (!piece) return void errors.push(`tile ${String(gid)} at ${at} is not a wall`);
      walls[i] = { theme: piece.theme, window: piece.window };
    });

    // Furniture: keep what can be an asset; the document's order is kept, for fresh uids.
    const objects: DocObject[] = [];
    (Array.isArray(doc.furniture) ? doc.furniture : []).forEach((o, order) => {
      const gid = o?.gid;
      const tx = o?.tx;
      const ty = o?.ty;
      if (!Number.isInteger(gid) || !Number.isInteger(tx) || !Number.isInteger(ty)) return void errors.push(`furniture entry ${order + 1} is not readable`);
      const at = `${String(tx)},${String(ty)}`;
      if (tileRect(gid) === null) return void errors.push(`tile ${String(gid)} at ${at} is not in the tileset`);
      if (isFrontGid(gid)) return void errors.push(`tile ${String(gid)} at ${at} is a front overlay, not furniture`);
      const shut = normaliseGid(gid);
      const size = tileSize(shut);
      if (!size) return void errors.push(`tile ${String(gid)} at ${at} is not in the tileset`);
      if (tx < 0 || ty < 0 || tx + size.w > w || ty + size.h > h) return void errors.push(`tile ${String(gid)} at ${at} is outside the office`);
      if (o.coveredWall !== undefined) {
        const piece = wallPiece(o.coveredWall);
        const face = faceOfGid(shut);
        const index = ty * w + tx;
        if (piece && face && walls[index] === null && coversBackWall(assetById(face.asset)?.fitting, face.facing, tx, ty)) {
          walls[index] = { theme: piece.theme, window: piece.window };
        }
      }
      objects.push({ gid: shut, tx, ty, w: size.w, h: size.h, uid: uidOf(o.uid) });
    });

    // Each drawn asset on its own: a sofa's halves come as one unit. A bad uid is already null here.
    const units = unitsOf(objects);
    const placed: PlacedAsset[] = [];
    /** Why one unit cannot be an asset, in a few words. */
    const refuse = (unit: Unit) => {
      const o = unit.objects[0];
      return isSofaHalf(o.gid) ? `a sofa half at ${o.tx},${o.ty} has no partner` : `tile ${o.gid} at ${o.tx},${o.ty} is not furniture`;
    };

    const fitUnits = (unit: Unit, uid: number) => {
      // A sign's side is a placement rule, not a fitting question: check it before the fit can succeed.
      const offSide = signOffSide(unit.objects);
      if (offSide) return void errors.push(offSide);
      const match = fit(unit.objects);
      if (match) placed.push({ uid, ...match });
      else errors.push(refuse(unit));
    };

    // A group that shares a uid is one asset only when it draws a multi-part asset. Two unrelated assets that
    // happen to share a uid (a hand edit) both load, each with its own uid.
    const groups = new Map<number, Unit[]>();
    for (const unit of units) {
      if (unit.uid === null) continue;
      groups.set(unit.uid, [...(groups.get(unit.uid) ?? []), unit]);
    }
    let last = Math.max(0, ...groups.keys());
    for (const [uid, group] of groups) {
      if (group.length === 1) {
        fitUnits(group[0], uid);
        continue;
      }
      const whole: Unit = { uid, objects: group.flatMap((u) => u.objects) };
      const match = fit(whole.objects);
      if (match) {
        placed.push({ uid, ...match });
        continue;
      }
      // Not one asset: every member stands alone, the first under the uid it had, the rest renumbered.
      for (const [i, unit] of group.entries()) fitUnits(unit, i === 0 ? uid : ++last);
    }

    // uid: null units get fresh uids after the highest uid in the file, in document order.
    for (const unit of units) {
      if (unit.uid !== null) continue;
      fitUnits(unit, ++last);
    }

    placed.sort((a, b) => a.uid - b.uid);
    // An unknown type is not an error: the contract says it maps to "blank", so the office still loads.
    const type = TYPE_IDS.includes(doc.officeType) ? (doc.officeType as OfficeTypeId) : "blank";
    const office: SandboxOffice = {
      name,
      type,
      width: w,
      height: h,
      floor,
      walls,
      assets: placed,
      nextUid: placed.length ? placed[placed.length - 1].uid + 1 : 1,
      // fromTmj has checked them (known room, inside, no overlap); a doc without rooms is an office without rooms.
      rooms: (Array.isArray(doc.areas) ? doc.areas : []).map((r) => ({ area: r.area, tx: r.tx, ty: r.ty, w: r.w, h: r.h })),
    };
    if (doc.background) office.background = doc.background;
    if (errors.length) return { errors: [...new Set(errors)].slice(0, MAX_ERRORS) };
    return { office };
  } catch (e) {
    return { errors: [`the office cannot be read: ${e instanceof Error ? e.message : String(e)}`] };
  }
}
