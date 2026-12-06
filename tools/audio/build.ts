// Audio build: `npm run audio`. Reads the theme masters, encodes Ogg Opus into src/assets/bgm,
// dedupes Galaxy and writes the generated BGM manifest. Node 24 strips the types; no dependency.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { THEME_GROUPS, THEME_LABELS } from "../../src/ui/logo/logoCore.ts";

const env = (process as unknown as { env?: Record<string, string | undefined> }).env;
export const SOURCE_DIR = env?.AUDIO_SOURCE_DIR || "C:\\Users\\marka\\Downloads\\Music Themes";
export const OUT_DIR = fileURLToPath(new URL("../../src/assets/bgm/", import.meta.url));
export const TITLE_ID = "default-title-screen";
export const TITLE_TITLE = "Agentopia Title";
const TITLE_SOURCE = "default-title-screen.mp3";
const PREFIX = "Agentopia Office - ";
const HALLOWEEN = "halloween";
/** Only the classic themes have BGM; the office themes play the title track (R8). */
const AUDIO_THEMES = THEME_GROUPS.classic;
/** Labels whose source file is not exactly the theme label. `desert` is the only exception. */
const SOURCE_LABEL: Record<string, string> = { desert: "Desert sunset" };

export interface PlannedTrack {
  id: string;
  title: string;
  theme: string | null;
  /** Source file name inside SOURCE_DIR. */
  sourceFile: string;
}

export type SourceKind =
  | { kind: "title" }
  | { kind: "theme"; id: string; duplicate: boolean }
  | { kind: "unknown" };

const normalise = (label: string): string => label.toLowerCase().replace(/\s+/g, " ").trim();

/** The label written in a source file name for a theme id. */
export function sourceLabel(theme: string): string {
  return SOURCE_LABEL[theme] ?? THEME_LABELS[theme] ?? theme;
}

export function sourceNameForTheme(theme: string): string {
  return `${PREFIX}${sourceLabel(theme)}.mp3`;
}

const LABEL_TO_THEME: ReadonlyMap<string, string> = new Map(
  AUDIO_THEMES.map((id) => [normalise(sourceLabel(id)), id] as const),
);

/** What a source file is: the default title track, a known theme (possibly a duplicate copy), or unknown. */
export function classifySource(file: string): SourceKind {
  const name = basename(file);
  if (name.toLowerCase() === TITLE_SOURCE) return { kind: "title" };
  if (!name.toLowerCase().endsWith(".mp3")) return { kind: "unknown" };
  const stem = name.slice(0, -4);
  if (!stem.toLowerCase().startsWith(PREFIX.toLowerCase())) return { kind: "unknown" };
  const label = stem.slice(PREFIX.length).trim();
  const duplicate = / \(\d+\)$/.test(label);
  const id = LABEL_TO_THEME.get(normalise(label.replace(/ \(\d+\)$/, "")));
  return id ? { kind: "theme", id, duplicate } : { kind: "unknown" };
}

function pick(candidates: string[], md5: (file: string) => string): string {
  const canonical = candidates.find((file) => !/ \(\d+\)\.mp3$/i.test(file)) ?? [...candidates].sort()[0];
  if (candidates.length > 1 && new Set(candidates.map(md5)).size > 1) {
    throw new Error(`Duplicate sources differ in decoded audio: ${candidates.join(", ")}`);
  }
  return canonical;
}

/**
 * Plans one output per known source. `files` are file names inside the source folder and `md5`
 * returns the decoded-audio hash of one of them. A Halloween source is ignored; other unknown
 * files and any missing theme other than Halloween (the known gap) throw.
 */
export function planTracks(files: readonly string[], md5: (file: string) => string): PlannedTrack[] {
  const unknown: string[] = [];
  const titles: string[] = [];
  const groups = new Map<string, string[]>();
  for (const file of files) {
    const kind = classifySource(file);
    if (kind.kind === "unknown") {
      unknown.push(file);
    } else if (kind.kind === "title") {
      titles.push(file);
    } else if (kind.id !== HALLOWEEN) {
      groups.set(kind.id, [...(groups.get(kind.id) ?? []), file]);
    }
  }
  if (unknown.length > 0) throw new Error(`Unmapped source file(s): ${unknown.sort().join(", ")}`);
  if (titles.length === 0) throw new Error("Missing source file: default-title-screen.mp3");
  const missing = AUDIO_THEMES.filter((id) => id !== HALLOWEEN && !groups.has(id));
  if (missing.length > 0) throw new Error(`Missing source file(s) for: ${missing.join(", ")}`);

  const tracks: PlannedTrack[] = [
    { id: TITLE_ID, title: TITLE_TITLE, theme: null, sourceFile: pick(titles, md5) },
  ];
  for (const id of AUDIO_THEMES) {
    if (id === HALLOWEEN) continue;
    tracks.push({ id, title: THEME_LABELS[id] ?? id, theme: id, sourceFile: pick(groups.get(id) as string[], md5) });
  }
  return tracks;
}

function importName(id: string): string {
  if (id === TITLE_ID) return "defaultTitle";
  const name = id.replace(/[^A-Za-z0-9_$]/g, "_");
  return /^[0-9]/.test(name) ? `_${name}` : name;
}

/** The generated manifest source: default first, then the 49 classic themes in THEME_GROUPS.classic order. */
export function renderManifest(tracks: readonly PlannedTrack[]): string {
  const imports = tracks.map((t) => `import ${importName(t.id)} from "./${t.id}.ogg";`).join("\n");
  const entries = tracks
    .map((t) => `  { id: ${JSON.stringify(t.id)}, title: ${JSON.stringify(t.title)}, theme: ${t.theme === null ? "null" : JSON.stringify(t.theme)}, src: ${importName(t.id)} },`)
    .join("\n");
  return `// Generated by tools/audio/build.ts. Do not edit.\n${imports}\n\nexport const BGM_TRACKS = [\n${entries}\n] as const;\n`;
}

/** ffmpeg's decoded-audio hash: equal when two files carry the same audio, whatever their tags. */
export function decodedAudioMd5(file: string): string {
  return execFileSync("ffmpeg", ["-v", "error", "-i", file, "-map", "0:a:0", "-f", "md5", "-"], { encoding: "utf8" }).trim();
}

function encode(source: string, out: string): void {
  try {
    execFileSync(
      "ffmpeg",
      ["-hide_banner", "-y", "-i", source, "-map", "0:a:0", "-vn", "-c:a", "libopus", "-b:a", "96k", "-vbr", "on", "-ar", "48000", "-ac", "2", "-map_metadata", "-1", out],
      { stdio: ["ignore", "ignore", "pipe"], encoding: "utf8" },
    );
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr ?? "";
    throw new Error(`ffmpeg failed for ${basename(source)}${stderr ? `:\n${stderr}` : ""}`);
  }
}

const mb = (bytes: number): string => (bytes / 1e6).toFixed(2);

function main(): void {
  const files = readdirSync(SOURCE_DIR).filter((file) => file.toLowerCase().endsWith(".mp3"));
  const tracks = planTracks(files, (file) => decodedAudioMd5(join(SOURCE_DIR, file)));

  const duplicates = files.filter((file) => {
    const kind = classifySource(file);
    return kind.kind === "theme" && kind.duplicate;
  });
  for (const file of duplicates) console.log(`deduped duplicate source ${file}`);
  const halloweenSource = files.find((file) => {
    const kind = classifySource(file);
    return kind.kind === "theme" && kind.id === HALLOWEEN;
  });
  console.log(
    halloweenSource
      ? `halloween: source ${halloweenSource} ignored; the theme stays on the default-title-screen fallback.`
      : "halloween: no source file; omitted and left on the default-title-screen fallback.",
  );

  mkdirSync(OUT_DIR, { recursive: true });
  const expected = new Set(tracks.map((track) => `${track.id}.ogg`));
  for (const file of readdirSync(OUT_DIR)) {
    if (file.endsWith(".ogg") && !expected.has(file)) {
      rmSync(join(OUT_DIR, file));
      console.log(`removed stale ${file}`);
    }
  }

  let total = 0;
  let smallest = Infinity;
  let largest = 0;
  for (const track of tracks) {
    const out = join(OUT_DIR, `${track.id}.ogg`);
    encode(join(SOURCE_DIR, track.sourceFile), out);
    const size = statSync(out).size;
    total += size;
    smallest = Math.min(smallest, size);
    largest = Math.max(largest, size);
    console.log(`${track.id}.ogg  ${mb(size)} MB  <- ${track.sourceFile}`);
  }

  writeFileSync(join(OUT_DIR, "manifest.ts"), renderManifest(tracks));
  console.log(
    `BGM: ${tracks.length} files (1 default + ${tracks.length - 1} themes), ` +
      `${mb(total)} MB total, per-file ${mb(smallest)}-${mb(largest)} MB.`,
  );
}

const entry = fileURLToPath(import.meta.url).replace(/\\/g, "/");
const invokedAsScript = (process.argv[1] ?? "").replace(/\\/g, "/").endsWith("tools/audio/build.ts");
if (invokedAsScript && entry === fileURLToPath(import.meta.url).replace(/\\/g, "/")) {
  try {
    main();
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}
