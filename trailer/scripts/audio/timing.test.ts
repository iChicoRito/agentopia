import assert from 'node:assert/strict';
import {test} from 'node:test';
import {getCutSegments} from '../../src/cuts/index.ts';
import {barAt, compositionFrames, cueFrame, frameOfTime, getBeatMap, hitAt, percussion} from '../../src/timing/map.ts';
import {selectionCues} from '../../src/timing/selection.ts';
import {getSfxSchedule} from '../../src/timing/sfx.ts';

test('the main composition has 201 silent frames after the measured track', () => {
  assert.equal(compositionFrames('main'), 2850);
  assert.equal(compositionFrames('main') - getBeatMap('main').durationFrames, 201);
  assert.equal(compositionFrames('60'), 1800);
  assert.equal(compositionFrames('15'), 450);
});

test('main beat map preserves gapless duration, beat and accent anchors', () => {
  const main = getBeatMap('main');
  assert.equal(main.durationSamples, 4_238_400);
  assert.equal(main.durationFrames, 2649);
  assert.equal(main.beats.length, 189);
  assert.equal(main.beats[0].frame, 3);
  assert.equal(main.beats.filter(beat => beat.beatInBar === 1).length, 48);
  // The v2 track's bars are four beats long except bar 31 (three) and bar 41 (five), where it was extended.
  const barLength = (bar: number) => main.beats.filter(beat => beat.bar === bar).length;
  assert.equal(barLength(31), 3);
  assert.equal(barLength(41), 5);
  for (const [index, beat] of main.beats.entries()) {
    assert.equal(beat.index, index);
    if (index) {
      const previous = main.beats[index - 1];
      assert.ok(beat.sample > previous.sample);
      assert.ok(beat.bar === previous.bar ? beat.beatInBar === previous.beatInBar + 1
        : beat.bar === previous.bar + 1 && beat.beatInBar === 1, `beat ${index} follows the bar count`);
    }
    if (![31, 41, 48].includes(beat.bar)) assert.ok(barLength(beat.bar) === 4);
    assert.equal(beat.frame, frameOfTime(beat.seconds));
    if (index < main.beats.length - 1) assert.ok(beat.halfBeat);
  }
  assert.deepEqual(
    ['logo-slam', 'change-stop', 'drop-pickup', 'final-hit', 'end-accent'].map(id => hitAt(main, id)?.frame),
    [224, 1678, 1761, 2204, 2606],
  );
  // The ending is the last section and closes on the last sample; no beat or hit follows the accent.
  assert.deepEqual(main.sections.at(-1), {id: 'ending', confidence: 'high',
    start: {sample: 4_169_243, seconds: 86.85922916666667, frame: 2606}, end: {sample: 4_238_400, seconds: 88.3, frame: 2649}});
  assert.ok(main.beats.every(beat => beat.frame <= 2606) && main.hits.every(hit => hit.frame <= 2606));
  assert.throws(() => cueFrame(main, {kind: 'halfBeat', index: 900}), /Missing main cue/);
});

test('curated drum hits are on the beat grid and present in every cut', () => {
  for (const cut of ['main', '60', '15'] as const) {
    const map = getBeatMap(cut);
    const grid = new Set(map.beats.flatMap(beat => [beat.frame, ...(beat.halfBeat ? [beat.halfBeat.frame] : [])]));
    for (const kind of ['kick', 'snare', 'crash'] as const) {
      const frames = percussion(map, kind);
      assert.ok(frames.length > 0, `${cut} has no ${kind} hits`);
      for (const frame of frames) assert.ok(grid.has(frame), `${cut} ${kind} frame ${frame} is off-grid`);
    }
  }
});

test('both edit maps cover the cut and tie all lock sounds to the shared visual cues', () => {
  for (const cut of ['60', '15'] as const) {
    const map = getBeatMap(cut);
    const segments = getCutSegments(cut);
    assert.equal(map.durationSamples, Number(cut) * 48_000);
    assert.equal(map.durationFrames, Number(cut) * 30);
    assert.ok(map.beats.every(beat => beat.frame < map.durationFrames &&
      (beat.halfBeat === undefined || beat.halfBeat.frame < map.durationFrames)));
    let end = 0;
    for (const {durationInFrames, startFrame} of segments) {
      assert.equal(startFrame, end);
      end += durationInFrames;
    }
    assert.equal(end, map.durationFrames);
    assert.equal(barAt(map, cut === '60' ? 5 : 61)?.frame, 0);
    assert.equal(hitAt(map, cut === '60' ? 'cadence' : 'tagline-3')?.frame, cut === '60' ? 1772 : 429);
  }
  for (const cut of ['main', '60', '15'] as const) {
    const map = getBeatMap(cut);
    const lockCues = selectionCues(cut);
    assert.deepEqual(lockCues.map(({id}) => id),
      ['lock-claude', 'lock-codex', 'lock-gemini', 'lock-deepseek', 'lock-more']);
    const sfx = getSfxSchedule(cut);
    assert.deepEqual(sfx.filter(({id}) => id.startsWith('lock-')).map(({frame}) => frame),
      lockCues.map(({ref}) => cueFrame(map, ref)));
    assert.ok(sfx.every(({frame}) => frame >= 0 && frame < map.durationFrames));
  }
});
