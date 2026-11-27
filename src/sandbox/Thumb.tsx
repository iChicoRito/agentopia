import tilesUrl from "../assets/office/tiles.png";
import { tileRect } from "./catalog";

type Props = { gid: number; scale?: 1 | 2; className?: string };

/**
 * One tile from the 512x1419 px atlas, cropped by its tsj rectangle.
 * scale is 1 or 2 only, so the tile pixels stay crisp on high-density screens.
 */
export function Thumb({ gid, scale = 1, className }: Props) {
  const rect = tileRect(gid);
  if (!rect) return null;

  return (
    <div
      role="presentation"
      aria-hidden
      className={className}
      style={{
        width: rect.w * scale,
        height: rect.h * scale,
        backgroundImage: `url(${tilesUrl})`,
        backgroundSize: `${512 * scale}px ${1419 * scale}px`,
        backgroundPosition: `${-rect.x * scale}px ${-rect.y * scale}px`,
        backgroundRepeat: "no-repeat",
        imageRendering: "pixelated",
        flexShrink: 0,
      }}
    />
  );
}
