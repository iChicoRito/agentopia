import { box, legs, oval, type Ink, type Part } from "./collection-models.ts";

const stand = (height = 7, ink: Ink = "metal") => [...legs(height, "device"), box(1, 2, height - 1, 14, 12, 1, ink)];
const face = (x: number, y: number, z: number, w: number, h: number, ink: Ink) => box(x, y, z, w, 1, h, ink);
const dial = (x: number, y: number, z: number, ink: Ink = "metal") => oval(x, y, z, 2.75, 1.5, 2.75, ink);

export const expansionEquipment = {
  flatbed_scanner: [
    ...stand(7, "blueTile"), box(1, 2, 7, 14, 12, 3, "device"),
    box(2, 3, 9, 12, 9, 1.25, "blueWall"), box(4, 4, 10, 8, 6, 0.75, "paper"),
    box(1, 2, 10, 14, 2, 8, "metal"), box(1, 3, 17, 14, 2, 1.5, "metal"),
    face(10, 13.5, 8, 2, 1, "code"),
  ],
  film_scanner: [
    ...stand(6), box(2, 4, 6, 11, 8, 11, "device"), box(3, 4, 16, 9, 8, 1.5, "blueTile"),
    face(4, 11.5, 11, 7, 2, "metal"), face(5, 12, 11.5, 5, 1, "device"),
    box(4, 12.5, 11.5, 7, 2.5, 0.75, "pot"), face(5, 14, 11.5, 1.5, 1, "cream"),
    face(9, 11.5, 8, 2, 1.25, "code"),
  ],
  network_switch: [
    ...stand(6), box(0.5, 3, 6, 15, 10, 2, "device"), box(1, 3, 8, 14, 10, 4, "metal"),
    ...[2, 4.5, 7, 9.5, 12].map((x) => face(x, 12.5, 8.5, 1.5, 1.25, "chair")),
    ...[3, 6, 10].map((x) => face(x, 12.5, 10.75, 1, 0.75, "code")),
    box(0, 6, 7, 1.5, 4, 3, "device"), box(14.5, 6, 7, 1.5, 4, 3, "device"),
  ],
  network_cable_tester: [
    ...stand(6, "blueTile"), box(2, 3, 6, 11, 6, 2, "fabric"),
    box(2, 3, 8, 11, 3.5, 6, "fabric"), face(3, 6, 10.5, 6, 2.5, "device"), face(4, 6.5, 11.5, 4, 1, "screen"),
    face(10, 6.5, 10, 1.5, 2, "paper"), oval(6, 7, 6, 9, 7, 2, "pot"),
    oval(8, 8, 7, 5, 4, 1, "blueTile"), box(12, 10, 7, 2, 3, 1, "metal"),
  ],
  desktop_nas: [
    box(2, 3, 0, 12, 11, 2, "device"),
    box(3, 4, 2, 10, 9, 14, "blueTile"), box(2.5, 3.5, 15, 11, 10, 1.5, "metal"),
    ...[4, 7, 10].flatMap((x) => [face(x, 12.5, 4, 2, 8, "device"), face(x, 13, 9, 2, 1, "metal")]),
    face(11, 12.5, 3, 1, 1, "code"),
  ],
  ups_tower: [
    box(3, 4, 0, 10, 9, 2, "blueTile"), box(4, 3, 1, 8, 11, 18, "device"),
    box(4, 4, 18, 8, 9, 2, "chair"), face(5, 13.5, 11, 6, 5, "blueTile"),
    face(6, 14, 12, 4, 2, "fabric"), face(9, 14, 9, 1, 1, "spark"),
    ...[3, 5, 7].map((z) => face(6, 13.5, z, 4, 0.75, "metal")),
  ],
  oscilloscope: [
    ...stand(8, "floorWood"), box(1, 3, 8, 14, 10, 10, "blueTile"), box(3, 4, 18, 10, 6, 1, "metal"),
    face(2, 12.5, 9, 9, 7.5, "device"),
    ...[11, 12, 13, 12, 11, 12].map((z, i) => face(3 + i, 13, z, 1, 1, "code")),
    dial(11, 12.5, 11), face(12, 13, 15, 1.5, 1, "screen"),
  ],
  bench_power_supply: [
    ...stand(7), box(2, 3, 7, 12, 10, 8, "metal"), box(2, 3, 14, 12, 10, 1.5, "paper"),
    face(3, 12.5, 11, 6, 2.5, "device"), face(4, 13, 12, 4, 1, "code"),
    dial(10, 12.5, 11, "device"), dial(4, 12.5, 7.5, "pot"), dial(8, 12.5, 7.5, "device"),
  ],
  soldering_station: [
    ...stand(9, "deskWood"), box(2, 3, 9, 7, 7, 6, "blueWall"),
    face(3, 9.5, 12, 5, 2, "device"), face(4, 10, 12, 3, 1, "screen"), dial(4, 9.5, 9, "metal"),
    box(10, 4, 9, 5, 8, 2, "metal"), box(12, 4, 10, 1.25, 7, 2.5, "device"),
    box(11.5, 8, 12, 2.5, 4, 2, "pot"), box(12.25, 4, 12, 1, 4, 1, "metal"),
    box(9, 11, 9, 4, 3, 1, "spark"),
  ],
  bench_multimeter: [
    ...stand(6, "floorWood"), oval(3, 4, 6, 10, 9, 2, "device"),
    box(3, 4, 7, 8, 5, 11, "spark"), face(4, 8.5, 13, 6, 4, "device"),
    face(5, 9, 14, 4, 2, "paper"), dial(5.75, 8.75, 9.5, "device"),
    box(11, 4, 6, 1, 8, 1.25, "pot"), box(13, 5, 6, 1, 7, 1.25, "device"),
  ],
  digital_microscope: [
    ...stand(6, "paper"), oval(2, 3, 6, 12, 11, 2, "device"),
    box(6, 4, 8, 4, 3, 10, "blueTile"), box(6, 4, 16, 4, 6, 4, "metal"),
    oval(6, 8, 13, 4, 4, 4, "device"), box(4, 7, 10, 8, 6, 1.5, "blueTile"),
    box(3, 4, 19, 10, 3, 7, "device"), face(4, 6.5, 20, 8, 5, "screen"),
    face(6, 7, 21, 4, 1.25, "fabric"),
  ],
  laser_cutter: [
    ...legs(4, "device"), box(0.5, 2, 4, 15, 12, 12, "blueWall"),
    box(1, 2, 15, 14, 11, 3, "device"), box(2, 3, 17.25, 10, 8, 1, "fabric"),
    box(4, 4, 18, 6, 5, 0.75, "blueWall"), box(12.5, 5, 17, 1.5, 3, 1.5, "pot"),
    face(3, 13.5, 6, 10, 2, "blueTile"), face(12, 13.5, 12, 2, 1, "paper"),
  ],
  filament_dryer: [
    ...stand(5, "blueTile"), box(2, 3, 5, 12, 10, 4, "paper"),
    oval(2, 3, 7, 12, 10, 12, "blueTile"), oval(3, 10, 9, 10, 4, 9, "blueWall"),
    oval(4.5, 12, 11, 7, 2, 6, "pot"), oval(7, 13, 13, 2, 1.5, 2, "device"), face(6, 12.5, 6, 4, 1.5, "fabric"),
  ],
  pcb_placement_station: [
    ...stand(7), box(1, 3, 7, 14, 10, 2, "device"), box(4, 6, 9, 8, 5, 0.75, "leaf"),
    box(6, 8, 9.5, 2, 1.5, 1, "device"), box(9, 7, 9.5, 1, 2, 0.75, "metal"),
    box(1.5, 4, 8, 2, 2, 10, "metal"), box(12.5, 4, 8, 2, 2, 10, "metal"),
    box(1.5, 4, 17, 13, 3, 2.5, "blueWall"), box(7, 5, 12, 3, 4, 6, "device"),
    box(8, 6, 10, 1, 1.5, 3, "metal"), face(12, 10, 9, 2, 2, "code"),
  ],
  vinyl_cutter: [
    ...legs(8, "device"), box(1, 3, 8, 14, 9, 3, "metal"), box(1, 3, 10, 14, 3, 3, "blueWall"),
    box(1, 3, 10, 2, 10, 3, "blueTile"), box(13, 3, 10, 2, 10, 3, "blueTile"),
    box(3, 6, 11, 10, 2, 2, "device"), box(4, 8, 11, 8, 6, 1, "paper"),
    box(10, 7, 12, 2, 3, 1.75, "blueWall"), face(13, 12, 11, 1.5, 1, "screen"),
  ],
  espresso_grinder: [
    ...stand(7, "floorWood"), box(4, 4, 7, 8, 8, 8, "device"), oval(4, 4, 14, 8, 8, 4, "metal"),
    oval(3, 3, 17, 10, 10, 5, "floorWood"), oval(3, 3, 21, 10, 10, 1.5, "metal"),
    box(6, 11, 11, 3, 3, 2, "device"), oval(5, 10, 7, 5, 5, 3, "paper"),
    face(8, 12, 13, 1, 1, "spark"),
  ],
  electric_kettle: [
    ...stand(8, "floorWood"), oval(3, 3, 8, 10, 10, 2, "device"), oval(3.5, 3.5, 9, 9, 9, 8, "paper"),
    oval(5, 5, 16, 6, 6, 1.5, "metal"), box(7, 7, 17, 2, 2, 1.25, "device"),
    box(4, 2, 13, 3, 3, 2, "metal"), box(4, 1, 14.5, 2, 2, 1.5, "metal"),
    box(11, 7, 14, 4, 2, 2, "device"), box(13.5, 7, 10, 1.5, 2, 5, "device"), box(11, 7, 9.5, 4, 2, 1.5, "device"),
  ],
  microwave: [
    ...stand(8, "deskWood"), box(1, 3, 8, 14, 10, 9, "paper"),
    face(2, 12.5, 9, 9, 7, "device"), face(3, 13, 10, 7, 5, "blueTile"), face(8.5, 13.5, 10, 1.5, 5, "metal"),
    face(11, 12.5, 14, 3, 1.5, "code"), face(12, 12.5, 11, 1, 1, "device"), face(12, 12.5, 9, 1, 1, "device"),
  ],
  induction_hotplate: [
    ...stand(8, "floorWood"), box(1, 2, 8, 14, 12, 2, "device"),
    oval(2, 4, 9.75, 6, 6, 1, "blueTile"), oval(3, 5, 10, 4, 4, 0.75, "device"),
    oval(8, 5, 9.75, 6, 6, 1, "blueTile"), oval(9, 6, 10, 4, 4, 0.75, "device"),
    box(10, 11.5, 10, 3, 1, 0.5, "alert"), face(4, 13.5, 8.5, 2, 1, "metal"),
  ],
  countertop_dishwasher: [
    ...stand(5, "metal"), box(1, 3, 5, 14, 10, 12, "paper"), box(1, 2.5, 16, 14, 11, 1.5, "metal"),
    face(2, 12.5, 6, 12, 7, "blueTile"), face(3, 13, 7, 10, 5, "metal"),
    face(5, 13.5, 12, 6, 1.25, "device"),
    face(11, 12.5, 14.5, 2, 1, "screen"), dial(3, 12.5, 13.5),
  ],
  conference_camera: [
    ...[3, 11].map((x) => box(x, 5, 0, 2, 2, 3, "device")), box(7, 12, 0, 2, 2, 3, "device"),
    box(3, 5, 2, 10, 2, 1.5, "metal"), box(7, 5, 3, 2, 8, 1.5, "metal"),
    box(7, 7, 3, 2, 2, 12, "device"), oval(3, 5, 14, 10, 6, 6, "paper"),
    oval(5, 8, 15, 6, 4, 5, "device"), oval(6, 10, 16, 4, 2, 3, "screen"),
  ],
  podcast_mixer: [
    ...stand(7, "floorWood"), box(1, 2, 7, 14, 12, 2, "device"),
    box(1, 2, 8, 14, 4, 3, "chair"), box(1, 6, 9, 14, 6, 1.5, "blueTile"),
    ...[3, 7, 11].flatMap((x, i) => [
      oval(x, 3, 10.5, 2, 2, 1.5, i === 0 ? "pot" : "metal"),
      box(x + 0.5, 7, 10.5, 1, 4.5, 0.5, "device"), box(x, 8 + i, 11, 2, 1.5, 0.75, "paper"),
    ]),
  ],
  video_switcher: [
    ...stand(8, "blueTile"), box(1, 2, 8, 14, 12, 2.5, "metal"), box(3, 2, 10, 10, 4, 7, "chair"),
    face(4, 5.5, 11, 8, 5, "screen"), face(7.5, 6, 12, 3.5, 3, "blueWall"),
    ...[8, 11].flatMap((y) => [3, 6, 9, 12].map((x) => box(x, y, 10.5, 1.5, 1.6, 0.8, y === 8 || x === 9 ? "fabric" : "paper"))),
  ],
  studio_softbox: [
    box(2, 7, 0, 12, 2, 1.5, "device"), box(7, 3, 0, 2, 10, 1.5, "device"),
    box(7, 7, 1, 2, 2, 19, "metal"), box(6, 6, 17, 4, 4, 5, "device"),
    box(4, 7, 16, 8, 4, 11, "device"), box(1, 10, 14, 14, 2, 15, "chair"),
    face(2, 11.5, 15, 12, 13, "paper"), face(3, 12, 17, 10, 9, "cream"),
  ],
  ticket_kiosk: [
    box(2, 2, 0, 12, 12, 2, "device"), box(4, 3, 2, 8, 10, 8, "metal"),
    box(2, 3, 10, 12, 10, 17, "fabric"), box(1, 3, 26, 14, 10, 2, "chair"),
    face(3, 12.5, 17, 10, 8, "device"), face(4, 13, 18, 8, 6, "screen"),
    face(5, 13.5, 20, 5, 1, "paper"), face(5, 12.5, 13, 6, 2, "device"),
    box(6, 13, 13.5, 4, 2, 0.75, "paper"),
  ],
} satisfies Record<string, Part[]>;
