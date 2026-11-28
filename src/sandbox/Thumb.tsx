import tilesUrl from "../assets/office/tiles.png";
import { ATLAS_SIZE, tileRect } from "./catalog";

type Props = { gid: number; scale?: 1 | 2; fit?: number; className?: string };

/**
 * One tile from the office atlas, cropped by its tsj rectangle.
 * scale is 1 or 2 only, so the tile pixels stay crisp on high-density screens. `fit` (a box in CSS px) picks the
 * scale instead: 2× when the tile fits twice, else 1×, and smaller only when even 1× would not fit.
 */
export function Thumb({ gid, scale = 1, fit, className }: Props) {
  const rect = tileRect(gid);
  if (!rect) return null;
  const side = Math.max(rect.w, rect.h);
  const s = fit === undefined ? scale : side * 2 <= fit ? 2 : Math.min(1, fit / side);

  return (
    <div
      role="presentation"
      aria-hidden
      className={className}
      style={{
        width: rect.w * s,
        height: rect.h * s,
        backgroundImage: `url(${tilesUrl})`,
        backgroundSize: `${ATLAS_SIZE.width * s}px ${ATLAS_SIZE.height * s}px`,
        backgroundPosition: `${-rect.x * s}px ${-rect.y * s}px`,
        backgroundRepeat: "no-repeat",
        imageRendering: "pixelated",
        flexShrink: 0,
      }}
    />
  );
}
