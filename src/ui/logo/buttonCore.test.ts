import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createButtonCanvas } from "./buttonCore";
import { THEMES } from "./logoCore";

/** The 2D context calls the button painter makes; putImageData keeps the frame so a test can count painted pixels. */
let context: {
  image: ImageData | null;
  createImageData(w: number, h: number): ImageData;
  putImageData(image: ImageData): void;
};

function fakeCanvas() {
  return {
    width: 0,
    height: 0,
    getContext: () => context,
  } as unknown as HTMLCanvasElement;
}

beforeEach(() => {
  const ctx = {
    image: null as ImageData | null,
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) as unknown as ImageData,
    putImageData: (image: ImageData) => {
      ctx.image = image;
    },
  };
  context = ctx;
  vi.stubGlobal("document", { createElement: () => fakeCanvas() });
});

afterEach(() => vi.unstubAllGlobals());

/** Painted pixels in the last frame the button drew. */
function painted(): number {
  if (!context.image) return 0;
  let n = 0;
  for (const px of new Uint32Array(context.image.data.buffer)) if (px !== 0) n++;
  return n;
}

describe("createButtonCanvas", () => {
  it("lays out a positive, canvas-sized button for golden and a cloud-shaped theme", () => {
    const golden = createButtonCanvas({ theme: "golden", canvas: fakeCanvas() });
    expect(golden.width).toBeGreaterThan(0);
    expect(golden.height).toBeGreaterThan(0);
    expect(golden.canvas.width).toBe(golden.width);
    expect(golden.canvas.height).toBe(golden.height);

    const rainy = createButtonCanvas({ theme: "rainy", canvas: fakeCanvas() });
    expect(rainy.width).toBe(golden.width);
    expect(rainy.height).toBe(golden.height + 5);   // the cloud shape adds its bumps above the face
  });

  it("draws idle, hover and pressed frames", () => {
    const button = createButtonCanvas({ theme: "golden", canvas: fakeCanvas() });
    button.draw(0);
    expect(painted()).toBeGreaterThan(0);

    button.state.hover = true;
    button.draw(1000);
    expect(painted()).toBeGreaterThan(0);

    button.state.pressed = true;
    button.draw(2000);
    expect(painted()).toBeGreaterThan(0);
  });

  it("changes size when the label changes, and redraws", () => {
    const button = createButtonCanvas({ theme: "golden", canvas: fakeCanvas() });
    const startWidth = button.width;
    button.setLabel("GO");
    expect(button.width).toBeLessThan(startWidth);
    expect(button.canvas.width).toBe(button.width);
    expect(painted()).toBeGreaterThan(0);
  });

  it("changes size when the theme changes, and falls back for an unknown theme", () => {
    const button = createButtonCanvas({ theme: "golden", canvas: fakeCanvas() });
    const goldenHeight = button.height;
    button.setTheme("rainy");
    expect(button.height).toBe(goldenHeight + 5);
    expect(painted()).toBeGreaterThan(0);

    button.setTheme("bogus");
    expect(button.height).toBe(goldenHeight);
  });
});

describe("kit options", () => {
  it("keeps today's look by default", () => {
    const button = createButtonCanvas({ theme: "golden", canvas: fakeCanvas() });
    expect(button.state.animate).toBe(true);
    expect(button.face()).toEqual({ x: 12, y: 11, w: expect.any(Number), h: expect.any(Number) });
  });

  it("builds all 65 themes", () => {
    for (const theme of THEMES) {
      const button = createButtonCanvas({ theme, canvas: fakeCanvas() });
      expect(button.width, theme).toBeGreaterThan(0);
      button.draw(0);
      expect(painted(), theme).toBeGreaterThan(0);
    }
  });

  it("the badge widens the clickable area and draws", () => {
    const button = createButtonCanvas({ theme: "golden", canvas: fakeCanvas(), badge: true });
    expect(button.face().x).toBe(4);
    button.draw(0);
    expect(painted()).toBeGreaterThan(0);
  });

  it("the icon prefixes '> ' and setIcon removes it", () => {
    const plain = createButtonCanvas({ theme: "golden", canvas: fakeCanvas() });
    const button = createButtonCanvas({ theme: "golden", canvas: fakeCanvas(), icon: true });
    expect(button.width).toBeGreaterThan(plain.width);
    button.setIcon(false);
    expect(button.width).toBe(plain.width);
  });
});
