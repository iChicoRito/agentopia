import { describe, expect, it } from "vitest";
import defaultTmjRaw from "../assets/office/default.tmj?raw";
import { officeMap } from "../../tools/pixel-art/tiled";
import { DEFAULT_MAP, DEFAULT_TSJ } from "./layout";
import { deriveSeatSpots } from "./seats";
import { loadOffice, type Interaction, type OfficeMap } from "./tiled";
import { openMapJson, testTilesetJson } from "./testMap";

/** Seat tiles of the shipped tileset (the art tool only appends tiles, so these gids never move). */
const CHAIR_NE = 40;
const CHAIR_NW = 41;
const CHAIR_SW = 42;
const CHAIR_SE = 43;
const SOFA_SW_FAR = 62;
const SOFA_SW_NEAR = 63;
const SOFA_SE_FAR = 65;
const BEAN_BAG = 89;

type Rect = { name: string; tx: number; ty: number; w: number; h: number };
type Furn = { gid: number; tx: number; ty: number; w?: number; h?: number };

/** A w×h floor of the shipped tileset with these areas, furniture, stored points and walls (open by default). */
function floorMap(w: number, h: number, areas: Rect[], furniture: Furn[], stored: Interaction[] = [], walls: number[] = new Array(w * h).fill(0)): OfficeMap {
  return loadOffice(
    officeMap({
      width: w,
      height: h,
      tileset: "tiles.tsj",
      floor: new Array(w * h).fill(1),
      walls,
      furniture: furniture.map((f) => ({ w: 1, h: 1, ...f })),
      areas,
      interactions: stored,
    }),
    DEFAULT_TSJ,
  );
}

/** The gid of a shipped tile by name (the default map holds every tile of the tileset). */
function gidOf(name: string): number {
  for (const [gid, tile] of DEFAULT_MAP.tiles) if (tile.name === name) return gid;
  throw new Error(`the tileset has no "${name}" tile`);
}

describe("deriveSeatSpots", () => {
  it("gives a seat with no stored point one resting point in its area, facing the seat tile's way", () => {
    const map = floorMap(5, 5, [{ name: "lounge", tx: 1, ty: 1, w: 3, h: 3 }], [{ gid: CHAIR_NE, tx: 2, ty: 2 }]);
    expect(map.interactions).toEqual([{ area: "lounge", tx: 2, ty: 2, facing: "ne", anim: "resting" }]);
    expect("role" in map.interactions[0]).toBe(false);
    expect(deriveSeatSpots(map, [])).toEqual(map.interactions);
  });

  it("falls back to sw when the seat tile has no facing", () => {
    // testTilesetJson's chair (gid 4) has no facing property.
    const map = loadOffice(openMapJson(4, 4, [{ gid: 4, tx: 1, ty: 1 }]), testTilesetJson);
    expect(map.interactions.filter((p) => p.tx === 1 && p.ty === 1)).toEqual([{ area: "engineering", tx: 1, ty: 1, facing: "sw", anim: "resting" }]);
  });

  it("keeps a stored point exactly as it is and adds none on that tile", () => {
    const stored: Interaction[] = [{ area: "research", tx: 2, ty: 2, facing: "se", anim: "reading", role: "read" }];
    const map = floorMap(5, 5, [{ name: "research", tx: 0, ty: 0, w: 5, h: 5 }], [{ gid: CHAIR_NE, tx: 2, ty: 2 }], stored);
    expect(deriveSeatSpots(map, stored)).toEqual([]);
    expect(map.interactions).toEqual(stored);
  });

  it("gives no point to a seat walled off from the stored entrance, and one when a doorway connects it", () => {
    // 7×5 with a wall column at x=3: the chair is on free floor at (5,2) and has free sides of its own.
    const wall = gidOf("wall_y_research");
    const walls = new Array(35).fill(0);
    for (let ty = 0; ty < 5; ty++) walls[ty * 7 + 3] = wall;
    const areas = [{ name: "engineering", tx: 0, ty: 0, w: 7, h: 5 }];
    const furniture = [{ gid: CHAIR_NE, tx: 5, ty: 2 }];
    const stored: Interaction[] = [{ area: "entrance", tx: 0, ty: 0, facing: "ne", anim: "spawn" }];
    const closed = floorMap(7, 5, areas, furniture, stored, walls);
    expect(closed.isBlocked(5, 2)).toBe(false); // the seat and a side of it are free; only the way from the door is shut
    expect(closed.interactions.filter((p) => p.tx === 5 && p.ty === 2)).toEqual([]);
    const doorway = walls.slice();
    doorway[2 * 7 + 3] = 0;
    const open = floorMap(7, 5, areas, furniture, stored, doorway);
    expect(open.interactions.filter((p) => p.tx === 5 && p.ty === 2)).toEqual([{ area: "engineering", tx: 5, ty: 2, facing: "ne", anim: "resting" }]);
  });

  it("gives no point to a seat tile that is itself blocked", () => {
    const walls = new Array(25).fill(0);
    walls[2 * 5 + 2] = gidOf("wall_y_research"); // a wall cell under the chair
    const map = floorMap(
      5,
      5,
      [{ name: "engineering", tx: 0, ty: 0, w: 5, h: 5 }],
      [{ gid: CHAIR_NE, tx: 2, ty: 2 }],
      [{ area: "entrance", tx: 0, ty: 0, facing: "ne", anim: "spawn" }],
      walls,
    );
    expect([map.isSeat(2, 2), map.isBlocked(2, 2)]).toEqual([true, true]);
    expect(map.interactions.filter((p) => p.tx === 2 && p.ty === 2)).toEqual([]);
  });

  it("maps all four seat facings", () => {
    const map = floorMap(
      6,
      6,
      [{ name: "engineering", tx: 0, ty: 0, w: 6, h: 6 }],
      [
        { gid: CHAIR_NE, tx: 1, ty: 1 },
        { gid: CHAIR_NW, tx: 4, ty: 1 },
        { gid: CHAIR_SW, tx: 1, ty: 4 },
        { gid: CHAIR_SE, tx: 4, ty: 4 },
      ],
    );
    expect(map.interactions.map((p) => [p.tx, p.ty, p.facing])).toEqual([
      [1, 1, "ne"],
      [4, 1, "nw"],
      [1, 4, "sw"],
      [4, 4, "se"],
    ]);
  });

  it("gives no point when every approach side is blocked", () => {
    const wall = gidOf("wall_y_research");
    const walls = new Array(9).fill(0);
    for (const [x, y] of [[1, 0], [0, 1], [2, 1], [1, 2]]) walls[y * 3 + x] = wall;
    const map = floorMap(3, 3, [{ name: "engineering", tx: 0, ty: 0, w: 3, h: 3 }], [{ gid: CHAIR_NE, tx: 1, ty: 1 }], [], walls);
    expect([map.isSeat(1, 1), map.isBlocked(1, 1)]).toEqual([true, false]);
    expect(map.interactions).toEqual([]);
  });

  it("gives no point when every approach side is edge-closed", () => {
    const tsj = structuredClone(DEFAULT_TSJ) as { tiles: { properties: { name: string; value: unknown }[] }[] };
    const chair = tsj.tiles.find((t) => t.properties.some((p) => p.name === "name" && p.value === "chair_ne"))!;
    chair.properties.push({ name: "edges", value: "ne,sw,nw,se" });
    const map = loadOffice(
      officeMap({
        width: 3,
        height: 3,
        tileset: "tiles.tsj",
        floor: new Array(9).fill(1),
        walls: new Array(9).fill(0),
        furniture: [{ gid: CHAIR_NE, tx: 1, ty: 1, w: 1, h: 1 }],
        areas: [{ name: "engineering", tx: 0, ty: 0, w: 3, h: 3 }],
        interactions: [],
      }),
      tsj,
    );
    expect([map.isSeat(1, 1), map.isBlocked(1, 1)]).toEqual([true, false]);
    expect(map.interactions).toEqual([]);
  });
});

describe("a saved office shaped like Chico", () => {
  /** A 20×20 office with Chico's seven room rectangles, a few sofas and a few stored points. */
  function chicoShaped(): { map: OfficeMap; stored: Interaction[] } {
    const stored: Interaction[] = [
      { area: "entrance", tx: 19, ty: 19, facing: "ne", anim: "spawn" },
      { area: "lounge", tx: 10, ty: 10, facing: "se", anim: "resting" },
      { area: "research", tx: 2, ty: 2, facing: "nw", anim: "reading", role: "read" },
    ];
    const map = floorMap(
      20,
      20,
      [
        { name: "research", tx: 0, ty: 0, w: 6, h: 6 },
        { name: "engineering", tx: 8, ty: 0, w: 6, h: 6 },
        { name: "testing", tx: 15, ty: 0, w: 5, h: 6 },
        { name: "conference", tx: 0, ty: 8, w: 5, h: 5 },
        { name: "lounge", tx: 7, ty: 7, w: 5, h: 5 },
        { name: "planning", tx: 0, ty: 13, w: 5, h: 7 },
        { name: "entrance", tx: 15, ty: 15, w: 5, h: 5 },
      ],
      [
        { gid: SOFA_SW_FAR, tx: 8, ty: 8 }, // uncovered: gains a sw point
        { gid: SOFA_SW_NEAR, tx: 10, ty: 8 }, // uncovered: gains a sw point
        { gid: CHAIR_NE, tx: 8, ty: 10 }, // uncovered: gains an ne point
        { gid: SOFA_SE_FAR, tx: 10, ty: 10 }, // covered by a stored point
        { gid: BEAN_BAG, tx: 12, ty: 12 }, // outside every room: no point
      ],
      stored,
    );
    return { map, stored };
  }

  it("gains only the uncovered seats; the stored points stay first and unchanged", () => {
    const { map, stored } = chicoShaped();
    expect(map.interactions).toHaveLength(stored.length + 3);
    expect(map.interactions.slice(0, stored.length)).toEqual(stored);
    expect(map.interactions.slice(stored.length)).toEqual([
      { area: "lounge", tx: 8, ty: 8, facing: "sw", anim: "resting" },
      { area: "lounge", tx: 10, ty: 8, facing: "sw", anim: "resting" },
      { area: "lounge", tx: 8, ty: 10, facing: "ne", anim: "resting" },
    ]);
    // The covered sofa keeps its one stored point and gains no second; the seat outside every room gains none.
    expect(map.interactions.filter((p) => p.tx === 10 && p.ty === 10)).toEqual([stored[1]]);
    expect(map.interactions.some((p) => p.tx === 12 && p.ty === 12)).toBe(false);
  });
});

describe("the shipped Default office", () => {
  it("keeps its 17 stored points exactly as they are: derivation adds none", () => {
    const map = loadOffice(JSON.parse(defaultTmjRaw), DEFAULT_TSJ);
    expect(map.interactions).toHaveLength(17);
    expect(map.interactions).toEqual(DEFAULT_INTERACTIONS);
    expect(DEFAULT_MAP.interactions).toEqual(DEFAULT_INTERACTIONS);
  });
});

/** The Default office's points as shipped (src/assets/office/default.tmj), in file order. */
const DEFAULT_INTERACTIONS: Interaction[] = [
  { area: "entrance", tx: 11, ty: 11, facing: "ne", anim: "spawn" },
  { area: "entrance", tx: 10, ty: 11, facing: "ne", anim: "spawn" },
  { area: "entrance", tx: 9, ty: 11, facing: "ne", anim: "spawn" },
  { area: "entrance", tx: 8, ty: 11, facing: "ne", anim: "spawn" },
  { area: "research", tx: 2, ty: 2, facing: "se", anim: "reading", role: "read" },
  { area: "engineering", tx: 7, ty: 1, facing: "ne", anim: "coding" },
  { area: "engineering", tx: 6, ty: 1, facing: "ne", anim: "coding" },
  { area: "engineering", tx: 9, ty: 1, facing: "ne", anim: "coding" },
  { area: "engineering", tx: 10, ty: 1, facing: "ne", anim: "coding" },
  { area: "engineering", tx: 10, ty: 3, facing: "se", anim: "coding" },
  { area: "conference", tx: 11, ty: 7, facing: "nw", anim: "planning" },
  { area: "conference", tx: 11, ty: 8, facing: "nw", anim: "planning" },
  { area: "conference", tx: 8, ty: 7, facing: "se", anim: "planning" },
  { area: "conference", tx: 8, ty: 8, facing: "se", anim: "planning" },
  { area: "lounge", tx: 2, ty: 9, facing: "sw", anim: "resting" },
  { area: "research", tx: 2, ty: 1, facing: "ne", anim: "researching", role: "look" },
  { area: "research", tx: 1, ty: 2, facing: "nw", anim: "researching", role: "look" },
];
