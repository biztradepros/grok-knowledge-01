import {Easing, interpolate, spring} from 'remotion';

export const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// DF_MOTION_TECH_SPEC_R01 Rule 2: one spring for every enter/exit, no linear easing.
export const SPRING = {damping: 14, stiffness: 120} as const;
// Rule 2: list items (words, bars, chips, cards' inner rows) enter 3 frames apart.
export const STAGGER = 3;

export const spr = (frame: number, fps: number, delay = 0) => spring({frame: frame - delay, fps, config: SPRING});

// Spec 3.3: count-up = interpolate + Easing.out(Easing.exp).
// Easing.out(Easing.exp) only reaches 0.999 at t=1, so counters stopped one short of the target
// (245 -> 244, 1,132 -> 1,131). Normalize the curve so it lands exactly on `value`.
const OUT_EXP = Easing.out(Easing.exp);
const OUT_EXP_END = OUT_EXP(1);
export const countUp = (frame: number, start: number, end: number, value: number) => {
  if (frame >= end) return value;
  if (frame <= start) return 0;
  return value * (OUT_EXP((frame - start) / (end - start)) / OUT_EXP_END);
};

export const formatNumber = (n: number, decimals = 0) =>
  n.toLocaleString('ko-KR', {minimumFractionDigits: decimals, maximumFractionDigits: decimals});

export const hexA = (hex: string, alpha: number) => {
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${a}`;
};
