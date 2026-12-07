import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ParticleBurst } from "../effects";
import { PixelFlash } from "../effects/pixelVfx.tsx";
import { GRID_THEMES, SHOWCASE_BACKDROP, SHOWCASE_THEMES, showcaseHandoffFrame } from "../kit/blitz.ts";
import { CUES_06_GRID } from "../kit/cues.ts";
import { Label } from "../kit/Label.tsx";
import { cueFrameOf } from "../kit/sceneTiming.ts";
import { titlePainter, useTitleRoomPlates } from "../kit/titleComposition.ts";
import { themeBurstColors } from "../kit/themeFrame.ts";
import { cameraAt, type CameraKey } from "../office/camera.ts";
import { getBeatMap } from "../timing";

// A wall of title rooms that fills the frame (prompt-24): 9x8 tiles of 16:9, cropped a little at the sides.
// 72 tiles cycle the 65 themes, so seven repeat at the end of the wall.
const COLS = 9;
const ROWS = 8;
const TILE_W = 112;
const TILE_H = 63;
const GAP_X = 4;
const GAP_Y = 4;
const LEFT = Math.floor((960 - (COLS * TILE_W + (COLS - 1) * GAP_X)) / 2);
const TOP = Math.floor((540 - (ROWS * TILE_H + (ROWS - 1) * GAP_Y)) / 2);
/** Frames the blur and dim take to settle once the label lands. */
const BLUR_IN = 6;
/** The tile the zoom starts on: the last showcase theme (the grid begins with the showcase order). */
const HANDOFF_TILE = SHOWCASE_THEMES.length - 1;
const tileAt = (index: number) => ({
  x: LEFT + (index % COLS) * (TILE_W + GAP_X),
  y: TOP + Math.floor(index / COLS) * (TILE_H + GAP_Y),
});

/** The zoom-out: from the last showcase theme filling the frame to every theme at once, landing on the label. */
export function gridCameraKeys(land: number): CameraKey[] {
  const last = tileAt(HANDOFF_TILE);
  const zoom = 540 / TILE_H;
  const start = { zoom, x: 480 - (last.x + TILE_W / 2) * zoom, y: 270 - (last.y + TILE_H / 2) * zoom };
  return [{ at: 0, camera: start }, { at: land, camera: { zoom: 1, x: 0, y: 0 }, move: land }];
}

/**
 * Scene 06's close: every theme's title room as a tile on a wall that fills the frame. The camera starts on the last
 * showcase theme and eases out over the whole wall; on the final hit the wall blurs and dims a little and
 * "50+ more themes" lands in the centre (prompt-24). Mounted from the grid-zoom cue.
 */
export default function ThemeGrid({ style }: { style?: CSSProperties }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame();
  const map = getBeatMap("main");
  const [zoomCue, labelCue] = CUES_06_GRID;
  const land = cueFrameOf(map, labelCue) - cueFrameOf(map, zoomCue);
  const keys = useMemo(() => gridCameraKeys(land), [land]);
  const ready = useTitleRoomPlates();
  const handoff = showcaseHandoffFrame();
  const [tiles, setTiles] = useState<HTMLCanvasElement[] | null>(null);
  useLayoutEffect(() => {
    if (!ready) return;
    setTiles(Array.from({ length: COLS * ROWS }, (_, index) => GRID_THEMES[index % GRID_THEMES.length]).map((theme, index) => {
      const tile = document.createElement("canvas");
      tile.width = 480;
      tile.height = 270;
      // The zoom opens on the tile that was live when the blitz ended; paint it at the handoff frame so the
      // moving matched background continues instead of jumping.
      const tileFrame = index === HANDOFF_TILE ? handoff : 24;
      titlePainter(theme, 1, SHOWCASE_BACKDROP)(tile.getContext("2d")!, tileFrame);
      return tile;
    }));
  }, [ready, handoff]);
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !tiles) return;
    const camera = cameraAt(keys, frame);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#080b19";
    ctx.fillRect(0, 0, 960, 540);
    ctx.strokeStyle = "#5e6683";
    tiles.forEach((tile, index) => {
      const { x, y } = tileAt(index);
      const x0 = Math.round(camera.x + x * camera.zoom);
      const y0 = Math.round(camera.y + y * camera.zoom);
      const x1 = Math.round(camera.x + (x + TILE_W) * camera.zoom);
      const y1 = Math.round(camera.y + (y + TILE_H) * camera.zoom);
      if (x1 < 0 || y1 < 0 || x0 > 960 || y0 > 540) return;
      ctx.drawImage(tile, x0, y0, x1 - x0, y1 - y0);
      ctx.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
    });
  }, [tiles, keys, frame]);

  const focus = Math.max(0, Math.min(1, (frame - land) / BLUR_IN));
  return (
    <AbsoluteFill style={{ background: "#080b19", ...style }}>
      <canvas ref={canvas} width={960} height={540}
        style={{
          position: "absolute", inset: 0, width: 960, height: 540, imageRendering: "pixelated",
          filter: focus > 0 ? `blur(${(1.5 * focus).toFixed(2)}px) brightness(${(1 - 0.35 * focus).toFixed(2)})` : undefined,
        }} />
      {frame >= land && <Label text="50+ more themes" x={480} y={243} scale={6} center color="#ffd34d"
        style={{ filter: "drop-shadow(0 2px 0 #080b19) drop-shadow(0 -2px 0 #080b19) drop-shadow(2px 0 0 #080b19) drop-shadow(-2px 0 0 #080b19)" }} />}
      <PixelFlash at={land} duration={5} color="#fff6dc" opacity={0.3} />
      <ParticleBurst at={land} duration={24} x={480} y={270} count={90} colors={themeBurstColors("golden")} seed="06-grid-more" />
    </AbsoluteFill>
  );
}
