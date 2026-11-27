import { describe, expect, it } from "vitest";
import { asLayout } from "./format";
import { newOffice } from "./presets";
import { officeToDoc } from "./resolve";
import { friendlyError, rectBetween, roomStatus, roomsOverlap, spotsFor } from "./rooms";
import type { Facing, PlacedAsset, Room, SandboxOffice } from "./types";

let uid = 0;
const put = (asset: string, tx: number, ty: number, facing: Facing = "sw"): PlacedAsset => ({ uid: ++uid, asset, facing, tx, ty });
const room = (area: Room["area"], tx: number, ty: number, w: number, h: number): Room => ({ area, tx, ty, w, h });

/** A 12×12 blank office (walls on row 0 and column 0) with these assets and rooms. */
function office(assets: PlacedAsset[], rooms: Room[]): SandboxOffice {
  return { ...newOffice("rooms", 12, 12, "blank"), assets, rooms, nextUid: 1000 };
}

const spotsOf = (o: SandboxOffice) => spotsFor(officeToDoc(o));

/** Every required room, each with a seat, round a free middle: a usable layout. */
function readyOffice(): SandboxOffice {
  return office(
    [
      put("task_chair", 8, 3, "ne"),
      put("task_chair", 3, 7, "sw"),
      put("task_chair", 2, 3, "sw"),
      put("bookshelf", 4, 1, "sw"),
      put("armchair", 7, 7, "nw"),
    ],
    [
      room("engineering", 7, 1, 4, 4),
      room("research", 1, 1, 5, 4),
      room("conference", 1, 6, 4, 4),
      room("lounge", 6, 6, 3, 3),
      room("entrance", 9, 9, 3, 3),
    ],
  );
}

describe("My Office rooms", () => {
  it("makes_a_seat_in_a_room_a_spot_facing_the_seats_way", () => {
    const spots = spotsOf(office([put("task_chair", 5, 5, "sw")], [room("engineering", 4, 4, 3, 3)]));
    expect(spots).toEqual([{ area: "engineering", tx: 5, ty: 5, facing: "sw", anim: "coding" }]);
  });

  it("gives_library_seats_the_read_role_and_shelves_a_look_spot_facing_them", () => {
    const spots = spotsOf(office([put("bookshelf", 3, 2, "sw"), put("task_chair", 5, 3, "ne")], [room("research", 1, 1, 6, 5)]));
    // The shelf faces sw (+y), so its front cell is (3, 3) and the reader there faces ne, back at it.
    expect(spots).toContainEqual({ area: "research", tx: 3, ty: 3, facing: "ne", anim: "researching", role: "look" });
    expect(spots).toContainEqual({ area: "research", tx: 5, ty: 3, facing: "ne", anim: "reading", role: "read" });
    expect(spots).toHaveLength(2);
  });

  it("makes_each_sofa_half_a_lounge_spot", () => {
    const spots = spotsOf(office([put("sofa_pair", 2, 6, "sw")], [room("lounge", 1, 5, 5, 4)]));
    expect(spots.map((s) => [s.tx, s.ty, s.facing, s.anim])).toEqual([
      [2, 6, "sw", "resting"],
      [3, 6, "sw", "resting"],
    ]);
  });

  it("puts_reception_spots_on_its_front_most_free_cells_first_and_at_most_four", () => {
    // The reception desk blocks (10, 11) and (11, 11): the front corner is taken, so the door moves back.
    const spots = spotsOf(office([put("reception_desk", 10, 11, "sw")], [room("entrance", 8, 8, 4, 4)]));
    expect(spots.every((s) => s.area === "entrance" && s.anim === "spawn" && s.facing === "ne")).toBe(true);
    expect(spots).toHaveLength(4);
    // By tx + ty, the larger first; a tie goes to the larger ty.
    expect(spots.map((s) => [s.tx, s.ty])).toEqual([
      [11, 10],
      [9, 11],
      [10, 10],
      [11, 9],
    ]);
  });

  it("skips_seats_outside_rooms_on_walls_and_in_reception", () => {
    const spots = spotsOf(
      office(
        // On a wall cell (row 0 blocks), outside every room, and inside Reception: none is a seat spot.
        [put("task_chair", 3, 0, "sw"), put("task_chair", 6, 6, "sw"), put("task_chair", 10, 10, "sw")],
        [room("engineering", 1, 0, 4, 3), room("entrance", 9, 9, 3, 3)],
      ),
    );
    expect(spots.filter((s) => s.area === "engineering")).toEqual([]);
    expect(spots.some((s) => s.tx === 10 && s.ty === 10)).toBe(false);
  });

  it("passes_the_live_office_check_once_every_required_room_has_a_spot", () => {
    const result = asLayout(officeToDoc(readyOffice()));
    expect("errors" in result ? result.errors : []).toEqual([]);
    if (!("map" in result)) return;
    // The live office takes the first entrance spot as the door: the front corner of Reception.
    expect(result.map.interactions.find((p) => p.area === "entrance")).toMatchObject({ tx: 11, ty: 11 });
  });

  it("names_the_missing_room_when_one_is_not_marked", () => {
    const o = readyOffice();
    const result = asLayout(officeToDoc({ ...o, rooms: o.rooms.filter((r) => r.area !== "lounge") }));
    expect("errors" in result).toBe(true);
    if (!("errors" in result)) return;
    expect(result.errors).toContain('no "lounge" area');
    expect(friendlyError('no "lounge" area')).toBe("no Lounge area");
  });

  it("counts_spots_per_room_for_the_checklist", () => {
    const o = readyOffice();
    const status = roomStatus(o.rooms, spotsOf(o));
    const line = (id: string) => status.find((s) => s.kind.id === id)!;
    expect(line("engineering").spots).toBe(1);
    expect(line("research").spots).toBe(2);
    expect(line("planning").room).toBeUndefined();
    expect(status.filter((s) => s.kind.required).map((s) => s.kind.id)).toEqual(["entrance", "engineering", "conference", "research", "lounge"]);
  });

  it("draws_rectangles_either_way_and_finds_overlaps_with_other_rooms_only", () => {
    expect(rectBetween("lounge", { tx: 5, ty: 2 }, { tx: 2, ty: 4 })).toEqual({ area: "lounge", tx: 2, ty: 2, w: 4, h: 3 });
    const rooms = [room("lounge", 2, 2, 4, 3)];
    expect(roomsOverlap(rooms, room("engineering", 5, 4, 2, 2))?.area).toBe("lounge");
    expect(roomsOverlap(rooms, room("engineering", 6, 2, 2, 2))).toBeUndefined();
    // Drawing the Lounge again over itself moves it; it does not overlap itself.
    expect(roomsOverlap(rooms, room("lounge", 3, 3, 2, 2))).toBeUndefined();
  });

  it("says_layout_errors_with_room_names", () => {
    expect(friendlyError("the research point at 3,4 cannot be reached from the entrance")).toBe("A Library spot at 3,4 cannot be reached from Reception");
    expect(friendlyError('area "conference" has no interaction point')).toBe("area Meeting room has no interaction point");
  });
});
