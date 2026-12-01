import { useEffect, useRef } from "react";
import { onWindowVisible } from "../../ipc/backend";

/** While the window lacks focus the logo animates at 30 fps: its particles are ambient and the office behind it does the same. */
const SLOW_FRAME_MS = 1000 / 30;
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
    // Draw only while the app can be seen. The rail logo is on every page, so an unpaused loop would keep painting
    // while the window sits in the tray; a tray hide does not always report document.hidden, so the backend's
    // visibility event is the second signal (the same pair SandboxCanvas uses for its canvas).
    let raf = 0;
    let disposed = false;
    let docVisible = !document.hidden;
    let winVisible = true;
    let lastDraw = 0;
    const loop = (t: number) => {
      // In the background the logo only needs the slow rate; focused and on screen it draws every frame.
      const gap = document.hasFocus() ? 0 : SLOW_FRAME_MS;
      if (t - lastDraw >= gap) {
        lastDraw = t;
        logo.draw(t);
      }
      raf = requestAnimationFrame(loop);
    };
    const apply = () => {
      if (disposed) return; // the visibility listener may answer after the logo is gone
      if (docVisible && winVisible) {
        if (!raf) raf = requestAnimationFrame(loop);
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const onVisibility = () => {
      docVisible = !document.hidden;
      apply();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const offVisible = onWindowVisible((visible) => {
      winVisible = visible;
      apply();
    }).catch(() => () => {});
    apply();
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      raf = 0;
      document.removeEventListener("visibilitychange", onVisibility);
      void offVisible.then((off) => off(), () => {});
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
