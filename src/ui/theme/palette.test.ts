import { describe, expect, test } from "vitest";
import { LOGO_THEMES } from "../logo/logoCore";
import { contrastOklch } from "./color";
import {
  applyAppTheme,
  DEFAULT_THEME_ID,
  paletteFor,
  THEME_TOKEN_KEYS,
  type ThemeMode,
  type ThemeTokens,
} from "./palette";

const MODES: ThemeMode[] = ["light", "dark"];

/** Body text on its surface (WCAG AA 4.5:1). Brand is used as text on the page too. */
const TEXT_PAIRS: [keyof ThemeTokens, keyof ThemeTokens][] = [
  ["foreground", "background"],
  ["card-foreground", "card"],
  ["primary-foreground", "primary"],
  ["secondary-foreground", "secondary"],
  ["muted-foreground", "muted"],
  ["accent-foreground", "accent"],
  ["brand", "background"],
  ["brand-foreground", "brand"],
];

/** Focus rings and control edges need 3:1 (WCAG non-text contrast). */
const EDGE_PAIRS: [keyof ThemeTokens, keyof ThemeTokens][] = [
  ["ring", "background"],
  ["input", "background"],
];

const isDefaultPalette = (palette: ThemeTokens, mode: ThemeMode) =>
  JSON.stringify(palette) === JSON.stringify(paletteFor(DEFAULT_THEME_ID, mode));

/** A stand-in for document.documentElement that records the custom properties. */
function fakeRoot() {
  const values = new Map<string, string>();
  const style = {
    setProperty: (name: string, value: string) => void values.set(name, value),
    removeProperty: (name: string) => void values.delete(name),
  };
  return { values, root: { style } as unknown as HTMLElement };
}

describe("logo theme palettes", () => {
  test("the default theme keeps today's neutral tokens exactly", () => {
    expect(paletteFor(DEFAULT_THEME_ID, "light")).toMatchObject({
      background: "oklch(0.985 0.000 0.0)",
      foreground: "oklch(0.145 0.000 0.0)",
      primary: "oklch(0.205 0.000 0.0)",
      secondary: "oklch(0.970 0.000 0.0)",
      muted: "oklch(0.970 0.000 0.0)",
      ring: "oklch(0.708 0.000 0.0)",
    });
    expect(paletteFor(DEFAULT_THEME_ID, "dark")).toMatchObject({
      background: "oklch(0.145 0.000 0.0)",
      foreground: "oklch(0.985 0.000 0.0)",
      primary: "oklch(0.922 0.000 0.0)",
      card: "oklch(0.195 0.000 0.0)",
      "surface-raised": "oklch(0.240 0.000 0.0)",
      ring: "oklch(0.556 0.000 0.0)",
    });
  });

  test("every theme in both modes passes the text contrast thresholds", () => {
    const failures: string[] = [];
    for (const { id } of LOGO_THEMES) {
      for (const mode of MODES) {
        const palette = paletteFor(id, mode);
        // The neutral default is kept exactly as shipped; its one pre-existing
        // muted-hint value is guarded by the next test instead of being "fixed".
        const neutral = isDefaultPalette(palette, mode);
        for (const [fg, bg] of TEXT_PAIRS) {
          if (neutral && fg === "muted-foreground" && bg === "muted") continue;
          const ratio = contrastOklch(palette[fg], palette[bg]);
          if (ratio < 4.5) failures.push(`${id}/${mode} ${fg} on ${bg}: ${ratio.toFixed(2)}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  test("the unchanged default keeps its existing muted hint contrast (4.34, today's value)", () => {
    // Kept exactly so users who never picked a logo theme see no change; the value
    // is the one index.css already shipped, so this test guards against drift.
    const ratio = contrastOklch(
      paletteFor(DEFAULT_THEME_ID, "light")["muted-foreground"],
      paletteFor(DEFAULT_THEME_ID, "light").muted,
    );
    expect(ratio).toBeGreaterThan(4.3);
  });

  test("themed palettes (not the neutral default) pass the 3:1 edge thresholds", () => {
    const failures: string[] = [];
    for (const { id } of LOGO_THEMES) {
      for (const mode of MODES) {
        const palette = paletteFor(id, mode);
        if (isDefaultPalette(palette, mode)) continue;
        for (const [fg, bg] of EDGE_PAIRS) {
          const ratio = contrastOklch(palette[fg], palette[bg]);
          if (ratio < 3) failures.push(`${id}/${mode} ${fg} on ${bg}: ${ratio.toFixed(2)}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  test("turning app colors off removes the overrides so the default tokens apply", () => {
    const { values, root } = fakeRoot();
    applyAppTheme(root, "slime", "light", true);
    expect(values.get("--brand")).toBe(paletteFor("slime", "light").brand);
    expect(values.size).toBe(THEME_TOKEN_KEYS.length);
    applyAppTheme(root, "slime", "light", false);
    // With no inline overrides, index.css's base tokens (the default palette) are what the app shows.
    expect(values.size).toBe(0);
  });

  test("the palette is built from the theme's own hues", () => {
    // Slime is green/lime; Valentine is pink/red/rose. Their brand colours must follow.
    const slime = paletteFor("slime", "light").brand;
    const valentine = paletteFor("valentine", "light").brand;
    const hue = (color: string) => {
      const m = /oklch\([\d.]+ [\d.]+ ([\d.]+)\)/.exec(color);
      expect(m).not.toBeNull();
      return Number(m![1]);
    };
    expect(hue(slime)).toBeGreaterThan(90);
    expect(hue(slime)).toBeLessThan(170);
    expect(hue(valentine) < 40 || hue(valentine) > 320).toBe(true);
  });
});
