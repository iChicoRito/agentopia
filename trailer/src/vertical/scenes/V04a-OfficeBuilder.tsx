// Scene 04 Part A, vertical edition (9:16). The same Office Builder, re-laid out for the 540x960 design canvas:
// the hero screen fills the width at y=170 while it builds Garage Startup, then the camera eases out, without a
// cut, to the 3x3 wall of 540x620 screens (1620x1860 at 1/3). The landscape scene and this one share the plan,
// the script and the builder screen, so the build stays on the main cut's beats.
import {useMemo} from "react";
import {AbsoluteFill, useCurrentFrame} from "remotion";
import {PixelFlash} from "../../effects/pixelVfx.tsx";
import {cameraAt} from "../../office/camera.ts";
import {useOfficeAssets} from "../../office/useOfficeAssets.ts";
import type {SceneProps} from "../../types.ts";
import {BuilderScreen} from "../../scenes/04a/BuilderScreen.tsx";
import {buildPlan, PORTRAIT, type PanelItem} from "../../scenes/04a/plan.ts";
import {builderScript, GRID_OFFICES, HERO, screenAt} from "../../scenes/04a/script.ts";
import {VERTICAL_H, VERTICAL_W} from "../design.ts";

const BG = "#0b1020";
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Six background swatches: five other offices on the wall and this office's own, placed so the cursor travels. */
function themes(office: string, index: number): {items: PanelItem[]; pick: number} {
  const items: PanelItem[] = GRID_OFFICES.filter((o) => o !== office).slice(0, PORTRAIT.page - 1).map((o) => ({kind: "pattern", office: o}));
  const pick = index % PORTRAIT.page;
  items.splice(pick, 0, {kind: "pattern", office});
  return {items, pick};
}

export default function V04a({startFrame}: SceneProps) {
  const frame = useCurrentFrame();
  const assets = useOfficeAssets();
  const scene = useMemo(() => {
    if (!assets) return null;
    const script = builderScript("main", startFrame, PORTRAIT);
    const screens = script.screens.map((s) => ({
      ...s,
      plan: buildPlan({map: assets.offices[s.office].map, tiles: assets.tiles, phases: s.phases, setup: s.setup, themes: themes(s.office, s.index), layout: PORTRAIT}),
    }));
    return {script, screens};
  }, [assets, startFrame]);
  if (!assets || !scene) return <AbsoluteFill style={{backgroundColor: BG}} />;

  const camera = cameraAt(scene.script.cameraKeys, frame, {width: VERTICAL_W, height: VERTICAL_H});
  // The camera starts easing out to the wall here; before it, the hero screen is the whole shot, so the wall's
  // rows cannot peek into the 170px margins. From here the other eight screens fade in as the camera moves.
  const zoomKey = scene.script.cameraKeys[1];
  const zoomStart = zoomKey.at - (zoomKey.move ?? 0);
  const wallFade = clamp01((frame - zoomStart + 1) / 6);
  // Whole design px: the vertical stage scales this layer 2x at the final 1080x1920 output.
  const x = Math.round(camera.x);
  const y = Math.round(camera.y);
  const k = camera.zoom;
  return (
    <AbsoluteFill style={{backgroundColor: BG, overflow: "hidden"}}>
      <div style={{position: "absolute", left: 0, top: 0, transformOrigin: "0 0", transform: `translate(${x}px, ${y}px) scale(${k})`}}>
        {scene.screens.map((s) => {
          const hero = s.index === HERO;
          if (!hero && frame < zoomStart) return null;
          const p = screenAt(s.index, PORTRAIT);
          const left = x + p.x * k;
          const top = y + p.y * k;
          // Screens outside the 540x960 frame are not drawn.
          if (left >= VERTICAL_W || top >= VERTICAL_H || left + PORTRAIT.screen.w * k <= 0 || top + PORTRAIT.screen.h * k <= 0) return null;
          return (
            <div key={s.office} style={{position: "absolute", left: p.x, top: p.y, width: PORTRAIT.screen.w, height: PORTRAIT.screen.h, opacity: hero ? 1 : wallFade}}>
              <BuilderScreen assets={assets} office={s.office} plan={s.plan} frame={frame} pulse={scene.script.pulse} layout={PORTRAIT} />
            </div>
          );
        })}
      </div>
      {scene.script.pulse !== null ? <PixelFlash at={scene.script.pulse} duration={6} opacity={0.16} /> : null}
    </AbsoluteFill>
  );
}
