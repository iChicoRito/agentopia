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

  test("codenames stay known after an agent is removed, and stored ones can be remembered", () => {
    store().applySnapshot(1, [view("a", { name: "Lyra", color: 3 })]);
    store().applyDelta({ seq: 2, agents: [], removed: ["a"] });
    expect(store().names.a).toBe("Lyra");
    store().remember([{ key: "old", name: "Echo", color: 9 }, { key: "a", name: "Other", color: 1 }]);
    expect([store().names.old, store().colors.old]).toEqual(["Echo", 9]);
    expect(store().names.a).toBe("Lyra"); // what this run saw wins
  });
});
