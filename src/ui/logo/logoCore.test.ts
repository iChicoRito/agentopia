import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EFFECT_LABELS, createLogoCanvas, isBehindLayer, themeEffects, type LogoCore } from "./logoCore";

beforeEach(() => {
  const ctx = {
    image: null as ImageData | null,
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) as unknown as ImageData,
    putImageData: (image: ImageData) => {
      ctx.image = image;
    },
  };
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});

afterEach(() => vi.unstubAllGlobals());

/** The logo field the presets were tuned on: 206 x 51 art plus 22 x 14 margins. */
function make(opts: Parameters<typeof createLogoCanvas>[0] = {}): LogoCore {
  return createLogoCanvas({ theme: "golden", width: 250, height: 79, ...opts });
}

function drawFor(core: LogoCore, seconds: number, from: number): void {
  for (let t = from; t <= from + seconds * 1000; t += 16) core.draw(t);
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
