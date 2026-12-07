// Representative stills for the main trailer, including the prompt-24 showcases.
// `npm run storyboard` resolves `at` through cueFrame and renders Main frames
// (a Still composition cannot show a frame beyond 0).
import {compositionFrames, cueFrame, getBeatMap} from "../timing/map.ts";
import type {CueRef} from "../timing/types.ts";

export type StoryboardStill = {
  id: string;
  section: string;
  at: CueRef;
  offset?: number;
  note: string;
};

const beat = (bar: number, beatInBar = 1): CueRef => ({kind: "barBeat", bar, beatInBar});
const endAccent: CueRef = {kind: "hit", id: "end-accent"};
const lastFrameOffset = compositionFrames("main") - 1 - cueFrame(getBeatMap("main"), endAccent);

export const STORYBOARD_STILLS: StoryboardStill[] = [
  {id: "ST-01", section: "intro", at: beat(4, 3), offset: 5, note: "Terminal printing the real startup log, left-aligned"},
  {id: "ST-01b", section: "full-groove", at: {kind: "hit", id: "logo-slam"}, offset: 26, note: "Corporate HQ title screen: wordmark, subtitle, START"},
  {id: "ST-01c", section: "full-groove", at: beat(6), note: "Corporate HQ stinger into Offices Alive"},
  {id: "ST-02", section: "full-groove", at: beat(6, 4), offset: 9, note: "Garage Startup beside the animated Agents panel"},
  {id: "ST-02b", section: "full-groove", at: beat(9), offset: 6, note: "Corner Cafe and the Agents panel's live roster"},
  {id: "ST-03", section: "full-groove", at: beat(14, 3), offset: 4, note: "Agent select carousel: Gemini and two of its robots"},
  {id: "ST-04", section: "build", at: beat(19), offset: 1, note: "Server Ops beside the Activity feed"},
  {id: "ST-05", section: "build", at: beat(20, 2), note: "FEATURING OFFICE BUILDER on the Agent Command Center background"},
  {id: "ST-06", section: "build", at: beat(22, 3), note: "Part A: the hero builds walls"},
  {id: "ST-07", section: "build", at: beat(24), note: "Part A: zooming out to the builder wall while the hero builds"},
  {id: "ST-07b", section: "drive", at: beat(26), note: "Part A: the 3x3 builder wall, every screen at its own step"},
  {id: "ST-08", section: "drive", at: beat(29, 4), offset: 6, note: "Integrations: four coding apps and their Follow switches"},
  {id: "ST-08b", section: "change", at: beat(31), offset: 5, note: "Integrations: desktop apps and more tools"},
  {id: "ST-09", section: "drop-lead-in", at: beat(32, 3), note: "CHOOSE YOUR THEMES title card at the music change"},
  {id: "ST-10", section: "theme-blitz", at: beat(36), offset: 8, note: "Clean mid-showcase theme frame"},
  {id: "ST-10b", section: "theme-blitz", at: beat(40), offset: 25, note: "Grid zooming out from the last showcase theme"},
  {id: "ST-10c", section: "final-hit", at: {kind: "hit", id: "final-hit"}, offset: 6, note: "50+ more themes over the whole grid"},
  {id: "ST-12", section: "outro", at: beat(42, 2), offset: 7, note: "Research Library alone in the centre"},
  {id: "ST-12a", section: "outro", at: beat(42, 3), offset: 3, note: "Design Studio pops up with pixel particles"},
  {id: "ST-12b", section: "outro", at: beat(44, 4), offset: 13, note: "Nine offices with visible gaps between their floors"},
  {id: "ST-12c", section: "outro", at: beat(45, 2), offset: 2, note: "Recap flicker: one trailer scene per half-beat"},
  {id: "ST-13", section: "outro", at: beat(46, 3), offset: 12, note: "End card: the title screen flipping through the themes"},
  {id: "ST-13a", section: "ending", at: endAccent, note: "Download Now pressed on the end accent, at the white flash"},
  {id: "ST-13c", section: "ending", at: endAccent, offset: 12, note: "Golden end card settled after the flash and heartbeat"},
  {id: "ST-13b", section: "silent-tail", at: endAccent, offset: lastFrameOffset, note: "Last frame of the animated end card at 1:35"},
];
