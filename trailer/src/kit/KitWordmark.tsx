import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useCurrentFrame } from "remotion";
import { createLogoCanvas, type LogoCore } from "../../../src/ui/logo/logoCore";
import { drawParticles, seededAmbient } from "./seededParticles.ts";
import { themeEmitterColors } from "./themeFrame.ts";

export interface KitWordmarkProps {
  theme: string;
  mode?: "word" | "A";
  scale?: number;
  particles?: "off" | "seeded";
  frame?: number;
  style?: CSSProperties;
}

/** The Agentopia wordmark or single A, drawn frame by frame. Letters are deterministic. */
export function KitWordmark({
  theme,
  mode = "word",
  scale = 3,
  particles = "off",
  frame: frameOverride,
  style,
}: KitWordmarkProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const core = useRef<LogoCore | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const current = useCurrentFrame();
  const frame = frameOverride ?? current;

  useLayoutEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const next = createLogoCanvas({
      canvas: element,
      theme,
      mode,
      particles: false,
      bounce: true,
      shine: true,
    });
    core.current = next;
    setSize({ width: next.width, height: next.height });
  }, [theme, mode]);

  useLayoutEffect(() => {
    const logo = core.current;
    const element = canvas.current;
    const ctx = element?.getContext("2d");
    if (!logo || !ctx) return;
    logo.draw(frame * (1000 / 30));
    if (particles === "seeded") {
      const dots = seededAmbient(
        {
          seed: `wordmark-${theme}-${mode}`,
          count: 18,
          width: logo.width,
          height: logo.height,
          colors: themeEmitterColors(theme),
          speed: 0.18,
        },
        frame,
      );
      drawParticles(ctx, dots);
    }
  }, [frame, particles, theme, mode]);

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
