import { describe, expect, test } from "vitest";
import { view } from "../test/fixtures";
import { buildTree } from "./tree";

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
