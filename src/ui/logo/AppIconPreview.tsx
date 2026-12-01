import { useEffect, useRef } from "react";
import { onWindowVisible } from "../../ipc/backend";
import { createLogoCanvas, logoSize, resolveLogoTheme, type LogoCore } from "./logoCore";
import { ThemeBackdrop } from "./ThemeBackdrop";

/** While the window lacks focus the preview animates at 30 fps, like the rail logo and the office behind it. */
const SLOW_FRAME_MS = 1000 / 30;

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
    // Draw only while the app can be seen (see AgentopiaLogo): the Settings preview keeps painting otherwise while
    // the window is in the tray. A tray hide does not always report document.hidden, so the backend's visibility
    // event is the second signal.
    let raf = 0;
    let disposed = false;
    let docVisible = !document.hidden;
    let winVisible = true;
    let lastDraw = 0;
    const loop = (t: number) => {
      // In the background the preview only needs the slow rate; focused and on screen it draws every frame.
      const gap = document.hasFocus() ? 0 : SLOW_FRAME_MS;
      if (t - lastDraw >= gap) {
        lastDraw = t;
        logo.draw(t);
      }
      raf = requestAnimationFrame(loop);
    };
    const apply = () => {
      if (disposed) return; // the visibility listener may answer after the preview is gone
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
