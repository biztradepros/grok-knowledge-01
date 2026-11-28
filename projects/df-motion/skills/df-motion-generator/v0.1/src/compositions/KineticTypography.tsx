import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {MotionInput} from '../types';
import {FONT_FAMILY, useFontsReady, wrapKorean} from '../lib/fonts';
import {clamp, hexA, spr, STAGGER} from '../lib/motion';
import {HighlightWord, layoutWords} from '../components/HighlightWord';

/**
 * Sample 2 — kinetic_typography. Spec R01 §3.4 timeline (12s = 360f, scales with durationSec):
 *   0-90f    neon grid bg; hook lines pop word by word (3f stagger); highlight box wipes in
 *            behind the first keyword and tracks to the next ones
 *   ~84f     hook block docks to the top (0.62x)
 *   90/150/210f  step cards 01/02/03 spring up from below (translateY 60->0, opacity 0->1),
 *            inner rows staggered 3f; newest card gets the accent glow
 *   270f     whole stack shrinks to 0.92x; 280f CTA banner springs in and holds to the end
 */
const WEIGHT = 900;

export const KineticTypography: React.FC<MotionInput> = (p) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width, height} = useVideoConfig();
  useFontsReady(); // re-render once Pretendard is in, so canvas measurements are correct
  const k = durationInFrames / 360;
  const F = (f: number) => Math.round(f * k); // spec frame -> this duration

  const bg = p.brand.background ?? '#0F172A';
  const primary = p.brand.primary;
  const accent = p.brand.accent ?? primary;
  const text = p.brand.text ?? '#FFFFFF';
  const keywords = p.keywords ?? [];
  const lines = (p.sentences?.length ? p.sentences : [p.title]).flatMap((s) => wrapKorean(s, 14));
  const cards = p.cards ?? [];

  const layout = layoutWords(lines, keywords, {width, maxWidth: 940, baseSize: 104, weight: WEIGHT, startFrame: 6});

  // ---- dock hook block ----
  const dockAt = F(84);
  const dock = spr(frame, fps, dockAt);
  const top0 = (height - layout.height) / 2 - 80;
  const top1 = 150;
  const hookScale = 1 - 0.38 * dock;
  const hookTop = top0 + (top1 - top0) * dock;
  const dockedH = layout.height * 0.62;

  // ---- cards ----
  const cardsTop = top1 + dockedH + 90;
  const cardH = 250;
  const cardGap = 36;
  const cardAt = (i: number) => F(90 + i * 60);
  const lastShown = cards.reduce((acc, _, i) => (frame >= cardAt(i) ? i : acc), -1);

  // ---- final phase ----
  const finalAt = F(270);
  const shrink = spr(frame, fps, finalAt);
  const stackScale = 1 - 0.08 * shrink;
  const ctaAt = F(280);
  const cta = spr(frame, fps, ctaAt);

  // ---- background motion ----
  const gridShift = (frame * 4) % 90;
  const orb = Math.sin((frame / fps) * 1.3);

  return (
    <AbsoluteFill style={{backgroundColor: bg, fontFamily: FONT_FAMILY, color: text, overflow: 'hidden'}}>
      <AbsoluteFill
        style={{
          backgroundImage: `linear-gradient(${hexA(primary, 0.1)} 2px, transparent 2px), linear-gradient(90deg, ${hexA(primary, 0.1)} 2px, transparent 2px)`,
          backgroundSize: '90px 90px',
          backgroundPosition: `0px ${gridShift / 3}px`,
        }}
      />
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
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${50 + orb * 18}% 28%, ${hexA(primary, 0.28)} 0%, transparent 40%),
                       radial-gradient(circle at ${50 - orb * 22}% 78%, ${hexA(accent, 0.18)} 0%, transparent 42%)`,
        }}
      />
      <AbsoluteFill style={{background: `radial-gradient(ellipse at center, transparent 45%, ${hexA('#000000', 0.75)} 100%)`}} />

      {/* stack (hook + cards) — shrinks together in the final phase */}
      <AbsoluteFill style={{transform: `scale(${stackScale})`, transformOrigin: `${width / 2}px ${top1}px`}}>
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: hookTop,
            width,
            height: layout.height,
            transform: `scale(${hookScale})`,
            transformOrigin: 'top center',
          }}
        >
          <HighlightWord
            layout={layout}
            weight={WEIGHT}
            textColor={text}
            highlightColor={accent}
            onHighlightColor={bg}
            glowColor={primary}
          />
        </div>

        {cards.map((c, i) => {
          const at = cardAt(i);
          if (frame < at) return null;
          const s = spr(frame, fps, at);
          const active = i === lastShown && frame < finalAt;
          const row = (n: number) => {
            const r = spr(frame, fps, at + n * STAGGER);
            return {opacity: Math.min(1, Math.max(0, r)), transform: `translateY(${(1 - r) * 24}px)`};
          };
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: 80,
                width: 920,
                top: cardsTop + i * (cardH + cardGap),
                height: cardH,
                boxSizing: 'border-box',
                padding: '0 48px',
                borderRadius: 32,
                display: 'flex',
                alignItems: 'center',
                gap: 40,
                background: hexA('#FFFFFF', active ? 0.1 : 0.05),
                border: `3px solid ${active ? accent : hexA(primary, 0.7)}`,
                boxShadow: active
                  ? `0 0 50px ${hexA(accent, 0.5)}, inset 0 0 40px ${hexA(accent, 0.12)}`
                  : `0 0 30px ${hexA(primary, 0.3)}`,
                transform: `translateY(${(1 - s) * 60}px)`,
                opacity: Math.min(1, Math.max(0, s)),
              }}
            >
              <div
                style={{
                  ...row(0),
                  fontSize: 112,
                  fontWeight: 900,
                  minWidth: 150,
                  textAlign: 'center',
                  color: active ? accent : primary,
                  textShadow: `0 0 30px ${hexA(active ? accent : primary, 0.8)}`,
                }}
              >
                {c.step ?? String(i + 1).padStart(2, '0')}
              </div>
              <div>
                <div style={{...row(1), fontSize: 58, fontWeight: 900, letterSpacing: -1}}>{c.title}</div>
                {c.body ? (
                  <div style={{...row(2), fontSize: 34, fontWeight: 400, opacity: 0.8 * row(2).opacity, marginTop: 10}}>{c.body}</div>
                ) : null}
              </div>
            </div>
          );
        })}
      </AbsoluteFill>

      {/* CTA banner — springs in at 280f and holds */}
      {p.callout && frame >= ctaAt ? (
        <div
          style={{
            position: 'absolute',
            left: 80,
            right: 80,
            bottom: 200,
            padding: '40px 36px',
            borderRadius: 32,
            background: accent,
            boxShadow: `0 0 60px ${hexA(accent, 0.55)}`,
            textAlign: 'center',
            transform: `scale(${Math.max(0, cta)})`,
            opacity: Math.min(1, Math.max(0, cta)),
          }}
        >
          <span style={{color: bg, fontSize: 56, fontWeight: 900, letterSpacing: -1, whiteSpace: 'pre-line'}}>
            {wrapKorean(p.callout, 16).join('\n')}
          </span>
        </div>
      ) : null}

      {p.footnote ? (
        <div
          style={{
            position: 'absolute',
            bottom: 60,
            left: 60,
            right: 60,
            textAlign: 'center',
            fontSize: 26,
            opacity: interpolate(frame, [0, 15], [0, 0.5], clamp),
          }}
        >
          {p.footnote}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
