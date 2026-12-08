import type {ReactNode} from 'react';
import {AbsoluteFill, interpolate, random, useCurrentFrame} from 'remotion';
import {PixelText} from './PixelText';

export {PixelText};
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

export function CRT({children, powerOnFrame, scanlineOpacity = 0.12, powerOnDuration = 7, height: canvasHeight = 540}: {
  children: ReactNode; powerOnFrame: number; scanlineOpacity?: number; powerOnDuration?: number;
  width?: number; height?: number;
}) {
  const age = useCurrentFrame() - powerOnFrame;
  if (age < 0) return <AbsoluteFill style={{backgroundColor: '#000'}} />;
  const height = Math.round(interpolate(age, [0, Math.max(1, powerOnDuration)], [1, canvasHeight], clamp));
  const inset = Math.floor((canvasHeight - height) / 2);
  return <AbsoluteFill style={{backgroundColor: '#000'}}>
    <AbsoluteFill style={{clipPath: `inset(${inset}px 0)`}}>
      {children}
      {height < 8 && <div style={{position: 'absolute', left: 0, right: 0, top: Math.round(canvasHeight / 2) - 1, height: 2, background: '#fff6db'}} />}
      <AbsoluteFill style={{pointerEvents: 'none', opacity: scanlineOpacity,
        backgroundImage: 'repeating-linear-gradient(transparent 0 2px, #000 2px 3px)'}} />
    </AbsoluteFill>
  </AbsoluteFill>;
}

export function Shake({children, at, duration, strength, seed}: {
  children: ReactNode; at: number; duration: number; strength: number; seed: string;
}) {
  const age = useCurrentFrame() - at;
  const force = age >= 0 && age < duration ? strength * (1 - age / duration) : 0;
  const offset = (axis: string) => Math.round((random(`${seed}:${axis}:${age}`) * 2 - 1) * force);
  return <AbsoluteFill style={{transform: `translate(${offset('x')}px,${offset('y')}px)`}}>{children}</AbsoluteFill>;
}

export function Flash({at, duration, color = '#fff6dc', opacity = 0.55}: {
  at: number; duration: number; color?: string; opacity?: number;
}) {
  const age = useCurrentFrame() - at;
  return age >= 0 && age < duration
    ? <AbsoluteFill style={{backgroundColor: color, opacity: opacity * (1 - age / duration), pointerEvents: 'none'}} />
    : null;
}

export function ParticleBurst({at, duration, x, y, count, colors, seed}: {
  at: number; duration: number; x: number; y: number; count: number;
  colors: readonly string[]; seed: string;
}) {
  const age = useCurrentFrame() - at;
  if (age < 0 || age >= duration || colors.length === 0) return null;
  return <AbsoluteFill style={{opacity: 1 - age / duration, pointerEvents: 'none'}}>
    {Array.from({length: count}, (_, i) => {
      const roll = (name: string) => random(`${seed}:${at}:${i}:${name}`);
      const angle = roll('angle') * Math.PI * 2;
      const speed = 2 + roll('speed') * 8;
      const side = 2 + Math.floor(roll('size') * 5);
      return <div key={i} style={{
        position: 'absolute', width: side, height: side,
        left: Math.round(x + Math.cos(angle) * speed * age),
        top: Math.round(y + Math.sin(angle) * speed * age + 0.12 * age * age),
        backgroundColor: colors[Math.floor(roll('color') * colors.length)],
      }} />;
    })}
  </AbsoluteFill>;
}

export function TypedText({text, revealFrames, className, scale = 4}: {
  text: string; revealFrames: readonly number[]; className?: string; scale?: number;
}) {
  const frame = useCurrentFrame();
  const chars = Array.from(text);
  const count = revealFrames.filter(at => at <= frame).length;
  const visible = revealFrames.length ? Math.ceil(chars.length * count / revealFrames.length) : 0;
  return <PixelText text={chars.slice(0, visible).join('')} scale={scale} className={className} />;
}

export function XPBar({fromValue, toValue, start, end, label}: {
  fromValue: number; toValue: number; start: number; end: number; label?: string;
}) {
  const frame = useCurrentFrame();
  const value = interpolate(frame, [start, Math.max(start + 1, end)], [fromValue, toValue], clamp);
  const filled = Math.round(Math.min(1, Math.max(0, value)) * 16);
  return <div aria-label={label} style={{display: 'flex', gap: 3, padding: 5, background: '#0d0c18', border: '3px solid #ffe08a', boxShadow: '0 0 0 3px #2a2340'}}>
    {Array.from({length: 16}, (_, i) => <div key={i}
      style={{width: 18, height: 13, backgroundColor: i < filled ? '#ffe58a' : '#3a3750',
        boxShadow: i < filled ? 'inset 0 -3px 0 #f2a23f' : undefined}} />)}
  </div>;
}

export function PressStart({toggleFrames, text = 'PRESS START'}: {toggleFrames: readonly number[]; text?: string}) {
  const frame = useCurrentFrame();
  const visible = toggleFrames.filter(at => at <= frame).length % 2 === 1;
  return <div style={{visibility: visible ? 'visible' : 'hidden'}}><PixelText text={text} scale={3} /></div>;
}

export function ReadyGo({readyAt, goAt, hideAt}: {readyAt: number; goAt: number; hideAt: number}) {
  const frame = useCurrentFrame();
  if (frame < readyAt || frame >= hideAt) return null;
  return <PixelText text={frame < goAt ? 'READY' : 'GO!'} scale={6} />;
}

/** Integer camera bump for one kick: 2 design px then 1, up/left only so the 2.012x
 * overscan used by Trailer keeps every edge covered. */
export function drumKick(frame: number, kicks: readonly number[]): {x: number; y: number} {
  let x = 0;
  let y = 0;
  for (const [index, at] of kicks.entries()) {
    const age = frame - at;
    if (age < 0 || age > 1) continue;
    const amount = age === 0 ? 2 : 1;
    const direction = index % 4;
    if (direction === 0) y -= amount;
    else if (direction === 1) x -= amount;
    else if (direction === 2) {
      x -= amount;
      y -= amount;
    } else y -= amount;
  }
  return {x, y};
}

/** Drum-hit layer: a 5%-max scanline pulse on snares and edge particle bursts on crashes.
 * No full-screen flash; the kick bump is applied by Trailer to the whole design frame. */
export function DrumLayer({snares, crashes, width = 960, height = 540}: {
  snares: readonly number[]; crashes: readonly number[]; width?: number; height?: number;
}) {
  const frame = useCurrentFrame();
  let snareOpacity = 0;
  for (const at of snares) {
    const age = frame - at;
    if (age >= 0 && age < 3) snareOpacity = Math.max(snareOpacity, 0.05 * (1 - age / 3));
  }
  return <AbsoluteFill style={{zIndex: 50, pointerEvents: 'none'}}>
    {snareOpacity > 0 && <AbsoluteFill style={{
      backgroundImage: `repeating-linear-gradient(transparent 0 2px, rgba(255,255,255,${snareOpacity.toFixed(3)}) 2px 3px)`,
    }} />}
    {crashes.map((at, index) => <ParticleBurst key={at} at={at} duration={10} x={index % 2 ? width - 60 : 60} y={index % 2 ? height - 110 : height - 70}
      count={12} colors={['#ffe9a8', '#ffb45e', '#fff7e0']} seed={`crash-${at}`} />)}
  </AbsoluteFill>;
}

export function CoinInsert({at, duration, x, y}: {at: number; duration: number; x: number; y: number}) {
  const age = useCurrentFrame() - at;
  if (age < 0 || age >= duration) return null;
  return <div style={{position: 'absolute', left: x, top: y, width: 120, height: 86}}>
    <div style={{position: 'absolute', left: 0, bottom: 0, width: 120, height: 20, background: '#e0a94f', border: '5px solid #2a1c36'}} />
    <div style={{position: 'absolute', left: 38, width: 44, height: 38, top: Math.round(40 * age / duration),
      background: '#fff6b0', border: '5px solid #f0b03c', boxShadow: '0 0 0 4px #2a1c36'}} />
  </div>;
}
