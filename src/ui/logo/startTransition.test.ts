import { describe, expect, it } from "vitest";
import { LOGO_THEMES } from "./logoCore";
import {
  CELL_CSS_PX,
  MAX_RENDER_SCALE,
  SHUTTER,
  SHUTTER_TOTAL_MS,
  START_BURST_MS,
  cellSize,
  closeProgress,
  coveredAt,
  gridSize,
  hash01,
  isDone,
  openProgress,
  rankAt,
  revealedAt,
  renderScale,
  themeSeed,
  transitionPalette,
} from "./startTransition";

const PATTERNS = ["default", "grid", "scan", "glitch"] as const;

describe("start transition timing", () => {
  it("stays within the 800 ms budget including the existing burst", () => {
    expect(START_BURST_MS).toBe(300);
    expect(SHUTTER_TOTAL_MS).toBe(SHUTTER.close + SHUTTER.hold + SHUTTER.open + SHUTTER.tail);
    expect(SHUTTER_TOTAL_MS).toBe(500);
    expect(START_BURST_MS + SHUTTER_TOTAL_MS).toBeLessThanOrEqual(800);
    for (const ms of Object.values(SHUTTER)) expect(ms).toBeGreaterThan(0);
  });

  it("clamps close and open progress to their phases", () => {
    expect(closeProgress(-10)).toBe(0);
    expect(closeProgress(SHUTTER.close / 2)).toBeCloseTo(0.5);
    expect(closeProgress(SHUTTER.close)).toBe(1);

    const openStart = SHUTTER.close + SHUTTER.hold;
    expect(openProgress(openStart - 1)).toBe(0);
    expect(openProgress(openStart + SHUTTER.open / 2)).toBeCloseTo(0.5);
    expect(openProgress(openStart + SHUTTER.open)).toBe(1);

    expect(isDone(SHUTTER_TOTAL_MS - 1)).toBe(false);
    expect(isDone(SHUTTER_TOTAL_MS)).toBe(true);
  });

  it("covers at the end of close and reveals at the end of open", () => {
    for (const rank of [0, 0.25, 0.5, 1]) {
      expect(coveredAt(rank, 0)).toBe(rank === 1);
      expect(coveredAt(rank, 1)).toBe(true);
      expect(revealedAt(rank, 0)).toBe(rank === 0);
      expect(revealedAt(rank, 1)).toBe(true);
    }
  });
});

describe("start transition geometry", () => {
  it("snaps cells to whole device pixels and keeps the grid bounded", () => {
    expect(CELL_CSS_PX).toBe(10);
    for (const dpr of [0.5, 1, 1.25, 1.5, 2, 3]) {
      const cell = cellSize(dpr);
      expect(Number.isInteger(cell)).toBe(true);
      expect(cell).toBeGreaterThanOrEqual(1);
      expect(cell).toBe(Math.max(1, Math.round(CELL_CSS_PX * renderScale(dpr))));
    }
    expect(renderScale(0.5)).toBe(1);
    expect(renderScale(3)).toBe(MAX_RENDER_SCALE);

    const g = gridSize(1921, 1081, 20);
    expect(g.cell).toBe(20);
    expect(g.cols * g.cell).toBeGreaterThanOrEqual(1921);
    expect(g.rows * g.cell).toBeGreaterThanOrEqual(1081);
    expect(gridSize(0, 0, 10)).toMatchObject({ cols: 1, rows: 1 });
  });

  it("ranks cells deterministically inside 0..1 for every pattern", () => {
    const seed = themeSeed("valentine");
    expect(hash01(seed)).toBe(hash01(seed));
    expect(hash01(seed)).toBeGreaterThanOrEqual(0);
    expect(hash01(seed)).toBeLessThan(1);

    for (const pattern of PATTERNS) {
      const vals: number[] = [];
      for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 16; col++) {
          const rank = rankAt(col, row, 16, 9, pattern, seed);
          expect(rank).toBeGreaterThanOrEqual(0);
          expect(rank).toBeLessThanOrEqual(1);
          vals.push(rank);
        }
      }
      expect(rankAt(7, 4, 16, 9, pattern, seed)).toBe(vals[4 * 16 + 7]);
      expect(Math.min(...vals)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...vals)).toBeLessThanOrEqual(1);
      expect(Math.max(...vals) - Math.min(...vals)).toBeGreaterThan(0.5);
    }
  });

  it("sends the default wave from the centre, scan from the middle row and grid from the corner", () => {
    const seed = 1234;
    expect(rankAt(7, 4, 16, 9, "default", seed)).toBeLessThan(rankAt(0, 0, 16, 9, "default", seed));
    expect(rankAt(0, 0, 16, 9, "grid", seed)).toBe(0);
    expect(rankAt(15, 8, 16, 9, "grid", seed)).toBe(1);
    expect(rankAt(3, 4, 16, 9, "scan", seed)).toBe(0);
    expect(rankAt(3, 0, 16, 9, "scan", seed)).toBe(1);
  });
});

describe("start transition palette", () => {
  it("gives every theme a pattern and valid accent colours, with a fallback", () => {
    for (const { id } of LOGO_THEMES) {
      const pal = transitionPalette(id);
      expect(PATTERNS).toContain(pal.pattern);
      expect(pal.burst.length).toBeGreaterThan(0);
      for (const color of [pal.top, pal.bottom, pal.glow, ...pal.burst]) {
        expect(color).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
    expect(transitionPalette("not-a-theme").id).toBe(LOGO_THEMES[0].id);
    expect(transitionPalette("blueprint").pattern).toBe("grid");
    expect(transitionPalette("arcade").pattern).toBe("scan");
    expect(transitionPalette("glitch").pattern).toBe("glitch");
  });
});
