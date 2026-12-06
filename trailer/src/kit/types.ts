/** A theme painting the trailer can draw. "moving" is the parallax scene from the kit. */
/** "moving-matched": the moving scene in the theme's own gradient colours (the logo kit's Moving matched mode). */
export type ThemeLayer = "gradient" | "scene" | "matched" | "moving" | "moving-matched";

/** One theme-blitz slot. Frames are resolved from W3's map; no frame constants live here. */
export interface BlitzSlot {
  theme: string;
  label: string;
  bar: number;
  beatInBar: number;
  half?: boolean;
}

/** A cue expressed as a bar/beat, hit or section reference, resolved through W3's timing module. */
export interface SceneCue {
  id: string;
  bar?: number;
  /** Omitted for a whole-bar cue. */
  beatInBar?: number;
  /** True for the half-beat after beatInBar. */
  half?: boolean;
  /** Named hit id from W3, e.g. "drop-pickup". */
  hit?: string;
  /** Named section id from W3, e.g. "theme-blitz". */
  section?: string;
}

/** A resolved cue in absolute main-map frames. */
export interface ResolvedCue {
  id: string;
  frame: number;
}
