import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EFFECT_LABELS, FX, LOGO, THEMES, createLogoCanvas, isBehindLayer, paintScene, paintSceneMatched, renderPNG, themeEffects, type LogoCore } from "./logoCore";

interface FakeCtx {
  image: ImageData | null;
  draws: unknown[][];
  smoothing: boolean;
  createImageData(w: number, h: number): ImageData;
  putImageData(image: ImageData): void;
}
let shared: FakeCtx;

beforeEach(() => {
  const ctx = {
    image: null as ImageData | null,
    draws: [] as unknown[][],
    smoothing: true,
    fillStyle: "",
    imageSmoothingEnabled: true,
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) as unknown as ImageData,
    putImageData: (image: ImageData) => {
      ctx.image = image;
    },
    drawImage: (...args: unknown[]) => {
      ctx.draws.push(args);
      ctx.smoothing = ctx.imageSmoothingEnabled;
    },
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    fillRect: () => {},
  };
  shared = ctx as unknown as FakeCtx;
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toBlob: (cb: (blob: unknown) => void) => cb({ arrayBuffer: async () => new ArrayBuffer(0) }),
  };
  vi.stubGlobal("document", { createElement: () => canvas });
});

afterEach(() => vi.unstubAllGlobals());

/** The logo field the presets were tuned on: 206 x 51 art plus 22 x 14 margins. */
function make(opts: Parameters<typeof createLogoCanvas>[0] = {}): LogoCore {
  return createLogoCanvas({ theme: "golden", width: 250, height: 79, ...opts });
}

function drawFor(core: LogoCore, seconds: number, from: number): void {
  for (let t = from; t <= from + seconds * 1000; t += 16) core.draw(t);
}

/** A deterministic Math.random so a frame hash can be compared with a recorded one. */
function seeded(seedValue: number): () => number {
  let s = seedValue >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** FNV-1a over the last frame the core wrote (the same hash the recorded HEAD frames used). */
function frameHash(): number {
  const pixels = new Uint32Array(shared.image!.data.buffer);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < pixels.length; i++) h = Math.imul(h ^ pixels[i], 16777619) >>> 0;
  return h;
}

describe("LogoState defaults", () => {
  it("keeps today's look for existing callers", () => {
    const core = make();
    expect(core.state).toMatchObject({
      bounce: true,
      shine: true,
      particles: true,
      amp: 2,
      speed: 1,
      density: 1,
      pspeed: 1,
      wind: 0,
      layer: "both",
      burstSize: 24,
      clickBurst: true,
      offsetY: 0,
    });
    expect(core.state.off.size).toBe(0);
  });

  it("takes initial values from LogoOptions", () => {
    const core = make({ pspeed: 2, wind: -10, layer: "front", burstSize: 5, clickBurst: false, off: ["ember"], offsetY: 12 });
    expect(core.state.pspeed).toBe(2);
    expect(core.state.wind).toBe(-10);
    expect(core.state.layer).toBe("front");
    expect(core.state.burstSize).toBe(5);
    expect(core.state.clickBurst).toBe(false);
    expect([...core.state.off]).toEqual(["ember"]);
    expect(core.state.offsetY).toBe(12);
  });
});

describe("themeEffects", () => {
  it("lists the golden emitters and matches the core", () => {
    const effects = themeEffects("golden");
    expect(effects).toEqual(["ember", "sparkle", "glint"]);
    expect(effects).toEqual(expect.arrayContaining(["ember", "sparkle", "glint"]));
    expect(make().emitters).toEqual(effects);
  });

  it("labels every golden effect", () => {
    expect(EFFECT_LABELS.ember).toBe("Embers");
    expect(EFFECT_LABELS.sparkle).toBe("Sparkles");
    expect(EFFECT_LABELS.glint).toBe("Glints on the letters");
  });

  it("labels every emitter type of every theme", () => {
    for (const theme of THEMES) {
      for (const emitter of FX[theme].emit) {
        expect(EFFECT_LABELS[emitter.type], `${theme}: ${emitter.type}`).toBeTruthy();
      }
    }
  });
});

describe("particle controls", () => {
  it("off hides an emitter type", () => {
    const core = make();
    core.clear();
    core.state.off.add("ember");
    drawFor(core, 6, 1000);
    expect(core.particles.some((p) => p.type === "ember")).toBe(false);
    expect(core.particles.length).toBeGreaterThan(0);
  });

  it("removeType drops live particles of one type, and clear drops them all", () => {
    const core = make();
    drawFor(core, 3, 1000);
    expect(core.particles.filter((p) => p.type === "ember").length).toBeGreaterThan(0);
    core.removeType("ember");
    expect(core.particles.some((p) => p.type === "ember")).toBe(false);
    core.clear();
    expect(core.particles).toHaveLength(0);
  });

  it("burst() with no count uses state.burstSize", () => {
    const core = make({ particles: false });
    core.clear();
    core.state.burstSize = 7;
    core.burst(125, 40);
    expect(core.particles).toHaveLength(7);
  });

  it("wind moves particles sideways and they wrap at the field edges", () => {
    const core = make({ wind: 120 });
    core.clear();
    core.draw(1000);
    core.draw(1016);
    const before = new Map(core.particles.filter((p) => p.type === "ember").map((p) => [p, p.x]));
    expect(before.size).toBeGreaterThan(0);
    core.draw(1032);
    expect(core.particles.some((p) => before.has(p) && p.x > (before.get(p) ?? 0) + 0.5)).toBe(true);

    const fast = make({ wind: 2000 });
    fast.clear();
    fast.draw(1000);
    let wrapped = false;
    for (let t = 1016; t <= 2016 && !wrapped; t += 16) {
      const xs = new Map(fast.particles.map((p) => [p, p.x]));
      fast.draw(t);
      wrapped = fast.particles.some((p) => p.type === "ember" && xs.has(p) && p.x < (xs.get(p) ?? 0) - 100);
    }
    expect(wrapped).toBe(true);
  });

  it("layer back puts every particle behind the letters, layer front in front", () => {
    expect(isBehindLayer(false, "both")).toBe(true);
    expect(isBehindLayer(true, "both")).toBe(false);
    expect(isBehindLayer(true, "back")).toBe(true);
    expect(isBehindLayer(false, "back")).toBe(true);
    expect(isBehindLayer(false, "front")).toBe(false);
    expect(isBehindLayer(true, "front")).toBe(false);

    const core = make();
    drawFor(core, 2, 1000);
    expect(core.particles.length).toBeGreaterThan(0);
    core.state.layer = "back";
    expect(core.particles.every((p) => isBehindLayer(p.front, core.state.layer))).toBe(true);
    core.state.layer = "front";
    expect(core.particles.every((p) => !isBehindLayer(p.front, core.state.layer))).toBe(true);
  });
});

describe("new particle types", () => {
  it("spawns and draws every kit particle type", () => {
    const types = ["ping", "note", "steam", "packet", "led", "nut", "cube", "cursor", "floppy", "cloud", "plane"];
    for (const type of types) {
      const core = createLogoCanvas({
        theme: LOGO.themes.golden,
        width: 250,
        height: 79,
        fx: { burst: ["#ffffff"], emit: [{ type, rate: 200, colors: ["#ff0000", "#00ff00", "#0000ff"] }] },
      });
      core.draw(0);
      core.draw(100);
      expect(core.particles.some((p) => p.type === type), type).toBe(true);
      expect(() => core.draw(200), type).not.toThrow();
      expect(new Uint32Array(shared.image!.data.buffer).some((v) => v !== 0), type).toBe(true);
    }
  });
});

describe("scene and showLogo", () => {
  it("defaults to no scene and the logo shown", () => {
    const core = make();
    expect(core.state.scene).toBe(false);
    expect(core.state.showLogo).toBe(true);
  });

  it("paints the theme's scene behind the logo", () => {
    const core = make({ scene: true, particles: false, letters: false });
    core.draw(0);
    const pixels = new Uint32Array(shared.image!.data.buffer);
    expect(Array.from(pixels)).toEqual(Array.from(paintScene("golden", core.width, core.height)));
  });

  it("paints the matched scene", () => {
    const core = make({ scene: "matched", particles: false, letters: false });
    core.draw(0);
    const pixels = new Uint32Array(shared.image!.data.buffer);
    expect(Array.from(pixels)).toEqual(Array.from(paintSceneMatched("golden", core.width, core.height)));
  });

  it("showLogo false leaves an empty field when there is no scene", () => {
    const core = make({ particles: false, bounce: false, shine: false, showLogo: false });
    core.draw(0);
    expect(new Uint32Array(shared.image!.data.buffer).every((v) => v === 0)).toBe(true);
  });

  it("unchanged output: the golden word at 250x79 matches the frame recorded before the kit update", () => {
    const random = vi.spyOn(Math, "random").mockImplementation(seeded(12345));
    try {
      const core = make({ particles: false, bounce: false, shine: false, showLogo: true });
      core.draw(0);
      expect(frameHash()).toBe(3279862936);
    } finally {
      random.mockRestore();
    }
  });

  it("unchanged output: the golden word at 320x180 matches the frame recorded before the kit update", () => {
    const random = vi.spyOn(Math, "random").mockImplementation(seeded(12345));
    try {
      const core = make({ particles: false, bounce: false, shine: false, width: 320, height: 180 });
      core.draw(0);
      expect(frameHash()).toBe(1821712890);
    } finally {
      random.mockRestore();
    }
  });

  it("unchanged output: the letterless field matches the frame recorded before the kit update", () => {
    const random = vi.spyOn(Math, "random").mockImplementation(seeded(12345));
    try {
      const core = make({ particles: true, bounce: false, shine: false, letters: false });
      core.draw(0);
      expect(frameHash()).toBe(4288597197);
    } finally {
      random.mockRestore();
    }
  });
});

describe("renderPNG backdrops", () => {
  it("paints the scene into an integer-scaled, unsmoothed export", async () => {
    const result = await renderPNG({ theme: "golden", backdrop: "scene", scale: 8, particles: false });
    expect(result.width).toBe(236 * 8);
    expect(shared.smoothing).toBe(false);
    expect(new Uint32Array(shared.image!.data.buffer).every((v) => v !== 0)).toBe(true);
  });

  it("paints the matched scene", async () => {
    const result = await renderPNG({ theme: "golden", backdrop: "matched", scale: 8, particles: false });
    expect(result.width).toBe(236 * 8);
    expect(shared.smoothing).toBe(false);
    expect(new Uint32Array(shared.image!.data.buffer).every((v) => v !== 0)).toBe(true);
  });
});
