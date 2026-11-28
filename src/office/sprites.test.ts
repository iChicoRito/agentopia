import { describe, expect, it } from "vitest";
import codexJson from "../assets/sprites/codex.json";
import deepseekJson from "../assets/sprites/deepseek.json";
import geminiJson from "../assets/sprites/gemini.json";
import indicatorJson from "../assets/sprites/indicators.json";
import mascotJson from "../assets/sprites/mascot.json";
import robotJson from "../assets/sprites/robot.json";
import screensJson from "../assets/sprites/screens.json";
import { swapRamp, tagFor } from "./characters/sprites";
import { activityFor, EXPLORE } from "./activityMap";
import type { AgentState } from "../types/agent";
import { ROBOTS } from "./characters/identity";

const refRobots = import.meta.glob<typeof robotJson>("../assets/sprites/reference-robots/*.json", { eager: true, import: "default" });
const robotSheets = Object.fromEntries(ROBOTS.map((id) => [id, refRobots[`../assets/sprites/reference-robots/${id}.json`]]));

describe("sprites", () => {
  it("swapRamp replaces only the four ramp colours", () => {
    const px = new Uint8ClampedArray([0xd9, 0x77, 0x57, 255, 1, 2, 3, 255, 0xd9, 0x77, 0x57, 0]);
    swapRamp(px, ["#000000", "#d97757", "#111111", "#222222"], ["#000000", "#4f9dde", "#111111", "#222222"]);
    expect([...px.slice(0, 4)]).toEqual([0x4f, 0x9d, 0xde, 255]);
    expect([...px.slice(4, 8)]).toEqual([1, 2, 3, 255]);
    expect([...px.slice(8)]).toEqual([0xd9, 0x77, 0x57, 0]); // transparent pixels untouched
  });

  it("tagFor: Claude mirrors the east facings; the other characters have all four drawn; exit walks out", () => {
    expect(tagFor("claude", "coding", "ne")).toEqual({ tag: "coding_back", flip: true });
    expect(tagFor("claude", "coding", "sw")).toEqual({ tag: "coding_front", flip: false });
    expect(tagFor("claude", "walk_front", "se")).toEqual({ tag: "walk_front", flip: true });
    expect(tagFor("codex", "coding", "se")).toEqual({ tag: "coding_se", flip: false });
    expect(tagFor("robot", "walk_back", "ne")).toEqual({ tag: "walk_ne", flip: false });
    expect(tagFor("whale" as never, "exit", "se").tag).toBe("walk_se");
    expect(tagFor("claude", "exit", "se")).toEqual({ tag: "walk_front", flip: true });
  });

  it("every sheet has a tag for every anim the activity map uses, in every facing", () => {
    const states: AgentState[] = ["discovered", "idle", "processing", "planning", "architecting", "researching", "reading", "coding", "refactoring", "executing", "testing", "debugging", "reviewing", "delegating", "collaborating", "waiting", "permission_required", "error", "completed", "disconnected"];
    const sheets = { claude: mascotJson, codex: codexJson, deepseek: deepseekJson, gemini: geminiJson, robot: robotJson, ...robotSheets } as const;
    for (const [id, json] of Object.entries(sheets)) {
      const tags = new Set(json.meta.frameTags.map((t) => t.name));
      for (const s of states)
        for (const d of ["ne", "nw", "se", "sw"] as const) {
          expect(tags.has(tagFor(id as keyof typeof sheets, activityFor(s).anim, d).tag), `${id} ${s} ${d}`).toBe(true);
          expect(tags.has(tagFor(id as keyof typeof sheets, d === "sw" || d === "se" ? "walk_front" : "walk_back", d).tag), `${id} walk ${d}`).toBe(true);
        }
    }
    for (const t of ["ring_parent", "ring_sub", "ring_parent_dotted", "ring_sub_dotted"]) expect(new Set(mascotJson.meta.frameTags.map((x) => x.name)).has(t), t).toBe(true);
    for (const json of [codexJson, deepseekJson, geminiJson, robotJson, ...Object.values(robotSheets)]) expect(json.meta).toMatchObject({ pivot: { x: 15, y: 28 } });
  });

  it("the indicator sheet has the four chat bubbles and the screen sheet every screen the activity map asks for", () => {
    const ind = new Set(indicatorJson.meta.frameTags.map((t) => t.name));
    for (const b of ["talk", "handoff", "done", "ask"]) expect(ind.has(`bubble_${b}`), b).toBe(true);
    const scr = new Set(screensJson.meta.frameTags.map((t) => t.name));
    const states: AgentState[] = ["idle", "processing", "reading", "coding", "executing", "testing", "debugging", "reviewing", "completed", "disconnected"];
    for (const s of states) {
      const screen = activityFor(s).screen;
      // A screen null means "keep what the desk showed"; only a real screen needs a frame.
      if (screen) expect(scr.has(`screen_${screen}`), s).toBe(true);
    }
    // The Library visit reads from a book, not from a desk monitor: its shelves' state asks for no screen.
    expect(EXPLORE).toMatchObject({ dest: "research", screen: null, then: { anim: "reading", screen: null } });
    expect(activityFor("reading")).toMatchObject({ dest: "engineering", screen: "reading" });
  });

  it("a monitor facing +x has its own mirrored screen tags", () => {
    // A desk longer along y (the QA bench) draws its monitors facing +x, so the app uses `screen_x_<kind>`.
    // Without those tags the frame lands on the monitor with the wrong plane (prompt-02 regression).
    const scr = new Set(screensJson.meta.frameTags.map((t) => t.name));
    const kinds = ["off", "thinking", "code", "reading", "diff", "terminal", "tests", "errors"];
    for (const k of kinds) {
      expect(scr.has(`screen_${k}`), k).toBe(true);
      expect(scr.has(`screen_x_${k}`), `x ${k}`).toBe(true);
    }
  });
});
