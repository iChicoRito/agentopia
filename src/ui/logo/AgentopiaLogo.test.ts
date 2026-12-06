import { describe, expect, it } from "vitest";
import { LOGO_THEMES as PUBLIC_THEMES } from "./AgentopiaLogo";
import { BACKGROUNDS, backgroundCSS, edgeFade, FX, LOGO, LOGO_THEMES, THEMES, logoSize, resolveLogoTheme } from "./logoCore";

describe("LOGO_THEMES", () => {
  it("lists all 65 themes in source order with their labels", () => {
    expect(LOGO_THEMES).toEqual([
      { id: "golden", label: "Golden" },
      { id: "summer", label: "Summer beach" },
      { id: "winter", label: "Winter" },
      { id: "halloween", label: "Halloween" },
      { id: "galaxy", label: "Galaxy" },
      { id: "christmas", label: "Christmas" },
      { id: "sakura", label: "Sakura" },
      { id: "ocean", label: "Ocean" },
      { id: "autumn", label: "Autumn" },
      { id: "neon", label: "Neon" },
      { id: "desert", label: "Desert" },
      { id: "candy", label: "Candy" },
      { id: "jungle", label: "Rainforest jungle" },
      { id: "volcano", label: "Volcano lava" },
      { id: "aurora", label: "Arctic aurora" },
      { id: "valentine", label: "Valentine" },
      { id: "lunar", label: "Lunar New Year" },
      { id: "easter", label: "Easter pastel" },
      { id: "newyear", label: "New Year fireworks" },
      { id: "forest", label: "Enchanted forest" },
      { id: "matrix", label: "Matrix" },
      { id: "ice", label: "Ice crystal" },
      { id: "slime", label: "Toxic slime" },
      { id: "vaporwave", label: "Vaporwave" },
      { id: "coral", label: "Coral reef" },
      { id: "starry", label: "Starry night" },
      { id: "rainy", label: "Rainy day" },
      { id: "sunflower", label: "Sunflower field" },
      { id: "chocolate", label: "Chocolate caramel" },
      { id: "tropical", label: "Tropical fruit" },
      { id: "gameboy", label: "Gameboy classic" },
      { id: "pirate", label: "Pirate treasure" },
      { id: "noir", label: "Monochrome noir" },
      { id: "rainbow", label: "Rainbow pride" },
      { id: "tokyo", label: "Neon Tokyo" },
      { id: "egypt", label: "Egyptian gold" },
      { id: "abyss", label: "Underwater abyss" },
      { id: "sunrise", label: "Mountain sunrise" },
      { id: "fire", label: "Fire blaze" },
      { id: "storm", label: "Electric storm" },
      { id: "stone", label: "Earth & stone" },
      { id: "blackhole", label: "Black hole" },
      { id: "strawberry", label: "Kawaii strawberry" },
      { id: "lemonade", label: "Lemonade summer" },
      { id: "rosegold", label: "Rose gold luxe" },
      { id: "emerald", label: "Emerald royalty" },
      { id: "holo", label: "Holographic" },
      { id: "glitch", label: "Glitch" },
      { id: "blueprint", label: "Blueprint" },
      { id: "arcade", label: "Arcade CRT" },
      { id: "corporate", label: "Corporate HQ" },
      { id: "loft", label: "Startup loft" },
      { id: "nightshift", label: "Night shift" },
      { id: "cowork", label: "Cozy coworking" },
      { id: "command", label: "Agent command center" },
      { id: "servers", label: "Server room" },
      { id: "circuit", label: "Circuit board" },
      { id: "robots", label: "Robot workforce" },
      { id: "diorama", label: "Isometric diorama" },
      { id: "retro90s", label: "Retro 90s office" },
      { id: "kanban", label: "Sticky-note board" },
      { id: "skycampus", label: "Sky campus" },
      { id: "hq", label: "Agentopia HQ" },
      { id: "library", label: "Library nook" },
      { id: "lounge", label: "Teal lounge" },
    ]);
    expect(THEMES).toEqual(LOGO_THEMES.map((t) => t.id));
  });

  it("is exported from AgentopiaLogo.tsx for the shared contract", () => {
    expect(PUBLIC_THEMES).toEqual(LOGO_THEMES);
  });

  it("has one palette of 37 colours per theme", () => {
    for (const { id } of LOGO_THEMES) {
      expect(LOGO.themes[id]).toHaveLength(37);
    }
  });
});

describe("theme wiring", () => {
  it("wires all 65 themes through palette, FX, background and label", () => {
    expect(THEMES).toHaveLength(65);
    for (const id of THEMES) {
      expect(LOGO.themes[id], id).toHaveLength(37);
      expect(FX[id], id).toBeDefined();
      expect(BACKGROUNDS[id], id).toBeDefined();
      expect(LOGO_THEMES.find((t) => t.id === id)?.label, id).toBeTruthy();
    }
  });
});

describe("FX", () => {
  it("has a particle preset for every theme", () => {
    for (const id of THEMES) {
      expect(FX[id]).toBeDefined();
      expect(FX[id].burst.length).toBeGreaterThan(0);
      expect(FX[id].emit.length).toBeGreaterThan(0);
    }
  });
});

describe("backgroundCSS", () => {
  it("returns a gradient string for every theme", () => {
    for (const id of THEMES) {
      const css = backgroundCSS(id);
      expect(css).toContain("radial-gradient");
      expect(css).toContain("linear-gradient");
    }
  });
});

describe("edgeFade", () => {
  it("keeps each fade inside the particle margin", () => {
    const fade = edgeFade(22, 14, 250, 79);
    expect(fade.xPercent).toBeLessThanOrEqual((22 / 250) * 100);
    expect(fade.yPercent).toBeLessThanOrEqual((14 / 79) * 100);
    expect(fade.mask).toContain("linear-gradient(to right");
    expect(fade.mask).toContain("linear-gradient(to bottom");
    expect(fade.mask).toContain(`${fade.xPercent}%`);
    expect(fade.mask).toContain(`${fade.yPercent}%`);
  });
});

describe("resolveLogoTheme", () => {
  it("keeps a known theme id", () => {
    expect(resolveLogoTheme("neon")).toBe("neon");
  });

  it("falls back to the first theme for an unknown id", () => {
    expect(resolveLogoTheme("bogus")).toBe(LOGO_THEMES[0].id);
    expect(LOGO_THEMES[0].id).toBe("golden");
  });
});

describe("logoSize", () => {
  // Default core canvas: 206 x 51 art plus 22 x 14 margins for particles = 250 x 79.
  const W = 250;
  const H = 79;

  it("uses whole-number device-pixel scales when they fit", () => {
    expect(logoSize(1000, 1, W, H, { maxCssWidth: 500 })).toEqual({ cssWidth: 500, cssHeight: 158, crisp: true });
    expect(logoSize(300, 1, W, H)).toEqual({ cssWidth: 250, cssHeight: 79, crisp: true });
    expect(logoSize(300, 2, W, H)).toEqual({ cssWidth: 250, cssHeight: 79, crisp: true });
    expect(logoSize(750, 1.5, W, H, { maxCssWidth: 500 })).toEqual({ cssWidth: 500, cssHeight: 158, crisp: true });
  });

  it("fills the width with smooth scaling when 1x does not fit", () => {
    const small = logoSize(150, 1, W, H);
    expect(small.crisp).toBe(false);
    expect(small.cssWidth).toBe(150);
    expect(small.cssHeight).toBeCloseTo((150 * H) / W);
  });

  it("fills the rail row width, pixelated only from 2x device scale", () => {
    expect(logoSize(140, 1, W, H, { fill: true })).toEqual({ cssWidth: 140, cssHeight: (140 * H) / W, crisp: false });
    expect(logoSize(230, 1.25, W, H, { fill: true })).toEqual({ cssWidth: 230, cssHeight: (230 * H) / W, crisp: false });
    expect(logoSize(230, 2, W, H, { fill: true })).toEqual({ cssWidth: 230, cssHeight: (230 * H) / W, crisp: false });
    expect(logoSize(250, 2, W, H, { fill: true })).toEqual({ cssWidth: 250, cssHeight: (250 * H) / W, crisp: true });
    expect(logoSize(300, 2, W, H, { fill: true })).toEqual({ cssWidth: 300, cssHeight: (300 * H) / W, crisp: true });
  });
});
