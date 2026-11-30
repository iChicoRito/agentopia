import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { LOGO_THEMES } from "../ui/logo/AgentopiaLogo";
import { createLogoThemeStore, LOGO_THEME_KEY } from "./logoTheme";

const DEFAULT = LOGO_THEMES[0].id;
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

describe("logo theme store", () => {
  test("defaults to the first logo theme", () => {
    expect(createLogoThemeStore().getState().theme).toBe(DEFAULT);
  });

  test("setTheme applies the theme and saves it to localStorage", () => {
    const store = createLogoThemeStore();
    const picked = LOGO_THEMES[1].id;
    store.getState().setTheme(picked);
    expect(store.getState().theme).toBe(picked);
    expect(stored.get(LOGO_THEME_KEY)).toBe(picked);
  });

  test("a saved theme is restored", () => {
    stored.set(LOGO_THEME_KEY, LOGO_THEMES[2].id);
    expect(createLogoThemeStore().getState().theme).toBe(LOGO_THEMES[2].id);
  });

  test("an unknown saved id falls back to the default", () => {
    stored.set(LOGO_THEME_KEY, "not-a-theme");
    expect(createLogoThemeStore().getState().theme).toBe(DEFAULT);
  });

  test("storage that throws falls back to the default and still applies the choice", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    const store = createLogoThemeStore();
    expect(store.getState().theme).toBe(DEFAULT);
    store.getState().setTheme(LOGO_THEMES[1].id);
    expect(store.getState().theme).toBe(LOGO_THEMES[1].id);
  });
});
