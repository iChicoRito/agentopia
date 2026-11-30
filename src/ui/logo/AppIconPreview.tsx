import { useEffect, useRef } from "react";
import { createLogoCanvas, logoSize, resolveLogoTheme, type LogoCore } from "./logoCore";
import { ThemeBackdrop } from "./ThemeBackdrop";

/** The icon field in logo pixels: 64 is the 256 px icon at its 4x glyph scale. */
const FIELD = 64;
/** Same corner radius as the applied icon, as a fraction of the side. */
const RADIUS = 0.18;

/** The live square app-icon preview: the animated "A" on the theme gradient, in the icon's rounded frame. */
export function AppIconPreview({ theme, size = 160 }: { theme: string; size?: number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const logoRef = useRef<LogoCore | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const logo = createLogoCanvas({
      canvas,
      theme: resolveLogoTheme(theme),
      mode: "A",
      bounce: !reduce,
      shine: !reduce,
      particles: !reduce,
      width: FIELD,
      height: FIELD,
    });
    logoRef.current = logo;
    const dpr = window.devicePixelRatio || 1;
    const box = logoSize(size, dpr, logo.width, logo.height, { maxCssWidth: size, maxCssHeight: size });
    canvas.style.width = `${box.cssWidth}px`;
    canvas.style.height = `${box.cssHeight}px`;
    canvas.style.imageRendering = box.crisp ? "pixelated" : "auto";
    host.style.width = `${box.cssWidth}px`;
    host.style.height = `${box.cssHeight}px`;
    host.style.borderRadius = `${Math.round(box.cssWidth * RADIUS)}px`;
    canvas.style.cursor = "pointer";
    const onPointerDown = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      logo.burst(((e.clientX - r.left) / r.width) * logo.width, ((e.clientY - r.top) / r.height) * logo.height);
    };
    canvas.addEventListener("pointerdown", onPointerDown);
    let raf = 0;
    const loop = (t: number) => {
      logo.draw(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointerdown", onPointerDown);
      logoRef.current = null;
    };
    // Created once per size; the theme effect below applies later theme changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size]);

  useEffect(() => {
    const logo = logoRef.current;
    if (!logo) return;
    logo.setTheme(resolveLogoTheme(theme));
    logo.draw(0);
  }, [theme]);

  return (
    <div
      ref={hostRef}
      className="relative grid place-items-center overflow-hidden"
      style={{ width: size, height: size, borderRadius: Math.round(size * RADIUS) }}
    >
      <ThemeBackdrop theme={theme} />
      <canvas ref={canvasRef} role="img" aria-label={`Agentopia app icon (${theme})`} className="relative z-10 block" />
    </div>
  );
}
