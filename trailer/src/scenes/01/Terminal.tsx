// The pixel-art terminal that opens the trailer: a framed window with a title bar, a prompt, the typed command, a
// blinking block cursor and the app's real startup log. Every line starts at one left edge and long lines wrap, the
// way a shell prints. Drawn entirely from blocks and the trailer's bitmap font, so it stays crisp under the camera
// push-in. Paths are home-redacted, as the app logs them; no user names appear.
import { useMemo } from "react";
import {AbsoluteFill} from "remotion";
import {PixelText} from "../../effects/PixelText.tsx";
import {LOG_LINES, logSpans, TERMINAL, TYPED_TEXT, typedCount, wrapSpans} from "./script.ts";

export type TerminalProps = {
  frame: number;
  /** Absolute frames of each keystroke. */
  keyFrames: readonly number[];
  enterAt: number;
  /** Absolute frames of each startup log line. */
  logFrames: readonly number[];
  /** Cursor visibility, toggled on the beat map's half-beats. */
  cursorOn: boolean;
  /** Window box on the design canvas; default TERMINAL. The 9:16 cut uses a portrait window. */
  layout?: {x: number; y: number; w: number; h: number};
};

const CHAR = 6;
const LINE = 12;
const PAD = 6;

export function Terminal({frame, keyFrames, enterAt, logFrames, cursorOn, layout = TERMINAL}: TerminalProps) {
  const typed = typedCount(keyFrames, frame);
  const entered = frame >= enterAt;
  const printed = typedCount(logFrames, frame);
  const {x, y, w, h} = layout;
  const cols = Math.floor((w - 20 - PAD * 2) / CHAR);
  const logRows = useMemo(() => LOG_LINES.map((line) => wrapSpans(logSpans(line), cols)), [cols]);
  const rows = logRows.slice(0, printed).flat();
  const screenTop = y + 30;
  const titleWidth = 8 * 6 - 1;
  // The cursor waits after the command, then under the last printed line while the app runs.
  const cursor = entered ? {col: 0, row: 1 + rows.length} : {col: 2 + typed, row: 0};

  return (
    <AbsoluteFill>
      {/* Window frame and title bar. */}
      <div style={{position: "absolute", left: x, top: y, width: w, height: h, background: "#0c1322", border: "3px solid #5d6d92", boxShadow: "0 0 0 3px #0b1020, 10px 10px 0 rgba(0,0,0,0.35)"}} />
      <div style={{position: "absolute", left: x + 3, top: y + 3, width: w - 6, height: 24, background: "#1b2440"}} />
      {[0, 1, 2].map((i) => (
        <div key={i} style={{position: "absolute", left: x + 12 + i * 14, top: y + 11, width: 7, height: 7, background: ["#ff7f8a", "#ffd36a", "#7ee0ff"][i]}} />
      ))}
      <div style={{position: "absolute", left: x + Math.round((w - titleWidth) / 2), top: y + 11}}>
        <PixelText text="TERMINAL" scale={1} color="#8fa3c8" />
      </div>
      {/* Screen. */}
      <div style={{position: "absolute", left: x + 10, top: screenTop, width: w - 20, height: h - 40, background: "#081222", overflow: "hidden"}}>
        <div style={{position: "absolute", inset: 0, backgroundImage: "repeating-linear-gradient(transparent 0 2px, rgba(126,224,255,0.05) 2px 3px)"}} />
        <div style={{position: "absolute", left: PAD, top: PAD, display: "flex", gap: CHAR * 2 - 5}}>
          <PixelText text=">" scale={1} color="#7ee0ff" />
          {typed > 0 && <PixelText text={TYPED_TEXT.slice(0, typed)} scale={1} color="#ffd9b0" />}
        </div>
        {rows.map((row, r) => row.map((piece, i) => (
          <div key={`${r}:${i}`} style={{position: "absolute", left: PAD + piece.col * CHAR, top: PAD + (1 + r) * LINE}}>
            <PixelText text={piece.text} scale={1} color={piece.color} />
          </div>
        )))}
        {cursorOn && (
          <div style={{position: "absolute", left: PAD + cursor.col * CHAR, top: PAD + cursor.row * LINE, width: 5, height: 8, background: "#ffd9b0"}} />
        )}
      </div>
    </AbsoluteFill>
  );
}
