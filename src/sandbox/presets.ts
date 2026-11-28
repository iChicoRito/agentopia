/** The starting floors and walls a new office can begin with, the size choices the office dialog offers, an edit of a saved office's name, size and type, and the name rule the dialogs share. */
import { assetById } from "./catalog";
import { OFFICE_MAX_SIDE, OFFICE_MIN_SIDE, OFFICE_NAME_RE, type OfficeTypeId, type Room, type SandboxOffice, type WallPaint } from "./types";

/** One office type: the floor every cell gets, the wall theme, and whether the walls start with windows. */
export interface OfficeType {
  id: OfficeTypeId;
  label: string;
  description: string;
  floor: string;
  theme: string;
  windows: boolean;
}

export interface SizePreset {
  id: "small" | "medium" | "large";
  label: string;
  width: number;
  height: number;
}

export const OFFICE_TYPES: readonly OfficeType[] = [
  { id: "blank", label: "Blank", description: "An empty room to build in from nothing.", floor: "floor_cream", theme: "hall", windows: false },
  { id: "startup", label: "Startup", description: "A small loft with warm wood floors.", floor: "floor_wood", theme: "lounge", windows: true },
  { id: "corporate", label: "Corporate", description: "A carpeted meeting floor.", floor: "floor_carpet", theme: "conference", windows: true },
  { id: "lab", label: "Tech Lab", description: "A tiled lab floor for desks and equipment.", floor: "floor_lab", theme: "research", windows: true },
  { id: "studio", label: "Creative Studio", description: "A slate floor for a design studio.", floor: "floor_slate", theme: "architecture", windows: true },
];

export const SIZE_PRESETS: readonly SizePreset[] = [
  { id: "small", label: "Small", width: 12, height: 12 },
  { id: "medium", label: "Medium", width: 20, height: 20 },
  { id: "large", label: "Large", width: 32, height: 24 },
];

/** Names Windows keeps for its own devices: `CON.tmj` is still the console, so the save would "succeed" with no file. Mirrors `is_device_name` in src-tauri/src/layouts.rs. */
const DEVICE_NAMES = ["con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9"];

/** Whether saving under this name would write to a device instead of a file. */
export const isDeviceName = (name: string) => DEVICE_NAMES.includes(name.toLowerCase());

/** What is wrong with an office name, in one line for the user; null when it can be saved. Shared by both dialogs. */
export const NAME_HINT = "Use letters, digits, spaces, _ . - (up to 64; start with a letter or digit)";

/**
 * A name is typed once and trimmed there (Create, Save as), so this checks the trimmed value. Empty is refused:
 * the backend refuses it too, and a nameless office could never be saved. `null`: usable.
 */
export function nameProblem(name: string): string | null {
  const clean = name.trim();
  if (clean === "") return NAME_HINT;
  if (!OFFICE_NAME_RE.test(clean)) return NAME_HINT;
  if (isDeviceName(clean)) return `“${clean}” is a name Windows keeps for devices`;
  return null;
}

/**
 * The saved office a name would replace, or null. Windows file names ignore case, so `lab 1` and `Lab 1` are one
 * file: the caller must ask before replacing it, and write this spelling so the toolbar and the Load list agree.
 */
export function existingName(saved: readonly string[], name: string): string | null {
  return saved.find((n) => n.toLowerCase() === name.toLowerCase()) ?? null;
}

/** `base` while no saved office has it (any case), else `base 2`, `base 3`…: the New office dialog's starting name. */
export function uniqueName(saved: readonly string[], base: string): string {
  if (!existingName(saved, base)) return base;
  for (let n = 2; ; n++) if (!existingName(saved, `${base} ${n}`)) return `${base} ${n}`;
}

/** Walls run along row 0 (facing sw) and column 0 (facing se), with a window every third cell. */
const isWall = (tx: number, ty: number) => tx === 0 || ty === 0;
const isWindow = (tx: number, ty: number) => (tx > 0 && tx % 3 === 0) || (ty > 0 && ty % 3 === 0);

/** A fresh office: the type's floor everywhere, its wall theme on row 0 and column 0. Clamped, so a hand-edited file never throws. */
export function newOffice(name: string, width: number, height: number, type: OfficeTypeId): SandboxOffice {
  const picked = OFFICE_TYPES.find((t) => t.id === type) ?? OFFICE_TYPES[0];
  const side = (n: number) => Math.min(OFFICE_MAX_SIDE, Math.max(OFFICE_MIN_SIDE, Math.round(n)));
  const w = side(width);
  const h = side(height);
  const floor: string[] = [];
  const walls: (WallPaint | null)[] = [];
  for (let ty = 0; ty < h; ty++) {
    for (let tx = 0; tx < w; tx++) {
      floor.push(picked.floor);
      walls.push(isWall(tx, ty) ? { theme: picked.theme, window: picked.windows && isWindow(tx, ty) } : null);
    }
  }
  return { name, type: picked.id, width: w, height: h, floor, walls, assets: [], nextUid: 1, rooms: [] };
}

/** What an edit leaves out: placed assets that no longer fit, rooms with no cell left, and rooms made smaller. */
export interface EditCut {
  assets: number;
  rooms: number;
  clipped: number;
}

/**
 * Edit office (prompt-10): the same office under a new name, size and type. Cells inside both sizes keep their floor
 * and back-wall paint, except that cells still on the old type's floor or wall theme take the new type's: the user's
 * own painting stays. New cells start as a new office of that type would. Assets whose footprint no longer fits are
 * cut; rooms are clipped to the new size, and cut when no cell is left. Uids and everything else carry over.
 */
export function editOffice(office: SandboxOffice, to: { name: string; width: number; height: number; type: OfficeTypeId }): { office: SandboxOffice; cut: EditCut } {
  const base = newOffice(to.name, to.width, to.height, to.type);
  const { width: w, height: h } = base;
  const from = OFFICE_TYPES.find((t) => t.id === office.type);
  const into = OFFICE_TYPES.find((t) => t.id === base.type) ?? OFFICE_TYPES[0];
  const floor = base.floor.slice();
  const walls = base.walls.slice();
  for (let ty = 0; ty < Math.min(h, office.height); ty++) {
    for (let tx = 0; tx < Math.min(w, office.width); tx++) {
      const was = ty * office.width + tx;
      const i = ty * w + tx;
      const material = office.floor[was];
      floor[i] = from && material === from.floor ? into.floor : material;
      // Only the back rows hold walls; there a cell keeps its paint, or its lack of one.
      if (tx !== 0 && ty !== 0) continue;
      const paint = office.walls[was];
      walls[i] = paint && from && paint.theme === from.theme ? { ...paint, theme: into.theme } : paint;
    }
  }
  const assets = office.assets.filter((a) => {
    const view = assetById(a.asset)?.views[a.facing];
    return view !== undefined && a.tx + view.w <= w && a.ty + view.h <= h;
  });
  const rooms: Room[] = [];
  let clipped = 0;
  for (const r of office.rooms) {
    const rw = Math.min(r.tx + r.w, w) - r.tx;
    const rh = Math.min(r.ty + r.h, h) - r.ty;
    if (rw < 1 || rh < 1) continue;
    if (rw !== r.w || rh !== r.h) clipped++;
    rooms.push({ ...r, w: rw, h: rh });
  }
  return {
    office: { ...office, name: base.name, type: base.type, width: w, height: h, floor, walls, assets, rooms },
    cut: { assets: office.assets.length - assets.length, rooms: office.rooms.length - rooms.length, clipped },
  };
}
