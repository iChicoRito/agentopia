import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BGM_TRACKS } from "../../src/assets/bgm/manifest.ts";
import { LOGO_THEMES, THEME_GROUPS, THEME_LABELS } from "../../src/ui/logo/logoCore.ts";
import { OUT_DIR, SOURCE_DIR, TITLE_ID, sourceNameForTheme } from "./build.ts";

/** Only the classic themes have BGM; the office themes play the title track (R8). */
const themeIds = THEME_GROUPS.classic.filter((id) => id !== "halloween");
const oggFiles = readdirSync(OUT_DIR).filter((file) => file.endsWith(".ogg")).sort();
const sourceFileFor = (id: string): string =>
  id === TITLE_ID ? "default-title-screen.mp3" : sourceNameForTheme(id);

/** True when the tool is on PATH; a clean checkout without ffmpeg still runs the other checks. */
function hasTool(tool: string): boolean {
  try {
    execFileSync(tool, ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

describe("generated BGM manifest", () => {
  it("has the default first and the 49 themes in LOGO_THEMES order", () => {
    expect(BGM_TRACKS).toHaveLength(50);
    expect(BGM_TRACKS.map((track) => track.id)).toEqual([TITLE_ID, ...themeIds]);
    expect(new Set(BGM_TRACKS.map((track) => track.id)).size).toBe(50);
    expect(BGM_TRACKS[0]).toMatchObject({ id: TITLE_ID, title: "Agentopia Title", theme: null });
    expect(BGM_TRACKS.some((track) => String(track.id) === "halloween")).toBe(false);
  });

  it("uses known theme ids, labels and asset URLs", () => {
    const known = new Set(LOGO_THEMES.map((theme) => theme.id));
    for (const track of BGM_TRACKS.slice(1)) {
      expect(known.has(track.id)).toBe(true);
      expect(track.theme).toBe(track.id);
      expect(track.title).toBe(THEME_LABELS[track.id]);
    }
    for (const track of BGM_TRACKS) {
      expect(typeof track.src).toBe("string");
      expect(track.src.endsWith(".ogg")).toBe(true);
    }
  });

  it("has exactly one file per entry, with no stale files", () => {
    expect(oggFiles).toEqual(BGM_TRACKS.map((track) => `${track.id}.ogg`).sort());
    for (const track of BGM_TRACKS) {
      expect(statSync(join(OUT_DIR, `${track.id}.ogg`)).size).toBeGreaterThan(0);
    }
    expect(BGM_TRACKS.filter((track) => track.id === "galaxy")).toHaveLength(1);
  });

  it("decodes every generated file when the tools exist, and is smaller than its source", { timeout: 180_000 }, () => {
    const hasFfmpeg = hasTool("ffmpeg");
    const hasFfprobe = hasTool("ffprobe");
    const hasSources = existsSync(SOURCE_DIR);
    for (const track of BGM_TRACKS) {
      const out = join(OUT_DIR, `${track.id}.ogg`);
      if (hasFfprobe) {
        const codec = execFileSync(
          "ffprobe",
          ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_name", "-of", "default=nw=1:nk=1", out],
          { encoding: "utf8" },
        ).trim();
        expect(codec).toBe("opus");
      }
      if (hasFfmpeg) {
        execFileSync("ffmpeg", ["-v", "error", "-i", out, "-f", "null", "-"], { stdio: ["ignore", "ignore", "pipe"] });
      }
      if (hasSources) {
        const source = join(SOURCE_DIR, sourceFileFor(track.id));
        expect(statSync(out).size).toBeLessThan(statSync(source).size);
      }
    }
  });
});
