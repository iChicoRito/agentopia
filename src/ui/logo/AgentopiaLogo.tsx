import { useEffect, useRef } from "react";
import {
  createLogoCanvas,
  edgeFade,
  logoSize,
  LOGO_THEMES,
  resolveLogoTheme,
  type LogoCore,
} from "./logoCore";

export { LOGO_THEMES };

export interface AgentopiaLogoProps {
  theme: string;
  size?: "rail" | "preview";
  className?: string;
}

export function AgentopiaLogo({ theme, size = "rail", className }: AgentopiaLogoProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const logoRef = useRef<LogoCore | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const logo = createLogoCanvas({
      canvas,
      theme: resolveLogoTheme(theme),
      bounce: !reduce,
      shine: !reduce,
      particles: !reduce,
    });
    logoRef.current = logo;
    if (size === "rail") {
      const fade = edgeFade(logo.marginX, logo.marginY, logo.width, logo.height);
      canvas.style.maskImage = fade.mask;
      canvas.style.maskComposite = "intersect";
    }
    const applySize = (availableCssWidth: number) => {
      const dpr = window.devicePixelRatio || 1;
      const box = logoSize(
        availableCssWidth,
        dpr,
        logo.width,
        logo.height,
        size === "preview" ? { maxCssWidth: 500 } : { fill: true },
      );
      canvas.style.width = `${box.cssWidth}px`;
      canvas.style.height = `${box.cssHeight}px`;
      canvas.style.imageRendering = box.crisp ? "pixelated" : "auto";
    };
    const onPointerDown = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      logo.burst(((e.clientX - r.left) / r.width) * logo.width, ((e.clientY - r.top) / r.height) * logo.height);
    };
    canvas.style.cursor = "pointer";
    canvas.addEventListener("pointerdown", onPointerDown);
    // shortcut: a devicePixelRatio change that comes without a resize is not re-measured.
    const observer = host ? new ResizeObserver((entries) => applySize(entries[0].contentRect.width)) : null;
    observer?.observe(host!);
    let raf = 0;
    const loop = (t: number) => {
      logo.draw(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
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
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Agentopia"
      className={["block", className].filter(Boolean).join(" ")}
    />
  );
}
