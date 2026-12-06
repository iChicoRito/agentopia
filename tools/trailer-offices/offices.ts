/**
 * The ten trailer offices (prompt-22, Phase 2). Each one is built with the app's own office model and saved with the
 * app's own writer (`toTmj(officeToDoc(office))`), so every file is a native My Office office. Only existing catalog
 * assets, floors and wall themes are used. `offices.test.ts` checks each office and keeps the files in `trailer/offices/`.
 */
import type { Background } from "../../src/office/backgrounds";
import { newOffice } from "../../src/sandbox/presets";
import type { AreaId, Facing, OfficeTypeId, SandboxOffice } from "../../src/sandbox/types";

export interface OfficeSpec {
  /** The office name, which is also its file name. */
  name: string;
  /** One line for the review page. */
  description: string;
  width: number;
  height: number;
  type: OfficeTypeId;
  build(b: Builder): void;
}

/** Writes into a fresh `newOffice`. Rectangles are inclusive: `x0..x1` by `y0..y1`. */
export class Builder {
  readonly office: SandboxOffice;

  constructor(spec: OfficeSpec) {
    this.office = newOffice(spec.name, spec.width, spec.height, spec.type);
  }

  /** Floor material on a rectangle. */
  floor(material: string, x0: number, y0: number, x1: number, y1: number): this {
    const { width } = this.office;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.office.floor[y * width + x] = material;
    return this;
  }

  /** Back-wall paint: row 0 and column 0, with windows where `window` says so (cell index along the wall). */
  walls(row: string, col: string, window: { row?: (x: number) => boolean; col?: (y: number) => boolean } = {}): this {
    const { width, height } = this.office;
    for (let x = 0; x < width; x++) this.office.walls[x] = { theme: row, window: x > 0 && (window.row?.(x) ?? false) };
    for (let y = 1; y < height; y++) this.office.walls[y * width] = { theme: col, window: window.col?.(y) ?? false };
    return this;
  }

  /** Place one asset. Every placement is checked later with the builder's own rules (`grid.check`). */
  put(asset: string, facing: Facing, tx: number, ty: number): this {
    this.office.assets.push({ uid: this.office.nextUid++, asset, facing, tx, ty });
    return this;
  }

  room(area: AreaId, x0: number, y0: number, x1: number, y1: number): this {
    this.office.rooms.push({ area, tx: x0, ty: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
    return this;
  }

  /** A partition run along row `y` (facing ne, as the Default office): it closes the edge between `y` and `y + 1`. */
  hWall(theme: string, y: number, x0: number, x1: number, doors: number[] = []): this {
    for (let x = x0; x <= x1; x++) this.put(doors.includes(x) ? `room_door_${theme}` : `half_wall_${theme}`, "ne", x, y);
    return this;
  }

  /** A partition run along column `x` (facing se): it closes the edge between `x - 1` and `x`. */
  vWall(theme: string, x: number, y0: number, y1: number, doors: number[] = []): this {
    for (let y = y0; y <= y1; y++) this.put(doors.includes(y) ? `room_door_${theme}` : `half_wall_${theme}`, "se", x, y);
    return this;
  }

  /** The joint where a column run meets a row run. */
  corner(theme: string, x: number, y: number): this {
    return this.put(`half_wall_corner_${theme}`, "se", x, y);
  }

  /** Desks facing sw (back to the far wall) every two cells from `x0`, two chairs in front facing the desk. */
  desksSw(desk: string, chair: string, x0: number, y: number, count: number): this {
    for (let i = 0; i < count; i++) {
      const x = x0 + i * 2;
      this.put(desk, "sw", x, y).put(chair, "ne", x, y + 1).put(chair, "ne", x + 1, y + 1);
    }
    return this;
  }

  /** Desks facing ne, chairs behind them facing sw: the agents face the camera. */
  desksNe(desk: string, chair: string, x0: number, y: number, count: number): this {
    for (let i = 0; i < count; i++) {
      const x = x0 + i * 2;
      this.put(desk, "ne", x, y).put(chair, "sw", x, y - 1).put(chair, "sw", x + 1, y - 1);
    }
    return this;
  }

  /** A 2×2 meeting table at (x, y) with two chairs on each side named in `sides`. */
  meeting(x: number, y: number, chair: string, sides: ("left" | "right" | "top" | "bottom")[] = ["left", "right"]): this {
    this.put("meeting_table", "sw", x, y);
    if (sides.includes("left")) this.put(chair, "se", x - 1, y).put(chair, "se", x - 1, y + 1);
    if (sides.includes("right")) this.put(chair, "nw", x + 2, y).put(chair, "nw", x + 2, y + 1);
    if (sides.includes("top")) this.put(chair, "sw", x, y - 1).put(chair, "sw", x + 1, y - 1);
    if (sides.includes("bottom")) this.put(chair, "ne", x, y + 2).put(chair, "ne", x + 1, y + 2);
    return this;
  }

  background(pattern: Background["pattern"], tint: Background["tint"], motion: Background["motion"] = "slow"): this {
    this.office.background = { pattern, tint, motion };
    return this;
  }
}

const every = (n: number) => (i: number) => i % n === 0;

export const OFFICES: readonly OfficeSpec[] = [
  {
    name: "Garage Startup",
    description: "A cosy 10×10 garage startup: brick walls, two oak desks, a sofa corner with an arcade, and the roll-up door as Reception.",
    width: 10,
    height: 10,
    type: "startup",
    build: (b) =>
      b
        .floor("floor_brushed_concrete", 0, 0, 9, 9)
        .floor("floor_wood", 4, 0, 9, 3)
        .floor("floor_woven_sisal", 4, 4, 9, 7)
        .floor("floor_diamond_plate", 0, 8, 9, 9)
        .walls("exposed_brick", "exposed_brick", { row: (x) => x === 6, col: (y) => y === 5 })
        .room("research", 0, 0, 3, 3)
        .room("engineering", 4, 0, 9, 3)
        .room("conference", 0, 4, 3, 7)
        .room("lounge", 4, 4, 9, 7)
        .room("entrance", 0, 8, 9, 9)
        // Engineering: two oak desks, a rack and a printer.
        .desksSw("workstation_oak", "task_chair", 5, 0, 2)
        .put("printer", "sw", 4, 0)
        .put("device_rack", "sw", 9, 0)
        .put("sign_code", "sw", 6, 0)
        .put("floor_fan", "sw", 9, 3)
        // Library: two shelves and a reading chair.
        .put("bookshelf", "sw", 1, 0)
        .put("bookshelf", "sw", 2, 0)
        .put("cactus_planter", "sw", 3, 0)
        .put("standing_lamp", "se", 0, 1)
        .put("armchair", "se", 0, 2)
        .put("sign_book", "se", 0, 3)
        // Meeting room: one table for four.
        .meeting(1, 5, "folding_chair")
        .put("flip_calendar_stand", "sw", 3, 4)
        // Lounge.
        .put("sofa_pair", "sw", 5, 5)
        .put("coffee_table", "sw", 5, 7)
        .put("bean_bag", "sw", 8, 5)
        .put("arcade", "sw", 9, 4)
        .put("lava_lamp", "sw", 4, 4)
        .put("mini_fridge", "sw", 9, 6)
        // Reception.
        .put("monstera_planter", "sw", 0, 9)
        .put("umbrella_stand", "sw", 9, 9)
        .background("bricks", "ember"),
  },
  {
    name: "Corner Cafe",
    description: "A 12×10 cafe-style office: an espresso bar and round tables in the Lounge, white desks by the windows, and a reading nook.",
    width: 12,
    height: 10,
    type: "startup",
    build: (b) =>
      b
        .floor("floor_herringbone_parquet", 0, 0, 11, 9)
        .floor("floor_checkerboard", 0, 0, 5, 4)
        .floor("floor_terrazzo", 9, 5, 11, 9)
        .walls("subway_tile", "subway_tile", { row: every(3), col: every(3) })
        .room("lounge", 0, 0, 5, 4)
        .room("engineering", 6, 0, 11, 4)
        .room("research", 0, 5, 4, 9)
        .room("conference", 5, 5, 8, 9)
        .room("entrance", 9, 5, 11, 9)
        // Cafe bar along the back wall, two round tables.
        .put("bistro_counter", "sw", 1, 0)
        .put("bistro_counter", "sw", 2, 0)
        .put("espresso_grinder", "sw", 3, 0)
        .put("coffee_machine", "sw", 4, 0)
        .put("electric_kettle", "sw", 5, 0)
        .put("round_cafe_table", "sw", 1, 2)
        .put("wishbone_chair", "se", 0, 2)
        .put("wishbone_chair", "nw", 2, 2)
        .put("round_cafe_table", "sw", 4, 2)
        .put("wishbone_chair", "se", 3, 2)
        .put("wishbone_chair", "nw", 5, 2)
        .put("herb_trough", "sw", 0, 4)
        // Engineering by the windows.
        .desksSw("workstation_white", "mesh_office_chair", 6, 0, 3)
        .put("sign_cup", "sw", 3, 0)
        .put("printer_stand", "sw", 11, 4)
        // Library nook.
        .put("magazine_rack", "se", 0, 5)
        .put("bookshelf", "se", 0, 6)
        .put("bookshelf", "se", 0, 7)
        .put("wingback_chair", "ne", 2, 9)
        .put("standing_lamp", "sw", 3, 9)
        // Meeting room.
        .meeting(6, 6, "channel_back_chair")
        // Reception.
        .put("flower_box", "sw", 9, 9)
        .put("umbrella_stand", "sw", 11, 5)
        .background("dots", "sand"),
  },
  {
    name: "Design Studio",
    description: "A 14×12 design studio: drafting tables in Architecture, white desks, a critique table and a small gallery at Reception.",
    width: 14,
    height: 12,
    type: "studio",
    build: (b) =>
      b
        .floor("floor_slate", 0, 0, 13, 11)
        .floor("floor_chevron_oak", 0, 0, 6, 4)
        .floor("floor_herringbone_parquet", 6, 5, 13, 8)
        .floor("floor_honed_limestone", 6, 9, 13, 11)
        .walls("architecture", "architecture", { row: every(3), col: every(3) })
        .room("architecture", 0, 0, 6, 4)
        .room("engineering", 7, 0, 13, 4)
        .room("conference", 0, 5, 5, 8)
        .room("research", 0, 9, 5, 11)
        .room("lounge", 6, 5, 13, 8)
        .room("entrance", 6, 9, 13, 11)
        // Architecture: two drafting tables.
        .put("plotter", "sw", 0, 0)
        .put("drafting_table", "sw", 1, 0)
        .put("drafting_stool", "ne", 1, 1)
        .put("drafting_stool", "ne", 2, 1)
        .put("drafting_table", "sw", 4, 0)
        .put("drafting_stool", "ne", 4, 1)
        .put("drafting_stool", "ne", 5, 1)
        .put("blueprint_tube_rack", "sw", 6, 0)
        .put("model_table", "sw", 3, 3)
        // Engineering.
        .desksSw("workstation_white", "task_chair", 8, 0, 3)
        // Critique table.
        .put("diagram_board", "se", 0, 5)
        .meeting(2, 6, "cantilever_chair")
        // Library corner.
        .put("bookshelf", "se", 0, 10)
        .put("bookshelf", "se", 0, 11)
        .put("reading_desk", "sw", 3, 9)
        .put("chair", "ne", 3, 10)
        .put("chair", "ne", 4, 10)
        // Lounge.
        .put("origami_display", "sw", 6, 5)
        .put("sofa_pair", "sw", 8, 6)
        .put("tub_chair", "nw", 11, 6)
        .put("framed_print_easel", "sw", 12, 5)
        .put("plinth_sculpture", "sw", 13, 5)
        // Gallery at Reception.
        .put("display_pedestal", "sw", 7, 10)
        .put("waiting_bench", "sw", 10, 9)
        .put("kinetic_mobile", "sw", 13, 9)
        .background("blueprint", "ocean"),
  },
  {
    name: "Research Library",
    description: "A 16×14 research library: walls of shelves, reading desks and a shelf divider, with a quiet Lounge and a marble Reception.",
    width: 16,
    height: 14,
    type: "corporate",
    build: (b) => {
      b.floor("floor_walnut_inlay", 0, 0, 15, 13)
        .floor("floor_crosshatch_carpet", 10, 0, 15, 9)
        .floor("floor_loop_pile_carpet", 0, 9, 6, 13)
        .floor("floor_marble_veins", 7, 10, 15, 13)
        .walls("wainscoting", "coffered_oak", { row: every(4), col: every(4) })
        .room("research", 0, 0, 9, 8)
        .room("engineering", 10, 0, 15, 5)
        .room("conference", 10, 6, 15, 9)
        .room("lounge", 0, 9, 6, 13)
        .room("entrance", 7, 10, 15, 13);
      // Shelves along both back walls and a shelf divider facing into the Library.
      for (let x = 1; x <= 8; x++) b.put("bookshelf", "sw", x, 0);
      for (let y = 2; y <= 6; y++) b.put("bookshelf", "se", 0, y);
      for (let y = 2; y <= 6; y++) b.put("bookshelf", "nw", 9, y);
      b.put("card_catalog", "sw", 9, 0)
        .put("reading_desk", "sw", 3, 4)
        .put("ladderback_chair", "ne", 3, 5)
        .put("ladderback_chair", "ne", 4, 5)
        .put("reading_desk", "sw", 6, 4)
        .put("ladderback_chair", "ne", 6, 5)
        .put("ladderback_chair", "ne", 7, 5)
        .put("globe", "sw", 8, 8)
        .put("hourglass_stand", "sw", 1, 8)
        // Engineering: two rows of oak desks.
        .desksSw("workstation_oak", "task_chair", 10, 0, 3)
        .desksSw("workstation_oak", "task_chair", 11, 3, 2)
        // Meeting room.
        .meeting(12, 7, "cane_back_chair")
        // Lounge.
        .put("standing_lamp", "sw", 0, 9)
        .put("sofa_pair", "se", 0, 10)
        .put("coffee_table", "sw", 2, 11)
        .put("wingback_chair", "nw", 3, 11)
        .put("chess_display", "sw", 5, 9)
        .put("record_crate", "sw", 6, 13)
        // Reception.
        .put("reception_desk", "sw", 11, 10)
        .put("waiting_bench", "sw", 8, 12)
        .put("fern_pedestal", "sw", 7, 10)
        .put("orchid_stand", "sw", 15, 10)
        .background("stripes", "wine");
    },
  },
  {
    name: "QA Test Lab",
    description: "A 16×16 tiled test lab: Testing benches with scopes, QA review desks with a Kanban board, and a hazard-striped corridor.",
    width: 16,
    height: 16,
    type: "lab",
    build: (b) =>
      b
        .floor("floor_lab", 0, 0, 15, 15)
        .floor("floor_esd_vinyl", 0, 0, 7, 5)
        .floor("floor_hex_ceramic", 8, 0, 15, 5)
        .floor("floor_hazard_stripe_tile", 0, 6, 15, 6)
        .floor("floor_studded_rubber", 6, 12, 10, 15)
        .floor("floor_terrazzo", 11, 12, 15, 15)
        .walls("perforated_metal", "perforated_metal", { row: every(4), col: every(4) })
        .room("testing", 0, 0, 7, 5)
        .room("review", 8, 0, 15, 5)
        .room("engineering", 0, 7, 7, 11)
        .room("conference", 8, 7, 15, 11)
        .room("research", 0, 12, 5, 15)
        .room("lounge", 6, 12, 10, 15)
        .room("entrance", 11, 12, 15, 15)
        // Testing.
        .put("oscilloscope", "sw", 0, 0)
        .put("test_bench", "sw", 1, 0)
        .put("saddle_stool", "ne", 1, 1)
        .put("saddle_stool", "ne", 2, 1)
        .put("bench_power_supply", "sw", 3, 0)
        .put("test_bench", "sw", 4, 0)
        .put("saddle_stool", "ne", 4, 1)
        .put("saddle_stool", "ne", 5, 1)
        .put("soldering_station", "sw", 6, 0)
        .put("digital_microscope", "sw", 7, 0)
        .desksSw("workstation_test", "task_chair", 1, 3, 1)
        .desksSw("workstation_test", "task_chair", 4, 3, 1)
        .put("network_cable_tester", "sw", 7, 3)
        // Review.
        .desksSw("workstation_review", "task_chair", 9, 0, 3)
        .put("bug_board", "sw", 9, 3)
        .put("review_desk", "sw", 12, 3)
        .put("chair", "ne", 12, 4)
        .put("chair", "ne", 13, 4)
        // Engineering: two rows of dark desks.
        .desksSw("workstation_dark", "mesh_office_chair", 1, 7, 3)
        .desksSw("workstation_dark", "mesh_office_chair", 1, 10, 3)
        // Meeting room.
        .meeting(10, 8, "task_chair", ["left", "right", "top"])
        .put("whiteboard", "sw", 13, 7)
        .put("projector_cart", "sw", 15, 9)
        // Library.
        .put("card_catalog", "sw", 2, 13)
        .put("bookshelf", "se", 0, 13)
        .put("bookshelf", "se", 0, 14)
        .put("armchair", "sw", 4, 13)
        // Lounge.
        .put("vending_machine", "sw", 6, 12)
        .put("water_cooler", "sw", 7, 12)
        .put("sofa_pair", "sw", 8, 13)
        .put("bean_bag", "sw", 6, 15)
        // Reception.
        .put("freestanding_banner", "sw", 11, 12)
        .put("air_purifier", "sw", 15, 12)
        .background("circuit", "teal"),
  },
  {
    name: "Server Ops",
    description: "An 18×14 night-shift operations floor: rows of server racks, two banks of dark desks, and a vending-machine Lounge.",
    width: 18,
    height: 14,
    type: "lab",
    build: (b) => {
      b.floor("floor_raised_access_panels", 0, 0, 17, 13)
        .floor("floor_navy", 8, 0, 17, 5)
        .floor("floor_steel_mesh_grating", 0, 6, 17, 6)
        .floor("floor_studded_rubber", 7, 7, 12, 13)
        .walls("riveted_steel", "corrugated_steel")
        .room("engineering", 8, 0, 17, 5)
        .room("conference", 0, 7, 6, 9)
        .room("research", 0, 10, 6, 13)
        .room("lounge", 7, 7, 12, 13)
        .room("entrance", 13, 7, 17, 13);
      // Server hall: two rows of racks (decoration, not a room).
      b.put("ups_tower", "sw", 0, 0);
      for (let x = 1; x <= 7; x++) b.put("device_rack", "sw", x, 0);
      for (let x = 1; x <= 6; x++) b.put("device_rack", "ne", x, 3);
      b.put("network_switch", "sw", 0, 3)
        .put("desktop_nas", "sw", 7, 3)
        // Ops desks.
        .desksSw("workstation_dark", "mesh_office_chair", 9, 0, 4)
        .desksSw("workstation_dark", "mesh_office_chair", 9, 3, 4)
        // Meeting room.
        .meeting(2, 7, "task_chair")
        .put("conference_camera", "sw", 0, 7)
        .put("video_switcher", "sw", 6, 7)
        // Library.
        .put("bookshelf", "se", 0, 11)
        .put("bookshelf", "se", 0, 12)
        .put("card_catalog", "sw", 3, 10)
        .put("armchair", "ne", 5, 13)
        // Lounge.
        .put("vending_machine", "sw", 7, 7)
        .put("mini_fridge", "sw", 8, 7)
        .put("sofa_pair", "sw", 9, 9)
        .put("bean_bag", "sw", 12, 9)
        .put("arcade", "sw", 12, 7)
        .put("lava_lamp", "sw", 7, 13)
        // Reception.
        .put("ticket_kiosk", "sw", 13, 7)
        .put("air_purifier", "sw", 17, 7)
        .background("terminal", "black", "normal");
    },
  },
  {
    name: "Corporate HQ",
    description: "A 24×20 headquarters: three rows of oak desks, glass-walled Planning and boardroom, a break room and a grand marble Reception.",
    width: 24,
    height: 20,
    type: "corporate",
    build: (b) => {
      b.floor("floor_carpet", 0, 0, 23, 19)
        .floor("floor_pinstripe_carpet", 14, 5, 23, 10)
        .floor("floor_marble_veins", 14, 11, 23, 19)
        .floor("floor_honed_limestone", 0, 15, 13, 19)
        .walls("fluted_plaster", "fluted_plaster", { row: every(3), col: every(3) })
        .room("engineering", 0, 0, 12, 8)
        .room("planning", 14, 0, 23, 4)
        .room("conference", 14, 5, 23, 10)
        .room("research", 0, 9, 7, 14)
        .room("lounge", 8, 9, 13, 14)
        .room("break", 0, 15, 13, 19)
        .room("entrance", 14, 11, 23, 19);
      // Glass walls: a column run between the desks and the meeting rooms, row runs between Planning, the boardroom and Reception.
      b.vWall("frosted_glass_block", 13, 0, 3, [2])
        .corner("frosted_glass_block", 13, 4)
        .vWall("frosted_glass_block", 13, 5, 9, [5])
        .corner("frosted_glass_block", 13, 10)
        .hWall("frosted_glass_block", 4, 14, 23, [21])
        .hWall("frosted_glass_block", 10, 14, 23, [18, 22]);
      // Engineering: three rows of five oak desks, with aisles at both ends.
      for (const y of [0, 3, 6]) b.desksSw("workstation_oak", "task_chair", 2, y, 5);
      // Planning: two tables and a whiteboard.
      b.meeting(15, 1, "cantilever_chair")
        .meeting(20, 1, "cantilever_chair")
        .put("whiteboard", "sw", 18, 0)
        // Boardroom: two tables joined, ten chairs. A chair is entered from its front or side, never across its back
        // or another seat, so the far side keeps only its two end chairs.
        .put("tv", "sw", 17, 5);
      b.put("meeting_table", "sw", 16, 7).put("meeting_table", "sw", 18, 7);
      for (const x of [16, 19]) b.put("channel_back_chair", "sw", x, 6);
      for (let x = 16; x <= 19; x++) b.put("channel_back_chair", "ne", x, 9);
      b.put("channel_back_chair", "se", 15, 7)
        .put("channel_back_chair", "se", 15, 8)
        .put("channel_back_chair", "nw", 20, 7)
        .put("channel_back_chair", "nw", 20, 8);
      // Library.
      for (let y = 10; y <= 13; y++) b.put("bookshelf", "se", 0, y);
      for (let x = 2; x <= 6; x++) b.put("bookshelf", "sw", x, 9);
      b.put("reading_desk", "sw", 3, 12)
        .put("chair", "ne", 3, 13)
        .put("chair", "ne", 4, 13)
        .put("reading_desk", "sw", 5, 12)
        .put("chair", "ne", 5, 13)
        .put("chair", "ne", 6, 13)
        // Lounge.
        .put("sofa_pair", "sw", 9, 10)
        .put("coffee_table", "sw", 9, 12)
        .put("tufted_club_chair", "nw", 12, 11)
        .put("tufted_club_chair", "nw", 12, 12)
        .put("snake_plant", "sw", 8, 9)
        // Break room.
        .put("microwave", "sw", 1, 15)
        .put("electric_kettle", "sw", 2, 15)
        .put("coffee_machine", "sw", 3, 15)
        .put("round_cafe_table", "sw", 2, 17)
        .put("windsor_chair", "se", 1, 17)
        .put("windsor_chair", "nw", 3, 17)
        .put("round_cafe_table", "sw", 6, 17)
        .put("windsor_chair", "se", 5, 17)
        .put("windsor_chair", "nw", 7, 17)
        .put("mini_fridge", "sw", 12, 15)
        .put("water_cooler", "sw", 13, 15)
        // Reception.
        .put("reception_desk", "sw", 18, 13)
        .put("waiting_bench", "sw", 15, 16)
        .put("waiting_bench", "sw", 20, 16)
        .put("monstera_planter", "sw", 14, 11)
        .put("snake_plant", "sw", 23, 11)
        .put("freestanding_banner", "sw", 17, 11)
        .background("skyline", "night");
    },
  },
  {
    name: "Open Bullpen",
    description: "A 28×20 open-plan floor for a big team: four banks of back-to-back desks, walkways, a coffee hub and a long boardroom table.",
    width: 28,
    height: 20,
    type: "startup",
    build: (b) => {
      b.floor("floor_brushed_concrete", 0, 0, 27, 19)
        .floor("floor_wood", 1, 1, 18, 5)
        .floor("floor_wood", 1, 7, 18, 10)
        .floor("floor_walk", 19, 0, 19, 19)
        .floor("floor_walk", 0, 11, 18, 11)
        .floor("floor_terrazzo", 20, 0, 27, 6)
        .floor("floor_patchwork_carpet", 9, 12, 18, 19)
        .walls("glazed_brick", "glazed_brick", { row: every(3), col: every(3) })
        .room("engineering", 0, 0, 18, 10)
        .room("break", 20, 0, 27, 6)
        .room("conference", 20, 7, 27, 12)
        .room("research", 0, 12, 8, 19)
        .room("lounge", 9, 12, 18, 19)
        .room("entrance", 20, 13, 27, 19);
      // Four rows of eight desks: two back-to-back banks, with an aisle behind every row of chairs.
      b.desksNe("workstation_slate", "task_chair", 2, 3, 8)
        .desksSw("workstation_slate", "task_chair", 2, 4, 8)
        .desksNe("workstation_slate", "task_chair", 2, 8, 8)
        .desksSw("workstation_slate", "task_chair", 2, 9, 8)
        // Coffee hub.
        .put("bistro_counter", "sw", 21, 0)
        .put("bistro_counter", "sw", 22, 0)
        .put("espresso_grinder", "sw", 23, 0)
        .put("coffee_machine", "sw", 24, 0)
        .put("microwave", "sw", 25, 0)
        .put("mini_fridge", "sw", 26, 0)
        .put("round_cafe_table", "sw", 22, 3)
        .put("hairpin_stool", "se", 21, 3)
        .put("hairpin_stool", "nw", 23, 3)
        .put("round_cafe_table", "sw", 25, 3)
        .put("hairpin_stool", "se", 24, 3)
        .put("hairpin_stool", "nw", 26, 3)
        // Boardroom.
        .put("meeting_table", "sw", 22, 8)
        .put("meeting_table", "sw", 24, 8);
      for (let x = 22; x <= 25; x++) b.put("molded_shell_chair", "sw", x, 7).put("molded_shell_chair", "ne", x, 10);
      b.put("molded_shell_chair", "se", 21, 8)
        .put("molded_shell_chair", "se", 21, 9)
        .put("molded_shell_chair", "nw", 26, 8)
        .put("molded_shell_chair", "nw", 26, 9);
      // Library.
      for (let y = 13; y <= 18; y++) b.put("bookshelf", "se", 0, y);
      b.put("reading_desk", "sw", 3, 13)
        .put("chair", "ne", 3, 14)
        .put("chair", "ne", 4, 14)
        .put("reading_desk", "sw", 5, 13)
        .put("chair", "ne", 5, 14)
        .put("chair", "ne", 6, 14)
        .put("reading_desk", "sw", 3, 16)
        .put("chair", "ne", 3, 17)
        .put("chair", "ne", 4, 17)
        .put("globe", "sw", 8, 19)
        // Lounge.
        .put("sofa_pair", "sw", 10, 13)
        .put("sofa_pair", "sw", 13, 13)
        .put("coffee_table", "sw", 11, 15)
        .put("bean_bag", "sw", 16, 13)
        .put("bean_bag", "sw", 17, 14)
        .put("arcade", "sw", 18, 12)
        .put("game_console", "sw", 12, 17)
        .put("papasan_chair", "nw", 18, 16)
        // Reception.
        .put("reception_desk", "sw", 23, 14)
        .put("waiting_bench", "sw", 21, 17)
        .put("monstera_planter", "sw", 20, 13)
        .put("snake_plant", "sw", 27, 13)
        .background("metro", "graphite");
    },
  },
  {
    name: "Maker Workshop",
    description: "A 16×12 hardware maker space: test benches with a laser cutter and 3D printer, plain desks, and a cork-floored Lounge.",
    width: 16,
    height: 12,
    type: "lab",
    build: (b) =>
      b
        .floor("floor_ribbed_rubber", 0, 0, 15, 11)
        .floor("floor_diamond_plate", 0, 0, 7, 4)
        .floor("floor_cork", 5, 5, 10, 11)
        .floor("floor_running_bond_brick", 11, 5, 15, 11)
        .walls("pegboard", "plywood_seams", { row: every(4), col: every(4) })
        .room("testing", 0, 0, 7, 4)
        .room("engineering", 8, 0, 15, 4)
        .room("conference", 0, 5, 4, 8)
        .room("research", 0, 9, 4, 11)
        .room("lounge", 5, 5, 10, 11)
        .room("entrance", 11, 5, 15, 11)
        // Workshop benches and machines.
        .put("printer_3d", "sw", 0, 0)
        .put("test_bench", "sw", 1, 0)
        .put("shop_step_stool", "ne", 1, 1)
        .put("shop_step_stool", "ne", 2, 1)
        .put("laser_cutter", "sw", 3, 0)
        .put("test_bench", "sw", 4, 0)
        .put("shop_step_stool", "ne", 4, 1)
        .put("shop_step_stool", "ne", 5, 1)
        .put("soldering_station", "sw", 6, 0)
        .put("filament_dryer", "sw", 7, 0)
        .put("tool_pegboard_stand", "se", 0, 3)
        .put("compact_workbench", "sw", 3, 3)
        .put("vinyl_cutter", "sw", 6, 3)
        .put("pcb_placement_station", "sw", 7, 2)
        // Engineering.
        .desksSw("workstation", "task_chair", 9, 0, 3)
        .put("oscilloscope", "sw", 15, 0)
        // Meeting room.
        .meeting(1, 6, "folding_chair")
        // Library.
        .put("card_catalog", "sw", 3, 9)
        .put("bookshelf", "se", 0, 10)
        .put("bookshelf", "se", 0, 11)
        .put("cross_brace_chair", "ne", 3, 11)
        // Lounge.
        .put("floor_fan", "sw", 5, 5)
        .put("sofa_pair", "sw", 6, 6)
        .put("bean_bag", "sw", 9, 6)
        .put("mini_fridge", "sw", 10, 5)
        .put("armchair", "ne", 8, 10)
        .put("coffee_table", "sw", 7, 9)
        // Reception.
        .put("step_ladder", "sw", 11, 5)
        .put("umbrella_stand", "sw", 15, 5)
        .background("honeycomb", "gold"),
  },
  {
    name: "Zen Retreat",
    description: "A 14×14 calm retreat: tatami and bamboo floors, floor cushions at low desks, a sand-garden Lounge and lantern-lit paths.",
    width: 14,
    height: 14,
    type: "studio",
    build: (b) => {
      b.floor("floor_tatami_panels", 0, 0, 13, 13)
        .floor("floor_bamboo_strips", 7, 0, 13, 4)
        .floor("floor_honed_limestone", 6, 5, 13, 9)
        .floor("floor_irregular_flagstone", 0, 10, 13, 13)
        .walls("woven_cane", "translucent_ribs", { row: every(3), col: every(3) })
        .room("engineering", 0, 0, 6, 4)
        .room("research", 7, 0, 13, 4)
        .room("conference", 0, 5, 5, 9)
        .room("lounge", 6, 5, 13, 9)
        .room("entrance", 0, 10, 13, 13)
        // Engineering: low oak desks with floor cushions.
        .put("bonsai", "sw", 0, 0)
        .desksSw("workstation_oak", "floor_cushion", 1, 0, 1)
        .desksSw("workstation_oak", "floor_cushion", 4, 0, 1)
        .put("paper_lantern_stand", "sw", 6, 0)
        .put("fern_pedestal", "sw", 3, 3);
      // Library: a shelf wall and a reading desk.
      for (let x = 8; x <= 12; x++) b.put("bookshelf", "sw", x, 0);
      b.put("hourglass_stand", "sw", 13, 0)
        .put("reading_desk", "sw", 9, 3)
        .put("floor_cushion", "ne", 9, 4)
        .put("floor_cushion", "ne", 10, 4)
        // Meeting room.
        .meeting(2, 6, "floor_cushion")
        .put("paper_lantern_stand", "sw", 0, 5)
        // Garden lounge.
        .put("bonsai", "sw", 7, 5)
        .put("sand_garden", "sw", 9, 7)
        .put("moss_terrarium", "sw", 13, 5)
        .put("papasan_chair", "sw", 8, 5)
        .put("wicker_lounge_chair", "nw", 12, 7)
        .put("driftwood_sculpture", "sw", 6, 9)
        // Entrance path.
        .put("paper_lantern_stand", "sw", 0, 10)
        .put("paper_lantern_stand", "sw", 13, 10)
        .put("umbrella_stand", "sw", 0, 13)
        .background("grove", "sage");
    },
  },
];
