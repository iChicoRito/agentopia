import { cn } from "cn";
import { useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";

/** Which edge of its panel the handle sits on; dragging away from the panel makes it bigger. */
type Edge = "right" | "left" | "top";

/** A panel size after a drag of `delta` px from `start`, kept inside [min, max]. */
export function resized(start: number, delta: number, edge: Edge, min: number, max: number): number {
  const grow = edge === "right" ? delta : -delta;
  return Math.round(Math.min(max, Math.max(min, start + grow)));
}

/** A panel's dragged size in px, kept across restarts; null means the panel's default (CSS) size. */
export function usePanelSize(key: string): [number | null, (px: number | null) => void] {
  const [size, setSize] = useState<number | null>(() => {
    const n = Number(localStorage.getItem(key));
    return n > 0 ? n : null;
  });
  const set = (px: number | null) => {
    if (px === null) localStorage.removeItem(key);
    else localStorage.setItem(key, String(px));
    setSize(px);
  };
  return [size, set];
}

const STEP = 16;

/**
 * Drag to resize a panel, double-click (or Enter) to put it back to its default size.
 * Arrow keys resize too, so the handle works without a mouse.
 */
export function ResizeHandle({ panel, edge, min, max, label, onResize }: {
  panel: RefObject<HTMLElement | null>;
  edge: Edge;
  min: number;
  /** Largest size in px; a function so it can follow the window. */
  max: () => number;
  label: string;
  onResize(px: number | null): void;
}) {
  const [dragging, setDragging] = useState(false);
  const vertical = edge !== "top";
  const current = () => {
    const el = panel.current;
    return el ? (vertical ? el.offsetWidth : el.offsetHeight) : min;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget;
    const from = vertical ? e.clientX : e.clientY;
    const start = current();
    const top = max();
    handle.setPointerCapture(e.pointerId);
    setDragging(true);
    const move = (ev: globalThis.PointerEvent) => onResize(resized(start, (vertical ? ev.clientX : ev.clientY) - from, edge, min, top));
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      setDragging(false);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onResize(null);
      return;
    }
    // the arrow that points away from the panel grows it
    const keys: Record<Edge, [string, string]> = { right: ["ArrowRight", "ArrowLeft"], left: ["ArrowLeft", "ArrowRight"], top: ["ArrowUp", "ArrowDown"] };
    const [grow, shrink] = keys[edge];
    if (e.key !== grow && e.key !== shrink) return;
    e.preventDefault();
    onResize(Math.min(max(), Math.max(min, current() + (e.key === grow ? STEP : -STEP))));
  };

  return (
    <div
      role="separator"
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-label={label}
      title={`${label}. Double-click to reset.`}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onDoubleClick={() => onResize(null)}
      onKeyDown={onKeyDown}
      className={cn(
        "group absolute z-20 touch-none outline-none",
        vertical ? "top-0 bottom-0 w-2 cursor-col-resize" : "inset-x-0 h-2 cursor-row-resize",
        edge === "right" && "-right-1",
        edge === "left" && "-left-1",
        edge === "top" && "-top-1",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute bg-ring opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
          vertical ? "inset-y-0 left-[3px] w-0.5" : "inset-x-0 top-[3px] h-0.5",
          dragging && "opacity-100",
        )}
      />
    </div>
  );
}
