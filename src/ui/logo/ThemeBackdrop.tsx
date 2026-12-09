import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { TitleBackdrop } from "../../store/titleScreen";
import { backgroundCSS, paintSceneMatched, sceneFrame } from "./logoCore";
import { whenRoomPlates } from "./roomPlates";

const FADE_MS = 450;

/**
 * The backdrop behind the logo: the theme gradient for `gradient`, otherwise the matched scene.
 * `moving` scrolls the scene in parallax layers at `speed` (1 = normal); the `moving-matched`
 * variant always moves, and reduced motion keeps it still.
 */
export function ThemeBackdrop({ theme, variant = "gradient", moving = false, speed = 1 }: { theme: string; variant?: TitleBackdrop; moving?: boolean; speed?: number }) {
  return variant === "gradient"
    ? <GradientBackdrop theme={theme} />
    : <SceneBackdrop theme={theme} moving={moving || variant === "moving-matched"} speed={speed} />;
}

function SceneBackdrop({ theme, moving, speed }: { theme: string; moving: boolean; speed: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const animate = moving && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const render = (t = performance.now()) => {
      // Paint pixel art at roughly two CSS pixels per scene pixel.
      const width = Math.max(8, Math.round(canvas.clientWidth / 2));
      const height = Math.max(8, Math.round(canvas.clientHeight / 2));
      const pixels = context.createImageData(width, height);
      new Uint32Array(pixels.data.buffer).set(
        animate
          ? sceneFrame(theme, width, height, t, true, speed)
          : paintSceneMatched(theme, width, height),
      );
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.putImageData(pixels, 0, 0);
    };
    const loop = (t: number) => {
      render(t);
      raf = requestAnimationFrame(loop);
    };
    if (animate) raf = requestAnimationFrame(loop);
    render();
    const resize = new ResizeObserver(() => render());
    resize.observe(canvas);
    let active = true;
    void whenRoomPlates.then(() => {
      if (active) render();
    });
    return () => {
      active = false;
      cancelAnimationFrame(raf);
      resize.disconnect();
    };
  }, [theme, moving, speed]);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 size-full [image-rendering:pixelated]" />;
}

/** Crossfade the theme gradient when the logo theme changes. */
function GradientBackdrop({ theme }: { theme: string }) {
  const [base, setBase] = useState(theme);
  const [over, setOver] = useState<string | null>(null);
  const overRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (theme === base) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setBase(theme);
      setOver(null);
      return;
    }
    setOver(theme);
  }, [theme, base]);

  useEffect(() => {
    const el = overRef.current;
    if (!over || !el) return;
    const anim = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: "ease", fill: "forwards" });
    anim.onfinish = () => {
      setBase(over);
      setOver(null);
    };
    return () => anim.cancel();
  }, [over]);

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <div className="absolute inset-0" style={{ background: backgroundCSS(base) }} />
      {over && <div ref={overRef} className="absolute inset-0 opacity-0" style={{ background: backgroundCSS(over) }} />}
    </div>
  );
}
