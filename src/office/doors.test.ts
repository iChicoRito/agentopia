import { describe, expect, it } from "vitest";
import { doorTiles, someoneAt } from "./doors";

describe("doors", () => {
  it("opens from the doorway's tile and the tile across its wall", () => {
    // A door in a wall on the tile's back edge opens for the tile behind it; one on the left edge for the tile to its left.
    expect(doorTiles(15, 9, "ne")).toEqual([[15, 9], [15, 8]]);
    expect(doorTiles(10, 17, "nw")).toEqual([[10, 17], [9, 17]]);
    expect(doorTiles(4, 4, "sw")).toEqual([[4, 4], [4, 5]]);
  });

  it("sees someone on a door's tiles, walking or standing, and nobody else", () => {
    const tiles = doorTiles(15, 9, "ne");
    expect(someoneAt(tiles, [{ x: 15.5, y: 9.5 }])).toBe(true); // standing in the doorway
    expect(someoneAt(tiles, [{ x: 15.2, y: 8.9 }])).toBe(true); // walking in from the room
    expect(someoneAt(tiles, [{ x: 16.5, y: 9.5 }, { x: 15.5, y: 10.5 }])).toBe(false); // beside it, and in front of it
    expect(someoneAt(tiles, [])).toBe(false);
  });
});
