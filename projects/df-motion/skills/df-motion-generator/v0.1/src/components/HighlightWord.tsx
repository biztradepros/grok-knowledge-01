import React from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {measureText} from '../lib/fonts';
import {hexA, spr, STAGGER} from '../lib/motion';

/**
 * Spec R01 §3.2 HighlightWord, extended:
 *  - words pop in one by one (spring 14/120, 3-frame stagger)
 *  - ONE highlight box wipes in (scaleX 0->1) behind the first keyword, then springs (tracks)
 *    to each following keyword as it lands
 *  - layout is computed up front with canvas text metrics, so positions are deterministic per frame
 */

export type WordBox = {text: string; x: number; y: number; w: number; h: number; size: number; isKey: boolean; at: number};
export type WordLayout = {words: WordBox[]; height: number; lastAt: number};

export const layoutWords = (
  lines: string[],
  keywords: string[],
  opts: {width: number; maxWidth: number; baseSize: number; weight: number; startFrame: number; lineDelay?: number},
): WordLayout => {
  const {width, maxWidth, baseSize, weight, startFrame, lineDelay = STAGGER * 2} = opts;
  const words: WordBox[] = [];
  const lineGap = Math.round(baseSize * 0.32);
  let y = 0;
  let idx = 0;
  lines.forEach((line, li) => {
    const parts = line.split(' ').filter(Boolean);
    const raw = parts.reduce((s, w) => s + measureText(w, weight, baseSize), 0) + (parts.length - 1) * baseSize * 0.3;
    const size = raw > maxWidth ? Math.floor((baseSize * maxWidth) / raw) : baseSize;
    const gap = size * 0.3;
    const ws = parts.map((w) => measureText(w, weight, size));
    const lineW = ws.reduce((a, b) => a + b, 0) + gap * (parts.length - 1);
    let x = (width - lineW) / 2;
    const h = size * 1.2;
    parts.forEach((w, wi) => {
      words.push({
        text: w,
        x,
        y,
        w: ws[wi],
        h,
        size,
        isKey: keywords.some((kw) => kw && w.includes(kw)),
        at: startFrame + idx * STAGGER + li * lineDelay,
      });
      idx++;
      x += ws[wi] + gap;
    });
    y += h + lineGap;
  });
  return {words, height: Math.max(0, y - lineGap), lastAt: words.length ? words[words.length - 1].at : startFrame};
};

export const HighlightWord: React.FC<{
  layout: WordLayout;
  weight: number;
  textColor: string;
  highlightColor: string;
  onHighlightColor: string;
  glowColor: string;
}> = ({layout, weight, textColor, highlightColor, onHighlightColor, glowColor}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const keys = layout.words.filter((w) => w.isKey);
  const LAND = 5; // box starts moving 5f after the keyword pops
  const PAD_X = 22;
  const PAD_Y = 4;

  let box: {x: number; y: number; w: number; h: number; scale: number} | null = null;
  let active: WordBox | null = null;
  let arrive = 0; // 0..1 progress of the box onto the active keyword
  for (let i = keys.length - 1; i >= 0; i--) {
    const kw = keys[i];
    if (frame < kw.at + LAND) continue;
    const s = spr(frame, fps, kw.at + LAND);
    const prev = keys[i - 1];
    const from = prev ?? kw;
    const lerp = (a: number, b: number) => a + (b - a) * s;
    box = {
      x: lerp(from.x, kw.x) - PAD_X,
      y: lerp(from.y, kw.y) - PAD_Y,
      w: lerp(from.w, kw.w) + PAD_X * 2,
      h: lerp(from.h, kw.h) + PAD_Y * 2,
      scale: prev ? 1 : Math.max(0, Math.min(1, s)),
    };
    active = kw;
    arrive = Math.max(0, Math.min(1, s));
    break;
  }

  return (
    <>
      {box ? (
        <div
          style={{
            position: 'absolute',
            left: box.x,
            top: box.y,
            width: box.w,
            height: box.h,
            borderRadius: 18,
            background: highlightColor,
            boxShadow: `0 0 40px ${hexA(highlightColor, 0.8)}, 0 0 120px ${hexA(highlightColor, 0.4)}`,
            transform: `scaleX(${box.scale})`,
            transformOrigin: 'left center',
          }}
        />
      ) : null}
      {layout.words.map((w, i) => {
        if (frame < w.at) return null;
        const s = spr(frame, fps, w.at);
        const lit = w.isKey && frame >= w.at + LAND;
        const onBox = active === w && arrive > 0.85;
        return (
          <span
            key={i}
            style={{
              position: 'absolute',
              left: w.x,
              top: w.y,
              fontSize: w.size,
              lineHeight: `${w.h}px`,
              fontWeight: weight,
              letterSpacing: -2,
              whiteSpace: 'nowrap',
              opacity: Math.min(1, s * 1.5),
              transform: `translateY(${(1 - s) * 60}px) scale(${0.6 + s * 0.4})`,
              transformOrigin: 'center bottom',
              color: onBox ? onHighlightColor : lit ? highlightColor : textColor,
              textShadow: onBox ? 'none' : lit ? `0 0 30px ${hexA(highlightColor, 0.7)}` : `0 0 24px ${hexA(glowColor, 0.35)}`,
            }}
          >
            {w.text}
          </span>
        );
      })}
    </>
  );
};
