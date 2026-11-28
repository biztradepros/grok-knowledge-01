import {loadFont} from '@remotion/fonts';
import {useEffect, useState} from 'react';
import {continueRender, delayRender, staticFile} from 'remotion';

export const FONT_FAMILY = 'Pretendard, sans-serif';

// Spec 1.3: local public/fonts TTF only, no network fonts. @remotion/fonts wraps delayRender/continueRender.
const WEIGHTS: Array<[string, string]> = [
  ['Regular', '400'],
  ['Bold', '700'],
  ['ExtraBold', '800'],
  ['Black', '900'],
];
let fontsPromise: Promise<void> | null = null;
let fontsDone = false;
export const ensureFonts = (): Promise<void> => {
  if (typeof document === 'undefined') return Promise.resolve();
  if (!fontsPromise) {
    fontsPromise = Promise.all(
      WEIGHTS.map(([name, weight]) =>
        loadFont({family: 'Pretendard', url: staticFile(`fonts/Pretendard-${name}.ttf`), weight, format: 'truetype'}).catch(
          (err) => console.error(`Pretendard-${name} failed to load`, err),
        ),
      ),
    ).then(() => {
      fontsDone = true;
    });
  }
  return fontsPromise;
};

/**
 * Components that measure text must call this and re-render when it flips to true; otherwise the
 * first render measures with a fallback font and absolute word positions stay wrong.
 */
export const useFontsReady = (): boolean => {
  const [ready, setReady] = useState(fontsDone);
  const [handle] = useState(() => (fontsDone ? null : delayRender('Measuring text after Pretendard loads')));
  useEffect(() => {
    if (ready) return;
    let live = true;
    ensureFonts().then(() => {
      if (live) setReady(true);
      if (handle !== null) continueRender(handle);
    });
    return () => {
      live = false;
    };
  }, [ready, handle]);
  return ready;
};

let ctx: CanvasRenderingContext2D | null = null;
// Deterministic text measurement (render is held until fonts are loaded).
export const measureText = (text: string, weight: number, size: number): number => {
  if (typeof document === 'undefined') return text.length * size * 0.9;
  if (!ctx) ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return text.length * size * 0.9;
  ctx.font = `${weight} ${size}px Pretendard`;
  return ctx.measureText(text).width;
};

// Spec 1.3: Korean lines are cut at word (어절) boundaries, ~12-16 chars per line.
export const wrapKorean = (text: string, maxChars = 14): string[] => {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let cur = '';
    // glue 1-char unit words to the number before them ("35만 원" stays together) with a no-break space
    const tokens: string[] = [];
    for (const w of para.split(' ').filter(Boolean)) {
      if (tokens.length && w.length === 1) tokens[tokens.length - 1] += `\u00A0${w}`;
      else tokens.push(w);
    }
    for (const word of tokens) {
      const next = cur ? `${cur} ${word}` : word;
      if (cur && next.replace(/\s/g, '').length > maxChars) {
        lines.push(cur);
        cur = word;
      } else cur = next;
    }
    if (cur) lines.push(cur);
  }
  // never leave a 1-character orphan line (e.g. "35만 / 원"): pull it back onto the previous line
  for (let i = lines.length - 1; i > 0; i--) {
    if (lines[i].replace(/\s/g, '').length <= 1) {
      lines[i - 1] = `${lines[i - 1]} ${lines[i]}`;
      lines.splice(i, 1);
    }
  }
  return lines;
};
