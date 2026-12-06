import assert from "node:assert/strict";
import test from "node:test";
import { getBeatMap } from "../timing/map.ts";
import { BLITZ_SLOTS, CUT_THEMES, GRID_THEMES } from "./blitz.ts";
import { STINGERS, THEMES, THEME_GROUPS } from "./imports.ts";

test("shows 15 showcase themes with their stingers on the v2 beat grid, then the grid of all 65", () => {
  assert.equal(THEME_GROUPS.classic.length, 50);
  assert.equal(THEME_GROUPS.office.length, 15);
  assert.equal(BLITZ_SLOTS.length, 15);
  assert.equal(new Set(BLITZ_SLOTS.map(slot => slot.theme)).size, 15);
  assert.ok(BLITZ_SLOTS.every(slot => Object.hasOwn(STINGERS, slot.theme)));
  assert.deepEqual(new Set(GRID_THEMES), new Set(THEMES));
  assert.equal(GRID_THEMES.length, 65);
  assert.deepEqual(GRID_THEMES.slice(0, 15), BLITZ_SLOTS.map(slot => slot.theme), "the grid starts with the showcase");
  assert.deepEqual(new Set(CUT_THEMES.map(slot => slot.theme)), new Set(THEMES));

  const map = getBeatMap("main");
  const frames = BLITZ_SLOTS.map(slot => {
    const beat = map.beats.find(beat => beat.bar === slot.bar && beat.beatInBar === slot.beatInBar);
    assert.ok(beat);
    const stamp = slot.half ? beat.halfBeat : beat;
    assert.ok(stamp);
    return stamp.frame;
  });
  const pickup = map.hits.find(hit => hit.id === "drop-pickup")!;
  const grid = map.beats.find(beat => beat.bar === 40 && beat.beatInBar === 1)!;
  // The "CHOOSE YOUR THEMES" card holds the lead-in's first bar; the first theme lands on the pickup.
  assert.equal(frames[0], pickup.frame, "the first theme lands on the pickup");
  assert.ok(frames.includes(map.sections.find(section => section.id === "theme-blitz")!.start.frame));
  const gaps = frames.slice(1).map((frame, index) => frame - frames[index]);
  assert.ok(Math.min(...gaps, grid.frame - frames.at(-1)!) >= 14);
  const counts = Array.from({ length: 7 }, (_, index) => BLITZ_SLOTS.filter(slot => slot.bar === index + 33).length);
  assert.deepEqual(counts, [2, 2, 2, 2, 2, 2, 3]);
});
