import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logoMarkFit, logoMarkURL } from "./logoMark";

// The single "A" art, from logoCore's LOGO.solo.
const GW = 38;
const GH = 43;

let renders: { width: number; height: number }[] = [];

const ctx = {
  fillStyle: "" as unknown,
  imageSmoothingEnabled: true,
  createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  putImageData: () => {},
  createLinearGradient: () => ({ addColorStop: () => {} }),
  createRadialGradient: () => ({ addColorStop: () => {} }),
  fillRect: () => {},
  drawImage: () => {},
};

function fakeCanvas() {
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toDataURL: () => {
      renders.push({ width: canvas.width, height: canvas.height });
      return `data:image/png;base64,${renders.length}`;
    },
  };
  return canvas;
}

beforeEach(() => {
  renders = [];
  vi.stubGlobal("document", { createElement: () => fakeCanvas() });
  vi.stubGlobal("window", { devicePixelRatio: 1 });
});

afterEach(() => vi.unstubAllGlobals());

describe("logoMarkFit", () => {
  it("fits the A at a whole-pixel scale with padding", () => {
    expect(logoMarkFit(200, 200, 1)).toEqual({ width: 200, height: 200, scale: 4, x: 24, y: 14, smooth: false });
    expect(logoMarkFit(100, 100, 1)).toEqual({ width: 100, height: 100, scale: 2, x: 12, y: 7, smooth: false });
    expect(logoMarkFit(44, 44, 2)).toEqual({ width: 88, height: 88, scale: 1, x: 25, y: 23, smooth: false });
  });

  it("shrinks smoothly only when a whole-pixel scale cannot fit", () => {
    const tiny = logoMarkFit(32, 32, 1);
    expect(tiny.smooth).toBe(true);
    expect(tiny.scale).toBeCloseTo((32 - 2 * 2) / GH);   // pad = round(32 * 0.06) = 2
    expect(tiny.scale).toBeLessThan(1);
  });

  it("keeps the mark inside the padded box", () => {
    for (const [w, h, dpr] of [[200, 200, 1], [88, 88, 2], [64, 40, 1.25], [32, 32, 1]]) {
      const fit = logoMarkFit(w, h, dpr);
      expect(fit.x).toBeGreaterThanOrEqual(0);
      expect(fit.y).toBeGreaterThanOrEqual(0);
      expect(fit.x + GW * fit.scale).toBeLessThanOrEqual(fit.width + 1);
      expect(fit.y + GH * fit.scale).toBeLessThanOrEqual(fit.height + 1);
    }
  });
});

describe("logoMarkURL", () => {
  it("renders once per resolved theme, size and dpr", () => {
    const unknown = logoMarkURL("bogus", 100, 100);
    const golden = logoMarkURL("golden", 100, 100);
    expect(golden).toBe(unknown);          // the cache key uses the resolved theme
    expect(renders).toHaveLength(1);
    logoMarkURL("golden", 100, 100);       // same key: no new render
    expect(renders).toHaveLength(1);
    logoMarkURL("golden", 120, 100);       // new size
    expect(renders).toHaveLength(2);
    vi.stubGlobal("window", { devicePixelRatio: 2 });
    logoMarkURL("golden", 100, 100);       // new dpr
    expect(renders).toHaveLength(3);
    expect(renders[2]).toEqual({ width: 200, height: 200 });
  });
});
