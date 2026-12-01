import { describe, expect, it } from "vitest";
import { ASSETS, assetById } from "./catalog";
import { assetAt, cellsOnLine, check, ghostLayers, hopLift, hopsAt, HOP_MS, HOP_PX, insideOffice, isWallCell, landingSpots } from "./grid";
import type { CatalogAsset, Facing, PlacedAsset, SandboxOffice, WallPaint } from "./types";

const office = (assets: PlacedAsset[], width = 6, height = 5): SandboxOffice => ({
  name: "test",
  type: "blank",
  width,
  height,
  floor: Array(width * height).fill("floor_wood"),
  walls: Array<WallPaint | null>(width * height).fill(null),
  assets,
  nextUid: 100,
  rooms: [],
});

const find = (pred: (a: CatalogAsset) => boolean): CatalogAsset => {
  const hit = ASSETS.find(pred);
  if (!hit) throw new Error("the catalog has no asset this test needs");
  return hit;
};
const wide = (a: CatalogAsset) => a.views.sw?.w === 2 && a.views.sw?.h === 1;
const labelOf = (a: CatalogAsset) => assetById(a.id)?.label ?? a.id;

/** A 2×1 desk: the footprint that changes shape when it turns. */
const desk = ASSETS.find((a) => a.id === "workstation_oak" && wide(a)) ?? find((a) => a.layer === "object" && wide(a) && a.views.se?.w === 1);
/** A ground mat under a desk. */
const mat = ASSETS.find((a) => a.id === "mat" && a.layer === "ground") ?? find((a) => a.layer === "ground");
/** A one-tile object for the back wall. */
const shelf = ASSETS.find((a) => a.id === "bookshelf" && a.layer === "object") ?? find((a) => a.layer === "object" && a.views.sw?.w === 1);
/** A wall sign: the only layer that cares which wall it hangs on. */
const sign = find((a) => a.layer === "wall" && a.views.sw !== undefined && a.views.se !== undefined);
/** A 2×2 asset for the corner tests. */
const table = ASSETS.find((a) => a.id === "meeting_table") ?? find((a) => a.views.sw?.w === 2 && a.views.sw?.h === 2);

const uid = (a: CatalogAsset, tx: number, ty: number): PlacedAsset => ({ uid: 1, asset: a.id, facing: "sw", tx, ty });

describe("landingSpots", () => {
  it("puts the smoke at the footprint's left, front and right corners, each drifting outward", () => {
    // A 1×1 asset at the origin: its diamond's corners are 16 px to the sides and 16 px down at the front.
    expect(landingSpots(0, 0, 1, 1)).toEqual([
      { x: -16, y: 8, dx: -1 },
      { x: 0, y: 16, dx: 0 },
      { x: 16, y: 8, dx: 1 },
    ]);
    // A 2×1 desk at (2, 3): the front corner is (4, 4) in tiles.
    expect(landingSpots(2, 3, 2, 1)[1]).toEqual({ x: 0, y: 64, dx: 0 });
  });
});

describe("isWallCell", () => {
  it("is true on row 0 and column 0 only", () => {
    expect(isWallCell(0, 0)).toBe(true);
    expect(isWallCell(3, 0)).toBe(true);
    expect(isWallCell(0, 3)).toBe(true);
    expect(isWallCell(3, 3)).toBe(false);
  });
});

describe("cellsOnLine", () => {
  it("walks a straight run including both ends", () => {
    expect(cellsOnLine({ tx: 1, ty: 1 }, { tx: 5, ty: 1 })).toEqual([[1, 1], [2, 1], [3, 1], [4, 1], [5, 1]]);
    expect(cellsOnLine({ tx: 4, ty: 3 }, { tx: 4, ty: 0 })).toEqual([[4, 3], [4, 2], [4, 1], [4, 0]]);
  });

  it("is one cell for a drag that did not move", () => {
    expect(cellsOnLine({ tx: 2, ty: 2 }, { tx: 2, ty: 2 })).toEqual([[2, 2]]);
  });

  it("covers a diagonal with no gap", () => {
    expect(cellsOnLine({ tx: 0, ty: 0 }, { tx: 3, ty: 3 })).toEqual([[0, 0], [1, 1], [2, 2], [3, 3]]);
    // A step where one axis moves twice per other step still yields an unbroken path.
    const path = cellsOnLine({ tx: 0, ty: 0 }, { tx: 6, ty: 3 });
    expect(path[0]).toEqual([0, 0]);
    expect(path[path.length - 1]).toEqual([6, 3]);
    for (let i = 1; i < path.length; i++) expect(Math.abs(path[i][0] - path[i - 1][0])).toBeLessThanOrEqual(1);
  });
});

describe("insideOffice", () => {
  it("is false in the canvas margin", () => {
    const size = { width: 6, height: 5 };
    expect(insideOffice(size, 0, 0)).toBe(true);
    expect(insideOffice(size, 5, 4)).toBe(true);
    expect(insideOffice(size, -1, 2)).toBe(false);
    expect(insideOffice(size, 2, -1)).toBe(false);
    expect(insideOffice(size, 6, 2)).toBe(false);
    expect(insideOffice(size, 2, 5)).toBe(false);
  });
});

describe("ghostLayers", () => {
  it("draws a seat's front overlay over its own part", () => {
    // `META` (the tileset) is what knows a seat's backrest; the renderer passes it in, so a stand-in tests the rule.
    const parts = [{ gid: 10, dx: 0, dy: 0, w: 2, h: 1 }];
    const meta = (gid: number) => (gid === 10 ? { layer: "front" as const, front: 20 } : undefined);
    const layers = ghostLayers(parts, 3, 4, meta);
    expect(layers.map((l) => l.gid), "the part and its front").toEqual([10, 20]);
    const front = layers[1];
    expect(front.order).toBe(2);
    expect(front.tx, "the overlay sits on the part's cell").toBe(3);
    expect(front.ty).toBe(4);
    expect(layers[layers.length - 1].order, "a front overlay is painted last").toBe(2);
  });

  it("puts ground parts under furniture and keeps every part", () => {
    const parts = [
      { gid: 10, dx: 0, dy: 0, w: 2, h: 2 },
      { gid: 11, dx: 1, dy: 0, w: 1, h: 1 },
    ];
    const layers = ghostLayers(parts, 0, 0, (gid) => (gid === 10 ? { layer: "ground", front: null } : { layer: "front", front: null }));
    expect(layers.map((l) => l.gid), "every part is drawn").toEqual([10, 11]);
    expect(layers[0].order).toBe(0);
    expect(layers[1].tx, "each part keeps its own offset").toBe(1);
  });

  it("shows a real seat's part rather than dropping it", () => {
    const seat = find((a) => a.layer === "object" && a.views.sw !== undefined);
    const view = seat.views.sw!;
    // No fronts at all: the ghost must still draw each part exactly once.
    const layers = ghostLayers(view.parts, 0, 0, () => undefined);
    expect(layers).toHaveLength(view.parts.length);
  });
});

describe("hopLift", () => {
  it("lifts then lands, and is 0 once it has finished", () => {
    expect(hopLift(0)).toBe(0);
    expect(hopLift(HOP_MS / 2)).toBe(HOP_PX);
    expect(hopLift(HOP_MS)).toBe(0);
    expect(hopLift(HOP_MS * 3), "a finished hop never offsets its sprite").toBe(0);
  });

  it("never exceeds the lift, so two finished hops cannot leave an offset", () => {
    for (const t of [1, 30, 75, 120, 149, 150, 300]) expect(hopLift(t)).toBeLessThanOrEqual(HOP_PX);
    // Both ends of a hop are its base y: a map of hops can restore each uid on its own clock.
    expect([hopLift(0), hopLift(HOP_MS)]).toEqual([0, 0]);
  });
});

describe("hopsAt", () => {
  it("runs overlapping hops side by side, then lands each on its own clock", () => {
    // Two assets landed 40 ms apart: the old single-uid field lost the first one's restore.
    const starts = new Map([[1, 1000], [2, 1040]]);
    const mid = hopsAt(starts, 1100);
    expect([...mid.lift.keys()], "both are still hopping").toEqual([1, 2]);
    expect(mid.lift.get(1)).toBe(hopLift(100));
    expect(mid.lift.get(2)).toBe(hopLift(60));
    expect(mid.landed).toEqual([]);

    // The first lands first; the second is still up, so the renderer keeps drawing it.
    const after = hopsAt(starts, 1160);
    expect(after.landed, "uid 1 has finished").toEqual([1]);
    expect([...after.lift.keys()]).toEqual([2]);

    // Both down a moment later: nothing is left to draw.
    const done = hopsAt(starts, 1200);
    expect(done.landed).toEqual([1, 2]);
    expect(done.lift.size).toBe(0);
  });

  it("restores the base y exactly once a hop lands", () => {
    // A landed hop must report no lift at all, so the sprite is written back to its resting place.
    const starts = new Map([[7, 0]]);
    const landed = hopsAt(starts, HOP_MS);
    expect(landed.lift.has(7), "a landed sprite is not offset").toBe(false);
    expect(landed.landed).toEqual([7]);
  });
});

describe("assetAt", () => {
  it("covers the whole footprint of a wide asset", () => {
    const o = office([uid(desk, 2, 1)]);
    expect(assetAt(o, 2, 1)?.uid).toBe(1);
    expect(assetAt(o, 3, 1)?.uid).toBe(1);
    expect(assetAt(o, 4, 1)).toBeUndefined();
  });

  it("prefers an object over the wall and the ground on one cell", () => {
    const o = office([
      { ...uid(desk, 2, 1), uid: 1 },
      { ...uid(sign, 2, 1), uid: 2, facing: "sw" },
      { ...uid(mat, 2, 1), uid: 3, facing: "sw" },
    ]);
    expect(assetAt(o, 2, 1)?.uid).toBe(1);
  });
});

describe("check bounds", () => {
  it("rejects a 2×1 desk at the right edge", () => {
    const o = office([]);
    const out = check(o, desk.id, "sw", 5, 1);
    expect(out.ok).toBe(false);
    expect(out.reason).toBe("Outside the office");
    expect(out.cells).toEqual([[5, 1]]);
  });

  it("accepts the same desk one cell in", () => {
    const res = check(office([]), desk.id, "sw", 4, 1);
    expect(res.ok).toBe(true);
    expect(res.cells).toEqual([[4, 1], [5, 1]]);
  });

  it("rejects a footprint that hangs off the top or left, with no cells", () => {
    const res = check(office([]), desk.id, "sw", -1, 1);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("Outside the office");
    expect(res.cells).toEqual([[0, 1]]);
  });
});

describe("check layers", () => {
  it("lets a mat sit under a desk", () => {
    const o = office([uid(desk, 1, 1)]);
    const res = check(o, mat.id, "sw", 1, 1);
    expect(res.ok).toBe(true);
    expect(res.reason).toBeNull();
  });

  it("rejects two desks on one cell and names the one already there", () => {
    const o = office([uid(desk, 1, 1)]);
    const res = check(o, desk.id, "sw", 1, 1);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("Overlaps " + labelOf(desk));
  });

  it("lets a sign sit beside a bookshelf on a wall cell", () => {
    const o = office([{ ...uid(shelf, 0, 0), facing: "sw" }]);
    const res = check(o, sign.id, "sw", 0, 0);
    expect(res.ok).toBe(true);
  });

  // One asset per cell in each layer: a cell may hold one object, one mat and one sign, no more.
  it("rejects a second mat under a desk, naming the mat already there", () => {
    const o = office([{ ...uid(mat, 1, 1), uid: 1 }, { ...uid(desk, 1, 1), uid: 2 }]);
    const res = check(o, mat.id, "sw", 1, 1);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("Overlaps " + labelOf(mat));
  });

  it("rejects a second sign on a wall cell that already holds a bookshelf and a sign", () => {
    const o = office([
      { ...uid(shelf, 0, 0), facing: "sw", uid: 1 },
      { ...uid(sign, 0, 0), facing: "sw", uid: 2 },
    ]);
    const res = check(o, sign.id, "sw", 0, 0);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("Overlaps " + labelOf(sign));
  });

  it("lets a desk go onto a mat's cell: different layers", () => {
    const o = office([{ ...uid(mat, 1, 1), uid: 1 }]);
    expect(check(o, desk.id, "sw", 1, 1).ok).toBe(true);
  });
});

describe("check sign sides", () => {
  it("hangs a sw sign on row 0", () => {
    expect(check(office([]), sign.id, "sw", 3, 0).ok).toBe(true);
  });

  it("refuses a sw sign on column 0", () => {
    const res = check(office([]), sign.id, "sw", 0, 3);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("Signs hang on the back wall");
  });

  it("hangs an se sign on column 0", () => {
    expect(check(office([]), sign.id, "se", 0, 3).ok).toBe(true);
  });

  it("refuses an se sign on row 0", () => {
    const res = check(office([]), sign.id, "se", 3, 0);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("Signs hang on the back wall");
  });

  it("hangs either sign on the corner", () => {
    expect(check(office([]), sign.id, "sw", 0, 0).ok).toBe(true);
    expect(check(office([]), sign.id, "se", 0, 0).ok).toBe(true);
  });
});

describe("check ignoreUid", () => {
  it("skips the asset's own cells", () => {
    const o = office([uid(desk, 1, 1)]);
    expect(check(o, desk.id, "sw", 1, 1, 1).ok).toBe(true);
  });

  it("still sees other assets", () => {
    const o = office([{ ...uid(desk, 1, 1), uid: 1 }, { ...uid(desk, 3, 1), uid: 2 }]);
    const res = check(o, desk.id, "sw", 3, 1, 1);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("Overlaps " + labelOf(desk));
  });
});

describe("check turning", () => {
  it("fits a 2-wide slot at sw and not at se", () => {
    const o = office([]);
    expect(check(o, desk.id, "sw", 4, 4).ok).toBe(true);
    const turned = check(o, desk.id, "se", 4, 4);
    expect(turned.ok).toBe(false);
    expect(turned.reason).toBe("Outside the office");
  });
});

describe("check 2×2 at the edges", () => {
  it("fits against the right and bottom edges and not past them", () => {
    const o = office([]);
    expect(check(o, table.id, "sw", 4, 3).ok).toBe(true);
    expect(check(o, table.id, "sw", 5, 3).ok).toBe(false);
    expect(check(o, table.id, "sw", 4, 4).ok).toBe(false);
  });

  it("sits on the corner", () => {
    const res = check(office([]), table.id, "sw", 0, 0);
    expect(res.ok).toBe(true);
    expect(res.cells).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]]);
  });
});

describe("check unknown assets", () => {
  it("reports an id the catalog does not have", () => {
    const res = check(office([]), "not_an_asset", "sw", 1, 1);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("Unknown asset");
    expect(res.cells).toEqual([]);
  });
});

/** One physical wall of each kind the Walls tab offers: partition, corner, low door, full-height door, low front wall. */
const WALL_PIECES = ["half_wall_research", "half_wall_corner_research", "room_door_research", "wall_door_glazed_brick", "front_wall_cream"]
  .map((id) => assetById(id))
  .filter((a): a is CatalogAsset => a !== undefined);
const FACINGS = ["sw", "se", "ne", "nw"] as const;
/** One of each kind of thing the panel places: a seat, a 2×1 desk, a plant, a shelf and a 2×2 table. */
const OBJECTS = ["chair", "workstation_oak", "plant", "bookshelf", "meeting_table"].map((id) => assetById(id)!);

/** An office 10×10, large enough that a 2×2 asset on any neighbour cell stays inside. */
const bigOffice = (assets: PlacedAsset[]) => office(assets, 10, 10);
const fitsAt = (asset: CatalogAsset, facing: Facing, tx: number, ty: number): boolean => {
  const view = asset.views[facing]!;
  return tx >= 0 && ty >= 0 && tx + view.w <= 10 && ty + view.h <= 10;
};

describe("check physical walls share their tile with furniture", () => {
  // A physical wall stands on a tile edge, not across the tile: furniture in front of it may share its cell
  // (user decision, prompt-16 task 5). The wall still collides with other wall pieces.
  it("lets every kind of asset stand on a wall's own tile and on each neighbour, for every wall facing", () => {
    const failures: string[] = [];
    for (const wall of WALL_PIECES) {
      for (const wf of FACINGS) {
        if (!wall.views[wf]) continue;
        for (const [wx, wy] of [[4, 4], [0, 4], [4, 0], [0, 0]] as const) {
          const o = bigOffice([{ uid: 1, asset: wall.id, facing: wf, tx: wx, ty: wy }]);
          for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            for (const obj of OBJECTS) {
              for (const of2 of FACINGS) {
                if (!obj.views[of2]) continue;
                const tx = wx + ox;
                const ty = wy + oy;
                if (!fitsAt(obj, of2, tx, ty)) continue;
                const res = check(o, obj.id, of2, tx, ty);
                if (!res.ok) failures.push(`${wall.id}@${wf} at ${wx},${wy}: ${obj.id}@${of2} at ${tx},${ty}: ${res.reason}`);
              }
            }
          }
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("still refuses a second wall piece on a wall's tile", () => {
    const o = bigOffice([{ uid: 1, asset: "half_wall_research", facing: "sw", tx: 4, ty: 4 }]);
    for (const id of ["half_wall_conference", "half_wall_corner_research", "room_door_research", "wall_door_glazed_brick", "front_wall_cream"]) {
      const res = check(o, id, "se", 4, 4);
      expect(res.ok, id).toBe(false);
      expect(res.reason).toBe("Overlaps " + labelOf(assetById("half_wall_research")!));
    }
  });

  it("lets a wall and furniture share one tile whichever goes down first", () => {
    const withWall = bigOffice([{ uid: 1, asset: "half_wall_research", facing: "se", tx: 3, ty: 3 }]);
    expect(check(withWall, "chair", "nw", 3, 3).ok).toBe(true);
    const withChair = bigOffice([{ uid: 1, asset: "chair", facing: "nw", tx: 3, ty: 3 }]);
    expect(check(withChair, "half_wall_research", "se", 3, 3).ok).toBe(true);
  });

  it("keeps two solid objects apart, even on a wall's tile", () => {
    const o = bigOffice([
      { uid: 1, asset: "half_wall_research", facing: "sw", tx: 3, ty: 3 },
      { uid: 2, asset: "chair", facing: "sw", tx: 3, ty: 3 },
    ]);
    const res = check(o, "plant", "sw", 3, 3);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("Overlaps " + labelOf(assetById("chair")!));
  });

  it("leaves the painted back wall out of the collision: neither blocking nor holding a cell", () => {
    const o = bigOffice([]);
    o.walls[0] = { theme: "research", window: false };
    expect(check(o, "chair", "sw", 0, 0).ok).toBe(true);
    expect(check(o, "half_wall_research", "sw", 0, 0).ok).toBe(true);
  });

  it("reports the whole footprint as the preview for a wall sharing a tile", () => {
    const o = bigOffice([{ uid: 1, asset: "half_wall_research", facing: "sw", tx: 3, ty: 3 }]);
    const res = check(o, "workstation_oak", "sw", 3, 3);
    expect(res.ok).toBe(true);
    expect(res.cells).toEqual([[3, 3], [4, 3]]);
  });
});
