import { expect, test } from "vitest";
import { view } from "../test/fixtures";
import { buildTree } from "./tree";
import { flatKeys, moveSelection, visibleKeys } from "./tree";

const tree = buildTree([
  view("a", { startedAtMs: 1 }),
  view("a1", { parentKey: "a", startedAtMs: 2 }),
  view("b", { startedAtMs: 3 }),
]);

test("flatKeys lists parents before their children, in tree order", () => {
  expect(flatKeys(tree)).toEqual(["a", "a1", "b"]);
});

test("arrow keys move the selection", () => {
  const keys = flatKeys(tree);
  expect(moveSelection(keys, null, "ArrowDown")).toBe("a");
  expect(moveSelection(keys, "a", "ArrowDown")).toBe("a1");
  expect(moveSelection(keys, "b", "ArrowDown")).toBe("b");
  expect(moveSelection(keys, "a1", "ArrowUp")).toBe("a");
  expect(moveSelection(keys, "a", "ArrowUp")).toBe("a");
  expect(moveSelection(keys, "a1", "Home")).toBe("a");
  expect(moveSelection(keys, "a", "End")).toBe("b");
  expect(moveSelection(keys, "a", "x")).toBeNull();
});

test("collapsed parents hide their children from the keyboard order", () => {
  expect(visibleKeys(tree, new Set())).toEqual(["a", "a1", "b"]);
  expect(visibleKeys(tree, new Set(["a"]))).toEqual(["a", "b"]);
  // Arrow keys never land on a hidden row.
  const keys = visibleKeys(tree, new Set(["a"]));
  expect(moveSelection(keys, "a", "ArrowDown")).toBe("b");
});
