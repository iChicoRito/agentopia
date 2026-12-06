import type { CSSProperties } from "react";
import { PixelText } from "../effects/PixelText";

export interface LabelProps {
  text: string;
  x: number;
  y: number;
  scale?: number;
  color?: string;
  center?: boolean;
  style?: CSSProperties;
}

/** Positioned wrapper around W4's shared pixel font. */
export function Label({ text, x, y, scale = 2, color = "#ffffff", center = false, style }: LabelProps) {
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: center ? "translateX(-50%)" : undefined,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      <PixelText text={text} scale={scale} color={color} />
    </div>
  );
}
