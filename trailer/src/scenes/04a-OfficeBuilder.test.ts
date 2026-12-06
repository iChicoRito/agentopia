import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {CUES_04A} from "../kit/cues.ts";
import {cameraAt} from "../office/camera.ts";
import {DROP_FRAMES, type OfficeMap, type TileMeta} from "../office/types.ts";
import {cueFrame, getBeatMap} from "../timing/map.ts";
import type {Cut} from "../types.ts";
import {buildPlan, cursorAt, ghostAt, PAGE, type PanelItem, type Tab} from "./04a/plan.ts";
import {builderScript, GRID_OFFICES, HERO, HERO_CAMERA, WALL_CAMERA} from "./04a/script.ts";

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
const plansFor = (cut: Cut) => builderScript(cut, START[cut]).screens.map((s) =>
  ({...s, map: office(s.office), plan: buildPlan({map: office(s.office), tiles, phases: s.phases, setup: s.setup, themes})}));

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
