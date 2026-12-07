import { useLayoutEffect, useMemo, useRef } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { PixelFlash, SparkShower } from "../effects/pixelVfx.tsx";
import { BLITZ_SLOTS, CUT_THEMES, SHOWCASE_BACKDROP } from "../kit/blitz.ts";
import { CUES_06_LEADIN } from "../kit/cues.ts";
import { KitStinger } from "../kit/KitStinger.tsx";
import { cueFrameOf, resolveCues, cueById } from "../kit/sceneTiming.ts";
import { titlePainter, useTitleRoomPlates } from "../kit/titleComposition.ts";
import { getBeatMap } from "../timing";
import type { SceneProps } from "../types";

export default function ThemeBlitz({ cut, startFrame, durationInFrames }: SceneProps) {
  const frame = useCurrentFrame();
  const abs = startFrame + frame;
  const map = getBeatMap(cut);
  const main = cut === "main";
  const end = startFrame + durationInFrames;
  const schedule = useMemo(() => {
    if (main) return BLITZ_SLOTS.map(slot => ({ ...slot, frame: cueFrameOf(map, { id: slot.theme, ...slot }) }));

    const beats = map.beats.filter(beat => beat.frame >= startFrame && beat.frame < end);
    const frames = [...new Set([startFrame, ...beats.map(beat => beat.frame)])];
    return frames.map((frame, index) => ({
      ...CUT_THEMES[index % CUT_THEMES.length],
      frame,
    }));
  }, [main, map, startFrame, end]);

  const index = Math.max(0, schedule.findLastIndex(slot => slot.frame <= abs));
  const slot = schedule[index];
  const next = schedule[index + 1];
  const previous = schedule[index - 1];
  const canvas = useRef<HTMLCanvasElement>(null);
  const paint = useRef<ReturnType<typeof titlePainter> | null>(null);
  const ready = useTitleRoomPlates();
  useLayoutEffect(() => {
    if (ready) paint.current = titlePainter(slot.theme, 2, SHOWCASE_BACKDROP);
  }, [ready, slot.theme]);
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx && ready) paint.current?.(ctx, frame);
  }, [ready, slot.theme, frame]);

  // Leave at least half of every slot clean, including at the fastest subdivisions.
  const nextGap = (next?.frame ?? end) - slot.frame;
  const prevGap = previous ? slot.frame - previous.frame : nextGap;
  const outgoing = Math.min(8, Math.floor(nextGap / 4));
  const incoming = Math.min(8, Math.floor(prevGap / 4));
  const approaching = next && abs >= next.frame - outgoing;
  const transition = approaching ? next : slot;
  const before = approaching ? outgoing : incoming;
  const after = approaching
    ? Math.min(8, Math.floor(((schedule[index + 2]?.frame ?? end) - next.frame) / 4))
    : outgoing;

  const leadIn = main ? resolveCues(map, CUES_06_LEADIN) : [];
  const pickup = main ? cueById(leadIn, "pickup") : -1;
  const drop = main ? cueById(leadIn, "blitz") : -1;

  return (
    <AbsoluteFill style={{ background: "#070a16", overflow: "hidden" }}>
      <canvas ref={canvas} width={960} height={540}
        style={{ position: "absolute", inset: 0, width: 960, height: 540, imageRendering: "pixelated" }} />
      <KitStinger theme={transition.theme} startFrame={transition.frame - before}
        cutFrame={transition.frame} endFrame={transition.frame + after}
        frame={abs} opacity={after <= 2 ? 0.58 : 0.78} />
      {main && <>
        <SparkShower at={pickup - startFrame} x={360} y={360} speed={4} duration={12} seed="theme-pickup-left" />
        <SparkShower at={pickup - startFrame} x={600} y={360} speed={4} duration={12} seed="theme-pickup-right" />
        <PixelFlash at={drop - startFrame} opacity={0.15} />
      </>}
    </AbsoluteFill>
  );
}
