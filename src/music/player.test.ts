import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { BGM_TRACKS, createMusicStore, LIBRARY_TRACKS, routeGain, themeTrack, titleTrackId, trackById, TRACKS } from "./player";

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

class FakeStorage {
  private data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  clear(): void {
    this.data.clear();
  }
}

let store: ReturnType<typeof createMusicStore>;
let audio: FakeAudio;
let storage: FakeStorage;

beforeEach(() => {
  FakeAudio.instances = [];
  storage = new FakeStorage();
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("localStorage", storage);
  store = createMusicStore();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("music player", () => {
  test("starts idle with loop all, no shuffle, full volume and autoplay on", () => {
    const s = store.getState();
    expect(s.current).toBeNull();
    expect(s.playing).toBe(false);
    expect(s.suspended).toBe(false);
    expect(s.autoplay).toBe(true);
    expect(s.pick).toBeNull();
    expect(s.loop).toBe("all");
    expect(s.shuffle).toBe(false);
    expect(s.volume).toBe(1);
    expect(s.position).toBe(0);
    expect(s.route).toBe("office");
    expect(FakeAudio.instances).toHaveLength(0);
  });

  test("restores autoplay, volume and pick from storage", () => {
    storage.setItem("music.autoplay", "false");
    storage.setItem("music.volume", "0.35");
    storage.setItem("music.pick", "winter");
    const restored = createMusicStore().getState();
    expect(restored.autoplay).toBe(false);
    expect(restored.volume).toBe(0.35);
    expect(restored.pick).toBe("winter");
  });

  test("autoplay is on unless the stored value is exactly false", () => {
    storage.setItem("music.autoplay", "nonsense");
    expect(createMusicStore().getState().autoplay).toBe(true);
    storage.setItem("music.autoplay", "true");
    expect(createMusicStore().getState().autoplay).toBe(true);
  });

  test("stored volume is clamped and unusable values fall back to full", () => {
    storage.setItem("music.volume", "1.6");
    expect(createMusicStore().getState().volume).toBe(1);
    storage.setItem("music.volume", "-0.2");
    expect(createMusicStore().getState().volume).toBe(0);
    storage.setItem("music.volume", "loud");
    expect(createMusicStore().getState().volume).toBe(1);
    storage.setItem("music.volume", "");
    expect(createMusicStore().getState().volume).toBe(1);
    storage.setItem("music.volume", "   ");
    expect(createMusicStore().getState().volume).toBe(1);
  });

  test("setAutoplay and setVolume persist their values", () => {
    store.getState().setAutoplay(false);
    expect(storage.getItem("music.autoplay")).toBe("false");
    expect(createMusicStore().getState().autoplay).toBe(false);

    store.getState().setVolume(0.6);
    expect(storage.getItem("music.volume")).toBe("0.6");
    expect(createMusicStore().getState().volume).toBe(0.6);
  });

  test("volume is clamped to 0..1", () => {
    store.getState().setVolume(1.4);
    expect(store.getState().volume).toBe(1);
    store.getState().setVolume(-0.2);
    expect(store.getState().volume).toBe(0);
  });

  test("track list keeps the five office tracks first and adds 50 themes plus the title", () => {
    expect(LIBRARY_TRACKS).toHaveLength(5);
    expect(LIBRARY_TRACKS.every((track) => track.theme === null)).toBe(true);
    expect(TRACKS.slice(0, 5)).toEqual(LIBRARY_TRACKS);
    expect(BGM_TRACKS).toHaveLength(51);
    expect(TRACKS).toHaveLength(56);
    expect(new Set(TRACKS.map((track) => track.id)).size).toBe(56);
    expect(TRACKS.filter((track) => track.theme !== null)).toHaveLength(50);
    expect(trackById("default-title-screen")?.theme).toBeNull();
    expect(trackById("golden")?.theme).toBe("golden");
    expect(trackById("desert")?.theme).toBe("desert");
    expect(trackById("halloween")?.theme).toBe("halloween");
  });

  test("themeTrack finds a themed track and falls back to the title track otherwise", () => {
    expect(themeTrack("golden")?.id).toBe("golden");
    expect(themeTrack("halloween")?.id).toBe("halloween");
    expect(themeTrack("unknown")?.id).toBe("default-title-screen");
  });

  test("titleTrackId uses the Agentopia Title track on a fresh profile", () => {
    expect(titleTrackId("golden", false)).toBe("default-title-screen");
    expect(titleTrackId("winter", false)).toBe("default-title-screen");
  });

  test("titleTrackId uses the chosen theme's track, including Halloween", () => {
    expect(titleTrackId("winter", true)).toBe("winter");
    expect(titleTrackId("golden", true)).toBe("golden");
    expect(titleTrackId("halloween", true)).toBe("halloween");
  });

  test("titleTrackId falls back to the Agentopia Title track for an unknown theme", () => {
    expect(titleTrackId("unknown", true)).toBe("default-title-screen");
  });

  test("playTheme starts the theme's track and returns its id", () => {
    const id = store.getState().playTheme("golden", 0);
    audio = FakeAudio.instances[0];
    expect(id).toBe("golden");
    expect(store.getState().current).toBe(TRACKS.findIndex((track) => track.id === "golden"));
    expect(store.getState().playing).toBe(true);
    expect(audio.src).toBe(trackById("golden")?.src);
  });

  test("playTheme starts Halloween and falls back to the title track for an unknown theme", () => {
    expect(store.getState().playTheme("halloween", 0)).toBe("halloween");
    audio = FakeAudio.instances[0];
    expect(audio.src).toBe(trackById("halloween")?.src);

    expect(store.getState().playTheme("unknown", 0)).toBe("default-title-screen");
    expect(audio.src).toBe(trackById("default-title-screen")?.src);
  });

  test("playTheme does not restart the same playing track", () => {
    store.getState().playTheme("golden", 0);
    audio = FakeAudio.instances[0];
    store.getState().playTheme("golden", 0);
    expect(audio.playCalls).toBe(1);
  });

  test("playTheme resumes the same track when it is paused", () => {
    store.getState().playTheme("golden", 0);
    audio = FakeAudio.instances[0];
    store.getState().pause();
    store.getState().playTheme("golden", 0);
    expect(store.getState().playing).toBe(true);
    expect(audio.playCalls).toBe(2);
  });

  test("playTrack starts an exact track and does not restart it while playing", () => {
    expect(store.getState().playTrack("default-title-screen", 0)).toBe("default-title-screen");
    audio = FakeAudio.instances[0];
    expect(store.getState().current).toBe(TRACKS.findIndex((track) => track.id === "default-title-screen"));
    expect(audio.src).toBe(trackById("default-title-screen")?.src);
    expect(audio.playCalls).toBe(1);

    expect(store.getState().playTrack("default-title-screen", 0)).toBe("default-title-screen");
    expect(audio.playCalls).toBe(1);
    expect(store.getState().current).toBe(TRACKS.findIndex((track) => track.id === "default-title-screen"));
  });

  test("playTrack resumes the same track when it is paused", () => {
    store.getState().playTrack("golden", 0);
    audio = FakeAudio.instances[0];
    store.getState().pause();
    store.getState().playTrack("golden", 0);
    expect(store.getState().playing).toBe(true);
    expect(audio.playCalls).toBe(2);
  });

  test("playTrack ignores an unknown id", () => {
    expect(store.getState().playTrack("not-a-track", 0)).toBe("");
    expect(FakeAudio.instances).toHaveLength(0);
    expect(store.getState().current).toBeNull();
  });

  test("playRandom falls back to an Office track, avoiding the current one", () => {
    store.getState().choose(0);
    vi.spyOn(Math, "random").mockReturnValue(0);
    const id = store.getState().playRandom(0);
    expect(LIBRARY_TRACKS.map((track) => track.id)).toContain(id);
    expect(trackById(id)?.theme).toBeNull();
    expect(id).not.toBe("clock-in-chimes");
    expect(store.getState().playing).toBe(true);
  });

  test("playRandom starts an Office track while paused and returns its id", () => {
    store.getState().choose(0);
    store.getState().pause();
    const id = store.getState().playRandom(0);
    expect(LIBRARY_TRACKS.map((track) => track.id)).toContain(id);
    expect(store.getState().playing).toBe(true);
    expect(TRACKS[store.getState().current ?? -1].id).toBe(id);
  });

  test("a fresh profile has no pick and playRandom starts one of the five Office tracks", () => {
    expect(storage.getItem("music.pick")).toBeNull();
    vi.spyOn(Math, "random").mockReturnValue(0);
    const id = store.getState().playRandom(0);
    expect(LIBRARY_TRACKS.map((track) => track.id)).toContain(id);
    expect(trackById(id)?.theme).toBeNull();
    expect(id).not.toBe("default-title-screen");
    expect(storage.getItem("music.pick")).toBeNull();
  });

  test("playRandom replays a saved pick, including a theme track", () => {
    storage.setItem("music.pick", "golden");
    const id = store.getState().playRandom(0);
    expect(id).toBe("golden");
    expect(store.getState().current).toBe(TRACKS.findIndex((track) => track.id === "golden"));
    expect(storage.getItem("music.pick")).toBe("golden");
  });

  test("playRandom falls back to Office when the saved pick is stale", () => {
    storage.setItem("music.pick", "not-a-track");
    vi.spyOn(Math, "random").mockReturnValue(0);
    const id = store.getState().playRandom(0);
    expect(LIBRARY_TRACKS.map((track) => track.id)).toContain(id);
    expect(trackById(id)?.theme).toBeNull();
    expect(storage.getItem("music.pick")).toBe("not-a-track");
  });

  test("a blocked storage write still keeps the explicit pick for this session", () => {
    vi.spyOn(storage, "setItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });

    store.getState().chooseById("cubicle-sync");
    expect(store.getState().pick).toBe("cubicle-sync");
    expect(storage.getItem("music.pick")).toBeNull();
    expect(store.getState().playRandom(0)).toBe("cubicle-sync");
  });

  test("a saved default-title-screen pick is replayed", () => {
    storage.setItem("music.pick", "default-title-screen");
    expect(store.getState().playRandom(0)).toBe("default-title-screen");
    expect(store.getState().current).toBe(TRACKS.findIndex((track) => track.id === "default-title-screen"));
  });

  test("the in-memory pick wins over a different stored value", () => {
    store.getState().chooseById("cubicle-sync");
    storage.setItem("music.pick", "golden");
    expect(store.getState().playRandom(0)).toBe("cubicle-sync");
  });

  test("chooseById starts a known track, remembers it, and ignores an unknown one", () => {
    store.getState().chooseById("golden");
    expect(store.getState().current).toBe(TRACKS.findIndex((track) => track.id === "golden"));
    expect(store.getState().pick).toBe("golden");
    expect(storage.getItem("music.pick")).toBe("golden");

    const before = store.getState().current;
    store.getState().chooseById("unknown");
    expect(store.getState().current).toBe(before);
    expect(store.getState().pick).toBe("golden");
    expect(storage.getItem("music.pick")).toBe("golden");
  });

  test("theme, title, transport and random playback do not overwrite the pick", () => {
    store.getState().chooseById("cubicle-sync");
    expect(storage.getItem("music.pick")).toBe("cubicle-sync");

    store.getState().playTheme("golden", 0);
    expect(storage.getItem("music.pick")).toBe("cubicle-sync");

    store.getState().playTrack("default-title-screen", 0);
    expect(storage.getItem("music.pick")).toBe("cubicle-sync");

    store.getState().next();
    expect(storage.getItem("music.pick")).toBe("cubicle-sync");

    store.getState().prev();
    expect(storage.getItem("music.pick")).toBe("cubicle-sync");

    store.getState().toggle();
    store.getState().setShuffle(true);
    expect(storage.getItem("music.pick")).toBe("cubicle-sync");

    expect(store.getState().playRandom(0)).toBe("cubicle-sync");
    expect(storage.getItem("music.pick")).toBe("cubicle-sync");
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

  test("stop with a fade ramps down, then pauses and rewinds", () => {
    vi.useFakeTimers();
    store.getState().choose(0);
    audio = FakeAudio.instances[0];
    audio.currentTime = 42;

    store.getState().stop(200);
    expect(store.getState().playing).toBe(false);
    expect(audio.paused).toBe(false);

    vi.advanceTimersByTime(100);
    expect(audio.volume).toBeCloseTo(0.5);
    expect(audio.paused).toBe(false);

    vi.advanceTimersByTime(100);
    expect(audio.volume).toBe(0);
    expect(audio.paused).toBe(true);
    expect(audio.currentTime).toBe(0);
    expect(store.getState().position).toBe(0);
  });

  test("ended during a stop fade does not start the next track", () => {
    vi.useFakeTimers();
    store.getState().choose(0);
    audio = FakeAudio.instances[0];
    const playCalls = audio.playCalls;

    store.getState().stop(200);
    audio.emit("ended");

    expect(store.getState().current).toBe(0);
    expect(store.getState().playing).toBe(false);
    expect(audio.src).toBe(TRACKS[0].src);
    expect(audio.playCalls).toBe(playCalls);

    vi.advanceTimersByTime(200);
    expect(audio.paused).toBe(true);
    expect(audio.currentTime).toBe(0);
  });

  test("a repeated setRoute does not cancel the stop fade", () => {
    vi.useFakeTimers();
    store.getState().choose(0);
    audio = FakeAudio.instances[0];
    audio.currentTime = 42;

    store.getState().stop(200);
    store.getState().setRoute("office");
    vi.advanceTimersByTime(200);

    expect(audio.paused).toBe(true);
    expect(audio.currentTime).toBe(0);
    expect(store.getState().position).toBe(0);
  });

  test("a real setRoute during stop(200) still pauses and rewinds", () => {
    vi.useFakeTimers();
    store.getState().choose(0);
    audio = FakeAudio.instances[0];
    audio.currentTime = 42;

    store.getState().stop(200);
    store.getState().setRoute("settings");
    expect(store.getState().route).toBe("settings");

    vi.advanceTimersByTime(100);
    expect(audio.paused).toBe(false);
    vi.advanceTimersByTime(100);

    expect(audio.paused).toBe(true);
    expect(audio.currentTime).toBe(0);
    expect(audio.volume).toBe(0);
    expect(store.getState().position).toBe(0);
  });

  test("a real setVolume during stop(200) still pauses and rewinds", () => {
    vi.useFakeTimers();
    store.getState().choose(0);
    audio = FakeAudio.instances[0];
    audio.currentTime = 42;

    store.getState().stop(200);
    store.getState().setVolume(0.3);
    expect(store.getState().volume).toBe(0.3);

    vi.advanceTimersByTime(200);
    expect(audio.paused).toBe(true);
    expect(audio.currentTime).toBe(0);
    expect(store.getState().position).toBe(0);
  });

  test("playTheme fades in to the effective gain", () => {
    vi.useFakeTimers();
    store.getState().setVolume(0.8);
    store.getState().setRoute("settings");
    store.getState().playTheme("golden");

    audio = FakeAudio.instances[0];
    expect(audio.volume).toBe(0);
    vi.advanceTimersByTime(200);
    expect(audio.volume).toBeCloseTo(0.4);
  });

  test("setVolume cancels an active fade", () => {
    vi.useFakeTimers();
    store.getState().playTheme("golden");
    audio = FakeAudio.instances[0];
    vi.advanceTimersByTime(40);

    store.getState().setVolume(0.5);
    expect(audio.volume).toBe(0.5);
    vi.advanceTimersByTime(300);
    expect(audio.volume).toBe(0.5);
  });

  test("a repeated setVolume does not cancel an active fade", () => {
    vi.useFakeTimers();
    store.getState().playTheme("golden");
    audio = FakeAudio.instances[0];
    vi.advanceTimersByTime(40);
    const mid = audio.volume;
    expect(mid).toBeGreaterThan(0);

    store.getState().setVolume(1);
    expect(audio.volume).toBe(mid);
    vi.advanceTimersByTime(200);
    expect(audio.volume).toBe(1);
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

describe("music activity suspension", () => {
  test("suspending pauses the element and keeps the track and position", () => {
    store.getState().choose(2);
    const audio = FakeAudio.instances[0];
    audio.currentTime = 42;
    audio.emit("timeupdate");

    store.getState().setSuspended(true);

    expect(store.getState().suspended).toBe(true);
    expect(store.getState().playing).toBe(false);
    expect(store.getState().current).toBe(2);
    expect(audio.paused).toBe(true);
    expect(audio.currentTime).toBe(42);
    expect(audio.src).toBe(TRACKS[2].src);
  });

  test("resuming plays the same element at the same position", () => {
    store.getState().choose(1);
    const audio = FakeAudio.instances[0];
    audio.currentTime = 42;
    store.getState().setSuspended(true);
    const plays = audio.playCalls;

    store.getState().setSuspended(false);

    expect(store.getState().suspended).toBe(false);
    expect(store.getState().playing).toBe(true);
    expect(audio.playCalls).toBe(plays + 1);
    expect(audio.currentTime).toBe(42);
    expect(FakeAudio.instances).toHaveLength(1);
  });

  test("a manual pause stays paused after losing and regaining activity", () => {
    store.getState().choose(0);
    const audio = FakeAudio.instances[0];
    store.getState().pause();
    const plays = audio.playCalls;

    store.getState().setSuspended(true);
    store.getState().setSuspended(false);

    expect(store.getState().playing).toBe(false);
    expect(audio.playCalls).toBe(plays);
    expect(audio.paused).toBe(true);
  });

  test("suspending with no element creates none, and resuming has nothing to play", () => {
    store.getState().setSuspended(true);
    store.getState().setSuspended(false);

    expect(FakeAudio.instances).toHaveLength(0);
    expect(store.getState().current).toBeNull();
    expect(store.getState().playing).toBe(false);
  });

  test("suspending during a stop fade clears it without rewinding or resuming", () => {
    vi.useFakeTimers();
    store.getState().choose(0);
    const audio = FakeAudio.instances[0];
    audio.currentTime = 42;
    store.getState().stop(200);
    expect(store.getState().playing).toBe(false);

    store.getState().setSuspended(true);
    vi.advanceTimersByTime(500);

    expect(audio.paused).toBe(true);
    expect(audio.currentTime).toBe(42);
    store.getState().setSuspended(false);
    expect(store.getState().playing).toBe(false);
    expect(audio.playCalls).toBe(1);
  });

  test("starting a track while suspended selects it silently and plays it on resume", () => {
    store.getState().setSuspended(true);
    store.getState().chooseById("golden");
    const audio = FakeAudio.instances[0];

    expect(store.getState().playing).toBe(false);
    expect(audio.playCalls).toBe(0);
    expect(store.getState().current).toBe(TRACKS.findIndex((track) => track.id === "golden"));
    expect(audio.src).toBe(trackById("golden")?.src);

    store.getState().setSuspended(false);
    expect(store.getState().playing).toBe(true);
    expect(audio.playCalls).toBe(1);
  });

  test("play while suspended keeps the selected track silent and resumes later", () => {
    store.getState().choose(0);
    const audio = FakeAudio.instances[0];
    store.getState().setSuspended(true);
    const plays = audio.playCalls;

    store.getState().play();

    expect(store.getState().playing).toBe(false);
    expect(audio.playCalls).toBe(plays);

    store.getState().setSuspended(false);
    expect(store.getState().playing).toBe(true);
    expect(audio.playCalls).toBe(plays + 1);
  });

  test("repeated suspend and resume calls are idempotent", () => {
    store.getState().choose(0);
    const audio = FakeAudio.instances[0];
    store.getState().setSuspended(true);
    const pauses = audio.pauseCalls;
    store.getState().setSuspended(true);
    expect(audio.pauseCalls).toBe(pauses);

    store.getState().setSuspended(false);
    const plays = audio.playCalls;
    store.getState().setSuspended(false);
    expect(audio.playCalls).toBe(plays);
  });

  test("stopping while suspended does not resume on return", () => {
    store.getState().choose(0);
    const audio = FakeAudio.instances[0];
    store.getState().setSuspended(true);
    store.getState().stop();
    const plays = audio.playCalls;

    store.getState().setSuspended(false);

    expect(store.getState().playing).toBe(false);
    expect(audio.playCalls).toBe(plays);
    expect(audio.currentTime).toBe(0);
  });
});
