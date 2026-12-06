// Scene 04 Part A, Office Builder (the user's direction, 2026-12-06): a stylised builder, not the app's GUI and
// not a recording. One builder screen builds Garage Startup on the beat; the camera then eases out, without a
// cut, to a 3x3 wall of builder screens, each building another trailer office at the same time.
import {useMemo} from "react";
import {AbsoluteFill, useCurrentFrame} from "remotion";
import {PixelFlash} from "../effects/pixelVfx.tsx";
import {cameraAt} from "../office/camera.ts";
import {useOfficeAssets} from "../office/useOfficeAssets.ts";
import type {SceneProps} from "../types.ts";
import {BuilderScreen} from "./04a/BuilderScreen.tsx";
import {buildPlan, PAGE, SCREEN, type PanelItem} from "./04a/plan.ts";
import {builderScript, GRID_OFFICES, screenAt} from "./04a/script.ts";

const BG = "#0b1020";

/** Six background swatches: five other offices on the wall and this office's own, placed so the cursor travels. */
function themes(office: string, index: number): {items: PanelItem[]; pick: number} {
  const items: PanelItem[] = GRID_OFFICES.filter((o) => o !== office).slice(0, PAGE - 1).map((o) => ({kind: "pattern", office: o}));
  const pick = index % PAGE;
  items.splice(pick, 0, {kind: "pattern", office});
  return {items, pick};
}

export default function OfficeBuilder({cut, startFrame}: SceneProps) {
  const frame = useCurrentFrame();
  const assets = useOfficeAssets();
  const scene = useMemo(() => {
    if (!assets) return null;
    const script = builderScript(cut, startFrame);
    const screens = script.screens.map((s) => ({
      ...s,
      plan: buildPlan({map: assets.offices[s.office].map, tiles: assets.tiles, phases: s.phases, setup: s.setup, themes: themes(s.office, s.index)}),
    }));
    return {script, screens};
  }, [assets, cut, startFrame]);
  if (!assets || !scene) return <AbsoluteFill style={{backgroundColor: BG}} />;

  const camera = cameraAt(scene.script.cameraKeys, frame);
  // Half a design px is one output px.
  const x = Math.round(camera.x * 2) / 2;
  const y = Math.round(camera.y * 2) / 2;
  const k = camera.zoom;
  return (
    <AbsoluteFill style={{backgroundColor: BG, overflow: "hidden"}}>
      <div style={{position: "absolute", left: 0, top: 0, transformOrigin: "0 0", transform: `translate(${x}px, ${y}px) scale(${k})`}}>
        {scene.screens.map((s) => {
          const p = screenAt(s.index);
          const left = x + p.x * k;
          const top = y + p.y * k;
          // Screens outside the frame are not drawn.
          if (left >= 960 || top >= 540 || left + SCREEN.w * k <= 0 || top + SCREEN.h * k <= 0) return null;
          return (
            <div key={s.office} style={{position: "absolute", left: p.x, top: p.y, width: SCREEN.w, height: SCREEN.h}}>
              <BuilderScreen assets={assets} office={s.office} plan={s.plan} frame={frame} pulse={scene.script.pulse} />
            </div>
          );
        })}
      </div>
      {scene.script.pulse !== null ? <PixelFlash at={scene.script.pulse} duration={6} opacity={0.16} /> : null}
    </AbsoluteFill>
  );
}
