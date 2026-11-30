import { box, legs, oval, type Ink, type Part } from "./collection-models.ts";

const pull = (x: number, y: number, z: number, width = 4) => box(x, y, z, width, 1.25, 1, "metal");
const slab = (height: number, ink: Ink = "deskWood") => box(1, 1, height, 14, 14, 2, ink);
const shelf = (z: number, ink: Ink = "floorWood") => box(1, 2, z, 14, 11, 1.5, ink);

export const expansionFurniture = {
  rolltop_desk: [
    ...legs(10, "floorWood"), slab(10), box(1, 1, 12, 2, 12, 9, "floorWood"),
    box(13, 1, 12, 2, 12, 9, "floorWood"), box(2, 1, 12, 12, 3, 11, "floorWood"),
    box(2, 3, 21, 12, 7, 2, "deskWood"),
    ...[0, 1, 2, 3].map((i) => box(3, 7 + i, 20 - i * 2, 10, 2, 2, i % 2 ? "floorWood" : "deskWood")),
    pull(6, 11, 14),
  ],
  writing_bureau: [
    ...legs(3, "deskWood"), box(2, 2, 3, 12, 11, 16, "floorWood"),
    ...[4, 8, 12].flatMap((z) => [box(2.5, 12.5, z, 11, 1.25, 3, "deskWood"), pull(6, 13.5, z + 1)]),
    box(2, 1.5, 18, 12, 8, 4, "deskWood"), box(2, 8, 17, 12, 6, 2, "deskWood"),
    box(4, 10, 19, 6, 3, 0.75, "paper"),
  ],
  corner_worktable: [
    box(1, 2, 0, 2, 2, 13, "device"), box(13, 2, 0, 2, 2, 13, "device"),
    box(1, 13, 0, 2, 2, 13, "device"), box(7, 7, 0, 2, 2, 13, "device"),
    box(0.5, 1, 12, 15, 6, 2, "blueWall"), box(0.5, 7, 12, 7, 8.5, 2, "blueWall"),
    box(1, 1, 14, 14, 1.5, 1, "metal"),
  ],
  compact_workbench: [
    ...legs(11, "device"), box(2, 7, 3, 12, 2, 2, "metal"), slab(11, "floorWood"),
    box(1, 11, 13, 5, 3, 2, "device"), box(1, 12, 15, 2, 3, 2, "metal"),
    box(4, 12, 15, 2, 3, 2, "metal"), pull(2, 14, 13, 3),
    box(10, 3, 13, 3, 4, 1, "paper"),
  ],
  potting_bench: [
    ...legs(10, "floorWood"), shelf(3), slab(10),
    box(1, 1, 12, 14, 2, 6, "deskWood"), box(1, 2, 12, 2, 10, 2, "floorWood"),
    oval(9, 4, 12, 4, 4, 4, "pot"), oval(9, 4, 15, 4, 4, 1, "cream"),
    box(3, 10, 12, 4, 5, 1, "carpet"),
  ],
  console_table: [
    box(1, 4, 0, 2, 2, 14, "floorWood"), box(13, 4, 0, 2, 2, 14, "floorWood"),
    box(1, 10, 0, 2, 2, 14, "floorWood"), box(13, 10, 0, 2, 2, 14, "floorWood"),
    box(0, 3, 13, 16, 10, 2, "deskWood"), box(1, 4, 4, 14, 8, 1, "floorWood"),
    box(4, 10, 10, 8, 2, 3, "deskWood"), pull(6, 12, 11),
  ],
  drop_leaf_table: [
    ...legs(13, "floorWood", 9, 11), box(3, 1, 12, 10, 14, 2, "deskWood"),
    box(0.5, 1, 12, 2.5, 14, 2, "deskWood"), box(13, 1, 3, 2, 14, 9, "floorWood"),
    box(12, 3, 12, 1.5, 3, 1, "metal"), box(12, 10, 12, 1.5, 3, 1, "metal"),
  ],
  pedestal_side_table: [
    oval(2, 4, 0, 12, 8, 2, "chair"), oval(5, 6, 1, 6, 4, 10, "metal"),
    oval(3, 4, 10, 10, 8, 2, "chair"), oval(0.5, 2, 11, 15, 12, 2, "paper"),
    oval(1.5, 3, 12, 13, 10, 1.5, "cream"),
  ],
  display_pedestal: [
    box(1, 1, 0, 14, 14, 2, "blueTile"), box(3, 3, 2, 10, 10, 15, "paper"),
    box(2, 2, 15, 12, 12, 2, "metal"), box(1.5, 1.5, 17, 13, 13, 2, "paper"),
    box(4, 13, 10, 8, 1, 3, "blueTile"),
  ],
  wash_station: [
    ...legs(11, "device"), box(1, 1, 10, 14, 14, 1.5, "metal"),
    box(1, 1, 11, 14, 3, 3, "metal"), box(1, 12, 11, 14, 3, 3, "metal"),
    box(1, 4, 11, 3, 8, 3, "metal"), box(12, 4, 11, 3, 8, 3, "metal"),
    box(5, 4, 11.5, 6, 7, 0.75, "blueTile"),
    box(7, 2, 14, 2, 2, 6, "device"), box(7, 2, 19, 2, 5, 1.5, "metal"),
    box(7, 6, 17, 2, 1.5, 3, "metal"),
  ],
  blueprint_tube_rack: [
    box(1, 2, 0, 14, 12, 3, "chair"), box(1, 2, 2, 2, 12, 16, "floorWood"), box(13, 2, 2, 2, 12, 16, "floorWood"),
    box(2, 12, 10, 12, 2, 2, "deskWood"),
    ...([["paper", 18], ["blueWall", 15], ["cream", 22], ["metal", 17]] as const).map(([ink, h], i) =>
      oval(3.5 + i % 2 * 5, 4 + Math.floor(i / 2) * 4, 2, 4, 4, h, ink)),
  ],
  tambour_cabinet: [
    box(2, 3, 0, 12, 10, 18, "floorWood"), box(1, 2, 17, 14, 12, 2, "deskWood"),
    box(3, 12.7, 3, 10, 1, 12, "device"),
    ...[4, 7, 10, 13].map((z) => box(3.5, 13.4, z, 9, 0.8, 1.5, "deskWood")),
    pull(6, 14, 4),
  ],
  key_cabinet: [
    box(2, 3, 0, 12, 9, 3, "device"), box(3, 4, 3, 10, 7, 21, "metal"),
    box(4, 9.5, 8, 8, 2, 13, "chair"), box(2, 3, 23, 12, 9, 2, "device"),
    ...[5.5, 9.5].flatMap((x, i) => [oval(x, 10.5, 16, 2.5, 1.5, 2.5, i ? "spark" : "metal"), box(x + 0.5, 11, 12, 1.5, 1, 5, "metal")]),
    pull(6, 11, 5),
  ],
  pigeonhole_shelf: [
    box(1, 2, 0, 14, 2, 25, "floorWood"), box(1, 3, 0, 1.5, 10, 25, "deskWood"),
    box(13.5, 3, 0, 1.5, 10, 25, "deskWood"), box(7.3, 3, 0, 1.4, 10, 25, "floorWood"),
    ...[2, 9, 16, 23.5].map((z) => shelf(z)),
    box(3, 5, 10.5, 3.5, 6, 2, "paper"), box(9, 5, 17.5, 4, 6, 3, "blueWall"),
  ],
  ladder_bookcase: [
    box(1, 10, 0, 2, 4, 8, "floorWood"), box(13, 10, 0, 2, 4, 8, "floorWood"),
    ...[1, 13].flatMap((x) => [box(x, 6, 7, 2, 5, 9, "deskWood"), box(x, 2, 15, 2, 5, 9, "deskWood")]),
    box(1, 4, 5, 14, 10, 1.5, "deskWood"), box(1, 3, 12, 14, 8, 1.5, "deskWood"), box(1, 2, 20, 14, 6, 1.5, "deskWood"),
    box(3, 6, 6.5, 3, 6, 6, "chair"), box(6, 5, 6.5, 2, 6, 5, "pot"), box(10, 4, 13.5, 3, 4, 3, "paper"),
  ],
  cable_cubby: [
    box(1, 3, 0, 14, 10, 2, "metal"), box(1, 3, 2, 14, 2, 12, "device"),
    box(1, 3, 2, 2, 10, 12, "device"), box(13, 3, 2, 2, 10, 12, "device"),
    box(7, 4, 2, 2, 9, 12, "metal"), box(1, 3, 14, 14, 10, 2, "metal"),
    oval(3, 7, 2, 4, 5, 2, "screen"), oval(9, 8, 2, 4, 4, 2, "paper"),
    box(3, 12, 10, 3, 1.5, 0.8, "spark"),
  ],
  library_return_bin: [
    box(2, 3, 0, 12, 11, 16, "carpet"), box(1, 2, 16, 14, 13, 3, "floorWood"),
    box(2, 3, 19, 12, 9, 3, "deskWood"), box(3, 13.5, 12, 10, 1.5, 3, "device"),
    box(3, 14, 11, 10, 1.25, 0.8, "metal"), box(6, 13.5, 5, 4, 1.5, 2, "paper"),
  ],
  open_coat_rack: [
    box(3, 3, 0, 10, 10, 2, "device"), box(7, 7, 1, 2, 2, 25, "floorWood"),
    box(2, 7, 19, 12, 2, 1.5, "deskWood"), box(7, 3, 23, 2, 10, 1.5, "deskWood"),
    ...[2, 12].map((x) => box(x, 7, 19, 2, 2, 5, "metal")),
    box(4, 9, 13, 3, 1, 7, "fabric"),
  ],
  magazine_rack: [
    box(1, 3, 0, 14, 11, 2, "deskWood"), box(1, 3, 1, 2, 10, 10, "floorWood"), box(13, 3, 1, 2, 10, 10, "floorWood"),
    box(2, 3, 1, 12, 2, 14, "deskWood"), box(2, 12, 3, 12, 2, 3, "metal"),
    box(3, 5, 4, 5, 2, 10, "paper"), box(8, 7, 4, 4, 2, 8, "pot"), box(5, 10, 4, 4, 1.5, 6, "blueWall"),
  ],
  folding_divider: [
    box(1, 3, 0, 2, 10, 2, "floorWood"), box(13, 4, 0, 2, 10, 2, "floorWood"),
    box(1, 3, 1, 5, 2, 29, "deskWood"), box(5, 3, 1, 2, 6, 29, "floorWood"), box(6, 8, 1, 8, 2, 29, "deskWood"),
    box(2, 3, 5, 3, 2.5, 21, "paper"), box(5, 5, 5, 2.5, 3, 21, "cream"), box(7, 8, 5, 6, 2.5, 21, "paper"),
    box(5, 9, 6, 1.5, 2, 2, "metal"), box(5, 9, 22, 1.5, 2, 2, "metal"),
  ],
  tool_pegboard_stand: [
    ...legs(11, "device"), slab(10, "floorWood"), box(1, 2, 12, 14, 2, 17, "deskWood"),
    ...[16, 21, 26].flatMap((z) => [3, 7, 11].map((x) => box(x, 4, z, 1, 0.8, 1, "floorWood"))),
    box(3, 4, 17, 1.5, 1.5, 8, "metal"), box(2, 4, 24, 4, 1.5, 2, "metal"),
    box(10, 4, 18, 2, 1.5, 6, "pot"),
  ],
  bistro_counter: [
    box(1, 2, 0, 14, 12, 2, "floorWood"), box(2, 3, 2, 12, 10, 14, "fabric"),
    box(0.5, 1.5, 16, 15, 13, 2, "deskWood"),
    ...[4, 7, 10].map((x) => box(x, 13, 3, 1, 1, 11, "floorWood")),
    box(2, 13, 4, 12, 2, 1, "metal"),
  ],
  mobile_drawer_unit: [
    ...legs(2, "device"), box(2, 2, 2, 12, 11, 13, "blueWall"), box(1, 1, 15, 14, 13, 1.5, "paper"),
    ...[3, 7, 11].flatMap((z) => [box(3, 12.7, z, 10, 1, 2.5, "blueTile"), pull(5, 13.5, z + 1, 6)]),
  ],
  pedal_recycle_station: [
    box(1, 3, 0, 14, 11, 2, "device"), box(1, 3, 2, 7, 10, 13, "blueWall"), box(8, 3, 2, 7, 10, 13, "carpet"),
    box(1, 2.5, 14, 7, 11, 2, "chair"), box(8, 2.5, 14, 7, 11, 2, "fabric"),
    box(3, 6, 15, 3, 3, 1.5, "device"), box(10, 6, 15, 3, 3, 1.5, "device"),
    pull(3, 13.5, 1), pull(10, 13.5, 1), box(3, 13, 9, 3, 1, 3, "paper"),
  ],
  step_ladder: [
    ...[2, 12].flatMap((x) => [
      box(x, 2, 0, 2, 3, 8, "metal"), box(x, 11, 0, 2, 3, 8, "device"),
      box(x, 4, 7, 2, 3, 7, "metal"), box(x, 9, 7, 2, 3, 7, "device"), box(x, 6, 13, 2, 4, 8, "metal"),
    ]),
    box(2, 2, 4, 12, 4, 1.5, "metal"), box(2, 4, 10, 12, 4, 1.5, "metal"), box(1, 5, 20, 14, 6, 2, "spark"),
  ],
} satisfies Record<string, Part[]>;
