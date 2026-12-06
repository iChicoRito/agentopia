// An office's own background pattern, drawn the way the app draws it behind the office (src/office/backdrop.ts):
// fixed to the screen, two output px (one design px) per pattern pixel, drifting and cycling at the office's speed.
import {useMemo} from "react";
import {MOTIONS, patternById, tileCanvas, tintById, type Background} from "../../../src/office/backgrounds";

const mod = (a: number, n: number) => ((a % n) + n) % n;

export function PatternBackdrop({background, frame}: {background?: Background; frame: number}) {
  const pattern = background ? patternById(background.pattern) : undefined;
  const tint = background?.tint;
  const urls = useMemo(
    () => (pattern && tint ? Array.from({length: pattern.frames}, (_, f) => tileCanvas(pattern, tintById(tint), f).toDataURL()) : []),
    [pattern, tint],
  );
  if (!pattern || !background || !urls.length) return null;
  // Pattern seconds: scene seconds times the office's speed, as the app's ticker counts them.
  const t = (frame / 30) * (MOTIONS.find((m) => m.id === background.motion)?.speed ?? 0);
  // Half a design px is one output px: the app snaps the drift to whole device pixels the same way.
  const x = Math.round(mod(pattern.drift[0] * t, pattern.w) * 2) / 2;
  const y = Math.round(mod(pattern.drift[1] * t, pattern.h) * 2) / 2;
  const url = urls[pattern.frames > 1 ? Math.floor(t * pattern.fps) % pattern.frames : 0];
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundImage: `url(${url})`,
        backgroundSize: `${pattern.w}px ${pattern.h}px`,
        backgroundPosition: `${x}px ${y}px`,
        imageRendering: "pixelated",
      }}
    />
  );
}
