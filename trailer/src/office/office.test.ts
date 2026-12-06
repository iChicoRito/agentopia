import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import test from "node:test";
import {buildCues, assertBuildCoversMap} from "./buildScript.ts";
import {tileToScreen, mapBounds} from "./iso.ts";
import {depthOf, furnitureDepth, mascotDepth, LAYER, onWallPlane} from "./depth.ts";
import {walkSchedule, walkPose, facingBetween} from "./walk.ts";
import type {BeatMap} from "../timing/types.ts";

// The shared app modules use extensionless imports. Resolve them for Node's standalone trailer tests.
const appModules = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier) ? `${specifier}.ts` : specifier, context);
  },
});
const {parseAtlasTags, parseCharacterSheet, parseMap, tileAnchor, characterFramePath} = await import("./loadOffice.ts");
appModules.deregister();

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const tmj = read("../../../src/assets/office/default.tmj");
const tsj = read("../../../src/assets/office/tiles.tsj");
const beatMap = read("../../data/beatmap.main.json") as BeatMap;

test("parseMap reads the current 12x12 default office", () => {
  const {map, tiles} = parseMap(tmj, tsj);
  assert.equal(map.width, 12);
  assert.equal(map.height, 12);
  assert.equal(map.floor.length, 144);
  assert.equal(map.floor.filter(Boolean).length, 144);
  assert.equal(map.walls.length, 144);
  assert.equal(map.walls.filter(Boolean).length, 23);
  assert.equal(map.furniture.length, 66);
  assert.equal(map.areas.length, 5);
  assert.equal(map.interactions.length, 17);
  assert.equal(tiles.size, 3786);
  assert.deepEqual(
    map.areas.map((a) => a.id).sort(),
    ["conference", "engineering", "entrance", "lounge", "research"],
  );
});

test("tileAnchor matches the app's placeTile formula", () => {
  const {tiles} = parseMap(tmj, tsj);
  assert.deepEqual(tileAnchor(tiles, 31, 0, 0), {x: -12, y: -31, w: 26, h: 45, ax: 12, ay: 47});
  assert.deepEqual(tileAnchor(tiles, 9, 0, 0), {x: -15, y: 0, w: 30, h: 16, ax: 15, ay: 16});
  assert.deepEqual(tileAnchor(tiles, 337, 0, 0), {x: -14, y: -14, w: 43, h: 36, ax: 30, ay: 38});
});

test("iso projection and bounds", () => {
  assert.deepEqual(tileToScreen(0, 0), {x: 0, y: 0});
  assert.deepEqual(tileToScreen(1, 0), {x: 16, y: 8});
  assert.deepEqual(tileToScreen(0, 1), {x: -16, y: 8});
  assert.deepEqual(mapBounds(12, 12), {x: -192, y: -64, w: 384, h: 264});
});

test("depth keeps a character in front of the desk it sits at", () => {
  const {map, tiles} = parseMap(tmj, tsj);
  const desk = map.furniture.find((f) => tiles.get(f.gid)?.name === "workstation_slate");
  assert.ok(desk);
  const seat = {tx: desk.tx, ty: desk.ty + desk.h};
  assert.ok(mascotDepth({x: seat.tx + 0.5, y: seat.ty + 0.5}) > furnitureDepth(desk, false));
  assert.ok(depthOf({tx: 0, ty: 0, w: 1, h: 1}, LAYER.furniture) < depthOf({tx: 0, ty: 0, w: 1, h: 1}, LAYER.character));
  const wallMap = {width: map.width, walls: map.walls, tiles};
  assert.equal(typeof onWallPlane(desk, wallMap), "boolean");
});

test("build script reveals every floor cell, wall cell and furniture piece exactly once", () => {
  const {map, tiles} = parseMap(tmj, tsj);
  const cues = buildCues(map, tiles, {
    floor: 2010, floorDuration: 55, walls: 2065, wallsDuration: 28,
    structure: 2065, desks: 2121, seating: 2176, storage: 2232,
    decor: 2232, equipment: 2232, other: 2232, rooms: 2287,
  });
  assert.doesNotThrow(() => assertBuildCoversMap(map, cues));
  const furniture = cues.filter((c) => c.kind === "furniture");
  assert.equal(furniture.reduce((n, c) => n + c.uids.length, 0), 66);
  assert.equal(cues.filter((c) => c.kind === "room").length, 5);
  assert.equal(cues.filter((c) => c.kind === "floor").length, 1);
  assert.equal(cues.filter((c) => c.kind === "walls").length, 1);
});

test("walkSchedule puts one tile step on each half-beat and arrives on a beat", () => {
  const path = [
    {tx: 11, ty: 11}, {tx: 8, ty: 11}, {tx: 8, ty: 5}, {tx: 10, ty: 5}, {tx: 10, ty: 1},
  ];
  const landing = beatMap.beats.findIndex((beat) => beat.bar === 8 && beat.beatInBar === 1);
  const [first, middle, last] = beatMap.beats.slice(landing - 2, landing + 1);
  const schedule = walkSchedule(beatMap, path, last.index);
  assert.deepEqual(schedule.steps, [first.frame, first.halfBeat!.frame, middle.frame, middle.halfBeat!.frame, last.frame]);
  assert.equal(schedule.start, first.frame);
  assert.equal(schedule.arrival, last.frame);
  const firstPose = walkPose(schedule, path, schedule.steps[0]);
  assert.deepEqual([firstPose.tx, firstPose.ty], [11, 11]);
  const lastPose = walkPose(schedule, path, schedule.arrival);
  assert.deepEqual([lastPose.tx, lastPose.ty], [10, 1]);
  assert.equal(facingBetween({tx: 10, ty: 2}, {tx: 10, ty: 1}), "ne");
  assert.equal(facingBetween({tx: 10, ty: 1}, {tx: 9, ty: 1}), "nw");
});

test("character sheets expose app frame counts and durations", () => {
  const mascot = read("../../../src/assets/sprites/mascot.json");
  const sheet = parseCharacterSheet(mascot, (tag, i) => `/${tag}/${i}`);
  assert.equal(sheet.frames.idle_front.length, 6);
  assert.equal(sheet.frames.idle_front[0].duration, 300);
  assert.equal(sheet.frames.walk_front.length, 4);
  assert.equal(sheet.frames.walk_front[0].duration, 110);
  assert.deepEqual(sheet.pivot, {x: 11, y: 22});
  assert.deepEqual([sheet.frame.w, sheet.frame.h], [24, 28]);

  const codex = read("../../../src/assets/sprites/codex.json");
  const codexSheet = parseCharacterSheet(codex, (tag, i) => `/${tag}/${i}`);
  assert.equal(codexSheet.frames.idle_ne.length, 6);
  assert.equal(codexSheet.frames.walk_sw.length, 4);
  assert.deepEqual(codexSheet.pivot, {x: 15, y: 28});
});

test("split frame paths follow the art-library layout", () => {
  assert.equal(
    characterFramePath("claude", "idle_front", 0),
    "app/art-library/characters/claude/frames/idle/front/idle-front-00.png",
  );
  assert.equal(
    characterFramePath("codex", "walk_ne", 3),
    "app/art-library/characters/codex/frames/walk/north-east/walk-north-east-03.png",
  );
});

test("sprite atlases keep their frame tags", () => {
  const screens = read("../../../src/assets/sprites/screens.json");
  const tags = parseAtlasTags(screens);
  assert.equal(tags.screen_code.length, 3);
  assert.equal(tags.screen_code[0].duration, 260);
  assert.equal(tags.screen_code[0].w, 10);
});
