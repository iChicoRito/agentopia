import { Grid } from "./grid.ts";
import { TILE, toScreen, type Box, type Origin } from "./iso.ts";
import { C } from "./palette.ts";

/** A face texture: (u, v) in 0..1 across the face, v = 1 at the top. Returns a palette index. */
export type FaceTex = (u: number, v: number) => number;
/**
 * The three visible faces, plus the 1-texel border colour each face draws on its outer edge. The border is what makes
 * adjacent blocks read as separate blocks instead of one continuous surface.
 */
export type VoxelTex = {
  top: FaceTex;
  left: FaceTex;
  right: FaceTex;
  edge?: { top: number; left: number; right: number };
};

/**
 * Deterministic per-pixel hash, so every build writes the same bytes. `salt` separates textures of one block.
 * (Math.random would make the art non-regenerable and un-diffable.)
 */
export function noise(a: number, b: number, salt = 0): number {
  let h = (a * 374761393 + b * 668265263 + salt * 2654435761) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = (h * 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Fills one planar face by inverse-projecting each screen pixel, so the texture wraps the face exactly. */
function texturedFace(g: Grid, _o: Origin, quad: [number, number][], tex: FaceTex, toUV: (sx: number, sy: number) => [number, number] | null): void {
  const xs = quad.map((p) => p[0]);
  const ys = quad.map((p) => p[1]);
  for (let sy = Math.floor(Math.min(...ys)); sy <= Math.ceil(Math.max(...ys)); sy++)
    for (let sx = Math.floor(Math.min(...xs)); sx <= Math.ceil(Math.max(...xs)); sx++) {
      const uv = toUV(sx + 0.5, sy + 0.5);
      if (!uv) continue;
      const [u, v] = uv;
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      g.set(sx, sy, tex(u, v));
    }
}

/**
 * One solid voxel cube, textured on its three visible faces. Unlike `isoBox` (flat fills per face), each face is a
 * bitmap sampled per pixel — the Minecraft-block look. `z` is the block's base height in screen pixels.
 */
export function voxel(g: Grid, o: Origin, b: Box, tex: VoxelTex): void {
  const { x, y, z, w, d, h } = b;
  // Screen-space quad of a face, given its four world corners.
  const quad = (pts: [number, number, number][]) => pts.map(([wx, wy, wz]) => toScreen(o, wx, wy, wz));
  /** Wraps a texture in its face border, so neighbouring blocks stay distinct. */
  const bordered = (t: FaceTex, border: number | undefined): FaceTex => {
    if (border === undefined) return t;
    const e = 1 / TEXELS;
    return (u, v) => (u < e || u > 1 - e || v < e || v > 1 - e ? border : t(u, v));
  };

  // Right face (+x, drawn first: it is behind the left face at the front corner).
  texturedFace(
    g,
    o,
    quad([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]]),
    bordered(tex.right, tex.edge?.right),
    (sx, sy) => {
      const wy = w + x - (sx - o.ox);
      if (wy < y || wy > y + d) return null;
      const wz = o.oy + (x + w + wy) / 2 - sy;
      if (wz < z || wz > z + h) return null;
      return [(wy - y) / d, (wz - z) / h];
    },
  );

  // Left face (+y).
  texturedFace(
    g,
    o,
    quad([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]]),
    bordered(tex.left, tex.edge?.left),
    (sx, sy) => {
      const wx = sx - o.ox + y + d;
      if (wx < x || wx > x + w) return null;
      const wz = o.oy + (wx + y + d) / 2 - sy;
      if (wz < z || wz > z + h) return null;
      return [(wx - x) / w, (wz - z) / h];
    },
  );

  // Top face (+z), last so it covers the top edges of both sides.
  texturedFace(
    g,
    o,
    quad([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]]),
    bordered(tex.top, tex.edge?.top),
    (sx, sy) => {
      const sum = 2 * (sy - o.oy + z + h); // wx + wy
      const diff = sx - o.ox; // wx - wy
      const wx = (sum + diff) / 2;
      const wy = (sum - diff) / 2;
      if (wx < x || wx > x + w || wy < y || wy > y + d) return null;
      return [(wx - x) / w, (wy - y) / d];
    },
  );
}

// ---- Minecraft-style block textures, 16 x 16 texels, deterministic ----

const TEXELS = 16;
const cell = (t: number) => Math.min(TEXELS - 1, Math.max(0, Math.floor(t * TEXELS)));

/** Speckled fill: a base shade with a scatter of lighter and darker texels. */
function speckle(base: number, light: number, shadow: number, salt: number): FaceTex {
  return (u, v) => {
    const n = noise(cell(u), cell(v), salt) % 100;
    if (n < 14) return light;
    if (n < 26) return shadow;
    return base;
  };
}

/** Grass top: leaf green with darker clumps and a few bright blades. */
export const GRASS_TOP: FaceTex = speckle(C.leaf.base, C.leaf.light, C.leaf.shadow, 11);

/** Dirt: warm brown with grit. */
export const DIRT_SIDE: FaceTex = speckle(C.floorWood.base, C.floorWood.light, C.floorWood.shadow, 23);

/**
 * A grass block's side: dirt with a ragged green overhang at the top, exactly like the block it imitates.
 * The fringe depth varies per column so it reads as grass spilling over an edge.
 */
export const GRASS_SIDE: FaceTex = (u, v) => {
  const col = cell(u);
  const depth = 3 + (noise(col, 0, 41) % 3); // 3-5 texels of grass
  const rowFromTop = (1 - v) * TEXELS;
  if (rowFromTop < depth) {
    const n = noise(col, cell(v), 17) % 100;
    if (n < 18) return C.leaf.shadow;
    if (n < 30) return C.leaf.light;
    return C.leaf.base;
  }
  // A dirt lip just under the grass, then plain dirt.
  const n = noise(col, cell(v), 29) % 100;
  if (n < 12) return C.floorWood.light;
  if (n < 24) return C.floorWood.shadow;
  return C.floorWood.base;
};

/** A whole grass block: grass on top, grass overhanging dirt on the sides. */
export const GRASS_BLOCK: VoxelTex = {
  top: GRASS_TOP,
  left: GRASS_SIDE,
  right: GRASS_SIDE,
  edge: { top: C.leaf.shadow, left: C.leaf.outline, right: C.floorWood.outline },
};

/** A dirt block: dirt everywhere, used for what sits under the grass. */
export const DIRT_BLOCK: VoxelTex = {
  top: DIRT_SIDE,
  left: DIRT_SIDE,
  right: DIRT_SIDE,
  edge: { top: C.floorWood.shadow, left: C.floorWood.outline, right: C.floorWood.outline },
};

/** Convenience: a block whose footprint is one tile and whose height is one texel square, at (tx, ty, z). */
export function voxelBlock(g: Grid, o: Origin, tx: number, ty: number, z: number, tex: VoxelTex, size = TILE): void {
  voxel(g, o, { x: tx * size, y: ty * size, z, w: size, d: size, h: size }, tex);
}
