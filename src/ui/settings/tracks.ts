import type { Track } from "../../music/player";

/** The reserved track for the title screen; it has no logo theme, so it needs its own group. */
export const TITLE_TRACK_ID = "default-title-screen";

export interface TrackGroup {
  id: "office" | "title" | "themes";
  label: string;
  tracks: readonly Track[];
}

/**
 * The Settings list's groups: the office library, the one title-screen track and every themed track.
 * Each track lands in exactly one group, in the input's order.
 */
export function groupTracks(tracks: readonly Track[]): readonly TrackGroup[] {
  return [
    { id: "office", label: "Office tracks", tracks: tracks.filter((t) => t.id !== TITLE_TRACK_ID && t.theme === null) },
    { id: "title", label: "Title screen", tracks: tracks.filter((t) => t.id === TITLE_TRACK_ID) },
    { id: "themes", label: "Themes", tracks: tracks.filter((t) => t.id !== TITLE_TRACK_ID && t.theme !== null) },
  ];
}
