import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BUILTIN_MAP, DEFAULT_MAP } from "../office/layout";
import { BuiltinTile, LayoutTile } from "./OfficePicker";

const noop = () => {};

describe("built-in and layouts-folder cards", () => {
  it("offer no delete or edit action", () => {
    const name = "Studio";
    const cards = [
      renderToStaticMarkup(createElement(BuiltinTile, { name: "Default office", map: DEFAULT_MAP, live: false, onUse: noop })),
      renderToStaticMarkup(createElement(BuiltinTile, { name: "Built-in office", map: BUILTIN_MAP, live: true, onUse: noop })),
      renderToStaticMarkup(createElement(LayoutTile, { name, live: false, onUse: noop })),
    ];
    for (const markup of cards) {
      expect(markup).not.toContain("Delete");
      expect(markup).not.toContain("Edit");
    }
  });

  it("say Built-in, and Live only on the one agents work in", () => {
    const live = renderToStaticMarkup(createElement(BuiltinTile, { name: "Built-in office", map: BUILTIN_MAP, live: true, onUse: noop }));
    const idle = renderToStaticMarkup(createElement(BuiltinTile, { name: "Default office", map: DEFAULT_MAP, live: false, onUse: noop }));
    expect(live).toContain("Built-in");
    expect(live).toContain("Live");
    expect(idle).toContain("Built-in");
    expect(idle).not.toContain("Live");
  });
});
