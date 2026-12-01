import { beforeEach, describe, expect, test } from "vitest";
import { event, view } from "../test/fixtures";
import { FEED_LIMIT, useAgents } from "./agents";

const store = () => useAgents.getState();

beforeEach(() => {
  useAgents.setState({ seq: 0, agents: {}, colors: {}, names: {}, events: [], selected: null, focusSeq: 0 });
});

describe("agents store", () => {
  test("replay store is separate from the live store", async () => {
    const { useReplayAgents } = await import("./agents");
    useReplayAgents.getState().applyDelta({ seq: 1, agents: [view("replayed")], removed: [] });
    expect(Object.keys(useReplayAgents.getState().agents)).toEqual(["replayed"]);
    expect(store().agents, "the live store is untouched").toEqual({});
  });

  test("snapshot replaces all agents", () => {
    store().applySnapshot(3, [view("a")]);
    store().applySnapshot(4, [view("b")]);
    expect(Object.keys(store().agents)).toEqual(["b"]);
    expect(store().seq).toBe(4);
  });

  test("delta with old seq is ignored", () => {
    store().applySnapshot(5, [view("a", { state: "coding" })]);
    store().applyDelta({ seq: 5, agents: [view("a", { state: "reading" })], removed: [] });
    expect(store().agents.a.state).toBe("coding");
    store().applyDelta({ seq: 6, agents: [view("a", { state: "testing" }), view("b")], removed: [] });
    expect(store().agents.a.state).toBe("testing");
    expect(store().agents.b).toBeDefined();
    expect(store().seq).toBe(6);
  });

  test("removed keys are dropped and their selection cleared", () => {
    store().applySnapshot(1, [view("a"), view("b")]);
    store().select("a");
    store().applyDelta({ seq: 2, agents: [], removed: ["a"] });
    expect(Object.keys(store().agents)).toEqual(["b"]);
    expect(store().selected).toBeNull();
  });

  test("a delta of removals alone keeps the colour and name maps untouched", () => {
    store().applySnapshot(1, [view("a", { name: "Lyra", color: 3 }), view("b")]);
    const { colors, names } = store();
    store().applyDelta({ seq: 2, agents: [], removed: ["a"] });
    // Same objects: the feed (and anything else reading them) does not re-render for a removal.
    expect(store().colors).toBe(colors);
    expect(store().names).toBe(names);
    expect(store().colors).toEqual({ a: 3, b: 0 });
  });

  test("a delta with an agent still keeps every earlier colour and name", () => {
    store().applySnapshot(1, [view("a", { name: "Lyra", color: 3 }), view("b", { name: "Orion", color: 5 })]);
    store().applyDelta({ seq: 2, agents: [view("b", { name: "Orion", color: 6 })], removed: [] });
    expect(store().colors).toEqual({ a: 3, b: 6 });
    expect(store().names).toEqual({ a: "Lyra", b: "Orion" });
  });

  test("feed keeps last 500", () => {
    store().appendEvents(Array.from({ length: 300 }, (_, i) => event(i)));
    store().appendEvents(Array.from({ length: 300 }, (_, i) => event(300 + i)));
    expect(store().events).toHaveLength(FEED_LIMIT);
    expect(store().events[0].tsMs).toBe(100);
    expect(store().events[FEED_LIMIT - 1].tsMs).toBe(599);
  });

  test("feed drops duplicates and stays in time order", () => {
    store().appendEvents([event(5), event(9)]);
    store().appendEvents([event(7), event(9)]);
    expect(store().events.map((e) => e.tsMs)).toEqual([5, 7, 9]);
  });

  test("selecting the same agent again still asks the office to re-frame it", () => {
    store().applySnapshot(1, [view("a")]);
    store().select("a");
    const first = store().focusSeq;
    store().select("a");
    expect(store().selected).toBe("a");
    expect(store().focusSeq).toBe(first + 1);
  });
});

describe("agent colours", () => {
  test("feed row keeps color after agent removal", () => {
    store().applySnapshot(1, [view("a", { color: 7 })]);
    store().applyDelta({ seq: 2, agents: [], removed: ["a"] });
    expect(store().agents.a).toBeUndefined();
    expect(store().colors.a).toBe(7);
    store().applySnapshot(3, [view("b", { color: 2 })]);
    expect(store().colors).toEqual({ a: 7, b: 2 });
  });

  test("a removal past the identity limit cuts the maps back to live agents and feed rows", () => {
    const many = Array.from({ length: 1100 }, (_, i) => view(`k${i}`, { name: `N${i}`, color: i % 16 }));
    store().applySnapshot(1, many);
    expect(Object.keys(store().colors)).toHaveLength(1100);
    store().applyDelta({ seq: 2, agents: [], removed: many.map((a) => a.key) });
    // Nothing is live and the feed is empty: no kept row or live agent can show these any more.
    expect(store().colors).toEqual({});
    expect(store().names).toEqual({});
  });

  test("a feed trim past the identity limit keeps the names and colours of kept rows and live agents", () => {
    store().remember([
      { key: "claude_code:s1:main", name: "Stored", color: 2 },
      { key: "claude_code:s2:old", name: "Old", color: 7 },
    ]);
    store().applySnapshot(1, Array.from({ length: 1100 }, (_, i) => view(`k${i}`, { color: i % 16 })));
    store().applySnapshot(2, [view("claude_code:s1:main", { agentId: "main", name: "Atlas", color: 4 })]);
    // 600 events: the last ten are an agent that is no longer live but has a row in the kept feed.
    store().appendEvents(Array.from({ length: 600 }, (_, i) => event(i, i < 590 ? { agentId: "main" } : { sessionId: "s2", agentId: "old" })));
    expect(store().events).toHaveLength(FEED_LIMIT);
    expect(store().names).toEqual({ "claude_code:s1:main": "Atlas", "claude_code:s2:old": "Old" });
    expect(store().colors).toEqual({ "claude_code:s1:main": 4, "claude_code:s2:old": 7 });
    expect(store().names.k0, "an agent nothing shows is gone").toBeUndefined();
  });

  test("a trim below the identity limit leaves old names and colours alone", () => {
    store().remember([{ key: "claude_code:s2:old", name: "Old", color: 7 }]);
    store().appendEvents(Array.from({ length: FEED_LIMIT + 10 }, (_, i) => event(i, { agentId: "main" })));
    expect(store().events).toHaveLength(FEED_LIMIT);
    expect(store().names["claude_code:s2:old"]).toBe("Old");
  });

  test("codenames stay known after an agent is removed, and stored ones can be remembered", () => {
    store().applySnapshot(1, [view("a", { name: "Lyra", color: 3 })]);
    store().applyDelta({ seq: 2, agents: [], removed: ["a"] });
    expect(store().names.a).toBe("Lyra");
    store().remember([{ key: "old", name: "Echo", color: 9 }, { key: "a", name: "Other", color: 1 }]);
    expect([store().names.old, store().colors.old]).toEqual(["Echo", 9]);
    expect(store().names.a).toBe("Lyra"); // what this run saw wins
  });
});
