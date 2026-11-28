import {Easing, interpolate, spring} from 'remotion';

export const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// DF motion rule: one spring preset for "pop", one for "settle". No linear motion for entrances.
export const POP = {damping: 12, stiffness: 180, mass: 0.6};
export const SETTLE = {damping: 200, stiffness: 120, mass: 1};

export const pop = (frame: number, fps: number, delay = 0) => spring({frame: frame - delay, fps, config: POP});
export const settle = (frame: number, fps: number, delay = 0) => spring({frame: frame - delay, fps, config: SETTLE});

export const fadeInOut = (frame: number, start: number, end: number, fade = 8) =>
  interpolate(frame, [start, start + fade, end - fade, end], [0, 1, 1, 0], clamp);

export const countUp = (frame: number, start: number, end: number, value: number) =>
  interpolate(frame, [start, end], [0, value], {...clamp, easing: Easing.out(Easing.cubic)});

export const formatNumber = (n: number, decimals = 0) =>
  n.toLocaleString('ko-KR', {minimumFractionDigits: decimals, maximumFractionDigits: decimals});

export const hexA = (hex: string, alpha: number) => {
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${a}`;
};
