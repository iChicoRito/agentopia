import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {cueFrame, getBeatMap} from "../timing/map.ts";
import {cameraAt, DESIGN_H, DESIGN_W} from "../office/camera.ts";
import {mapBounds, tileToScreen} from "../office/iso.ts";
import type {SceneCue} from "../kit/types.ts";
import {CUES_04B} from "../kit/cues.ts";
import {finaleCues} from "../effects/cues.ts";
import {SCENE_02_OFFICES, shotCameraKeys, ZOOM_BEATS} from "./02/script.ts";
import {ACTIVITY, SCENE_03B_LIVE} from "./03b/script.ts";
import {INTEGRATION_BEATS} from "./04b/script.ts";
import {cameraFor, NEIGHBOURHOOD, officeOrigin, zoomAt} from "./07b/plan.ts";

const map = getBeatMap("main");
const frameOf = (ref: Parameters<typeof cueFrame>[1]) => cueFrame(map, ref);
const at = (bar: number, beatInBar = 1) => frameOf({kind: "barBeat", bar, beatInBar});
/** The same bar/beat resolution as kit/sceneTiming.ts, without loading Remotion components in Node. */
const sceneFrame = (cue: SceneCue): number => {
  if (cue.hit) return frameOf({kind: "hit", id: cue.hit});
  if (cue.section) return frameOf({kind: "section", id: cue.section});
  if (cue.bar === undefined) throw new Error(`Cue ${cue.id} has no bar, hit or section`);
  return frameOf({kind: "barBeat", bar: cue.bar, beatInBar: cue.beatInBar ?? 1, half: cue.half});
};
const resolved = (cues: readonly SceneCue[]) => Object.fromEntries(cues.map((cue) => [cue.id, sceneFrame(cue)]));

test("scene 02 shows three offices, two bars each, zooming in and out on the beat around the centred office", () => {
  assert.equal(SCENE_02_OFFICES.length, 3);
  assert.equal(new Set(SCENE_02_OFFICES.map((shot) => shot.office)).size, 3);
  let previous = 280;
  for (const shot of SCENE_02_OFFICES) {
    const from = frameOf(shot.from);
    const to = frameOf(shot.to);
    assert.equal(from, previous, `${shot.office} starts where the last shot ends`);
    assert.ok(to - from >= 100, `${shot.office} keeps two bars`);
    previous = to;
    const beats = map.beats.filter((beat) => beat.frame >= from && beat.frame < to).map((beat) => beat.frame - from);
    assert.equal(beats.length, 8);
    const keys = shotCameraKeys(shot, {width: 10, height: 10}, beats);
    assert.equal(keys.length, 1 + ZOOM_BEATS.length, "the fit, then two zooms in and two out");
    assert.deepEqual(keys.slice(1).map((key) => key.at), ZOOM_BEATS.map((step) => beats[step.beat]), "zooms land on beats");
    assert.deepEqual(keys[0].camera, keys[2].camera, "each zoom-out returns to the centred office");
    assert.ok(keys[1].camera.zoom > keys[0].camera.zoom && keys[3].camera.zoom > keys[0].camera.zoom);
    for (const key of keys) {
      assert.ok(Number.isInteger(key.at) && Number.isInteger(key.move ?? 0), "whole frames");
      assert.ok(Number.isInteger(key.camera.zoom), "whole zoom at rest");
      assert.ok(Number.isInteger(key.camera.x) && Number.isInteger(key.camera.y), "whole pixels");
    }
    for (let f = 0; f < to - from; f++) {
      const camera = cameraAt(keys, f);
      assert.ok(Number.isFinite(camera.x) && Number.isFinite(camera.y) && camera.zoom > 0, `${shot.office}: camera at frame ${f}`);
    }
  }
  assert.equal(previous, 612, "the last shot ends on the scene cut");
});

test("scene 03b is one live office for the whole scene, its activity on beats the office shows", () => {
  assert.equal(SCENE_03B_LIVE.length, 1);
  assert.equal(frameOf(SCENE_03B_LIVE[0].from), 889);
  assert.equal(frameOf(SCENE_03B_LIVE[0].to), 1110);
  // The builder stinger covers bar 20: every activity lands before it.
  const lastBeat = Math.max(...ACTIVITY.map((step) => step.beat));
  assert.ok(map.beats.find((b) => b.frame >= 889)!.index + lastBeat < map.beats.find((b) => b.frame >= at(20))!.index);
});

test("scene 04 Part B, the Integrations page, keeps its steps on the cue table's beats", () => {
  const cues = resolved(CUES_04B);
  const beats = map.beats.filter((b) => b.frame >= 1498 && b.frame < 1705).map((b) => b.frame);
  assert.equal(beats[INTEGRATION_BEATS.window], cues["04b-window"]);
  assert.equal(beats[INTEGRATION_BEATS.cards[0]], cues["04b-cards"]);
  assert.equal(beats[INTEGRATION_BEATS.follow[0]], cues["04b-follow"]);
  assert.equal(beats[INTEGRATION_BEATS.scroll[0]], cues["04b-scroll"]);
  assert.ok(INTEGRATION_BEATS.more + 1 < beats.length, "the desktop apps land before the cut");
  assert.equal(cues["04b-cut"], 1705);
});

test("scene 07b brings eight neighbours in on separate beats before the recap", () => {
  assert.deepEqual(NEIGHBOURHOOD.map((plot) => plot.block), [
    [0, 0], [0, -1], [-1, 0], [1, 0], [0, 1], [-1, 1], [1, -1], [-1, -1], [1, 1],
  ]);
  let previous = 2272;
  for (const plot of NEIGHBOURHOOD) {
    assert.ok(plot.at, `${plot.office} needs an entrance cue`);
    const frame = frameOf(plot.at);
    assert.ok(frame > previous && frame <= at(44, 4), `${plot.office} has room to finish its entrance`);
    assert.ok(map.beats.some((beat) => beat.frame === frame), `${plot.office} enters on a measured beat`);
    previous = frame;
  }
});

test("scene 07b accelerates to a camera view that fits nine offices with gaps between their floors", () => {
  const length = frameOf(finaleCues.cut) - 2273;
  const zooms = Array.from({length: 5}, (_, i) => zoomAt((i * (length - 1)) / 4, length));
  const steps = zooms.slice(1).map((zoom, index) => zooms[index] - zoom);
  assert.ok(steps.every((step, i) => step > (steps[i - 1] ?? 0)), "the zoom-out accelerates across the whole shot");
  const camera = cameraFor(zooms.at(-1)!);
  const floors = NEIGHBOURHOOD.map((plot) => {
    const {width, height} = JSON.parse(readFileSync(new URL(`../../offices/${plot.office}.tmj`, import.meta.url), "utf8"));
    const [tx, ty] = officeOrigin(plot, {width, height});
    const origin = tileToScreen(tx, ty);
    const bounds = mapBounds(width, height);
    const x = camera.x + (origin.x + bounds.x) * camera.zoom;
    const y = camera.y + (origin.y + bounds.y) * camera.zoom;
    assert.ok(x >= 8 && x + bounds.w * camera.zoom <= DESIGN_W - 8, `${plot.office} fits horizontally`);
    assert.ok(y >= 8 && y + bounds.h * camera.zoom <= DESIGN_H - 8, `${plot.office} fits vertically`);
    return {office: plot.office, x: tx, y: ty, width, height};
  });
  for (const [index, a] of floors.entries()) {
    for (const b of floors.slice(index + 1)) {
      const gapX = Math.max(a.x - b.x - b.width, b.x - a.x - a.width);
      const gapY = Math.max(a.y - b.y - b.height, b.y - a.y - a.height);
      assert.ok(Math.max(gapX, gapY) >= 4, `${a.office} and ${b.office} have four tiles of clearance`);
    }
  }
});
