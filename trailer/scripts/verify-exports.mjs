import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {compositionFrames} from '../src/timing/map.ts';

const FPS = 30;
const RATE = 48000;
const FRAME_SAMPLES = RATE / FPS;
const previews = process.argv.includes('--preview');
const root = fileURLToPath(new URL('..', import.meta.url));

/** Float32 stereo WAV reader (the staged music files are 32-bit float PCM). */
function readWavFloat32(path) {
  const bytes = readFileSync(path);
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', `${path} is not RIFF`);
  assert.equal(bytes.toString('ascii', 8, 12), 'WAVE', `${path} is not WAVE`);
  let pos = 12;
  let format;
  let data;
  while (pos + 8 <= bytes.length) {
    const id = bytes.toString('ascii', pos, pos + 4);
    const size = bytes.readUInt32LE(pos + 4);
    const body = pos + 8;
    if (id === 'fmt ') {
      format = {
        kind: bytes.readUInt16LE(body),
        channels: bytes.readUInt16LE(body + 2),
        rate: bytes.readUInt32LE(body + 4),
        bits: bytes.readUInt16LE(body + 14),
      };
    } else if (id === 'data') {
      data = bytes.subarray(body, body + size);
    }
    pos = body + size + (size & 1);
  }
  assert.ok(format && data, `${path} has no fmt/data chunk`);
  assert.deepEqual([format.kind, format.channels, format.rate, format.bits], [3, 2, RATE, 32], path);
  const copy = new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  return {samples: copy, channels: format.channels};
}

/** Decoded AAC of the rendered file as interleaved Float32 stereo. */
function decodeAudio(path) {
  const buffer = execFileSync('ffmpeg', [
    '-v', 'error', '-nostdin', '-i', path, '-map', '0:a:0', '-ar', String(RATE), '-ac', '2', '-f', 'f32le', '-',
  ], {maxBuffer: 1 << 30});
  return new Float32Array(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
}

/** Music alignment at the same anchors as W6's check_preview.py, one-frame tolerance. */
function checkMusic(path, cut) {
  const map = JSON.parse(readFileSync(`${root}/data/beatmap.${cut}.json`, 'utf8'));
  const music = readWavFloat32(`${root}/public/audio/${cut === 'main' ? 'main' : `cut-${cut}`}.wav`);
  const rendered = decodeAudio(path);
  const musicFrames = Math.floor(music.samples.length / music.channels);
  const renderedFrames = Math.floor(rendered.length / 2);
  assert.ok(renderedFrames >= musicFrames - FRAME_SAMPLES, `${path} cuts the music off early`);
  if (cut === 'main') {
    const tail = rendered.subarray((musicFrames + FRAME_SAMPLES) * 2);
    assert.ok(tail.every(sample => Math.abs(sample) <= 0.0001), `${path} has audio in the silent outro`);
    console.log(`${path}: outro is silent after the soundtrack ends`);
  }

  const anchors = [
    ...map.hits.filter(hit => hit.seconds > 0.7).map(hit => hit.sample),
    ...map.beats.filter((_, index) => index % 32 === 0 && map.beats[index].seconds > 0.7).map(beat => beat.sample),
  ];
  const width = Math.round(0.075 * RATE);
  const search = 3 * FRAME_SAMPLES;
  let checked = 0;
  for (const anchor of [...new Set(anchors)].sort((a, b) => a - b)) {
    const left = anchor - width;
    const right = anchor + width;
    if (left < search || right + search > Math.min(musicFrames, renderedFrames)) continue;
    const sourceLength = right - left;
    let sourceEnergy = 0;
    for (let i = 0; i < sourceLength; i++) {
      const value = music.samples[(left + i) * 2];
      sourceEnergy += value * value;
    }
    let best = -1;
    let bestOffset = 0;
    for (let offset = -search; offset <= search; offset++) {
      let dot = 0;
      let targetEnergy = 0;
      let index = (left + offset) * 2;
      for (let i = 0; i < sourceLength; i++) {
        const target = rendered[index];
        const source = music.samples[(left + i) * 2];
        dot += target * source;
        targetEnergy += target * target;
        index += 2;
      }
      const score = dot / Math.sqrt(Math.max(sourceEnergy * targetEnergy, 1e-12));
      if (score > best) {
        best = score;
        bestOffset = offset;
      }
    }
    assert.ok(best >= 0.65, `No reliable audio match at ${(anchor / RATE).toFixed(3)}s in ${path}`);
    assert.ok(Math.abs(bestOffset) <= FRAME_SAMPLES, `Audio at ${(anchor / RATE).toFixed(3)}s is ${bestOffset} samples off in ${path}`);
    checked += 1;
    console.log(`${path}: ${(anchor / RATE).toFixed(3)}s ${bestOffset >= 0 ? '+' : ''}${bestOffset} samples, correlation ${best.toFixed(3)}`);
  }
  assert.ok(checked >= 3, `${path} had too few audio anchors`);
  console.log(`${path}: music alignment verified at ${checked} anchors`);
}

/** Refuse a marker box in the bottom-right corner (the preview geometry from W6's checker). */
function checkNoMarker(path, size = {width: 1920, height: 1080}) {
  const MARKER_X = size.width - 44;
  const MARKER_Y = size.height - 44;
  const SIZE = 24;
  const raw = execFileSync('ffmpeg', [
    '-v', 'error', '-nostdin', '-i', path, '-map', '0:v:0',
    '-vf', `crop=${SIZE}:${SIZE}:${MARKER_X}:${MARKER_Y},format=rgb24`,
    '-fps_mode', 'passthrough', '-f', 'rawvideo', '-',
  ], {maxBuffer: 1 << 30});
  const frames = Math.floor(raw.length / (SIZE * SIZE * 3));
  const colors = [[0x52, 0xf5, 0xff], [0xff, 0xdc, 0x40]];
  let darkRing = 0;
  for (let frame = 0; frame < frames; frame++) {
    const base = frame * SIZE * SIZE * 3;
    let ringTotal = 0;
    let ringDark = 0;
    let fillBeat = 0;
    let fillDownbeat = 0;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const i = base + (y * SIZE + x) * 3;
        const r = raw[i];
        const g = raw[i + 1];
        const b = raw[i + 2];
        if (x < 2 || y < 2 || x >= SIZE - 2 || y >= SIZE - 2) {
          ringTotal += 1;
          if (Math.max(r, g, b) <= 70) ringDark += 1;
        }
        if (x >= 8 && x < 16 && y >= 8 && y < 16) {
          if (Math.max(Math.abs(r - colors[0][0]), Math.abs(g - colors[0][1]), Math.abs(b - colors[0][2])) <= 35) fillBeat += 1;
          if (Math.max(Math.abs(r - colors[1][0]), Math.abs(g - colors[1][1]), Math.abs(b - colors[1][2])) <= 35) fillDownbeat += 1;
        }
      }
    }
    const ringed = ringDark / ringTotal > 0.75;
    const fill = 8 * 8;
    if (ringed && (fillBeat / fill > 0.8 || fillDownbeat / fill > 0.8)) {
      assert.fail(`${path} still shows the beat marker at frame ${frame}`);
    }
  }
  console.log(`${path}: no beat marker in ${frames} frames`);
}

export {checkMusic, checkNoMarker, decodeAudio, readWavFloat32};

export function verifyExport(file, cut, preview = false, size = {width: 1920, height: 1080}) {
  const frameCount = compositionFrames(cut);
  const {streams, format} = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', file,
  ], {encoding: 'utf8'}));
  const video = streams.find(stream => stream.codec_type === 'video');
  const audio = streams.find(stream => stream.codec_type === 'audio');
  assert.equal(streams.length, 2, file);
  assert.ok(video && audio && format.format_name.split(',').includes('mp4'), file);
  assert.deepEqual(
    [video.codec_name, video.pix_fmt, video.width, video.height, video.avg_frame_rate, Number(video.nb_read_frames)],
    ['h264', 'yuv420p', size.width, size.height, '30/1', frameCount], file,
  );
  assert.deepEqual([audio.codec_name, Number(audio.sample_rate), audio.channels], ['aac', 48000, 2], file);
  for (const stream of streams) assert.ok(Math.abs(Number(stream.start_time)) <= 1 / 30, file);
  assert.ok(Math.abs(Number(format.duration) - frameCount / 30) <= 1 / 30, file);
  console.log(`${file}: ${frameCount} frames at ${size.width}×${size.height}/30, H.264 yuv420p, AAC 48 kHz stereo.`);
  if (!preview) {
    checkNoMarker(file, size);
    checkMusic(file, cut);
  }
}

export const VERTICAL_FILE = 'renders/agentopia-trailer-v3-vertical-1080x1920.mp4';
export const VERTICAL_SIZE = {width: 1080, height: 1920};

function main() {
  if (process.argv.includes('--vertical')) {
    verifyExport(VERTICAL_FILE, 'main', false, VERTICAL_SIZE);
    return;
  }
  for (const cut of ['main', '60', '15']) {
    const file = previews ? `renders/${cut}-preview.mp4` : `renders/agentopia-${cut}.mp4`;
    verifyExport(file, cut, previews);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
