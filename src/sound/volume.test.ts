import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createSoundVolumeStore, DEFAULT_SOUND_VOLUME, SOUND_VOLUME_KEY } from "./volume";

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

describe("sound volume store", () => {
  test("defaults to full volume", () => {
    const { volume } = createSoundVolumeStore().getState();
    expect(DEFAULT_SOUND_VOLUME).toBe(1);
    expect(volume).toBe(1);
    expect(stored.size).toBe(0);
  });

  test("restores the saved value", () => {
    stored.set(SOUND_VOLUME_KEY, "0.35");
    expect(createSoundVolumeStore().getState().volume).toBe(0.35);
  });

  test("setVolume clamps to 0..1 and saves the value", () => {
    const store = createSoundVolumeStore();
    store.getState().setVolume(1.8);
    expect(store.getState().volume).toBe(1);
    expect(stored.get(SOUND_VOLUME_KEY)).toBe("1");

    store.getState().setVolume(-0.5);
    expect(store.getState().volume).toBe(0);
    expect(stored.get(SOUND_VOLUME_KEY)).toBe("0");

    store.getState().setVolume(0.4);
    expect(store.getState().volume).toBe(0.4);
    expect(stored.get(SOUND_VOLUME_KEY)).toBe("0.4");
  });

  test("missing, empty and non-numeric values read as full volume", () => {
    for (const raw of [null, "", "loud", "NaN"]) {
      if (raw === null) stored.delete(SOUND_VOLUME_KEY);
      else stored.set(SOUND_VOLUME_KEY, raw);
      expect(createSoundVolumeStore().getState().volume).toBe(1);
    }
  });

  test("storage that throws still applies the choice for this run", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    const store = createSoundVolumeStore();
    expect(store.getState().volume).toBe(1);
    expect(() => store.getState().setVolume(0.25)).not.toThrow();
    expect(store.getState().volume).toBe(0.25);
  });
});
