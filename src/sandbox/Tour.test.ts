import { describe, expect, it } from "vitest";
import { placeCard } from "./Tour";

const view = { w: 1200, h: 800 };
const card = { w: 300, h: 200 };

describe("the tour card", () => {
  it("sits_centred_when_no_part_is_spotlit", () => {
    expect(placeCard(null, card, "bottom", view)).toEqual({ left: 450, top: 300 });
  });

  it("goes_on_the_preferred_side_when_it_fits", () => {
    const dock = { left: 10, top: 100, width: 60, height: 300 };
    expect(placeCard(dock, card, "right", view)).toEqual({ left: 84, top: 150 });
  });

  it("falls_back_to_a_side_that_fits_and_stays_inside_the_window", () => {
    // The Assets panel at the right edge: no room on the right, so the card goes left of it.
    const panel = { left: 950, top: 60, width: 245, height: 700 };
    expect(placeCard(panel, card, "right", view)).toEqual({ left: 636, top: 310 });
    // The help button in the top-right corner: below it, pulled back inside the window.
    const help = { left: 1160, top: 8, width: 32, height: 32 };
    expect(placeCard(help, card, "bottom", view)).toEqual({ left: 888, top: 54 });
  });

  it("goes_inside_a_part_as_big_as_the_office", () => {
    const canvas = { left: 0, top: 50, width: 950, height: 700 };
    const at = placeCard(canvas, card, "over", view);
    expect(at.top + card.h).toBeLessThanOrEqual(canvas.top + canvas.height);
    expect(at.left).toBe(325);
  });
});
