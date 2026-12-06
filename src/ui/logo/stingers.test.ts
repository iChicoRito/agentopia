import { afterEach, describe, expect, it, vi } from "vitest";
import { playThemeStinger, stingerDuration } from "./stingers";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock("./kit/agentopia-stingers.js");
});

describe("stinger playback", () => {
  it("keeps the kit durations", () => {
    expect(stingerDuration("hq")).toBe(1085);
    expect(stingerDuration("library")).toBe(1235);
    expect(stingerDuration("lounge")).toBe(1395);
  });

  it("installs no app draws over the kit's hq, library and lounge stingers", async () => {
    vi.doUnmock("./kit/agentopia-stingers.js");
    vi.resetModules();
    const freshKit = await import("./kit/agentopia-stingers.js");
    const before = {
      hq: freshKit.STINGERS.hq.draw,
      library: freshKit.STINGERS.library.draw,
      lounge: freshKit.STINGERS.lounge.draw,
    };
    await import("./stingers");
    expect(freshKit.STINGERS.hq.draw).toBe(before.hq);
    expect(freshKit.STINGERS.library.draw).toBe(before.library);
    expect(freshKit.STINGERS.lounge.draw).toBe(before.lounge);
  });

  it("commits at once and resolves false without a DOM", async () => {
    let committed = 0;
    const played = await playThemeStinger("screen", "hq", () => committed++);
    expect(played).toBe(false);
    expect(committed).toBe(1);
  });

  it("cancel when idle is a no-op", async () => {
    vi.doUnmock("./kit/agentopia-stingers.js");
    vi.resetModules();
    vi.stubGlobal("document", {});
    const mod = await import("./stingers");
    expect(() => mod.cancelThemeStinger("screen")).not.toThrow();
    expect(() => mod.cancelThemeStinger("screen")).not.toThrow();
  });
});

type FakePlayer = ReturnType<typeof fakePlayer>;

/** A stand-in for the kit player: `cut()` fires onCut; `end()` resolves the run; `cancel()` fires onCut then resolves false. */
function fakePlayer() {
  let resolveRun: ((value: boolean) => void) | null = null;
  let resolveStarted: () => void = () => {};
  const started = new Promise<void>((r) => (resolveStarted = r));
  const player = {
    playing: false,
    cutDone: false,
    cancelCalls: 0,
    run: null as { theme: string; onCut?: () => void } | null,
    started,
    play(theme: string, opts: { onCut?: () => void } = {}) {
      if (player.playing) {
        const old = resolveRun;
        resolveRun = null;
        const wasCut = player.cutDone;
        player.playing = false;
        if (!wasCut) player.run?.onCut?.();
        old?.(false);
      }
      player.playing = true;
      player.cutDone = false;
      player.run = { theme, onCut: opts.onCut };
      resolveStarted();
      return new Promise<boolean>((r) => (resolveRun = r));
    },
    cancel() {
      player.cancelCalls += 1;
      const run = player.run;
      player.playing = false;
      run?.onCut?.();
      const r = resolveRun;
      resolveRun = null;
      r?.(false);
    },
    cut() {
      player.cutDone = true;
      player.run?.onCut?.();
    },
    end() {
      player.playing = false;
      const r = resolveRun;
      resolveRun = null;
      r?.(true);
    },
  };
  return player;
}

function mockKit(player: FakePlayer) {
  vi.doMock("./kit/agentopia-stingers.js", () => ({
    createStingerPlayer: () => player,
    STINGERS: {
      golden: { name: "", desc: "", dur: 1000, draw() {} },
      hq: { name: "", desc: "", dur: 1085, draw() {} },
      library: { name: "", desc: "", dur: 1235, draw() {} },
      lounge: { name: "", desc: "", dur: 1395, draw() {} },
    },
  }));
}

/** A fresh module with the mocked player and a DOM marker so playback does not take the no-DOM path. */
async function freshModule(player: FakePlayer) {
  vi.resetModules();
  mockKit(player);
  vi.stubGlobal("document", {});
  return import("./stingers");
}

describe("stinger playback with a player", () => {
  it("commits the newest pending pick at the cut", async () => {
    const player = fakePlayer();
    const mod = await freshModule(player);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const seen: string[] = [];
    const first = mod.playThemeStinger("screen", "hq", () => seen.push("a"));
    await player.started;
    const second = mod.playThemeStinger("screen", "library", () => seen.push("b"));
    await Promise.resolve(); // the join sets its pending pick before the cut
    player.cut();
    expect(seen).toEqual(["b"]);
    player.end();
    expect(await first).toBe(true);
    expect(await second).toBe(true);
  });

  it("cancel clears the pending pick before the player's onCut", async () => {
    const player = fakePlayer();
    const mod = await freshModule(player);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const seen: string[] = [];
    const first = mod.playThemeStinger("screen", "hq", () => seen.push("a"));
    await player.started;
    void mod.playThemeStinger("screen", "library", () => seen.push("b"));
    await Promise.resolve();
    mod.cancelThemeStinger("screen");
    expect(seen).toEqual([]); // neither the old run's a nor the pending b
    expect(player.cancelCalls).toBe(1);
    expect(await first).toBe(false);
  });

  it("reduced motion cancels the running stinger and its pending pick, then commits", async () => {
    const player = fakePlayer();
    const mod = await freshModule(player);
    const motion = { matches: false };
    vi.stubGlobal("matchMedia", () => motion);
    const seen: string[] = [];
    const first = mod.playThemeStinger("screen", "hq", () => seen.push("a"));
    await player.started;
    void mod.playThemeStinger("screen", "library", () => seen.push("b"));
    await Promise.resolve();
    motion.matches = true;
    const played = await mod.playThemeStinger("screen", "lounge", () => seen.push("c"));
    expect(played).toBe(false);
    expect(seen).toEqual(["c"]);
    expect(player.cancelCalls).toBe(1);
    expect(await first).toBe(false);
  });

  it("a joined pick's promise resolves when the run ends, not before", async () => {
    const player = fakePlayer();
    const mod = await freshModule(player);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const first = mod.playThemeStinger("screen", "hq", () => {});
    await player.started;
    let joinedSettled = false;
    const joined = mod.playThemeStinger("screen", "library", () => {});
    void joined.then(() => (joinedSettled = true));
    await Promise.resolve();
    await Promise.resolve();
    expect(joinedSettled).toBe(false);
    player.end();
    expect(await first).toBe(true);
    expect(await joined).toBe(true);
    await Promise.resolve();
    expect(joinedSettled).toBe(true);
  });
});
