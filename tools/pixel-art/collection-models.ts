import { toScreen, type Origin } from "./iso.ts";
import type { Grid } from "./grid.ts";
import { C } from "./palette.ts";

export type Ink = keyof typeof C;
export type Part = {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  ink: Ink;
  round: boolean;
  back: boolean;
  arm?: "left" | "right";
};
export const box = (x: number, y: number, z: number, w: number, d: number, h: number, ink: Ink, back = false): Part => ({
  x,
  y,
  z,
  w,
  d,
  h,
  ink,
  back,
  round: false,
});
export const oval = (...args: Parameters<typeof box>): Part => ({ ...box(...args), round: true });
export const legs = (h: number, ink: Ink = "metal", w = 12, d = 12) =>
  [8 - w / 2, 6 + w / 2].flatMap((x) => [8 - d / 2, 6 + d / 2].map((y) => box(x, y, 0, 2, 2, h, ink)));
const post = (h: number) => [oval(2, 2, 0, 12, 12, 3, "device"), box(7, 7, 2, 2, 2, h - 2, "metal")];
const cushion = (ink: Ink) => oval(2, 2, 7, 12, 12, 4, ink);
const back = (ink: Ink, h = 12) => oval(2, 2, 8, 12, 3, h, ink, true);
const cart = (h = 11) => [...legs(h), box(1, 1, 3, 14, 14, 1, "metal"), box(1, 1, h, 14, 14, 2, "metal")];
const cabinet = (h: number, ink: Ink) => box(1, 3, 0, 14, 10, h, ink);
const vent = (z: number, n: number) => Array.from({ length: n }, (_, i) => box(4, 13, z + 2 * i, 8, 1, 1, "device"));
const shelves = (levels: number[], ink: Ink) => levels.map((z) => box(1, 2, z, 14, 12, 1, ink));
const pot = (z = 0) => [box(4, 4, z, 8, 8, 5, "pot"), box(3, 3, z + 5, 10, 10, 2, "pot")];

export const arm = (side: "left" | "right", part: Part): Part => ({ ...part, arm: side });

export const seats = {
  mesh_office_chair: [
    ...post(8),
    cushion("chair"),
    arm("left", box(2, 2, 8, 1, 2, 13, "device", true)),
    arm("right", box(13, 2, 8, 1, 2, 13, "device", true)),
    ...[11, 14, 17, 20].map((z) => box(3, 2, z, 10, 2, 1, "chair", true)),
  ],
  kneeling_chair: [
    box(2, 3, 0, 2, 11, 2, "floorWood"),
    box(12, 3, 0, 2, 11, 2, "floorWood"),
    box(3, 4, 1, 10, 3, 7, "deskWood"),
    oval(2, 1, 7, 12, 8, 4, "carpet"),
    box(4, 10, 1, 8, 2, 3, "deskWood"),
    oval(2, 9, 4, 12, 5, 3, "carpet"),
  ],
  saddle_stool: [...post(7), oval(3, 2, 7, 10, 8, 4, "pot"), oval(5, 7, 7, 6, 7, 4, "pot")],
  drafting_stool: [...post(9), oval(2, 2, 4, 12, 12, 1, "metal"), oval(2, 2, 9, 12, 12, 3, "device"), back("device", 8)],
  folding_chair: [
    ...legs(8, "metal", 10, 11),
    box(2, 3, 7, 12, 10, 2, "floorWood"),
    box(3, 2, 7, 1, 2, 10, "metal", true),
    box(12, 2, 7, 1, 2, 10, "metal", true),
    box(2, 2, 13, 12, 2, 4, "floorWood", true),
  ],
  wingback_chair: [
    ...legs(4, "floorWood"),
    box(1, 2, 4, 14, 12, 6, "pot"),
    back("pot", 17),
    oval(0, 1, 12, 4, 5, 11, "pot", true),
    oval(12, 1, 12, 4, 5, 11, "pot", true),
    arm("left", oval(0, 3, 8, 4, 10, 5, "pot")),
    arm("right", oval(12, 3, 8, 4, 10, 5, "pot")),
  ],
  tub_chair: [
    oval(2, 2, 0, 12, 12, 8, "fabric"),
    cushion("fabric"),
    back("fabric", 8),
    arm("left", oval(1, 3, 7, 3, 10, 7, "fabric")),
    arm("right", oval(12, 3, 7, 3, 10, 7, "fabric")),
  ],
  cantilever_chair: [
    box(2, 2, 0, 2, 12, 1, "metal"),
    box(12, 2, 0, 2, 12, 1, "metal"),
    box(2, 12, 0, 2, 2, 8, "metal"),
    box(12, 12, 0, 2, 2, 8, "metal"),
    cushion("device"),
    back("device", 10),
  ],
  rocking_chair: [
    ...legs(8, "deskWood"),
    ...[2, 12].flatMap((x) => [box(x, 2, 0, 2, 12, 2, "floorWood"), box(x, 0, 1, 2, 2, 2, "floorWood"), box(x, 14, 1, 2, 2, 2, "floorWood")]),
    box(2, 2, 7, 12, 11, 2, "deskWood"),
    ...[2, 5, 9, 12].map((x) => box(x, 2, 8, 2, 2, 13, "deskWood", true)),
    box(2, 2, 20, 12, 2, 2, "deskWood", true),
  ],
  molded_shell_chair: [...legs(8, "deskWood", 9, 9), cushion("paper"), back("paper", 10)],
};

// All seated characters rest at z=7. Keep the backrest height while fitting the legs and cushion.
const cushionTops: Record<keyof typeof seats, number> = {
  mesh_office_chair: 11,
  kneeling_chair: 11,
  saddle_stool: 11,
  drafting_stool: 12,
  folding_chair: 9,
  wingback_chair: 10,
  tub_chair: 11,
  cantilever_chair: 11,
  rocking_chair: 9,
  molded_shell_chair: 11,
};
for (const id of Object.keys(seats) as (keyof typeof seats)[]) {
  const top = cushionTops[id];
  const height = (z: number) => (z <= top ? (z * 7) / top : z - top + 7);
  seats[id] = seats[id].map((part) => ({ ...part, z: height(part.z), h: height(part.z + part.h) - height(part.z) }));
}
// Keep the tall wingback's backrest out of a seated sitter's face (see tools/pixel-art/tiles.test.ts).
const capBacks = (parts: Part[], cap: number) => parts.map((p) => (p.back ? { ...p, h: Math.max(0, Math.min(p.z + p.h, cap) - p.z) } : p));
seats.wingback_chair = capBacks(seats.wingback_chair, 18);

export const furniture = {
  standing_desk: [
    box(1, 2, 0, 3, 12, 2, "metal"),
    box(12, 2, 0, 3, 12, 2, "metal"),
    box(2, 6, 2, 2, 4, 16, "device"),
    box(12, 6, 2, 2, 4, 16, "device"),
    box(0, 1, 18, 16, 14, 2, "deskWood"),
    box(10, 13, 16, 4, 2, 2, "device"),
  ],
  drafting_supply_cart: [
    ...cart(),
    box(2, 3, 13, 5, 6, 4, "floorWood"),
    ...[3, 5, 7].map((x, i) => oval(x, 3, 14, 2, 3, 8 + i * 2, "paper")),
    box(9, 8, 13, 5, 4, 2, "spark"),
  ],
  round_cafe_table: [...post(12), oval(0, 0, 12, 16, 16, 3, "deskWood")],
  locker: [cabinet(26, "blueWall"), ...vent(20, 3), box(11, 13, 10, 1, 1, 4, "metal"), box(2, 13, 2, 12, 1, 1, "blueTile")],
  coat_cupboard: [
    cabinet(28, "floorWood"),
    box(8, 13, 2, 1, 1, 25, "deskWood"),
    box(6, 13, 12, 1, 1, 3, "metal"),
    box(10, 13, 12, 1, 1, 3, "metal"),
  ],
  mail_sorter: [
    box(1, 2, 0, 14, 1, 18, "floorWood"),
    ...shelves([0, 6, 12, 18], "deskWood"),
    ...[1, 8, 14].map((x) => box(x, 2, 0, 1, 12, 18, "floorWood")),
    box(2, 5, 7, 5, 8, 2, "paper"),
    box(9, 5, 1, 5, 8, 3, "cream"),
  ],
  glass_display_cabinet: [
    cabinet(5, "floorWood"),
    ...legs(23, "deskWood"),
    ...shelves([12, 23], "screen"),
    box(5, 7, 5, 4, 4, 4, "spark"),
    oval(7, 5, 13, 5, 5, 7, "pot"),
  ],
  printer_stand: [...cart(12), box(3, 4, 4, 10, 8, 3, "paper"), box(3, 5, 7, 9, 7, 1, "blueWall")],
  nesting_tables: [
    box(0, 1, 12, 12, 10, 2, "floorWood"),
    box(0, 1, 0, 2, 10, 12, "deskWood"),
    box(10, 1, 0, 2, 10, 12, "deskWood"),
    box(4, 7, 7, 11, 8, 2, "cream"),
    box(4, 7, 0, 2, 8, 7, "cream"),
    box(13, 7, 0, 2, 8, 7, "cream"),
  ],
  corner_shelving: [
    box(1, 1, 0, 1, 14, 23, "deskWood"),
    box(1, 1, 0, 14, 1, 23, "deskWood"),
    ...[1, 11, 22].flatMap((z) => [box(1, 1, z, 14, 5, 1, "floorWood"), box(1, 6, z, 6, 9, 1, "floorWood")]),
  ],
};

export const decor = {
  bonsai: [
    box(2, 5, 0, 12, 6, 2, "chair"),
    box(0, 3, 2, 16, 10, 3, "blueWall"),
    box(1, 4, 5, 14, 8, 1, "floorWood"),
    oval(2, 5, 5, 8, 5, 2, "carpet"),
    oval(6, 6, 5, 5, 4, 7, "floorWood"),
    oval(4, 6, 9, 6, 3, 5, "deskWood"),
    oval(4, 5, 12, 3, 4, 5, "floorWood"),
    oval(6, 6, 14, 6, 3, 4, "deskWood"),
    oval(1, 8, 10, 6, 3, 3, "floorWood"),
    ...[
      [0, 8, 12, 8, 5],
      [3, 2, 15, 7, 6],
      [8, 6, 18, 8, 6],
      [5, 5, 20, 7, 5],
    ].flatMap(([x, y, z, w, d]) => [
      oval(x, y, z, w, d, 4, "leaf"),
      oval(x + 1, y, z + 2, w - 3, d - 1, 3, "carpet"),
      oval(x + w - 4, y + 2, z + 1, 5, 4, 3, "leaf"),
    ]),
  ],
  cactus_planter: [
    ...pot(),
    box(4, 4, 7, 8, 8, 1, "floorWood"),
    box(4, 4, 3, 8, 8, 1, "cream"),
    oval(6, 5, 7, 6, 6, 18, "leaf"),
    oval(7, 5, 9, 2, 6, 14, "carpet"),
    oval(2, 7, 11, 7, 4, 4, "leaf"),
    oval(2, 7, 12, 4, 4, 8, "leaf"),
    oval(9, 4, 15, 6, 4, 4, "leaf"),
    oval(12, 4, 16, 3, 4, 7, "leaf"),
    ...[11, 15, 19].flatMap((z) => [box(10, 9, z, 1, 1, 1, "cream"), box(7, 5, z + 1, 1, 1, 1, "cream")]),
    oval(6, 6, 23, 5, 4, 3, "alert"),
    oval(8, 6, 25, 2, 2, 2, "spark"),
    oval(2, 7, 19, 3, 3, 2, "pot"),
    oval(4, 9, 8, 3, 2, 1, "cream"),
  ],
  floor_vase: [
    oval(5, 5, 0, 6, 6, 3, "chair"),
    oval(2, 2, 1, 12, 12, 16, "blueWall"),
    oval(1.7, 1.7, 6, 12.6, 12.6, 5, "chair"),
    ...Array.from({ length: 8 }, (_, i) => {
      const angle = (i * Math.PI) / 4;
      return oval(7 + 5.7 * Math.cos(angle), 7 + 5.7 * Math.sin(angle), 7, 2, 2, 2, "paper");
    }),
    oval(4, 4, 12, 8, 8, 7, "blueWall"),
    oval(5.5, 5.5, 16, 5, 5, 5, "chair"),
    oval(4.5, 4.5, 20, 7, 7, 2, "cream"),
    oval(6, 6, 21, 4, 4, 1, "device"),
    oval(4, 11.5, 10, 2, 2, 4, "paper"),
  ],
  fern_pedestal: [
    box(3, 3, 0, 10, 10, 2, "floorWood"),
    box(4, 4, 2, 8, 8, 2, "deskWood"),
    box(6, 6, 4, 4, 4, 8, "floorWood"),
    box(5, 5, 11, 6, 6, 2, "deskWood"),
    box(3, 3, 13, 10, 10, 2, "floorWood"),
    oval(4, 4, 15, 8, 8, 6, "pot"),
    oval(3, 3, 19, 10, 10, 3, "cream"),
    oval(4, 4, 21, 8, 8, 1, "floorWood"),
    ...Array.from({ length: 9 }, (_, i) => {
      const angle = i * 2.4,
        dx = Math.cos(angle),
        dy = Math.sin(angle);
      const reach = i % 2 ? 5 : 8;
      return [0, 1, 2, 3, 4, 5].flatMap((step) => {
        const t = step / 5,
          x = 8 + reach * t * dx,
          y = 8 + reach * t * dy;
        const z = 22 + Math.sin(t * 2.4) * (i % 2 ? 8 : 5) - t * t * 3;
        const spread = 1.6 * (1 - t);
        return [-1, 1].map((side) =>
          oval(x - 1 + side * dy * spread, y - 1 - side * dx * spread, z, 2.8, 2.8, 2, i % 3 === 0 ? "carpet" : "leaf"),
        );
      });
    }).flat(),
  ],
  freestanding_clock: [
    oval(2, 2, 0, 12, 12, 3, "device"),
    oval(4, 4, 2, 8, 8, 2, "floorWood"),
    box(6, 6, 3, 4, 4, 17, "floorWood"),
    box(6, 6, 6, 4, 4, 1, "spark"),
    box(5, 5, 18, 6, 6, 3, "deskWood"),
    oval(0, 4, 19, 16, 6, 17, "floorWood"),
    oval(1, 8, 20, 14, 3, 15, "spark"),
    oval(2, 9, 21, 12, 2, 13, "paper"),
    ...Array.from({ length: 12 }, (_, i) => {
      const angle = (i * Math.PI) / 6;
      return box(7.5 + 5 * Math.sin(angle), 10.5, 27 + 5.2 * Math.cos(angle), 1, 1, i % 3 === 0 ? 1.6 : 1, "floorWood");
    }),
    ...[0, 1, 2, 3].map((i) => box(8 + i * 0.7, 11, 27 + i, 1.3, 1, 1.5, "device")),
    ...[0, 1, 2].map((i) => box(8 - i, 11, 27 + i * 0.55, 1.5, 1, 1.3, "chair")),
    oval(7.5, 11, 26.5, 2, 2, 2, "pot"),
    oval(3, 3, 22, 10, 3, 11, "deskWood"),
    box(7, 2.8, 24, 2, 1, 5, "metal"),
    oval(6, 2, 26, 4, 2, 2, "floorWood"),
    oval(6, 6, 35, 4, 4, 3, "spark"),
  ],
  umbrella_stand: [
    oval(3, 3, 0, 10, 10, 12, "metal"),
    oval(4, 4, 11, 8, 8, 2, "device"),
    box(5, 6, 12, 2, 2, 10, "pot"),
    box(5, 6, 21, 4, 2, 2, "pot"),
    box(10, 8, 12, 2, 2, 13, "chair"),
  ],
  framed_print_easel: [
    ...legs(14, "deskWood", 10, 8),
    box(1, 6, 8, 14, 2, 17, "floorWood"),
    box(2, 8, 9, 12, 1, 15, "paper"),
    oval(4, 9, 15, 7, 1, 6, "blueWall"),
    box(5, 9, 11, 7, 1, 3, "fabric"),
  ],
  plinth_sculpture: [
    cabinet(10, "cream"),
    oval(3, 4, 10, 10, 8, 6, "metal"),
    oval(7, 5, 14, 6, 5, 8, "blueTile"),
    oval(3, 5, 20, 9, 5, 4, "metal"),
  ],
  flower_box: [
    box(0, 4, 0, 16, 8, 5, "deskWood"),
    ...[2, 6, 10, 13].flatMap((x, i) => [
      box(x, 7, 5, 1, 2, 4 + (i % 3), "leaf"),
      oval(x - 1, 6, 8 + (i % 3), 4, 4, 3, i % 2 ? "spark" : "alert"),
    ]),
  ],
  freestanding_banner: [
    ...post(26),
    box(2, 6, 25, 12, 2, 2, "metal"),
    box(2, 7, 7, 12, 1, 18, "fabric"),
    box(4, 8, 17, 8, 1, 2, "paper"),
    box(4, 8, 13, 5, 1, 1, "cream"),
  ],
};

export const equipment = {
  shredder: [
    cabinet(14, "device"),
    box(1, 2, 14, 14, 12, 3, "metal"),
    box(3, 7, 17, 10, 1, 1, "device"),
    box(4, 7, 18, 8, 1, 5, "paper"),
    box(4, 13, 4, 8, 1, 5, "blueTile"),
  ],
  projector_cart: [...cart(15), box(2, 4, 17, 12, 8, 4, "paper"), oval(9, 11, 17, 4, 3, 4, "screen"), box(2, 4, 5, 6, 6, 3, "device")],
  air_purifier: [
    oval(2, 2, 0, 12, 12, 21, "paper"),
    box(4, 5, 19, 8, 6, 2, "metal"),
    ...[5, 7, 9, 11].map((x) => box(x, 13, 6, 1, 1, 8, "blueTile")),
  ],
  bottle_rack_dispenser: [
    box(1, 3, 0, 8, 10, 17, "paper"),
    oval(1, 3, 16, 8, 9, 10, "screen"),
    box(3, 13, 8, 4, 1, 5, "device"),
    box(10, 3, 0, 5, 10, 2, "metal"),
    oval(10, 4, 2, 5, 7, 10, "screen"),
  ],
  floor_fan: [
    ...post(13),
    oval(1, 5, 11, 14, 5, 14, "device"),
    oval(2, 9, 12, 12, 2, 12, "metal"),
    oval(7, 10, 17, 5, 2, 3, "chair"),
    oval(4, 10, 14, 4, 2, 4, "chair"),
    oval(6, 10, 18, 3, 2, 5, "chair"),
  ],
  portable_heater: [
    ...legs(3, "device"),
    box(1, 4, 3, 14, 8, 12, "metal"),
    box(2, 12, 4, 12, 1, 10, "device"),
    ...[6, 9, 12].map((z) => box(3, 13, z, 10, 1, 1, "pot")),
    box(5, 6, 15, 6, 2, 2, "device"),
  ],
  printer_3d: [
    box(1, 1, 0, 14, 14, 4, "device"),
    ...legs(19, "chair"),
    box(1, 1, 19, 14, 14, 2, "device"),
    box(3, 7, 14, 10, 2, 2, "metal"),
    box(7, 7, 12, 3, 3, 3, "spark"),
    oval(5, 5, 4, 6, 6, 5, "fabric"),
  ],
  plotter: [
    ...legs(12, "metal"),
    box(0, 3, 12, 16, 9, 6, "device"),
    box(1, 4, 18, 14, 4, 2, "metal"),
    box(2, 11, 10, 12, 2, 5, "paper"),
    box(2, 12, 8, 12, 2, 2, "paper"),
  ],
  mini_fridge: [cabinet(17, "paper"), box(1, 13, 1, 14, 1, 15, "blueWall"), box(2, 14, 11, 2, 1, 4, "metal"), box(10, 14, 13, 2, 1, 2, "spark")],
  label_printer_trolley: [
    ...cart(10),
    box(3, 4, 12, 10, 8, 6, "device"),
    oval(4, 4, 16, 8, 6, 4, "blueWall"),
    box(5, 12, 13, 6, 2, 2, "paper"),
    box(4, 4, 4, 6, 6, 4, "cream"),
  ],
};

// Cast one orthographic ray through each pixel of each primitive. The nearest surface
// wins, including when turning a model places its controls behind the cabinet.
export function drawModel(g: Grid, o: Origin, parts: Part[]): void {
  const depth = new Map<number, number>();
  const turn = o.rotation?.turn ?? 0;
  const dx = [1, -1, -1, 1][turn],
    dy = [1, 1, -1, -1][turn];
  for (const p of parts) {
    const corners = [p.x, p.x + p.w].flatMap((x) => [p.y, p.y + p.d].flatMap((y) => [p.z, p.z + p.h].map((z) => toScreen(o, x, y, z))));
    const xs = corners.map((v) => v[0]),
      ys = corners.map((v) => v[1]);
    const xmax = Math.ceil(Math.max(...xs)),
      ymax = Math.ceil(Math.max(...ys));
    for (let y = Math.floor(Math.min(...ys)); y < ymax; y++)
      for (let x = Math.floor(Math.min(...xs)); x < xmax; x++) {
        const u = y + 0.5 - o.oy + (x + 0.5 - o.ox) / 2,
          v = y + 0.5 - o.oy - (x + 0.5 - o.ox) / 2;
        const a = [u, 16 - v, 16 - u, v][turn],
          b = [v, u, 16 - v, 16 - u][turn];
        const tx = ((dx > 0 ? p.x + p.w : p.x) - a) / dx,
          ty = ((dy > 0 ? p.y + p.d : p.y) - b) / dy;
        let z = Math.min(tx, ty, p.z + p.h);
        if (z <= Math.max(tx - p.w, ty - p.d, p.z)) continue;
        let side = z === p.z + p.h ? 0 : z === tx ? 1 : 2;
        if (p.round) {
          const sx = (2 * dx) / p.w,
            sy = (2 * dy) / p.d,
            sz = 2 / p.h;
          const ax = (2 * (a - p.x)) / p.w - 1,
            ay = (2 * (b - p.y)) / p.d - 1,
            az = -p.z * sz - 1;
          const A = sx * sx + sy * sy + sz * sz,
            B = ax * sx + ay * sy + az * sz;
          const disc = B * B - A * (ax * ax + ay * ay + az * az - 1);
          if (disc < 0) continue;
          z = (-B + Math.sqrt(disc)) / A;
          const nx = (ax + sx * z) * sx,
            ny = (ay + sy * z) * sy,
            nz = (az + sz * z) * sz;
          side = nz > nx && nz > ny ? 0 : nx > ny ? 1 : 2;
        }
        const i = y * g.width + x;
        if (z < (depth.get(i) ?? -Infinity)) continue;
        depth.set(i, z);
        const ramp = C[p.ink];
        const right = turn % 2 ? side === 2 : side === 1;
        g.set(x, y, side === 0 ? ramp.light : right ? ramp.shadow : ramp.base);
      }
  }
}
