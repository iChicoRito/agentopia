import { describe, expect, it } from "vitest";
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

describe("seated agents align with the seat they use", () => {
  it("a seat whose backrest faces the viewer has a front overlay, so the mascot is drawn into the chair, not over it", () => {
    // Characters draw above furniture (LAYER.character > LAYER.furniture). Only a tile's `front` part draws over a
    // seated agent. A north-east/north-west facing seat puts its backrest between the sitter and the viewer; without
    // that overlay the whole chair falls behind the mascot and it appears to float on top of the seat (prompt-14 bug).
    const missing = DEFAULT_MAP.interactions
      .filter((p) => DEFAULT_MAP.seatAt(p.tx, p.ty))
      .map((p) => ({ p, seat: DEFAULT_MAP.seatAt(p.tx, p.ty)! }))
      .filter(({ seat }) => BACKREST_TOWARD_VIEWER.has(String(propsOf(seat.gid).facing)))
      .filter(({ seat }) => !propsOf(seat.gid).front || !names.has(String(propsOf(seat.gid).front)))
      .map(({ p, seat }) => `${seat.tile} at ${p.tx},${p.ty} faces ${String(propsOf(seat.gid).facing)} with no front overlay`);
    expect(missing).toEqual([]);
  });
});
