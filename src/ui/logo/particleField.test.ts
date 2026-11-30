import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createParticleField, fieldParticles } from "./particleField";

// The logo canvas the presets were tuned on: 206 x 51 art plus 22 x 14 margins = 250 x 79.
const AREA = 250 * 79;

describe("fieldParticles", () => {
  it("keeps the logo canvas unchanged", () => {
    expect(fieldParticles(250, 79)).toEqual({ density: 1, maxParticles: 400 });
  });

  it("never scales a small field down", () => {
    expect(fieldParticles(120, 40)).toEqual({ density: 1, maxParticles: 400 });
  });

  it("scales density and the cap by area", () => {
    const field = fieldParticles(375, 225);
    const scale = (375 * 225) / AREA;
    expect(field.density).toBe(scale);
    expect(field.maxParticles).toBe(Math.round(400 * scale));
  });

  it("caps both at the same factor", () => {
    expect(fieldParticles(750, 450)).toEqual({ density: 8, maxParticles: 3200 });
    expect(fieldParticles(4000, 3000)).toEqual({ density: 8, maxParticles: 3200 });
  });
});

/** The 2D context calls the logo painter makes; putImageData keeps the frame so a test can count painted pixels. */
let context: { image: ImageData | null; createImageData(w: number, h: number): ImageData; putImageData(image: ImageData): void };

beforeEach(() => {
  const ctx = {
    image: null as ImageData | null,
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) as unknown as ImageData,
    putImageData: (image: ImageData) => {
      ctx.image = image;
    },
  };
  context = ctx;
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});

afterEach(() => vi.unstubAllGlobals());

/** Painted pixels in the last frame the field drew. */
function painted(): number {
  if (!context.image) return 0;
  let n = 0;
  for (const px of new Uint32Array(context.image.data.buffer)) if (px !== 0) n++;
  return n;
}

function drawFor(field: ReturnType<typeof createParticleField>, seconds: number, from: number): number {
  for (let t = from; t <= from + seconds * 1000; t += 16) field.draw(t);
  return painted();
}

describe("ParticleField amount", () => {
  it("changes the ambient particles live, and a click still bursts at 0", () => {
    const field = createParticleField({ theme: "golden", width: 250, height: 79 });
    field.setAmount(0);
    expect(drawFor(field, 40, 0), "0 emits no ambient particles").toBe(0);
    field.burst(125, 40);
    expect(drawFor(field, 0.2, 41_000), "a burst still works at 0").toBeGreaterThan(0);
    expect(drawFor(field, 40, 42_000), "the burst clears").toBe(0);
    field.setAmount(2);
    expect(drawFor(field, 1, 90_000), "200% emits again").toBeGreaterThan(0);
  });
});
