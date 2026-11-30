import { describe, expect, it } from "vitest";
import { formatMusicTime } from "./MusicPanel";

describe("formatMusicTime", () => {
  it("formats seconds as m:ss", () => {
    expect(formatMusicTime(0)).toBe("0:00");
    expect(formatMusicTime(9.9)).toBe("0:09");
    expect(formatMusicTime(65)).toBe("1:05");
    expect(formatMusicTime(600)).toBe("10:00");
  });

  it("reads 0:00 for a missing or broken duration", () => {
    expect(formatMusicTime(Number.NaN)).toBe("0:00");
    expect(formatMusicTime(Number.POSITIVE_INFINITY)).toBe("0:00");
    expect(formatMusicTime(-3)).toBe("0:00");
  });
});
