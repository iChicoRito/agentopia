import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {test} from 'node:test';

// The app's modules use bundler-style imports without extensions; this test runs them directly in Node.
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.ts`, context);
    return nextResolve(specifier, context);
  },
});
const {simulate} = await import('./sim.ts');
const {loadOffice} = await import('../../../src/office/tiled.ts');
resolver.deregister();

type Script = Parameters<typeof simulate>[1][number];
type Sim = ReturnType<typeof simulate>;
type AppMap = ReturnType<typeof loadOffice>;

const tsj = JSON.parse(readFileSync(new URL('../../../src/assets/office/tiles.tsj', import.meta.url), 'utf8'));
const office = (name: string): AppMap =>
  loadOffice(JSON.parse(readFileSync(new URL(`../../offices/${name}.tmj`, import.meta.url), 'utf8')), tsj);

/**
 * Every rule the app's movement keeps, checked on every frame of a simulation: feet on free tiles,
 * one grid step at a time, no step through a backrest, sofa arm or glass, and no seat crossed on the way.
 */
export function assertWalks(map: AppMap, sim: Sim): void {
  const last = new Map<string, {tx: number; ty: number}>();
  const route = new Map<string, {tx: number; ty: number}[]>();
  sim.poses.forEach((poses, i) => {
    for (const p of poses) {
      const tile = {tx: Math.floor(p.x), ty: Math.floor(p.y)};
      const where = `${p.key} at frame ${sim.start + i} (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`;
      assert.ok(!map.isBlocked(tile.tx, tile.ty), `${where} stands in a blocked tile`);
      const before = last.get(p.key);
      if (before && (before.tx !== tile.tx || before.ty !== tile.ty)) {
        const [dx, dy] = [tile.tx - before.tx, tile.ty - before.ty];
        assert.equal(Math.abs(dx) + Math.abs(dy), 1, `${where} skips a tile`);
        assert.ok(map.crosses(before.tx, before.ty, dx, dy), `${where} walks through a blocked edge`);
        route.set(p.key, [...(route.get(p.key) ?? [before]), tile]);
      }
      last.set(p.key, tile);
      const walking = p.tag.startsWith('walk_');
      if (!walking) {
        // A finished walk: only its first and last tiles may be seats.
        const path = route.get(p.key) ?? [];
        path.slice(1, -1).forEach(t => assert.ok(!map.isSeat(t.tx, t.ty), `${p.key} crossed the seat at ${t.tx},${t.ty}`));
        route.delete(p.key);
      }
    }
  });
}

const lead = (key: string, model: string, color: number, states: Script['states']): Script => ({key, model, color, states});
const helper = (key: string, parentKey: string, agentType: string, color: number, states: Script['states']): Script =>
  ({key, parentKey, agentType, color, states});

test('the app controller walks agents to their rooms without breaking a movement rule', () => {
  for (const name of ['Garage Startup', 'Corporate HQ', 'Open Bullpen']) {
    const map = office(name);
    const scripts: Script[] = [
      lead('claude', 'claude-opus-5-5', 0, [{at: 0, state: 'discovered'}, {at: 2, state: 'coding'}]),
      lead('codex', 'gpt-5.5-codex', 1, [{at: 10, state: 'discovered'}, {at: 12, state: 'reviewing'}]),
      helper('explore', 'claude', 'Explore', 2, [{at: 60, state: 'researching'}]),
      helper('tests', 'codex', 'test-runner', 3, [{at: 70, state: 'testing'}, {at: 400, state: 'completed'}]),
      lead('gemini', 'gemini-3-pro', 4, [{at: 20, state: 'discovered'}, {at: 22, state: 'planning'}, {at: 300, state: 'idle'}]),
      lead('deepseek', 'deepseek-chat', 5, [{at: 30, state: 'discovered'}, {at: 32, state: 'debugging'}]),
    ];
    const sim = simulate(map, scripts, 600);
    assertWalks(map, sim);
    const end = sim.poses.at(-1)!;
    const by = Object.fromEntries(end.map(p => [p.key, p]));
    assert.equal(by.claude.character, 'claude');
    assert.equal(by.codex.character, 'codex');
    assert.equal(by.explore.character, 'astronaut');
    assert.equal(by.tests.character, 'goggles');
    assert.ok(by.claude.seated && by.claude.screen === 'code', `${name}: Claude codes at a desk`);
    assert.equal(by.claude.tag, `coding_${by.claude.dir === 'sw' || by.claude.dir === 'se' ? 'front' : 'back'}`);
    assert.ok(end.every(p => !p.tag.startsWith('walk_')), `${name}: everyone arrived`);
  }
});

test('the same scripts give the same frames', () => {
  const map = office('QA Test Lab');
  const scripts: Script[] = [lead('a', 'claude-opus-5-5', 0, [{at: -30, state: 'discovered'}, {at: -28, state: 'testing'}])];
  const one = simulate(map, scripts, 90);
  const two = simulate(map, scripts, 90);
  assert.equal(one.start, -30);
  assert.deepEqual(one.poses, two.poses);
});

test('scene 02 never has two agents in transit or on the same tile', async () => {
  const appModules = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.ts`, context);
      return nextResolve(specifier, context);
    },
  });
  const {scene02Cast, SCENE_02_OFFICES} = await import('../scenes/02/script.ts');
  appModules.deregister();
  const {cueFrame, getBeatMap} = await import('../timing/map.ts');
  const main = getBeatMap('main');
  for (const [index, shot] of SCENE_02_OFFICES.entries()) {
    const map = office(shot.office);
    const from = cueFrame(main, shot.from);
    const to = cueFrame(main, shot.to);
    const sim = simulate(map, scene02Cast(map, shot, index), to - from);
    sim.poses.forEach((poses, i) => {
      // Warmup frames are before the shot and are never rendered; only the shot's own frames must be clean.
      if (sim.start + i < 0) return;
      const walkers = poses.filter((p) => p.tag.startsWith('walk_'));
      assert.ok(walkers.length <= 1, `${shot.office}: ${walkers.length} agents walking at frame ${sim.start + i}`);
      const tiles = new Set(poses.map((p) => `${Math.floor(p.x)},${Math.floor(p.y)}`));
      assert.equal(tiles.size, poses.length, `${shot.office}: two agents share a tile at frame ${sim.start + i}`);
    });
  }
});

test('every office used by the trailer scenes fills with a cast that keeps the movement rules', async () => {
  // cast.ts imports the app's modules without extensions, like sim.ts; resolve them for this import only.
  const appModules = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return nextResolve(`${specifier}.ts`, context);
      return nextResolve(specifier, context);
    },
  });
  const {castSizes, officeCast} = await import('./cast.ts');
  appModules.deregister();
  const {MONTAGE_OFFICES} = await import('../scenes/04b/script.ts');
  const {SCENE_02_OFFICES} = await import('../scenes/02/script.ts');
  const {SCENE_03B_LIVE} = await import('../scenes/03b/script.ts');
  const {NEIGHBOURHOOD} = await import('../scenes/07b/plan.ts');
  const plans = [
    ...SCENE_02_OFFICES.map((shot) => ({office: shot.office, leads: shot.leads, helpers: shot.helpers, warmup: -4, every: 8})),
    ...SCENE_03B_LIVE.map((shot) => ({office: shot.office, leads: shot.leads, helpers: shot.helpers, warmup: shot.warmup, every: 10})),
    ...MONTAGE_OFFICES.map((shot) => ({office: shot.office, leads: shot.leads, helpers: shot.helpers, warmup: -2, every: 6})),
    ...NEIGHBOURHOOD.map((plot) => ({office: plot.office, leads: plot.leads, helpers: plot.helpers, warmup: 180, every: 10})),
  ];
  for (const [index, plan] of plans.entries()) {
    const map = office(plan.office);
    const size = castSizes(map, plan.leads, plan.helpers);
    assert.ok(size.leads >= 1 && size.leads <= plan.leads, `${plan.office}: leads fit its desks`);
    assert.ok(size.helpers >= 0 && size.helpers <= plan.helpers, `${plan.office}: helpers fit its rooms`);
    const sim = simulate(map, officeCast(map, {...plan, offset: index}), 200);
    assertWalks(map, sim);
  }
});

