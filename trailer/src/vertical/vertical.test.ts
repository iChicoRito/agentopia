// Node-only checks for the 9:16 cut: the shared main timeline, the portrait design canvas and the
// vertical scene manifest. Nothing here renders a component.
import assert from "node:assert/strict";
import test from "node:test";
import {MAIN_SCENES, mainSegments, mainTimeline} from "../cuts/main.ts";
import {compositionFrames, cueFrame, getBeatMap} from "../timing/map.ts";
import {overlayCues} from "../effects/cues.ts";
import {LEGAL_BOTTOM, SAFE, VERTICAL_H, VERTICAL_OUTPUT, VERTICAL_SIZES, VERTICAL_W} from "./design.ts";
import {VERTICAL_SCENE_IDS} from "./scenes/manifest.ts";

const map = getBeatMap("main");
const frameOf = (ref: Parameters<typeof cueFrame>[1]) => cueFrame(map, ref);

/** The main story order and the continuous segment plan the 16:9 and 9:16 cuts share. */
const EXPECTED_STARTS = [0, 280, 612, 889, 1110, 1498, 1705, 2273, 2523];
const EXPECTED_DURATIONS = [280, 332, 277, 221, 388, 207, 568, 250, 327];

const segmentOf = (scene: string) => {
  const segment = mainSegments.find((entry) => entry.scene === scene);
  assert.ok(segment, `no main segment for scene ${scene}`);
  return segment;
};
const endOf = (segment: (typeof mainSegments)[number]) => segment.startFrame + segment.durationInFrames;

test("the main cut is 2850 frames and the continuous segments cover all of it", () => {
  assert.equal(compositionFrames("main"), 2850);
  assert.equal(map.durationFrames, 2649, "the soundtrack ends before the end card's silent tail");
  assert.equal(mainSegments.length, MAIN_SCENES.length);
  assert.deepEqual(mainSegments.map((segment) => segment.scene), [...MAIN_SCENES]);
  assert.deepEqual(mainSegments.map((segment) => segment.startFrame), EXPECTED_STARTS);
  assert.deepEqual(mainSegments.map((segment) => segment.durationInFrames), EXPECTED_DURATIONS);
  assert.deepEqual(mainSegments.map((segment) => frameOf(segment.startRef)), EXPECTED_STARTS,
    "every segment starts on its shared cue");

  for (const [index, segment] of mainSegments.entries()) {
    assert.equal(segment.playback, "live", `${segment.scene} is live`);
    assert.ok(segment.durationInFrames > 0, `${segment.scene} has a positive duration`);
    assert.equal(segment.startFrame, index === 0 ? 0 : endOf(mainSegments[index - 1]),
      `${segment.scene} starts where the previous segment ends`);
  }
  assert.equal(endOf(mainSegments.at(-1)!), compositionFrames("main"), "the end card fills the tail");
  assert.deepEqual(mainTimeline.segments, mainSegments, "the vertical timeline uses the continuous segments");
});

test("the theme grid and recap windows sit inside the scenes and hand over on segment boundaries", () => {
  const gridStart = frameOf(overlayCues.gridStart);
  const gridEnd = frameOf(overlayCues.gridEnd);
  const recapStart = frameOf(overlayCues.recapStart);
  const recapEnd = frameOf(overlayCues.recapEnd);

  const themeBlitz = segmentOf("06");
  const finale = segmentOf("07b");
  const endCard = segmentOf("08");
  assert.ok(gridStart >= themeBlitz.startFrame && gridEnd <= endOf(themeBlitz),
    `theme grid ${gridStart}..${gridEnd} sits inside 06 ${themeBlitz.startFrame}..${endOf(themeBlitz)}`);
  assert.ok(recapStart >= finale.startFrame && recapEnd <= endOf(finale),
    `recap ${recapStart}..${recapEnd} sits inside 07b ${finale.startFrame}..${endOf(finale)}`);
  assert.equal(gridEnd, finale.startFrame, "the grid hands over to 07b on the 07b start");
  assert.equal(recapEnd, endCard.startFrame, "the recap hands over to 08 on the 08 start");
  assert.ok(gridStart < gridEnd && recapStart < recapEnd, "both overlay windows have a length");
  assert.ok(gridEnd <= recapStart, "the grid clears before the recap starts");
});

test("the portrait design canvas and safe areas are valid", () => {
  assert.deepEqual([VERTICAL_W, VERTICAL_H], [540, 960]);
  assert.equal(VERTICAL_W * 16, VERTICAL_H * 9, "540x960 is exactly 9:16");
  assert.deepEqual(SAFE, {left: 24, right: 516, top: 60, bottom: 800});
  assert.ok(SAFE.left > 0 && SAFE.left < SAFE.right && SAFE.right < VERTICAL_W, "SAFE has a horizontal box inside the canvas");
  assert.ok(SAFE.top > 0 && SAFE.top < SAFE.bottom && SAFE.bottom < VERTICAL_H, "SAFE has a vertical box inside the canvas");
  assert.ok(SAFE.bottom < LEGAL_BOTTOM && LEGAL_BOTTOM < VERTICAL_H, "the legal line sits below SAFE and inside the canvas");
  assert.deepEqual(VERTICAL_OUTPUT, {width: 1080, height: 1920});

  for (const [name, size] of Object.entries(VERTICAL_SIZES)) {
    assert.ok(size.width > 0 && size.height > 0, `${name} has a size`);
    assert.equal(size.width * VERTICAL_H, size.height * VERTICAL_W, `${name} keeps the 9:16 aspect`);
  }
  assert.deepEqual(VERTICAL_SIZES.final, VERTICAL_OUTPUT, "the final size is the 1080x1920 output");
  assert.deepEqual(VERTICAL_SIZES.preview, {width: VERTICAL_W, height: VERTICAL_H}, "the preview is the design canvas");
  assert.deepEqual(VERTICAL_SIZES.hd720, {width: 720, height: 1280}, "the responsive proof is 720x1280");
});

test("the vertical scene manifest covers every main scene, in story order", () => {
  assert.equal(new Set(VERTICAL_SCENE_IDS).size, VERTICAL_SCENE_IDS.length, "no duplicate vertical scene id");
  assert.deepEqual([...VERTICAL_SCENE_IDS], [...MAIN_SCENES], "the vertical cut follows the main story order");
  for (const scene of MAIN_SCENES) {
    assert.ok(VERTICAL_SCENE_IDS.includes(scene), `the vertical cut is missing scene ${scene}`);
  }
  for (const scene of VERTICAL_SCENE_IDS) {
    assert.ok(MAIN_SCENES.includes(scene), `vertical scene ${scene} is not a main scene`);
  }
});
