import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { onWindowVisible } from "../../ipc/backend";
import { useLogoTheme } from "../../store/logoTheme";
import { backgroundCSS, createLogoCanvas, resolveLogoTheme } from "../logo/logoCore";
import {
  ARTWORK_FIELD,
  neutralBackgroundCSS,
  neutralBrand,
  neutralFx,
  neutralPalette,
  staticArtwork,
} from "./artworkCache";

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * A rounded artwork tile: the theme gradient, the Agentopia "A" and (when live) particles.
 * Office tracks and the title track pass `theme: null` for the neutral brand tile.
 *
 * Only the hero and the currently playing row ask for `animate`; that is at most two rAF loops.
 * They stop when the tab is hidden, the native window is hidden, or the window loses focus, and
 * they are replaced by the cached static frame under `prefers-reduced-motion`.
 */
export function Artwork({ theme, size, animate, className }: {
  theme: string | null;
  size: number;
  animate: boolean;
  className?: string;
}) {
  // The neutral tile follows the app's brand colour, re-read after a palette change.
  const brand = useNeutralBrand(theme);
  const background = theme === null
    ? neutralBackgroundCSS(brand ?? neutralBrand())
    : backgroundCSS(resolveLogoTheme(theme));
  const reduced = useReducedMotion();
  const live = animate && !reduced;
  const brandKey = theme === null ? brand ?? "" : "";

  return (
    <div
      aria-hidden
      className={cn(
        "relative shrink-0 overflow-hidden after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-inset after:ring-foreground/10",
        className,
      )}
      style={{ width: size, height: size, background }}
    >
      {live
        ? <LiveCanvas theme={theme} brandKey={brandKey} />
        : <StaticCanvas theme={theme} size={size} brandKey={brandKey} particles={!reduced} />}
    </div>
  );
}

/** Follows the OS reduced-motion setting for the lifetime of the tile. */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && window.matchMedia(REDUCED_QUERY).matches,
  );
  useEffect(() => {
    const query = window.matchMedia(REDUCED_QUERY);
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/**
 * The current brand colour for the neutral tile. It is read after the app palette is applied and
 * again only when the logo theme, its apply-to-app choice or this tile's theme changes.
 */
function useNeutralBrand(theme: string | null): string | null {
  const logoTheme = useLogoTheme((s) => s.theme);
  const applyToApp = useLogoTheme((s) => s.applyToApp);
  const [brand, setBrand] = useState<string | null>(() => (theme === null ? neutralBrand() : null));
  useEffect(() => {
    if (theme !== null) {
      setBrand(null);
      return;
    }
    const next = neutralBrand();
    setBrand((prev) => (prev === next ? prev : next));
  }, [theme, logoTheme, applyToApp]);
  return brand;
}

/** The cached still frame, drawn 1:1 for rows and 2x for a reduced-motion hero. */
function StaticCanvas({ theme, size, brandKey, particles }: { theme: string | null; size: number; brandKey: string; particles: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Downscales are smoothed so the 56 px frame keeps the A readable at 40 px; 2x stays crisp.
    ctx.imageSmoothingEnabled = size < ARTWORK_FIELD;
    ctx.drawImage(staticArtwork(theme, particles), 0, 0, size, size);
  }, [theme, size, brandKey, particles]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 size-full [image-rendering:pixelated]" />;
}

/** One live "A" field. The loop runs only while the window is visible and focused. */
function LiveCanvas({ theme, brandKey }: { theme: string | null; brandKey: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const brand = theme === null ? neutralBrand() : "";
    const core = createLogoCanvas({
      canvas,
      theme: theme === null ? neutralPalette(brand) : resolveLogoTheme(theme),
      fx: theme === null ? neutralFx(brand) : undefined,
      mode: "A",
      width: ARTWORK_FIELD,
      height: ARTWORK_FIELD,
      bounce: true,
      shine: true,
      particles: true,
      maxParticles: 90,
    });
    // An unfocused mount is still a visible tile, not a blank one.
    core.draw(0);
    let raf = 0;
    let disposed = false;
    let docVisible = !document.hidden;
    let winVisible = true;
    const canDraw = () => docVisible && winVisible && document.hasFocus();
    const loop = (t: number) => {
      core.draw(t);
      raf = requestAnimationFrame(loop);
    };
    const apply = () => {
      if (disposed) return;
      if (canDraw()) {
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
    window.addEventListener("focus", apply);
    window.addEventListener("blur", apply);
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
      window.removeEventListener("focus", apply);
      window.removeEventListener("blur", apply);
      void offVisible.then((off) => off(), () => {});
    };
  }, [theme, brandKey]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 size-full [image-rendering:pixelated]" />;
}
