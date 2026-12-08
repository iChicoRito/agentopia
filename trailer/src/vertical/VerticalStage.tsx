import type {ReactNode} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import {VERTICAL_H, VERTICAL_W} from './design.ts';

export type StageBump = {x: number; y: number};

/**
 * Scales the 540x960 design layer to the composition size. Every vertical scene is authored
 * in design px; this is the only component that reads the output resolution, so the same cut
 * renders at 1080x1920, 720x1280 and 540x960 without layout changes.
 *
 * `zoom` is the beat heartbeat (1 = none). The 1.006 overscan only appears while the drum
 * bump moves the frame, so no edge can show during a kick.
 */
export function VerticalStage({children, zoom = 1, bump}: {
  children: ReactNode;
  zoom?: number;
  bump?: StageBump;
}) {
  const {width, height} = useVideoConfig();
  const base = Math.min(width / VERTICAL_W, height / VERTICAL_H);
  const bumped = bump !== undefined && (bump.x !== 0 || bump.y !== 0);
  const scale = base * (bumped ? 1.006 : 1) * zoom;
  const x = Math.round(width / 2 - (VERTICAL_W / 2) * scale) + (bump?.x ?? 0);
  const y = Math.round(height / 2 - (VERTICAL_H / 2) * scale) + (bump?.y ?? 0);
  return (
    <AbsoluteFill style={{backgroundColor: '#000', overflow: 'hidden'}}>
      <div
        className="trailer-vertical"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: VERTICAL_W,
          height: VERTICAL_H,
          transformOrigin: '0 0',
          transform: `translate(${x}px, ${y}px) scale(${scale})`,
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
}
