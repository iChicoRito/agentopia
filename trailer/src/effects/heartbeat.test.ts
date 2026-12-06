import assert from 'node:assert/strict';
import test from 'node:test';
import {getBeatMap} from '../timing/map.ts';
import {heartbeat, MAIN_BEAT_STRENGTH} from './heartbeat.ts';

const map = getBeatMap('main');

test('one measured strength per main beat, each 0..1', () => {
  assert.equal(MAIN_BEAT_STRENGTH.length, map.beats.length);
  assert.ok(MAIN_BEAT_STRENGTH.every(value => value >= 0 && value <= 1));
});

test('the pulse peaks on the beat, scales with strength and settles before the next beat', () => {
  const strong = map.beats.find((_, index) => MAIN_BEAT_STRENGTH[index] === 1)!;
  assert.ok(Math.abs(heartbeat(strong.frame, map, MAIN_BEAT_STRENGTH) - 1.03) < 1e-9);
  assert.ok(heartbeat(strong.frame + 3, map, MAIN_BEAT_STRENGTH) < 1.03);
  assert.equal(heartbeat(strong.frame + 7, map, MAIN_BEAT_STRENGTH), 1);
  assert.equal(heartbeat(strong.frame - 1, map, MAIN_BEAT_STRENGTH), 1);
  const silent = map.beats.map(() => 0);
  assert.equal(heartbeat(strong.frame, map, silent), 1);
});
