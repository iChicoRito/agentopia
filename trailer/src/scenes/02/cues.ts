// Scene 02 visual schedule: each office's cut and its four beat-timed zooms (02/script.ts ZOOM_BEATS). Every frame
// resolves through the beat map; no hand-typed frames.
import type {Cue} from "../../timing/types.ts";

const OFFICES = [["garage", 6], ["cafe", 8], ["studio", 10]] as const;

export const SCENE_02_CUES: Cue[] = [
  ...OFFICES.flatMap(([office, bar]): Cue[] => [
    {id: `02-${office}`, ref: {kind: "bar", bar}},
    {id: `02-${office}-zoom-in-1`, ref: {kind: "barBeat", bar, beatInBar: 2}},
    {id: `02-${office}-zoom-out-1`, ref: {kind: "barBeat", bar, beatInBar: 4}},
    {id: `02-${office}-zoom-in-2`, ref: {kind: "barBeat", bar: bar + 1, beatInBar: 1}},
    {id: `02-${office}-zoom-out-2`, ref: {kind: "barBeat", bar: bar + 1, beatInBar: 3}},
  ]),
  {id: "02-cut", ref: {kind: "bar", bar: 12}},
];
