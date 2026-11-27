import { officeTiles } from "./tools/pixel-art/tiles.ts";
const tiles = officeTiles();
console.log("count", tiles.length);
tiles.forEach((t, i) => console.log(i + 1, t.name, t.footprint.join("x"), JSON.stringify(t.props ?? {})));
