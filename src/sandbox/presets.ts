/** The starting floors and walls a new office can begin with, the size choices the New office dialog offers, and the name rule both dialogs share. */
import { OFFICE_MAX_SIDE, OFFICE_MIN_SIDE, OFFICE_NAME_RE, type OfficeTypeId, type SandboxOffice, type WallPaint } from "./types";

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
