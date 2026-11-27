import { describe, expect, test } from "vitest";
import { resized } from "./ResizeHandle";

describe("panel resize", () => {
  test("dragging away from the panel grows it, toward it shrinks it", () => {
    expect(resized(300, 40, "right", 200, 600)).toBe(340);
    expect(resized(300, 40, "left", 200, 600)).toBe(260);
    expect(resized(200, -50, "top", 100, 500)).toBe(250);
  });

  test("the size stays between min and max", () => {
    expect(resized(300, -500, "right", 200, 600)).toBe(200);
    expect(resized(300, 900, "right", 200, 600)).toBe(600);
  });
});
