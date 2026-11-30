import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_ICON_SIZE, appIconFit, renderAppIconPNG } from "./appIcon";

interface DrawCall {
  args: unknown[];
  smoothing: boolean;
}

let draws: DrawCall[] = [];
let encoded: { width: number; height: number; type?: string }[] = [];

function gradient() {
  return { addColorStop: () => {} };
}

function fakeCanvas() {
  const ctx = {
    fillStyle: "" as unknown,
    imageSmoothingEnabled: true,
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    fillRect: () => {},
    drawImage: (...args: unknown[]) => draws.push({ args, smoothing: ctx.imageSmoothingEnabled }),
    beginPath: () => {},
    moveTo: () => {},
    arcTo: () => {},
    closePath: () => {},
    clip: () => {},
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toBlob: (cb: (blob: unknown) => void, type?: string) => {
      encoded.push({ width: canvas.width, height: canvas.height, type });
      cb({ arrayBuffer: async () => new ArrayBuffer(4) });
    },
  };
  return canvas;
}

beforeEach(() => {
  draws = [];
  encoded = [];
  vi.stubGlobal("document", { createElement: () => fakeCanvas() });
});

afterEach(() => vi.unstubAllGlobals());

describe("appIconFit", () => {
  it("gives the 256 px icon a whole-pixel 4x glyph with a 46 px radius", () => {
    expect(appIconFit(APP_ICON_SIZE)).toEqual({ size: 256, scale: 4, x: 52, y: 42, radius: 46 });
  });
});

describe("renderAppIconPNG", () => {
  it("encodes a 256 px PNG with the glyph at 4x on the rounded gradient", async () => {
    const bytes = await renderAppIconPNG("golden");
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes).toHaveLength(4);
    expect(encoded).toEqual([{ width: 256, height: 256, type: "image/png" }]);
    const glyph = draws.find((d) => d.args.length === 9);
    expect(glyph?.args.slice(1)).toEqual([4, 4, 38, 43, 52, 42, 152, 172]);
    expect(glyph?.smoothing).toBe(false);
  });

  it("downscales the 256 px icon smoothly for the 32 px preview", async () => {
    await renderAppIconPNG("winter", 32);
    expect(encoded).toEqual([{ width: 32, height: 32, type: "image/png" }]);
    const small = draws.find((d) => d.args.length === 5);
    expect(small?.args.slice(1)).toEqual([0, 0, 32, 32]);
    expect(small?.smoothing).toBe(true);
  });

  it("renders once per resolved theme and size", async () => {
    await renderAppIconPNG("golden", 120);
    await renderAppIconPNG("bogus", 120);
    await renderAppIconPNG("golden", 120);
    expect(encoded).toHaveLength(1);
  });
});
