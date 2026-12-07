import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { officeTiles } from "./tiles.ts";

const baseline = new TextDecoder().decode(readFileSync(new URL("./tile-id-baseline.txt", import.meta.url))).trim().split(/\r?\n/);

describe("tile ids", () => {
  const tiles = officeTiles();

  it("keeps every baseline id and appends only new tiles after it", () => {
    expect(tiles.slice(0, baseline.length).map((t) => t.name)).toEqual(baseline);
    const extras = tiles.slice(baseline.length).map((t) => t.name);
    for (const name of extras) expect(baseline).not.toContain(name);
    expect(extras).toEqual(expect.arrayContaining(["mesh_office_chair_sw_front", "mesh_office_chair_se_front"]));
  });

  it("saved gids 742 and 743 still resolve to the mesh chairs", () => {
    expect(tiles[741].name).toBe("mesh_office_chair_se");
    expect(tiles[742].name).toBe("mesh_office_chair_ne");
  });
});
