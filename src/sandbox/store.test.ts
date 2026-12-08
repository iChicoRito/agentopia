import { beforeEach, describe, expect, it } from "vitest";
import { AGENTOPIA_PATTERN, DEFAULT_BACKGROUND } from "../office/backgrounds";
import { ASSETS, assetById } from "./catalog";
import { useSandbox, takeLanded, takeRemoved } from "./store";
import type { Background, CatalogAsset, PlacedAsset, SandboxOffice, Tool, WallPaint } from "./types";

const fresh = (assets: PlacedAsset[] = [], width = 6, height = 5): SandboxOffice => ({
  name: "test",
  type: "blank",
  width,
  height,
  floor: Array(width * height).fill("floor_wood"),
  walls: Array<WallPaint | null>(width * height).fill(null),
  assets,
  nextUid: 100,
  rooms: [],
});

const open = (assets: PlacedAsset[] = []) => useSandbox.getState().open(fresh(assets), false);
const state = () => useSandbox.getState();
const labelOf = (a: CatalogAsset) => assetById(a.id)?.label ?? a.id;

/** A 2×1 object: the footprint that changes shape when it turns. */
const desk = ASSETS.find((a) => a.id === "workstation_oak") ?? ASSETS.find((a) => a.layer === "object" && a.views.sw?.w === 2)!;

/** Two assets of one family, for the brush. */
function familyPair(): [CatalogAsset, CatalogAsset] {
  const byFamily = new Map<string, CatalogAsset[]>();
  for (const a of ASSETS) {
    if (!a.family || !a.views.sw) continue;
    const list = byFamily.get(a.family);
    if (list) list.push(a);
    else byFamily.set(a.family, [a]);
  }
  for (const list of byFamily.values()) {
    const oneTile = list.filter((a) => a.views.sw?.w === 1 && a.views.sw?.h === 1);
    if (oneTile.length >= 2) return [oneTile[0], oneTile[1]];
  }
  for (const list of byFamily.values()) if (list.length >= 2) return [list[0], list[1]];
  throw new Error("the catalog has no two assets of one family");
}

/** An asset of another family, for the brush's hint. */
function stranger(a: CatalogAsset): CatalogAsset {
  const hit = ASSETS.find((b) => b.views.sw && b.family !== a.family);
  if (!hit) throw new Error("the catalog has only one family");
  return hit;
}

const placed = (a: CatalogAsset, tx: number, ty: number, uid = 1): PlacedAsset => ({ uid, asset: a.id, facing: "sw", tx, ty });

beforeEach(() => {
  useSandbox.setState({ office: null, savedName: null, dirty: false, tool: { kind: "select" }, ghost: null, cursor: null, status: "" });
});

describe("open and saved", () => {
  it("opens a fresh office with no ghost and no dirt", () => {
    const office = fresh();
    useSandbox.getState().open(office, false);
    expect(state().office).toBe(office);
    expect(state().savedName).toBeNull();
    expect(state().dirty).toBe(false);
    expect(state().tool).toEqual({ kind: "select" });
    expect(state().ghost).toBeNull();
    expect(state().cursor).toBeNull();
    expect(state().status).toBe("");
  });

  it("takes the saved name from a loaded file", () => {
    useSandbox.getState().open(fresh(), true);
    expect(state().savedName).toBe("test");
  });

  it("saved renames the office and clears the dirt", () => {
    open();
    state().setTool({ kind: "floor", material: "floor_carpet" });
    state().press(2, 2);
    expect(state().dirty).toBe(true);
    state().saved("renamed");
    expect(state().office?.name).toBe("renamed");
    expect(state().savedName).toBe("renamed");
    expect(state().dirty).toBe(false);
  });
});

describe("placing", () => {
  it("follows the centre, parks on a press and commits", () => {
    open();
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    expect(state().ghost).toMatchObject({ tx: 3, ty: 2, parked: false, editing: null, facing: "sw" });
    expect(state().ghost?.check.ok).toBe(true);

    state().press(1, 1);
    expect(state().ghost?.parked).toBe(true);
    state().confirm();
    expect(state().office?.assets).toHaveLength(1);
    expect(state().office?.assets[0]).toMatchObject({ uid: 100, asset: desk.id, facing: "sw", tx: 1, ty: 1 });
    expect(state().office?.nextUid).toBe(101);
    expect(state().dirty).toBe(true);
    // The fresh ghost sits on the cell just filled, so a red one says why instead of the good news.
    expect(state().status).toBe(state().ghost?.check.reason);
    // still placing the same asset, from the same cell
    expect(state().tool).toEqual({ kind: "place", asset: desk.id, facing: "sw" });
    expect(state().ghost).toMatchObject({ asset: desk.id, facing: "sw", tx: 1, ty: 1, parked: false, editing: null });
    // the just-placed asset is under it, so the fresh ghost re-checks against itself
    expect(state().ghost?.check.ok).toBe(false);

    state().press(4, 3);
    state().confirm();
    expect(state().office?.assets).toHaveLength(2);
    expect(state().office?.assets[1]).toMatchObject({ uid: 101, tx: 4, ty: 3 });
  });

  it("does nothing on an invalid confirm", () => {
    open();
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    state().press(5, 1);
    expect(state().ghost?.check.reason).toBe("Outside the office");
    state().confirm();
    expect(state().office?.assets).toEqual([]);
    expect(state().office?.nextUid).toBe(100);
    expect(state().ghost).not.toBeNull();
  });

  it("refuses a confirm that would overlap", () => {
    open([placed(desk, 1, 1)]);
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    state().press(1, 1);
    expect(state().ghost?.check.ok).toBe(false);
    state().confirm();
    expect(state().office?.assets).toHaveLength(1);
  });

  it("turns the ghost to a facing the asset has", () => {
    open();
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    state().rotate();
    expect(state().ghost?.facing).toBe("nw");
    expect(state().ghost?.check.ok).toBe(true);
  });

  it("nudges and parks the ghost", () => {
    open();
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    state().nudge(1, 1);
    expect(state().ghost).toMatchObject({ tx: 4, ty: 3, parked: true });
  });

  it("cancels to the select tool", () => {
    open();
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    state().cancel();
    expect(state().ghost).toBeNull();
    expect(state().tool).toEqual({ kind: "select" });
  });
});

describe("moving a placed asset", () => {
  it("edit then cancel leaves it untouched", () => {
    const asset = placed(desk, 1, 1);
    open([asset]);
    state().edit(1, 1);
    expect(state().ghost).toMatchObject({ editing: 1, tx: 1, ty: 1, parked: true });
    expect(state().ghost?.check.ok).toBe(true);

    state().nudge(2, 0);
    expect(state().ghost).toMatchObject({ tx: 3, ty: 1 });
    state().cancel();

    expect(state().office?.assets).toEqual([asset]);
    expect(state().tool).toEqual({ kind: "select" });
    expect(state().dirty).toBe(false);
  });

  it("edit, move then confirm puts it in one new place", () => {
    open([placed(desk, 1, 1)]);
    state().edit(1, 1);
    state().nudge(2, 1);
    state().confirm();

    expect(state().office?.assets).toHaveLength(1);
    expect(state().office?.assets[0]).toMatchObject({ uid: 1, tx: 3, ty: 2 });
    expect(state().tool).toEqual({ kind: "select" });
    expect(state().ghost).toBeNull();
    expect(state().dirty).toBe(true);
    expect(state().status).toBe("Moved " + labelOf(desk));
  });

  it("edit then remove drops the asset", () => {
    open([placed(desk, 1, 1), placed(desk, 4, 1, 2)]);
    state().edit(4, 1);
    expect(state().ghost?.editing).toBe(2);
    state().remove();
    expect(state().office?.assets.map((a) => a.uid)).toEqual([1]);
    expect(state().ghost).toBeNull();
    expect(state().tool).toEqual({ kind: "select" });
    expect(state().status).toBe("Removed " + labelOf(desk));
  });

  it("says when there is nothing on the cell and keeps the ghost", () => {
    open();
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    state().press(1, 1);
    const parked = state().ghost;
    state().edit(4, 3); // a right-click to look around must not drop the parked placement
    expect(state().status).toBe("Nothing to edit here");
    expect(state().ghost).toBe(parked);
  });
});

describe("brushes", () => {
  it("paints a floor cell and its edges only", () => {
    open();
    state().setTool({ kind: "floor", material: "floor_carpet" });
    state().press(2, 2);
    expect(state().office?.floor[2 * 6 + 2]).toBe("floor_carpet");
    expect(state().office?.floor[0]).toBe("floor_wood");
    state().press(-1, 2);
    state().press(6, 2);
    expect(state().office?.floor.filter((f) => f === "floor_carpet")).toHaveLength(1);
  });

  it("paints a wall on a back-wall cell and refuses an interior one", () => {
    open();
    state().setTool({ kind: "wall", theme: "research", window: true });
    state().press(3, 0);
    expect(state().office?.walls[3]).toEqual({ theme: "research", window: true });

    state().press(3, 3);
    expect(state().status).toBe("Walls stand only on the back rows");
    expect(state().office?.walls[3 * 6 + 3]).toBeNull();
  });

  it("repaints an asset of the same family", () => {
    const [a, b] = familyPair();
    open([placed(a, 1, 1)]);
    state().setTool({ kind: "paint", asset: b.id });
    state().press(1, 1);
    expect(state().office?.assets).toHaveLength(1);
    expect(state().office?.assets[0]).toMatchObject({ asset: b.id, uid: 1, tx: 1, ty: 1 });
    expect(state().status).toBe("Repainted " + labelOf(b));
    expect(state().dirty).toBe(true);
  });

  it("leaves an asset of another family alone", () => {
    const [a, b] = familyPair();
    const other = stranger(b);
    open([placed(a, 1, 1)]);
    state().setTool({ kind: "paint", asset: other.id });
    state().press(1, 1);
    expect(state().office?.assets[0].asset).toBe(a.id);
    expect(state().status).not.toBe("");
    expect(state().dirty).toBe(false);
  });

  it("paints nothing when the cell already holds that value", () => {
    open();
    state().setTool({ kind: "floor", material: "floor_wood" });
    state().press(2, 2); // the floor is already wood
    expect(state().dirty, "a click that paints nothing is no change").toBe(false);

    state().setTool({ kind: "wall", theme: "research", window: true });
    state().press(3, 0);
    expect(state().dirty).toBe(true);
    state().saved("test");
    state().setTool({ kind: "wall", theme: "research", window: true });
    state().press(3, 0); // the same wall again: no change
    expect(state().dirty, "a click that paints nothing is no change").toBe(false);
  });
});

describe("stroke", () => {
  it("paints each cell once per stroke", () => {
    open();
    state().setTool({ kind: "floor", material: "floor_carpet" });

    state().press(2, 2);
    const afterPress = state().office!.floor;
    state().drag(2, 2);
    expect(state().office!.floor, "the press already painted it").toBe(afterPress);

    state().drag(2, 3);
    const afterDrag = state().office!.floor;
    expect(afterDrag[3 * 6 + 2]).toBe("floor_carpet");
    state().drag(2, 3);
    expect(state().office!.floor, "the stroke already painted it").toBe(afterDrag);

    // A new press starts a new stroke: prove it by content, not by the array's identity.
    state().setTool({ kind: "floor", material: "floor_wood" });
    state().press(2, 3);
    expect(state().office!.floor[3 * 6 + 2], "a new press starts a new stroke").toBe("floor_wood");
  });

  it("paints the cells a fast drag skipped, not a dotted trail", () => {
    open();
    state().setTool({ kind: "floor", material: "floor_carpet" });
    state().press(1, 1);
    state().drag(5, 1); // one sample, four cells away: Bresenham fills 2–4
    for (let tx = 1; tx <= 5; tx++) expect(state().office!.floor[1 * 6 + tx]).toBe("floor_carpet");
  });

  it("does not paint on a drag with no press before it", () => {
    open();
    state().setTool({ kind: "floor", material: "floor_carpet" });
    state().drag(2, 2); // a sweep in from the asset panel never pressed the canvas
    expect(state().office!.floor[2 * 6 + 2]).toBe("floor_wood");
    expect(state().dirty).toBe(false);
  });

  it("does not paint on a drag with a placement tool", () => {
    open();
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    state().drag(2, 2);
    expect(state().office!.floor[2 * 6 + 2]).toBe("floor_wood");
    expect(state().dirty).toBe(false);
  });
});

describe("hover", () => {
  it("drags an unparked ghost along and leaves a parked one put", () => {
    open();
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    state().hover({ tx: 1, ty: 1 });
    expect(state().ghost).toMatchObject({ tx: 1, ty: 1 });
    state().press(1, 1);
    state().hover({ tx: 3, ty: 3 });
    expect(state().ghost).toMatchObject({ tx: 1, ty: 1, parked: true });
    state().hover(null);
    expect(state().cursor).toBeNull();
    expect(state().ghost).not.toBeNull();
  });
});

describe("the status line explains a red ghost", () => {
  it("shows the reason while red and clears it when the ghost turns green", () => {
    open([placed(desk, 1, 1)]);
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    state().hover({ tx: 1, ty: 1 }); // over the placed desk
    expect(state().ghost?.check.ok).toBe(false);
    expect(state().status, "a red ghost says why").toBe(state().ghost?.check.reason);

    state().hover({ tx: 1, ty: 3 }); // free floor
    expect(state().ghost?.check.ok).toBe(true);
    expect(state().status, "the reason goes when the ghost is fine again").toBe("");
  });

  it("keeps another message when the ghost is fine", () => {
    open();
    useSandbox.setState({ status: "Saved" });
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    expect(state().ghost?.check.ok).toBe(true);
    expect(state().status, "a fine ghost does not clobber another message").toBe("Saved");
  });
});

describe("tools", () => {
  it("drops an open edit when the tool changes", () => {
    open([placed(desk, 1, 1)]);
    state().edit(1, 1);
    state().setTool({ kind: "floor", material: "floor_carpet" });
    expect(state().ghost).toBeNull();
    expect(state().office?.assets[0]).toMatchObject({ tx: 1, ty: 1 });
  });

  it("creates a ghost where the cursor is", () => {
    open();
    state().hover({ tx: 2, ty: 3 });
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    expect(state().ghost).toMatchObject({ tx: 2, ty: 3 });
  });

  it("select only clears the status", () => {
    open();
    useSandbox.setState({ status: "hello" });
    state().setTool({ kind: "select" } as Tool);
    state().press(1, 1);
    expect(state().status).toBe("");
    expect(state().dirty).toBe(false);
  });
});

describe("the landing signal (hop and smoke)", () => {
  it("reports a new asset exactly once", () => {
    open();
    expect(takeLanded(), "nothing placed yet").toBeNull();
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    state().press(1, 1);
    state().confirm();
    const uid = state().office!.assets[0].uid;
    expect(takeLanded(), "the scene hops the new asset and puffs smoke").toEqual({ uid, moved: false });
    expect(takeLanded(), "and only once").toBeNull();
  });

  it("reports a confirmed move as moved, and never an opened office", () => {
    open([placed(desk, 1, 1)]);
    expect(takeLanded(), "an open is not a placement").toBeNull();
    const uid = state().office!.assets[0].uid;
    state().edit(1, 1);
    state().press(4, 3);
    state().confirm();
    expect(state().office?.assets[0]).toMatchObject({ tx: 4, ty: 3 });
    expect(takeLanded(), "a move puffs smoke but does not hop").toEqual({ uid, moved: true });
  });

  it("reports nothing for a move that was put back", () => {
    open([placed(desk, 1, 1)]);
    state().edit(1, 1);
    state().cancel();
    expect(takeLanded()).toBeNull();
  });
});

describe("the background", () => {
  it("is part of the office and saves like any change", () => {
    open();
    state().setBackground({ pattern: "stars", tint: "ember", motion: "slow" });
    expect(state().office?.background).toEqual({ pattern: "stars", tint: "ember", motion: "slow" });
    expect(state().dirty).toBe(true);
    expect(state().status).toBe("Background: Starfield");
  });

  it("does not mark the office changed when the same background is picked again", () => {
    open();
    state().setBackground({ pattern: "rain", tint: "night", motion: "normal" });
    useSandbox.setState({ dirty: false });
    state().setBackground({ pattern: "rain", tint: "night", motion: "normal" });
    expect(state().dirty).toBe(false);
  });

  it("keeps the Agentopia theme as part of the choice", () => {
    open();
    state().setBackground({ pattern: AGENTOPIA_PATTERN, tint: "night", motion: "slow", theme: "active" });
    expect(state().office?.background).toEqual({ pattern: AGENTOPIA_PATTERN, tint: "night", motion: "slow", theme: "active" });
    expect(state().status).toBe("Background: Agentopia");
    useSandbox.setState({ dirty: false });
    state().setBackground({ pattern: AGENTOPIA_PATTERN, tint: "night", motion: "slow", theme: "ember" });
    expect(state().dirty).toBe(true);
    expect(state().office?.background?.theme).toBe("ember");
  });

  it("updates the particle amount live", () => {
    open();
    state().setBackground({ pattern: AGENTOPIA_PATTERN, tint: "night", motion: "slow", theme: "active" });
    useSandbox.setState({ dirty: false });
    state().setBackground({ pattern: AGENTOPIA_PATTERN, tint: "night", motion: "slow", theme: "active", particles: 0 });
    expect(state().office?.background?.particles).toBe(0);
    expect(state().dirty).toBe(true);
  });

  it("applies a variant-only change", () => {
    open();
    state().setBackground({ pattern: AGENTOPIA_PATTERN, tint: "night", motion: "slow", theme: "active" });
    useSandbox.setState({ dirty: false });
    state().setBackground({ pattern: AGENTOPIA_PATTERN, tint: "night", motion: "slow", theme: "active", variant: "scene" });
    expect(state().office?.background?.variant).toBe("scene");
    expect(state().dirty).toBe(true);
  });

  it("treats the same variant picked again as no change", () => {
    open();
    state().setBackground({ pattern: AGENTOPIA_PATTERN, tint: "night", motion: "slow", theme: "active", variant: "scene" });
    useSandbox.setState({ dirty: false });
    state().setBackground({ pattern: AGENTOPIA_PATTERN, tint: "night", motion: "slow", theme: "active", variant: "scene" });
    expect(state().dirty).toBe(false);
  });

  it("treats undefined and gradient as the same variant", () => {
    open();
    state().setBackground({ pattern: AGENTOPIA_PATTERN, tint: "night", motion: "slow", theme: "active" });
    useSandbox.setState({ dirty: false });
    state().setBackground({ pattern: AGENTOPIA_PATTERN, tint: "night", motion: "slow", theme: "active", variant: "gradient" });
    expect(state().dirty).toBe(false);
  });
});

describe("moving a lifted asset with a click", () => {
  it("edit, then press on another free cell, then confirm", () => {
    open([placed(desk, 1, 1)]);
    state().edit(1, 1);
    expect(state().ghost).toMatchObject({ editing: 1, tx: 1, ty: 1, parked: true });

    // A right-click edit leaves the tool on Select; the click must still move the ghost.
    expect(state().tool).toEqual({ kind: "select" });
    state().press(4, 3);
    expect(state().ghost).toMatchObject({ editing: 1, tx: 4, ty: 3, parked: true });
    expect(state().ghost?.check.ok).toBe(true);

    state().confirm();
    expect(state().office?.assets).toHaveLength(1);
    expect(state().office?.assets[0]).toMatchObject({ uid: 1, tx: 4, ty: 3 });
    expect(state().office?.nextUid).toBe(100);
    expect(state().tool).toEqual({ kind: "select" });
    expect(state().ghost).toBeNull();
  });

  it("a click on a cell it cannot reach leaves the move invalid instead of committing", () => {
    open([placed(desk, 1, 1)]);
    state().edit(1, 1);
    state().press(5, 1); // a 2-wide desk at x=5 hangs off the 6-wide office
    expect(state().ghost?.check.ok).toBe(false);
    expect(state().ghost?.check.reason).toBe("Outside the office");
    state().confirm();
    expect(state().office?.assets[0]).toMatchObject({ tx: 1, ty: 1 });
  });
});

describe("prompt-09 tools: eraser, select click, hand, rooms, brush memory", () => {
  const chair = ASSETS.find((a) => a.id === "task_chair")!;
  const mat = (uid: number, tx: number, ty: number): PlacedAsset => ({ uid, asset: "mat", facing: "sw", tx, ty });
  const drawRoom = (area: "lounge" | "engineering", from: [number, number], to: [number, number]) => {
    state().setTool({ kind: "room", area });
    state().press(...from);
    state().drag(...to);
    state().release();
  };

  it("erases_the_top_asset_and_keeps_the_mat_beneath_until_the_next_stroke", () => {
    open([placed(desk, 1, 1, 1), mat(2, 1, 1)]);
    state().setTool({ kind: "erase" });
    state().press(1, 1);
    expect(state().office?.assets.map((a) => a.uid)).toEqual([2]);
    expect(state().status).toBe("Removed " + labelOf(desk));
    // The same stroke over the desk's other cell must not take the mat as well.
    state().drag(2, 1);
    expect(state().office?.assets.map((a) => a.uid)).toEqual([2]);
    state().release();
    state().press(2, 1);
    expect(state().office?.assets).toEqual([]);
    expect(state().dirty).toBe(true);
  });

  it("erases_along_a_fast_drag_and_fills_the_skipped_cells", () => {
    open([placed(chair, 0, 3, 1), placed(chair, 2, 3, 2), placed(chair, 4, 3, 3)]);
    state().setTool({ kind: "erase" });
    state().press(0, 3);
    state().drag(4, 3);
    expect(state().office?.assets).toEqual([]);
  });

  it("erasing_empty_floor_changes_nothing", () => {
    open([placed(chair, 0, 0, 1)]);
    const before = state().office;
    state().setTool({ kind: "erase" });
    state().press(3, 3);
    expect(state().office).toBe(before);
    expect(state().dirty).toBe(false);
  });

  it("a_select_click_lifts_the_asset_under_it_and_empty_floor_stays_quiet", () => {
    open([placed(desk, 1, 1)]);
    state().press(2, 1);
    expect(state().ghost).toMatchObject({ asset: desk.id, editing: 1, parked: true, tx: 1, ty: 1 });
    state().cancel();
    state().press(4, 4);
    expect(state().ghost).toBeNull();
    expect(state().status).toBe("");
  });

  it("the_hand_never_edits_or_paints", () => {
    open([placed(desk, 1, 1)]);
    const before = state().office;
    state().setTool({ kind: "pan" });
    state().press(1, 1);
    state().drag(3, 3);
    expect(state().ghost).toBeNull();
    expect(state().office).toBe(before);
  });

  it("draws_a_room_by_press_drag_release_and_moves_it_when_drawn_again", () => {
    open();
    state().setTool({ kind: "room", area: "lounge" });
    state().press(3, 2);
    state().drag(1, 1);
    expect(state().roomDraft).toMatchObject({ room: { area: "lounge", tx: 1, ty: 1, w: 3, h: 2 }, ok: true });
    state().release();
    expect(state().office?.rooms).toEqual([{ area: "lounge", tx: 1, ty: 1, w: 3, h: 2 }]);
    expect(state().roomDraft).toBeNull();
    expect(state().dirty).toBe(true);
    expect(state().status).toBe("Marked Lounge");
    drawRoom("lounge", [4, 3], [4, 3]);
    expect(state().office?.rooms).toEqual([{ area: "lounge", tx: 4, ty: 3, w: 1, h: 1 }]);
  });

  it("refuses_a_room_that_overlaps_another_and_says_why", () => {
    open();
    drawRoom("lounge", [1, 1], [3, 2]);
    state().setTool({ kind: "room", area: "engineering" });
    state().press(2, 2);
    state().drag(4, 4);
    expect(state().roomDraft).toMatchObject({ ok: false, reason: "Overlaps Lounge" });
    state().release();
    expect(state().office?.rooms.map((r) => r.area)).toEqual(["lounge"]);
    expect(state().status).toBe("Overlaps Lounge");
  });

  it("esc_drops_a_room_being_drawn_and_a_drag_without_a_press_draws_nothing", () => {
    open();
    state().setTool({ kind: "room", area: "lounge" });
    state().drag(2, 2);
    expect(state().roomDraft).toBeNull();
    state().press(1, 1);
    state().drag(2, 2);
    state().cancel();
    expect(state().roomDraft).toBeNull();
    expect(state().office?.rooms).toEqual([]);
    expect(state().tool).toEqual({ kind: "select" });
  });

  it("clears_a_marked_room", () => {
    open();
    drawRoom("lounge", [1, 1], [2, 2]);
    useSandbox.setState({ dirty: false });
    state().removeRoom("lounge");
    expect(state().office?.rooms).toEqual([]);
    expect(state().dirty).toBe(true);
    expect(state().status).toBe("Cleared Lounge");
  });

  it("remembers_the_last_floor_and_wall_brush_and_starts_from_the_office_type", () => {
    useSandbox.getState().open({ ...fresh(), type: "startup" }, false);
    expect(state().brush).toEqual({ floor: "floor_wood", wall: { theme: "lounge", window: true } });
    state().setTool({ kind: "floor", material: "floor_slate" });
    state().setTool({ kind: "wall", theme: "research", window: false });
    state().setTool({ kind: "select" });
    expect(state().brush).toEqual({ floor: "floor_slate", wall: { theme: "research", window: false } });
  });
});

describe("close (Back to My Office)", () => {
  it("closes_the_office_and_drops_everything_in_hand", () => {
    open([placed(desk, 1, 1)]);
    state().edit(1, 1);
    useSandbox.setState({ dirty: true, savedName: "test", status: "Moved" });
    state().close();
    expect(state()).toMatchObject({ office: null, savedName: null, dirty: false, tool: { kind: "select" }, ghost: null, cursor: null, status: "", roomDraft: null });
  });
});

describe("placing furniture against physical walls (prompt-16)", () => {
  const FACINGS = ["sw", "se", "ne", "nw"] as const;
  const wallAt = (asset: string, facing: (typeof FACINGS)[number], tx: number, ty: number): PlacedAsset => ({ uid: 1, asset, facing, tx, ty });

  it("places a chair on the wall's own tile through the store", () => {
    open([wallAt("half_wall_research", "sw", 3, 3)]);
    state().setTool({ kind: "place", asset: "chair", facing: "nw" });
    state().press(3, 3);
    expect(state().ghost?.check.ok).toBe(true);
    state().confirm();
    expect(state().office?.assets).toHaveLength(2);
    expect(state().office?.assets[1]).toMatchObject({ asset: "chair", tx: 3, ty: 3 });
    // The fresh ghost sits on the cell just filled, so it says why it is red (as after any placement).
    expect(state().status).toBe("Overlaps " + (assetById("chair")?.label ?? "chair"));
  });

  it("places a 2x1 desk against a wall from every facing", () => {
    for (const facing of FACINGS) {
      open([wallAt("half_wall_research", "sw", 3, 2)]);
      state().setTool({ kind: "place", asset: desk.id, facing });
      state().press(3, 2);
      expect(state().ghost?.check.ok, facing).toBe(true);
      state().confirm();
      expect(state().office?.assets, facing).toHaveLength(2);
      expect(state().office?.assets[1]).toMatchObject({ asset: desk.id, facing, tx: 3, ty: 2 });
    }
  });

  it("still refuses a second wall piece on the wall's tile", () => {
    open([wallAt("half_wall_research", "sw", 3, 3)]);
    state().setTool({ kind: "place", asset: "room_door_research", facing: "se" });
    state().press(3, 3);
    expect(state().ghost?.check.ok).toBe(false);
    expect(state().ghost?.check.reason).toBe("Overlaps " + (assetById("half_wall_research")?.label ?? "half_wall_research"));
    state().confirm();
    expect(state().office?.assets).toHaveLength(1);
  });

  it("moves furniture off a wall's tile without touching the wall", () => {
    open([wallAt("half_wall_research", "sw", 3, 3), { uid: 2, asset: "chair", facing: "sw", tx: 3, ty: 3 }]);
    // The furniture in front of the wall is the one a click picks up.
    state().edit(3, 3);
    expect(state().ghost).toMatchObject({ asset: "chair", editing: 2 });
    state().nudge(1, 1);
    state().confirm();
    const assets = state().office?.assets ?? [];
    expect(assets.find((a) => a.uid === 1)).toMatchObject({ asset: "half_wall_research", tx: 3, ty: 3 });
    expect(assets.find((a) => a.uid === 2)).toMatchObject({ asset: "chair", tx: 4, ty: 4 });
  });
});

describe("the removal signal (pop)", () => {
  it("reports each removed footprint once, from Delete and from the eraser, and nothing for an open", () => {
    open([placed(desk, 1, 1)]);
    expect(takeRemoved(), "an open removes nothing").toEqual([]);
    state().edit(1, 1);
    state().remove();
    const view = desk.views.sw!;
    expect(takeRemoved()).toEqual([{ tx: 1, ty: 1, w: view.w, h: view.h }]);
    expect(takeRemoved(), "only once").toEqual([]);

    open([placed(desk, 1, 1)]);
    state().setTool({ kind: "erase" });
    state().press(1, 1);
    state().release();
    expect(takeRemoved()).toEqual([{ tx: 1, ty: 1, w: view.w, h: view.h }]);
  });

  it("is cleared when another office opens", () => {
    open([placed(desk, 1, 1)]);
    state().edit(1, 1);
    state().remove();
    open();
    expect(takeRemoved()).toEqual([]);
  });
});

describe("undo and redo", () => {
  const floorAt = (tx: number, ty: number) => state().office!.floor[ty * 6 + tx];

  it("a brush stroke is one step", () => {
    open();
    expect(state().canUndo, "a fresh office has nothing to undo").toBe(false);
    expect(state().canRedo, "a fresh office has nothing to redo").toBe(false);

    state().setTool({ kind: "floor", material: "floor_carpet" });
    state().press(1, 1);
    state().drag(2, 1);
    state().release();
    expect(floorAt(1, 1)).toBe("floor_carpet");
    expect(floorAt(2, 1)).toBe("floor_carpet");
    expect(state().canUndo).toBe(true);
    expect(state().canRedo).toBe(false);

    state().undo();
    expect(floorAt(1, 1)).toBe("floor_wood");
    expect(floorAt(2, 1)).toBe("floor_wood");
    expect(state().canUndo).toBe(false);
    expect(state().canRedo).toBe(true);
    expect(state().status).toBe("Undone");
    expect(state().dirty, "an undone office still has unsaved changes").toBe(true);

    state().redo();
    expect(floorAt(1, 1)).toBe("floor_carpet");
    expect(floorAt(2, 1)).toBe("floor_carpet");
    expect(state().status).toBe("Redone");
    expect(state().canRedo).toBe(false);
  });

  it("a stroke that paints nothing adds no step", () => {
    open();
    state().setTool({ kind: "floor", material: "floor_wood" }); // the fresh floor is already wood
    state().press(1, 1);
    state().release();
    expect(state().office?.floor[1 * 6 + 1]).toBe("floor_wood");
    expect(state().canUndo).toBe(false);
    expect(state().canRedo).toBe(false);
  });

  it("undo takes back a placement and redo puts it back", () => {
    open();
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    state().press(1, 1);
    state().confirm();
    expect(state().office?.assets).toHaveLength(1);
    expect(state().canUndo).toBe(true);

    state().undo();
    expect(state().office?.assets).toEqual([]);
    expect(state().office?.nextUid).toBe(100);
    expect(state().ghost).toBeNull();
    expect(state().dirty).toBe(true);

    state().redo();
    expect(state().office?.assets).toHaveLength(1);
    expect(state().office?.assets[0]).toMatchObject({ uid: 100, asset: desk.id, tx: 1, ty: 1 });
    expect(state().office?.nextUid).toBe(101);
  });

  it("undo takes back a move", () => {
    open([placed(desk, 1, 1)]);
    state().edit(1, 1);
    state().press(3, 3);
    state().confirm();
    expect(state().office?.assets[0]).toMatchObject({ uid: 1, tx: 3, ty: 3 });

    state().undo();
    expect(state().office?.assets[0]).toMatchObject({ uid: 1, asset: desk.id, tx: 1, ty: 1 });
    state().redo();
    expect(state().office?.assets[0]).toMatchObject({ uid: 1, tx: 3, ty: 3 });
  });

  it("undo takes back a removal", () => {
    open([placed(desk, 1, 1)]);
    state().edit(1, 1);
    state().remove();
    expect(state().office?.assets).toEqual([]);

    state().undo();
    expect(state().office?.assets).toHaveLength(1);
    expect(state().office?.assets[0]).toMatchObject({ uid: 1, asset: desk.id, tx: 1, ty: 1 });
    expect(state().canUndo, "the removal was the only step").toBe(false);
    state().redo();
    expect(state().office?.assets).toEqual([]);
  });

  it("undo takes back a repaint", () => {
    const [a, b] = familyPair();
    open([placed(a, 1, 1)]);
    state().setTool({ kind: "paint", asset: b.id });
    state().press(1, 1);
    expect(state().office?.assets[0].asset).toBe(b.id);

    state().undo();
    expect(state().office?.assets[0].asset).toBe(a.id);
    state().redo();
    expect(state().office?.assets[0].asset).toBe(b.id);
  });

  it("undo takes back a kept room and a cleared room", () => {
    open();
    state().setTool({ kind: "room", area: "lounge" });
    state().press(3, 2);
    state().drag(1, 1);
    state().release();
    expect(state().office?.rooms).toEqual([{ area: "lounge", tx: 1, ty: 1, w: 3, h: 2 }]);

    state().undo();
    expect(state().office?.rooms).toEqual([]);
    expect(state().roomDraft).toBeNull();
    state().redo();
    expect(state().office?.rooms).toEqual([{ area: "lounge", tx: 1, ty: 1, w: 3, h: 2 }]);

    state().removeRoom("lounge");
    expect(state().office?.rooms).toEqual([]);
    state().undo();
    expect(state().office?.rooms).toEqual([{ area: "lounge", tx: 1, ty: 1, w: 3, h: 2 }]);
  });

  it("one eraser stroke is one step", () => {
    const chair = ASSETS.find((a) => a.id === "task_chair")!;
    open([placed(chair, 0, 3, 1), placed(chair, 2, 3, 2), placed(chair, 4, 3, 3)]);
    state().setTool({ kind: "erase" });
    state().press(0, 3);
    state().drag(4, 3);
    state().release();
    expect(state().office?.assets).toEqual([]);

    state().undo();
    expect(state().office?.assets.map((a) => a.uid)).toEqual([1, 2, 3]);
  });

  it("a new change clears redo", () => {
    open();
    state().setTool({ kind: "floor", material: "floor_carpet" });
    state().press(1, 1);
    state().release();
    state().undo();
    expect(state().canRedo).toBe(true);

    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    state().press(1, 1);
    state().confirm();
    expect(state().canRedo).toBe(false);
  });

  it("opening another office clears the history", () => {
    open();
    state().setTool({ kind: "floor", material: "floor_carpet" });
    state().press(1, 1);
    state().release();
    expect(state().canUndo).toBe(true);

    state().open(fresh(), false);
    expect(state().canUndo).toBe(false);
    expect(state().canRedo).toBe(false);
  });

  it("closing also clears the history", () => {
    open();
    state().setTool({ kind: "floor", material: "floor_carpet" });
    state().press(1, 1);
    state().release();
    expect(state().canUndo).toBe(true);

    state().close();
    expect(state().canUndo).toBe(false);
    expect(state().canRedo).toBe(false);
  });

  it("consecutive background changes are one step", () => {
    open();
    const first = { ...DEFAULT_BACKGROUND, pattern: "checker", tint: "black", motion: "still" } as Background;
    state().setBackground(first);
    state().setBackground({ ...first, pattern: "dots" });
    expect(state().office?.background?.pattern).toBe("dots");
    expect(state().canUndo).toBe(true);

    state().undo();
    expect(state().office?.background).toBeUndefined();
    expect(state().canUndo, "the whole run came back in one step").toBe(false);
    state().redo();
    expect(state().office?.background).toEqual({ ...first, pattern: "dots" });
  });

  it("undo keeps the office name", () => {
    open();
    state().setTool({ kind: "floor", material: "floor_carpet" });
    state().press(1, 1);
    state().release();
    state().saved("renamed");
    expect(state().dirty).toBe(false);

    state().undo();
    expect(state().office?.name).toBe("renamed");
    expect(state().office?.floor[1 * 6 + 1]).toBe("floor_wood");
    expect(state().dirty).toBe(true);
  });

  it("undo drops a ghost in hand but keeps the tool", () => {
    open();
    state().setTool({ kind: "place", asset: desk.id, facing: "sw" });
    state().press(1, 1);
    state().confirm();
    expect(state().ghost).not.toBeNull();

    state().undo();
    expect(state().ghost).toBeNull();
    expect(state().tool.kind).toBe("place");
  });

  it("an empty history does nothing", () => {
    open();
    const before = state().office;
    state().undo();
    state().redo();
    expect(state().office).toBe(before);
    expect(state().canUndo).toBe(false);
    expect(state().canRedo).toBe(false);
    expect(state().status).toBe("");
    expect(state().dirty).toBe(false);
  });
});
