import {copyFile, mkdir, readdir, writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';

const root = new URL('../../', import.meta.url);
const destination = new URL('trailer/public/app/', root);
const atlases = ['screens', 'indicators', 'effects'];
// The 12 reference robots drawn for sub-agents (src/office/characters/identity.ts ROBOTS).
const robots = ['orange', 'antenna', 'cat', 'sprout', 'headphones', 'hard-hat', 'glasses', 'wizard', 'astronaut', 'bow-tie', 'goggles', 'terminal'];
const files = [
  'agent-ramps.json',
  ...robots.map(name => `sprites/reference-robots/${name}.json`),
  'office/default.tmj', 'office/tiles.tsj', 'office/tiles.png',
  ...['hq', 'library', 'lounge'].map(name => `office/scenes/${name}.tmj`),
  ...atlases.flatMap(name => [`sprites/${name}.json`, `sprites/${name}.png`]),
  ...['mascot', 'codex', 'deepseek', 'gemini', 'robot'].map(name => `sprites/${name}.json`),
  'sounds/ui/tick.wav', 'sounds/ui/complete.wav', 'sounds/ui/LICENSE-NEXUS-UI.txt',
  'sounds/sandbox/select-001.mp3', 'sounds/sandbox/select-002.mp3', 'sounds/sandbox/success.mp3',
];

async function stage(source, path) {
  const target = new URL(path, destination);
  await mkdir(new URL('.', target), {recursive: true});
  await copyFile(source, target);
}

await Promise.all(files.map(path => stage(new URL(`src/assets/${path}`, root), path)));

// Lead characters, the Custom Agent robot (`robot`) and the reference robots, in every animation the app plays.
const characters = ['claude', 'codex', 'deepseek', 'gemini', 'custom-agent', ...robots.map(name => `reference-robots/${name}`)];
const animations = [
  'spawn', 'walk', 'exit', 'idle', 'processing', 'coding', 'reading', 'researching', 'testing', 'resting', 'completed',
  'collaborating', 'delegating', 'planning', 'architecting', 'executing', 'debugging', 'reviewing', 'error',
  'permission', 'waiting',
];
const folders = [
  ...characters.flatMap(character => {
    const facings = character === 'claude'
      ? ['front', 'back']
      : ['north-east', 'north-west', 'south-east', 'south-west'];
    return animations.flatMap(animation => facings.map(facing =>
      `characters/${character}/frames/${animation}/${facing}/`));
  }),
  // The floor rings under every agent come from the Claude sheet (recoloured per agent colour at load).
  ...['ring-parent', 'ring-parent-dotted', 'ring-sub', 'ring-sub-dotted'].map(ring => `characters/claude/frames/${ring}/`),
];
let library = new URL('art-library/', root);
if (!folders.every(path => existsSync(new URL(path, library)))) {
  library = new URL('trailer/renders/art-source/', root);
  if (!folders.every(path => existsSync(new URL(path, library)))) {
    // The existing exporter generates the individual frames from the canonical checkout atlases.
    const result = spawnSync('python', [
      fileURLToPath(new URL('tools/pixel-art/export-library.py', root)),
      fileURLToPath(library),
    ], {stdio: 'inherit'});
    if (result.status !== 0) throw new Error('App art export failed', {cause: result.error});
  }
}

let frameCount = 0;
for (const folder of folders) {
  const source = new URL(folder, library);
  const frames = (await readdir(source)).filter(name => name.endsWith('.png'));
  if (frames.length === 0) throw new Error(`No sprite frames in ${folder}`);
  await Promise.all(frames.map(name => stage(new URL(name, source), `art-library/${folder}${name}`)));
  frameCount += frames.length;
}
// The trailer's own offices (trailer/offices/, approved by the user before any scene uses them), plus their names.
const offices = (await readdir(new URL('trailer/offices/', root))).filter(name => name.endsWith('.tmj')).sort();
await Promise.all(offices.map(name => stage(new URL(`trailer/offices/${name}`, root), `offices/${name}`)));
await writeFile(new URL('offices/index.json', destination), `${JSON.stringify(offices.map(name => name.slice(0, -4)))}\n`);
console.log(`Staged ${files.length} app assets, ${offices.length} trailer offices and ${frameCount} sprite frames.`);
