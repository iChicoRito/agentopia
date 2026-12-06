import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useCurrentFrame } from "remotion";
import { createButtonCanvas, type ButtonCore } from "../../../src/ui/logo/buttonCore";

export interface KitButtonProps {
  theme: string;
  label?: string;
  pressed?: boolean;
  hover?: boolean;
  animate?: boolean;
  /** Integer CSS scale of the button's native pixels; default 4. */
  scale?: number;
  frame?: number;
  style?: CSSProperties;
}

/** Draws the app's themed START button at a frame. Pure in frame + three state flags. */
export function KitButton({
  theme,
  label = "START",
  pressed = false,
  hover = false,
  animate = true,
  scale = 4,
  frame: frameOverride,
  style,
}: KitButtonProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const core = useRef<ButtonCore | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const current = useCurrentFrame();
  const frame = frameOverride ?? current;

  useLayoutEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const next = createButtonCanvas({ canvas: element, theme, label, animate });
    next.state.animate = animate;
    core.current = next;
    setSize({ width: next.width, height: next.height });
    next.draw(frame * (1000 / 30));
  }, [theme, label, animate]);

  useLayoutEffect(() => {
    const button = core.current;
    if (!button) return;
    button.state.pressed = pressed;
    button.state.hover = hover;
    button.state.animate = animate;
    button.draw(frame * (1000 / 30));
  }, [frame, pressed, hover, animate]);

  return (
    <div
      style={{
        position: "absolute",
        width: size.width * scale,
        height: size.height * scale,
        ...style,
      }}
    >
      <canvas
        ref={canvas}
        style={{ width: "100%", height: "100%", imageRendering: "pixelated" }}
      />
    </div>
  );
}
