/** The My Office store: the office being edited, the active tool and the ghost. Pure and synchronous. */
import { create } from "zustand";
import { playSandbox } from "../sound/sandbox";
import { AGENTOPIA_PATTERN, patternById } from "../office/backgrounds";
import { assetById } from "./catalog";
import { assetAt, cellsOnLine, check, isWallCell } from "./grid";
import { OFFICE_TYPES } from "./presets";
import { rectBetween, roomKind, roomsOverlap } from "./rooms";
import { ROTATE_CW, type Facing, type Ghost, type PlacedAsset, type Room, type RoomDraft, type SandboxOffice, type SandboxState } from "./types";

/**
 * The brush stroke in progress. `active` is set by a press on the canvas, so a sweep that started
 * somewhere else (the asset panel) cannot paint; `last` is the cell the stroke reached, so the cells a
 * fast pointer skipped can be filled in. `painted` keeps one cell per stroke.
 */
let stroke: { active: boolean; last: { tx: number; ty: number } | null } = { active: false, last: null };
let painted = new Set<string>();

/**
 * The asset the last `confirm` put down, for the scene's landing (prompt-10): a new asset hops and puffs smoke, a moved
 * one only puffs. Read once and cleared: an explicit signal, not a guess.
 */
let landed: { uid: number; moved: boolean } | null = null;

/** The cell a room drag started on; null when no room is being drawn. */
let roomAnchor: { tx: number; ty: number } | null = null;

/**
 * Undo history for the open office. A snapshot is cheap because every change copies only the arrays it edits, a brush
 * stroke is one step, a new change drops the redo stack, and the history is per open office and is not saved.
 */
let past: SandboxOffice[] = [];
let future: SandboxOffice[] = [];
let lastGroup: string | null = null;
let strokeStart: SandboxOffice | null = null; // office before the stroke in progress
let strokeChanged = false; // a cell actually changed in this stroke
const HISTORY_LIMIT = 100;

/** Footprints of assets removed since the scene last asked, for its pop. Read once and cleared, like `landed`. */
let removed: { tx: number; ty: number; w: number; h: number }[] = [];

/** The footprints removed since the last call (eraser, Delete, the placement bar's remove). */
export function takeRemoved(): { tx: number; ty: number; w: number; h: number }[] {
  const was = removed;
  removed = [];
  return was;
}

/** Note a removal for the scene's pop. */
function popAt(a: PlacedAsset): void {
  const view = assetById(a.asset)?.views[a.facing];
  removed.push({ tx: a.tx, ty: a.ty, w: view?.w ?? 1, h: view?.h ?? 1 });
}

/** The asset just put down, for the scene's landing; null when nothing landed since the last call. */
export function takeLanded(): { uid: number; moved: boolean } | null {
  const was = landed;
  landed = null;
  return was;
}

/** A ghost for `asset` at a cell, already checked. */
function ghostAt(
  office: SandboxOffice,
  asset: string,
  facing: Facing,
  tx: number,
  ty: number,
  editing: number | null,
  parked: boolean,
): Ghost {
  return { asset, facing, tx, ty, editing, parked, check: check(office, asset, facing, tx, ty, editing ?? undefined) };
}

/**
 * A ghost and the status line it implies: a red ghost says why it is red (the contract gives the status
 * that job), and turning green drops that reason again without clobbering another message.
 */
function withGhost(previous: Ghost | null, ghost: Ghost, status: string): { ghost: Ghost; status: string } {
  if (!ghost.check.ok) return { ghost, status: ghost.check.reason ?? "" };
  const wasReason = previous && !previous.check.ok ? previous.check.reason : null;
  return { ghost, status: wasReason !== null && status === wasReason ? "" : status };
}

/** The next facing clockwise that the asset has a view for; the current one when it has no others. */
function nextFacing(asset: string, facing: Facing): Facing {
  const views = assetById(asset)?.views;
  let next = ROTATE_CW[facing];
  for (let i = 0; i < 3; i++) {
    if (!views || views[next]) return next;
    next = ROTATE_CW[next];
  }
  return facing;
}

const label = (asset: string): string => assetById(asset)?.label ?? asset;

/** A copy of the office with a field replaced: the grid cache keys on array identity. */
const withOffice = (office: SandboxOffice, patch: Partial<SandboxOffice>): SandboxOffice => ({ ...office, ...patch });

const roomLabel = (area: string): string => roomKind(area)?.label ?? area;

/** A room rectangle checked against the other rooms: one area per cell, so the live office knows where a spot is. */
function draftOf(office: SandboxOffice, room: Room): RoomDraft {
  const hit = roomsOverlap(office.rooms, room);
  return { room, ok: !hit, reason: hit ? "Overlaps " + roomLabel(hit.area) : null };
}

/** The brushes a fresh office starts with: its type's floor and walls, so F and W paint what is already there. */
function brushOf(office: SandboxOffice): SandboxState["brush"] {
  const type = OFFICE_TYPES.find((t) => t.id === office.type) ?? OFFICE_TYPES[0];
  return { floor: type.floor, wall: { theme: type.theme, window: type.windows } };
}

export const useSandbox = create<SandboxState>()((set, get) => {
  const resetHistory = (): void => {
    past = [];
    future = [];
    lastGroup = null;
    strokeStart = null;
    strokeChanged = false;
  };

  /** Remember the office as it was before an undoable change. Consecutive changes in one group fold into one step
   *  (the background panel's sliders), so a drag is undone at once. A new change drops the redo stack. */
  const record = (before: SandboxOffice, group: string | null = null): void => {
    if (group !== null && group === lastGroup && past.length > 0) future = [];
    else {
      past = [...past, before].slice(-HISTORY_LIMIT);
      future = [];
    }
    lastGroup = group;
    set({ canUndo: past.length > 0, canRedo: false });
  };

  /**
   * Paint one floor or wall cell. Shared by press and drag so their rules cannot drift. Returns what happened, so the
   * press plays one sound for the stroke and the drag stays silent.
   */
  const paintCell = (tx: number, ty: number): "paint" | "error" | null => {
    const { office, tool } = get();
    if (!office || (tool.kind !== "floor" && tool.kind !== "wall")) return null;
    if (tx < 0 || ty < 0 || tx >= office.width || ty >= office.height) return null;
    const i = ty * office.width + tx;
    if (tool.kind === "floor") {
      // The same material is no change: the office must not go dirty for a click that paints nothing.
      if (office.floor[i] === tool.material) return null;
      const floor = office.floor.slice();
      floor[i] = tool.material;
      set({ office: withOffice(office, { floor }), dirty: true });
      return "paint";
    }
    if (!isWallCell(tx, ty)) {
      set({ status: "Walls stand only on the back rows" });
      return "error";
    }
    const painted = office.walls[i];
    if (painted?.theme === tool.theme && painted.window === tool.window) return null;
    const walls = office.walls.slice();
    walls[i] = { theme: tool.theme, window: tool.window };
    set({ office: withOffice(office, { walls }), dirty: true });
    return "paint";
  };

  /**
   * Erase the top asset on one cell. Its whole footprint then counts as done for this stroke, so the mat under a
   * removed desk stays until the next stroke. Shared by press and drag, like paintCell.
   */
  const eraseCell = (tx: number, ty: number): boolean => {
    const { office } = get();
    if (!office || painted.has(`${tx},${ty}`)) return false;
    painted.add(`${tx},${ty}`);
    const there = assetAt(office, tx, ty);
    if (!there) return false;
    const view = assetById(there.asset)?.views[there.facing];
    for (let y = there.ty; y < there.ty + (view?.h ?? 1); y++)
      for (let x = there.tx; x < there.tx + (view?.w ?? 1); x++) painted.add(`${x},${y}`);
    popAt(there);
    set({ office: withOffice(office, { assets: office.assets.filter((a) => a.uid !== there.uid) }), dirty: true, status: "Removed " + label(there.asset) });
    return true;
  };

  return {
    office: null,
    savedName: null,
    dirty: false,
    canUndo: false,
    canRedo: false,
    tool: { kind: "select" },
    ghost: null,
    cursor: null,
    status: "",
    tab: "floors",
    roomDraft: null,
    brush: { floor: "floor_wood", wall: { theme: "hall", window: false } },

    open: (office, fromFile) => {
      stroke = { active: false, last: null };
      landed = null;
      removed = [];
      roomAnchor = null;
      resetHistory();
      set({
        office,
        savedName: fromFile ? office.name : null,
        dirty: false,
        canUndo: false,
        canRedo: false,
        tool: { kind: "select" },
        ghost: null,
        cursor: null,
        status: "",
        roomDraft: null,
        brush: brushOf(office),
      });
    },

    saved: (name) =>
      set((s) => (s.office ? { office: withOffice(s.office, { name }), savedName: name, dirty: false } : { savedName: name, dirty: false })),

    close: () => {
      stroke = { active: false, last: null };
      landed = null;
      removed = [];
      roomAnchor = null;
      resetHistory();
      set({ office: null, savedName: null, dirty: false, canUndo: false, canRedo: false, tool: { kind: "select" }, ghost: null, cursor: null, status: "", roomDraft: null });
    },

    undo: () => {
      const s = get();
      if (!s.office || past.length === 0) return;
      const before = past[past.length - 1];
      past = past.slice(0, -1);
      future = [s.office, ...future].slice(0, HISTORY_LIMIT);
      lastGroup = null;
      stroke = { active: false, last: null };
      painted = new Set();
      roomAnchor = null;
      strokeStart = null;
      strokeChanged = false;
      // The name stays the open office's: undo steps through the work, never back to another file name.
      const office = { ...before, name: s.office.name };
      set({ office, dirty: true, ghost: null, roomDraft: null, status: "Undone", canUndo: past.length > 0, canRedo: true });
      playSandbox("undo");
    },

    redo: () => {
      const s = get();
      if (!s.office || future.length === 0) return;
      const next = future[0];
      future = future.slice(1);
      past = [...past, s.office].slice(-HISTORY_LIMIT);
      lastGroup = null;
      stroke = { active: false, last: null };
      painted = new Set();
      roomAnchor = null;
      strokeStart = null;
      strokeChanged = false;
      const office = { ...next, name: s.office.name };
      set({ office, dirty: true, ghost: null, roomDraft: null, status: "Redone", canUndo: true, canRedo: future.length > 0 });
      playSandbox("redo");
    },

    setTool: (tool) => {
      painted = new Set();
      stroke = { active: false, last: null };
      roomAnchor = null;
      set((s) => {
        // The brush remembers its last material and paint, so the F and W keys bring back what the user had.
        const brush =
          tool.kind === "floor" ? { ...s.brush, floor: tool.material } : tool.kind === "wall" ? { ...s.brush, wall: { theme: tool.theme, window: tool.window } } : s.brush;
        if (!s.office || tool.kind !== "place") return { tool, ghost: null, roomDraft: null, brush };
        // An edit changed nothing yet, so dropping its ghost above is the whole restore.
        const at = s.cursor ?? { tx: Math.floor(s.office.width / 2), ty: Math.floor(s.office.height / 2) };
        const ghost = ghostAt(s.office, tool.asset, tool.facing, at.tx, at.ty, null, false);
        return { tool, brush, roomDraft: null, ...withGhost(s.ghost, ghost, s.status) };
      });
    },

    setTab: (tab) => set({ tab }),

    say: (status) => set({ status }),

    hover: (cell) =>
      set((s) => {
        if (!s.ghost || s.ghost.parked || !cell || !s.office) return { cursor: cell };
        const ghost = ghostAt(s.office, s.ghost.asset, s.ghost.facing, cell.tx, cell.ty, s.ghost.editing, false);
        return { cursor: cell, ...withGhost(s.ghost, ghost, s.status) };
      }),

    press: (tx, ty) => {
      painted = new Set();
      stroke = { active: false, last: null };
      strokeStart = null;
      strokeChanged = false;
      const s = get();
      if (!s.office) return;
      const tool = s.tool;
      // A lifted asset follows the click, whatever the tool: a right-click edit leaves the tool on Select,
      // and "click a tile to move it" must still work. `check` sees the asset's own cells as free.
      if (s.ghost?.editing != null) {
        const ghost = ghostAt(s.office, s.ghost.asset, s.ghost.facing, tx, ty, s.ghost.editing, true);
        set(withGhost(s.ghost, ghost, s.status));
        return;
      }
      if (tool.kind === "place") {
        const ghost = s.ghost
          ? { ...s.ghost, tx, ty, parked: true, check: check(s.office, s.ghost.asset, s.ghost.facing, tx, ty, s.ghost.editing ?? undefined) }
          : ghostAt(s.office, tool.asset, tool.facing, tx, ty, null, true);
        set(withGhost(s.ghost, ghost, s.status));
        return;
      }
      if (tool.kind === "select") {
        // A click on a placed asset picks it up to move, turn or remove, as a right-click does. Empty floor: nothing.
        const there = assetAt(s.office, tx, ty);
        if (there) playSandbox("asset-pick");
        set(there ? { ghost: ghostAt(s.office, there.asset, there.facing, there.tx, there.ty, there.uid, true), status: "" } : { status: "" });
        return;
      }
      if (tool.kind === "pan") return;
      if (tool.kind === "erase") {
        stroke = { active: true, last: { tx, ty } };
        strokeStart = s.office;
        if (eraseCell(tx, ty)) {
          strokeChanged = true;
          playSandbox("delete");
        }
        return;
      }
      if (tool.kind === "room") {
        roomAnchor = { tx, ty };
        set({ roomDraft: draftOf(s.office, rectBetween(tool.area, roomAnchor, roomAnchor)) });
        return;
      }
      if (tool.kind === "floor" || tool.kind === "wall") {
        // The press opens the stroke and owns its first cell, so dragging back over it is a no-op.
        stroke = { active: true, last: { tx, ty } };
        painted.add(`${tx},${ty}`);
        strokeStart = s.office;
        const did = paintCell(tx, ty);
        if (did === "paint") strokeChanged = true;
        if (did) playSandbox(did);
        return;
      }
      // paint: swap a placed asset for one of the same family
      if (tx < 0 || ty < 0 || tx >= s.office.width || ty >= s.office.height) return;
      const target = assetById(tool.asset);
      const there = assetAt(s.office, tx, ty);
      const seen = there ? assetById(there.asset) : undefined;
      if (target?.family == null) {
        playSandbox("error");
        set({ status: "This asset has no other finishes" });
        return;
      }
      if (!there || seen?.family !== target.family || there.asset === tool.asset) {
        playSandbox("error");
        set({ status: `Click a placed ${target.family} to repaint it` });
        return;
      }
      const assets = s.office.assets.map((a) => (a.uid === there.uid ? { ...a, asset: tool.asset } : a));
      record(s.office);
      set({
        office: withOffice(s.office, { assets }),
        dirty: true,
        status: "Repainted " + label(tool.asset),
      });
    },

    drag: (tx, ty) => {
      const s = get();
      if (!s.office) return;
      const tool = s.tool;
      if (tool.kind === "room") {
        // Only a drag that began with a press on the canvas draws, as for the brushes.
        if (!roomAnchor) return;
        const room = rectBetween(tool.area, roomAnchor, { tx, ty });
        const was = s.roomDraft?.room;
        if (was && was.tx === room.tx && was.ty === room.ty && was.w === room.w && was.h === room.h) return;
        set({ roomDraft: draftOf(s.office, room) });
        return;
      }
      if (tool.kind !== "floor" && tool.kind !== "wall" && tool.kind !== "erase") return;
      // Only a stroke that began with a press on the canvas paints, so a sweep from the panel does nothing.
      if (!stroke.active || !stroke.last) return;
      // Fill the cells the pointer skipped, so a fast stroke is a line and not a dotted trail.
      for (const [x, y] of cellsOnLine(stroke.last, { tx, ty })) {
        if (tool.kind === "erase") {
          if (eraseCell(x, y)) strokeChanged = true;
          continue;
        }
        const key = `${x},${y}`;
        if (painted.has(key)) continue;
        painted.add(key);
        const did = paintCell(x, y);
        if (did === "paint") strokeChanged = true;
      }
      stroke.last = { tx, ty };
    },

    release: () => {
      stroke = { active: false, last: null };
      roomAnchor = null;
      const { office, roomDraft } = get();
      // A brush stroke is one step; a click or drag that changed no cell adds none.
      if (strokeChanged && strokeStart) record(strokeStart);
      strokeStart = null;
      strokeChanged = false;
      if (!roomDraft) return;
      if (!office || !roomDraft.ok) {
        // The refused rectangle goes; its reason stays on the status line.
        set({ roomDraft: null, status: roomDraft.reason ?? "" });
        playSandbox("error");
        return;
      }
      const room = roomDraft.room;
      // One rectangle per room: drawing a room again moves it.
      const rooms = [...office.rooms.filter((r) => r.area !== room.area), room];
      record(office);
      set({ office: withOffice(office, { rooms }), dirty: true, roomDraft: null, status: "Marked " + roomLabel(room.area) });
      playSandbox("room-draw");
    },

    rotate: () => {
      const s = get();
      if (!s.ghost || !s.office) return;
      const facing = nextFacing(s.ghost.asset, s.ghost.facing);
      if (facing === s.ghost.facing) return;
      const g = s.ghost;
      const ghost = ghostAt(s.office, g.asset, facing, g.tx, g.ty, g.editing, g.parked);
      set(withGhost(g, ghost, s.status));
      playSandbox("rotate");
    },

    nudge: (dx, dy) =>
      set((s) => {
        if (!s.ghost || !s.office) return s;
        const g = s.ghost;
        const ghost = ghostAt(s.office, g.asset, g.facing, g.tx + dx, g.ty + dy, g.editing, true);
        return withGhost(g, ghost, s.status);
      }),

    confirm: () => {
      const s = get();
      const g = s.ghost;
      if (!g || !s.office) return;
      if (!g.check.ok) {
        playSandbox("drop-invalid");
        return;
      }
      const office = s.office;
      if (g.editing !== null) {
        const assets = office.assets.map((a) =>
          a.uid === g.editing ? { uid: a.uid, asset: g.asset, facing: g.facing, tx: g.tx, ty: g.ty } : a,
        );
        landed = { uid: g.editing, moved: true };
        record(office);
        set({
          office: withOffice(office, { assets }),
          dirty: true,
          status: "Moved " + label(g.asset),
          tool: { kind: "select" },
          ghost: null,
        });
        playSandbox("move");
        return;
      }
      const placed: PlacedAsset = { uid: office.nextUid, asset: g.asset, facing: g.facing, tx: g.tx, ty: g.ty };
      const updated = withOffice(office, { assets: [...office.assets, placed], nextUid: office.nextUid + 1 });
      // The scene lands this one uid; an explicit signal, so opening an office never makes it hop.
      landed = { uid: placed.uid, moved: false };
      // Staying armed with the same asset is what makes a row of chairs one click each.
      const fresh = ghostAt(updated, g.asset, g.facing, g.tx, g.ty, null, false);
      record(office);
      set({
        office: updated,
        dirty: true,
        // The fresh ghost sits on the cell just filled, so a red one says why instead of the good news.
        ...withGhost(null, fresh, "Placed " + label(g.asset)),
        tool: { kind: "place", asset: g.asset, facing: g.facing },
      });
      playSandbox("place");
    },

    // An edit never touched the office, so there is nothing to put back: dropping the ghost is the restore.
    cancel: () => {
      stroke = { active: false, last: null };
      roomAnchor = null;
      set({ ghost: null, tool: { kind: "select" }, status: "", roomDraft: null });
      playSandbox("cancel");
    },

    edit: (tx, ty) => {
      const s = get();
      if (!s.office) return;
      const there = assetAt(s.office, tx, ty);
      // A miss is only a message: a right-click to look around must not drop a parked placement.
      if (!there) {
        set({ status: "Nothing to edit here" });
        return;
      }
      set({
        ghost: ghostAt(s.office, there.asset, there.facing, there.tx, there.ty, there.uid, true),
        status: "",
      });
      playSandbox("asset-pick");
    },

    remove: () => {
      const s = get();
      if (!s.office || s.ghost?.editing == null) return;
      const uid = s.ghost.editing;
      const gone = s.office.assets.find((a) => a.uid === uid);
      if (gone) popAt(gone);
      record(s.office);
      set({
        office: withOffice(s.office, { assets: s.office.assets.filter((a) => a.uid !== uid) }),
        ghost: null,
        tool: { kind: "select" },
        dirty: true,
        status: "Removed " + label(s.ghost.asset),
      });
      playSandbox("delete");
    },

    removeRoom: (area) => {
      const s = get();
      if (!s.office || !s.office.rooms.some((r) => r.area === area)) return;
      record(s.office);
      set({ office: withOffice(s.office, { rooms: s.office.rooms.filter((r) => r.area !== area) }), dirty: true, status: "Cleared " + roomLabel(area) });
      playSandbox("room-remove");
    },

    setBackground: (background) => {
      const s = get();
      const was = s.office?.background;
      const same =
        was?.pattern === background.pattern &&
        was.tint === background.tint &&
        was.motion === background.motion &&
        was.theme === background.theme &&
        was.particles === background.particles &&
        (was.variant ?? "gradient") === (background.variant ?? "gradient");
      if (!s.office || same) return;
      record(s.office, "background");
      const label = patternById(background.pattern)?.label ?? (background.pattern === AGENTOPIA_PATTERN ? "Agentopia" : "none");
      set({ office: withOffice(s.office, { background }), dirty: true, status: "Background: " + label });
      // A particle-slider step changes only the amount; it must stay silent while it is dragged.
      if (was?.pattern !== background.pattern || was.tint !== background.tint || was.motion !== background.motion || was.theme !== background.theme || (was.variant ?? "gradient") !== (background.variant ?? "gradient")) {
        playSandbox("background");
      }
    },
  };
});
