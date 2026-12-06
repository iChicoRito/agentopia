import assert from "node:assert/strict";
import {test} from "node:test";
import {cueFrame, getBeatMap} from "../../timing/map.ts";
import type {CueRef} from "../../timing/types.ts";
import {coldOpenCues} from "../../effects/cues.ts";
import {
  CAMERA_END, CAMERA_END_REF, CAMERA_START, CAMERA_START_REF, ENTER_REF, KEY_REFS, LAUNCH_REF, LOG_LINES, LOG_REFS,
  logSpans, TYPED_TEXT, typedCount, wrapSpans,
} from "./script.ts";

const map = getBeatMap("main");
const f = (ref: CueRef) => cueFrame(map, ref);
const isBeat = (at: number) => map.beats.some((b) => b.frame === at);

test("the command is typed one character per beat, then Enter, then one log line per beat, then the launch", () => {
  const keys = KEY_REFS.map(f);
  assert.equal(TYPED_TEXT, "agentopia");
  assert.equal(keys.length, TYPED_TEXT.length);
  assert.deepEqual(keys, [30, 44, 58, 72, 86, 100, 114, 127, 141]);
  for (const at of keys) assert.ok(isBeat(at), `${at} is a beat`);
  const enter = f(ENTER_REF);
  assert.equal(enter, 155);
  assert.ok(isBeat(enter), "Enter is on a beat");
  assert.ok(enter > keys[keys.length - 1]);
  const logs = LOG_REFS.map(f);
  assert.equal(logs.length, LOG_LINES.length);
  assert.deepEqual(logs, [169, 183, 197, 210]);
  for (const at of logs) {
    assert.ok(at > enter && at < f(LAUNCH_REF), "the log prints between Enter and the slam");
    assert.ok(isBeat(at), "each log line is on a beat");
  }
  assert.equal(f(LAUNCH_REF), cueFrame(map, coldOpenCues.slam));
  assert.equal(f(LAUNCH_REF), 224);
});

test("typing advances only on keystroke frames", () => {
  const keys = KEY_REFS.map(f);
  assert.equal(typedCount(keys, 29), 0);
  assert.equal(typedCount(keys, 30), 1);
  assert.equal(typedCount(keys, 140), 8);
  assert.equal(typedCount(keys, 141), 9);
});

test("the camera pushes in from the first keystroke and settles on bar 3 beat 2 at whole zoom", () => {
  assert.equal(f(CAMERA_START_REF), 30);
  assert.equal(f(CAMERA_END_REF), 127);
  assert.ok(isBeat(30) && isBeat(127));
  const move = f(CAMERA_END_REF) - f(CAMERA_START_REF);
  assert.equal(f(CAMERA_END_REF) - move, 30, "the move starts on the first keystroke");
  assert.equal(CAMERA_START.zoom, 1);
  assert.equal(CAMERA_END.zoom, 2);
  assert.ok([CAMERA_START, CAMERA_END].every((c) => Number.isInteger(c.zoom) && Number.isInteger(c.x) && Number.isInteger(c.y)));
});

test("both social cuts start on their logo-slam bar, so they show the launch moment", () => {
  assert.equal(cueFrame(getBeatMap("60"), {kind: "bar", bar: 5}), 0, "cut 60 starts on the slam");
  assert.equal(cueFrame(getBeatMap("60"), {kind: "hit", id: "logo-slam"}), 0, "cut 60's slam hit is the first frame");
  assert.equal(cueFrame(getBeatMap("15"), {kind: "bar", bar: 61}), 0, "cut 15 starts on its slam bar");
});

test("log lines wrap at the terminal width from one left edge, keeping every character and colour", () => {
  const rows = wrapSpans(logSpans(LOG_LINES[0]), 74);
  assert.equal(rows.length, 2);
  assert.ok(rows.every((row) => row[0].col === 0), "every row starts at the left edge");
  assert.ok(rows.flat().every((piece) => piece.col + piece.text.length <= 74));
  const text = rows.flat().map((piece) => piece.text).join("");
  assert.equal(text, '2026-12-06T09:00:00.104512Z  INFO agentic_office_lib: Agentopia started version="0.1.0"');
});
