import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ICON_SYNC_DELAY_MS, createThemeApplyQueue, createThemeSync, iconNeedsApply } from "./iconSync";

describe("iconNeedsApply", () => {
  it("applies when the stored icon is missing, another theme, or unknown", () => {
    expect(iconNeedsApply(null, "golden")).toBe(true);
    expect(iconNeedsApply("winter", "golden")).toBe(true);
    expect(iconNeedsApply("not-a-theme", "golden")).toBe(true);
  });

  it("skips when the stored icon is already the current theme", () => {
    expect(iconNeedsApply("golden", "golden")).toBe(false);
    expect(iconNeedsApply("halloween", "halloween")).toBe(false);
  });
});

describe("createThemeApplyQueue", () => {
  it("runs one theme at a time and keeps only the latest queued one", async () => {
    const started: string[] = [];
    const release: (() => void)[] = [];
    const queue = createThemeApplyQueue((theme) => {
      started.push(theme);
      return new Promise<void>((resolve) => release.push(resolve));
    });

    queue.request("a");
    await vi.waitFor(() => expect(started).toEqual(["a"]));
    queue.request("b");
    queue.request("c");
    release[0]();
    await vi.waitFor(() => expect(started).toEqual(["a", "c"]));
    release[1]();
    await queue.idle();
    expect(started).toEqual(["a", "c"]);
  });

  it("survives a rejected apply and stays usable", async () => {
    let calls = 0;
    const queue = createThemeApplyQueue(async () => {
      calls += 1;
      if (calls === 1) throw new Error("encode failed");
    });

    queue.request("a");
    await queue.idle();
    queue.request("b");
    await queue.idle();
    expect(calls).toBe(2);
  });

  it("uses the 300 ms debounce", () => {
    expect(ICON_SYNC_DELAY_MS).toBe(300);
  });
});

describe("createThemeSync", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces and applies only the latest requested theme", async () => {
    const applied: string[] = [];
    const sync = createThemeSync(async (theme) => {
      applied.push(theme);
    }, 300);

    sync.request("a");
    await vi.advanceTimersByTimeAsync(299);
    expect(applied).toEqual([]);

    sync.request("b");
    sync.request("c");
    await vi.advanceTimersByTimeAsync(300);
    await sync.idle();
    expect(applied).toEqual(["c"]);
  });

  it("flushes a pending theme at once and clears its timer", async () => {
    const applied: string[] = [];
    const sync = createThemeSync(async (theme) => {
      applied.push(theme);
    }, 300);

    sync.request("winter");
    sync.flush();
    await sync.idle();
    expect(applied).toEqual(["winter"]);

    await vi.advanceTimersByTimeAsync(300);
    expect(applied).toEqual(["winter"]);
  });

  it("writes once when a boot flush is followed by a Settings request", async () => {
    let stored: string | null = null;
    const applied: string[] = [];
    const sync = createThemeSync(async (theme) => {
      if (!iconNeedsApply(stored, theme)) return;
      applied.push(theme);
      stored = theme;
    });

    sync.request("golden");
    sync.flush(); // boot reconcile
    sync.request("golden");
    sync.flush(); // Settings mounts before the first apply finishes
    await sync.idle();
    expect(applied).toEqual(["golden"]);
  });
});
