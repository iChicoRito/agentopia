/**
 * My Office sandbox (prompt-08): the shared contract. Every sandbox module codes against these types.
 * Ask the coordinator before changing anything here.
 *
 * Modules (all in src/sandbox/ unless noted) and what they export:
 * - catalog.ts: ASSETS, FLOORS, WALL_THEMES, assetById(id), tileRect(gid) (atlas rectangle of a tile, for Thumb).
 * - resolve.ts: officeToDoc(office): OfficeDoc, docToOffice(doc, name): { office } | { errors } (never throws), and
 *   the wall-joint helpers effectiveWallFacing (a half-wall corner turns to the run beside it) and wallFaceSide (depth).
 * - grid.ts: isWallCell(tx, ty), check(office, asset, facing, tx, ty, ignoreUid): Check, assetAt(office, tx, ty).
 * - store.ts: useSandbox, a zustand store of SandboxState.
 * - format.ts: FORMAT_VERSION, toTmj(doc): string, fromTmj(text): { doc } | { errors } (never throws).
 * - presets.ts: OFFICE_TYPES, SIZE_PRESETS, newOffice(name, width, height, type): SandboxOffice.
 * - rooms.ts (prompt-09, ADR-0017): ROOMS, spotsFor(doc) (the agent spots a room's seats and shelves give).
 * - picture.ts: drawList(map), the paint order OfficeThumb draws. keys.ts: the builder's keyboard shortcuts.
 * - src/ipc/backend.ts: listOffices(), readOffice(name), saveOffice(name, text).
 * - Components: MyOfficeView, Toolbar, ToolDock, StartScreen, NewOfficeDialog, OfficeFiles, OfficePicker, Tour;
 *   AssetPanel, RoomsPanel, Thumb, OfficeThumb; SandboxCanvas, PlacementBar, HistoryControls.
 *
 * Save: automatic (OfficeFiles.tsx, prompt-10): each change is written by saveOffice(name, toTmj(officeToDoc(office))) a
 *   moment later, then useSandbox.getState().saved(name). A new office is written when it is created.
 * Load: readOffice(name), then fromTmj(text), then docToOffice(doc, name), then useSandbox.getState().open(office, true).
 * New: useSandbox.getState().open(newOffice(name, width, height, type), false).
 */
import type { AreaId, Facing, Interaction } from "../office/tiled";
import type { Background } from "../office/backgrounds";

export type { AreaId, Background, Facing, Interaction };

/** Smallest and largest office side, in tiles. */
export const OFFICE_MIN_SIDE = 8;
export const OFFICE_MAX_SIDE = 48;

/** An office name is also its file name, so it follows layouts::valid_name (src-tauri/src/layouts.rs). */
export const OFFICE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,63}$/;

/** The rotate button and the R key turn an asset clockwise on screen: sw looks down-left, nw up-left, ne up-right, se down-right. */
export const ROTATE_CW: Readonly<Record<Facing, Facing>> = { sw: "nw", nw: "ne", ne: "se", se: "sw" };

/** Office types. A type sets only the starting floor and walls of a new office (presets.ts). */
export type OfficeTypeId = "blank" | "startup" | "corporate" | "lab" | "studio";

/** The asset panel's tabs. "background" holds no assets: it picks the pattern around the office (src/office/backgrounds.ts). */
export type CategoryId = "floors" | "walls" | "seating" | "furniture" | "decor" | "equipment" | "background";

/** What the right-hand panel shows: one asset category or the Rooms view. */
export type PanelTab = CategoryId | "rooms";

/**
 * A room the user marked, in tiles: one rectangle per area id, never overlapping another room. The seats and shelves
 * inside it become the spots agents use (rooms.ts); the saved file keeps it in the `areas` layer (ADR-0017).
 */
export interface Room {
  area: AreaId;
  tx: number;
  ty: number;
  w: number;
  h: number;
}

/** A room rectangle being dragged out, and why it cannot be kept (it overlaps another room). */
export interface RoomDraft {
  room: Room;
  ok: boolean;
  reason: string | null;
}

/**
 * Where an asset goes, and what it may share a cell with.
 * - object: on any cell, one object per cell. Back-wall cells count: the furniture stands in front of the wall.
 * - ground: mats, drawn under objects, one per cell.
 * - wall: wall signs, only on a back-wall cell of their side (facing sw on row 0, facing se on column 0), one per cell.
 *
 * Physical wall pieces (every Walls-tab asset: partitions, corners, doors and front walls) are layer "object" in the
 * catalog, but they stand on a tile's edge rather than across it, so grid.ts puts them in their own collision class:
 * furniture may share their cell and stand flush against them, while two wall pieces still never share one. The
 * painted back wall (SandboxOffice.walls) is not a placed asset and never affects placement.
 */
export type AssetLayer = "object" | "ground" | "wall";

/** One tile that draws part of an asset, with where its footprint starts from the asset's far corner. Most assets have one part; the two-tile sofa has two. */
export interface AssetPart {
  gid: number;
  dx: number;
  dy: number;
  w: number;
  h: number;
}

/** An asset seen from one facing: its whole footprint and the tiles that draw it. */
export interface AssetView {
  w: number;
  h: number;
  parts: AssetPart[];
}

/** The wall finish and floor material paired with a placeable wall piece. */
export interface WallFitting {
  kind: "partition" | "door" | "corner";
  theme: string;
  floor: string;
  low?: true;
}

/** A placeable asset in the panel. */
export interface CatalogAsset {
  /** The tileset's `asset` value (for example "workstation_oak"), or a composite id that no tileset asset uses. */
  id: string;
  label: string;
  category: CategoryId;
  layer: AssetLayer;
  /** The facings it can take. Wall signs have only sw and se. */
  views: Partial<Record<Facing, AssetView>>;
  /** Assets of one family have the same footprint in every facing; the asset brush swaps between them. Null: no variants. */
  family: string | null;
  /** Shown only while "Show legacy" is on. */
  legacy: boolean;
  fitting?: WallFitting;
}

/** A floor material for the floor brush. id: its base tile's name ("floor_wood"). resolve.ts picks the _l, _r and _lr edge tiles from the cell. */
export interface FloorMaterial {
  id: string;
  label: string;
  gid: number;
  legacy: boolean;
}

/** A back-wall theme for the wall brush. id: the theme word ("research", "lounge", legacy "blue"). */
export interface WallTheme {
  id: string;
  label: string;
  legacy: boolean;
}

/** The paint on one back-wall cell. resolve.ts picks the piece: the corner at (0, 0), _edge where the theme changes along a run, else _win or plain. */
export interface WallPaint {
  theme: string;
  window: boolean;
}

/** An asset in an office. (tx, ty) is the footprint's far corner (smallest x and y), as Furniture in src/office/tiled.ts. */
export interface PlacedAsset {
  uid: number;
  asset: string;
  facing: Facing;
  tx: number;
  ty: number;
}

/** The office being edited, as the user's choices. Cell arrays are row-major: index = ty * width + tx. */
export interface SandboxOffice {
  /** Also the file name (OFFICE_NAME_RE). */
  name: string;
  type: OfficeTypeId;
  width: number;
  height: number;
  /** A floor material id per cell. */
  floor: string[];
  /** Back-wall paint per cell. Only row 0 and column 0 may be non-null; null there means no wall. */
  walls: (WallPaint | null)[];
  assets: PlacedAsset[];
  /** The uid the next placed asset gets. */
  nextUid: number;
  /** The marked rooms, at most one per area id. */
  rooms: Room[];
  /** The animated pattern around the office (prompt-10); absent: the plain backdrop. */
  background?: Background;
}

/** One drawn furniture object. uid: the placed asset it draws (both halves of a sofa share one); null in files that My Office did not write. */
export interface DocObject {
  gid: number;
  tx: number;
  ty: number;
  w: number;
  h: number;
  uid: number | null;
  /** Back-wall tile to restore if the placed door or corner is moved or removed. */
  coveredWall?: number;
}

/** An office as drawn tiles: what a saved .tmj holds and what the sandbox scene draws. Gid 0 is an empty cell. */
export interface OfficeDoc {
  width: number;
  height: number;
  officeType: string;
  floor: number[];
  walls: number[];
  furniture: DocObject[];
  /** The marked rooms. The file's `interactions` layer is derived from them on save (rooms.ts), never read back. */
  areas: Room[];
  /** The pattern around the office: map properties `background`, `backgroundTint`, `backgroundMotion`. */
  background?: Background;
}

/** A placement check (grid.ts). cells: the footprint's cells that are inside the office. */
export interface Check {
  ok: boolean;
  /** Why the asset cannot go here, in a few words for the status line ("Overlaps Oak desk"); null when ok. */
  reason: string | null;
  cells: [number, number][];
}

/** The active tool. */
export type Tool =
  | { kind: "select" }
  /** The hand: a left drag moves the view, a click does nothing. */
  | { kind: "pan" }
  /** The eraser: a click or a drag removes the top placed asset on each cell. Floors and walls are repainted, not erased. */
  | { kind: "erase" }
  /** Marks one room: press, drag out the rectangle, release. */
  | { kind: "room"; area: AreaId }
  | { kind: "place"; asset: string; facing: Facing }
  | { kind: "floor"; material: string }
  | { kind: "wall"; theme: string; window: boolean }
  /** The asset brush: clicking a placed asset of the same family turns it into `asset`. */
  | { kind: "paint"; asset: string };

/** The ghost: an asset shown before it is confirmed. A new asset (editing null) or a placed one being moved (editing = its uid). */
export interface Ghost {
  asset: string;
  facing: Facing;
  tx: number;
  ty: number;
  editing: number | null;
  /** False: it follows the pointer. True: clicked into place, waiting for ✓ or ✕. */
  parked: boolean;
  /** grid.check at this spot. */
  check: Check;
}

/** The sandbox store. It lives as long as the app, so leaving the My Office view keeps the work. */
export interface SandboxState {
  office: SandboxOffice | null;
  /** The name last saved to or loaded from; null: never saved. */
  savedName: string | null;
  /** True while a change is not written yet (the autosave writes it a moment later). */
  dirty: boolean;
  /** True when there is a change to step back. */
  canUndo: boolean;
  /** True when there is a change to step forward again. */
  canRedo: boolean;
  tool: Tool;
  ghost: Ghost | null;
  /** The cell under the pointer, for the brush and hover marks; null when the pointer is off the office. */
  cursor: { tx: number; ty: number } | null;
  /** One short line for the status bar (aria-live): what just happened, or why the ghost is red. */
  status: string;
  /** The right-hand panel's view. */
  tab: PanelTab;
  /** The room rectangle being dragged out; null when no room is being drawn. */
  roomDraft: RoomDraft | null;
  /** The last floor material and wall paint used, so the F and W keys re-arm the brush the user had. */
  brush: { floor: string; wall: WallPaint };

  /** Show an office. fromFile: it came from a saved file, so savedName becomes its name; otherwise savedName is null. */
  open(office: SandboxOffice, fromFile: boolean): void;
  /** After a successful save under `name`: the office takes that name, savedName = name, dirty = false. */
  saved(name: string): void;
  /** Close the office and go back to My Office's start screen. The caller asks first when there are unsaved changes. */
  close(): void;
  /** Step one change back. The history is in memory only, and one brush stroke counts as one change. */
  undo(): void;
  /** Step one change forward again. In memory only; one brush stroke counts as one change. */
  redo(): void;

  setTool(tool: Tool): void;
  setTab(tab: PanelTab): void;
  /** Set the status line from outside the store (a key with nothing to act on, the live-office button). */
  say(status: string): void;
  /** The pointer moved onto a cell (null: off the office). An unparked ghost follows it. */
  hover(cell: { tx: number; ty: number } | null): void;
  /** Left button down on a cell: park or move the ghost, or paint with a brush. */
  press(tx: number, ty: number): void;
  /** Left button held while the pointer moves onto a cell: a brush paints it, the eraser erases, a room grows. */
  drag(tx: number, ty: number): void;
  /** Left button up: a room being drawn is kept (or refused when it overlaps another room). */
  release(): void;
  /** Turn the ghost to the next facing in ROTATE_CW that the asset has. */
  rotate(): void;
  /** Arrow keys: move the ghost one tile and park it. */
  nudge(dx: number, dy: number): void;
  /** ✓ or Enter: commit a valid ghost. After a new asset, keep placing the same asset. */
  confirm(): void;
  /** ✕ or Esc: drop the ghost (a moved asset goes back where it was), then switch to the Select tool. */
  cancel(): void;
  /** Right click: lift the asset on this cell into the ghost, to move, turn or remove it. */
  edit(tx: number, ty: number): void;
  /** Remove the asset being edited. */
  remove(): void;
  /** Clear a marked room. */
  removeRoom(area: AreaId): void;
  /** Pick the pattern around the office, its colours and its speed. */
  setBackground(background: Background): void;
}
