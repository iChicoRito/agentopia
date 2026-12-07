import { describe, expect, it } from "vitest";
import { THEME_GROUPS } from "../../src/ui/logo/logoCore.ts";
import {
  TITLE_ID,
  classifySource,
  planTracks,
  renderManifest,
  sourceNameForTheme,
} from "./build.ts";

/** Only the classic themes have BGM; the office themes play the title track (R8). */
const AUDIO_THEMES = THEME_GROUPS.classic;
const themeSources = AUDIO_THEMES.map(sourceNameForTheme);
const sources = ["default-title-screen.mp3", ...themeSources];
const sameAudio = () => "MD5=identical";

describe("source mapping", () => {
  it("maps every theme source label to its id", () => {
    for (const id of AUDIO_THEMES) {
      expect(classifySource(sourceNameForTheme(id))).toEqual({ kind: "theme", id, duplicate: false });
    }
  });

  it("keeps the desert exception", () => {
    expect(sourceNameForTheme("desert")).toBe("Agentopia Office - Desert sunset.mp3");
    expect(classifySource("Agentopia Office - Desert sunset.mp3")).toEqual({ kind: "theme", id: "desert", duplicate: false });
  });

  it("recognises the title source and duplicate copies", () => {
    expect(classifySource("default-title-screen.mp3")).toEqual({ kind: "title" });
    expect(classifySource("Agentopia Office - Galaxy (1).mp3")).toEqual({ kind: "theme", id: "galaxy", duplicate: true });
  });

  it("rejects unknown files", () => {
    expect(classifySource("Agentopia Office - Mystery.mp3")).toEqual({ kind: "unknown" });
    expect(() => planTracks([...sources, "Agentopia Office - Mystery.mp3"], sameAudio)).toThrow(/Unmapped source file/);
  });

  it("includes Halloween and rejects any missing theme", () => {
    const planned = planTracks(sources, sameAudio);
    expect(planned).toHaveLength(51);
    expect(planned.some((track) => track.id === "halloween")).toBe(true);
    expect(() => planTracks(sources.filter((file) => file !== sourceNameForTheme("golden")), sameAudio)).toThrow(/golden/);
    expect(() => planTracks(sources.filter((file) => file !== sourceNameForTheme("halloween")), sameAudio)).toThrow(/halloween/);
    expect(() => planTracks(sources.filter((file) => file !== "default-title-screen.mp3"), sameAudio)).toThrow(/default-title-screen/);
  });
});

describe("planTracks", () => {
  it("plans 1 default plus every classic theme", () => {
    const tracks = planTracks(sources, sameAudio);
    expect(tracks).toHaveLength(51);
    expect(tracks[0]).toMatchObject({ id: TITLE_ID, theme: null });
    expect(tracks.slice(1).map((track) => track.id)).toEqual(AUDIO_THEMES);
    expect(tracks.find((track) => track.id === "desert")?.title).toBe("Desert");
    expect(tracks.find((track) => track.id === "halloween")?.title).toBe("Halloween");
  });

  it("dedupes Galaxy by decoded audio and keeps the unsuffixed file", () => {
    const tracks = planTracks([...sources, "Agentopia Office - Galaxy (1).mp3"], sameAudio);
    expect(tracks.filter((track) => track.id === "galaxy")).toHaveLength(1);
    expect(tracks.find((track) => track.id === "galaxy")?.sourceFile).toBe("Agentopia Office - Galaxy.mp3");
  });

  it("fails when duplicate files carry different audio", () => {
    let calls = 0;
    const different = () => (calls++ === 0 ? "MD5=a" : "MD5=b");
    expect(() => planTracks([...sources, "Agentopia Office - Galaxy (1).mp3"], different)).toThrow(/differ in decoded audio/);
  });

  it("renders a stable generated manifest", () => {
    const tracks = planTracks(sources, sameAudio);
    const manifest = renderManifest(tracks);
    expect(manifest).toBe(renderManifest(tracks));
    expect(manifest).toContain('import defaultTitle from "./default-title-screen.ogg";');
    expect(manifest).toContain('{ id: "default-title-screen", title: "Agentopia Title", theme: null, src: defaultTitle }');
    expect(manifest).toContain('{ id: "golden", title: "Golden", theme: "golden", src: golden }');
    expect(manifest).toContain('{ id: "halloween", title: "Halloween", theme: "halloween", src: halloween }');
    expect(manifest.match(/^  \{ id:/gm)).toHaveLength(51);
    expect(manifest.trimEnd().endsWith("] as const;")).toBe(true);
  });
});
