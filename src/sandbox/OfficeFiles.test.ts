import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const backend = vi.hoisted(() => ({
  saveOffice: vi.fn<(name: string, text: string) => Promise<string>>(),
  listOffices: vi.fn<() => Promise<string[]>>(),
  renameOffice: vi.fn<(from: string, to: string) => Promise<void>>(),
  deleteOffice: vi.fn<(name: string) => Promise<void>>(),
  loadSettings: vi.fn<() => Promise<AppSettings>>(),
  saveSettings: vi.fn<(s: AppSettings) => Promise<AppSettings>>(),
}));
vi.mock("../ipc/backend", async (importOriginal) => ({ ...(await importOriginal<typeof import("../ipc/backend")>()), ...backend }));

import type { AppSettings } from "../ipc/backend";
import { AUTOSAVE_MS, deleteSavedOffice, flushSave, scheduleSave, updateSavedOffice, useFiles } from "./OfficeFiles";
import { newOffice } from "./presets";
import { useSandbox } from "./store";

/** An edit as the store makes one: a new office object, marked dirty. Alternates the material so each state differs. */
let edits = 0;
function change(): void {
  const office = useSandbox.getState().office!;
  const floor = office.floor.slice();
  floor[1] = ++edits % 2 ? "floor_wood" : "floor_carpet";
  useSandbox.setState({ office: { ...office, floor }, dirty: true });
}

/** Lets pending promise callbacks run (the fake clock does not move). */
const settle = () => vi.advanceTimersByTimeAsync(0);

describe("autosave", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    backend.saveOffice.mockReset();
    backend.saveOffice.mockImplementation(async (name) => name);
    useFiles.setState({ saving: false, saveError: null });
    useSandbox.getState().open(newOffice("lab", 8, 8, "blank"), true);
  });
  afterEach(() => vi.useRealTimers());

  it("writes once, a moment after the last of several quick changes", async () => {
    change();
    scheduleSave();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS - 100);
    change();
    scheduleSave();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS - 1);
    expect(backend.saveOffice, "still waiting for the changes to stop").not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await flushSave();
    expect(backend.saveOffice).toHaveBeenCalledTimes(1);
    expect(backend.saveOffice.mock.calls[0][0], "under the office's own name").toBe("lab");
    expect(useSandbox.getState().dirty).toBe(false);
  });

  it("writes a change made during a write after that write, never alongside it", async () => {
    let finish!: () => void;
    backend.saveOffice.mockImplementationOnce((name) => new Promise((resolve) => (finish = () => resolve(name))));
    change();
    const first = flushSave();
    await settle();
    expect(backend.saveOffice).toHaveBeenCalledTimes(1);
    change();
    const second = flushSave();
    await settle();
    expect(backend.saveOffice, "one write at a time").toHaveBeenCalledTimes(1);
    finish();
    await first;
    await second;
    expect(backend.saveOffice).toHaveBeenCalledTimes(2);
    expect(backend.saveOffice.mock.calls[1][1], "the newer office").not.toBe(backend.saveOffice.mock.calls[0][1]);
    expect(useSandbox.getState().dirty).toBe(false);
  });

  it("keeps a change whose write failed, says why, and writes it on the next try", async () => {
    backend.saveOffice.mockRejectedValueOnce("disk full");
    change();
    await flushSave();
    expect(useSandbox.getState().dirty).toBe(true);
    expect(useFiles.getState().saveError).toBe("disk full");
    await flushSave();
    expect(useSandbox.getState().dirty).toBe(false);
    expect(useFiles.getState().saveError).toBeNull();
  });

  it("writes nothing when nothing changed", async () => {
    await flushSave();
    expect(backend.saveOffice).not.toHaveBeenCalled();
  });
});

describe("edit and delete from the start page", () => {
  const settings = (layout: string): AppSettings => ({ autostart: false, retentionDays: 30, notifyPermission: true, notifyError: true, notifyCompleted: false, layout });
  /** Every backend call in order, to check what happens first. */
  let order: string[];
  let reload: ReturnType<typeof vi.fn<() => void>>;

  beforeEach(() => {
    order = [];
    reload = vi.fn<() => void>();
    for (const [name, fn] of Object.entries(backend)) {
      fn.mockReset();
      (fn as ReturnType<typeof vi.fn>).mockImplementation(async (...args: unknown[]) => {
        order.push(`${name} ${args.filter((a) => typeof a === "string" && !a.startsWith("{")).join(" ")}`.trim());
      });
    }
    backend.listOffices.mockImplementation(async () => (order.push("listOffices"), ["Lab", "Loft"]));
  });

  it("moves a setting that names the office to the Default office before deleting it, in any case", async () => {
    backend.loadSettings.mockResolvedValue(settings("@office:LAB"));
    await deleteSavedOffice("Lab", reload);
    expect(backend.saveSettings.mock.calls[0][0].layout).toBe("default");
    expect(order.indexOf("saveSettings")).toBeLessThan(order.indexOf("deleteOffice Lab"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("leaves the setting alone when it names another office", async () => {
    backend.loadSettings.mockResolvedValue(settings("@office:Loft"));
    await deleteSavedOffice("Lab", reload);
    expect(backend.saveSettings).not.toHaveBeenCalled();
    expect(backend.deleteOffice).toHaveBeenCalledWith("Lab");
    expect(reload).not.toHaveBeenCalled();
  });

  it("removes the file and never writes the setting when the layout is a built-in value", async () => {
    backend.loadSettings.mockResolvedValue(settings("default"));
    await deleteSavedOffice("Lab", reload);
    expect(backend.saveSettings).not.toHaveBeenCalled();
    expect(backend.deleteOffice).toHaveBeenCalledWith("Lab");
    expect(reload).not.toHaveBeenCalled();
  });

  it("renames the file, writes the edited office under the new name, and moves the setting with it", async () => {
    backend.loadSettings.mockResolvedValue(settings("@office:Lab"));
    await updateSavedOffice("Lab", { ...newOffice("Studio", 12, 12, "lab") }, reload);
    expect(order.slice(0, 3)).toEqual(["listOffices", "renameOffice Lab Studio", "saveOffice Studio"]);
    expect(backend.saveSettings.mock.calls[0][0].layout).toBe("@office:Studio");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("refuses another office's name without touching any file", async () => {
    await expect(updateSavedOffice("Lab", newOffice("LOFT", 12, 12, "lab"), reload)).rejects.toThrow("already exists");
    expect(backend.renameOffice).not.toHaveBeenCalled();
    expect(backend.saveOffice).not.toHaveBeenCalled();
  });

  it("keeps the name: rewrites the file and redraws agents when the setting names it", async () => {
    backend.loadSettings.mockResolvedValue(settings("@office:Lab"));
    await updateSavedOffice("Lab", newOffice("Lab", 16, 12, "lab"), reload);
    expect(backend.renameOffice).not.toHaveBeenCalled();
    expect(backend.saveOffice.mock.calls[0][0]).toBe("Lab");
    expect(backend.saveSettings).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
