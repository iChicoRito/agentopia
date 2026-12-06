// Beat-gated pixel label and arrow, drawn on W4's shared bitmap font.
import {PixelText} from "../../effects/PixelText";

export function PixelLabel({
  text,
  frame,
  at,
  x,
  y,
  color = "#ffd9b0",
  scale = 2,
  hold = 14,
}: {
  text: string;
  frame: number;
  at: number;
  x: number;
  y: number;
  color?: string;
  scale?: number;
  hold?: number;
}) {
  if (frame < at || frame > at + hold) return null;
  const p = Math.min(1, (frame - at + 1) / 2);
  return (
    <div style={{position: "absolute", left: Math.round(x), top: Math.round(y), opacity: p}}>
      <PixelText text={text} scale={scale} color={color} />
    </div>
  );
}

export function PixelArrow({
  frame,
  at,
  x1,
  y1,
  x2,
  y2,
  color = "#ffd9b0",
  width = 2,
}: {
  frame: number;
  at: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color?: string;
  width?: number;
}) {
  if (frame < at) return null;
  const p = Math.min(1, (frame - at + 1) / 2);
  const head = 6;
  const dx = Math.sign(x2 - x1);
  const dy = Math.sign(y2 - y1);
  const headPath =
    dx !== 0
      ? `M ${x2} ${y2} L ${x2 - dx * head} ${y2 - head} M ${x2} ${y2} L ${x2 - dx * head} ${y2 + head}`
      : `M ${x2} ${y2} L ${x2 - head} ${y2 - dy * head} M ${x2} ${y2} L ${x2 + head} ${y2 - dy * head}`;
  return (
    <svg
      width={960}
      height={540}
      viewBox="0 0 960 540"
      style={{position: "absolute", inset: 0, pointerEvents: "none", opacity: p}}
      shapeRendering="crispEdges"
      aria-hidden
    >
      <path d={`M ${x1} ${y1} L ${x2} ${y2}`} stroke={color} strokeWidth={width} fill="none" />
      <path d={headPath} stroke={color} strokeWidth={width} fill="none" />
    </svg>
  );
}
