import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {MotionInput} from '../types';
import {FONT_FAMILY, measureText} from '../lib/fonts';
import {clamp, hexA, pop, settle} from '../lib/motion';

/**
 * Template: kinetic_typography (base 12s)
 *   0.0-6.3s   neon grid + sentences pop in word by word; a single highlight box
 *              tracks (springs) from keyword to keyword as each one lands
 *   6.3-12.0s  sentence block docks to the top, 3 step cards slide in one by one,
 *              closing callout at ~10.4s
 */

type WordBox = {text: string; x: number; y: number; w: number; h: number; size: number; isKey: boolean; at: number};

const MAX_W = 940;
const BASE_SIZE = 104;
const WEIGHT = 900;

export const KineticTypography: React.FC<MotionInput> = (p) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width} = useVideoConfig();
  const k = durationInFrames / (12 * fps);
  const T = (sec: number) => Math.round(sec * fps * k);

  const bg = p.brand.background ?? '#07070F';
  const primary = p.brand.primary;
  const accent = p.brand.accent ?? primary;
  const text = p.brand.text ?? '#FFFFFF';
  const keywords = p.keywords ?? [];
  const sentences = p.sentences?.length ? p.sentences : p.title.split('\n');
  const cards = p.cards ?? [];

  // ---------- deterministic word layout (canvas-measured, centered lines) ----------
  const words: WordBox[] = [];
  const lineGap = 34;
  let y = 0;
  const totalWords = sentences.reduce((n, s) => n + s.split(' ').length, 0);
  const typeWindow = T(4.6);
  const stagger = Math.max(3, Math.min(9, Math.floor(typeWindow / Math.max(1, totalWords))));
  let idx = 0;
  sentences.forEach((line, li) => {
    const parts = line.split(' ').filter(Boolean);
    const rawW = parts.reduce((s, w) => s + measureText(w, WEIGHT, BASE_SIZE), 0) + (parts.length - 1) * BASE_SIZE * 0.3;
    const size = rawW > MAX_W ? Math.floor((BASE_SIZE * MAX_W) / rawW) : BASE_SIZE;
    const gap = size * 0.3;
    const ws = parts.map((w) => measureText(w, WEIGHT, size));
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
        isKey: keywords.some((kw) => w.includes(kw)),
        at: T(0.35) + idx * stagger + li * T(0.25),
      });
      idx++;
      x += ws[wi] + gap;
    });
    y += h + lineGap;
  });
  const blockH = y - lineGap;

  // ---------- highlight box tracking ----------
  const keyWords = words.filter((w) => w.isKey);
  const PAD_X = 22;
  const PAD_Y = 4;
  let box: {x: number; y: number; w: number; h: number; scale: number} | null = null;
  let activeKey: WordBox | null = null;
  for (let i = keyWords.length - 1; i >= 0; i--) {
    const kw = keyWords[i];
    const landAt = kw.at + 5;
    if (frame >= landAt) {
      activeKey = kw;
      const s = settle(frame, fps, landAt);
      const prev = keyWords[i - 1];
      const from = prev ?? kw;
      const lerp = (a: number, b: number) => a + (b - a) * s;
      box = {
        x: lerp(from.x, kw.x) - PAD_X,
        y: lerp(from.y, kw.y) - PAD_Y,
        w: lerp(from.w, kw.w) + PAD_X * 2,
        h: lerp(from.h, kw.h) + PAD_Y * 2,
        scale: prev ? 1 : s,
      };
      break;
    }
  }
  const litWords = new Set(keyWords.filter((kw) => frame >= kw.at + 5).map((kw) => kw));

  // ---------- phase 2: dock + cards ----------
  const dockAt = T(6.3);
  const dock = settle(frame, fps, dockAt);
  const blockTop0 = (1920 - blockH) / 2 - 120;
  const blockTop1 = 170;
  const dockScale = 1 - dock * 0.4;
  const blockTop = blockTop0 + (blockTop1 - blockTop0) * dock;

  const cardStart = T(6.6);
  const cardStep = T(0.75);
  const cardTop = 170 + blockH * 0.6 + 120;
  const cardH = 280;
  const cardGap = 44;
  const activeCard = Math.min(cards.length - 1, Math.floor((frame - cardStart) / cardStep));

  const calloutAt = T(10.2);
  const callIn = pop(frame, fps, calloutAt);
  const underline = interpolate(frame, [calloutAt + 6, calloutAt + 20], [0, 1], clamp);

  // ---------- background motion ----------
  const gridShift = (frame * 4) % 90;
  const orb = Math.sin((frame / fps) * 1.3);

  return (
    <AbsoluteFill style={{backgroundColor: bg, fontFamily: FONT_FAMILY, color: text, overflow: 'hidden'}}>
      {/* flat faint grid */}
      <AbsoluteFill
        style={{
          backgroundImage: `linear-gradient(${hexA(primary, 0.1)} 2px, transparent 2px), linear-gradient(90deg, ${hexA(primary, 0.1)} 2px, transparent 2px)`,
          backgroundSize: '90px 90px',
          backgroundPosition: `0px ${gridShift / 3}px`,
        }}
      />
      {/* perspective floor grid */}
      <div
        style={{
          position: 'absolute',
          left: -1080,
          width: 3240,
          top: 1180,
          height: 1400,
          transform: 'perspective(700px) rotateX(62deg)',
          transformOrigin: 'top center',
          backgroundImage: `linear-gradient(${hexA(primary, 0.55)} 3px, transparent 3px), linear-gradient(90deg, ${hexA(primary, 0.55)} 3px, transparent 3px)`,
          backgroundSize: '90px 90px',
          backgroundPosition: `0px ${gridShift}px`,
          maskImage: 'linear-gradient(180deg, transparent 0%, black 30%, black 100%)',
          WebkitMaskImage: 'linear-gradient(180deg, transparent 0%, black 30%, black 100%)',
        }}
      />
      {/* neon orbs */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${50 + orb * 18}% 28%, ${hexA(primary, 0.28)} 0%, transparent 40%),
                       radial-gradient(circle at ${50 - orb * 22}% 78%, ${hexA(accent, 0.2)} 0%, transparent 42%)`,
        }}
      />
      {/* vignette */}
      <AbsoluteFill style={{background: `radial-gradient(ellipse at center, transparent 45%, ${hexA('#000000', 0.75)} 100%)`}} />

      {/* ===== sentence block (words + tracking box share one coordinate space) ===== */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: blockTop,
          width,
          height: blockH,
          transform: `scale(${dockScale})`,
          transformOrigin: 'top center',
        }}
      >
        {box ? (
          <div
            style={{
              position: 'absolute',
              left: box.x,
              top: box.y,
              width: box.w,
              height: box.h,
              borderRadius: 18,
              background: accent,
              boxShadow: `0 0 40px ${hexA(accent, 0.8)}, 0 0 120px ${hexA(accent, 0.45)}`,
              transform: `scaleX(${box.scale})`,
              transformOrigin: 'left center',
            }}
          />
        ) : null}
        {words.map((w, i) => {
          const s = pop(frame, fps, w.at);
          if (frame < w.at) return null;
          const lit = litWords.has(w);
          const isActive = activeKey === w && (box?.scale ?? 0) > 0.85;
          const dim = keyWords.length > 0 && frame < dockAt && !w.isKey ? 0.92 : 1;
          return (
            <span
              key={i}
              style={{
                position: 'absolute',
                left: w.x,
                top: w.y,
                fontSize: w.size,
                lineHeight: `${w.h}px`,
                fontWeight: WEIGHT,
                letterSpacing: -2,
                whiteSpace: 'nowrap',
                opacity: Math.min(1, s * 1.5) * dim,
                transform: `translateY(${(1 - s) * 70}px) scale(${0.5 + s * 0.5})`,
                transformOrigin: 'center bottom',
                color: isActive ? bg : lit ? accent : text,
                textShadow: isActive ? 'none' : lit ? `0 0 30px ${hexA(accent, 0.7)}` : `0 0 24px ${hexA(primary, 0.35)}`,
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>

      {/* ===== 3-step cards ===== */}
      {cards.map((c, i) => {
        const at = cardStart + i * cardStep;
        if (frame < at) return null;
        const s = pop(frame, fps, at);
        const active = i === activeCard && frame < calloutAt;
        const top = cardTop + i * (cardH + cardGap);
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: 80,
              width: 920,
              top,
              height: cardH,
              borderRadius: 36,
              display: 'flex',
              alignItems: 'center',
              gap: 40,
              padding: '0 48px',
              boxSizing: 'border-box',
              background: hexA('#FFFFFF', active ? 0.1 : 0.05),
              border: `3px solid ${active ? accent : hexA(primary, 0.7)}`,
              boxShadow: active
                ? `0 0 50px ${hexA(accent, 0.55)}, inset 0 0 40px ${hexA(accent, 0.15)}`
                : `0 0 30px ${hexA(primary, 0.3)}`,
              transform: `translateX(${(1 - s) * 1100}px) rotate(${(1 - s) * 6}deg)`,
              opacity: Math.min(1, s * 2),
            }}
          >
            <div
              style={{
                fontSize: 120,
                fontWeight: 900,
                color: active ? accent : primary,
                textShadow: `0 0 30px ${hexA(active ? accent : primary, 0.8)}`,
                minWidth: 150,
                textAlign: 'center',
              }}
            >
              {c.step ?? String(i + 1).padStart(2, '0')}
            </div>
            <div>
              <div style={{fontSize: 60, fontWeight: 900, letterSpacing: -1}}>{c.title}</div>
              {c.body ? <div style={{fontSize: 36, fontWeight: 400, opacity: 0.8, marginTop: 10}}>{c.body}</div> : null}
            </div>
          </div>
        );
      })}

      {/* ===== closing callout ===== */}
      {p.callout && frame >= calloutAt ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: Math.min(1690, cardTop + cards.length * (cardH + cardGap) + 20),
            textAlign: 'center',
            transform: `scale(${0.6 + callIn * 0.4})`,
            opacity: Math.min(1, callIn * 1.5),
          }}
        >
          <span style={{position: 'relative', fontSize: 66, fontWeight: 900, color: text, display: 'inline-block'}}>
            {p.callout}
            <span
              style={{
                position: 'absolute',
                left: 0,
                bottom: -14,
                height: 10,
                width: '100%',
                borderRadius: 5,
                background: accent,
                boxShadow: `0 0 24px ${accent}`,
                transform: `scaleX(${underline})`,
                transformOrigin: 'left center',
              }}
            />
          </span>
        </div>
      ) : null}

      {p.footnote ? (
        <div style={{position: 'absolute', bottom: 60, left: 60, right: 60, textAlign: 'center', fontSize: 26, opacity: 0.5}}>
          {p.footnote}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
