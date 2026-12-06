import type {ComponentType} from 'react';

export type Cut = 'main' | '60' | '15';
export type SceneId = '01' | '02' | '03a' | '03b' | '04' | '04b' | '05' | '06' | '07' | '07b' | '08';
export type TrailerProps = {beatMarker: boolean};
export type SceneProps = {cut: Cut; startFrame: number; durationInFrames: number; recap?: boolean};
export type Scene = ComponentType<SceneProps>;
