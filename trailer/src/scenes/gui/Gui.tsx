// The pixel-art concept GUI kit (prompt-24): the app's Agents, Activity and Integrations screens redrawn in the
// trailer's pixel style, never the real GUI. Copy comes from the app (src/ui/labels.ts, src/ui/palette.ts); every
// part is drawn on integer design pixels and is a pure function of the frame.
import {useLayoutEffect, useRef, type CSSProperties, type ReactNode} from "react";
import {Img, staticFile} from "remotion";
import {stateLabel, stateTone, type StateTone} from "../../../../src/ui/labels";
import type {AgentState} from "../../../../src/types/agent";
import {PixelText} from "../../effects/PixelText.tsx";

export const GUI = {
  panel: "#10141f", panelEdge: "#262d40", row: "#151a28", line: "#212839",
  text: "#f2f4f8", muted: "#8b93a8", faint: "#5d6579", green: "#4ade80", tile: "#f3f4f8",
} as const;

/** 7-pixel icons after the app's lucide icons (src/ui/icons.tsx), one string per row. */
const ICONS = {
  brain: [".##.##.", "#..#..#", "#.#.#.#", "#..#..#", "#.#.#.#", "#..#..#", ".##.##."],
  coffee: ["..#.#..", ".#.#...", "######.", "#....##", "#....#.", "#....#.", ".####.."],
  logout: ["####...", "#......", "#...#..", "#.#####", "#...#..", "#......", "####..."],
  door: [".#####.", ".#...#.", ".#...#.", ".#..##.", ".#...#.", ".#...#.", "#######"],
  file: ["####...", "#..##..", "#...##.", "#.###.#", "#.....#", "#.###.#", "#######"],
  code: ["..#.#..", ".#..#..", "#...#..", ".#..#.#", "..#.#.#", "....#..", "...#..."],
  terminal: ["#######", "#.....#", "#.#...#", "#..#..#", "#.#.###", "#.....#", "#######"],
  flask: [".###...", "..#....", "..#....", ".#.#...", "#...#..", "#####..", ".###..."],
  check: [".###.", "#...#", "#..##", "#.#.#", ".###."],
  dot: [".###.", "#...#", "#.#.#", "#...#", ".###."],
  eye: ["..###..", ".#...#.", "#..#..#", ".#...#.", "..###.."],
  sparkle: ["...#...", "...#...", "..###..", "#######", "..###..", "...#...", "...#..."],
  search: [".###...", "#...#..", "#...#..", "#...#..", ".###...", "....#..", ".....#."],
  list: ["#.####.", ".......", "#.####.", ".......", "#.####."],
  hourglass: ["#####", ".#.#.", "..#..", ".#.#.", "#####"],
  folder: ["###....", "#######", "#.....#", "#.....#", "#.....#", "#######"],
  chevron: ["#...#", ".#.#.", "..#.."],
  pulse: ["...#...", "...#...", "..#.#..", "###.###", "....#..", "....#.."],
} as const;
export type IconName = keyof typeof ICONS;

/** The icon the app shows for a state (src/ui/icons.tsx), with the nearest 7-pixel drawing. */
export function stateIcon(state: AgentState): IconName {
  switch (state) {
    case "processing": case "architecting": return "brain";
    case "idle": return "coffee";
    case "disconnected": return "logout";
    case "discovered": return "door";
    case "reading": return "file";
    case "coding": case "refactoring": return "code";
    case "executing": return "terminal";
    case "testing": return "flask";
    case "completed": return "check";
    case "researching": case "reviewing": return "search";
    case "planning": return "list";
    case "waiting": return "hourglass";
    default: return "dot";
  }
}

export function Icon({name, color, x = 0, y = 0}: {name: IconName; color: string; x?: number; y?: number}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const rows = ICONS[name];
  const width = rows[0].length;
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, width, rows.length);
    ctx.fillStyle = color;
    rows.forEach((row, ry) => [...row].forEach((cell, rx) => cell === "#" && ctx.fillRect(rx, ry, 1, 1)));
  }, [rows, width, color]);
  return <canvas ref={canvas} width={width} height={rows.length}
    style={{position: "absolute", left: x, top: y, width, height: rows.length, imageRendering: "pixelated"}} />;
}

/** Text at a design pixel, scale 1 unless set. */
export function Text({text, x, y, color = GUI.text, scale = 1}: {text: string; x: number; y: number; color?: string; scale?: number}) {
  return <PixelText text={text} scale={scale} color={color} style={{position: "absolute", left: x, top: y}} />;
}

/** Text width in design pixels at a scale. */
export const textWidth = (text: string, scale = 1) => (Array.from(text).length * 6 - 1) * scale;

/** Chip colours by the app's state tones (src/ui/labels.ts TONE_TEXT, src/ui/StateBadge.tsx). */
const TONES: Record<StateTone, {edge: string; fill: string; ink: string}> = {
  working: {edge: "#2f5a85", fill: "#132538", ink: "#8fc8ff"},
  thinking: {edge: "#574a8f", fill: "#231d3d", ink: "#c3b4ff"},
  waiting: {edge: "#3a4256", fill: "transparent", ink: "#a9b0be"},
  attention: {edge: "#8a6a2a", fill: "#2d2412", ink: "#ffc964"},
  error: {edge: "#8a3a3a", fill: "#2d1414", ink: "#ff8a8a"},
  done: {edge: "#2d6b45", fill: "#12301f", ink: "#7ee2a1"},
  gone: {edge: "#30364a", fill: "transparent", ink: "#6d7488"},
};

/** The text colour of a state tone. */
export const toneInk = (tone: StateTone) => TONES[tone].ink;

/** A rounded pixel chip: icon plus label. chipWidth gives its width, so callers can line chips up. */
export function Chip({x, y, icon, label, edge, fill, ink, dashed = false}: {
  x: number; y: number; icon?: IconName; label: string; edge: string; fill: string; ink: string; dashed?: boolean;
}) {
  const width = chipWidth(label, icon !== undefined);
  return (
    <div style={{
      position: "absolute", left: x, top: y, width, height: 13, boxSizing: "border-box",
      border: `1px ${dashed ? "dashed" : "solid"} ${edge}`, background: fill, borderRadius: 3,
    }}>
      {icon && <Icon name={icon} color={ink} x={3} y={ICONS[icon].length >= 7 ? 2 : 3} />}
      <Text text={label} x={icon ? 13 : 4} y={2} color={ink} />
    </div>
  );
}
export const chipWidth = (label: string, icon: boolean) => textWidth(label) + (icon ? 17 : 8);

/** The state chip the app's StateBadge draws. */
export function StateChip({x, y, state}: {x: number; y: number; state: AgentState}) {
  return <Chip x={x} y={y} icon={stateIcon(state)} label={stateLabel(state)} {...TONES[stateTone(state)]} />;
}
export const stateChipWidth = (state: AgentState) => chipWidth(stateLabel(state), true);

/** The evidence chip: "Observed" solid with an eye, "Inferred" dashed with a sparkle. */
export function EvidenceChip({x, y, inferred = false}: {x: number; y: number; inferred?: boolean}) {
  return <Chip x={x} y={y} icon={inferred ? "sparkle" : "eye"} label={inferred ? "Inferred" : "Observed"}
    edge="#3a4256" fill="transparent" ink="#a9b0be" dashed={inferred} />;
}

/** A logo on a light avatar tile, with the agent's colour as its edge. */
export function LogoTile({x, y, logo, edge = "#3a4256", size = 30}: {x: number; y: number; logo: string; edge?: string; size?: 26 | 30 | 56}) {
  const inner = size - 4;
  return (
    <div style={{
      position: "absolute", left: x, top: y, width: size, height: size, boxSizing: "border-box",
      background: GUI.tile, border: `2px solid ${edge}`, borderRadius: 5,
    }}>
      <Img src={staticFile(`logos/${logo}-${size === 56 ? 104 : 26}.png`)} style={{position: "absolute", left: 0, top: 0, width: inner, height: inner, imageRendering: "pixelated"}} />
    </div>
  );
}

/** The app's letter avatar, for apps without a logo. */
export function LetterTile({x, y, letter}: {x: number; y: number; letter: string}) {
  return (
    <div style={{position: "absolute", left: x, top: y, width: 30, height: 30, boxSizing: "border-box",
      background: "#1b2030", border: "1px solid #3a4256", borderRadius: 5}}>
      <Text text={letter} x={10} y={9} color={GUI.text} />
    </div>
  );
}

/** The "Follow" switch, on. */
export function Toggle({x, y, on = true}: {x: number; y: number; on?: boolean}) {
  return (
    <div style={{position: "absolute", left: x, top: y, width: 24, height: 13, boxSizing: "border-box",
      background: on ? "#e8eaf0" : "#2a3042", borderRadius: 7}}>
      <div style={{position: "absolute", left: on ? 12 : 2, top: 2, width: 9, height: 9, borderRadius: 5, background: on ? "#10141f" : "#8b93a8"}} />
    </div>
  );
}

/** A framed panel: the app's dark card with a 1 px edge. */
export function Panel({x, y, width, height, children, style}: {
  x: number; y: number; width: number; height: number; children?: ReactNode; style?: CSSProperties;
}) {
  return (
    <div style={{position: "absolute", left: x, top: y, width, height, boxSizing: "border-box", overflow: "hidden",
      background: GUI.panel, border: `1px solid ${GUI.panelEdge}`, borderRadius: 6, ...style}}>
      {children}
    </div>
  );
}

/** Pops a box in at `at`: it grows from 60% with a small overshoot over 6 frames, from its own centre. Children are
 * placed relative to the box. */
export function PopIn({frame, at, x, y, width, height, children}: {
  frame: number; at: number; x: number; y: number; width: number; height: number; children: ReactNode;
}) {
  const age = frame - at;
  if (age < 0) return null;
  const t = Math.min(1, age / 6);
  const scale = 0.6 + 0.4 * (1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2);
  return <div style={{position: "absolute", left: x, top: y, width, height,
    transform: t < 1 ? `scale(${scale.toFixed(3)})` : undefined, opacity: Math.min(1, 0.3 + age / 2)}}>{children}</div>;
}
