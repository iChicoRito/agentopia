import { afterEach, describe, expect, it, vi } from "vitest";
import { play } from "./play";
import { playUi, UI_SOUNDS } from "./ui";

const files = import.meta.glob<string>("../assets/sounds/ui/*", {
  eager: true,
  import: "default",
  query: "?url",
});

const fileUrls = new Set(Object.values(files));
const baseName = (path: string) => path.replace(/^.*[\\/]/, "");

/** Files of the previous sound library; none may come back. */
const LEGACY_SOUND_FILES = ["click.wav", "latch.wav", "whisk.wav", "lift.wav", "off.wav", "hail.wav", "paid.wav", "deny.wav", "LICENSE-BENCHO.txt"];

function variants(src: string | readonly string[] | undefined): readonly string[] {
  return src === undefined ? [] : typeof src === "string" ? [src] : src;
}

describe("UI_SOUNDS", () => {
  it("maps every event to a file under src/assets/sounds/ui", () => {
    expect(Object.keys(UI_SOUNDS).length).toBeGreaterThan(0);
    for (const [event, src] of Object.entries(UI_SOUNDS)) {
      for (const url of variants(src)) {
        expect(fileUrls.has(url), `${event} -> ${url}`).toBe(true);
      }
    }
  });

  it("uses every sound file in the folder", () => {
    const used = new Set(Object.values(UI_SOUNDS).flatMap(variants));
    for (const path of Object.keys(files)) {
      if (!/\.(wav|mp3|ogg)$/i.test(path)) continue;
      expect(used.has(files[path]), `${path} is unused`).toBe(true);
    }
  });

  it("keeps no file of the previous sound library", () => {
    const names = Object.keys(files).map(baseName);
    for (const legacy of LEGACY_SOUND_FILES) expect(names, legacy).not.toContain(legacy);
  });
});

describe("play", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("does not throw when Audio.play rejects", async () => {
    vi.stubGlobal(
      "Audio",
      class {
        volume = 1;
        currentTime = 0;
        play() {
          return Promise.reject(new Error("blocked"));
        }
      },
    );
    expect(() => play("rejected.wav")).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  it("throttles repeated sounds of one event", () => {
    const plays: string[] = [];
    vi.stubGlobal(
      "Audio",
      class {
        volume = 1;
        currentTime = 0;
        play() {
          plays.push("play");
          return Promise.resolve();
        }
      },
    );
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    playUi("notify", 10_000);
    playUi("notify", 10_000);
    expect(plays.length).toBe(1);
    vi.setSystemTime(1_011_000);
    playUi("notify", 10_000);
    expect(plays.length).toBe(2);
  });
});
