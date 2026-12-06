// Renders the storyboard stills listed in src/scenes/storyboard.ts from the Main composition.
// A Still composition cannot show a frame beyond 0 (Remotion clamps it to its 1-frame duration),
// so each entry is resolved through cueFrame and rendered as a Main frame instead.
import {spawnSync} from 'node:child_process';
import {copyFile, mkdir, rm} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {STORYBOARD_STILLS} from '../src/scenes/storyboard.ts';
import {cueFrame, getBeatMap} from '../src/timing/map.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const map = getBeatMap('main');
const entries = STORYBOARD_STILLS.map(entry => ({
  id: entry.id,
  frame: cueFrame(map, entry.at) + (entry.offset ?? 0),
}));
const tmp = path.join(root, 'renders', 'storyboard-tmp');
const frames = [...new Set(entries.map(entry => entry.frame))].sort((a, b) => a - b);

await rm(tmp, {recursive: true, force: true});
const cli = path.join(root, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
const result = spawnSync(process.execPath, [
  cli, 'render', 'src/index.ts', 'Main', tmp,
  '--sequence', '--image-format=png', '--muted', '--concurrency=1',
  `--frames=${frames.join(',')}`,
], {cwd: root, stdio: 'inherit'});
if (result.status !== 0) throw new Error('Storyboard render failed', {cause: result.error});

const stills = path.join(root, 'storyboard', 'stills');
await mkdir(stills, {recursive: true});
for (const {id, frame} of entries) {
  const name = `element-${String(frame).padStart(4, '0')}.png`;
  await copyFile(path.join(tmp, name), path.join(stills, `${id}.png`));
}
console.log(`Wrote ${entries.length} storyboard stills to storyboard/stills/.`);
