import { describe, expect, test } from "vitest";
import { view } from "../test/fixtures";
import { groupByWorkspace } from "./workspaces";

const shape = (agents = groupByWorkspace([])) => agents.map((g) => [g.label, g.nodes.map((n) => n.agent.key)]);

describe("workspaces", () => {
  test("agents group under their workspace folder name", () => {
    const groups = groupByWorkspace([
      view("a", { workspace: "D:\\Work\\shop", startedAtMs: 1 }),
      view("b", { workspace: "C:/code/api", startedAtMs: 2 }),
      view("c", { workspace: "D:\\Work\\shop", startedAtMs: 3 }),
    ]);
    expect(shape(groups)).toEqual([
      ["api", ["b"]],
      ["shop", ["a", "c"]],
    ]);
    expect(groups[1].title).toBe("D:\\Work\\shop");
  });

  test("subagents stay with their root's group", () => {
    const groups = groupByWorkspace([
      view("main", { workspace: "D:/shop" }),
      view("sub", { parentKey: "main", depth: 1, workspace: "D:/other" }),
    ]);
    expect(shape(groups)).toEqual([["shop", ["main"]]]);
    expect(groups[0].nodes[0].children.map((c) => c.agent.key)).toEqual(["sub"]);
  });

  test("agents without a workspace come last", () => {
    expect(shape(groupByWorkspace([view("x"), view("y", { workspace: "D:/zeta" })]))).toEqual([
      ["zeta", ["y"]],
      ["No project folder", ["x"]],
    ]);
  });
});
