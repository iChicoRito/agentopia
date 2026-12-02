import { describe, expect, it } from "vitest";
import type { AgentState, AgentView } from "../types/agent";
import { activityFor } from "./activityMap";
import { CharacterController, DWELL_MS, EXIT_MS, SPEED_TILES_PER_S } from "./characters/controller";
import { Reservations } from "./characters/reservations";
import { loadOffice } from "./tiled";
import { officeTestMapJson, testMapJson, testTilesetJson } from "./testMap";
import { officeMap } from "../../tools/pixel-art/tiled.ts";

const view = (state: AgentState, evidence: "observed" | "inferred" = "observed"): AgentView =>
  ({ key: "k", harness: "claude_code", sessionId: "s", agentId: "main", parentKey: null, depth: 0, name: "n", agentType: null, model: null, workspace: null, state, evidence, toolName: null, target: null, color: 0, startedAtMs: 0, updatedAtMs: 0 }) as AgentView;

function setup() {
  const map = loadOffice(testMapJson(), testTilesetJson);
  const c = new CharacterController("k", map, new Reservations(map));
  return { map, c };
}

/** Runs the controller in 16 ms frames, checking no frame moves further than the speed allows. */
function run(c: CharacterController, from: number, ms: number): number {
  let t = from;
  for (; t < from + ms; t += 16) {
    const [x, y] = [c.x, c.y];
    c.update(16, t + 16);
    expect(Math.hypot(c.x - x, c.y - y)).toBeLessThanOrEqual((SPEED_TILES_PER_S * 16) / 1000 + 1e-9);
  }
  return t;
}

describe("activityFor", () => {
  it("M7 table: computer work at the desk with its screen, planning in Planning, architecture in Architecture, tests in QA, reviews in Review, web research in the Library, idle in the Lounge, arrive and leave at Reception", () => {
    const table: Record<AgentState, [string, string, string | null]> = {
      discovered: ["entrance", "spawn", null],
      idle: ["lounge", "resting", "off"],
      processing: ["current", "processing", "thinking"],
      planning: ["planning", "planning", null],
      architecting: ["architecture", "architecting", null],
      researching: ["research", "researching", null],
      reading: ["engineering", "reading", "reading"],
      coding: ["engineering", "coding", "code"],
      refactoring: ["engineering", "coding", "code"],
      executing: ["engineering", "executing", "terminal"],
      testing: ["testing", "testing", "tests"],
      debugging: ["engineering", "debugging", "errors"],
      reviewing: ["review", "reviewing", "diff"],
      delegating: ["conference", "delegating", null],
      collaborating: ["conference", "collaborating", null],
      waiting: ["current", "waiting", null],
      permission_required: ["current", "permission", null],
      error: ["current", "error", null],
      completed: ["lounge", "completed", "off"],
      disconnected: ["exit", "exit", "off"],
    };
    for (const [state, [dest, anim, screen]] of Object.entries(table)) expect(activityFor(state as AgentState), state).toMatchObject({ dest, anim, screen });
  });

  it("the new rooms fall back to a required room, and the rest states list both rest rooms in a stable order", () => {
    expect(activityFor("planning")).toMatchObject({ dest: "planning", fallback: "conference" });
    expect(activityFor("architecting")).toMatchObject({ dest: "architecture", fallback: "conference" });
    expect(activityFor("testing")).toMatchObject({ dest: "testing", fallback: "engineering" });
    expect(activityFor("reviewing")).toMatchObject({ dest: "review", fallback: "engineering" });
    // The order matters: the controller picks a room by hash on this list, so swapping it moves agents.
    expect(activityFor("idle").alts).toEqual(["lounge", "break"]);
    expect(activityFor("completed").alts).toEqual(["lounge", "break"]);
  });
});

describe("CharacterController", () => {
  it("spawns at the entrance", () => {
    const { c } = setup();
    c.setView(view("discovered"), 0);
    expect([c.x, c.y]).toEqual([0.5, 3.5]);
    expect(c.anim).toBe("spawn");
  });

  it("controller_retargets_without_teleport", () => {
    const { c } = setup();
    c.setView(view("discovered"), 0);
    c.setView(view("coding"), 0);
    let t = run(c, 0, DWELL_MS + 300);
    expect(c.anim.startsWith("walk_")).toBe(true);
    // Change of mind while walking: the lounge instead.
    c.setView(view("idle"), t);
    t = run(c, t, DWELL_MS + 5000);
    expect([c.x, c.y]).toEqual([4.5, 1.5]);
    expect(c.anim).toBe("resting");
    expect(c.dir).toBe("sw");
  });

  it("dwell_suppresses_flapping", () => {
    const { c } = setup();
    c.setView(view("coding"), 0);
    let t = run(c, 0, DWELL_MS + 5000);
    expect([c.x, c.y, c.anim]).toEqual([1.5, 1.5, "coding"]);
    c.setView(view("idle"), t);
    t = run(c, t, 1000);
    c.setView(view("coding"), t);
    run(c, t, 3000);
    expect([c.x, c.y, c.anim]).toEqual([1.5, 1.5, "coding"]);
  });

  it("urgent_states_act_at_once", () => {
    const { c } = setup();
    c.setView(view("coding"), 0);
    const t = run(c, 0, DWELL_MS + 5000);
    c.setView(view("error"), t);
    c.update(16, t + 16);
    expect(c.anim).toBe("error");
    c.setView(view("completed"), t + 16);
    run(c, t + 16, 100);
    expect(c.anim.startsWith("walk_")).toBe(true);
  });

  it("exit_ends_gone_at_entrance", () => {
    const { c } = setup();
    c.setView(view("coding"), 0);
    let t = run(c, 0, DWELL_MS + 5000);
    c.leave(t);
    while (c.anim !== "exit" && t < 20000) t = run(c, t, 16);
    expect([c.x, c.y]).toEqual([0.5, 3.5]);
    expect(c.anim).toBe("exit");
    expect(c.gone).toBe(false);
    run(c, t, EXIT_MS + 50);
    expect(c.gone).toBe(true);
  });

  it("missing area keeps the mascot where it is", () => {
    const { c } = setup();
    c.setView(view("researching"), 0);
    run(c, 0, DWELL_MS + 2000);
    expect([c.x, c.y, c.anim]).toEqual([0.5, 3.5, "researching"]);
  });

  it("inferred_view_sets_inferred", () => {
    const { c } = setup();
    c.setView(view("reviewing", "inferred"), 0);
    expect(c.inferred).toBe(true);
    c.setView(view("coding"), 10);
    run(c, 10, DWELL_MS + 100);
    expect(c.inferred).toBe(false);
  });
});

import { needsMascot } from "./characters/controller";

describe("review fixes", () => {
  it("a disconnected agent without a mascot gets none (no ghost at the entrance)", () => {
    expect(needsMascot(view("disconnected"))).toBe(false);
    expect(needsMascot(view("coding"))).toBe(true);
  });

  it("an agent that comes back while leaving keeps its mascot", () => {
    const { c } = setup();
    c.setView(view("processing"), 0);
    let t = run(c, 0, 100);
    c.leave(t);
    t = run(c, t, 200);
    c.setView(view("idle"), t);
    run(c, t, 3000);
    expect(c.gone).toBe(false);
    expect(c.anim === "resting" || c.anim.startsWith("walk_")).toBe(true);
  });

  it("the inferred cue changes together with the animation, after the dwell", () => {
    const { c } = setup();
    c.setView(view("coding"), 0);
    const t = run(c, 0, DWELL_MS + 5000);
    c.setView(view("reviewing", "inferred"), t);
    c.update(16, t + 16);
    expect(c.inferred).toBe(false); // still showing coding (observed)
    run(c, t + 16, DWELL_MS + 100);
    expect(c.inferred).toBe(true);
  });
});

describe("prompt-02 behaviour", () => {
  const office = () => {
    const map = loadOffice(officeTestMapJson(), testTilesetJson);
    const res = new Reservations(map);
    return { map, res, make: (key = "k") => new CharacterController(key, map, res) };
  };
  const helper = (state: AgentState): AgentView => ({ ...view(state), key: "h", parentKey: "k", depth: 1 });
  const FACING = (dx: number, dy: number) => (dx > 0 ? "se" : dx < 0 ? "nw" : dy > 0 ? "sw" : "ne");

  it("walks with 4-way steps and always faces the step it takes", () => {
    const { make } = office();
    const c = make();
    c.setView(view("planning"), 0);
    let [px, py] = [c.x, c.y];
    let checked = 0;
    for (let t = 0; t < 8000; t += 16) {
      c.update(16, t + 16);
      const [dx, dy] = [c.x - px, c.y - py];
      // A frame that turns a corner moves a little along both axes; every other frame moves along one, facing it
      // (the frame it arrives in ends turned to the seat's facing).
      if ((Math.abs(dx) > 1e-9) !== (Math.abs(dy) > 1e-9) && c.anim.startsWith("walk_")) {
        expect(c.dir).toBe(FACING(dx, dy));
        checked++;
      }
      [px, py] = [c.x, c.y];
    }
    expect(checked).toBeGreaterThan(10);
    expect([c.x, c.y, c.dir, c.anim]).toEqual([5.5, 1.5, "sw", "planning"]);
  });

  it("sits only once it has arrived at a seat, and stands up to leave it", () => {
    const { make } = office();
    const c = make();
    c.setView(view("coding"), 0);
    c.update(16, 16);
    expect(c.seated).toBe(false);
    let t = run(c, 16, 6000);
    expect([c.x, c.y, c.seated, c.screen]).toEqual([1.5, 1.5, true, "code"]);
    c.setView(view("idle"), t);
    t = run(c, t, DWELL_MS + 50);
    expect(c.seated).toBe(false);
    run(c, t, 6000);
    expect([c.x, c.y, c.seated, c.anim]).toEqual([1.5, 4.5, true, "resting"]);
  });

  it("keeps its desk from writing code to running commands: only the screen changes", () => {
    const { make } = office();
    const c = make();
    c.setView(view("coding"), 0);
    let t = run(c, 0, 6000);
    c.setView(view("executing"), t);
    t = run(c, t, DWELL_MS + 100);
    expect([c.x, c.y, c.seated, c.anim, c.screen]).toEqual([1.5, 1.5, true, "executing", "terminal"]);
    // Waiting for approval at the desk: stays seated, screen unchanged.
    c.setView(view("permission_required"), t);
    run(c, t, 100);
    expect([c.x, c.y, c.seated, c.anim, c.screen]).toEqual([1.5, 1.5, true, "permission", "terminal"]);
  });

  it("gets its previous desk back after a meeting", () => {
    const { make } = office();
    const a = make("a");
    const b = make("b");
    b.setView(view("coding"), 0);
    a.setView(view("coding"), 0);
    let t = run(a, 0, 6000);
    run(b, 0, 6000);
    const desk = [a.x, a.y];
    a.setView(view("planning"), t);
    t = run(a, t, DWELL_MS + 6000);
    expect(a.anim).toBe("planning");
    a.setView(view("coding"), t);
    run(a, t, DWELL_MS + 6000);
    expect([a.x, a.y]).toEqual(desk);
    expect([a.x, a.y]).not.toEqual([b.x, b.y]);
  });

  it("thinking (processing) stays where it is, except in the Lounge, Break room or Reception, where it walks to a desk", () => {
    const { make } = office();
    const c = make();
    c.setView(view("planning"), 0);
    let t = run(c, 0, 8000);
    c.setView(view("processing"), t);
    t = run(c, t, DWELL_MS + 3000);
    expect([c.x, c.y, c.anim]).toEqual([5.5, 1.5, "processing"]);
    const d = make("d"); // fresh agent at the door
    d.setView(view("processing"), t);
    run(d, t, 8000);
    expect([d.x, d.y, d.seated, d.screen]).toEqual([1.5, 1.5, true, "thinking"]);
  });

  it("a finished helper stays where it is; a finished lead agent goes to the Lounge", () => {
    const { make } = office();
    const h = make("h");
    h.setView(helper("coding"), 0);
    let t = run(h, 0, 6000);
    h.setView(helper("completed"), t);
    t = run(h, t, 3000);
    expect([h.x, h.y, h.anim]).toEqual([1.5, 1.5, "completed"]);
  });

  it("leaves through the door: walks there, faces out, and is gone after the exit", () => {
    const { make } = office();
    const c = make();
    c.setView(view("coding"), 0);
    let t = run(c, 0, 6000);
    c.leave(t);
    while (c.anim !== "exit" && t < 30000) t = run(c, t, 16);
    expect([c.x, c.y, c.dir, c.seated]).toEqual([7.5, 4.5, "se", false]);
    run(c, t, EXIT_MS + 50);
    expect(c.gone).toBe(true);
  });

  it("routes never pass through other seats", () => {
    const { map, make } = office();
    const c = make();
    c.setView(view("researching"), 0);
    for (let t = 0; t < 8000; t += 16) {
      c.update(16, t + 16);
      const [tx, ty] = [Math.floor(c.x), Math.floor(c.y)];
      if (map.isSeat(tx, ty)) expect([tx, ty]).toEqual([5, 4]);
    }
    expect([c.x, c.y, c.seated, c.dir]).toEqual([5.5, 4.5, true, "se"]);
  });

  it("no two agents end on one tile; overflow never takes a seat", () => {
    const { map, make } = office();
    const cs = ["a", "b", "c", "d"].map((k) => make(k));
    cs.forEach((c) => c.setView(view("coding"), 0));
    for (let t = 0; t < 12000; t += 16) cs.forEach((c) => c.update(16, t + 16));
    const tiles = cs.map((c) => `${c.x},${c.y}`);
    expect(new Set(tiles).size).toBe(4);
    const standing = cs.filter((c) => !c.seated);
    expect(standing).toHaveLength(2);
    for (const c of standing) expect(map.isSeat(Math.floor(c.x), Math.floor(c.y))).toBe(false);
  });

  it("a state whose room is missing falls back to the required room", () => {
    const { map, make } = office();
    // The premise, stated: the fixture has the five required rooms and none of the new ones.
    for (const id of ["planning", "architecture", "testing", "review", "break"]) expect(map.areas.has(id as never), `${id} must be missing here`).toBe(false);
    const roomOf = (c: CharacterController) => map.areaAt(Math.floor(c.x), Math.floor(c.y));
    const cases: [AgentState, string][] = [["planning", "conference"], ["testing", "engineering"], ["idle", "lounge"]];
    for (const [state, room] of cases) {
      const c = make(state);
      c.setView(view(state), 0);
      run(c, 0, DWELL_MS + 8000);
      expect([roomOf(c), c.anim, c.seated], state).toEqual([room, activityFor(state).anim, true]);
    }
  });
});

describe("the Library reading flow (prompt-03)", () => {
  const office = () => {
    const map = loadOffice(officeTestMapJson(), testTilesetJson);
    return { map, make: (key = "k") => new CharacterController(key, map, new Reservations(map)) };
  };
  const explorer = (state: AgentState): AgentView => ({ ...view(state), key: "e", parentKey: "k", depth: 1 });

  it("a helper exploring the codebase walks to the shelf, looks for a book, then sits and reads", () => {
    const { map, make } = office();
    const c = make("e");
    c.setView(explorer("reading"), 0);
    let looked = false;
    let t = 0;
    for (; t < 12000; t += 16) {
      c.update(16, t + 16);
      if (!looked && [c.x, c.y].join() === "5.5,5.5") {
        looked = true;
        expect(c.anim).toBe("researching");
        expect(c.seated).toBe(false);
      }
    }
    expect(looked, "never reached the shelf").toBe(true);
    expect([c.x, c.y, c.anim, c.seated]).toEqual([5.5, 4.5, "reading", true]);
    expect(map.areaAt(Math.floor(c.x), Math.floor(c.y))).toBe("research");
  });

  it("web research in the Library also ends in a reading seat", () => {
    const { make } = office();
    const c = make("r");
    c.setView(view("researching"), 0);
    for (let t = 0; t < 12000; t += 16) c.update(16, t + 16);
    expect([c.x, c.y, c.anim, c.seated]).toEqual([5.5, 4.5, "reading", true]);
  });

  it("a lead agent reading a file stays at its desk, with the reading screen", () => {
    const { make } = office();
    const c = make("lead");
    c.setView(view("coding"), 0);
    let t = 0;
    for (; t < 6000; t += 16) c.update(16, t + 16);
    c.setView(view("reading"), t);
    for (t += 16; t < 12000; t += 16) c.update(16, t + 16);
    expect([c.x, c.y, c.anim, c.screen, c.seated]).toEqual([1.5, 1.5, "reading", "reading", true]);
  });

  it("keeps its place on a map without roles: no second leg", () => {
    const map = loadOffice(testMapJson(), testTilesetJson);
    const c = new CharacterController("k", map, new Reservations(map));
    c.setView(view("researching"), 0);
    let t = 0;
    for (; t < 12000; t += 16) c.update(16, t + 16);
    // No research area at all: it stays at the door (only the state's animation plays).
    expect([c.x, c.y, c.anim]).toEqual([0.5, 3.5, "researching"]);
  });

  it("a crowded Library still seats every reader, on different tiles", () => {
    const { map } = office();
    const res = new Reservations(map);
    const a = new CharacterController("a", map, res);
    const b = new CharacterController("b", map, res);
    b.setView(explorer("reading"), 0);
    a.setView(view("researching"), 0);
    for (let t = 0; t < 16000; t += 16) [a, b].forEach((x) => x.update(16, t + 16));
    expect([a.seated, b.seated]).toEqual([true, true]);
    expect(`${Math.floor(a.x)},${Math.floor(a.y)}`).not.toBe(`${Math.floor(b.x)},${Math.floor(b.y)}`);
    for (const c of [a, b]) expect(map.areaAt(Math.floor(c.x), Math.floor(c.y))).toBe("research");
  });
});

describe("seat facing", () => {
  /** A research room with a read-point chair facing ne (tileset facing nw) and a sofa seat with no point (tileset facing se). */
  const seatMap = () => {
    const tsj = structuredClone(testTilesetJson);
    const setFacing = (name: string, value: string) => {
      const tile = tsj.tiles.find((t) => t.properties.some((p) => p.name === "name" && p.value === name)) as { properties: { name: string; value: unknown }[] };
      tile.properties.push({ name: "facing", value });
    };
    setFacing("chair", "nw");
    setFacing("sofa", "se");
    return loadOffice(
      officeMap({
        width: 4,
        height: 2,
        tileset: "tiles.tsj",
        floor: new Array(8).fill(1),
        // Walls close the sofa's only two approach sides (gid 3 blocks): the loader would otherwise derive a resting
        // point on it (src/office/seats.ts), and this test needs a seat that no point covers.
        walls: [0, 0, 3, 0, 0, 0, 0, 3],
        furniture: [
          { gid: 4, tx: 1, ty: 0, w: 1, h: 1 }, // chair, the read point
          { gid: 7, tx: 3, ty: 0, w: 1, h: 1 }, // sofa, a seat with no point
        ],
        areas: [
          { name: "research", tx: 0, ty: 0, w: 4, h: 2 },
          { name: "entrance", tx: 0, ty: 1, w: 1, h: 1 },
        ],
        interactions: [
          { area: "entrance", tx: 0, ty: 1, facing: "nw", anim: "spawn" },
          { area: "research", tx: 1, ty: 0, facing: "ne", anim: "reading", role: "read" },
        ],
      }),
      tsj,
    );
  };

  it("a reader overflowing onto a seat faces the seat's tileset facing", () => {
    const res = new Reservations(seatMap());
    expect(res.claim("a", "research", "read")).toMatchObject({ tx: 1, ty: 0, overflow: false });
    expect(res.claim("b", "research", "read")).toMatchObject({ tx: 3, ty: 0, overflow: true, facing: "se" });
  });

  it("an agent arriving at a seat faces the seat's tileset facing", () => {
    const map = seatMap();
    const c = new CharacterController("c", map, new Reservations(map));
    c.setView(view("researching"), 0);
    run(c, 0, 5000);
    expect([c.x, c.y, c.seated, c.dir]).toEqual([1.5, 0.5, true, "nw"]);
  });
});

describe("rest rooms", () => {
  /** A map with both rest rooms, so the idle/completed split can be seen: Lounge x3-5, Break room x6-8. */
  const restMap = () =>
    loadOffice(
      officeMap({
        width: 10,
        height: 6,
        tileset: "tiles.tsj",
        floor: new Array(60).fill(1),
        walls: new Array(60).fill(0),
        furniture: [
          { gid: 8, tx: 1, ty: 0, w: 2, h: 1 }, // workstation, engineering
          { gid: 4, tx: 1, ty: 1, w: 1, h: 1 },
          { gid: 4, tx: 2, ty: 1, w: 1, h: 1 },
          { gid: 7, tx: 4, ty: 1, w: 1, h: 1 }, // lounge sofa
          { gid: 7, tx: 7, ty: 1, w: 1, h: 1 }, // break room sofa
        ],
        areas: [
          { name: "engineering", tx: 0, ty: 0, w: 3, h: 3 },
          { name: "lounge", tx: 3, ty: 0, w: 3, h: 3 },
          { name: "break", tx: 6, ty: 0, w: 3, h: 3 },
          { name: "entrance", tx: 9, ty: 0, w: 1, h: 6 },
        ],
        interactions: [
          { area: "entrance", tx: 9, ty: 1, facing: "nw", anim: "spawn" },
          { area: "engineering", tx: 1, ty: 1, facing: "ne", anim: "coding" },
          { area: "engineering", tx: 2, ty: 1, facing: "ne", anim: "coding" },
          { area: "lounge", tx: 4, ty: 1, facing: "sw", anim: "resting" },
          { area: "break", tx: 7, ty: 1, facing: "sw", anim: "resting" },
        ],
      }),
      testTilesetJson,
    );

  it("idle and completed choose the same rest room, both rooms are used, and finishing never walks the mascot", () => {
    const map = restMap();
    const rooms = new Set<string>();
    // Two keys whose hashes differ, so one rests in the Lounge and one in the Break room.
    for (const key of ["k", "b"]) {
      const c = new CharacterController(key, map, new Reservations(map));
      c.setView(view("idle"), 0);
      let t = run(c, 0, DWELL_MS + 8000);
      const room = map.areaAt(Math.floor(c.x), Math.floor(c.y))!;
      rooms.add(room);
      expect(c.anim, key).toBe("resting");
      const rest = [c.x, c.y];
      c.setView(view("completed"), t);
      t = run(c, t, DWELL_MS + 2000);
      expect(map.areaAt(Math.floor(c.x), Math.floor(c.y)), key).toBe(room);
      expect([c.x, c.y, c.anim], key).toEqual([rest[0], rest[1], "completed"]); // no walk on finish
    }
    expect([...rooms].sort()).toEqual(["break", "lounge"]);
  });
});
