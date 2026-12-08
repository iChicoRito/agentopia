// Renders the 9:16 review stills into storyboard/vertical-stills/.
// The frame list is deliberately absolute main-cut frames (no cue indirection here): these are review
// frames across the whole trailer, and the last one is the final rendered frame. `Vertical` gives the
// 1080x1920 deliverable; `Vertical720` and `VerticalPreview` prove the two responsive sizes at 2606.
// Run from trailer/: node scripts/render-vertical-stills.mjs
import {spawnSync} from 'node:child_process';
import {access, copyFile, mkdir, rm} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {compositionFrames} from '../src/timing/map.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const FRAMES = [150, 224, 320, 400, 700, 950, 1200, 1400, 1550, 1650, 1800, 2204, 2350, 2439, 2618, 2849];
const PREVIEW_FRAME = 2618;

const lastFrame = compositionFrames('main') - 1;
for (const frame of [...FRAMES, PREVIEW_FRAME]) {
  if (!Number.isInteger(frame) || frame < 0 || frame > lastFrame) {
    throw new Error(`Vertical still frame ${frame} is outside 0..${lastFrame}`);
  }
}

/** Every render job and the file each resulting still gets in storyboard/vertical-stills/. */
const JOBS = [
  {composition: 'Vertical', frames: FRAMES, name: (frame) => `vertical-${padded(frame)}.png`},
  {composition: 'Vertical720', frames: [PREVIEW_FRAME], name: (frame) => `vertical720-${padded(frame)}.png`},
  {composition: 'VerticalPreview', frames: [PREVIEW_FRAME], name: (frame) => `vertical-preview-${padded(frame)}.png`},
];

function padded(frame) {
  return String(frame).padStart(4, '0');
}

const tmpRoot = path.join(root, 'renders', 'vertical-stills-tmp');
const stills = path.join(root, 'storyboard', 'vertical-stills');
const cli = path.join(root, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');

await rm(tmpRoot, {recursive: true, force: true});
await mkdir(stills, {recursive: true});

for (const job of JOBS) {
  const tmp = path.join(tmpRoot, job.composition);
  const result = spawnSync(process.execPath, [
    cli, 'render', 'src/index.ts', job.composition, tmp,
    '--sequence', '--image-format=png', '--muted', '--concurrency=1',
    `--frames=${job.frames.join(',')}`,
  ], {cwd: root, stdio: 'inherit'});
  if (result.status !== 0) {
    throw new Error(`Vertical still render failed for ${job.composition}`, {cause: result.error});
  }
  for (const frame of job.frames) {
    const target = path.join(stills, job.name(frame));
    await copyFile(path.join(tmp, `element-${padded(frame)}.png`), target);
    await access(target);
  }
}

const count = JOBS.reduce((sum, job) => sum + job.frames.length, 0);
console.log(`Wrote ${count} vertical stills to storyboard/vertical-stills/.`);
