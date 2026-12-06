import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cueFrame, getBeatMap} from '../timing/map.ts';
import {coldOpenCues, finaleCues, mainSceneStarts, overlayCues} from './cues.ts';

test('marks measured hits and the exclusive scene boundaries on the v2 track', () => {
  const map = getBeatMap('main');
  const at = (ref: Parameters<typeof cueFrame>[1]) => cueFrame(map, ref);
  assert.equal(at(coldOpenCues.slam), 224);
  assert.deepEqual(
    Object.values(mainSceneStarts).map(at),
    [0, 280, 612, 889, 1110, 1498, 1705, 2273, 2523],
  );
  // The theme showcase starts on the music change: bar 32, right after the three-beat bar 31.
  assert.equal(at(mainSceneStarts['06']), at({kind: 'bar', bar: 32}));
  assert.equal(at(overlayCues.gridStart), 2149);
  assert.equal(at(overlayCues.gridLabel), 2204);
  assert.equal(at(overlayCues.gridEnd), at(mainSceneStarts['07b']));
  assert.equal(at(overlayCues.recapStart), 2440);
  assert.equal(at(overlayCues.recapEnd), at(mainSceneStarts['08']));
  assert.equal(at(finaleCues.cut), at(overlayCues.recapStart));
});
