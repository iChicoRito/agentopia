import { describe, expect, it } from "vitest";
import { actionForKey, SHORTCUTS, TOOL_KEYS } from "./keys";

const press = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) =>
  actionForKey({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });

describe("My Office keys", () => {
  it("gives_every_tool_a_letter_either_case", () => {
    expect(press("v")).toEqual({ kind: "tool", tool: "select" });
    expect(press("H")).toEqual({ kind: "tool", tool: "pan" });
    expect(press("f")).toEqual({ kind: "tool", tool: "floor" });
    expect(press("w")).toEqual({ kind: "tool", tool: "wall" });
    expect(press("p")).toEqual({ kind: "tool", tool: "paint" });
    expect(press("e")).toEqual({ kind: "tool", tool: "erase" });
    expect(press("M")).toEqual({ kind: "tool", tool: "room" });
    // Every tool's badge is a key the handler answers.
    for (const key of Object.values(TOOL_KEYS)) expect(press(key)?.kind).toBe("tool");
  });

  it("opens_the_seven_panel_tabs_with_1_to_7", () => {
    expect(["1", "2", "3", "4", "5", "6", "7"].map((k) => press(k))).toEqual([
      { kind: "tab", tab: "floors" },
      { kind: "tab", tab: "walls" },
      { kind: "tab", tab: "seating" },
      { kind: "tab", tab: "furniture" },
      { kind: "tab", tab: "decor" },
      { kind: "tab", tab: "equipment" },
      { kind: "tab", tab: "background" },
    ]);
    expect(press("8")).toBeNull();
    expect(press("9")).toBeNull();
  });

  it("keeps_the_old_keys_rotate_cancel_remove_and_zoom", () => {
    expect(press("r")).toEqual({ kind: "rotate" });
    expect(press("Escape")).toEqual({ kind: "cancel" });
    expect(press("Delete")).toEqual({ kind: "remove" });
    expect(press("Backspace")).toEqual({ kind: "remove" });
    expect(press("+")).toEqual({ kind: "zoom", step: 1 });
    expect(press("=")).toEqual({ kind: "zoom", step: 1 });
    expect(press("-")).toEqual({ kind: "zoom", step: -1 });
    expect(press("0")).toEqual({ kind: "fit" });
    expect(press("?")).toEqual({ kind: "tour" });
  });

  it("saves_on_ctrl_s_and_leaves_other_ctrl_alt_and_windows_keys_alone", () => {
    expect(press("s", { ctrlKey: true })).toEqual({ kind: "save" });
    expect(press("S", { ctrlKey: true })).toEqual({ kind: "save" });
    expect(press("v", { ctrlKey: true })).toBeNull(); // paste stays paste
    expect(press("e", { altKey: true })).toBeNull();
    expect(press("e", { metaKey: true })).toBeNull();
    expect(press("s")).toBeNull();
    // Canvas keys are the canvas's own.
    for (const key of ["ArrowUp", "Enter", " "]) expect(press(key)).toBeNull();
  });

  it("lists_every_tool_key_in_the_shortcut_table", () => {
    const listed = SHORTCUTS.map((s) => s.keys);
    for (const key of Object.values(TOOL_KEYS)) expect(listed).toContain(key);
  });

  it("undoes_and_redoes_with_ctrl_z_and_ctrl_y_either_case", () => {
    expect(press("z", { ctrlKey: true })).toEqual({ kind: "undo" });
    expect(press("Z", { ctrlKey: true })).toEqual({ kind: "undo" });
    expect(press("y", { ctrlKey: true })).toEqual({ kind: "redo" });
    expect(press("Y", { ctrlKey: true })).toEqual({ kind: "redo" });
  });

  it("leaves_ctrl_shift_meta_alt_and_plain_z_and_y_alone", () => {
    expect(press("z", { ctrlKey: true, shiftKey: true })).toBeNull();
    expect(press("Z", { ctrlKey: true, shiftKey: true })).toBeNull();
    expect(press("y", { ctrlKey: true, shiftKey: true })).toBeNull();
    expect(press("Y", { ctrlKey: true, shiftKey: true })).toBeNull();
    expect(press("z", { metaKey: true })).toBeNull();
    expect(press("y", { metaKey: true })).toBeNull();
    expect(press("z", { altKey: true })).toBeNull();
    expect(press("y", { altKey: true })).toBeNull();
    expect(press("z")).toBeNull();
    expect(press("y")).toBeNull();
  });

  it("lists_ctrl_z_and_ctrl_y_in_the_shortcut_table", () => {
    const listed = SHORTCUTS.map((s) => s.keys);
    expect(listed).toContain("Ctrl+Z");
    expect(listed).toContain("Ctrl+Y");
  });
});
