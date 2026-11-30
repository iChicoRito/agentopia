/**
 * My Office keyboard shortcuts (prompt-09): one table for the key handler, the dock's key badges, the tooltips and the
 * tour. Letter keys, editor style (the user's choice). Arrows, Enter and Space-drag stay on the focused canvas
 * (SandboxCanvas), where a focused button cannot be holding them.
 */
import type { PanelTab } from "./types";

/** The tools on the dock, each with one key. */
export type ToolKey = "select" | "pan" | "floor" | "wall" | "paint" | "erase" | "room";

export type KeyAction =
  | { kind: "tool"; tool: ToolKey }
  | { kind: "tab"; tab: PanelTab }
  | { kind: "rotate" }
  | { kind: "cancel" }
  | { kind: "remove" }
  | { kind: "save" }
  | { kind: "tour" }
  | { kind: "zoom"; step: 1 | -1 }
  | { kind: "fit" };

export const TOOL_KEYS: Readonly<Record<ToolKey, string>> = { select: "V", pan: "H", floor: "F", wall: "W", paint: "P", erase: "E", room: "M" };

/** Keys 1 to 8 open these panel tabs, in panel order (7 is the background, 8 the music player). */
export const TAB_KEYS: readonly PanelTab[] = ["floors", "walls", "seating", "furniture", "decor", "equipment", "background", "music"];

const BY_LETTER = new Map(Object.entries(TOOL_KEYS).map(([tool, key]) => [key.toLowerCase(), tool as ToolKey]));

/** Every shortcut in plain words: the tour's last step lists them. */
export const SHORTCUTS: readonly { keys: string; what: string }[] = [
  { keys: "V", what: "Select: click an asset to move, turn or remove it" },
  { keys: "H", what: "Hand: drag to move the view" },
  { keys: "F", what: "Floor brush" },
  { keys: "W", what: "Wall brush" },
  { keys: "P", what: "Repaint a placed piece in another finish" },
  { keys: "E", what: "Eraser" },
  { keys: "M", what: "Mark rooms" },
  { keys: "1–8", what: "Panel tabs (7 is the background, 8 the music)" },
  { keys: "R", what: "Turn the asset in hand" },
  { keys: "Enter", what: "Place it" },
  { keys: "Esc", what: "Put it down and go back to Select" },
  { keys: "Delete", what: "Remove the picked-up asset" },
  { keys: "Ctrl+S", what: "Save now (changes also save by themselves)" },
  { keys: "+  −  0", what: "Zoom in, out, fit the office" },
  { keys: "Space + drag", what: "Move the view with any tool" },
  { keys: "?", what: "This tour" },
];

/** What a key press does in the builder, or null when it is not a builder key. Alt and the Windows key are never ours. */
export function actionForKey(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): KeyAction | null {
  if (e.altKey || e.metaKey) return null;
  if (e.ctrlKey) return e.key.toLowerCase() === "s" ? { kind: "save" } : null;
  const tool = BY_LETTER.get(e.key.toLowerCase());
  if (tool) return { kind: "tool", tool };
  const tab = /^[1-8]$/.test(e.key) ? TAB_KEYS[Number(e.key) - 1] : undefined;
  if (tab) return { kind: "tab", tab };
  switch (e.key) {
    case "r":
    case "R":
      return { kind: "rotate" };
    case "Escape":
      return { kind: "cancel" };
    case "Delete":
    case "Backspace":
      return { kind: "remove" };
    case "?":
      return { kind: "tour" };
    case "+":
    case "=":
      return { kind: "zoom", step: 1 };
    case "-":
    case "_":
      return { kind: "zoom", step: -1 };
    case "0":
      return { kind: "fit" };
    default:
      return null;
  }
}

/**
 * Whether a key press belongs to something else and the builder must leave it alone: typing in a field, a dialog
 * (the tour, New office, Save as), an open menu, or a key another handler already took.
 */
export function ownedElsewhere(e: KeyboardEvent): boolean {
  if (e.defaultPrevented || e.isComposing) return true;
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return false;
  if (target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']")) return true;
  return target.closest("[role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox']") !== null;
}
