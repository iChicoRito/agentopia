// Vertical scene 03a — Select your agents, as a portrait game roster: the five model cards in a
// strip at the top, the picked model large in the middle, its three robot sub-agents below and the
// golden START at the bottom. Same cues, copy and effects as the 16:9 AgentCarousel (prompt-23);
// every lock, crew reveal and press is resolved through CUES_03A, never typed as a frame.
import {AbsoluteFill, useCurrentFrame} from "remotion";
import {ParticleBurst} from "../../effects/index.tsx";
import {PixelBurst, SparkShower} from "../../effects/pixelVfx.tsx";
import {CUES_03A} from "../../kit/cues.ts";
import {KitButton} from "../../kit/KitButton.tsx";
import {Label} from "../../kit/Label.tsx";
import {cueById, resolveCues} from "../../kit/sceneTiming.ts";
import {ThemeStage} from "../../kit/ThemeStage.tsx";
import {themeBurstColors} from "../../kit/themeFrame.ts";
import {useOfficeAssets} from "../../office/useOfficeAssets.ts";
import {Portrait} from "../../scenes/03a/Portrait.tsx";
import {CREWS, MODELS, ROBOT_ROW} from "../../scenes/03a/roster.ts";
import {getBeatMap} from "../../timing/index.ts";
import type {SceneProps} from "../../types.ts";
import {VERTICAL_H, VERTICAL_W} from "../design.ts";

const GOLD = "#ffd34d";
const TEAL = "#74ebdc";
const CARD_W = 92;
const CARD_H = 72;
const PITCH = 100;
const STRIP_Y = 84;
const CARD_X0 = Math.round((VERTICAL_W - (CARD_W * MODELS.length + (PITCH - CARD_W) * (MODELS.length - 1))) / 2);
const HERO_X = VERTICAL_W / 2;
const HERO_FEET_Y = 430;
const NAME_Y = 450;
const CREW_X = [110, HERO_X, 430] as const;
// Measured nudge from the planned 560: a robot sheet stands 28 px above its feet, so at scale 4 the
// middle robot's head reaches y=488 here, just clear of the name that ends at y=486.
const CREW_FEET_Y = 600;
const CREW_LABEL_Y = 610;
const START_Y = 730;

export function V03aCharacterSelect({startFrame, recap}: SceneProps) {
  const frame = useCurrentFrame();
  const assets = useOfficeAssets();
  const map = getBeatMap("main");
  const cues = resolveCues(map, CUES_03A);
  const local = (id: string) => cueById(cues, id) - startFrame;
  const locks = MODELS.map(({id}) => local(id === "robot" ? "lock-more" : `lock-${id}`));
  const crewAt = MODELS.flatMap(({id}) => CREWS[id].map((_, n) => local(`crew-${id}-${n + 1}`)));
  const start = local("start");
  const current = Math.max(0, locks.findLastIndex((at) => at <= frame));
  const model = MODELS[current];
  const crew = CREWS[model.id];
  const firstCrew = ROBOT_ROW.indexOf(crew[0]);
  const sheets = assets?.characters;

  return (
    <AbsoluteFill style={{background: "#070a16", overflow: "hidden"}}>
      <ThemeStage theme="arcade" layer="gradient" width={VERTICAL_W} height={VERTICAL_H} />
      {!recap && <Label text="SELECT YOUR AGENTS" x={HERO_X} y={18} scale={4} center color={GOLD} />}

      {/* The model strip: one centered card per model, with the P1 cursor over the current pick. */}
      {MODELS.map(({id, name}, index) => {
        const x = CARD_X0 + index * PITCH;
        const locked = locks[index] <= frame;
        const active = index === current;
        return <div key={id}>
          {active && <Label text="P1" x={x + CARD_W / 2} y={66} center color={GOLD} />}
          <div style={{
            position: "absolute", left: x, top: STRIP_Y, width: CARD_W, height: CARD_H, overflow: "hidden",
            boxSizing: "border-box", border: `2px solid ${active ? GOLD : locked ? "#7b81a8" : "#343e5c"}`,
            background: active ? "#2a2748" : "#171d33",
          }}>
            {sheets && <div style={{opacity: locked ? 1 : 0.3, filter: locked ? undefined : "grayscale(1)"}}>
              <Portrait sheet={sheets[id]} age={locked ? frame - locks[index] : 60}
                x={CARD_W / 2} y={CARD_H - 6} scale={2} />
            </div>}
            <div style={{
              position: "absolute", left: 8, right: 8, top: CARD_H - 7, height: 2,
              background: active ? GOLD : "#323e61",
            }} />
          </div>
          <Label text={name} x={x + CARD_W / 2} y={STRIP_Y + CARD_H + 4} center
            color={active ? GOLD : locked ? "#e5eaf7" : "#7b83a3"} />
        </div>;
      })}

      {/* The picked model, large, its name, and the crew with their tasks. */}
      {sheets && <Portrait sheet={sheets[model.id]} age={frame - locks[current]} x={HERO_X} y={HERO_FEET_Y} scale={5} />}
      <Label text={model.name} x={HERO_X} y={NAME_Y} scale={4} center color={GOLD} />
      {crew.length === 0 && <Label text="More harnesses" x={HERO_X} y={CREW_FEET_Y - 50} scale={2} center color={TEAL} />}
      {crew.map(({robot, task}, n) => {
        const at = crewAt[firstCrew + n];
        if (frame < at) return null;
        return <div key={robot}>
          {sheets && <Portrait sheet={sheets[robot]} age={frame - at} x={CREW_X[n]} y={CREW_FEET_Y} scale={4} />}
          <Label text={task} x={CREW_X[n]} y={CREW_LABEL_Y} center color={TEAL} />
        </div>;
      })}

      <KitButton theme="golden" scale={2} frame={Math.max(0, frame - start)}
        pressed={frame >= start && frame < start + 5}
        style={{left: HERO_X, top: START_Y, transform: "translate(-50%, -50%)"}} />

      {locks.map((at, index) => <SparkShower key={`lock-${index}`} at={at} duration={12} x={HERO_X} y={HERO_FEET_Y - 48}
        count={16} speed={3} colors={[GOLD, "#fff6dc", "#b0a6ff"]} seed={`03a-lock-${index}`} />)}
      {crew.map(({robot}, n) => <PixelBurst key={`crew-${robot}`} at={crewAt[firstCrew + n]} duration={10}
        x={CREW_X[n]} y={CREW_FEET_Y - 32} count={10} speed={3} colors={[TEAL, "#f2fff7"]}
        seed={`03a-crew-${current}-${n}`} />)}
      <ParticleBurst at={start} duration={20} x={HERO_X} y={START_Y} count={48}
        colors={themeBurstColors("golden")} seed="03a-start" />
    </AbsoluteFill>
  );
}

export default V03aCharacterSelect;
