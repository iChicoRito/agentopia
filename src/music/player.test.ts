import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMusicStore, routeGain, TRACKS } from "./player";

class FakeAudio {
  static instances: FakeAudio[] = [];
  src = "";
  volume = 1;
  currentTime = 0;
  duration = Number.NaN;
  preload = "";
  paused = true;
  playCalls = 0;
  pauseCalls = 0;
  private listeners = new Map<string, Set<() => void>>();

  constructor() {
    FakeAudio.instances.push(this);
  }

  addEventListener(type: string, listener: () => void): void {
    const set = this.listeners.get(type) ?? new Set<() => void>();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  play(): Promise<void> {
    this.paused = false;
    this.playCalls += 1;
    return Promise.resolve();
  }

  pause(): void {
    this.paused = true;
    this.pauseCalls += 1;
  }

  load(): void {}

  emit(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }
}

let store: ReturnType<typeof createMusicStore>;
let audio: FakeAudio;

beforeEach(() => {
  FakeAudio.instances = [];
  vi.stubGlobal("Audio", FakeAudio);
  store = createMusicStore();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("music player", () => {
  test("starts idle with loop all, no shuffle and full volume", () => {
    const s = store.getState();
    expect(s.current).toBeNull();
    expect(s.playing).toBe(false);
    expect(s.loop).toBe("all");
    expect(s.shuffle).toBe(false);
    expect(s.volume).toBe(1);
    expect(s.position).toBe(0);
    expect(s.route).toBe("office");
    expect(FakeAudio.instances).toHaveLength(0);
  });

  test("routeGain is full only on Home and in the builder", () => {
    expect(routeGain("office")).toBe(1);
    expect(routeGain("myoffice")).toBe(1);
    expect(routeGain("history")).toBe(0.5);
    expect(routeGain("integrations")).toBe(0.5);
    expect(routeGain("settings")).toBe(0.5);
  });

  test("effective volume follows the route and the user's volume", () => {
    store.getState().choose(0);
    audio = FakeAudio.instances[0];
    expect(audio.volume).toBe(1);

    store.getState().setRoute("myoffice");
    expect(audio.volume).toBe(1);
    store.getState().setRoute("office");
    expect(audio.volume).toBe(1);
    store.getState().setRoute("settings");
    expect(audio.volume).toBe(0.5);
    store.getState().setRoute("history");
    expect(audio.volume).toBe(0.5);
    store.getState().setRoute("office");
    expect(audio.volume).toBe(1);

    store.getState().setVolume(0.6);
    expect(audio.volume).toBeCloseTo(0.6);
    store.getState().setRoute("integrations");
    expect(audio.volume).toBeCloseTo(0.3);
    store.getState().setRoute("myoffice");
    expect(audio.volume).toBeCloseTo(0.6);
  });

  test("a new element gets the current effective volume", () => {
    store.getState().setVolume(0.8);
    store.getState().setRoute("history");
    store.getState().choose(0);
    expect(FakeAudio.instances[0].volume).toBeCloseTo(0.4);
  });

  test("choose plays the track and reuses one element", () => {
    store.getState().choose(2);
    audio = FakeAudio.instances[0];
    let s = store.getState();
    expect(s.current).toBe(2);
    expect(s.playing).toBe(true);
    expect(audio.src).toBe(TRACKS[2].src);

    store.getState().choose(4);
    expect(FakeAudio.instances).toHaveLength(1);
    s = store.getState();
    expect(s.current).toBe(4);
    expect(audio.src).toBe(TRACKS[4].src);
  });

  test("play with nothing chosen starts the first track", () => {
    store.getState().play();
    expect(store.getState().current).toBe(0);
    expect(store.getState().playing).toBe(true);
    expect(FakeAudio.instances).toHaveLength(1);
  });

  test("toggle pauses and resumes, stop pauses and rewinds to the start", () => {
    store.getState().choose(1);
    audio = FakeAudio.instances[0];

    store.getState().toggle();
    expect(store.getState().playing).toBe(false);
    expect(audio.paused).toBe(true);

    store.getState().toggle();
    expect(store.getState().playing).toBe(true);
    expect(audio.paused).toBe(false);

    audio.currentTime = 42;
    store.getState().stop();
    const s = store.getState();
    expect(s.playing).toBe(false);
    expect(s.position).toBe(0);
    expect(audio.currentTime).toBe(0);
    expect(audio.paused).toBe(true);
  });

  test("next and prev wrap around the track list", () => {
    store.getState().choose(TRACKS.length - 1);
    store.getState().next();
    expect(store.getState().current).toBe(0);

    store.getState().prev();
    expect(store.getState().current).toBe(TRACKS.length - 1);
  });

  test("prev restarts the track when past 3 seconds", () => {
    store.getState().choose(2);
    store.getState().seek(5);
    store.getState().prev();
    expect(store.getState().current).toBe(2);
    expect(store.getState().position).toBe(0);
  });

  test("seek clamps to the track duration", () => {
    store.getState().choose(0);
    audio = FakeAudio.instances[0];
    audio.duration = 180;
    audio.emit("loadedmetadata");

    store.getState().seek(200);
    expect(store.getState().position).toBe(180);
    expect(audio.currentTime).toBe(180);

    store.getState().seek(-5);
    expect(store.getState().position).toBe(0);
  });

  test("position and duration come from the audio element", () => {
    store.getState().choose(0);
    audio = FakeAudio.instances[0];
    audio.duration = 180;
    audio.emit("loadedmetadata");
    expect(store.getState().duration).toBe(180);

    audio.currentTime = 12;
    audio.emit("timeupdate");
    expect(store.getState().position).toBe(12);
    expect(store.getState().duration).toBe(180);
  });

  test("ended with loop one repeats the track", () => {
    store.getState().setLoop("one");
    store.getState().choose(1);
    audio = FakeAudio.instances[0];
    audio.currentTime = 120;

    audio.emit("ended");
    const s = store.getState();
    expect(s.current).toBe(1);
    expect(s.playing).toBe(true);
    expect(s.position).toBe(0);
    expect(audio.currentTime).toBe(0);
    expect(audio.playCalls).toBe(2);
  });

  test("ended with loop all plays the next track and wraps at the end", () => {
    store.getState().setLoop("all");
    store.getState().choose(TRACKS.length - 1);
    audio = FakeAudio.instances[0];

    audio.emit("ended");
    expect(store.getState().current).toBe(0);
    expect(store.getState().playing).toBe(true);
  });

  test("ended with loop off plays on until the last track, then stops", () => {
    store.getState().setLoop("off");
    store.getState().choose(0);
    audio = FakeAudio.instances[0];

    audio.emit("ended");
    expect(store.getState().current).toBe(1);
    expect(store.getState().playing).toBe(true);

    store.getState().choose(TRACKS.length - 1);
    audio.emit("ended");
    const s = store.getState();
    expect(s.current).toBe(TRACKS.length - 1);
    expect(s.playing).toBe(false);
    expect(s.position).toBe(0);
  });

  test("ended with shuffle picks a different track", () => {
    store.getState().setShuffle(true);
    store.getState().choose(0);
    audio = FakeAudio.instances[0];

    audio.emit("ended");
    const s = store.getState();
    expect(s.current).not.toBe(0);
    expect(s.current).not.toBeNull();
    expect(s.playing).toBe(true);
  });

  test("cycleLoop goes off, all, one and back", () => {
    expect(store.getState().loop).toBe("all");
    store.getState().cycleLoop();
    expect(store.getState().loop).toBe("one");
    store.getState().cycleLoop();
    expect(store.getState().loop).toBe("off");
    store.getState().cycleLoop();
    expect(store.getState().loop).toBe("all");
  });
});
