import {AbsoluteFill, Easing, interpolate, useCurrentFrame} from 'remotion';
import {PixelBurst, PixelFlash} from '../../effects/pixelVfx.tsx';
import {Label} from '../../kit/Label.tsx';
import {ThemeStage} from '../../kit/ThemeStage.tsx';
import type {ThemeLayer} from '../../kit/types.ts';
import {VERTICAL_H, VERTICAL_W} from '../design.ts';

/** The same three announcement cards as the landscape trailer, sized for the 540x960 frame. */
const CARDS = {
  'YOUR AGENT IS READY': {theme: 'arcade', layer: 'moving', dim: 0.75, color: '#ffd34d'},
  'FEATURING OFFICE BUILDER': {theme: 'command', layer: 'matched', dim: 0.1, color: '#74ebdc'},
  'CHOOSE YOUR THEMES': {theme: 'rainbow', layer: 'moving-matched', dim: 0.35, color: '#ffd34d'},
} satisfies Record<string, {theme: string; layer: ThemeLayer; dim: number; color: string}>;

type Announcement = keyof typeof CARDS;

/**
 * The vertical announcement card: the same themed background and pixel banner as the 16:9 cut,
 * but 540x960. The banner is 492 design px wide and its copy is scale 3 so the longest title fits.
 */
export default function VerticalAnnounce({text, durationInFrames}: {
  text: Announcement;
  durationInFrames: number;
}) {
  const frame = useCurrentFrame();
  const card = CARDS[text];
  const color = card.color;
  const edge = Math.max(1, Math.min(7, Math.floor(durationInFrames / 3)));
  const entrance = interpolate(frame, [0, edge], [0, 1], {
    easing: Easing.out(Easing.cubic), extrapolateRight: 'clamp',
  });
  const exit = interpolate(frame, [durationInFrames - edge, durationInFrames], [1, 0], {
    easing: Easing.in(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const width = Math.round(492 * entrance * exit);
  const top = 374;
  const height = 118;
  return (
    <AbsoluteFill style={{background: '#070a16', overflow: 'hidden'}}>
      <ThemeStage theme={card.theme} layer={card.layer} dim={card.dim} width={VERTICAL_W} height={VERTICAL_H} />
      <div style={{
        position: 'absolute', left: Math.round((VERTICAL_W - width) / 2), top, width, height,
        boxSizing: 'border-box', overflow: 'hidden',
        background: '#141c30', borderBlock: `4px solid ${color}`,
      }}>
        <Label text={text} x={Math.round(width / 2)} y={38} center scale={3} color={color} />
      </div>
      <PixelBurst at={0} duration={22} x={Math.round((VERTICAL_W - width) / 2) + 57} y={top} count={18}
        colors={[color, '#fff6dc']} seed={`${text}-left`} />
      <PixelBurst at={0} duration={22} x={Math.round((VERTICAL_W + width) / 2) - 57} y={top + height} count={18}
        colors={[color, '#fff6dc']} seed={`${text}-right`} />
      <PixelFlash at={0} duration={4} color={color} opacity={0.18} />
    </AbsoluteFill>
  );
}
