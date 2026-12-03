import { useLayoutEffect, useRef } from "react";
import { onWindowVisible } from "../../ipc/backend";
import { paintBackground } from "./logoCore";
import {
  CELL_CSS_PX,
  REDUCED_MOTION_QUERY,
  SHUTTER,
  SHUTTER_TOTAL_MS,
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

interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
  /** 0 is first, 1 is last in the wave. */
  rank: number;
}

interface Spark {
  x: number;
  y: number;
  w: number;
  h: number;
}

const REDUCED = REDUCED_MOTION_QUERY;

/**
 * The START shutter: theme-coloured pixel tiles close over the title, the title unmounts while
 * the screen is fully covered, then the same tiles open from the START point onto Home.
 * It owns one RAF and one safety timeout; a resize, a hide or a dead canvas finishes it at once.
 */
export function StartShutter({ theme, onCovered, onDone }: { theme: string; onCovered: () => void; onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // App passes fresh callbacks each render; keep them out of the effect's dependencies.
  const callbacks = useRef({ onCovered, onDone });
  callbacks.current = { onCovered, onDone };

  useLayoutEffect(() => {
    let disposed = false;
    let done = false;
    let covered = false;
    let raf = 0;
    let timer = 0;

    const callCovered = () => {
      if (covered) return;
      covered = true;
      callbacks.current.onCovered();
    };

    const finish = () => {
      if (done || disposed) return;
      done = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (timer) {
        clearTimeout(timer);
        timer = 0;
      }
      callCovered();
      callbacks.current.onDone();
    };

    const cleanup = () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (timer) clearTimeout(timer);
      timer = 0;
    };

    const canvas = canvasRef.current;
    if (!canvas) {
      finish();
      return cleanup;
    }

    // Reduced motion is answered before any pixel is drawn, including a change mid-shutter.
    const reduced = window.matchMedia(REDUCED);
    if (reduced.matches || document.hidden) {
      finish();
      return cleanup;
    }

    const scale = renderScale(window.devicePixelRatio || 1);
    const cssW = Math.max(1, window.innerWidth);
    const cssH = Math.max(1, window.innerHeight);
    const width = Math.max(1, Math.round(cssW * scale));
    const height = Math.max(1, Math.round(cssH * scale));
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      finish();
      return cleanup;
    }
    ctx.imageSmoothingEnabled = false;

    const palette = transitionPalette(theme);
    const cell = cellSize(scale);
    const { cols, rows } = gridSize(width, height, cell);
    const seed = themeSeed(palette.id);

    // The cover is painted once off-screen; the visible canvas starts transparent over the title.
    const cover = document.createElement("canvas");
    cover.width = width;
    cover.height = height;
    const coverCtx = cover.getContext("2d");
    if (!coverCtx) {
      finish();
      return cleanup;
    }
    coverCtx.imageSmoothingEnabled = false;
    paintBackground(coverCtx, palette.id, width, height);
    paintTileDetail(coverCtx, palette.burst, seed, cell, width, height, cols, rows);

    const cells: Cell[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = col * cell;
        const y = row * cell;
        cells.push({
          x,
          y,
          w: Math.min(cell, width - x),
          h: Math.min(cell, height - y),
          rank: rankAt(col, row, cols, rows, palette.pattern, seed),
        });
      }
    }

    const drawn = new Uint8Array(cells.length);
    const cleared = new Uint8Array(cells.length);
    let sparks: Spark[] = [];

    const drawCell = (index: number) => {
      if (drawn[index]) return;
      const c = cells[index];
      ctx.drawImage(cover, c.x, c.y, c.w, c.h, c.x, c.y, c.w, c.h);
      drawn[index] = 1;
    };

    const clearCell = (index: number) => {
      if (cleared[index]) return;
      const c = cells[index];
      ctx.clearRect(c.x, c.y, c.w, c.h);
      cleared[index] = 1;
      // A one-frame theme accent pixel where the tile opened.
      const size = Math.max(1, Math.min(2, c.w, c.h));
      const x = c.x + Math.max(0, (c.w >> 1) - 1);
      const y = c.y + Math.max(0, (c.h >> 1) - 1);
      ctx.fillStyle = palette.burst[(index + seed) % palette.burst.length];
      ctx.fillRect(x, y, size, size);
      sparks.push({ x, y, w: size, h: size });
    };

    let begin = 0;
    const frame = (now: number) => {
      raf = 0;
      if (disposed) return;
      if (!begin) begin = now;
      const elapsed = Math.max(0, now - begin);

      // Erase last frame's accents; they sit inside already-cleared tiles.
      for (const spark of sparks) ctx.clearRect(spark.x, spark.y, spark.w, spark.h);
      sparks = [];

      if (isDone(elapsed)) {
        ctx.clearRect(0, 0, width, height);
        callCovered();
        finish();
        return;
      }

      if (elapsed >= SHUTTER.close) {
        // Full cover before the title unmounts: one blit is exact and cheaper than every tile.
        if (!covered) {
          ctx.drawImage(cover, 0, 0);
          drawn.fill(1);
          callCovered();
        }
      } else {
        const close = closeProgress(elapsed);
        for (let i = 0; i < cells.length; i++) {
          if (!drawn[i] && coveredAt(cells[i].rank, close)) drawCell(i);
        }
      }

      const open = openProgress(elapsed);
      if (open > 0) {
        for (let i = 0; i < cells.length; i++) {
          if (!cleared[i] && revealedAt(cells[i].rank, open)) clearCell(i);
        }
      }

      raf = requestAnimationFrame(frame);
    };

    const onResize = () => finish();
    const onVisibility = () => {
      if (document.hidden) finish();
    };
    const onReduced = () => {
      if (reduced.matches) finish();
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    reduced.addEventListener("change", onReduced);
    const offVisible = onWindowVisible((visible) => {
      if (!visible) finish();
    }).catch(() => () => {});

    // Never leave a covered screen behind if RAF is throttled or the window is minimized.
    timer = window.setTimeout(finish, SHUTTER_TOTAL_MS + 80);
    raf = requestAnimationFrame(frame);

    return () => {
      cleanup();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      reduced.removeEventListener("change", onReduced);
      void offVisible.then((off) => off(), () => {});
    };
  }, [theme]);

  return (
    <div className="fixed inset-0 z-[60] overflow-hidden select-none" aria-hidden>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full [image-rendering:pixelated]" />
    </div>
  );
}

/** Grout lines and a sparse theme-coloured accent per tile, drawn once into the cover. */
function paintTileDetail(
  ctx: CanvasRenderingContext2D,
  burst: string[],
  seed: number,
  cell: number,
  width: number,
  height: number,
  cols: number,
  rows: number,
): void {
  const line = Math.max(1, Math.round(cell / CELL_CSS_PX));
  ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
  for (let x = cell; x < width; x += cell) ctx.fillRect(x, 0, line, height);
  for (let y = cell; y < height; y += cell) ctx.fillRect(0, y, width, line);

  const dot = Math.max(1, Math.min(2, cell));
  ctx.globalAlpha = 0.22;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const pick = hash01(seed ^ Math.imul(col + 1, 0x9e3779b1) ^ Math.imul(row + 1, 0x85ebca6b));
      if (pick >= 0.035) continue;
      ctx.fillStyle = burst[(row * cols + col + seed) % burst.length];
      ctx.fillRect(col * cell + (cell >> 1) - 1, row * cell + (cell >> 1) - 1, dot, dot);
    }
  }
  ctx.globalAlpha = 1;
}
