// Scene 04 visual schedule: floors, walls, furniture and rooms snap on their bar downbeats.
import type {Cue} from "../../timing/types.ts";

export const SCENE_04_CUES: Cue[] = [
  {id: "04-floor", ref: {kind: "bar", bar: 37}},
  {id: "04-floor-sweep", ref: {kind: "beat", index: 146}},
  {id: "04-walls", ref: {kind: "bar", bar: 38}},
  {id: "04-desks", ref: {kind: "bar", bar: 39}},
  {id: "04-seating", ref: {kind: "bar", bar: 40}},
  {id: "04-equipment", ref: {kind: "bar", bar: 41}},
  {id: "04-rooms", ref: {kind: "bar", bar: 42}},
  {id: "04-background", ref: {kind: "bar", bar: 43}},
  {id: "04-pan", ref: {kind: "beat", index: 171}},
  {id: "04-wide", ref: {kind: "bar", bar: 44}},
  {id: "04-live", ref: {kind: "beat", index: 175}},
  {id: "04-cut", ref: {kind: "bar", bar: 45}},
];
