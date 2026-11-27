import { describe, expect, it } from "vitest";
import { spreadPlates } from "./plates";

describe("name tags never overlap", () => {
  it("two tags at almost the same spot: the lower keeps its place, the other moves above it", () => {
    const ys = spreadPlates([{ x: 100, y: 50, w: 60, h: 14 }, { x: 110, y: 46, w: 60, h: 14 }]);
    expect(ys[0]).toBe(50);
    expect(ys[1]).toBe(50 - 14 - 1);
  });

  it("tags far apart stay where they are; a column of three stacks up", () => {
    expect(spreadPlates([{ x: 0, y: 50, w: 60, h: 14 }, { x: 200, y: 50, w: 60, h: 14 }])).toEqual([50, 50]);
    const ys = spreadPlates([{ x: 0, y: 50, w: 60, h: 14 }, { x: 5, y: 49, w: 60, h: 14 }, { x: 10, y: 48, w: 60, h: 14 }]);
    const sorted = [...ys].sort((a, b) => b - a);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i - 1] - sorted[i]).toBeGreaterThanOrEqual(15);
  });
});
