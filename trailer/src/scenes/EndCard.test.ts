import assert from "node:assert/strict";
import {test} from "node:test";
import {frameOfTime} from "../timing/map.ts";
import {SHOWCASE_BACKDROP} from "../kit/blitz.ts";
import {
  endCardLayer,
  FLIP_SLOW_SECONDS,
  flipIndexAt,
  GOLDEN_FLASH_FRAMES,
  GOLDEN_FLASH_OPACITY,
  HEARTBEAT_FIRST,
  HEARTBEAT_SECOND,
  heartbeatScaleAt,
  SLOW_HOLDS,
} from "./08/plan.ts";

// Main end card: bar 46 beat 3 to the end accent. The flip has 64 themes (all but golden).
const card = 2523;
const accent = 2606;
const count = 64;
const slowFrom = frameOfTime(FLIP_SLOW_SECONDS);
const firstTailTheme = count - SLOW_HOLDS.length;
const indexAt = (frame: number) => flipIndexAt(frame, card, accent, count, slowFrom);
const near = (value: number, target: number) => Math.abs(value - target) < 1e-9;

test("the stepped slowdown starts at 1:25.5 and its holds fill the window", () => {
  assert.equal(slowFrom, 2565);
  assert.equal(accent - slowFrom, 41);
  assert.equal(SLOW_HOLDS.reduce((sum, hold) => sum + hold, 0), accent - slowFrom);
  assert.equal(Math.min(...SLOW_HOLDS), 3);
});

test("the last nine themes hold 3-8 frames each and land on the last index", () => {
  assert.equal(indexAt(slowFrom), firstTailTheme);

  let frame = slowFrom;
  SLOW_HOLDS.forEach((hold, i) => {
    for (let k = 0; k < hold; k++) {
      assert.equal(indexAt(frame + k), firstTailTheme + i, `frame ${frame + k} should hold theme ${firstTailTheme + i}`);
    }
    frame += hold;
  });

  assert.equal(frame, accent);
  assert.equal(indexAt(accent - 1), count - 1);
});

test("the flip index stays monotone from the card to the last theme", () => {
  assert.equal(indexAt(card), 0);

  let previous = -1;
  for (let frame = card; frame < accent; frame++) {
    const index = indexAt(frame);
    assert.ok(Number.isInteger(index), `frame ${frame} has index ${index}`);
    assert.ok(index >= 0 && index < count, `frame ${frame} index ${index} out of range`);
    assert.ok(index >= previous, `index fell from ${previous} to ${index} at frame ${frame}`);
    previous = index;
  }
  assert.equal(previous, count - 1);
});

test("the stepped tail changes themes less often than the fast part", () => {
  const changes = (from: number, to: number) => {
    let total = 0;
    for (let frame = from + 1; frame <= to; frame++) if (indexAt(frame) !== indexAt(frame - 1)) total++;
    return total;
  };
  assert.ok(
    changes(accent - 10, accent - 1) < changes(slowFrom, slowFrom + 9),
    "the stepped slowdown must slow the flip",
  );
});

test("the flip uses the showcase backdrop while golden keeps the moving matched scene", () => {
  assert.equal(endCardLayer(true, true), SHOWCASE_BACKDROP);
  assert.equal(endCardLayer(true, true), "moving-matched");
  assert.equal(endCardLayer(true, false), "moving-matched");
  assert.equal(endCardLayer(false, false), "gradient");
  assert.equal(endCardLayer(false, true), "gradient");
});

test("the white flash covers the accent for five frames at 0.9", () => {
  assert.equal(GOLDEN_FLASH_FRAMES, 5);
  assert.equal(GOLDEN_FLASH_OPACITY, 0.9);
});

test("the lub-dub heartbeat hits the accent, echoes seven frames later and settles", () => {
  assert.ok(near(heartbeatScaleAt(accent, accent), 1 + HEARTBEAT_FIRST.amount));
  assert.ok(heartbeatScaleAt(accent + 3, accent) < heartbeatScaleAt(accent, accent));
  assert.ok(near(heartbeatScaleAt(accent + HEARTBEAT_SECOND.delay, accent), 1 + HEARTBEAT_SECOND.amount));
  assert.ok(near(heartbeatScaleAt(accent + HEARTBEAT_SECOND.delay + HEARTBEAT_SECOND.frames, accent), 1));
  assert.equal(heartbeatScaleAt(accent - 1, accent), 1);
});
