import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { onWindowVisible } from "../ipc/backend";
import { titleTrackId, useMusic } from "../music/player";
import { playUi } from "../sound/ui";
import { hasChosenTheme, useLogoTheme } from "../store/logoTheme";
import { useTitleScreen } from "../store/titleScreen";
import { createButtonCanvas, type ButtonCore } from "./logo/buttonCore";
import { createLogoCanvas, type LogoCore } from "./logo/logoCore";
import { whenRoomPlates } from "./logo/roomPlates";
import { START_BURST_MS } from "./logo/startTransition";
import { ThemeBackdrop } from "./logo/ThemeBackdrop";
import { VersionBadge } from "./VersionBadge";

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
// Share of the window the logo and button may fill (the reference used 0.9 x 0.82; smaller here).
const FILL_W = 0.45;
const FILL_H = 0.42;

/**
 * Full-viewport launch screen: the theme gradient, the animated Agentopia wordmark with its
 * particles, and the themed START button underneath. START plays a click, shows its burst and
 * hands the theme to onStart after a short wait.
 */
export function TitleScreen({ onStart }: { onStart: (theme: string) => void }) {
  const theme = useLogoTheme((s) => s.theme);
  const prefs = useTitleScreen((s) => s.prefs);

  const logoCanvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const buttonCanvas = useRef<HTMLCanvasElement>(null);
  const logo = useRef<LogoCore | null>(null);
  const btn = useRef<ButtonCore | null>(null);
  const hidden = useRef<string[]>([]);
  const reduced = useRef(matchMedia(REDUCED_QUERY).matches);
  const raf = useRef(0);
  const winVisible = useRef(true);
  const startTimer = useRef<number | null>(null);
  const [still, setStill] = useState(reduced.current);

  // The reference's place(): whole device pixels per logo pixel, logo centred, button just below.
  const place = () => {
    const core = logo.current, bcore = btn.current;
    const logoEl = logoCanvas.current, btnEl = button.current;
    if (!core || !bcore || !logoEl || !btnEl) return;
    const W = window.innerWidth, H = window.innerHeight;
    const R = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const bw = bcore.width, bh = bcore.height;
    const sd = Math.max(1, Math.floor(Math.min(
      (W * R * FILL_W) / (Math.max(core.glyphWidth, bw) + 8),
      (H * R * FILL_H) / (core.glyphHeight + bh + 12),
    )));
    const S = sd / R;
    core.resize(Math.ceil(W / S) + 2, Math.ceil(H / S) + 2);
    core.state.offsetY = bh / 2;
    logoEl.style.width = `${core.width * S}px`;
    logoEl.style.height = `${core.height * S}px`;
    btnEl.style.width = `${bw * S}px`;
    btnEl.style.height = `${bh * S}px`;
    btnEl.style.top = `${H / 2 + (core.glyphHeight / 2) * S}px`;
  };

  const drawFrame = (t: number) => {
    logo.current?.draw(t);
    btn.current?.draw(t);
  };

  const stopLoop = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = 0;
  };

  /** One animation loop exactly while motion is on and the window can be seen; otherwise draw one still frame. */
  const syncLoop = () => {
    stopLoop();
    if (reduced.current) {
      drawFrame(0);   // no idle bob, wave or glitch flicker under reduced motion
      return;
    }
    if (document.hidden || !winVisible.current) return;
    const loop = (t: number) => {
      drawFrame(t);
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
  };

  // Build the renderers once; they own the two canvases for the life of the screen.
  useLayoutEffect(() => {
    const logoEl = logoCanvas.current, btnEl = buttonCanvas.current;
    if (!logoEl || !btnEl) return;
    const motion = !reduced.current;
    logo.current = createLogoCanvas({
      canvas: logoEl,
      theme,
      scene: prefs.backdrop === "gradient" ? false : prefs.backdrop === "matched" ? "matched" : true,
      sceneMotion: prefs.sceneMotion && motion,
      sceneSpeed: prefs.sceneSpeed,
      bounce: prefs.bounce && motion,
      shine: prefs.shine && motion,
      particles: motion,
      density: prefs.amount / 100,
      pspeed: prefs.speed / 100,
      wind: prefs.wind,
      layer: prefs.layer,
      burstSize: prefs.burstSize,
      clickBurst: prefs.clickBurst && motion,
      off: prefs.off,
    });
    btn.current = createButtonCanvas({ canvas: btnEl, theme, label: "START" });
    place();
    const onResize = () => {
      place();
      syncLoop();
    };
    const onVisibility = () => syncLoop();
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    const offVisible = onWindowVisible((visible) => {
      if (!logo.current) return;   // a late event after unmount must not restart the loop
      winVisible.current = visible;
      syncLoop();
    }).catch(() => () => {});
    button.current?.focus({ preventScroll: true });
    syncLoop();
    return () => {
      stopLoop();
      if (startTimer.current !== null) {
        clearTimeout(startTimer.current);
        startTimer.current = null;
      }
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      void offVisible.then((off) => off(), () => {});
      logo.current = null;
      btn.current = null;
    };
    // Mount only: prefs and theme are applied live by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The hq, library and lounge room plates arrive after the app starts; repaint the one still frame or the loop.
  useEffect(() => {
    let alive = true;
    void whenRoomPlates.then(() => {
      if (alive && logo.current) syncLoop();
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow the OS reduced-motion setting while the screen is open.
  useEffect(() => {
    const mq = matchMedia(REDUCED_QUERY);
    const onChange = () => {
      reduced.current = mq.matches;
      setStill(mq.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Preferences write straight into the live engine state, so a change never remounts the canvas.
  useEffect(() => {
    const core = logo.current;
    if (!core) return;
    const motion = !reduced.current;
    core.state.scene = prefs.backdrop === "gradient" ? false : prefs.backdrop === "matched" ? "matched" : true;
    core.state.sceneMotion = prefs.sceneMotion && motion;
    core.state.sceneSpeed = prefs.sceneSpeed;
    core.state.bounce = prefs.bounce && motion;
    core.state.shine = prefs.shine && motion;
    core.state.particles = motion;
    if (!motion) core.clear();
    core.state.density = prefs.amount / 100;
    core.state.pspeed = prefs.speed / 100;
    core.state.wind = prefs.wind;
    core.state.layer = prefs.layer;
    core.state.burstSize = prefs.burstSize;
    core.state.clickBurst = prefs.clickBurst && motion;
    // Like the reference: a type switched off also drops its live particles now, not as they expire.
    for (const type of prefs.off) if (!hidden.current.includes(type)) core.removeType(type);
    hidden.current = prefs.off;
    core.state.off = new Set(prefs.off);
    syncLoop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs, still]);

  // Theme changes swap colours and particles; the button can change size (e.g. cloud shapes).
  useEffect(() => {
    logo.current?.setTheme(theme);
    btn.current?.setTheme(theme);
    place();
    syncLoop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);

  // Start the title track when this screen opens and again if the theme changes while it is
  // open. A fresh profile gets the Agentopia Title track; once the user has chosen a theme it
  // gets that theme's track. A play() refused before any gesture is retried once on the first
  // pointerdown or keydown. START and unmount never stop or rewind: App's onStart owns what
  // plays next.
  useEffect(() => {
    const track = titleTrackId(theme, hasChosenTheme());
    useMusic.getState().playTrack(track);
    const retry = () => {
      window.removeEventListener("pointerdown", retry, true);
      window.removeEventListener("keydown", retry, true);
      // Always retry here: the first play may still be pending, so `playing` can read true even
      // though it rejects a moment after this gesture. playTrack is idempotent and never restarts
      // a currently playing track; play() then nudges the same element without changing its src,
      // current track or position. Listeners are already gone, so there is one nudge at most.
      useMusic.getState().playTrack(track);
      if (useMusic.getState().current !== null) useMusic.getState().play();
    };
    window.addEventListener("pointerdown", retry, true);
    window.addEventListener("keydown", retry, true);
    return () => {
      window.removeEventListener("pointerdown", retry, true);
      window.removeEventListener("keydown", retry, true);
    };
  }, [theme]);

  /** A sparkle burst at a client point, converted to logo-field pixels. */
  const burstAt = (clientX: number, clientY: number, n?: number) => {
    const core = logo.current, el = logoCanvas.current;
    if (!core || !el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    core.burst(((clientX - r.left) / r.width) * core.width, ((clientY - r.top) / r.height) * core.height, n);
  };

  const onScreenPointerDown = (e: React.PointerEvent) => {
    if (button.current?.contains(e.target as Node)) return;
    if (!logo.current?.state.clickBurst) return;   // the engine state has dropped prefs.clickBurst already under reduced motion
    burstAt(e.clientX, e.clientY);
  };

  const start = () => {
    if (startTimer.current !== null) return;   // one START; the guard stays set until the screen unmounts
    playUi("click");
    if (reduced.current) {
      onStart(theme);                          // no burst to watch under reduced motion
      return;
    }
    const r = button.current?.getBoundingClientRect();
    if (r) burstAt(r.left + r.width / 2, r.top + r.height / 2, 60);
    startTimer.current = window.setTimeout(() => {
      onStart(theme);                          // let the burst show before the shutter closes
    }, START_BURST_MS);
  };

  const setPressed = (pressed: boolean) => {
    if (btn.current) btn.current.state.pressed = pressed;
  };

  return (
    <div className="fixed inset-0 z-50 select-none overflow-hidden" onPointerDown={onScreenPointerDown}>
      {prefs.backdrop === "gradient" && <ThemeBackdrop theme={theme} />}
      <canvas
        ref={logoCanvas}
        role="img"
        aria-label="Agentopia"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 [image-rendering:pixelated]"
      />
      <button
        ref={button}
        type="button"
        aria-label="Start"
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 cursor-pointer border-0 bg-transparent p-0 outline-none"
        // No focus box around the transparent hit area: keyboard focus shows as the button's own hover look.
        onFocus={() => {
          if (btn.current) btn.current.state.hover = true;
        }}
        onBlur={() => {
          if (btn.current) btn.current.state.hover = false;
        }}
        onPointerEnter={() => {
          if (btn.current) btn.current.state.hover = true;
        }}
        onPointerLeave={() => {
          if (btn.current) btn.current.state.hover = false;
          setPressed(false);
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          setPressed(true);
        }}
        onPointerUp={() => setPressed(false)}
        onClick={start}
      >
        <canvas ref={buttonCanvas} aria-hidden className="block h-full w-full [image-rendering:pixelated]" />
      </button>
      <VersionBadge />
    </div>
  );
}
