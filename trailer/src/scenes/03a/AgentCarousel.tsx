// Scene 03a (main, prompt-23) — Select your agents, after the reference "Character Select" screen without its VS:
// models scroll in the left carousel and robot sub-agents in the right one, one card per beat. The centre shows
// the picked model large with its name and its crew of robots with their tasks, and the START button below.
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ParticleBurst } from "../../effects";
import { PixelBurst, SparkShower } from "../../effects/pixelVfx.tsx";
import { CUES_03A } from "../../kit/cues.ts";
import { KitButton } from "../../kit/KitButton.tsx";
import { Label } from "../../kit/Label.tsx";
import { cueById, resolveCues } from "../../kit/sceneTiming.ts";
import { ThemeStage } from "../../kit/ThemeStage.tsx";
import { themeBurstColors } from "../../kit/themeFrame.ts";
import { useOfficeAssets } from "../../office/useOfficeAssets.ts";
import { getBeatMap } from "../../timing";
import type { SceneProps } from "../../types";
import { Portrait } from "./Portrait.tsx";
import { CREWS, MODELS, ROBOT_ROW, scrolled } from "./roster.ts";

const GOLD = "#ffd34d";
const TEAL = "#74ebdc";
const CARD_W = 128;
const CARD_H = 92;
const PITCH = 122;
const MID_Y = 292;
const COLUMN_TOP = 78;
const LEFT_X = 100;
const RIGHT_X = 860;
const CREW_X = [370, 480, 590];

type Card = { id: string; label: string; scale: number };

function Column({ cards, x, offset, color, revealed, frame, ages, sheets }: {
  cards: readonly Card[];
  x: number;
  offset: number;
  color: string;
  revealed: number;
  frame: number;
  ages: readonly number[];
  sheets: Record<string, Parameters<typeof Portrait>[0]["sheet"]> | undefined;
}) {
  return <div style={{ position: "absolute", left: x - CARD_W / 2 - 8, top: COLUMN_TOP, width: CARD_W + 16, height: 540 - COLUMN_TOP, overflow: "hidden" }}>
    {cards.map((card, index) => {
      const top = Math.round(MID_Y + (index - offset) * PITCH - CARD_H / 2) - COLUMN_TOP;
      if (top < -PITCH || top > 540) return null;
      const centred = Math.abs(index - offset) < 0.5;
      const shown = index < revealed;
      return <div key={card.id} style={{ position: "absolute", left: 8, top }}>
        <div style={{
          position: "absolute", left: 0, top: 0, width: CARD_W, height: CARD_H, overflow: "hidden",
          boxSizing: "border-box", border: `3px solid ${centred ? color : "#3a4466"}`,
          background: centred ? "#262a4a" : "#151b31",
        }}>
          {sheets && <div style={{ opacity: shown ? 1 : 0.3, filter: shown ? undefined : "grayscale(1)" }}>
            <Portrait sheet={sheets[card.id]} age={shown ? frame - ages[index] : 60} x={CARD_W / 2 - 3} y={CARD_H - 10} scale={card.scale} />
          </div>}
        </div>
        <Label text={card.label} x={CARD_W / 2} y={CARD_H + 5} center color={centred ? color : "#aeb6d0"} />
      </div>;
    })}
    {/* The selection cursor stays in the middle slot while the cards scroll through it. */}
    <div style={{
      position: "absolute", left: 2, top: MID_Y - CARD_H / 2 - 6 - COLUMN_TOP, width: CARD_W + 12, height: CARD_H + 12,
      boxSizing: "border-box", border: `2px solid ${color}`, opacity: 0.7,
    }} />
  </div>;
}

export function AgentCarousel({ cut, startFrame, recap }: SceneProps) {
  const frame = useCurrentFrame();
  const assets = useOfficeAssets();
  const map = getBeatMap(cut);
  const cues = resolveCues(map, CUES_03A);
  const local = (id: string) => cueById(cues, id) - startFrame;
  const locks = MODELS.map(({ id }) => local(id === "robot" ? "lock-more" : `lock-${id}`));
  const crewAt = MODELS.flatMap(({ id }) => CREWS[id].map((_, n) => local(`crew-${id}-${n + 1}`)));
  const start = local("start");
  const current = Math.max(0, locks.findLastIndex((at) => at <= frame));
  const model = MODELS[current];
  const crew = CREWS[model.id];
  const firstCrew = ROBOT_ROW.indexOf(crew[0]);
  const robotsShown = crewAt.filter((at) => at <= frame).length;
  const sheets = assets?.characters;

  return (
    <AbsoluteFill style={{ background: "#070a16", overflow: "hidden" }}>
      <ThemeStage theme="arcade" layer="gradient" />
      {!recap && <Label text="SELECT YOUR AGENTS" x={480} y={22} scale={4} center color={GOLD} />}
      <Label text="MODELS" x={LEFT_X} y={62} center color="#e5eaf7" />
      <Label text="SUB-AGENTS" x={RIGHT_X} y={62} center color={TEAL} />
      <Column cards={MODELS.map(({ id, name }) => ({ id, label: name, scale: 3 }))} x={LEFT_X}
        offset={scrolled(locks.slice(1), frame)} color={GOLD} revealed={locks.filter((at) => at <= frame).length}
        frame={frame} ages={locks} sheets={sheets} />
      <Column cards={ROBOT_ROW.map(({ robot, task }) => ({ id: robot, label: task, scale: 3 }))} x={RIGHT_X}
        offset={scrolled(crewAt.slice(1), frame)} color={TEAL} revealed={robotsShown} frame={frame} ages={crewAt}
        sheets={sheets} />

      {/* The picked model, large, and its crew. */}
      {sheets && <Portrait sheet={sheets[model.id]} age={frame - locks[current]} x={480} y={218} scale={5} />}
      <Label text={model.name} x={480} y={230} scale={4} center color={GOLD} />
      {crew.length === 0 && <Label text="More harnesses" x={480} y={330} scale={2} center color={TEAL} />}
      {crew.map(({ robot, task }, n) => {
        const at = crewAt[firstCrew + n];
        if (frame < at) return null;
        return <div key={robot}>
          {sheets && <Portrait sheet={sheets[robot]} age={frame - at} x={CREW_X[n]} y={372} scale={4} />}
          <Label text={task} x={CREW_X[n]} y={380} center color={TEAL} />
        </div>;
      })}
      <KitButton theme="golden" scale={2} frame={Math.max(0, frame - start)} pressed={frame >= start && frame < start + 5}
        style={{ left: 480, top: 440, transform: "translateX(-50%)" }} />

      {locks.map((at, index) => <SparkShower key={`lock-${index}`} at={at} duration={12} x={480} y={170} count={16}
        speed={3} colors={[GOLD, "#fff6dc", "#b0a6ff"]} seed={`03a-lock-${index}`} />)}
      {crew.map((_, n) => <PixelBurst key={`crew-${n}`} at={crewAt[firstCrew + n]} duration={10} x={CREW_X[n]}
        y={340} count={10} speed={3} colors={[TEAL, "#f2fff7"]} seed={`03a-crew-${current}-${n}`} />)}
      <ParticleBurst at={start} duration={20} x={480} y={470} count={48} colors={themeBurstColors("golden")} seed="03a-start" />
    </AbsoluteFill>
  );
}
