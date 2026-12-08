import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {CUES_04A} from "../kit/cues.ts";
import {cameraAt} from "../office/camera.ts";
import {DROP_FRAMES, type OfficeMap, type TileMeta} from "../office/types.ts";
import {cueFrame, getBeatMap} from "../timing/map.ts";
import type {Cut} from "../types.ts";
import {buildPlan, cursorAt, ghostAt, LANDSCAPE, PAGE, PORTRAIT, type Box, type PanelItem, type Tab} from "./04a/plan.ts";
import {builderScript, GRID_OFFICES, HERO, HERO_CAMERA, screenAt, WALL_CAMERA, worldOf} from "./04a/script.ts";

// The few tileset and map fields the plan reads, straight from the staged JSON (loadOffice.ts needs the app).
type Json = Record<string, any>;
const props = (o: Json) => Object.fromEntries((o.properties ?? []).map((p: Json) => [p.name, p.value]));
const tsj = JSON.parse(readFileSync(new URL("../../public/app/office/tiles.tsj", import.meta.url), "utf8"));
const tiles = new Map<number, TileMeta>(tsj.tiles.map((raw: Json) => {
  const p = props(raw);
  const [fw, fh] = String(p.footprint ?? "1x1").split("x").map(Number);
  return [raw.id + 1, {
    gid: raw.id + 1, name: String(p.name ?? ""), x: raw.x, y: raw.y, w: raw.width, h: raw.height,
    ax: Number(p.ax ?? 0), ay: Number(p.ay ?? 0), footprint: [fw, fh], facing: p.facing ?? null,
    asset: p.asset ?? null, seat: p.seat === true, blocks: p.blocks === true, layer: p.layer ?? null,
    screens: null, front: p.front ?? null, open: p.open ?? null, door: null,
    ...(p.category ? {category: p.category} : {}),
  } satisfies TileMeta];
}));
function office(name: string): OfficeMap {
  const m = JSON.parse(readFileSync(new URL(`../../public/app/offices/${name}.tmj`, import.meta.url), "utf8"));
  const layer = (id: string) => m.layers.find((l: Json) => l.name === id);
  return {
    width: m.width, height: m.height, tileW: 32, tileH: 16,
    floor: layer("floor").data, walls: layer("walls").data,
    furniture: layer("furniture").objects.map((o: Json, uid: number) => {
      const [w, h] = tiles.get(o.gid)!.footprint;
      return {uid, gid: o.gid, tx: o.x / 16 - w, ty: o.y / 16 - h, w, h};
    }),
    areas: layer("areas").objects.map((o: Json) => ({id: o.name, tx: o.x / 16, ty: o.y / 16, w: o.width / 16, h: o.height / 16})),
    interactions: [],
  };
}
const START: Record<Cut, number> = {main: 1110, "60": 0, "15": 0};
for (const cut of ["60", "15"] as const) {
  const map = getBeatMap(cut);
  START[cut] = cueFrame(map, {kind: "bar", bar: cut === "60" ? 17 : 65});
}
const themes = {items: Array.from({length: PAGE}, (): PanelItem => ({kind: "pattern", office: "Garage Startup"})), pick: 2};
const plansFor = (cut: Cut, layout = LANDSCAPE) => builderScript(cut, START[cut], layout).screens.map((s) =>
  ({...s, map: office(s.office), plan: buildPlan({map: office(s.office), tiles, phases: s.phases, setup: s.setup, themes, layout})}));

test("every screen builds its whole office, each cell and piece once, inside its own steps", () => {
  for (const cut of ["main", "60", "15"] as const) {
    for (const {office: name, map, plan, phases} of plansFor(cut)) {
      const floors = plan.build.flatMap((c) => (c.kind === "floor" ? c.cells : []));
      const walls = plan.build.flatMap((c) => (c.kind === "walls" ? c.cells : []));
      const pieces = plan.build.flatMap((c) => (c.kind === "furniture" ? c.uids : []));
      assert.equal(floors.length, map.floor.filter(Boolean).length, `${cut} ${name} floors`);
      assert.equal(new Set(floors.map(String)).size, floors.length, `${cut} ${name} floor twice`);
      assert.equal(walls.length, map.walls.filter(Boolean).length, `${cut} ${name} walls`);
      assert.deepEqual([...pieces].sort((a, b) => a - b), map.furniture.map((f) => f.uid), `${cut} ${name} furniture`);
      const frames = new Set(phases.flatMap((p) => [...p.slots, p.end]));
      for (const e of plan.events) if (e.kind === "land") assert.ok(frames.has(e.at), `${cut} ${name} lands off its slots at ${e.at}`);
      assert.ok(plan.events.every((e, i) => i === 0 || e.at >= plan.events[i - 1].at), `${cut} ${name} out of order`);
      // Nothing moves before its tab is clicked: a piece or a wall starts to fall DROP_FRAMES before it lands.
      const tabAt = new Map(plan.events.flatMap((e) => (e.kind === "tab" ? [[e.tab, e.at] as const] : [])));
      for (const e of plan.events) {
        if (e.kind === "tab" || e.kind === "room") continue;
        const starts = e.kind === "land" || (e.kind === "sweep" && e.tab === "walls") ? e.at - DROP_FRAMES : e.at;
        assert.ok(starts > tabAt.get(e.tab)!, `${cut} ${name} ${e.kind} at ${e.at} starts before its tab`);
      }
    }
  }
});

test("the hero builds Garage Startup one step per half-beat, the cursor on every click", () => {
  const map = getBeatMap("main");
  const halfBeats = new Set(map.beats.flatMap((b) => [b.frame, b.halfBeat?.frame ?? b.frame]).map((f) => f - START.main));
  const hero = plansFor("main")[HERO];
  assert.equal(hero.office, "Garage Startup");
  const {plan} = hero;
  for (const e of plan.events) assert.ok(halfBeats.has(e.at), `${e.kind} at ${e.at} is off the beat`);
  // Every step has its own slot: the cursor reaches each click.
  const clicks = plan.events.filter((e) => e.kind !== "sweep" && !("auto" in e && e.auto)).length;
  assert.equal(plan.stops.filter((s) => !s.drag).length, clicks);
  for (const stop of plan.stops) {
    const p = cursorAt(plan.stops, stop.at);
    assert.deepEqual([Math.round(p.x), Math.round(p.y)], [Math.round(stop.path[0].x), Math.round(stop.path[0].y)]);
  }
  // At each click the carried piece hangs over the cell it lands on.
  for (const e of plan.events) {
    if (e.kind !== "land") continue;
    const before = e.at - DROP_FRAMES - 1;
    if (before < e.from) continue;
    const f = hero.map.furniture[e.uids[0]];
    const ghost = ghostAt(plan, tiles, before, cursorAt(plan.stops, e.at - DROP_FRAMES));
    assert.deepEqual(ghost && [ghost.tx, ghost.ty], [f.tx, f.ty], `ghost of ${e.uids[0]}`);
  }
});

test("the camera eases out to the wall on bar 25 while the hero builds, and every office is done before bar 28", () => {
  const map = getBeatMap("main");
  const script = builderScript("main", START.main);
  const at = (bar: number, beatInBar = 1) => cueFrame(map, {kind: "barBeat", bar, beatInBar}) - START.main;
  assert.deepEqual(cameraAt(script.cameraKeys, at(23, 3)), HERO_CAMERA);
  assert.deepEqual(cameraAt(script.cameraKeys, at(25)), WALL_CAMERA);
  assert.equal(script.pulse, at(27, 4));
  assert.ok(script.pulse! < at(28), "all built before the montage");
  for (const {office: name, plan} of plansFor("main")) assert.ok(plan.done < script.pulse!, `${name} done at ${plan.done}`);
  assert.deepEqual([...GRID_OFFICES].sort(), [...new Set(GRID_OFFICES)].sort());
});

test("the hit-list cues are the hero's steps", () => {
  const map = getBeatMap("main");
  const frameOf = (bar: number, beatInBar: number, half = false) => {
    const beat = map.beats.find((b) => b.bar === bar && b.beatInBar === beatInBar)!;
    return (half ? beat.halfBeat!.frame : beat.frame) - START.main;
  };
  const script = builderScript("main", START.main);
  const {plan} = plansFor("main")[HERO];
  const tab = (t: Tab) => plan.events.find((e) => e.kind === "tab" && e.tab === t)!.at;
  const [, wall] = script.cameraKeys;
  const zoom = wall.at - wall.move!;
  assert.ok(zoom > tab("furniture") && zoom < plan.done, "the zoom starts while the hero is still building");
  assert.deepEqual(CUES_04A.map((c) => [c.id, frameOf(c.bar!, c.beatInBar!, c.half)]), [
    ["04a-grid", plan.setup], ["04a-floor", tab("floor")], ["04a-walls", tab("walls")], ["04a-furniture", tab("furniture")],
    ["04a-zoom", zoom], ["04a-wall", wall.at], ["04a-decor", tab("decor")], ["04a-rooms", tab("rooms")],
    ["04a-theme", tab("theme")], ["04a-all-built", script.pulse],
  ]);
});

const inside = (inner: Box, outer: Box) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;

test("the portrait layout is 540x620 in a 540x960 frame, six tabs and six tiles across the panel", () => {
  assert.deepEqual(PORTRAIT.screen, {w: 540, h: 620});
  assert.deepEqual(PORTRAIT.view, {x: 6, y: 20, w: 528, h: 400});
  assert.deepEqual(PORTRAIT.panel, {x: 6, y: 430, w: 528, h: 180});
  assert.equal(PORTRAIT.page, PAGE);
  assert.deepEqual(worldOf(PORTRAIT), {w: 1620, h: 1860});
  assert.equal(PORTRAIT.screen.w / 3, 180);
  assert.equal(Math.round(PORTRAIT.screen.h / 3), 207);
  // The cursor enters below the screen, not over the panel.
  assert.ok(PORTRAIT.cursorEntry.y > PORTRAIT.screen.h, "cursor entry below the screen");
  // Six tabs and six tiles, left to right, all inside the panel and clear of each other.
  for (let i = 0; i < PORTRAIT.page; i++) {
    const tab = PORTRAIT.tabBox(i);
    const tile = PORTRAIT.tileBox(i);
    assert.ok(inside(tab, PORTRAIT.panel), `tab ${i} inside the panel`);
    assert.ok(inside(tile, PORTRAIT.panel), `tile ${i} inside the panel`);
    if (i > 0) {
      assert.ok(tab.x >= PORTRAIT.tabBox(i - 1).x + PORTRAIT.tabBox(i - 1).w, `tab ${i} clear of tab ${i - 1}`);
      assert.ok(tile.x >= PORTRAIT.tileBox(i - 1).x + PORTRAIT.tileBox(i - 1).w, `tile ${i} clear of tile ${i - 1}`);
    }
  }
  // Six tiles share one row; the page target and build bar are along the panel bottom.
  assert.equal(new Set(Array.from({length: PORTRAIT.page}, (_, s) => PORTRAIT.tileBox(s).y)).size, 1);
  assert.ok(PORTRAIT.tabBox(0).y < PORTRAIT.tileBox(0).y);
  assert.ok(PORTRAIT.bar.y >= PORTRAIT.tileBox(0).y + PORTRAIT.tileBox(0).h, "build bar below the tiles");
  assert.ok(PORTRAIT.pageBox.y >= PORTRAIT.tileBox(0).y + PORTRAIT.tileBox(0).h, "page target below the tiles");
  assert.ok(inside(PORTRAIT.bar, PORTRAIT.panel) && inside(PORTRAIT.pageBox, PORTRAIT.panel));
  // The landscape layout keeps its old values.
  assert.deepEqual(LANDSCAPE.screen, {w: 608, h: 336});
  assert.deepEqual(LANDSCAPE.tabBox(0), {x: 424, y: 26, w: 26, h: 22});
  assert.deepEqual(LANDSCAPE.tileBox(3), {x: 424, y: 136, w: 54, h: 62});
});

test("the portrait plan builds all nine offices on the main-cut steps, the cursor on every click", () => {
  const script = builderScript("main", START.main, PORTRAIT);
  const screens = plansFor("main", PORTRAIT);
  for (const {office: name, map, plan, phases} of screens) {
    const floors = plan.build.flatMap((c) => (c.kind === "floor" ? c.cells : []));
    const walls = plan.build.flatMap((c) => (c.kind === "walls" ? c.cells : []));
    const pieces = plan.build.flatMap((c) => (c.kind === "furniture" ? c.uids : []));
    assert.equal(floors.length, map.floor.filter(Boolean).length, `${name} floors`);
    assert.equal(new Set(floors.map(String)).size, floors.length, `${name} floor twice`);
    assert.equal(walls.length, map.walls.filter(Boolean).length, `${name} walls`);
    assert.deepEqual([...pieces].sort((a, b) => a - b), map.furniture.map((f) => f.uid), `${name} furniture`);
    const frames = new Set(phases.flatMap((p) => [...p.slots, p.end]));
    for (const e of plan.events) if (e.kind === "land") assert.ok(frames.has(e.at), `${name} lands off its slots at ${e.at}`);
    assert.ok(plan.events.every((e, i) => i === 0 || e.at >= plan.events[i - 1].at), `${name} out of order`);
    // Nothing moves or is clicked before its tab opens.
    const tabAt = new Map(plan.events.flatMap((e) => (e.kind === "tab" ? [[e.tab, e.at] as const] : [])));
    for (const e of plan.events) {
      if (e.kind === "tab" || e.kind === "room") continue;
      const starts = e.kind === "land" || (e.kind === "sweep" && e.tab === "walls") ? e.at - DROP_FRAMES : e.at;
      assert.ok(starts > tabAt.get(e.tab)!, `${name} ${e.kind} at ${e.at} starts before its tab`);
    }
    // The cursor can reach every stop; overlapping clicks share a stop, as on the landscape screen.
    const clicks = plan.events.filter((e) => e.kind !== "sweep" && !("auto" in e && e.auto)).length;
    assert.ok(plan.stops.filter((s) => !s.drag).length <= clicks, `${name} too many click stops`);
    for (const stop of plan.stops) {
      const p = cursorAt(plan.stops, stop.at, PORTRAIT.cursorEntry);
      assert.deepEqual([Math.round(p.x), Math.round(p.y)], [Math.round(stop.path[0].x), Math.round(stop.path[0].y)], `${name} stop at ${stop.at}`);
    }
    assert.ok(plan.done < (script.pulse ?? Infinity), `${name} done before the pulse`);
  }

  // The hero: one stop per click, every target on the portrait screen, and each carried piece over its cell.
  const hero = screens[HERO];
  const heroClicks = hero.plan.events.filter((e) => e.kind !== "sweep" && !("auto" in e && e.auto)).length;
  assert.equal(hero.plan.stops.filter((s) => !s.drag).length, heroClicks, "hero click stops");
  for (const stop of hero.plan.stops) {
    if (stop.drag) continue;
    assert.ok(stop.path[0].x >= 0 && stop.path[0].x < PORTRAIT.screen.w && stop.path[0].y >= 0 && stop.path[0].y < PORTRAIT.screen.h, `hero click off-screen at ${stop.at}`);
  }
  for (const e of hero.plan.events) {
    if (e.kind !== "land") continue;
    const before = e.at - DROP_FRAMES - 1;
    if (before < e.from) continue;
    const f = hero.map.furniture[e.uids[0]];
    const ghost = ghostAt(hero.plan, tiles, before, cursorAt(hero.plan.stops, e.at - DROP_FRAMES, PORTRAIT.cursorEntry));
    assert.deepEqual(ghost && [ghost.tx, ghost.ty], [f.tx, f.ty], `portrait ghost of ${e.uids[0]}`);
  }

  // The hero's cue list is the landscape one, beat for beat.
  const map = getBeatMap("main");
  const frameOf = (bar: number, beatInBar: number, half = false) => {
    const beat = map.beats.find((b) => b.bar === bar && b.beatInBar === beatInBar)!;
    return (half ? beat.halfBeat!.frame : beat.frame) - START.main;
  };
  const tab = (t: Tab) => hero.plan.events.find((e) => e.kind === "tab" && e.tab === t)!.at;
  const [, wall] = script.cameraKeys;
  const zoom = wall.at - wall.move!;
  assert.ok(zoom > tab("furniture") && zoom < hero.plan.done, "the zoom starts while the hero is still building");
  assert.deepEqual(CUES_04A.map((c) => [c.id, frameOf(c.bar!, c.beatInBar!, c.half)]), [
    ["04a-grid", hero.plan.setup], ["04a-floor", tab("floor")], ["04a-walls", tab("walls")], ["04a-furniture", tab("furniture")],
    ["04a-zoom", zoom], ["04a-wall", wall.at], ["04a-decor", tab("decor")], ["04a-rooms", tab("rooms")],
    ["04a-theme", tab("theme")], ["04a-all-built", script.pulse],
  ]);
});

test("the portrait camera puts the hero screen at y=170 and the whole wall at 1/3 in the 540x960 frame", () => {
  const script = builderScript("main", START.main, PORTRAIT);
  const design = {width: 540, height: 960};
  const [heroKey, wallKey] = script.cameraKeys;
  const hero = cameraAt(script.cameraKeys, wallKey.at - wallKey.move! - 1, design);
  assert.deepEqual(hero, heroKey.camera);
  assert.equal(hero.zoom, 1);
  const p = screenAt(HERO, PORTRAIT);
  assert.deepEqual([Math.round(hero.x + p.x * hero.zoom), Math.round(hero.y + p.y * hero.zoom)], [0, 170], "hero screen at (0,170)");
  const wall = cameraAt(script.cameraKeys, wallKey.at, design);
  assert.deepEqual(wall, {zoom: 1 / 3, x: 0, y: 170});
  assert.deepEqual(worldOf(PORTRAIT), {w: 540 / (1 / 3), h: 620 / (1 / 3)});
  assert.equal(Math.round((960 - worldOf(PORTRAIT).h * wall.zoom) / 2), wall.y, "wall centred vertically");
  assert.equal(Math.round((540 - worldOf(PORTRAIT).w * wall.zoom) / 2), wall.x, "wall centred horizontally");
  assert.equal(script.pulse, builderScript("main", START.main).pulse, "same pulse cue");
});
