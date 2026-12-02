import { describe, expect, test } from "vitest";
import { themeToPlay } from "./themeMusic";

describe("theme music decision", () => {
  test("the first render starts nothing", () => {
    expect(themeToPlay(null, "golden")).toBeNull();
  });

  test("an unchanged theme does not restart its track", () => {
    expect(themeToPlay("golden", "golden")).toBeNull();
  });

  test("a changed theme starts that theme's track", () => {
    expect(themeToPlay("golden", "winter")).toBe("winter");
  });

  test("changing back starts the previous theme's track again", () => {
    expect(themeToPlay("winter", "golden")).toBe("golden");
  });
});
