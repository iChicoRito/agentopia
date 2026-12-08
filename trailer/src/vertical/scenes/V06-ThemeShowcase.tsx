// Vertical scene 06 — Theme showcase. The same BLITZ_SLOTS schedule and KitStinger transition
// logic as the 16:9 ThemeBlitz, but the title room is rebuilt natively for 540x960: the moving
// matched backdrop, the wordmark at scale 2, the subtitle and the START button. The pickup sparks
// and the drop flash stay.
import {useMemo} from "react";
import {AbsoluteFill, useCurrentFrame} from "remotion";
import {PixelFlash, SparkShower} from "../../effects/pixelVfx.tsx";
import {BLITZ_SLOTS, CUT_THEMES, SHOWCASE_BACKDROP} from "../../kit/blitz.ts";
import {CUES_06_LEADIN} from "../../kit/cues.ts";
import {KitButton} from "../../kit/KitButton.tsx";
import {KitStinger} from "../../kit/KitStinger.tsx";
import {KitSubtitle, subtitlePlacement} from "../../kit/KitSubtitle.tsx";
import {KitWordmark} from "../../kit/KitWordmark.tsx";
import {ThemeStage} from "../../kit/ThemeStage.tsx";
import {cueById, cueFrameOf, resolveCues} from "../../kit/sceneTiming.ts";
import {getBeatMap} from "../../timing/index.ts";
import type {SceneProps} from "../../types.ts";
import {VERTICAL_H, VERTICAL_W} from "../design.ts";

/** The portrait title room: wordmark top-left, subtitle centred under it, START lower down. */
const WORDMARK = {left: 20, top: 300, scale: 2} as const;
const SUBTITLE_SCALE = 3;
const CENTRE_X = VERTICAL_W / 2;
const BUTTON_TOP = 640;
/** The subtitle's top under the wordmark; its width is centred on the canvas separately. */
const SUBTITLE_TOP = subtitlePlacement(WORDMARK.left, WORDMARK.top, WORDMARK.scale).top;

/** One title screen per theme, animated by the scene's local frame exactly as the landscape titlePainter is. */
function TitleRoom({theme, frame}: {theme: string; frame: number}) {
  return <>
    <ThemeStage theme={theme} layer={SHOWCASE_BACKDROP} width={VERTICAL_W} height={VERTICAL_H} />
    <div style={{position: "absolute", inset: 0, background: "rgba(7,10,22,0.14)"}} />
    <KitWordmark theme={theme} scale={WORDMARK.scale} frame={frame} particles="seeded"
      style={{left: WORDMARK.left, top: WORDMARK.top}} />
    <KitSubtitle theme={theme} scale={SUBTITLE_SCALE} frame={frame}
      style={{left: CENTRE_X, top: SUBTITLE_TOP, transform: "translateX(-50%)"}} />
    <KitButton theme={theme} scale={3} frame={frame}
      style={{left: CENTRE_X, top: BUTTON_TOP, transform: "translateX(-50%)"}} />
  </>;
}

export default function VerticalThemeShowcase({cut, startFrame, durationInFrames}: SceneProps) {
  const frame = useCurrentFrame();
  const abs = startFrame + frame;
  const map = getBeatMap(cut);
  const main = cut === "main";
  const end = startFrame + durationInFrames;
  const schedule = useMemo(() => {
    if (main) return BLITZ_SLOTS.map(slot => ({...slot, frame: cueFrameOf(map, {id: slot.theme, ...slot})}));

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
    <AbsoluteFill style={{background: "#070a16", overflow: "hidden"}}>
      <TitleRoom theme={slot.theme} frame={frame} />
      <KitStinger theme={transition.theme} startFrame={transition.frame - before}
        cutFrame={transition.frame} endFrame={transition.frame + after}
        width={VERTICAL_W} height={VERTICAL_H} frame={abs}
        opacity={after <= 2 ? 0.58 : 0.78} />
      {main && <>
        <SparkShower at={pickup - startFrame} x={150} y={480} speed={4} duration={12} seed="theme-pickup-left" />
        <SparkShower at={pickup - startFrame} x={390} y={480} speed={4} duration={12} seed="theme-pickup-right" />
        <PixelFlash at={drop - startFrame} opacity={0.15} />
      </>}
    </AbsoluteFill>
  );
}
