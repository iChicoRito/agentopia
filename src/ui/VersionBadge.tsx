import { useLayoutEffect, useRef } from "react";
import { APP_VERSION } from "./version";
import { versionPixels } from "./versionText";

/** Two CSS pixels per art pixel: a label about 74 x 18 px, small enough to sit quietly under the logo. */
const ART_SCALE = 2;
const TEXT = "#f4f0ff";
const OUTLINE = "rgba(9, 6, 16, 0.85)";

/**
 * The app version as small pixel text in the title screen's bottom-right corner. It is drawn once into a canvas
 * at one pixel per font pixel, then scaled by a whole number of device pixels so it stays crisp at every display
 * scaling. The dark outline keeps it readable on both the light and the dark logo themes.
 */
export function VersionBadge({ version = APP_VERSION }: { version?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const bitmap = versionPixels(`v${version}`);
    canvas.width = bitmap.w;
    canvas.height = bitmap.h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // The outline is the glyph grown one pixel in every direction.
    ctx.fillStyle = OUTLINE;
    for (const { x, y } of bitmap.pixels) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) ctx.fillRect(x + dx, y + dy, 1, 1);
      }
    }
    ctx.fillStyle = TEXT;
    for (const { x, y } of bitmap.pixels) ctx.fillRect(x, y, 1, 1);

    /** Scale the small bitmap by a whole number of device pixels, so every art pixel is the same size on screen. */
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      const scale = Math.max(1, Math.round(ART_SCALE * dpr));
      canvas.style.width = `${(bitmap.w * scale) / dpr}px`;
      canvas.style.height = `${(bitmap.h * scale) / dpr}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    const media = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    media.addEventListener("change", fit);
    return () => {
      window.removeEventListener("resize", fit);
      media.removeEventListener("change", fit);
    };
  }, [version]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={`Agentopia version ${version}`}
      className="pointer-events-none absolute right-4 bottom-4 z-10 select-none [image-rendering:pixelated]"
    />
  );
}
