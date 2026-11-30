import { afterEach, describe, expect, it, vi } from "vitest";
import { play } from "./play";
import { oneOf, playSandbox, sandboxSound, SANDBOX_ACTIONS, SANDBOX_SOUNDS, type SoundFile } from "./sandbox";

vi.mock("./play");

const files = import.meta.glob<string>("../assets/sounds/sandbox/*", {
  eager: true,
  import: "default",
  query: "?url",
});

const urls = new Set(Object.values(files));
const variants = (src: SoundFile | undefined): readonly string[] => (src === undefined ? [] : typeof src === "string" ? [src] : src);

describe("SANDBOX_SOUNDS", () => {
  it("fills every shared control event", () => {
    expect(Object.keys(SANDBOX_SOUNDS).sort()).toEqual(["click", "close", "error", "notify", "open", "success", "tab", "toggle", "toggleOff"]);
  });

  it("maps every shared event variant to a SoundCN file under src/assets/sounds/sandbox", () => {
    for (const [event, src] of Object.entries(SANDBOX_SOUNDS)) {
      for (const file of variants(src)) expect(urls.has(file), `${event} -> ${file}`).toBe(true);
    }
  });

  it("maps every builder action variant to a SoundCN file under src/assets/sounds/sandbox", () => {
    for (const [event, src] of Object.entries(SANDBOX_ACTIONS)) {
      for (const file of variants(src)) expect(urls.has(file), `${event} -> ${file}`).toBe(true);
    }
  });

  it("uses every file in the folder, so no Nexus UI file can hide among them", () => {
    const used = new Set([...Object.values(SANDBOX_SOUNDS), ...Object.values(SANDBOX_ACTIONS)].flatMap(variants));
    for (const url of urls) expect(used.has(url), url).toBe(true);
  });

  it("has no zoom or pan events any more", () => {
    expect(Object.keys(SANDBOX_ACTIONS)).not.toContain("zoom");
    expect(Object.keys(SANDBOX_ACTIONS)).not.toContain("pan-commit");
  });

  it("a background choice uses the same placement sound as placing", () => {
    expect(SANDBOX_ACTIONS.background).toBe(SANDBOX_ACTIONS.place);
  });
});

describe("playSandbox", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.mocked(play).mockClear();
  });

  it("plays one of the action's files", () => {
    playSandbox("place");
    const [src, volume] = vi.mocked(play).mock.calls[0];
    expect(variants(SANDBOX_ACTIONS.place)).toContain(src);
    expect(volume).toBe(0.4);
  });

  it("a random pick returns one of the listed variants", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const list = variants(SANDBOX_SOUNDS.click);
    expect(oneOf(SANDBOX_SOUNDS.click!)).toBe(list[list.length - 1]);
    playSandbox("click");
    expect(play).toHaveBeenCalledWith(list[list.length - 1], 0.4);
    // The scope lookup for shared controls picks a variant too.
    expect(variants(SANDBOX_SOUNDS.tab)).toContain(sandboxSound("tab"));
  });

  it("keeps a repeat of the same event silent inside the gap", () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    const base = vi.mocked(play).mock.calls.length;
    playSandbox("tool-switch");
    playSandbox("tool-switch");
    expect(vi.mocked(play).mock.calls.length - base).toBe(1);
    vi.setSystemTime(1_000_119);
    playSandbox("tool-switch");
    expect(vi.mocked(play).mock.calls.length - base).toBe(1);
    vi.setSystemTime(1_000_120);
    playSandbox("tool-switch");
    expect(vi.mocked(play).mock.calls.length - base).toBe(2);
    // Another event is not held back by tool-switch's gap.
    playSandbox("room-draw");
    expect(vi.mocked(play).mock.calls.length - base).toBe(3);
  });
});
