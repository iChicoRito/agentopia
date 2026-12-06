import { useEffect, useRef, type CSSProperties } from "react";

const GAP = 24; // px between dots
const R = 180; // radius of the bright patch around the mouse

const dots = (alpha: number): CSSProperties => ({
  backgroundImage: `radial-gradient(circle, rgb(255 255 255 / ${alpha}) 1px, transparent 1.5px)`,
  backgroundSize: `${GAP}px ${GAP}px`,
});

/**
 * A faint dot grid behind the page; the dots near the mouse light up. The grid is one fixed layer painted once. The
 * bright patch is a small layer moved only by transform, at most once per frame, so following the mouse needs no layout
 * and no repaint. Off on touch screens, where there is no mouse to follow.
 */
export function DotBackground() {
  const glow = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const outer = glow.current, inner = grid.current;
    if (!outer || !inner || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let x = 0, y = 0, frame = 0;
    const place = () => {
      frame = 0;
      const left = Math.round(x - R), top = Math.round(y - R);
      const mod = (v: number) => ((v % GAP) + GAP) % GAP;
      outer.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      // Shift the patch's own dots back onto the page grid.
      inner.style.transform = `translate3d(${-mod(left)}px, ${-mod(top)}px, 0)`;
      outer.style.opacity = "1";
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX;
      y = e.clientY;
      frame ||= requestAnimationFrame(place);
    };
    // Leaving the window, or entering the builder's frame, hides the patch.
    const onOut = (e: MouseEvent) => {
      if (!e.relatedTarget) outer.style.opacity = "0";
    };
    addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("mouseout", onOut);
    return () => {
      removeEventListener("pointermove", onMove);
      document.removeEventListener("mouseout", onOut);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0" style={dots(0.07)} />
      <div
        ref={glow}
        className="absolute top-0 left-0 overflow-hidden opacity-0 transition-opacity duration-300 will-change-transform"
        style={{ width: 2 * R, height: 2 * R, maskImage: "radial-gradient(circle closest-side, #000, transparent)" }}
      >
        <div ref={grid} className="will-change-transform" style={{ width: 2 * R + GAP, height: 2 * R + GAP, ...dots(0.18) }} />
      </div>
    </div>
  );
}
