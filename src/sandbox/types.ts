/**
 * My Office sandbox (prompt-08): the shared contract. Every sandbox module codes against these types.
 * Ask the coordinator before changing anything here.
 *
 * Modules (all in src/sandbox/ unless noted) and what they export:
 * - catalog.ts: ASSETS, FLOORS, WALL_THEMES, assetById(id), tileRect(gid) (atlas rectangle of a tile, for Thumb).
 * - resolve.ts: officeToDoc(office): OfficeDoc, and docToOffice(doc, name): { office } | { errors } (never throws).
 * - grid.ts: isWallCell(tx, ty), check(office, asset, facing, tx, ty, ignoreUid): Check, assetAt(office, tx, ty).
 * - store.ts: useSandbox, a zustand store of SandboxState.
 * - format.ts: FORMAT_VERSION, toTmj(doc): string, fromTmj(text): { doc } | { errors } (never throws).
 * - presets.ts: OFFICE_TYPES, SIZE_PRESETS, newOffice(name, width, height, type): SandboxOffice.
 * - src/ipc/backend.ts: listOffices(), readOffice(name), saveOffice(name, text).
 * - Components: MyOfficeView, Toolbar, NewOfficeDialog, OfficeFiles; AssetPanel, Thumb ({ gid, scale });
 *   SandboxCanvas, PlacementBar. Only Thumb takes props; the others read useSandbox.
 *
 * Save: saveOffice(name, toTmj(officeToDoc(office))), then useSandbox.getState().saved(name).
 * Load: readOffice(name), then fromTmj(text), then docToOffice(doc, name), then useSandbox.getState().open(office, true).
 * New: useSandbox.getState().open(newOffice(name, width, height, type), false).
 */
import type { Facing } from "../office/tiled";

export type { Facing };

/** Smallest and largest office side, in tiles. */
export const OFFICE_MIN_SIDE = 8;
export const OFFICE_MAX_SIDE = 48;

/** An office name is also its file name, so it follows layouts::valid_name (src-tauri/src/layouts.rs). */
export const OFFICE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,63}$/;

/** The rotate button and the R key turn an asset clockwise on screen: sw looks down-left, nw up-left, ne up-right, se down-right. */
export const ROTATE_CW: Readonly<Record<Facing, Facing>> = { sw: "nw", nw: "ne", ne: "se", se: "sw" };

/** Office types. A type sets only the starting floor and walls of a new office (presets.ts). */
export type OfficeTypeId = "blank" | "startup" | "corporate" | "lab" | "studio";

/** The asset panel's tabs. */
export type CategoryId = "floors" | "walls" | "seating" | "furniture" | "decor" | "equipment";

/**
 * Where an asset goes, and what it may share a cell with.
 * - object: on any cell, one object per cell. Back-wall cells count: the furniture stands in front of the wall.
 * - ground: mats, drawn under objects, one per cell.
 * - wall: wall signs, only on a back-wall cell of their side (facing sw on row 0, facing se on column 0), one per cell.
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
}

/** One drawn furniture object. uid: the placed asset it draws (both halves of a sofa share one); null in files that My Office did not write. */
export interface DocObject {
  gid: number;
  tx: number;
  ty: number;
  w: number;
  h: number;
  uid: number | null;
}

/** An office as drawn tiles: what a saved .tmj holds and what the sandbox scene draws. Gid 0 is an empty cell. */
export interface OfficeDoc {
  width: number;
  height: number;
  officeType: string;
  floor: number[];
  walls: number[];
  furniture: DocObject[];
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
  /** True after any change since the last open or save. */
  dirty: boolean;
  tool: Tool;
  ghost: Ghost | null;
  /** The cell under the pointer, for the brush and hover marks; null when the pointer is off the office. */
  cursor: { tx: number; ty: number } | null;
  /** One short line for the status bar (aria-live): what just happened, or why the ghost is red. */
  status: string;

  /** Show an office. fromFile: it came from a saved file, so savedName becomes its name; otherwise savedName is null. */
  open(office: SandboxOffice, fromFile: boolean): void;
  /** After a successful save under `name`: the office takes that name, savedName = name, dirty = false. */
  saved(name: string): void;

  setTool(tool: Tool): void;
  /** The pointer moved onto a cell (null: off the office). An unparked ghost follows it. */
  hover(cell: { tx: number; ty: number } | null): void;
  /** Left button down on a cell: park or move the ghost, or paint with a brush. */
  press(tx: number, ty: number): void;
  /** Left button held while the pointer moves onto a cell: a brush paints it; other tools do nothing. */
  drag(tx: number, ty: number): void;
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
}
