// Checks the generated pixel-logo grids and PNG headers.
// Run from trailer/: node --experimental-strip-types scripts/check-logos.mjs
import {readFileSync} from "node:fs";
import {LOGO_ART_SIZE, LOGO_EXPORT_SIZE, LOGO_GRIDS, LOGO_OUTLINE} from "../src/logos/data.ts";

const EXPECTED = ["claude", "codex", "gemini", "deepseek", "claudecode", "geminicli", "opencode", "openai", "antigravity", "commandcode", "hermesagent"];
const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
let failed = false;
const assert = (condition, message) => {
  if (!condition) {
    failed = true;
    console.error("FAIL:", message);
  }
};

assert(LOGO_ART_SIZE === 24, `art size ${LOGO_ART_SIZE}`);
assert(LOGO_EXPORT_SIZE === 26, `export size ${LOGO_EXPORT_SIZE}`);
assert(Object.keys(LOGO_GRIDS).length === EXPECTED.length, "wrong number of logo grids");

for (const brand of EXPECTED) {
  const grid = LOGO_GRIDS[brand];
  assert(!!grid, `missing ${brand}`);
  if (!grid) continue;
  assert(grid.rows.length === LOGO_EXPORT_SIZE, `${brand} has ${grid.rows.length} rows`);
  assert(grid.rows.every((row) => row.length === LOGO_EXPORT_SIZE), `${brand} has a wrong-width row`);
  assert(grid.palette[grid.palette.length - 1] === LOGO_OUTLINE, `${brand} outline is not last`);
  const outline = ALPHABET[grid.palette.length - 1];
  assert(grid.rows[0].split("").every((ch) => ch === "." || ch === outline), `${brand} top row is not outline/transparent`);
  assert(grid.rows[25].split("").every((ch) => ch === "." || ch === outline), `${brand} bottom row is not outline/transparent`);
  assert(grid.rows.every((row) => row[0] === "." || row[0] === outline), `${brand} left edge is not outline/transparent`);
  assert(grid.rows.every((row) => row[25] === "." || row[25] === outline), `${brand} right edge is not outline/transparent`);
  for (const row of grid.rows) {
    for (const ch of row) assert(ch === "." || ALPHABET.includes(ch), `${brand} has an invalid cell ${ch}`);
  }
  const artCells = grid.rows.slice(1, 25).join("").split("").filter((ch) => ch !== "." && ch !== outline).length;
  assert(artCells > 40, `${brand} has only ${artCells} art cells`);
  for (const size of [26, 104, 208]) {
    const png = readFileSync(new URL(`../public/logos/${brand}-${size}.png`, import.meta.url));
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    assert(width === size && height === size, `${brand}-${size}.png is ${width}x${height}`);
  }
}

if (failed) {
  console.error("Logo checks failed.");
  process.exitCode = 1;
} else {
  console.log(`Logo checks OK: ${EXPECTED.length} brands, ${LOGO_EXPORT_SIZE}x${LOGO_EXPORT_SIZE}, 26/104/208 px PNGs.`);
}
