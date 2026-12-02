import { describe, expect, it } from "vitest";
import { artworkKey } from "./artworkCache";

describe("artworkKey", () => {
  it("keys a themed track by its theme id", () => {
    expect(artworkKey("sakura")).toBe("theme:sakura");
    expect(artworkKey("sakura")).toBe(artworkKey("sakura"));
  });

  it("keys the neutral tile by the brand colour", () => {
    expect(artworkKey(null, "#c98235")).toBe("neutral:#c98235");
    expect(artworkKey(null, "#3366ff")).not.toBe(artworkKey(null, "#c98235"));
  });

  it("keeps themed and neutral keys apart", () => {
    expect(artworkKey("sakura")).not.toBe(artworkKey(null, "sakura"));
  });
});
