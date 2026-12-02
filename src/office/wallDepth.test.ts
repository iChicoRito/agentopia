import { describe, expect, it } from "vitest";
import { officeMap } from "../../tools/pixel-art/tiled";
import defaultRaw from "../assets/office/default.tmj?raw";
import tsjRaw from "../assets/office/tiles.tsj?raw";
import m5Raw from "./fixtures/m5-office.tmj?raw";
import { depthOf, furnitureDepth, LAYER, onWallPlane } from "./depth";
import { loadOffice, type OfficeMap } from "./tiled";

const tsj = JSON.parse(tsjRaw) as { tiles: { id: number; properties?: { name: string; value: unknown }[] }[] };
const gidOf = (name: string): number => {
  const tile = tsj.tiles.find((t) => t.properties?.some((p) => p.name === "name" && p.value === name));
  if (!tile) throw new Error(`no tile ${name}`);
  return tile.id + 1;
};

/** A wall-hung piece is wall decor or a board: signs, whiteboards, diagram boards and the bug board. */
const WALL_HUNG = /^sign_[xy]_|^(whiteboard|diagram_board|bug_board)(_se)?$/;
/** The tile in front of a piece on a back (`sw`) or left (`se`) wall. */
const AHEAD: Record<string, [number, number]> = { sw: [0, 1], se: [1, 0] };
/** A character can stand anywhere on the front tile: its centre, its edges (where it walks in) and its corners. */
const SAMPLES: [number, number][] = [
  [0.5, 0.5],
  [0, 0.5],
  [1, 0.5],
  [0.5, 0],
  [0.5, 1],
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
];

/** Every wall-hung piece in the map, plus every walkable tile touching its wall face. */
function assertFrontOrder(map: OfficeMap, label: string): number {
  const pieces = map.furniture.filter((f) => WALL_HUNG.test(map.tiles.get(f.gid)!.name));
  expect(pieces.length, `${label}: no wall-hung pieces`).toBeGreaterThan(0);
  let checked = 0;
  for (const f of pieces) {
    const info = map.tiles.get(f.gid)!;
    const dir = AHEAD[info.facing ?? ""];
    expect(dir, `${label}: ${info.name} does not hang on a back or left wall`).toBeDefined();
    expect(onWallPlane(f, map), `${label}: ${info.name} is not on a wall cell`).toBe(true);
    const pieceDepth = furnitureDepth(f, true);
    for (let y = f.ty; y < f.ty + f.h; y++)
      for (let x = f.tx; x < f.tx + f.w; x++) {
        const tx = x + dir![0];
        const ty = y + dir![1];
        if (map.isBlocked(tx, ty)) continue;
        for (const [ox, oy] of SAMPLES) {
          const px = tx + ox;
          const py = ty + oy;
          expect(depthOf({ x: px, y: py }, LAYER.character), `${label}: ${info.name} covers a character at ${px},${py}`).toBeGreaterThan(pieceDepth);
          checked++;
        }
      }
  }
  return checked;
}

/** A small office with a 2-tile back-wall board and sign, and a 2-tile left-wall board and sign, on a real wall run. */
function wallMap(): OfficeMap {
  const W = 6;
  const H = 6;
  const walls = new Array<number>(W * H).fill(0);
  for (let x = 0; x < W; x++) walls[x] = gidOf("wall_x_research");
  walls[0] = gidOf("wall_corner_research");
  for (let y = 1; y < H; y++) walls[y * W] = gidOf("wall_y_research");
  const furniture = [
    { gid: gidOf("whiteboard"), tx: 1, ty: 0, w: 2, h: 1 },
    { gid: gidOf("sign_x_board"), tx: 4, ty: 0, w: 1, h: 1 },
    { gid: gidOf("sign_y_book"), tx: 0, ty: 2, w: 1, h: 1 },
    { gid: gidOf("diagram_board_se"), tx: 0, ty: 3, w: 1, h: 2 },
  ];
  return loadOffice(
    officeMap({ width: W, height: H, tileset: "tiles.tsj", floor: new Array<number>(W * H).fill(gidOf("floor_wood")), walls, furniture, areas: [], interactions: [] }),
    tsj,
  );
}

describe("wall-hung objects and characters", () => {
  it("draws a character in front of every tile of a wall-hung piece over the piece (back and left walls)", () => {
    expect(assertFrontOrder(wallMap(), "test office")).toBeGreaterThan(40);
    expect(assertFrontOrder(loadOffice(JSON.parse(m5Raw), tsj), "M5 office")).toBeGreaterThan(20);
  });

  it("leaves a 1-tile sign where it was: its key is its wall tile's centre either way", () => {
    const sign = { tx: 4, ty: 0, w: 1, h: 1 };
    expect(furnitureDepth(sign, true)).toBe(depthOf(sign, LAYER.furniture));
  });

  it("keeps floor-standing furniture on the front-most tile, so a character behind it stays behind", () => {
    const map = loadOffice(JSON.parse(defaultRaw), tsj);
    const board = map.furniture.find((f) => map.tiles.get(f.gid)!.name === "bug_board")!;
    expect(onWallPlane(board, map), "a board in the room is not wall-hung").toBe(false);
    const behind = { x: board.tx + 0.5, y: board.ty - 0.5 }; // north of its near half
    expect(furnitureDepth(board, false)).toBeGreaterThan(depthOf(behind, LAYER.character));
  });
});
