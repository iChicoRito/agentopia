// W1 office composer types. Pure data; no React and no Remotion imports.
import type {CharacterId as AppCharacterId} from "../../../src/office/characters/identity";
import type {OfficeMap as AppMap} from "../../../src/office/tiled";

export type Facing = "ne" | "nw" | "se" | "sw";

export type Anim =
  | "spawn"
  | "exit"
  | "walk"
  | "idle"
  | "processing"
  | "coding"
  | "refactoring"
  | "reading"
  | "researching"
  | "resting"
  | "completed"
  | "collaborating"
  | "delegating"
  | "planning"
  | "architecting"
  | "executing"
  | "testing"
  | "debugging"
  | "reviewing"
  | "error"
  | "permission"
  | "waiting";

/** The app's characters: Claude, Codex, DeepSeek, Gemini, the Custom Agent robot (`robot`) and the 12 reference robots. */
export type CharacterId = AppCharacterId;
export type ScreenKind = "off" | "thinking" | "code" | "reading" | "diff" | "terminal" | "tests" | "errors";
export type BubbleKind = "talk" | "handoff" | "done";

export type Tile = { tx: number; ty: number };

export type FrameRect = { x: number; y: number; w: number; h: number; duration: number };

export type SpriteSheet = {
  /** Image URL, already resolved (staticFile) by the caller. */
  url: string;
  /** Tag name -> frames, in playback order. */
  tags: Record<string, FrameRect[]>;
};

/** One split character frame: its own PNG, so no atlas maths at render time. */
export type CharacterFrame = { url: string; w: number; h: number; duration: number };

export type CharacterSheet = {
  /** Tag name (for example `idle_front`) -> frames, in playback order. */
  frames: Record<string, CharacterFrame[]>;
  pivot: { x: number; y: number };
  frame: { w: number; h: number };
  legRows: number;
  hover: number;
  /** Head height above the feet, for the chat bubble/indicator. */
  top: number;
  /** Claude's front/back sheet mirrors the east facings. */
  mirrorEast: boolean;
};

export type TileMeta = {
  gid: number;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Where the footprint's front corner falls inside the tile image. */
  ax: number;
  ay: number;
  footprint: [number, number];
  facing: Facing | null;
  asset: string | null;
  seat: boolean;
  blocks: boolean;
  layer: "ground" | "front" | null;
  screens: [number, number][] | null;
  front: string | null;
  open: string | null;
  door: Facing | null;
  /** The builder panel category the tileset gives collection assets (src/sandbox/catalog.ts). */
  category?: string;
};

export type Furniture = { uid: number; gid: number; tx: number; ty: number; w: number; h: number };

export type Area = { id: string; tx: number; ty: number; w: number; h: number };

export type Interaction = { id: string; area: string; tx: number; ty: number; facing: Facing; anim: Anim };

export type OfficeMap = {
  width: number;
  height: number;
  tileW: 32;
  tileH: 16;
  floor: number[];
  walls: number[];
  furniture: Furniture[];
  areas: Area[];
  interactions: Interaction[];
};

export type OfficeAssets = {
  map: OfficeMap;
  tiles: Map<number, TileMeta>;
  /** tiles.png, already resolved. */
  atlasUrl: string;
  sprites: { screens: SpriteSheet; indicators: SpriteSheet; effects: SpriteSheet };
  characters: Record<CharacterId, CharacterSheet>;
  /** Floor rings per agent colour (agent-ramps.json): ring_parent, ring_parent_dotted, ring_sub, ring_sub_dotted. */
  rings: Record<string, string>[];
  /** Where the ring image sits on the feet (the Claude sheet's pivot, as in the app). */
  ringPivot: { x: number; y: number };
  /** The trailer offices by name: the map the composer draws and the app's own model of it for movement. */
  offices: Record<string, { map: OfficeMap; app: AppMap }>;
};

export type Camera = { zoom: number; x: number; y: number };

export type ActorWalk = {
  /** p0..pN, one tile step per half-beat. */
  path: Tile[];
  /** N+1 absolute frames: start at path[0], then one per half-beat, arrival at path[N]. */
  steps: number[];
  start: number;
  arrival: number;
  /** The state once the actor arrives. */
  after: { anim: Anim; facing: Facing; seated: boolean; screen?: ScreenKind; bubble?: BubbleKind; bubbleAt?: number; bubbleUntil?: number };
};

export type ActorKey = {
  at: number;
  tx: number;
  ty: number;
  facing: Facing;
  anim: Anim;
  visible?: boolean;
  seated?: boolean;
  screen?: ScreenKind;
  bubble?: BubbleKind;
};

export type Actor = {
  id: string;
  character: CharacterId;
  color?: number;
  /** When the actor first appears, and where. Play `spawn` until the walk starts. */
  spawnAt: number;
  spawn: Tile;
  spawnFacing: Facing;
  /** Optional beat-locked walk; without it the actor follows `keys`. */
  walk?: ActorWalk;
  /** Used when there is no walk, or after it. */
  keys?: ActorKey[];
};

export type LightCue = { area: string; at: number; ramp: number };

/** `drop`: the piece falls this many px for DROP_FRAMES frames from its reveal, lands, then bounces. */
export type BuildCue =
  | { kind: "floor"; cells: [number, number][]; at: number; duration: number }
  | { kind: "walls"; cells: [number, number][]; at: number; duration: number; drop?: number }
  | { kind: "furniture"; uids: number[]; at: number; step: number; drop?: number }
  | { kind: "room"; area: string; at: number };

export const DROP_FRAMES = 5;
