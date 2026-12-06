import { describe, expect, it } from "vitest";
import { REDUCED_MOTION_QUERY, START_BURST_MS } from "./startTransition";

describe("start timing", () => {
  it("keeps the title burst wait", () => {
    expect(START_BURST_MS).toBe(300);
  });

  it("uses the standard reduced-motion media query", () => {
    expect(REDUCED_MOTION_QUERY).toBe("(prefers-reduced-motion: reduce)");
  });
});
