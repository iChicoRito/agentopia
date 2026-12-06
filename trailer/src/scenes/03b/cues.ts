// Scene 03b visual schedule: two live offices with leads and robots arriving. Every frame resolves through cueFrame.
import type {Cue} from "../../timing/types.ts";

export const SCENE_03B_CUES: Cue[] = [
  {id: "03b-offices", ref: {kind: "bar", bar: 17}},
  {id: "03b-arrivals", ref: {kind: "bar", bar: 18}},
  {id: "03b-work", ref: {kind: "bar", bar: 19}},
  {id: "03b-cut", ref: {kind: "bar", bar: 21}},
];
