import assert from "node:assert/strict";
import test from "node:test";
import { sceneRamp } from "../../../src/ui/logo/kit/agentopia-logo.js";
import { mainSceneStarts, overlayCues } from "../effects/cues.ts";
import { cueFrame, getBeatMap } from "../timing/map.ts";
import { GRID_THEMES, SHOWCASE_BACKDROP, SHOWCASE_THEMES, showcaseHandoffFrame } from "./blitz.ts";
import { themePixels } from "./themeFrame.ts";

/** A ramp colour as the opaque pixel the kit writes (the same packing as `composeMatched`). */
const pack = ([r, g, b]: readonly number[]) => (((255 << 24) | (b << 16) | (g << 8) | r) >>> 0);

test("the showcase paints the kit's moving matched backdrop", () => {
  assert.equal(SHOWCASE_BACKDROP, "moving-matched");
});

test("each showcase theme's backdrop is drawn from its own matched ramp", () => {
  const frames = SHOWCASE_THEMES.map((theme) => {
    const allowed = new Set(sceneRamp(theme).map(pack));
    const pixels = themePixels(theme, "moving-matched", 0, 64, 36);
    for (const pixel of pixels) {
      assert.ok(allowed.has(pixel), `${theme} has a colour outside its gradient ramp`);
      assert.equal(pixel >>> 24, 255, `${theme} has a transparent pixel`);
    }
    return pixels;
  });
  assert.notDeepEqual(frames[0], frames[1], "two themes share the same backdrop pixels");
});

test("the grid handoff continues the showcase's last local frame", () => {
  const map = getBeatMap("main");
  const sceneStart = cueFrame(map, mainSceneStarts["06"]);
  const gridStart = cueFrame(map, overlayCues.gridStart);
  // The grid's frame 0 is the frame the showcase would have painted next, so its first tile has no phase jump.
  assert.equal(showcaseHandoffFrame(), gridStart - sceneStart);
  assert.equal(sceneStart + showcaseHandoffFrame(), gridStart);
  // The zoom starts on the grid's first showcase tile: the last showcase theme.
  assert.equal(GRID_THEMES[SHOWCASE_THEMES.length - 1], SHOWCASE_THEMES.at(-1));
});
