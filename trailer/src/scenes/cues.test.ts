import assert from "node:assert/strict";
import test from "node:test";
import {compositionFrames, cueFrame, getBeatMap} from "../timing/map.ts";
import type {Cue, CueRef} from "../timing/types.ts";
import {CUES_04A, CUES_04B} from "../kit/cues.ts";
import type {SceneCue} from "../kit/types.ts";
import {SCENE_02_CUES} from "./02/cues.ts";
import {SCENE_03B_CUES} from "./03b/cues.ts";
import {STORYBOARD_STILLS} from "./storyboard.ts";

const map = getBeatMap("main");
const frames = (cues: Cue[]) => Object.fromEntries(cues.map((cue) => [cue.id, cueFrame(map, cue.ref)]));
const sceneCueFrame = (cue: SceneCue): number => {
  if (cue.hit) return cueFrame(map, {kind: "hit", id: cue.hit});
  if (cue.section) return cueFrame(map, {kind: "section", id: cue.section});
  if (cue.bar === undefined) throw new Error(`${cue.id} has no bar`);
  if (cue.beatInBar === undefined) return cueFrame(map, {kind: "bar", bar: cue.bar});
  const beat = map.beats.find((entry) => entry.bar === cue.bar && entry.beatInBar === cue.beatInBar);
  if (!beat) throw new Error(`${cue.id} has no beat ${cue.bar}.${cue.beatInBar}`);
  const ref: CueRef = cue.half ? {kind: "halfBeat", index: beat.index} : {kind: "beat", index: beat.index};
  return cueFrame(map, ref);
};
const sceneFrames = (cues: readonly SceneCue[]) => Object.fromEntries(cues.map((cue) => [cue.id, sceneCueFrame(cue)]));

function inRange(cues: readonly (Cue | SceneCue)[], from: number, to: number) {
  for (const cue of cues) {
    const f = "ref" in cue ? cueFrame(map, cue.ref) : sceneCueFrame(cue);
    assert.ok(Number.isInteger(f), `${cue.id} is not a frame`);
    // A `-cut` cue is the first frame of the next scene, so it may equal the exclusive end.
    const ok = cue.id.endsWith("-cut") ? f >= from && f <= to : f >= from && f < to;
    assert.ok(ok, `${cue.id} = ${f}, outside [${from}, ${to})`);
  }
}

const at = (bar: number, beatInBar = 1) => cueFrame(map, {kind: "barBeat", bar, beatInBar});

test("scene 02 cues resolve in the main map and within the scene", () => {
  inRange(SCENE_02_CUES, 280, 612);
  const f = frames(SCENE_02_CUES);
  assert.equal(f["02-garage"], 280);
  assert.equal(f["02-garage-zoom-in-1"], at(6, 2));
  assert.equal(f["02-cafe"], at(8));
  assert.equal(f["02-studio-zoom-out-2"], at(11, 3));
  assert.equal(f["02-cut"], 612);
});

test("scene 03b cues resolve in the main map and within the scene", () => {
  inRange(SCENE_03B_CUES, 889, 1110);
  const f = frames(SCENE_03B_CUES);
  assert.equal(f["03b-offices"], 889);
  assert.equal(f["03b-cut"], 1110);
});

test("scene 04 Part A cues resolve in the main map and within the scene", () => {
  inRange(CUES_04A, 1110, 1498);
  const f = sceneFrames(CUES_04A);
  assert.equal(f["04a-grid"], 1110);
  assert.equal(f["04a-wall"], at(25));
  assert.equal(f["04a-all-built"], at(27, 4));
});

test("scene 04 Part B cues resolve in the main map and within the scene", () => {
  inRange(CUES_04B, 1498, 1705);
  const f = sceneFrames(CUES_04B);
  assert.equal(f["04b-window"], at(28, 2));
  assert.equal(f["04b-scroll"], at(30, 2));
  assert.equal(f["04b-cut"], 1705);
});

test("storyboard stills resolve and lie in their sections of the main trailer", () => {
  const bounds = Object.fromEntries(map.sections.map((section) => [section.id, [section.start.frame, section.end.frame]]));
  bounds["silent-tail"] = [map.durationFrames, compositionFrames("main")];
  for (const still of STORYBOARD_STILLS) {
    const frame = cueFrame(map, still.at) + (still.offset ?? 0);
    const [from, to] = bounds[still.section];
    assert.ok(frame >= from && frame < to, `${still.id} = ${frame}, outside ${still.section} [${from}, ${to})`);
  }
});
