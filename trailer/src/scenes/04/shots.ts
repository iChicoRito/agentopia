// The builder chrome recordings used inside scene 04. `available` flips to true when the file exists.
import type {CueRef} from "../../timing/types.ts";

export type ShotId = "S04-01" | "S04-02" | "S04-03" | "S04-04" | "S04-05" | "S04-06";

export type ShotDef = {
  id: ShotId;
  file: string;
  from: CueRef;
  to: CueRef;
  note: string;
  available?: boolean;
  inset?: {x: number; y: number; w: number; h: number};
  crop?: {x: number; y: number; w: number; h: number};
};

export const SHOT_DEFS: ShotDef[] = [
  {
    id: "S04-01", file: "media/recordings/S04-01-builder-floor.mp4", from: {kind: "bar", bar: 37}, to: {kind: "bar", bar: 38},
    note: "Builder floor",
  },
  {
    id: "S04-02", file: "media/recordings/S04-02-builder-wall.mp4", from: {kind: "bar", bar: 38}, to: {kind: "bar", bar: 39},
    note: "Builder wall", inset: {x: 624, y: 344, w: 320, h: 180},
  },
  {
    id: "S04-03", file: "media/recordings/S04-03-builder-furniture.mp4", from: {kind: "bar", bar: 39}, to: {kind: "bar", bar: 40},
    note: "Builder furniture", inset: {x: 624, y: 344, w: 320, h: 180},
  },
  {
    id: "S04-04", file: "media/recordings/S04-04-builder-rooms.mp4", from: {kind: "bar", bar: 42}, to: {kind: "bar", bar: 43},
    note: "Builder rooms", inset: {x: 624, y: 344, w: 320, h: 180},
  },
  {
    id: "S04-05", file: "media/recordings/S04-05-builder-background.mp4", from: {kind: "bar", bar: 43}, to: {kind: "beat", index: 171},
    note: "Builder background", inset: {x: 624, y: 344, w: 320, h: 180},
  },
  {
    id: "S04-06", file: "media/recordings/S04-06-live-office.mp4", from: {kind: "beat", index: 175}, to: {kind: "bar", bar: 45},
    note: "Live office chip", inset: {x: 624, y: 344, w: 320, h: 180},
  },
];
