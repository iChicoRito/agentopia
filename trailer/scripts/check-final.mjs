// Preflight for the final (marker-off) exports. Runs before anything is encoded and refuses
// a final export while an end-card placeholder is back or the beat marker remains. The trailer
// needs no recordings since prompt-23 removed the 03b app-UI shots.
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const fail = (lines) => {
  console.error('Final export refused.\n' + lines.map((line) => `  - ${line}`).join('\n'));
  process.exit(1);
};

// 1. Both end cards (16:9 and 9:16) must not carry the old placeholder copy (master-plan resolution 9, D9).
for (const relative of ['src/scenes/EndCard.tsx', 'src/vertical/scenes/V08-EndCard.tsx']) {
  const file = path.join(root, ...relative.split('/'));
  if (!existsSync(file)) continue;
  const endCard = readFileSync(file, 'utf8');
  const placeholders = ['[DOWNLOAD LINK]', '[RELEASE ANNOUNCEMENT]'].filter((text) => endCard.includes(text));
  if (placeholders.length) {
    fail([
      `${relative} still contains ${placeholders.join(' and ')}.`,
      'Use only approved end-card copy.',
    ]);
  }
}

// 2. The final render commands must not enable the beat marker.
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
for (const [name, command] of Object.entries(pkg.scripts)) {
  if (name !== 'render' && !name.startsWith('render:')) continue;
  if (command.includes('preview-props') || /beatMarker"?\s*:\s*true/.test(command)) {
    fail([`${name} enables the beat marker: ${command}`, 'Final exports are rendered without --props (beatMarker false).']);
  }
}

console.log('Final-export preflight passed: end card free of placeholders, beat marker off.');
