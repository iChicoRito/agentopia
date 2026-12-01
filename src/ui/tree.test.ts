import { describe, expect, it, test } from "vitest";
import { view } from "../test/fixtures";
import { buildTree, treeStructureKey } from "./tree";

const keys = (nodes: ReturnType<typeof buildTree>): unknown =>
  nodes.map((n) => (n.children.length ? [n.agent.key, keys(n.children)] : n.agent.key));

describe("buildTree", () => {
  test("nests subagents under their parent, oldest first", () => {
    const tree = buildTree([
      view("sub2", { parentKey: "main", startedAtMs: 30 }),
      view("main", { startedAtMs: 10 }),
      view("sub1", { parentKey: "main", startedAtMs: 20 }),
      view("nested", { parentKey: "sub1", startedAtMs: 40 }),
      view("other", { startedAtMs: 5 }),
    ]);
    expect(keys(tree)).toEqual(["other", ["main", [["sub1", ["nested"]], "sub2"]]]);
  });

  test("orphan subagent goes to the root", () => {
    const tree = buildTree([view("main"), view("lost", { parentKey: "gone", startedAtMs: 1 })]);
    expect(keys(tree)).toEqual(["main", "lost"]);
  });
});

describe("treeStructureKey", () => {
  it("ignores the fields that are only drawn on a row", () => {
    const layout = [view("a", { startedAtMs: 1 }), view("helper", { parentKey: "a", startedAtMs: 2 })];
    const busy = [
      view("a", { startedAtMs: 1, state: "coding", name: "Lyra", color: 5, evidence: "inferred", toolName: "Edit", target: "src/x.ts" }),
      view("helper", { parentKey: "a", startedAtMs: 2, state: "testing", name: "Echo", color: 9 }),
    ];
    // One tree for both: a delta here changes only what a row draws, and the rows read the live agent themselves.
    expect(treeStructureKey(false, busy)).toBe(treeStructureKey(false, layout));
  });

  it("changes when the set of agents, their nesting, order or workspace changes", () => {
    const one = [view("a", { startedAtMs: 1 }), view("b", { parentKey: "a", startedAtMs: 2 })];
    const base = treeStructureKey(false, one);
    expect(treeStructureKey(false, [one[0]]), "an agent left").not.toBe(base);
    expect(treeStructureKey(false, [one[0], view("b", { parentKey: null, startedAtMs: 2 })]), "re-parented").not.toBe(base);
    expect(treeStructureKey(false, [view("a", { startedAtMs: 1 }), view("b", { parentKey: "a", startedAtMs: 3 })]), "a new start time reorders").not.toBe(base);
    expect(treeStructureKey(false, [view("a", { startedAtMs: 1, workspace: "D:/work" }), one[1]]), "a workspace moves the row's group").not.toBe(base);
    expect(treeStructureKey(true, one), "grouping by workspace is another tree").not.toBe(base);
  });

  it("keeps agents apart when their fields contain the separators", () => {
    expect(treeStructureKey(false, [view("a\0b")])).not.toBe(treeStructureKey(false, [view("a"), view("b")]));
    expect(treeStructureKey(false, [view("a", { parentKey: "b\0c" })])).not.toBe(treeStructureKey(false, [view("a", { parentKey: "b" }), view("c")]));
  });
});
