import { depthOf, LAYER } from "../../src/office/depth.ts";
import { doorTiles, someoneAt } from "../../src/office/doors.ts";
import type { Facing as Side } from "../../src/office/tiled.ts";
import { CFRAME, characterGrid, characterMeta, type Design, type Facing } from "./characters.ts";
import { LEG_ROWS, referenceRobotFrame, type RobotName } from "./reference-robots.ts";
import { Grid } from "./grid.ts";
import { indicatorFrames, INDICATOR } from "./indicators.ts";
import { FRAME, mascotGrid, type Pose } from "./mascot.ts";
import { AGENT_RAMPS, C } from "./palette.ts";
import { screenFrames, type ScreenKind } from "./screens.ts";
import type { TileSpec } from "./tiled.ts";

/** Seat height (top of chair, sofa and armchair cushions), in px above the floor. A seated agent's body bottom (legs below it, or the hover gap) rests one pixel into the cushion's top face. */
export const SEAT_Z = 7;

export type StageAgent = {
  /** A character design, "claude" for the mascot, or a reference robot's name (sub-agents). */
  who: Design | "claude" | RobotName;
  /** Tile centre the feet stand on (may be fractional while walking). */
  x: number;
  y: number;
  facing: Facing;
  pose?: Pose;
  accent?: boolean;
  /** Robot colour (agent ramp); others keep their own colours. */
  ramp?: number;
  /** Shows this agent's screen on the workstation it sits at. */
  screen?: ScreenKind;
  /** Chat bubble or indicator tag above the head (drawn on top of everything, like the app's top layer). */
  icon?: string;
};

type Placed = { gid: number; tx: number; ty: number; w: number; h: number };

/**
 * Static render of an office (floor, walls, furniture, agents), drawn exactly the way the app layers it: ground tiles,
 * then everything sorted by `depthOf` (furniture, screens, agents, seat front parts). A seated agent (on a `seat` tile)
 * is lifted so its body rests on the cushion, and a door someone stands at shows its open tile, like in the app. Used
 * for the previews the user approves.
 */
export function stage(tiles: TileSpec[], map: { width: number; height: number; floor: number[]; walls: number[]; furniture: Placed[] }, agents: StageAgent[], pad = 64): Grid {
  const { width: W, height: H } = map;
  const scene = new Grid((W + H) * 16 + 16, (W + H) * 8 + pad + 16);
  scene.rect(0, 0, scene.width, scene.height, C.void.base);
  const ox = H * 16 + 8;
  const oy = pad;
  const byName = new Map(tiles.map((t, i) => [t.name, i + 1]));
  const prop = (gid: number, k: string) => tiles[gid - 1].props?.[k];
  // Image of tile gid with the front corner of a footprint whose far corner is (tx, ty).
  const at = (gid: number, tx: number, ty: number, w: number, h: number) => {
    const t = tiles[gid - 1];
    scene.blit(t.grid, ox + (tx + w - (ty + h)) * 16 - Number(t.props!.ax), oy + (tx + w + ty + h) * 8 - Number(t.props!.ay));
  };
  for (const layer of [map.floor, map.walls]) layer.forEach((gid, i) => gid && at(gid, i % W, Math.floor(i / W), 1, 1));
  for (const f of map.furniture) if (prop(f.gid, "layer") === "ground") at(f.gid, f.tx, f.ty, f.w, f.h);
  type Item = { depth: number; draw: () => void };
  const items: Item[] = [];
  const screens = screenFrames();
  const icons = indicatorFrames();
  const top: (() => void)[] = [];
  for (const f of map.furniture) {
    if (prop(f.gid, "layer") === "ground") continue;
    const layer = prop(f.gid, "layer") === "front" ? LAYER.front : LAYER.furniture;
    const [open, side] = [prop(f.gid, "open"), prop(f.gid, "door")];
    const gid = typeof open === "string" && typeof side === "string" && someoneAt(doorTiles(f.tx, f.ty, side as Side), agents) ? byName.get(open)! : f.gid;
    items.push({ depth: depthOf(f, layer), draw: () => at(gid, f.tx, f.ty, f.w, f.h) });
    const front = prop(f.gid, "front");
    if (typeof front === "string") items.push({ depth: depthOf(f, LAYER.front), draw: () => at(byName.get(front)!, f.tx, f.ty, f.w, f.h) });
  }
  const seatAt = (tx: number, ty: number) => map.furniture.find((f) => f.tx === tx && f.ty === ty && prop(f.gid, "seat") === true);
  for (const a of agents) {
    const tx = Math.floor(a.x);
    const ty = Math.floor(a.y);
    const seated = Number.isInteger(a.x - 0.5) && Number.isInteger(a.y - 0.5) && !!seatAt(tx, ty);
    let sprite: Grid;
    let pivot: { x: number; y: number };
    let legRows: number;
    if (a.who === "claude") {
      const back = a.facing === "nw" || a.facing === "ne";
      const g = mascotGrid(AGENT_RAMPS[0], back ? { ...a.pose, eyes: "none", prop: undefined } : (a.pose ?? {}));
      sprite = a.facing === "se" || a.facing === "ne" ? mirror(g) : g;
      pivot = { x: a.facing === "se" || a.facing === "ne" ? FRAME.w - 1 - FRAME.ax : FRAME.ax, y: FRAME.ay };
      legRows = 2;
    } else if (typeof a.who === "string") {
      // A sub-agent: one of the twelve reference robots, in its own colours.
      sprite = referenceRobotFrame(a.who, a.facing, a.pose ?? {});
      pivot = { x: CFRAME.ax, y: CFRAME.ay };
      legRows = LEG_ROWS;
    } else {
      sprite = recolor(characterGrid(a.who, a.facing, a.pose ?? {}, a.accent ?? false), a.ramp);
      pivot = { x: CFRAME.ax, y: CFRAME.ay };
      legRows = characterMeta(a.who).legRows;
    }
    const lift = seated ? SEAT_Z - legRows : 0;
    const sx = Math.round(ox + (a.x - a.y) * 16) - pivot.x;
    const sy = Math.round(oy + (a.x + a.y) * 8) - pivot.y - lift;
    items.push({ depth: depthOf({ x: a.x, y: a.y }, LAYER.character), draw: () => scene.blit(sprite, sx, sy) });
    if (a.icon) {
      let head = sprite.height;
      for (let y = sprite.height - 1; y >= 0; y--) for (let x = 0; x < sprite.width; x++) if (sprite.get(x, y) !== -1) head = y;
      const frame = icons.frames.find((f) => f.name === `${a.icon}_1`)?.grid ?? icons.frames.find((f) => f.name === `${a.icon}_0`)!.grid;
      top.push(() => scene.blit(frame, sx + pivot.x - Math.floor(INDICATOR.w / 2), sy + head - INDICATOR.h + 1));
    }
    if (seated && a.screen) {
      // The desk in front of a north-east-facing seat: one tile to -y; monitor by the seat's x within the desk.
      const desk = map.furniture.find((f) => typeof prop(f.gid, "screens") === "string" && ty - 1 === f.ty && tx >= f.tx && tx < f.tx + f.w);
      if (desk) {
        const [dx, dy] = String(prop(desk.gid, "screens")).split(";")[tx - desk.tx].split(",").map(Number);
        const fx = ox + (desk.tx + desk.w - (desk.ty + desk.h)) * 16 + dx;
        const fy = oy + (desk.tx + desk.w + desk.ty + desk.h) * 8 + dy;
        // A desk longer along y has its monitors facing +x: use the mirrored frame, as the app does.
        const prefix = desk.h > desk.w ? "screen_x_" : "screen_";
        const frame = screens.frames.find((f) => f.name === `${prefix}${a.screen}_0`)!.grid;
        items.push({ depth: depthOf(desk, LAYER.screen), draw: () => scene.blit(frame, fx, fy) });
      }
    }
  }
  items.sort((p, q) => p.depth - q.depth).forEach((i) => i.draw());
  for (const draw of top) draw();
  return scene;
}

function mirror(g: Grid): Grid {
  const m = new Grid(g.width, g.height);
  m.blit(g, 0, 0, true);
  return m;
}

/** The robot is drawn in agent ramp 0; the app swaps that ramp for the agent's own (same as here). */
function recolor(g: Grid, ramp: number | undefined): Grid {
  if (!ramp) return g;
  const from = AGENT_RAMPS[0];
  const to = AGENT_RAMPS[ramp];
  const map = new Map([[from.light, to.light], [from.base, to.base], [from.shadow, to.shadow], [from.outline, to.outline]]);
  const out = new Grid(g.width, g.height);
  for (let i = 0; i < g.px.length; i++) out.px[i] = map.get(g.px[i]) ?? g.px[i];
  return out;
}
