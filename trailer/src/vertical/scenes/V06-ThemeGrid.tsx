// Vertical scene 06's close — the 65-theme wall. A 5x5 wall of 100x178 portrait tiles fills the
// frame; each paints its theme's moving matched backdrop and a ~60 px wordmark. The camera opens on
// the handoff tile (the last showcase theme, painted at the blitz's handoff frame) filling the
// frame and eases out to the whole wall on the grid-label cue, then blurs/dims and lands
// "50+ more themes" on the same flash and burst as the 16:9 grid.
import {useLayoutEffect, useMemo, useRef, useState, type CSSProperties} from "react";
import {AbsoluteFill, useCurrentFrame} from "remotion";
import {ParticleBurst} from "../../effects/index.tsx";
import {PixelFlash} from "../../effects/pixelVfx.tsx";
import {createLogoCanvas} from "../../../../src/ui/logo/logoCore";
import {GRID_THEMES, SHOWCASE_BACKDROP, SHOWCASE_THEMES, showcaseHandoffFrame} from "../../kit/blitz.ts";
import {CUES_06_GRID} from "../../kit/cues.ts";
import {Label} from "../../kit/Label.tsx";
import {cueFrameOf} from "../../kit/sceneTiming.ts";
import {drawThemeLayer, themeBurstColors} from "../../kit/themeFrame.ts";
import {getBeatMap} from "../../timing/index.ts";
import {VERTICAL_H, VERTICAL_W} from "../design.ts";

const COLS = 5;
const ROWS = 5;
const TILE_W = 100;
const TILE_H = 178;
const GAP = 4;
const LEFT = 12;
const TOP = 27;
/** Frames the blur and dim take to settle once the label lands. */
const BLUR_IN = 6;
/** The tile the zoom starts on: the last showcase theme (the grid begins with the showcase order). */
const HANDOFF_TILE = SHOWCASE_THEMES.length - 1;
/** The wordmark canvas is 250x79; 60 px wide makes the wall read at the end of the zoom-out. */
const WORD_W = 60;
const WORD_H = 19;
/** "50+ more themes" is 45 px tall at scale 5; this top puts its centre on y=470. */
const LABEL_TOP = 448;

const tileAt = (index: number) => ({
  x: LEFT + (index % COLS) * (TILE_W + GAP),
  y: TOP + Math.floor(index / COLS) * (TILE_H + GAP),
});

type VerticalCamera = {zoom: number; x: number; y: number};
type VerticalCameraKey = {at: number; camera: VerticalCamera; move?: number};

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * The grid's eased move around the vertical canvas centre (270, 480). The 16:9 camera helper is
 * fixed to 960x540, so the vertical overlay carries the same move on its own design centre.
 */
function cameraAt(keys: readonly VerticalCameraKey[], frame: number): VerticalCamera {
  const index = keys.findLastIndex((key) => key.at - (key.move ?? 0) <= frame);
  if (index < 0) return keys[0].camera;
  const key = keys[index];
  const start = key.at - (key.move ?? 0);
  if (frame >= key.at || index === 0) return key.camera;
  const from = cameraAt(keys.slice(0, index), start);
  const t = (frame - start) / Math.max(1, key.at - start);
  const pos = easeInOut(t);
  const zoom = from.zoom * (key.camera.zoom / from.zoom) ** pos;
  const centre = (camera: VerticalCamera) => ({
    x: (VERTICAL_W / 2 - camera.x) / camera.zoom,
    y: (VERTICAL_H / 2 - camera.y) / camera.zoom,
  });
  const a = centre(from);
  const b = centre(key.camera);
  return {
    zoom,
    x: VERTICAL_W / 2 - (a.x + (b.x - a.x) * pos) * zoom,
    y: VERTICAL_H / 2 - (a.y + (b.y - a.y) * pos) * zoom,
  };
}

/** The zoom-out: from the handoff tile filling the frame to the whole wall on the label cue. */
export function gridCameraKeys(land: number): VerticalCameraKey[] {
  const last = tileAt(HANDOFF_TILE);
  const zoom = VERTICAL_W / TILE_W;
  const start = {
    zoom,
    x: VERTICAL_W / 2 - (last.x + TILE_W / 2) * zoom,
    y: VERTICAL_H / 2 - (last.y + TILE_H / 2) * zoom,
  };
  return [{at: 0, camera: start}, {at: land, camera: {zoom: 1, x: 0, y: 0}, move: land}];
}

/**
 * Scene 06's close, mounted from the grid-zoom cue (2149) to the outro (2273). The first tile is
 * painted at the handoff frame so the background phase continues from the blitz's last frame.
 */
export default function VerticalThemeGrid({style}: {style?: CSSProperties}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame();
  const map = getBeatMap("main");
  const [zoomCue, labelCue] = CUES_06_GRID;
  const land = cueFrameOf(map, labelCue) - cueFrameOf(map, zoomCue);
  const keys = useMemo(() => gridCameraKeys(land), [land]);
  const handoff = showcaseHandoffFrame();
  const [tiles, setTiles] = useState<HTMLCanvasElement[] | null>(null);

  useLayoutEffect(() => {
    setTiles(Array.from({length: COLS * ROWS}, (_, index) => {
      const theme = GRID_THEMES[index % GRID_THEMES.length];
      const tile = document.createElement("canvas");
      tile.width = TILE_W;
      tile.height = TILE_H;
      const ctx = tile.getContext("2d")!;
      const tileFrame = index === HANDOFF_TILE ? handoff : 24;
      drawThemeLayer(ctx, theme, SHOWCASE_BACKDROP, tileFrame, TILE_W, TILE_H);
      // The wordmark is drawn from the kit's logo core at ~60 px, no button at this size.
      const logo = createLogoCanvas({theme, particles: false, bounce: true, shine: true});
      logo.draw(tileFrame * (1000 / 30));
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(logo.canvas, Math.round((TILE_W - WORD_W) / 2), Math.round((TILE_H - WORD_H) / 2), WORD_W, WORD_H);
      return tile;
    }));
  }, [handoff]);

  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !tiles) return;
    const camera = cameraAt(keys, frame);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#080b19";
    ctx.fillRect(0, 0, VERTICAL_W, VERTICAL_H);
    ctx.strokeStyle = "#5e6683";
    tiles.forEach((tile, index) => {
      const {x, y} = tileAt(index);
      const x0 = Math.round(camera.x + x * camera.zoom);
      const y0 = Math.round(camera.y + y * camera.zoom);
      const x1 = Math.round(camera.x + (x + TILE_W) * camera.zoom);
      const y1 = Math.round(camera.y + (y + TILE_H) * camera.zoom);
      if (x1 < 0 || y1 < 0 || x0 > VERTICAL_W || y0 > VERTICAL_H) return;
      ctx.drawImage(tile, x0, y0, x1 - x0, y1 - y0);
      ctx.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
    });
  }, [tiles, keys, frame]);

  const focus = Math.max(0, Math.min(1, (frame - land) / BLUR_IN));
  return (
    <AbsoluteFill style={{background: "#080b19", ...style}}>
      <canvas ref={canvas} width={VERTICAL_W} height={VERTICAL_H}
        style={{
          position: "absolute", inset: 0, width: VERTICAL_W, height: VERTICAL_H, imageRendering: "pixelated",
          filter: focus > 0 ? `blur(${(1.5 * focus).toFixed(2)}px) brightness(${(1 - 0.35 * focus).toFixed(2)})` : undefined,
        }} />
      {frame >= land && <Label text="50+ more themes" x={VERTICAL_W / 2} y={LABEL_TOP} scale={5} center color="#ffd34d"
        style={{filter: "drop-shadow(0 2px 0 #080b19) drop-shadow(0 -2px 0 #080b19) drop-shadow(2px 0 0 #080b19) drop-shadow(-2px 0 0 #080b19)"}} />}
      <PixelFlash at={land} duration={5} color="#fff6dc" opacity={0.3} />
      <ParticleBurst at={land} duration={24} x={VERTICAL_W / 2} y={VERTICAL_H / 2} count={90}
        colors={themeBurstColors("golden")} seed="06-grid-more" />
    </AbsoluteFill>
  );
}
