import assert from "node:assert/strict";
import {test} from "node:test";
import {burst, dust, sparks, wipeBlock, wipeBlocks, wipeThreshold, WIPE} from "./pixelVfx.ts";

const whole = (n: number) => Number.isInteger(n);

test("bursts, sparks and dust are deterministic, whole-pixel and bounded by their duration", () => {
  const opts = {x: 480, y: 270, duration: 16};
  assert.deepEqual(burst("seed", 24, 5, opts), burst("seed", 24, 5, opts));
  assert.notDeepEqual(burst("seed", 24, 5, opts), burst("other", 24, 5, opts));
  assert.deepEqual(burst("seed", 24, -1, opts), []);
  assert.deepEqual(burst("seed", 24, 16, opts), []);
  for (const p of [...burst("seed", 24, 5, opts), ...sparks("s", 12, 6, opts), ...dust("d", 12, 7, opts)]) {
    assert.ok(whole(p.x) && whole(p.y) && whole(p.size), "whole design pixels");
    assert.ok(p.size >= 2, "no single-pixel noise");
    assert.ok(p.alpha > 0 && p.alpha <= 1, "fade stays inside the layer");
  }
});

test("a burst spreads outwards and its blocks fall with gravity", () => {
  const flat = burst("spread", 40, 8, {x: 480, y: 270, duration: 20, gravity: 0});
  const left = Math.min(...flat.map((p) => p.x));
  const right = Math.max(...flat.map((p) => p.x));
  assert.ok(left < 480 - 10 && right > 480 + 10, "particles leave the centre");
  const later = burst("spread", 40, 12, {x: 480, y: 270, duration: 20, gravity: 0});
  assert.ok(Math.max(...later.map((p) => p.x)) > right, "they keep moving");
  const falling = burst("fall", 30, 14, {x: 0, y: 0, duration: 20, gravity: 1});
  const floating = burst("fall", 30, 14, {x: 0, y: 0, duration: 20, gravity: 0});
  const mean = (ps: typeof falling) => ps.reduce((sum, p) => sum + p.y, 0) / ps.length;
  assert.ok(mean(falling) > mean(floating) + 40, "gravity pulls the blocks down");
});

test("every spark rides in the upward fan and keeps a streak below it", () => {
  const ps = sparks("fan", 10, 6, {x: 100, y: 100, duration: 18});
  assert.equal(ps.length, 20, "one head and one streak per spark");
  for (let i = 0; i < ps.length; i += 2) assert.equal(ps[i + 1].y, ps[i].y + 3);
});

test("the wipe covers every block at full cover and clears every block at full reveal", () => {
  const total = WIPE.cols * WIPE.rows;
  assert.equal(wipeBlocks("wipe", 1, "cover").length, total);
  assert.equal(wipeBlocks("wipe", 0, "cover").length, 0);
  assert.equal(wipeBlocks("wipe", 0, "reveal").length, total);
  assert.equal(wipeBlocks("wipe", 1, "reveal").length, 0);
  const halfCover = wipeBlocks("wipe", 0.5, "cover");
  const halfReveal = wipeBlocks("wipe", 0.5, "reveal");
  assert.ok(halfCover.length > total * 0.3 && halfCover.length < total * 0.7, "about half the blocks at half cover");
  assert.equal(halfCover.length + halfReveal.length, total, "cover and reveal split every block");
  assert.deepEqual(wipeBlocks("wipe", 0.5, "cover"), wipeBlocks("wipe", 0.5, "cover"));
});

test("wipe thresholds are stable and spread across the blocks", () => {
  assert.equal(wipeThreshold("w", 7), wipeThreshold("w", 7));
  assert.notEqual(wipeThreshold("w", 7), wipeThreshold("w", 8));
  const covered = Array.from({length: 200}, (_, i) => wipeThreshold("w", i)).filter((v) => v < 0.25).length;
  assert.ok(covered > 25 && covered < 75, "a quarter of the blocks are seeded below 0.25");
  assert.ok(wipeBlock("w", 3, 0.9, "cover") !== wipeBlock("w", 3, 0.9, "reveal"));
});
