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
  forwardJoinGid,
  bothJoinGid,
  cornerJoinGid,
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

/**
 * A wall stands on a tile edge, and an edge is shared by the two cells on either side. A run can therefore continue
 * on the next cell of the same row/column or on the DIAGONAL cell across the line; both draw the same live segment.
 * These helpers name that segment, so a joint is found by geometry rather than by one guessed neighbour cell.
 */
type EdgeAxis = "x" | "y";
/** A unit wall segment: axis "x" runs along x at y = line, axis "y" runs along y at x = line; `from` is the low end. */
type WallSegment = { axis: EdgeAxis; line: number; from: number };
const segmentKey = (s: WallSegment): string => `${s.axis}:${s.line}:${s.from}`;
const sameSegment = (a: WallSegment, b: WallSegment): boolean => a.axis === b.axis && a.line === b.line && a.from === b.from;

/** The three facts a wall joint needs from a piece: what it is, which way it faces, and the cell it stands on. */
export type JointWall = { asset: string; facing: Facing; tx: number; ty: number };

/** The one segment a straight half wall draws: sw/se on the tile's back edges, ne/nw on its front edges. */
function straightSegment(a: Pick<PlacedAsset, "facing" | "tx" | "ty">): WallSegment {
  switch (a.facing) {
    case "sw":
      return { axis: "x", line: a.ty, from: a.tx };
    case "ne":
      return { axis: "x", line: a.ty + 1, from: a.tx };
    case "se":
      return { axis: "y", line: a.tx, from: a.ty };
    case "nw":
      return { axis: "y", line: a.tx + 1, from: a.ty };
  }
}

/** The segment behind a straight piece along its run: the one a piece continuing the same wall would draw. */
function behindSegment(a: PlacedAsset): WallSegment {
  const s = straightSegment(a);
  return { ...s, from: s.from - 1 };
}

/** The segment ahead of a straight piece along its run: the one the next piece of the same wall would draw. */
function aheadSegment(a: PlacedAsset): WallSegment {
  const s = straightSegment(a);
  return { ...s, from: s.from + 1 };
}

/** The two segments a half-wall corner's arms draw, by facing. */
function cornerArms(facing: Facing, tx: number, ty: number): [WallSegment, WallSegment] {
  switch (facing) {
    case "sw":
      return [{ axis: "x", line: ty, from: tx }, { axis: "y", line: tx, from: ty }];
    case "se":
      return [{ axis: "y", line: tx, from: ty }, { axis: "x", line: ty + 1, from: tx }];
    case "ne":
      return [{ axis: "x", line: ty + 1, from: tx }, { axis: "y", line: tx + 1, from: ty }];
    case "nw":
      return [{ axis: "y", line: tx + 1, from: ty }, { axis: "x", line: ty, from: tx }];
  }
}

/**
 * The corner's two arms with the local side each one is drawn on, in the order the mask names use ("x" then "y").
 * A side's own segment is the arm; the wall it meets draws the segment one unit before it (behind side, toward
 * -x/-y) or one unit after it (forward side). See tools/pixel-art/tiles.ts CORNER_BEHIND / CORNER_FORWARD.
 */
function cornerArmSides(facing: Facing, tx: number, ty: number): { arm: "x" | "y"; segment: WallSegment }[] {
  return [
    { arm: "x", segment: cornerArms(facing, tx, ty)[0] },
    { arm: "y", segment: cornerArms(facing, tx, ty)[1] },
  ];
}

/** Per facing, the local arms that end toward world -x/-y (tools/pixel-art/tiles.ts CORNER_BEHIND, by facing). */
const CORNER_BEHIND: Record<Facing, ("x" | "y")[]> = { sw: [], se: ["x"], ne: ["x", "y"], nw: ["y"] };

/** The half wall's drawn thickness in art units: the amount a piece shifts across a line to meet its run. */
const WALL_THICKNESS = 2;

/** The side of its wall line a straight half wall stands on (world axis sign). */
const STRAIGHT_SIDE: Record<Facing, readonly [number, number]> = { sw: [0, -1], ne: [0, 1], se: [-1, 0], nw: [1, 0] };

/** The side of its line each corner arm stands on; "x"/"y" are the tileset's arm sides (tools/pixel-art/furniture.ts). */
const CORNER_ARM_SIDE: Record<Facing, { x: readonly [number, number]; y: readonly [number, number] }> = {
  sw: { x: [0, -1], y: [-1, 0] },
  se: { x: [-1, 0], y: [0, 1] },
  ne: { x: [0, 1], y: [1, 0] },
  nw: { x: [1, 0], y: [0, -1] },
};

/**
 * The world-art-unit shift for a half-wall corner drawn across the line from a run its arm continues. A wall line is
 * shared by the cells on either side; a straight run and a corner arm that meet on that line can stand on opposite
 * sides of it (the corner is in the cell diagonally across). Shifting the corner by one wall thickness toward the run
 * makes the arm and the run one band: the shift is along that arm's line normal, so the corner's other arm only slides
 * along its own line. A same-side join or an isolated corner shifts by nothing. If both arms meet runs across their
 * lines, both shifts add (each along its own normal).
 */
export function cornerJointShift(piece: JointWall, walls: readonly JointWall[]): { x: number; y: number } {
  if (assetById(piece.asset)?.family !== "half_wall_corner") return { x: 0, y: 0 };
  const theme = piece.asset.replace(/^half_wall_corner_/, "half_wall_");
  let x = 0;
  let y = 0;
  for (const { arm, segment } of cornerArmSides(piece.facing, piece.tx, piece.ty)) {
    const armSide = CORNER_ARM_SIDE[piece.facing][arm];
    for (const dir of [-1, 1]) {
      const target = { ...segment, from: segment.from + dir };
      const run = walls.find((w) => w.asset === theme && sameSegment(straightSegment(w), target));
      if (!run) continue;
      const side = STRAIGHT_SIDE[run.facing];
      // Opposite sides of the line: the run is across it, so move the corner toward the run.
      if (side[0] * armSide[0] + side[1] * armSide[1] < 0) {
        x += side[0] * WALL_THICKNESS;
        y += side[1] * WALL_THICKNESS;
        break;
      }
    }
  }
  return { x, y };
}

/** Per drawn object, its corner joint shift in world art units (0,0 for everything that is not a joined corner). */
export function jointSpriteOffsets(doc: { furniture: readonly { gid: number; tx: number; ty: number }[] }): { x: number; y: number }[] {
  const walls: JointWall[] = [];
  for (const f of doc.furniture) {
    const face = faceOfGid(f.gid);
    if (face) walls.push({ asset: face.asset, facing: face.facing, tx: f.tx, ty: f.ty });
  }
  return doc.furniture.map((f) => {
    const face = faceOfGid(f.gid);
    return face ? cornerJointShift({ asset: face.asset, facing: face.facing, tx: f.tx, ty: f.ty }, walls) : { x: 0, y: 0 };
  });
}

/** The segment just past each arm's free end, where the straight run that continues that arm would sit. */
function cornerFreeEnds(facing: Facing, tx: number, ty: number): [WallSegment, WallSegment] {
  switch (facing) {
    case "sw":
      return [{ axis: "x", line: ty, from: tx + 1 }, { axis: "y", line: tx, from: ty + 1 }];
    case "se":
      return [{ axis: "y", line: tx, from: ty - 1 }, { axis: "x", line: ty + 1, from: tx + 1 }];
    case "ne":
      return [{ axis: "x", line: ty + 1, from: tx - 1 }, { axis: "y", line: tx + 1, from: ty - 1 }];
    case "nw":
      return [{ axis: "y", line: tx + 1, from: ty + 1 }, { axis: "x", line: ty, from: tx - 1 }];
  }
}

/** Whether a placed piece is a low half-wall corner (the kind whose facing may turn to meet a run). */
const isHalfCorner = (a: PlacedAsset): boolean => assetById(a.asset)?.family === "half_wall_corner";

/**
 * The facing a low half-wall corner should be drawn with: the one whose arms meet straight half walls of the same
 * theme beside it. A wall line lies on a shared edge, so the run may be on the same row/column or on the diagonal
 * cell across the line; both count. With no wall on either arm, or a tie, the placed facing stays.
 */
export function effectiveWallFacing(asset: string, facing: Facing, tx: number, ty: number, placed: readonly PlacedAsset[]): Facing {
  if (assetById(asset)?.family !== "half_wall_corner") return facing;
  const straight = asset.replace(/^half_wall_corner_/, "half_wall_");
  const lines = new Set<string>();
  for (const q of placed) {
    if (q.asset !== straight) continue;
    lines.add(segmentKey(straightSegment(q)));
  }
  const scores = FACINGS.map((f) => cornerFreeEnds(f, tx, ty).filter((s) => lines.has(segmentKey(s))).length);
  const best = Math.max(...scores);
  if (best === 0) return facing;
  const stored = scores[FACINGS.indexOf(facing)];
  return stored === best ? facing : FACINGS[scores.indexOf(best)];
}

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

/**
 * Which side of its tile a physical wall piece stands on, for the painter's order when furniture shares the tile.
 * A sw or se piece has its face on the tile's far ("back") edges, behind that furniture; ne and nw are the same art
 * turned to the near ("front") edges, so they draw over it. A corner spans two edges, and only the sw corner keeps both
 * at the back. Null for anything that is not a physical wall piece. Front-wall, entrance-door and legacy door tiles are
 * layer "front" in the tileset: the scene draws those in front of everything on the tile, so it never asks here.
 */
export function wallFaceSide(asset: string | undefined, facing: Facing): "back" | "front" | null {
  const def = asset ? assetById(asset) : undefined;
  if (!def || def.layer !== "object" || def.category !== "walls") return null;
  const corner = def.family === "half_wall_corner" || def.fitting?.kind === "corner";
  const back = corner ? facing === "sw" : facing === "sw" || facing === "se";
  return back ? "back" : "front";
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
  // A half-wall corner turns to the facing whose arms meet the runs beside it, and every wall piece is measured by the
  // segments it draws, so a joint across the wall line (the diagonal cell) is found like one along the row.
  const cornerFacing = new Map<number, Facing>();
  for (const a of placed) if (isHalfCorner(a)) cornerFacing.set(a.uid, effectiveWallFacing(a.asset, a.facing, a.tx, a.ty, placed));
  const facingOf = (a: PlacedAsset): Facing => cornerFacing.get(a.uid) ?? a.facing;
  const segmentsOf = (a: PlacedAsset): WallSegment[] => {
    const def = assetById(a.asset);
    if (def?.layer !== "object" || def.category !== "walls") return [];
    if (def.family === "half_wall_corner") return cornerArms(facingOf(a), a.tx, a.ty);
    if (def.family === "half_wall") return [straightSegment(a)];
    return [];
  };
  const segments = new Map<number, WallSegment[]>(placed.map((a) => [a.uid, segmentsOf(a)]));
  /** The straight and corner asset ids of one half-wall theme; `asset` itself may be either. */
  const pairOf = (id: string): { straight: string; corner: string } =>
    id.startsWith("half_wall_corner_")
      ? { straight: id.replace(/^half_wall_corner_/, "half_wall_"), corner: id }
      : { straight: id, corner: id.replace(/^half_wall_/, "half_wall_corner_") };
  /** Whether another wall piece of the same theme draws `segment`; `onlyCorner` restricts it to corner pieces. */
  const covered = (self: PlacedAsset, segment: WallSegment, onlyCorner: boolean): boolean => {
    const { straight, corner } = pairOf(self.asset);
    return placed.some((q) => q.uid !== self.uid && (onlyCorner ? q.asset === corner : q.asset === straight || q.asset === corner) &&
      (segments.get(q.uid) ?? []).some((s) => sameSegment(s, segment)));
  };
  for (const a of placed) {
    const asset = assetById(a.asset);
    const facing = facingOf(a);
    const view = asset?.views[facing];
    if (!asset || !view) continue;
    const joins = asset.family === "half_wall" || asset.family === "front_wall";
    // A half wall continues across the wall line from either cell that shares it; a front wall keeps its own cell rule.
    const behindCell = alongRow(a.facing) ? { tx: a.tx - 1, ty: a.ty } : { tx: a.tx, ty: a.ty - 1 };
    const continues = joins && (asset.family === "half_wall"
      ? covered(a, behindSegment(a), false)
      : placed.some((q) => q.tx === behindCell.tx && q.ty === behindCell.ty && q.asset === a.asset && q.facing === a.facing));
    for (const part of view.parts) {
      const code = asset.family === "half_wall" ? endCode(placed, a, continues) : null;
      let gid = part.gid;
      if (code) gid = endGid(a.asset, facing, code) ?? gid;
      else if (asset.family === "half_wall") {
        // The piece behind and the piece ahead are each either a straight (which covers the joint) or a corner (which
        // does not): pick the twin whose end(s) join the walls beside this one.
        const behind = continues;
        const aheadCorner = covered(a, aheadSegment(a), true);
        gid = (behind && aheadCorner ? bothJoinGid(a.asset, facing) : behind ? joinGid(a.asset, facing) : aheadCorner ? forwardJoinGid(a.asset, facing) : undefined) ?? gid;
      } else if (asset.family === "half_wall_corner") {
        // A corner ghosts the walls its arms run into (ahead or behind), so each joined arm end meets the run with one
        // cap band. The mask names the joined arms in a fixed order, matching the join variants of the tileset.
        const behind = CORNER_BEHIND[facing];
        const joined = new Set(
          cornerArmSides(facing, a.tx, a.ty)
            .filter(({ arm, segment }) => covered(a, { ...segment, from: segment.from + (behind.includes(arm) ? -1 : 1) }, false))
            .map(({ arm }) => arm),
        );
        const arms = (["x", "y"] as const).filter((arm) => joined.has(arm)).join("");
        if (arms) gid = cornerJoinGid(a.asset, arms, facing) ?? gid;
      } else if (joins && continues) gid = joinGid(a.asset, facing) ?? gid;
      const tx = a.tx + part.dx;
      const ty = a.ty + part.dy;
      const index = ty * office.width + tx;
      const coveredWall = coversBackWall(asset.fitting, facing, tx, ty) ? walls[index] : 0;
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
