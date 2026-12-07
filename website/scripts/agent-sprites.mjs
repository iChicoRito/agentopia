// Cuts the agent animations the landing page shows out of the app's sprite sheets (src/assets/sprites/) into one small
// image, website/src/assets/agent-sprites.png, and writes its layout to agent-sprites.json. Needs ImageMagick (`magick`).
// Run from the repository root after the sprites change: node website/scripts/agent-sprites.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SPRITES = "src/assets/sprites";
const OUT = "website/src/assets/agent-sprites";
const CELL = 32;
const ROBOTS = ["orange", "antenna", "cat", "sprout", "headphones", "hard-hat", "glasses", "wizard", "astronaut", "bow-tie", "goggles", "terminal"];
// [id, sheet, facing]: everyone faces the viewer. Claude's sheet has front and back, the agents' four diagonals, the robots eight ways.
const CHARACTERS = [
  ["claude", "mascot", "front"],
  ["codex", "codex", "sw"],
  ["gemini", "gemini", "sw"],
  ["deepseek", "deepseek", "sw"],
  ["robot", "robot", "sw"],
  ...ROBOTS.map((r) => [r, `reference-robots/${r}`, "s"]),
];
// The app's animation names (src/office/activityMap.ts).
const STATES = ["walk", "spawn", "coding", "reading", "planning", "testing", "collaborating", "delegating", "waiting", "permission", "error", "completed", "resting"];

const tmp = mkdtempSync(join(tmpdir(), "agent-sprites-"));
const rows = [];
const states = STATES.map((name) => ({ name, frames: 0, ms: 0 }));

STATES.forEach((state, si) => {
  CHARACTERS.forEach(([id, sheet, facing], ci) => {
    const json = JSON.parse(readFileSync(`${SPRITES}/${sheet}.json`, "utf8"));
    const frames = Object.values(json.frames);
    const tag = json.meta.frameTags.find((t) => t.name === `${state}_${facing}`);
    if (!tag) throw new Error(`${sheet}: no ${state}_${facing}`);
    const picked = frames.slice(tag.from, tag.to + 1);
    const ms = Math.round(picked.reduce((s, f) => s + f.duration, 0) / picked.length);
    const s = states[si];
    if (s.frames && (s.frames !== picked.length || s.ms !== ms)) throw new Error(`${id} ${state}: ${picked.length} frames at ${ms} ms, others ${s.frames} at ${s.ms}`);
    Object.assign(s, { frames: picked.length, ms });
    const row = join(tmp, `${String(si * CHARACTERS.length + ci).padStart(4, "0")}.png`);
    const crops = picked.flatMap(({ frame: f }) => ["(", "-clone", "0", "+gravity", "-crop", `${f.w}x${f.h}+${f.x}+${f.y}`, "+repage", "-background", "none", "-gravity", "south", "-extent", `${CELL}x${CELL}`, ")"]);
    execFileSync("magick", [`${SPRITES}/${sheet}.png`, ...crops, "-delete", "0", "+append", row]);
    rows.push(row);
  });
});

execFileSync("magick", [...rows, "-background", "none", "-append", "-strip", `${OUT}.png`]);
writeFileSync(`${OUT}.json`, JSON.stringify({ cell: CELL, characters: CHARACTERS.map((c) => c[0]), states }, null, 2) + "\n");
console.log(`${rows.length} rows -> ${OUT}.png`);
