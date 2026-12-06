import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "cn";
import { drawList, type Drawable } from "./picture";
import { pictureOf } from "./pictureImage";

type Props = {
  map: Drawable;
  /** Draw in the picture of an office this big, so offices of different sizes keep their relative size. */
  frame?: { width: number; height: number };
  /** The picture's accessible name; without one it is decoration. */
  label?: string;
  className?: string;
};

/**
 * An office as pixel art on a 2D canvas, fitted into its box (the box's size comes from `className`). It is drawn at a
 * whole multiple when it fits, so pixels stay crisp, and scaled down smoothly when it does not.
 */
export function OfficeThumb({ map, frame, label, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const fw = frame?.width;
  const fh = frame?.height;
  const pic = useMemo(() => drawList(map, fw !== undefined && fh !== undefined ? { width: fw, height: fh } : undefined), [map, fw, fh]);

  useEffect(() => {
    const el = box.current!;
    const measure = () => setSize((prev) => (prev && prev.w === el.clientWidth && prev.h === el.clientHeight ? prev : { w: el.clientWidth, h: el.clientHeight }));
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!size || size.w === 0 || size.h === 0) return;
    let alive = true;
    pictureOf(pic).then(
      (art) => {
        const c = canvas.current;
        if (!alive || !c) return;
        const dpr = window.devicePixelRatio || 1;
        c.width = Math.round(size.w * dpr);
        c.height = Math.round(size.h * dpr);
        const ctx = c.getContext("2d")!;
        let scale = Math.min(c.width / art.width, c.height / art.height);
        const up = scale >= 1;
        if (up) scale = Math.floor(scale);
        ctx.imageSmoothingEnabled = !up;
        ctx.imageSmoothingQuality = "high";
        const w = Math.round(art.width * scale);
        const h = Math.round(art.height * scale);
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(art, Math.round((c.width - w) / 2), Math.round((c.height - h) / 2), w, h);
      },
      (e) => console.error("office picture failed", e),
    );
    return () => {
      alive = false;
    };
  }, [pic, size]);

  return (
    <div ref={box} className={cn("relative", className)}>
      <canvas ref={canvas} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className="absolute inset-0 size-full" />
    </div>
  );
}
