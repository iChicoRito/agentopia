// Checks the pure cue tables against W3's checked-in main beat map.
// Run from trailer/: node --experimental-strip-types scripts/check-cues.mjs
import {readFileSync} from "node:fs";
import {BLITZ_SLOTS} from "../src/kit/blitz.ts";
import {SCENE_CUES} from "../src/kit/cues.ts";
import {mainSceneStarts} from "../src/effects/cues.ts";
import {STINGERS, THEMES, THEME_GROUPS} from "../src/kit/imports.ts";

const map = JSON.parse(readFileSync(new URL("../data/beatmap.main.json", import.meta.url), "utf8"));
const beats = map.beats;
const findBeat = (bar, beatInBar) => beats.find((beat) => beat.bar === bar && beat.beatInBar === beatInBar);
const frameOf = (cue) => {
  if (cue.hit) {
    const hit = map.hits.find((entry) => entry.id === cue.hit);
    if (!hit) throw new Error(`Missing hit ${cue.hit}`);
    return hit.frame;
  }
  if (cue.section) {
    const section = map.sections.find((entry) => entry.id === cue.section);
    if (!section) throw new Error(`Missing section ${cue.section}`);
    return section.start.frame;
  }
  if (!cue.bar) throw new Error(`Cue ${cue.id} has no bar`);
  if (!cue.beatInBar) {
    const bar = findBeat(cue.bar, 1);
    if (!bar) throw new Error(`Missing bar ${cue.bar}`);
    return bar.frame;
  }
  const beat = findBeat(cue.bar, cue.beatInBar);
  if (!beat) throw new Error(`Missing beat ${cue.bar}.${cue.beatInBar}`);
  if (cue.half) {
    if (!beat.halfBeat) throw new Error(`Missing half-beat ${cue.bar}.${cue.beatInBar}`);
    return beat.halfBeat.frame;
  }
  return beat.frame;
};

const fail = (message) => {
  console.error("FAIL:", message);
  process.exitCode = 1;
};
const assert = (condition, message) => {
  if (!condition) fail(message);
};

for (const [scene, cues] of Object.entries(SCENE_CUES)) {
  for (const cue of cues) {
    const frame = frameOf(cue);
    assert(Number.isInteger(frame) && frame >= 0, `${scene}/${cue.id} has a bad frame ${frame}`);
  }
}

const at = (bar, beatInBar = 1) => frameOf({bar, beatInBar});
const grid = Object.fromEntries((SCENE_CUES["06-grid"] ?? []).map((cue) => [cue.id, frameOf(cue)]));
assert(grid["grid-zoom"] === 2149, `grid zoom frame ${grid["grid-zoom"]}`);
assert(grid["grid-more-themes"] === 2204, `grid label frame ${grid["grid-more-themes"]}`);

const locks = (SCENE_CUES["03a"] ?? []).filter((cue) => cue.id.startsWith("lock-")).map(frameOf);
assert(locks.length === 5, `03a has ${locks.length} locks`);
assert(locks.join(",") === [12, 13, 14, 15, 16].map((bar) => at(bar)).join(","), `03a lock frames ${locks.join(",")}`);
const leadin = Object.fromEntries((SCENE_CUES["06-leadin"] ?? []).map((cue) => [cue.id, frameOf(cue)]));
assert(leadin.break === 1705, `06 break ${leadin.break}`);
assert(leadin.pickup === 1761, `06 pickup ${leadin.pickup}`);
assert(leadin.blitz === 1816, `06 blitz ${leadin.blitz}`);
const end = Object.fromEntries((SCENE_CUES["08"] ?? []).map((cue) => [cue.id, frameOf(cue)]));
assert(end.card === 2523, `08 card ${end.card}`);
assert(!("works" in end), "the end card has no works-with line");
assert(end.release === at(47), `08 release ${end.release}`);
assert(end["press-start"] === 2606, `08 start ${end["press-start"]}`);

// Main segment windows on the v2 track (prompt-23). Every start is a section start or a bar.
const frameOfRef = (ref) => {
  if (ref.kind === "start") return 0;
  if (ref.kind === "hit") return map.hits.find((hit) => hit.id === ref.id)?.frame;
  if (ref.kind === "section") return map.sections.find((section) => section.id === ref.id)?.start.frame;
  if (ref.kind === "bar") return findBeat(ref.bar, 1)?.frame;
  if (ref.kind === "barBeat") return ref.half ? findBeat(ref.bar, ref.beatInBar)?.halfBeat?.frame : findBeat(ref.bar, ref.beatInBar)?.frame;
  const beat = beats.find((entry) => entry.index === ref.index);
  return ref.kind === "halfBeat" ? beat?.halfBeat?.frame : beat?.frame;
};
const sceneStart = Object.fromEntries(
  Object.entries(mainSceneStarts).map(([id, ref]) => [id, frameOfRef(ref)]),
);
const expectedStarts = {
  "01": 0, "02": 280, "03a": 612, "03b": 889, "04": 1110,
  "04b": 1498, "06": 1705, "07b": 2273, "08": 2523,
};
for (const [id, frame] of Object.entries(expectedStarts)) {
  assert(sceneStart[id] === frame, `${id} starts at ${sceneStart[id]}, expected ${frame}`);
}
assert(!("07" in sceneStart), "the taglines scene is gone from the main trailer");
// The theme showcase starts on the music change, right after the three-beat bar 31.
assert(sceneStart["06"] === at(32) && findBeat(31, 4) === undefined, "06 must start on the music change");

// The showcase: the themes card on bar 32, then 15 themes on bars 33-39 with a readable gap between cuts, then the grid on bar 40.
const themeSet = new Set(BLITZ_SLOTS.map(slot => slot.theme));
assert(THEME_GROUPS.classic.length === 50 && THEME_GROUPS.office.length === 15, "app theme groups changed");
assert(BLITZ_SLOTS.length === 15 && themeSet.size === 15, "expected 15 distinct showcase slots");
assert(BLITZ_SLOTS.every(slot => THEMES.includes(slot.theme) && Object.hasOwn(STINGERS, slot.theme)), "theme or stinger missing");

const counts = [2, 2, 2, 2, 2, 2, 3];
for (const [index, count] of counts.entries()) {
  const bar = 33 + index;
  assert(BLITZ_SLOTS.filter(slot => slot.bar === bar).length === count, `bar ${bar} needs ${count} theme slots`);
}
const blitzFrames = BLITZ_SLOTS.map(slot => ({theme: slot.theme, frame: frameOf(slot)}));
for (let i = 1; i < blitzFrames.length; i++) {
  const {frame, theme} = blitzFrames[i];
  assert(frame - blitzFrames[i - 1].frame >= 14, `too little room for ${theme} at ${frame}`);
}
assert(blitzFrames[0].frame === leadin.pickup, "the first theme must land on the pickup, after the themes card");
assert(blitzFrames.some(slot => slot.frame === leadin.blitz), "a theme change must land on the drop");
assert(grid["grid-zoom"] - blitzFrames.at(-1).frame >= 14, "the last theme must read before the grid");

if (process.exitCode) {
  console.error("Cue checks failed.");
} else {
  console.log(`Cue checks OK: ${BLITZ_SLOTS.length} blitz slots, ${Object.values(SCENE_CUES).flat().length} scene cues.`);
  console.log(`Blitz: ${blitzFrames[0].theme}@${blitzFrames[0].frame} ... ${blitzFrames[blitzFrames.length - 1].theme}@${blitzFrames[blitzFrames.length - 1].frame}`);
  console.log(`Grid: zoom ${grid["grid-zoom"]}, label ${grid["grid-more-themes"]}`);
}
