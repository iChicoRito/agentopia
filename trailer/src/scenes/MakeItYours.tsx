import { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Flash, ParticleBurst } from "../effects";
import { getBeatMap } from "../timing";
import type { SceneProps } from "../types";
import { KitButton } from "../kit/KitButton.tsx";
import { KitWordmark } from "../kit/KitWordmark.tsx";
import { Label } from "../kit/Label.tsx";
import { ThemeStage } from "../kit/ThemeStage.tsx";
import { CUES_05 } from "../kit/cues.ts";
import { cueFrameOf, cutCueFrames } from "../kit/sceneTiming.ts";
import { themeBurstColors } from "../kit/themeFrame.ts";
import type { ThemeLayer } from "../kit/types.ts";

const THEME_CARDS: Record<string, string> = {
  "theme-neon": "neon",
  "theme-sakura": "sakura",
  "theme-arcade": "arcade",
  "theme-galaxy": "galaxy",
};

const BUTTON_CARDS: Record<string, string> = {
  "start-golden": "golden",
  "start-neon": "neon",
  "start-ice": "ice",
  "start-arcade": "arcade",
};

const PARTICLE_CARDS: Record<string, string> = {
  "particles-snow": "winter",
  "particles-embers": "volcano",
  "particles-petals": "sakura",
  "particles-code": "matrix",
};

const BACKGROUND_CARDS: Record<string, ThemeLayer> = {
  "background-scene": "scene",
  "background-matched": "matched",
  "background-gradient": "gradient",
};

const MOVING_CARDS: Record<string, number> = {
  "moving-slow": 0.45,
  "moving-normal": 1,
  "moving-fast": 1.8,
  "moving-hold": 1.8,
};

const MONTAGE_THEMES = ["neon", "ice", "sakura", "arcade", "galaxy", "golden"] as const;
const MONTAGE_LAYERS: readonly ThemeLayer[] = ["gradient", "scene", "matched", "moving"];

type MakeItYoursProps = SceneProps & {recap?: boolean};

export default function MakeItYours({ cut, startFrame, durationInFrames, recap = false }: MakeItYoursProps) {
  const frame = useCurrentFrame();
  const abs = startFrame + frame;
  const map = getBeatMap(cut);
  const cues = useMemo(() => {
    const source = durationInFrames < 100 ? CUES_05.slice(-8) : CUES_05;
    const frames = cut === "main"
      ? source.map((cue) => cueFrameOf(map, cue))
      : cutCueFrames(map, startFrame, durationInFrames, source.length);
    return source.map((cue, index) => ({ ...cue, frame: frames[index] }));
  }, [cut, map, startFrame, durationInFrames]);
  let currentIndex = 0;
  for (let i = 0; i < cues.length; i++) if (cues[i].frame <= abs) currentIndex = i;
  const cue = cues[currentIndex] ?? cues[0];
  const localCue = cue.frame - startFrame;

  let theme = "golden";
  let buttonTheme = "golden";
  let layer: ThemeLayer = "gradient";
  let heading = "MAKE IT YOURS";
  let detail = "Logo themes";
  let speed = 1;
  let showWordmark = true;
  let showButton = false;
  let montage = false;

  if (cue.id === "title") {
    heading = "MAKE IT YOURS";
    detail = "Logo themes";
  } else if (THEME_CARDS[cue.id]) {
    theme = THEME_CARDS[cue.id];
    buttonTheme = theme;
    heading = "Logo themes";
    detail = "65 themes";
  } else if (BUTTON_CARDS[cue.id]) {
    buttonTheme = BUTTON_CARDS[cue.id];
    theme = buttonTheme;
    heading = "START";
    detail = "Themed START buttons";
    showWordmark = false;
    showButton = true;
  } else if (PARTICLE_CARDS[cue.id]) {
    theme = PARTICLE_CARDS[cue.id];
    buttonTheme = theme;
    layer = "moving";
    heading = "Theme effects";
    detail = "Particles";
    showWordmark = false;
  } else if (BACKGROUND_CARDS[cue.id]) {
    theme = "galaxy";
    buttonTheme = "galaxy";
    layer = BACKGROUND_CARDS[cue.id];
    heading = "Backdrop";
    detail = cue.id === "background-scene" ? "Scene" : cue.id === "background-matched" ? "Matched" : "Gradient";
    showWordmark = false;
  } else if (MOVING_CARDS[cue.id] !== undefined) {
    theme = "galaxy";
    buttonTheme = "galaxy";
    layer = "moving";
    speed = MOVING_CARDS[cue.id];
    heading = "Moving background";
    detail = cue.id === "moving-slow" ? "Slow" : cue.id === "moving-normal" ? "Normal" : cue.id === "moving-fast" ? "Fast" : "Moving background";
    showWordmark = false;
  } else if (cue.id.startsWith("montage-")) {
    const index = Number(cue.id.split("-")[1]) - 1;
    theme = MONTAGE_THEMES[index % MONTAGE_THEMES.length];
    buttonTheme = MONTAGE_THEMES[(index + 2) % MONTAGE_THEMES.length];
    layer = MONTAGE_LAYERS[index % MONTAGE_LAYERS.length];
    speed = index % 2 ? 1.4 : 1;
    heading = "MAKE IT YOURS";
    detail = "Logo themes";
    montage = true;
  }

  const backdropName = layer === "scene" ? "Scene" : layer === "matched" ? "Matched" : layer === "gradient" ? "Gradient" : "Moving background";

  return (
    <AbsoluteFill style={{ backgroundColor: "#05040b", overflow: "hidden" }}>
      <ThemeStage theme={theme} layer={layer} speed={speed} dim={0.42} />
      {!recap ? <Label text={heading} x={40} y={40} scale={3} color="#ffd34d" /> : null}
      {!recap ? <Label text={detail} x={40} y={80} scale={2} color="#ffffff" /> : null}

      {(cue.id.startsWith("background-") || cue.id.startsWith("moving-")) ? (
        <KitWordmark theme={theme} scale={1} style={{ left: 40, top: 140 }} />
      ) : null}

      {!recap && (cue.id.startsWith("background-") || cue.id.startsWith("moving-")) ? (
        <div style={{ position: "absolute", left: 560, top: 300, width: 360, height: 190, border: "3px solid #6f7890", background: "#0c0816" }}>
          {(cue.id.startsWith("background-")
            ? ["Scene", "Matched", "Gradient"]
            : ["Slow", "Normal", "Fast"]
          ).map((label, index) => (
            <div key={label} style={{ position: "absolute", left: 18, top: 16 + index * 34 }}>
              <Label text={label} x={0} y={0} scale={2} color={label === detail ? "#ffd34d" : "#6f7890"} />
            </div>
          ))}
        </div>
      ) : null}

      {showWordmark ? (
        <KitWordmark
          theme={theme}
          scale={2}
          style={{ left: montage ? 40 : 230, top: montage ? 150 : 220 }}
        />
      ) : null}

      {!recap && (showButton || montage) ? (
        <KitButton
          theme={buttonTheme}
          scale={montage ? 3 : 4}
          style={{ left: 480, top: montage ? 350 : 250, transform: "translateX(-50%)" }}
        />
      ) : null}

      {!recap && montage ? (
        <div style={{ position: "absolute", left: 560, top: 150, width: 340, height: 190, border: "3px solid #6f7890", background: "#0c0816" }}>
          <div style={{ position: "absolute", left: 16, top: 14 }}>
            <Label text="Logo themes" x={0} y={0} scale={2} color="#ffd34d" />
          </div>
          <div style={{ position: "absolute", left: 16, top: 50 }}>
            <Label text={`Backdrop: ${backdropName}`} x={0} y={0} scale={2} color="#ffffff" />
          </div>
          <div style={{ position: "absolute", left: 16, top: 90 }}>
            <Label text="START" x={0} y={0} scale={2} color="#ffffff" />
          </div>
        </div>
      ) : null}

      <Flash at={localCue} duration={4} color="#fff6dc" opacity={0.28} />
      <ParticleBurst
        at={localCue}
        duration={14}
        x={480}
        y={270}
        count={22}
        colors={themeBurstColors(theme)}
        seed={`05-${cue.id}`}
      />
    </AbsoluteFill>
  );
}
