import {continueRender, delayRender, staticFile} from 'remotion';

export const FONT_FAMILY = 'Pretendard, "Noto Sans KR", sans-serif';

const WEIGHTS: Array<[string, number]> = [
  ['Regular', 400],
  ['Bold', 700],
  ['ExtraBold', 800],
  ['Black', 900],
];

let started = false;

// Loads the bundled Pretendard (OFL-1.1) woff2 files before the first frame is captured.
export const ensureFonts = () => {
  if (started || typeof document === 'undefined') return;
  started = true;
  const handle = delayRender('Loading Pretendard');
  Promise.all(
    WEIGHTS.map(([name, weight]) =>
      new FontFace('Pretendard', `url(${staticFile(`fonts/Pretendard-${name}.woff2`)}) format('woff2')`, {
        weight: String(weight),
      })
        .load()
        .then((f) => document.fonts.add(f)),
    ),
  )
    .then(() => continueRender(handle))
    .catch((err) => {
      console.error('Font load failed, falling back to system font', err);
      continueRender(handle);
    });
};

let ctx: CanvasRenderingContext2D | null = null;
// Deterministic text measurement (fonts are loaded before render continues).
export const measureText = (text: string, weight: number, size: number): number => {
  if (typeof document === 'undefined') return text.length * size * 0.9;
  if (!ctx) ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return text.length * size * 0.9;
  ctx.font = `${weight} ${size}px Pretendard`;
  return ctx.measureText(text).width;
};
