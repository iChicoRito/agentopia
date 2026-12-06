// Scene 01 opening plan: a pixel-art terminal where the visitor types "agentopia" and presses Enter, one character
// per beat; the app then prints its real startup log, one line per beat, and the launch lands on the logo-slam hit.
// Every frame is resolved through the beat map; the terminal camera eases in from the whole window to fill the frame
// and settles on a beat.
import {beat, coldOpenCues} from "../../effects/cues.ts";
import type {CueRef} from "../../timing/types.ts";

/** The terminal window on the 960x540 design canvas. At camera zoom 1 it floats in the frame; at zoom 2 it fills it. */
export const TERMINAL = {x: 240, y: 135, w: 480, h: 270} as const;

export const TYPED_TEXT = "agentopia";

/** One key per beat: `a` on bar 1 beat 3 through the last `a` on bar 3 beat 3. */
export const KEY_REFS: readonly CueRef[] = [
  beat(1, 3), beat(1, 4), beat(2, 1), beat(2, 2), beat(2, 3), beat(2, 4), beat(3, 1), beat(3, 2), beat(3, 3),
];

/** Enter lands on the next strong beat (bar 3 beat 4). */
export const ENTER_REF: CueRef = beat(3, 4);

/** One startup log line per beat of bar 4, before the logo slam. */
export const LOG_REFS: readonly CueRef[] = [beat(4, 1), beat(4, 2), beat(4, 3), beat(4, 4)];

export type LogLine = {time: string; target: string; message: string; fields: string};

/**
 * The app's real startup log, as its tracing stderr layer prints it (`src-tauri/src/lib.rs`,
 * `monitor/runtime.rs`, `adapters/claude/mod.rs`, `adapters/codex/mod.rs`). Paths are home-redacted the way the app
 * logs them; the `roots` field of "monitoring started" is left out to keep the line short.
 */
export const LOG_LINES: readonly LogLine[] = [
  {time: "2026-12-06T09:00:00.104512Z", target: "agentic_office_lib", message: "Agentopia started",
    fields: 'version="0.1.0"'},
  {time: "2026-12-06T09:00:00.161208Z", target: "agentic_office_lib::monitor::runtime", message: "monitoring started",
    fields: 'harnesses=["claude_code", "codex", "open_code", "gemini_cli", "generic", "generic", "generic", "generic", '
      + '"generic", "generic"]'},
  {time: "2026-12-06T09:00:00.183344Z", target: "agentic_office_lib::adapters::claude",
    message: "watching new Claude folder", fields: "root=~\\.claude\\projects"},
  {time: "2026-12-06T09:00:00.190027Z", target: "agentic_office_lib::adapters::codex", message: "watching Codex sessions",
    fields: "root=~\\.codex\\sessions"},
];

export type Span = {text: string; color: string};
export const LOG_COLORS = {time: "#5d6d92", level: "#9fe6c8", target: "#8fa3c8", message: "#e8eefc", fields: "#7ee0ff"};

export function logSpans(line: LogLine): Span[] {
  return [
    {text: `${line.time} `, color: LOG_COLORS.time},
    {text: " INFO", color: LOG_COLORS.level},
    {text: ` ${line.target}: `, color: LOG_COLORS.target},
    {text: `${line.message} `, color: LOG_COLORS.message},
    {text: line.fields, color: LOG_COLORS.fields},
  ];
}

/** Lays spans out on a fixed-width grid the way a shell wraps long lines: rows of {col, text, color} pieces. */
export function wrapSpans(spans: readonly Span[], cols: number): {col: number; text: string; color: string}[][] {
  const rows: {col: number; text: string; color: string}[][] = [[]];
  let col = 0;
  for (const {text, color} of spans) {
    let rest = text;
    while (rest.length) {
      if (col === cols) {
        rows.push([]);
        col = 0;
      }
      const piece = rest.slice(0, cols - col);
      rows[rows.length - 1].push({col, text: piece, color});
      col += piece.length;
      rest = rest.slice(piece.length);
    }
  }
  return rows;
}

/** The launch gives way to the Agentopia logo on the existing logo-slam hit. */
export const LAUNCH_REF: CueRef = coldOpenCues.slam;

/** The camera's ease starts on the first keystroke and settles on bar 3 beat 2; whole zoom and whole pixels at rest. */
export const CAMERA_START_REF: CueRef = beat(1, 3);
export const CAMERA_END_REF: CueRef = beat(3, 2);

export const CAMERA_START = {zoom: 1, x: 0, y: 0} as const;
export const CAMERA_END = {zoom: 2, x: -480, y: -270} as const;

export function typedCount(frames: readonly number[], frame: number): number {
  return frames.filter((at) => at <= frame).length;
}
