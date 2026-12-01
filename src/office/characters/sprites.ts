import { Rectangle, Texture, type FrameObject } from "pixi.js";
import codexJson from "../../assets/sprites/codex.json";
import codexUrl from "../../assets/sprites/codex.png";
import deepseekJson from "../../assets/sprites/deepseek.json";
import deepseekUrl from "../../assets/sprites/deepseek.png";
import geminiJson from "../../assets/sprites/gemini.json";
import geminiUrl from "../../assets/sprites/gemini.png";
import indicatorJson from "../../assets/sprites/indicators.json";
import indicatorUrl from "../../assets/sprites/indicators.png";
import mascotJson from "../../assets/sprites/mascot.json";
import mascotUrl from "../../assets/sprites/mascot.png";
import robotJson from "../../assets/sprites/robot.json";
import robotUrl from "../../assets/sprites/robot.png";
import screensJson from "../../assets/sprites/screens.json";
import screensUrl from "../../assets/sprites/screens.png";
import ramps from "../../assets/agent-ramps.json";
import { ROBOTS, type CharacterId, type RobotId } from "./identity";

const robotPngs = import.meta.glob<string>("../../assets/sprites/reference-robots/*.png", { eager: true, import: "default", query: "?url" });
const robotJsons = import.meta.glob<SheetJson>("../../assets/sprites/reference-robots/*.json", { eager: true, import: "default" });
const robotPath = (id: RobotId, ext: string) => `../../assets/sprites/reference-robots/${id}.${ext}`;

type SheetJson = {
  frames: Record<string, { frame: { x: number; y: number; w: number; h: number }; duration: number }>;
  meta: { frameTags: { name: string; from: number; to: number }[]; pivot?: { x: number; y: number }; legRows?: number; hover?: number; top?: number };
};

export type Anims = Map<string, FrameObject[]>;
/** One character sheet: animations plus where its feet are, its leg rows (lift when seated), hover and head height above the feet. */
export type Sheet = { anims: Anims; pivot: { x: number; y: number }; frame: { w: number; h: number }; legRows: number; hover: number; top: number };
export type SpriteSet = {
  /** The Claude mascot in all 16 agent colours: the body always uses [0] (Claude orange), the floor ring the agent's own colour. */
  claude: Sheet[];
  codex: Sheet;
  deepseek: Sheet;
  gemini: Sheet;
  /** The Custom Agent robot in an agent colour (palette-swapped on first use). */
  robot(color: number): Sheet;
  /** The 12 reference robots drawn for sub-agents, in their own colours (prompt-11). */
  robots: Record<RobotId, Sheet>;
  indicators: Anims;
  screens: Anims;
};

// The Claude sheet stays byte-identical (prompt-02), so its seated and head numbers live here: 2 leg rows, head 13 px above the feet.
const CLAUDE = { legRows: 2, hover: 0, top: 13 };

export async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Copy of the image with ramp 0's four shades replaced by ramp `to`'s (the mascot and the robot are drawn in ramp 0). */
export function swapRamp(data: Uint8ClampedArray, from: readonly string[], to: readonly string[]): void {
  const map = new Map(from.map((h, i) => [rgb(h).join(","), rgb(to[i])]));
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const t = map.get(`${data[i]},${data[i + 1]},${data[i + 2]}`);
    if (t) [data[i], data[i + 1], data[i + 2]] = t;
  }
}

export function cut(source: HTMLCanvasElement | HTMLImageElement, json: SheetJson): Anims {
  const base = Texture.from(source);
  const names = Object.keys(json.frames);
  const textures = names.map((n) => {
    const f = json.frames[n].frame;
    return { texture: new Texture({ source: base.source, frame: new Rectangle(f.x, f.y, f.w, f.h) }), time: json.frames[n].duration };
  });
  return new Map(json.meta.frameTags.map((t) => [t.name, textures.slice(t.from, t.to + 1)]));
}

function swapped(img: HTMLImageElement, ramp: readonly string[]): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  swapRamp(data.data, ramps[0], ramp);
  ctx.putImageData(data, 0, 0);
  return canvas;
}

function sheet(source: HTMLCanvasElement | HTMLImageElement, json: SheetJson, meta = json.meta): Sheet {
  const any = Object.values(json.frames)[0].frame;
  return { anims: cut(source, json), pivot: json.meta.pivot!, frame: { w: any.w, h: any.h }, legRows: meta.legRows ?? 0, hover: meta.hover ?? 0, top: meta.top ?? any.h };
}

/**
 * One set of sheets for the whole app run. The live office and a replay's office are mounted together and draw the
 * same characters, so the images are decoded and Claude's sheet recoloured 16 times once, and both renderers share the
 * textures. A scene destroys its sprites, not their textures (Pixi's default), so the shared set stays valid.
 */
let spriteSet: Promise<SpriteSet> | null = null;

/** Loads every character sheet (Claude once per agent colour, for the rings), the indicators and bubbles, and the desk screens. */
export function loadSprites(): Promise<SpriteSet> {
  spriteSet ??= loadAllSprites().catch((e) => {
    spriteSet = null; // a failed load may be retried by the next office
    throw e;
  });
  return spriteSet;
}

async function loadAllSprites(): Promise<SpriteSet> {
  const [mascotImg, codexImg, deepseekImg, geminiImg, robotImg, indicatorImg, screensImg] = await Promise.all(
    [mascotUrl, codexUrl, deepseekUrl, geminiUrl, robotUrl, indicatorUrl, screensUrl].map(loadImage),
  );
  const claude = ramps.map((ramp) => sheet(swapped(mascotImg, ramp), mascotJson as SheetJson, { ...(mascotJson as SheetJson).meta, ...CLAUDE }));
  const robots = new Map<number, Sheet>();
  const refImgs = await Promise.all(ROBOTS.map((id) => loadImage(robotPngs[robotPath(id, "png")])));
  return {
    claude,
    codex: sheet(codexImg, codexJson as SheetJson),
    deepseek: sheet(deepseekImg, deepseekJson as SheetJson),
    gemini: sheet(geminiImg, geminiJson as SheetJson),
    robot: (color) => {
      const c = ((color % ramps.length) + ramps.length) % ramps.length;
      if (!robots.has(c)) robots.set(c, sheet(swapped(robotImg, ramps[c]), robotJson as SheetJson));
      return robots.get(c)!;
    },
    robots: Object.fromEntries(ROBOTS.map((id, i) => [id, sheet(refImgs[i], robotJsons[robotPath(id, "json")])])) as Record<RobotId, Sheet>,
    indicators: cut(indicatorImg, indicatorJson as SheetJson),
    screens: cut(screensImg, screensJson as SheetJson),
  };
}

/** The sheet a character is drawn from: Claude in its own orange, the robot in the agent's colour, the others as drawn. */
export function sheetFor(s: SpriteSet, character: CharacterId, color: number): Sheet {
  if (character === "claude") return s.claude[0];
  if (character === "robot") return s.robot(color);
  if (character === "codex" || character === "deepseek" || character === "gemini") return s[character];
  return s.robots[character];
}

/**
 * Sheet tag for an animation seen from a direction. Claude's sheet has front (faces south-west) and back (north-west)
 * art and mirrors the east facings; the other characters have all 4 facings drawn. `exit` plays the walk (out of the door).
 */
export function tagFor(character: CharacterId, anim: string, dir: "ne" | "nw" | "se" | "sw"): { tag: string; flip: boolean } {
  const front = dir === "sw" || dir === "se";
  const a = anim === "exit" ? (front ? "walk_front" : "walk_back") : anim;
  if (character === "claude") return { tag: a.startsWith("walk_") ? a : `${a}_${front ? "front" : "back"}`, flip: dir === "se" || dir === "ne" };
  return { tag: a.startsWith("walk_") ? `walk_${dir}` : `${a}_${dir}`, flip: false };
}
