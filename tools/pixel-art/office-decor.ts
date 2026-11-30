import { box, legs, oval, type Ink, type Part } from "./collection-models.ts";

const planter = (z = 0, ink: Ink = "pot") => [
  oval(4, 4, z, 8, 8, 6, ink), oval(3, 3, z + 4, 10, 10, 3, ink),
  oval(4, 4, z + 5, 8, 8, 2, "floorWood"),
];
const plinth = (height = 10, ink: Ink = "paper") => [
  box(3, 3, 0, 10, 10, height - 2, ink), box(2, 2, height - 2, 12, 12, 2, ink),
];

export const expansionDecor = {
  monstera_planter: [
    ...planter(0, "paper"), box(7, 7, 6, 2, 2, 15, "leaf"),
    box(4, 7, 12, 4, 1.5, 2, "leaf"), box(8, 5, 17, 4, 1.5, 2, "leaf"),
    oval(0, 6, 10, 8, 7, 4, "leaf"), oval(0.5, 9, 11, 5, 5, 3, "leaf"),
    oval(8, 2, 16, 8, 7, 4, "leaf"), oval(11, 0.5, 17, 5, 5, 3, "leaf"),
    oval(3, 3, 20, 9, 6, 4, "leaf"),
  ],
  snake_plant: [
    ...planter(0, "chair"),
    box(5, 5, 6, 2, 3, 17, "leaf"), box(8, 7, 6, 2, 2, 20, "leaf"),
    box(10, 9, 6, 2, 2, 13, "leaf"), box(6, 11, 6, 2, 2, 11, "leaf"),
    box(5, 5, 21, 1, 2, 4, "carpet"), box(8, 7, 24, 1, 2, 4, "carpet"), box(11, 9, 14, 1, 2, 5, "carpet"),
  ],
  orchid_stand: [
    ...plinth(9, "chair"), ...planter(9, "paper"),
    box(7, 7, 15, 1.5, 1.5, 13, "leaf"), box(8, 7, 25, 4, 1.5, 2, "leaf"),
    oval(3, 6, 15, 6, 4, 2, "leaf"), oval(8, 7, 15, 5, 4, 2, "leaf"),
    oval(8, 5, 25, 6, 4, 4, "paper"), oval(10, 7, 23, 5, 4, 4, "paper"),
    oval(10, 8, 25, 2, 2, 2, "pot"), oval(12, 9, 23.5, 2, 1.5, 2, "pot"),
  ],
  herb_trough: [
    ...legs(6, "floorWood"), box(1, 3, 6, 14, 10, 4, "floorWood"), box(2, 4, 9, 12, 8, 1.5, "deskWood"),
    oval(2, 5, 10, 4, 6, 6, "leaf"), oval(6, 6, 10, 4, 4, 8, "carpet"), oval(10, 5, 10, 4, 6, 4, "leaf"),
    box(11, 5, 12, 1.5, 1.5, 5, "paper"), box(10, 5, 16, 4, 1.5, 2, "paper"),
  ],
  moss_terrarium: [
    ...plinth(8, "floorWood"), oval(1.5, 1.5, 7, 13, 13, 3, "blueTile"),
    oval(2.5, 2.5, 9, 11, 11, 3, "fabric"),
    oval(3, 5, 11, 7, 7, 5, "leaf"), oval(8, 8, 11, 5, 5, 3.5, "carpet"),
    oval(4, 6, 13, 4, 4, 3, "leaf"),
    ...[[2.5, 2.5], [12.5, 2.5], [2.5, 12.5], [12.5, 12.5]].map(([x, y]) =>
      box(x, y, 9, 1, 1, 9, "blueWall")),
    box(3, 3, 17.5, 10, 1, 1, "blueWall"), box(3, 12, 17.5, 10, 1, 1, "blueWall"),
    box(3, 4, 17.5, 1, 8, 1, "blueWall"), box(12, 4, 17.5, 1, 8, 1, "blueWall"),
  ],
  aquarium_stand: [
    box(2, 4, 0, 12, 8, 8, "device"), box(1, 3, 8, 14, 10, 2, "metal"),
    box(1.5, 3.5, 10, 13, 9, 9, "screen"), box(1, 3, 19, 14, 10, 2, "device"),
    box(1.5, 12, 10, 13, 1, 2, "blueTile"),
    oval(4, 12, 14, 4, 1.5, 2, "pot"), box(3.5, 12.5, 14.5, 1.5, 0.75, 1, "pot"),
    box(10, 12, 12, 1.5, 1, 4, "leaf"), box(12, 12, 13, 1, 1, 4, "leaf"),
  ],
  crystal_specimen: [
    ...plinth(10, "device"), box(3, 4, 10, 10, 8, 2, "blueTile"),
    box(5, 5, 12, 4, 4, 9, "blueWall"), box(5.75, 5.75, 21, 2.5, 2.5, 3, "blueWall"),
    box(9, 8, 12, 3, 3, 6, "screen"), box(9.5, 8.5, 18, 2, 2, 2, "screen"),
    box(4, 10, 12, 3, 2, 5, "fabric"), box(5, 12, 6, 6, 1.5, 1.5, "paper"),
  ],
  meteorite_display: [
    ...plinth(10, "metal"), box(3, 4, 10, 10, 8, 2, "device"),
    oval(3, 4, 11, 10, 8, 8, "blueTile"), oval(4, 3, 14, 6, 6, 4, "device"),
    oval(9, 8, 14, 4, 4, 3, "metal"), box(4, 12, 6, 6, 1.5, 2, "paper"),
  ],
  stained_glass_stand: [
    box(2, 4, 0, 12, 8, 2, "floorWood"), box(3, 6, 2, 2, 3, 23, "device"), box(11, 6, 2, 2, 3, 23, "device"),
    box(3, 6, 6, 10, 2, 19, "chair"), box(3, 6, 23, 10, 3, 2, "floorWood"),
    box(4, 5.5, 8, 3, 3, 6, "fabric"), box(8, 5.5, 8, 4, 3, 5, "blueWall"),
    box(5, 5.5, 15, 4, 3, 7, "spark"), box(10, 5.5, 14, 2, 3, 8, "pot"),
  ],
  origami_display: [
    ...plinth(11, "floorWood"), box(4, 5, 11, 8, 6, 1.5, "chair"),
    box(6, 6, 12, 4, 5, 3, "paper"), box(2, 7, 14, 6, 2, 2, "paper"), box(8, 6, 14, 6, 2, 2, "cream"),
    box(3, 7, 16, 4, 1.5, 1, "paper"), box(10, 6, 16, 3, 1.5, 1, "paper"),
    box(7, 7, 14, 2, 2, 6, "paper"), box(6, 8, 19, 3, 2, 1.5, "paper"), box(5, 9.5, 19, 2, 1.5, 1, "cream"),
  ],
  chess_display: [
    ...legs(9, "floorWood"), box(1, 1, 9, 14, 14, 2, "deskWood"),
    ...[0, 1, 2, 3].flatMap((row) => [0, 1, 2, 3].map((col) => box(2 + 3 * col, 2 + 3 * row, 11, 3, 3, 0.5, (row + col) % 2 ? "paper" : "floorWood"))),
    oval(5, 5, 11.5, 2.5, 2.5, 3, "paper"), box(6, 6, 14, 1, 1, 2, "paper"),
    oval(8, 9, 11.5, 2.5, 2.5, 3, "device"), oval(11, 2, 11.5, 2.5, 2.5, 2, "paper"),
  ],
  scale_rocket: [
    box(2, 2, 0, 12, 12, 2, "device"), oval(5, 5, 2, 6, 6, 17, "paper"),
    oval(5, 5, 16, 6, 6, 6, "pot"), oval(6, 6, 20, 4, 4, 4, "pot"), oval(7, 7, 23, 2, 2, 2, "pot"),
    box(3, 7, 2, 3, 2, 5, "pot"), box(10, 7, 2, 3, 2, 5, "pot"), box(7, 10, 2, 2, 3, 5, "pot"),
    oval(6.5, 10, 12, 3, 1.5, 3, "screen"),
  ],
  dinosaur_model: [
    ...plinth(6, "blueTile"), oval(3, 4, 10, 10, 6, 5, "carpet"),
    ...[4, 10].flatMap((x) => [box(x, 4, 6, 1.5, 1.5, 5, "carpet"), box(x, 9, 6, 1.5, 1.5, 5, "carpet")]),
    box(11, 6, 12, 2, 3, 6, "carpet"), oval(11, 6, 17, 5, 4, 3, "leaf"),
    box(2, 4, 12, 3, 2, 2, "carpet"), box(0, 3, 13, 3, 2, 1.5, "carpet"),
    box(14, 9, 18, 1, 1, 1, "device"),
  ],
  sailboat_model: [
    ...plinth(8, "chair"), oval(1, 4, 7, 14, 8, 4, "deskWood"), box(3, 5, 10, 10, 6, 1, "floorWood"),
    box(7, 7, 10, 1, 1, 14, "floorWood"),
    ...[0, 1, 2, 3, 4].map((i) => box(7 - i, 7, 20 - i * 2, i + 1, 1, 2, "paper")),
    ...[0, 1, 2].map((i) => box(8, 7.5, 17 - i * 2, i + 1.5, 1, 2, "blueWall")),
  ],
  scale_wind_turbine: [
    ...plinth(6, "carpet"), box(7, 7, 6, 2, 2, 18, "paper"),
    box(6, 6, 23, 4, 5, 3, "metal"), oval(6.5, 10, 23, 3, 2, 3, "blueTile"),
    box(7, 11, 25, 2, 1, 8, "paper"), box(3, 11, 20, 5, 1, 2, "paper"),
    box(1, 11, 18, 3, 1, 2, "paper"), box(9, 11, 21, 4, 1, 2, "paper"), box(12, 11, 19, 3, 1, 2, "paper"),
  ],
  ceramic_totem: [
    box(4, 4, 0, 8, 8, 2, "floorWood"), oval(2, 2, 1, 12, 12, 7, "pot"),
    oval(4, 4, 7, 8, 8, 5, "cream"), oval(3, 3, 10, 10, 10, 7, "fabric"),
    oval(5, 5, 16, 6, 6, 6, "pot"), oval(7, 10, 17, 3, 1.5, 2, "paper"),
  ],
  kinetic_mobile: [
    box(3, 3, 0, 10, 10, 2, "device"), box(4, 6, 2, 2, 2, 26, "metal"), box(4, 6, 27, 11, 2, 1.5, "metal"),
    box(8, 7, 19, 1, 1, 9, "metal"), box(13, 7, 17, 1, 1, 11, "metal"),
    oval(6, 5, 16, 5, 5, 5, "fabric"), box(12, 6, 14, 3, 3, 4, "pot"),
    box(9, 7, 21, 2, 5, 1, "metal"), oval(8, 11, 17, 4, 4, 4, "spark"),
  ],
  paper_lantern_stand: [
    oval(3, 3, 0, 10, 10, 2, "floorWood"), box(7, 7, 1, 2, 2, 10, "deskWood"),
    oval(2, 3, 10, 12, 10, 12, "cream"), oval(1.5, 2.5, 13, 13, 11, 3, "paper"),
    oval(1.5, 2.5, 17, 13, 11, 2, "paper"), oval(5, 5, 21, 6, 6, 3, "pot"),
    box(7, 11, 9, 1, 2, 4, "pot"),
  ],
  sand_garden: [
    ...plinth(6, "floorWood"), box(0.5, 2, 6, 15, 12, 2, "deskWood"), box(1.5, 3, 7.5, 13, 10, 1, "cream"),
    ...[3.5, 6.5, 9.5].map((y) => box(2.5, y, 8.3, 11, 0.75, 0.5, "paper")),
    oval(3, 6, 8, 4, 4, 3, "blueTile"), oval(8, 8, 8, 3.5, 3, 2.5, "metal"),
    box(11, 3, 8.5, 1, 6, 0.7, "floorWood"), box(10, 8, 8.5, 4, 1, 0.7, "floorWood"),
  ],
  driftwood_sculpture: [
    ...plinth(8, "blueTile"),
    ...[0, 1, 2, 3, 4].map((i) => oval(2 + 2 * i, 7 - i, 8 + 2 * i, 5, 4, 4, "floorWood")),
    oval(7, 7, 12, 4, 5, 3, "deskWood"), oval(7, 10, 13, 4, 4, 2, "deskWood"),
    oval(11, 3, 18, 4, 3, 3, "deskWood"),
  ],
  trophy_pedestal: [
    ...plinth(10, "chair"), box(4, 12, 4, 8, 1.5, 3, "metal"),
    oval(4, 4, 10, 8, 8, 2, "floorWood"), oval(6, 6, 12, 4, 4, 4, "spark"),
    oval(3, 3, 15, 10, 10, 8, "spark"), oval(4, 4, 22, 8, 8, 1.5, "deskWood"),
    oval(1, 6, 17, 4, 3, 4, "spark"), oval(11, 6, 17, 4, 3, 4, "spark"),
  ],
  bookend_display: [
    ...plinth(9, "paper"), box(2, 3, 9, 12, 10, 1.5, "floorWood"),
    box(2, 5, 10, 2, 6, 8, "device"), box(12, 5, 10, 2, 6, 8, "device"),
    box(3, 6, 16, 2, 4, 3, "device"), box(11, 6, 16, 2, 4, 3, "device"),
    box(5, 4, 10.5, 2, 7, 9, "fabric"), box(7, 5, 10.5, 2, 6, 8, "pot"), box(9, 5, 10.5, 2, 6, 7, "blueWall"),
  ],
  record_crate: [
    box(1, 2, 0, 14, 12, 2, "floorWood"), box(1, 2, 2, 14, 2, 7, "deskWood"), box(1, 12, 2, 14, 2, 5, "deskWood"),
    box(1, 3, 2, 2, 10, 7, "floorWood"), box(13, 3, 2, 2, 10, 7, "floorWood"),
    box(3, 4, 2, 10, 1.5, 11, "pot"), box(3, 7, 2, 10, 1.5, 10, "blueWall"), box(3, 10, 2, 10, 1.5, 9, "paper"),
    oval(6, 10.5, 8, 4, 1.5, 3, "chair"),
  ],
  hourglass_stand: [
    ...plinth(10, "floorWood"), oval(3, 3, 10, 10, 10, 2, "deskWood"), oval(3, 3, 22, 10, 10, 2, "deskWood"),
    oval(4, 4, 11, 8, 8, 5.5, "blueWall"), oval(4, 4, 17.5, 8, 8, 5.5, "blueWall"),
    oval(6.5, 6.5, 14.5, 3, 3, 5, "blueWall"),
    oval(4.5, 4.5, 11.5, 7, 7, 3, "cream"), oval(5.5, 5.5, 19, 5, 5, 3, "cream"),
    box(3.5, 3.5, 11, 1, 1, 12, "floorWood"), box(11.5, 11.5, 11, 1, 1, 12, "floorWood"),
  ],
  flip_calendar_stand: [
    ...plinth(10, "blueTile"), box(2, 4, 10, 12, 8, 2, "device"),
    box(3, 6, 12, 10, 4, 8, "floorWood"), box(3, 9, 13, 10, 1.5, 7, "paper"),
    box(3, 9.7, 18, 10, 1, 2, "pot"), box(6, 10.2, 15, 4, 0.8, 1.5, "chair"),
    box(5, 8.5, 19, 1, 2, 2, "metal"), box(10, 8.5, 19, 1, 2, 2, "metal"),
  ],
} satisfies Record<string, Part[]>;
