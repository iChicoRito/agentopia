import { describe, expect, it } from "vitest";
import { depthOf, LAYER } from "./depth";
import { DEFAULT_MAP, DEFAULT_TSJ } from "./layout";

type Tsj = { tiles: { id: number; properties: { name: string; value: string | boolean }[] }[] };
const tsj = DEFAULT_TSJ as Tsj;
const propsOf = (gid: number) => {
  const tile = tsj.tiles.find((t) => t.id + 1 === gid)!;
  return Object.fromEntries(tile.properties.map((p) => [p.name, p.value]));
};
const names = new Set(tsj.tiles.map((t) => propsOf(t.id + 1).name));

/** A seat art that faces north-east or north-west has its backrest on the viewer's side of the sitter. */
const BACKREST_TOWARD_VIEWER = new Set(["ne", "nw"]);
const FACINGS = ["ne", "nw", "se", "sw"] as const;

/** Every interaction point that stands on a seat, with that seat. */
const seated = DEFAULT_MAP.interactions.flatMap((p) => {
  const seat = DEFAULT_MAP.seatAt(p.tx, p.ty);
  return seat ? [{ p, seat }] : [];
});
/** Depth of the mascot standing or sitting on an interaction point. */
const sitterDepth = (p: { tx: number; ty: number }) => depthOf({ x: p.tx + 0.5, y: p.ty + 0.5 }, LAYER.character);

describe("seated agents align with the seat they use", () => {
  it("a seat whose backrest faces the viewer has a front overlay, so the mascot is drawn into the chair, not over it", () => {
    // Characters draw above furniture (LAYER.character > LAYER.furniture). Only a tile's `front` part draws over a
    // seated agent. A north-east/north-west facing seat puts its backrest between the sitter and the viewer; without
    // that overlay the whole chair falls behind the mascot and it appears to float on top of the seat (prompt-14 bug).
    const missing = seated
      .filter(({ seat }) => BACKREST_TOWARD_VIEWER.has(String(propsOf(seat.gid).facing)))
      .filter(({ seat }) => !propsOf(seat.gid).front || !names.has(String(propsOf(seat.gid).front)))
      .map(({ p, seat }) => `${seat.tile} at ${p.tx},${p.ty} faces ${String(propsOf(seat.gid).facing)} with no front overlay`);
    expect(missing).toEqual([]);
  });

  it("each seat art faces the way its interaction point says", () => {
    const wrong = seated
      .filter(({ p, seat }) => String(propsOf(seat.gid).facing) !== p.facing)
      .map(({ p, seat }) => `${seat.tile} at ${p.tx},${p.ty} faces ${String(propsOf(seat.gid).facing)}, not ${p.facing}`);
    expect(wrong).toEqual([]);
  });

  it("a sitter draws above its seat and below its seat's front part", () => {
    // The same footprint-based order OfficeView gives a seated mascot: seat (furniture) < sitter < front.
    const aboveSeat = seated
      .filter(({ p, seat }) => !(depthOf(seat, LAYER.furniture) < sitterDepth(p)))
      .map(({ p, seat }) => `${seat.tile} at ${p.tx},${p.ty} draws at or above the sitter`);
    expect(aboveSeat).toEqual([]);
    const belowFront = seated
      .filter(({ p, seat }) => {
        const front = propsOf(seat.gid).front;
        return Boolean(front) && names.has(String(front)) && !(sitterDepth(p) < depthOf(seat, LAYER.front));
      })
      .map(({ p, seat }) => `${seat.tile} at ${p.tx},${p.ty} draws at or below its front part`);
    expect(belowFront).toEqual([]);
  });

  it("a 1x1 seat puts the sitter between seat and front for every facing", () => {
    // Facing does not enter the depth key; this pins the order for every seat art orientation (front art optional).
    const seat = { tx: 4, ty: 6, w: 1, h: 1 };
    const sitter = sitterDepth(seat);
    const wrong = FACINGS.map((facing) => ({
      facing,
      aboveSeat: depthOf(seat, LAYER.furniture) < sitter,
      belowFront: sitter < depthOf(seat, LAYER.front),
    })).filter((r) => !r.aboveSeat || !r.belowFront);
    expect(wrong).toEqual([]);
  });
});
