/// <reference types="vite/client" />

import { useEffect, useState } from "react";
import { useDelayRender } from "remotion";
import { createButtonCanvas } from "../../../src/ui/logo/buttonCore";
import { createLogoCanvas } from "../../../src/ui/logo/logoCore";
import { loadRoomPlates } from "../../../src/ui/logo/roomPlates";
import { drawParticles, seededAmbient } from "./seededParticles.ts";
import { drawThemeLayer, themeEmitterColors } from "./themeFrame.ts";
import type { ThemeLayer } from "./types.ts";

/** The "Choose your themes" backdrop. It is defined in `blitz.ts`, where tests can load it, and re-exported here. */
export { SHOWCASE_BACKDROP } from "./blitz.ts";

const fixed = new Set(["corporate", "hq", "library", "lounge", "blueprint", "noir"]);
const matched = new Set(["neon", "command", "circuit", "robots", "matrix", "ice", "holo", "slime"]);

export function useTitleRoomPlates(): boolean {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const [handle] = useState(() => delayRender("Loading app title-screen room plates"));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void loadRoomPlates().then(() => {
      if (active) setReady(true);
    }, error => {
      if (active) cancelRender(error);
    });
    return () => {
      active = false;
      continueRender(handle);
    };
  }, [handle, continueRender, cancelRender]);
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, continueRender, handle]);
  return ready;
}

/** The background layer the app's title screen uses for a theme. */
export const titleLayer = (theme: string): ThemeLayer =>
  fixed.has(theme) ? "scene" : matched.has(theme) ? "matched" : "moving";

/** One complete composition shared between the full screen and the collection thumbnails. */
export function titlePainter(theme: string, scale: 1 | 2, layer: ThemeLayer = titleLayer(theme)) {
  const width = 480 * scale;
  const height = 270 * scale;
  const logo = createLogoCanvas({ theme, particles: false, bounce: true, shine: true });
  const button = createButtonCanvas({ theme, label: "START" });
  const colors = themeEmitterColors(theme);
  const ambient = { seed: theme, count: 53, width, height, colors, size: scale, speed: scale * 0.25 };

  return (ctx: CanvasRenderingContext2D, frame: number) => {
    const time = frame * (1000 / 30);
    ctx.imageSmoothingEnabled = false;
    drawThemeLayer(ctx, theme, layer, frame, width, height);
    ctx.fillStyle = "rgba(7,10,22,0.14)";
    ctx.fillRect(0, 0, width, height);
    drawParticles(ctx, seededAmbient(ambient, frame));

    logo.draw(time);
    button.draw(time);
    ctx.drawImage(logo.canvas, Math.round((width - logo.width * scale) / 2),
      Math.round(height * 0.31), logo.width * scale, logo.height * scale);
    ctx.drawImage(button.canvas, Math.round((width - button.width * scale) / 2),
      Math.round(height * 0.62), button.width * scale, button.height * scale);
  };
}
