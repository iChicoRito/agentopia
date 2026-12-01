import { arm, box, legs, oval, type Ink, type Part } from "./collection-models.ts";
import { SEAT_Z } from "./stage.ts";

const seat = (ink: Ink, height = 2) => box(2, 3, SEAT_Z - height, 12, 11, height, ink);
const roundSeat = (ink: Ink, height = 3) => oval(2, 2, SEAT_Z - height, 12, 12, height, ink);
const rear = (x: number, z: number, w: number, h: number, ink: Ink) => box(x, 2, z, w, 2, h, ink, true);
const posts = (ink: Ink, height: number) => [rear(2, 4, 2, height, ink), rear(12, 4, 2, height, ink)];
const armrests = (ink: Ink, z = 10, height = 2) => [
  arm("left", box(1, 4, z, 2, 9, height, ink)),
  arm("right", box(13, 4, z, 2, 9, height, ink)),
];

export const expansionSeats = {
  ladderback_chair: [
    ...legs(6, "floorWood"), seat("deskWood"), ...posts("floorWood", 17),
    rear(3, 10, 10, 1, "deskWood"), rear(3, 14, 10, 2, "deskWood"), rear(3, 19, 10, 2, "deskWood"),
  ],
  windsor_chair: [
    ...legs(5, "floorWood", 10, 10), roundSeat("deskWood"),
    ...[3, 5.5, 8, 10.5, 13].map((x) => rear(x - 0.5, 6, 1, 11 + (x > 4 && x < 12 ? 2 : 0), "floorWood")),
    oval(2, 1.5, 16, 12, 3, 5, "deskWood", true),
  ],
  wishbone_chair: [
    ...legs(5, "deskWood"), seat("cream"), ...posts("deskWood", 9),
    oval(1, 1, 12, 14, 4, 3, "floorWood", true),
    rear(7, 6, 2, 4, "floorWood"), rear(5, 9, 2, 4, "floorWood"), rear(9, 9, 2, 4, "floorWood"),
    arm("left", oval(0.5, 2, 10, 3, 8, 3, "floorWood")),
    arm("right", oval(12.5, 2, 10, 3, 8, 3, "floorWood")),
  ],
  cane_back_chair: [
    ...legs(5, "deskWood"), seat("cream"),
    oval(2, 1, 6, 12, 4, 14, "deskWood", true),
    oval(3.5, 2.5, 8, 9, 3, 10, "cream", true),
    ...[11, 14, 16].map((z) => box(4, 5, z, 8, 0.8, 0.8, "floorWood", true)),
  ],
  sled_base_chair: [
    ...[2, 12].flatMap((x) => [
      box(x, 2, 0, 2, 12, 1, "metal"), box(x, 2, 0, 1.5, 2, 5, "metal"), box(x, 12, 0, 1.5, 2, 5, "metal"),
    ]),
    seat("paper"),
    oval(2, 1.5, 5, 12, 4, 13, "fabric", true), oval(3, 3, 9, 10, 2, 7, "paper", true),
  ],
  director_chair: [
    ...[2, 12].flatMap((x) => [
      box(x, 3, 0, 2, 3, 2, "deskWood"), box(x, 10, 0, 2, 3, 2, "deskWood"),
      box(x, 5, 1, 2, 6, 2, "floorWood"), box(x, 6, 2, 2, 4, 2, "floorWood"),
      box(x, 3, 4, 2, 3, 2, "deskWood"), box(x, 10, 4, 2, 3, 2, "deskWood"),
    ]),
    seat("fabric"), ...posts("floorWood", 15),
    rear(3, 13, 10, 4, "fabric"), ...armrests("deskWood", 9),
  ],
  butterfly_chair: [
    ...legs(4, "device", 10, 9), box(2, 7, 3, 12, 2, 2, "metal"),
    oval(0.5, 1, 2, 15, 14, 5, "pot"),
    oval(1, 0.5, 6, 14, 6, 12, "pot", true),
    arm("left", oval(0.5, 2, 6, 4, 8, 6, "pot")),
    arm("right", oval(11.5, 2, 6, 4, 8, 6, "pot")),
  ],
  sling_lounge_chair: [
    box(2, 1, 0, 2, 14, 2, "metal"), box(12, 1, 0, 2, 14, 2, "metal"),
    box(2, 11, 1, 12, 3, 4, "device"), seat("carpet", 3),
    rear(1.5, 4, 2, 15, "metal"), rear(12.5, 4, 2, 15, "metal"),
    box(3, 1, 8, 10, 4, 10, "carpet", true), box(3, 1, 16, 10, 4, 2, "paper", true),
  ],
  tufted_club_chair: [
    ...legs(2, "floorWood"), box(1, 1, 2, 14, 14, 3, "pot"), seat("pot"),
    oval(1, 0.5, 5, 14, 5, 12, "pot", true),
    ...[4, 8, 12].map((x) => oval(x - 0.6, 4.3, 10, 1.2, 1.5, 1.4, "floorWood", true)),
    arm("left", oval(0.5, 3, 4, 3, 12, 9, "pot")),
    arm("right", oval(12.5, 3, 4, 3, 12, 9, "pot")),
  ],
  channel_back_chair: [
    ...legs(3, "metal", 11, 11), box(1, 2, 3, 14, 12, 2, "chair"), seat("fabric"),
    rear(1, 5, 14, 13, "chair"),
    ...[1.5, 4.8, 8.1, 11.4].map((x) => oval(x, 1, 6, 3.1, 4.2, 14, "fabric", true)),
  ],
  papasan_chair: [
    oval(3, 3, 0, 10, 10, 3, "floorWood"), oval(1, 1, 2, 14, 14, 3, "deskWood"),
    oval(0.5, 0.5, 4, 15, 15, 3, "cream"),
    oval(0.5, 0, 5, 15, 7, 9, "cream", true),
    arm("left", oval(0, 2.5, 4, 3, 10, 6, "deskWood")),
    arm("right", oval(13, 2.5, 4, 3, 10, 6, "deskWood")),
  ],
  swivel_pod_chair: [
    oval(3, 3, 0, 10, 10, 2, "metal"), box(7, 7, 1, 2, 2, 4, "device"), roundSeat("chair"),
    oval(0.5, 0.5, 4, 15, 6, 17, "paper", true),
    oval(3, 3, 6, 10, 5, 12, "chair", true),
    arm("left", oval(0, 3, 3, 4, 10, 13, "paper")),
    arm("right", oval(12, 3, 3, 4, 10, 13, "paper")),
  ],
  wicker_lounge_chair: [
    ...legs(4, "floorWood"), box(1, 2, 4, 14, 13, 1, "deskWood"), seat("carpet"),
    ...posts("floorWood", 12),
    ...[7, 10, 13, 16].map((z) => rear(1.5, z, 13, 1.5, "deskWood")),
    ...[5, 10].map((x) => box(x, 2.5, 7, 1, 2, 10, "floorWood", true)),
    ...armrests("deskWood", 9, 1.5),
  ],
  banquette_seat: [
    box(0.5, 2, 0, 15, 13, 5, "floorWood"), box(0.5, 3, 5, 15, 12, 2, "fabric"),
    box(0.5, 0.5, 4, 15, 4, 13, "chair", true),
    box(1, 4, 7, 14, 2, 8, "fabric", true), box(0.5, 0.5, 17, 15, 4, 1, "deskWood", true),
  ],
  slatted_bench: [
    box(1, 4, 0, 3, 9, 5, "device"), box(12, 4, 0, 3, 9, 5, "device"),
    ...[3, 7, 11].map((y) => box(0.5, y, 5, 15, 3, 2, "deskWood")),
  ],
  tripod_stool: [
    box(3, 4, 0, 2, 2, 5, "deskWood"), box(11, 4, 0, 2, 2, 5, "deskWood"), box(7, 12, 0, 2, 2, 5, "floorWood"),
    oval(2, 1, 4, 12, 13, 3, "floorWood"), oval(3, 2, 5, 10, 11, 2, "deskWood"),
  ],
  drum_stool: [
    oval(2, 2, 0, 12, 12, 2, "chair"), oval(3, 3, 1, 10, 10, 5, "fabric"),
    oval(2, 2, 2, 12, 12, 1.5, "metal"), roundSeat("fabric", 2),
  ],
  hairpin_stool: [
    ...[3, 11].flatMap((x) => [box(x, 4, 0, 1, 1, 5, "metal"), box(x, 11, 0, 1, 1, 5, "metal"), box(x, 4, 0.5, 1, 8, 1, "device")]),
    oval(1, 2, 5, 14, 12, 2, "deskWood"),
  ],
  shop_step_stool: [
    box(2, 2, 0, 2, 12, 6, "metal"), box(12, 2, 0, 2, 12, 6, "metal"),
    box(3, 2, 5, 10, 7, 2, "device"), box(3, 8, 2, 10, 6, 2, "metal"),
    box(5, 10, 4, 6, 3, 0.8, "spark"),
  ],
  piano_stool: [
    oval(2, 2, 0, 12, 12, 2, "floorWood"), box(6, 6, 1, 4, 4, 4, "metal"),
    oval(2, 2, 4, 12, 12, 2, "floorWood"), roundSeat("device", 2),
    box(10, 7, 3, 3, 2, 1, "metal"),
  ],
  square_pouf: [
    box(2, 2, 0, 12, 12, 2, "chair"), box(1, 1, 2, 14, 14, 4, "fabric"),
    box(2, 2, 6, 12, 12, 1, "fabric"), box(5, 14, 2, 4, 1.5, 2, "cream"),
  ],
  floor_cushion: [
    oval(0.5, 0.5, 0, 15, 15, 5, "carpet"), oval(1, 1, 1, 14, 14, 6, "carpet"),
    oval(3, 12.5, 1, 3, 3, 2, "paper"),
  ],
  storage_ottoman: [
    box(1, 2, 0, 14, 12, 4, "floorWood"), box(0.5, 1.5, 4, 15, 13, 1, "metal"),
    box(1, 2, 5, 14, 12, 2, "pot"), box(6, 14, 2, 4, 1.5, 1.5, "deskWood"),
  ],
  cross_brace_chair: [
    ...legs(5, "floorWood"), seat("deskWood"), ...posts("floorWood", 13), rear(2, 16, 12, 2, "floorWood"),
    ...[0, 1, 2, 3].flatMap((i) => [
      rear(3 + 2.5 * i, 8 + 2 * i, 3, 2, "deskWood"),
      rear(10.5 - 2.5 * i, 8 + 2 * i, 3, 2, "floorWood"),
    ]),
  ],
  webbed_chair: [
    ...legs(5, "metal"), seat("chair"), ...posts("metal", 14), rear(2, 16, 12, 1.5, "metal"),
    ...[8, 11, 14].map((z) => rear(3, z, 10, 1.5, "fabric")),
    ...[5, 10].map((x) => box(x, 2.5, 7, 1.5, 2, 10, "chair", true)),
  ],
} satisfies Record<string, Part[]>;

// Keep these two tall backs out of a seated sitter's face (see tools/pixel-art/tiles.test.ts).
const capBacks = (parts: Part[], cap: number) => parts.map((p) => (p.back ? { ...p, h: Math.max(0, Math.min(p.z + p.h, cap) - p.z) } : p));
expansionSeats.swivel_pod_chair = capBacks(expansionSeats.swivel_pod_chair, 10);
expansionSeats.banquette_seat = capBacks(expansionSeats.banquette_seat, 14);
