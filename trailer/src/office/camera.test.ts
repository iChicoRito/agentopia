import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cameraAt, type CameraKey} from './camera.ts';

test('the camera holds each key, eases between keys and lands on the beat', () => {
  const wide = {zoom: 2, x: 100, y: 50};
  const close = {zoom: 4, x: -300, y: -200};
  const keys: CameraKey[] = [{at: 0, camera: wide}, {at: 40, camera: close, move: 20}];
  assert.deepEqual(cameraAt(keys, -5), wide);
  assert.deepEqual(cameraAt(keys, 19), wide);
  assert.deepEqual(cameraAt(keys, 40), close);
  assert.deepEqual(cameraAt(keys, 99), close);
  const mid = cameraAt(keys, 30);
  assert.ok(Math.abs(mid.zoom - Math.SQRT2 * 2) < 1e-9, 'half way in time is half way in zoom ratio');
  // Monotonic zoom without a punch; a punch passes the target zoom and settles on it.
  const zooms = Array.from({length: 21}, (_, f) => cameraAt(keys, 20 + f).zoom);
  assert.ok(zooms.every((z, i) => i === 0 || z >= zooms[i - 1]));
  const punch = Array.from({length: 21}, (_, f) => cameraAt([{at: 0, camera: wide}, {at: 40, camera: close, move: 20, punch: true}], 20 + f).zoom);
  assert.ok(Math.max(...punch) > 4.1 && punch.at(-1) === 4);
});
