export type Cut = 'main' | '60' | '15';
export type Confidence = 'high' | 'medium' | 'low';

export type Stamp = {sample: number; seconds: number; frame: number};
export type Beat = Stamp & {
  index: number;
  bar: number;
  /** 1-4; the main v2 map has one 3-beat and one 5-beat bar. */
  beatInBar: number;
  confidence: Confidence;
  halfBeat?: Stamp;
};
export type Section = {id: string; start: Stamp; end: Stamp; confidence: Confidence};
export type Hit = Stamp & {
  id: string;
  kind: 'accent' | 'stop' | 'kick' | 'snare' | 'crash';
  confidence: Confidence;
  beatIndex?: number;
};
export type CueRef =
  | {kind: 'beat' | 'halfBeat'; index: number}
  | {kind: 'bar'; bar: number}
  | {kind: 'barBeat'; bar: number; beatInBar: number; half?: boolean}
  | {kind: 'hit' | 'section'; id: string}
  | {kind: 'start'};
export type Cue = {id: string; ref: CueRef};
export type AudioSpan = {
  sourceStartSample: number;
  sourceEndSample: number;
  editStartSample: number;
  fadeInSamples: number;
  fadeOutSamples: number;
};
export type BeatMap = {
  cut: Cut;
  fps: 30;
  sampleRate: 48000;
  durationSamples: number;
  durationFrames: number;
  tempoBpm: number;
  meter: [4, 4];
  beats: Beat[];
  sections: Section[];
  hits: Hit[];
  pauses: {start: Stamp; end: Stamp}[];
  audioSpans: AudioSpan[];
  /** Main only: the end accent, where the track's own ring-out is silent, and the last sample. */
  ending?: {accent: Stamp; fadeStart: Stamp; end: Stamp};
};
