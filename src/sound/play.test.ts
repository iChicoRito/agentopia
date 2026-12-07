import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { setAudioActive } from "./activity";
import { play } from "./play";
import { useSoundVolume } from "./volume";

class FakeAudio {
  static instances: FakeAudio[] = [];
  volume = 1;
  currentTime = 0;

  constructor() {
    FakeAudio.instances.push(this);
  }

  play(): Promise<void> {
    return Promise.resolve();
  }
}

function lastVolume(): number | undefined {
  return FakeAudio.instances[FakeAudio.instances.length - 1]?.volume;
}

beforeEach(() => {
  FakeAudio.instances = [];
  vi.stubGlobal("Audio", FakeAudio);
  useSoundVolume.setState({ volume: 1 });
  setAudioActive(true);
});

afterEach(() => {
  vi.unstubAllGlobals();
  useSoundVolume.setState({ volume: 1 });
  setAudioActive(true);
});

describe("play volume", () => {
  test("the default gain leaves the caller's base volume unchanged", () => {
    play("default-base.wav", 0.8);
    expect(lastVolume()).toBe(0.8);
    play("default-arg.wav");
    expect(lastVolume()).toBe(0.5);
  });

  test("multiplies the base volume by the sound gain", () => {
    useSoundVolume.setState({ volume: 0.5 });
    play("half.wav", 0.8);
    expect(lastVolume()).toBe(0.4);

    useSoundVolume.setState({ volume: 0.25 });
    play("quarter.wav", 0.4);
    expect(lastVolume()).toBe(0.1);
  });

  test("a gain of 0 mutes even the builder volume", () => {
    useSoundVolume.setState({ volume: 0 });
    play("muted.wav", 0.4);
    expect(lastVolume()).toBe(0);
  });

  test("the cached element takes the latest gain on the next play", () => {
    useSoundVolume.setState({ volume: 0.5 });
    play("cached.wav", 0.8);
    expect(lastVolume()).toBe(0.4);
    expect(FakeAudio.instances.length).toBe(1);

    useSoundVolume.setState({ volume: 0.25 });
    play("cached.wav", 0.8);
    expect(lastVolume()).toBe(0.2);
    expect(FakeAudio.instances.length).toBe(1);
  });

  test("a blocked play still assigns the scaled volume without throwing", () => {
    vi.stubGlobal(
      "Audio",
      class extends FakeAudio {
        override play(): Promise<void> {
          return Promise.reject(new Error("blocked"));
        }
      },
    );
    useSoundVolume.setState({ volume: 0.5 });
    expect(() => play("blocked.wav", 0.8)).not.toThrow();
    expect(lastVolume()).toBe(0.4);
  });
});

describe("play while the app is inactive", () => {
  test("creates and plays no element", () => {
    setAudioActive(false);
    play("inactive.wav", 0.8);
    expect(FakeAudio.instances).toHaveLength(0);
  });

  test("plays normally again once the app is active", () => {
    setAudioActive(false);
    play("inactive.wav", 0.8);
    setAudioActive(true);
    play("active.wav", 0.8);
    expect(FakeAudio.instances).toHaveLength(1);
    expect(lastVolume()).toBe(0.8);
  });
});
