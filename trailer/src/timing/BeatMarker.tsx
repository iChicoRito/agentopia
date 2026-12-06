import {useCurrentFrame} from 'remotion';
import type {BeatMap} from './types.ts';

export type BeatMarkerProps = {map: BeatMap; enabled: boolean};

export function BeatMarker({map, enabled}: BeatMarkerProps) {
  const frame = useCurrentFrame();
  const beat = enabled ? map.beats.find(entry => entry.frame === frame) : undefined;
  if (!beat) return null;

  return (
    <div
      aria-hidden
      data-beat-marker={beat.beatInBar === 1 ? 'downbeat' : 'beat'}
      style={{
        position: 'absolute',
        right: 20,
        bottom: 20,
        width: 24,
        height: 24,
        zIndex: 100,
        backgroundColor: beat.beatInBar === 1 ? '#ffdc40' : '#52f5ff',
        border: '2px solid #161624',
        pointerEvents: 'none',
      }}
    />
  );
}
