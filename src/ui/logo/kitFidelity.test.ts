import { describe, expect, it } from "vitest";
import * as kit from "./kit/agentopia-logo.js";
import { BACKGROUNDS, FX, LOGO, THEME_GROUPS, THEMES, THEME_LABELS } from "./logoCore";
import { BUTTON_STYLES } from "./buttonCore";

describe("kit fidelity", () => {
  it("copies the kit's logo art, ui palette and all 65 themes exactly", () => {
    expect(LOGO).toEqual(kit.LOGO);
    expect(THEMES).toEqual(kit.THEMES);
    expect(THEMES).toHaveLength(65);
  });

  it("copies every theme's FX and background exactly", () => {
    for (const id of kit.THEMES) {
      expect(FX[id], id).toEqual(kit.FX[id]);
      expect(BACKGROUNDS[id], id).toEqual(kit.BACKGROUNDS[id]);
    }
  });

  it("uses the kit's classic and office groups", () => {
    expect(THEME_GROUPS).toEqual(kit.THEME_GROUPS);
    expect(THEME_GROUPS.classic).toHaveLength(50);
    expect(THEME_GROUPS.office).toHaveLength(15);
  });

  it("labels every theme", () => {
    for (const id of THEMES) expect(THEME_LABELS[id], id).toBeTruthy();
  });

  it("uses the kit's button styles for all 65 themes", () => {
    expect(BUTTON_STYLES).toEqual(kit.BUTTON_STYLES);
  });
});
