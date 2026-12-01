import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createTitleScreenStore, TITLE_DEFAULTS, TITLE_SCREEN_KEY, windLabel } from "./titleScreen";

let stored: Map<string, string>;

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, String(value)),
    removeItem: (key: string) => void stored.delete(key),
    clear: () => stored.clear(),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("title screen preferences store", () => {
  test("defaults and starts closed", () => {
    const { prefs, open } = createTitleScreenStore().getState();
    expect(prefs).toEqual(TITLE_DEFAULTS);
    expect(open).toBe(false);
  });

  test("setPrefs clamps each number to its range", () => {
    const store = createTitleScreenStore();
    store.getState().setPrefs({ amount: 999, speed: 1, wind: -100, burstSize: 999 });
    expect(store.getState().prefs).toMatchObject({ amount: 300, speed: 25, wind: -40, burstSize: 150 });

    store.getState().setPrefs({ amount: -5, speed: 999, wind: 100, burstSize: -1 });
    expect(store.getState().prefs).toMatchObject({ amount: 0, speed: 300, wind: 40, burstSize: 0 });
  });

  test("setPrefs snaps to the steps and saves", () => {
    const store = createTitleScreenStore();
    store.getState().setPrefs({ amount: 104, speed: 103, wind: 13, burstSize: 3 });
    expect(store.getState().prefs).toMatchObject({ amount: 100, speed: 105, wind: 14, burstSize: 4 });
    expect(JSON.parse(stored.get(TITLE_SCREEN_KEY) ?? "null")).toEqual(store.getState().prefs);
  });

  test("a saved choice is restored", () => {
    stored.set(TITLE_SCREEN_KEY, JSON.stringify({ ...TITLE_DEFAULTS, bounce: false, wind: -8, layer: "front", off: ["ember"] }));
    expect(createTitleScreenStore().getState().prefs).toMatchObject({ bounce: false, wind: -8, layer: "front", off: ["ember"] });
  });

  test("bad stored values fall back per field", () => {
    stored.set(
      TITLE_SCREEN_KEY,
      JSON.stringify({ bounce: false, amount: 400, speed: "fast", wind: [1], burstSize: 99, layer: "sideways", clickBurst: "yes", off: "nope" }),
    );
    const prefs = createTitleScreenStore().getState().prefs;
    expect(prefs.bounce).toBe(false);
    expect(prefs.amount).toBe(300);
    expect(prefs.speed).toBe(100);
    expect(prefs.wind).toBe(0);
    expect(prefs.burstSize).toBe(100);
    expect(prefs.layer).toBe("both");
    expect(prefs.clickBurst).toBe(true);
    expect(prefs.off).toEqual([]);
  });

  test("broken JSON falls back to the defaults", () => {
    stored.set(TITLE_SCREEN_KEY, "{not json");
    expect(createTitleScreenStore().getState().prefs).toEqual(TITLE_DEFAULTS);
  });

  test("resetParticles restores the particle fields and keeps bounce and shine", () => {
    const store = createTitleScreenStore();
    store.getState().setPrefs({
      bounce: false,
      shine: false,
      off: ["ember"],
      amount: 200,
      speed: 50,
      wind: 12,
      burstSize: 100,
      layer: "front",
      clickBurst: false,
    });
    store.getState().resetParticles();
    expect(store.getState().prefs).toEqual({ ...TITLE_DEFAULTS, bounce: false, shine: false });
  });

  test("storage that throws falls back to the defaults and still applies changes", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    const store = createTitleScreenStore();
    expect(store.getState().prefs).toEqual(TITLE_DEFAULTS);
    store.getState().setPrefs({ amount: 200 });
    expect(store.getState().prefs.amount).toBe(200);
  });

  test("windLabel names the direction", () => {
    expect(windLabel(0)).toBe("None");
    expect(windLabel(-6)).toBe("← 6");
    expect(windLabel(6)).toBe("→ 6");
  });
});
