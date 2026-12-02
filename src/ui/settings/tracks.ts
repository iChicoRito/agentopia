import type { Track } from "../../music/player";
import { THEME_LABELS } from "../logo/logoCore";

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

/**
 * The tracks whose title contains the trimmed, case-insensitive query. An empty query keeps every
 * track, and a query that matches only a group name matches nothing: the filter reads titles only.
 */
export function filterTracks(tracks: readonly Track[], query: string): readonly Track[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return tracks;
  return tracks.filter((track) => track.title.toLowerCase().includes(needle));
}

/** The secondary line for a track: its theme label, or the group it belongs to. */
export function trackSubtitle(track: Track): string {
  if (track.theme !== null) return THEME_LABELS[track.theme] ?? track.theme;
  if (track.id === TITLE_TRACK_ID) return "Title screen";
  return "Office track";
}
