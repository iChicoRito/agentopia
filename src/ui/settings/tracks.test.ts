import { describe, expect, it } from "vitest";
import { TRACKS } from "../../music/player";
import { filterTracks, groupTracks, TITLE_TRACK_ID, trackSubtitle } from "./tracks";

describe("groupTracks", () => {
  const groups = groupTracks(TRACKS);

  it("splits the library into office, title and theme groups", () => {
    expect(groups.map((g) => [g.id, g.label, g.tracks.length])).toEqual([
      ["office", "Office tracks", 5],
      ["title", "Title screen", 1],
      ["themes", "Themes", 50],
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

describe("filterTracks", () => {
  it("keeps every track for an empty or whitespace-only query", () => {
    expect(filterTracks(TRACKS, "")).toEqual(TRACKS);
    expect(filterTracks(TRACKS, "   ")).toEqual(TRACKS);
  });

  it("matches titles case-insensitively after trimming", () => {
    expect(filterTracks(TRACKS, "  CLOCK  ").map((t) => t.id)).toEqual(["clock-in-chimes"]);
  });

  it("matches title text only, not group labels", () => {
    expect(filterTracks(TRACKS, "Office tracks")).toEqual([]);
    expect(filterTracks(TRACKS, "Themes")).toEqual([]);
  });

  it("returns nothing when no title matches", () => {
    expect(filterTracks(TRACKS, "zzzzz")).toEqual([]);
  });

  it("keeps the group order and counts for an unfiltered library", () => {
    const filtered = groupTracks(filterTracks(TRACKS, ""));
    expect(filtered.map((g) => [g.id, g.tracks.length])).toEqual([
      ["office", 5],
      ["title", 1],
      ["themes", 50],
    ]);
  });

  it("filters within groups without moving a track to another group", () => {
    const filtered = groupTracks(filterTracks(TRACKS, "sakura"));
    expect(filtered.find((g) => g.id === "themes")?.tracks.map((t) => t.id)).toEqual(["sakura"]);
    expect(filtered.find((g) => g.id === "office")?.tracks).toEqual([]);
    expect(filtered.find((g) => g.id === "title")?.tracks).toEqual([]);
  });
});

describe("trackSubtitle", () => {
  it("labels office and title tracks by their group", () => {
    expect(trackSubtitle(TRACKS.find((t) => t.id === "clock-in-chimes")!)).toBe("Office track");
    expect(trackSubtitle(TRACKS.find((t) => t.id === TITLE_TRACK_ID)!)).toBe("Title screen");
  });

  it("labels a themed track with its appearance theme label", () => {
    expect(trackSubtitle(TRACKS.find((t) => t.theme === "sakura")!)).toBe("Sakura");
    expect(trackSubtitle(TRACKS.find((t) => t.theme === "summer")!)).toBe("Summer beach");
  });
});
