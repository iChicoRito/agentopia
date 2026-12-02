import { describe, expect, it } from "vitest";
import { TRACKS } from "../../music/player";
import { groupTracks, TITLE_TRACK_ID } from "./tracks";

describe("groupTracks", () => {
  const groups = groupTracks(TRACKS);

  it("splits the library into office, title and theme groups", () => {
    expect(groups.map((g) => [g.id, g.label, g.tracks.length])).toEqual([
      ["office", "Office tracks", 5],
      ["title", "Title screen", 1],
      ["themes", "Themes", 49],
    ]);
  });

  it("puts every track in exactly one group", () => {
    const all = groups.flatMap((g) => g.tracks);
    expect(all).toHaveLength(TRACKS.length);
    expect(new Set(all.map((t) => t.id)).size).toBe(TRACKS.length);
  });

  it("puts the title track in its own group and keeps it out of the office group", () => {
    const title = groups.find((g) => g.id === "title");
    expect(title?.tracks.map((t) => t.id)).toEqual([TITLE_TRACK_ID]);
    expect(groups.find((g) => g.id === "office")?.tracks.some((t) => t.id === TITLE_TRACK_ID)).toBe(false);
    expect(groups.find((g) => g.id === "themes")?.tracks.every((t) => t.theme !== null)).toBe(true);
  });
});
