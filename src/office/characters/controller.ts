import type { AgentState, AgentView } from "../../types/agent";
import { activityFor, EXPLORE, IDLE_PLACES, URGENT, type Activity, type ScreenKind } from "../activityMap";
import { findPath, type Grid } from "../astar";
import type { Tile } from "../iso";
import { STEP_FACING, type Facing, type OfficeMap } from "../tiled";
import type { Reservations } from "./reservations";

/** Walking speed (the 40 x 26 office has walks of up to about 60 tiles). */
export const SPEED_TILES_PER_S = 4.5;
/** A new destination waits until the state has held this long (no flapping between areas). */
export const DWELL_MS = 1500;
/** Length of the exit at the door (the office fades the mascot out) before it is gone. */
export const EXIT_MS = 1000;

const OPPOSITE: Record<Facing, Facing> = { ne: "sw", sw: "ne", nw: "se", se: "nw" };

/** Stable per-agent choice among a state's alternative rooms, so an agent keeps the same one for its whole session. */
const roomHash = (key: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
  return h >>> 0;
};

/** A disconnected agent that has no mascot yet gets none: it would only appear to play its exit. */
export const needsMascot = (view: AgentView): boolean => view.state !== "disconnected";

/**
 * Moves one mascot through the office: walks tile to tile with the 4 grid moves (never teleports), always facing the
 * step it takes, and plays the state's animation on arrival, seated when it arrived at a seat. A state with a second
 * place (looking for a book at the shelf, then reading it at a seat) pauses at the first and walks on.
 */
export class CharacterController {
  readonly key: string;
  x = 0.5;
  y = 0.5;
  dir: Facing = "sw";
  anim = "spawn";
  inferred = false;
  gone = false;
  /** Sitting on the seat it walked to (chair, sofa, armchair). */
  seated = false;
  /** What the monitor of the desk it sits at shows. */
  screen: ScreenKind = "off";
  /** When the exit at the door started (the office fades the mascot out over EXIT_MS), or null. */
  exitStartedAt: number | null = null;

  private readonly map: OfficeMap;
  private readonly res: Reservations;
  private state: AgentState | null = null;
  private stateSince = 0;
  private applied: AgentState | null = null;
  private from: Tile;
  private next: Tile | null = null; // tile being walked to
  private progress = 0;
  private path: Tile[] = []; // tiles after `next`
  private pending: { path: Tile[] } | null = null; // new route, taken at the next tile boundary
  private arrival = { anim: "spawn", facing: "sw" as Facing };
  private exitAt: number | null = null;
  private viewInferred = false; // evidence of the latest view; shown once its state is applied
  private helper = false; // a subagent: stays put when it finishes, then leaves
  /** A second place to visit once the first is reached (the Library: look at a shelf, then read at a seat). */
  private then: Activity["then"] | null = null;
  /** When the pause at the first place ends, so the walk to the second can start; null while not in a pause. */
  private thenAt: number | null = null;

  constructor(key: string, map: OfficeMap, res: Reservations) {
    this.key = key;
    this.map = map;
    this.res = res;
    const start = res.claim(key, "entrance");
    this.from = { tx: start?.tx ?? 0, ty: start?.ty ?? 0 };
    this.x = this.from.tx + 0.5;
    this.y = this.from.ty + 0.5;
  }

  /** The state whose animation is shown (a new state waits for the dwell time). */
  get shownState(): AgentState | null {
    return this.applied;
  }

  /** Walking, or holding the next route until the tile boundary: the office should draw every frame. */
  get moving(): boolean {
    return this.next !== null || this.pending !== null;
  }

  setView(view: AgentView, nowMs: number): void {
    this.viewInferred = view.evidence === "inferred";
    if (view.parentKey !== undefined) this.helper = view.parentKey !== null;
    if (view.state === this.applied) this.inferred = this.viewInferred; // same animation, new evidence
    if (view.state === this.state) return;
    this.state = view.state;
    this.stateSince = nowMs;
    // First sighting acts at once; so does coming back while walking out (else the exit would finish and remove it).
    if (this.applied === null || (this.applied === "disconnected" && view.state !== "disconnected")) this.apply(view.state, nowMs);
  }

  /** The agent left the snapshot: walk out like a disconnect. */
  leave(nowMs: number): void {
    this.setView({ state: "disconnected", evidence: this.inferred ? "inferred" : "observed" } as AgentView, nowMs);
  }

  update(dtMs: number, nowMs: number): void {
    const s = this.state;
    if (s && s !== this.applied && (URGENT.has(s) || nowMs - this.stateSince >= DWELL_MS)) this.apply(s, nowMs);
    this.secondLeg(nowMs);
    this.walk(dtMs, nowMs);
    if (this.exitAt !== null && nowMs >= this.exitAt) this.gone = true;
  }

  /** After the pause at the first place (the bookshelf), walks to the second one (the reading seat) and plays its animation there. */
  private secondLeg(nowMs: number): void {
    const phase = this.then;
    if (!phase || this.thenAt === null || nowMs < this.thenAt) return;
    this.then = null;
    this.thenAt = null;
    const here = this.next ?? this.from;
    const area = this.map.areaAt(here.tx, here.ty);
    const spot = area ? this.res.claim(this.key, area, "read") : null;
    if (!spot) return; // no reading seat on this map: it keeps looking
    if (phase.screen) this.screen = phase.screen;
    this.arrival = { anim: phase.anim, facing: spot.facing };
    const route = this.route(here, { tx: spot.tx, ty: spot.ty });
    this.pending = { path: route ? route.slice(1) : [] };
    if (!this.next) this.takePending(nowMs);
  }

  private apply(state: AgentState, nowMs: number): void {
    this.applied = state;
    this.exitAt = null;
    this.exitStartedAt = null;
    this.then = null;
    this.thenAt = null;
    this.inferred = this.viewInferred; // the ring and indicators change together with the animation
    const act = state === "reading" && this.helper ? EXPLORE : activityFor(state);
    const here = this.next ?? this.from; // routes start at the next tile boundary
    let dest = act.dest;
    const alts = act.alts?.filter((a) => this.map.areas.has(a)) ?? [];
    if (alts.length) dest = alts[roomHash(this.key) % alts.length];
    const area = this.map.areaAt(here.tx, here.ty);
    if (state === "processing" && area && IDLE_PLACES.has(area)) dest = "engineering"; // busy agents never look idle
    if (state === "completed" && this.helper) dest = "current"; // a finished helper reports back where it is, then leaves
    if (dest !== "current" && dest !== "exit" && !this.map.areas.has(dest)) {
      dest = act.fallback && this.map.areas.has(act.fallback) ? act.fallback : "current";
    }
    let goal: Tile = here;
    let facing = this.arrival.facing;
    if (dest === "exit") {
      // Everyone leaves by the door (Reception's first point), facing out; no reservation needed.
      const door = this.map.interactions.find((p) => p.area === "entrance");
      if (door) {
        this.res.release(this.key);
        goal = { tx: door.tx, ty: door.ty };
        facing = OPPOSITE[door.facing];
      } else if (this.map.areas.has("entrance")) {
        const spot = this.res.claim(this.key, "entrance");
        if (spot) {
          goal = { tx: spot.tx, ty: spot.ty };
          facing = spot.facing;
        }
      }
    } else if (dest !== "current" && this.map.areas.has(dest)) {
      // A state with a second place first takes its "look" spot; a map without roles keeps the old single spot.
      const look = act.then ? this.res.claim(this.key, dest, "look") : null;
      const spot = look ?? this.res.claim(this.key, dest);
      if (spot) {
        goal = { tx: spot.tx, ty: spot.ty };
        facing = spot.facing;
        if (look && act.then) this.then = act.then;
      }
    }
    if (act.screen) this.screen = act.screen;
    this.arrival = { anim: act.anim, facing };
    const route = this.route(here, goal);
    this.pending = { path: route ? route.slice(1) : [] };
    if (!this.next) this.takePending(nowMs);
  }

  /** A path that keeps off every seat but the goal (and the one it stands up from); the plain map if there is none. */
  private route(from: Tile, to: Tile): Tile[] | null {
    const m = this.map;
    const own = (x: number, y: number) => (x === to.tx && y === to.ty) || (x === from.tx && y === from.ty);
    const grid: Grid = { width: m.width, height: m.height, crosses: m.crosses, isBlocked: (x, y) => m.isBlocked(x, y) || (m.isSeat(x, y) && !own(x, y)) };
    return findPath(grid, from, to) ?? findPath(m, from, to);
  }

  private takePending(nowMs: number): void {
    if (!this.pending) return;
    this.path = this.pending.path;
    this.pending = null;
    this.step(nowMs);
  }

  /** Starts the next step of the path (facing it), or arrives (seated if the tile is a seat). */
  private step(nowMs: number): void {
    this.next = this.path.shift() ?? null;
    this.progress = 0;
    if (this.next) {
      this.seated = false;
      this.dir = STEP_FACING(this.next.tx - this.from.tx, this.next.ty - this.from.ty);
      this.anim = this.dir === "sw" || this.dir === "se" ? "walk_front" : "walk_back";
      return;
    }
    this.seated = this.applied !== "disconnected" && this.map.isSeat(this.from.tx, this.from.ty);
    const seat = this.seated ? this.map.seatAt(this.from.tx, this.from.ty) : undefined;
    const facing = seat ? this.map.tiles.get(seat.gid)?.facing : null;
    this.dir = facing ?? this.arrival.facing;
    this.anim = this.arrival.anim;
    if (this.applied === "disconnected") {
      this.exitAt = nowMs + EXIT_MS;
      this.exitStartedAt = nowMs;
    } else if (this.then) {
      // Looking for a book: hold the pose at the shelf, then walk to the reading seat.
      this.thenAt = nowMs + this.then.pauseMs;
    }
  }

  private walk(dtMs: number, nowMs: number): void {
    let budget = (SPEED_TILES_PER_S * dtMs) / 1000; // tiles of distance this frame
    while (this.next && budget > 0) {
      const len = Math.hypot(this.next.tx - this.from.tx, this.next.ty - this.from.ty);
      const left = (1 - this.progress) * len;
      if (budget < left) {
        this.progress += budget / len;
        budget = 0;
      } else {
        budget -= left;
        this.from = this.next;
        this.next = null;
        if (this.pending) this.takePending(nowMs);
        else this.step(nowMs);
        if (!this.next) budget = 0; // arrived
      }
    }
    const n = this.next ?? this.from;
    this.x = this.from.tx + 0.5 + (n.tx - this.from.tx) * this.progress;
    this.y = this.from.ty + 0.5 + (n.ty - this.from.ty) * this.progress;
  }
}
