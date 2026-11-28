import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {MotionInput} from '../types';
import {FONT_FAMILY} from '../lib/fonts';
import {clamp, countUp, fadeInOut, formatNumber, hexA, pop, settle} from '../lib/motion';

/**
 * Template: metric_counter (base 10s)
 *   0.0-2.0s  hook title intro (word-staggered spring)
 *   2.0-7.0s  hero number count-up + spring comparison bars
 *   7.0-10.0s summary callout card + keyword chips
 * All scene boundaries scale with durationSec.
 */
export const MetricCounter: React.FC<MotionInput> = (p) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width} = useVideoConfig();
  const k = durationInFrames / (10 * fps);
  const T = (sec: number) => Math.round(sec * fps * k);

  const bg = p.brand.background ?? '#0B1020';
  const primary = p.brand.primary;
  const accent = p.brand.accent ?? primary;
  const text = p.brand.text ?? '#FFFFFF';
  const metrics = p.metrics ?? [];
  const hero = metrics.find((m) => m.highlight) ?? metrics[metrics.length - 1];
  const keywords = p.keywords ?? [];

  // ---------- background: slow drifting gradient + light sweep ----------
  const drift = interpolate(frame, [0, durationInFrames], [0, 1]);
  const sweepX = interpolate(frame % T(3.3), [0, T(3.3)], [-600, width + 600]);

  // ---------- scene A: hook title ----------
  const aEnd = T(2.15);
  const titleLines = p.title.split('\n');
  let wordIndex = 0;
  const aOut = interpolate(frame, [T(1.75), aEnd], [0, 1], clamp);

  // ---------- scene B: count-up + bars ----------
  const bStart = T(2.0);
  const bEnd = T(7.1);
  const heroStart = bStart + T(0.2);
  const heroEnd = bStart + T(2.4);
  const heroVal = hero ? countUp(frame, heroStart, heroEnd, hero.value) : 0;
  const heroIn = pop(frame, fps, bStart);
  const maxVal = Math.max(1, ...metrics.map((m) => m.value));
  const chartH = 620;
  const barGap = 36;
  const chartW = 880;
  const barW = metrics.length ? (chartW - barGap * (metrics.length - 1)) / metrics.length : 0;
  const bOut = interpolate(frame, [T(6.7), bEnd], [0, 1], clamp);
  const bVisible = fadeInOut(frame, bStart, bEnd, 8);
  const heroDone = frame >= heroEnd;
  const heroPulse = heroDone ? 1 + 0.04 * Math.sin(((frame - heroEnd) / fps) * Math.PI * 2) : 1;

  // ---------- scene C: summary callout ----------
  const cStart = T(7.0);
  const cIn = pop(frame, fps, cStart);
  const cOpacity = interpolate(frame, [cStart, cStart + 6], [0, 1], clamp);
  const growth =
    metrics.length >= 2 && metrics[0].value > 0
      ? Math.round((metrics[metrics.length - 1].value / metrics[0].value) * 10) / 10
      : null;

  return (
    <AbsoluteFill style={{backgroundColor: bg, fontFamily: FONT_FAMILY, color: text, overflow: 'hidden'}}>
      {/* background layers */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${30 + drift * 40}% ${20 + drift * 15}%, ${hexA(primary, 0.35)} 0%, transparent 55%),
                       radial-gradient(circle at ${80 - drift * 30}% ${85 - drift * 10}%, ${hexA(accent, 0.22)} 0%, transparent 50%)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: -400,
          left: sweepX,
          width: 260,
          height: 2800,
          transform: 'rotate(18deg)',
          background: `linear-gradient(90deg, transparent, ${hexA('#FFFFFF', 0.06)}, transparent)`,
        }}
      />
      {p.brand.name ? (
        <div
          style={{
            position: 'absolute',
            top: 110,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontSize: 34,
            fontWeight: 700,
            letterSpacing: 6,
            opacity: 0.7,
          }}
        >
          {p.brand.name.toUpperCase()}
        </div>
      ) : null}

      {/* ===== Scene A: hook title ===== */}
      {frame < aEnd + 2 ? (
        <AbsoluteFill
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            opacity: 1 - aOut,
            transform: `translateY(${-aOut * 120}px) scale(${1 - aOut * 0.08})`,
          }}
        >
          {keywords[0] ? (
            <div
              style={{
                marginBottom: 48,
                padding: '14px 36px',
                borderRadius: 999,
                background: accent,
                color: bg,
                fontWeight: 800,
                fontSize: 40,
                transform: `scale(${pop(frame, fps, 2)})`,
              }}
            >
              {keywords[0]}
            </div>
          ) : null}
          {titleLines.map((line, li) => (
            <div key={li} style={{display: 'flex', gap: 28, justifyContent: 'center', flexWrap: 'wrap'}}>
              {line.split(' ').map((w, wi) => {
                const s = pop(frame, fps, 4 + wordIndex++ * 4);
                const isKey = keywords.some((kw) => w.includes(kw));
                return (
                  <span
                    key={wi}
                    style={{
                      fontSize: 138,
                      fontWeight: 900,
                      lineHeight: 1.18,
                      letterSpacing: -4,
                      display: 'inline-block',
                      opacity: Math.min(1, s * 1.4),
                      transform: `translateY(${(1 - s) * 90}px) scale(${0.85 + s * 0.15})`,
                      color: isKey ? accent : text,
                      textShadow: isKey ? `0 0 40px ${hexA(accent, 0.6)}` : 'none',
                    }}
                  >
                    {w}
                  </span>
                );
              })}
            </div>
          ))}
          {p.subtitle ? (
            <div
              style={{
                marginTop: 40,
                fontSize: 48,
                fontWeight: 400,
                opacity: interpolate(frame, [T(0.6), T(1.0)], [0, 0.85], clamp),
                transform: `translateY(${interpolate(frame, [T(0.6), T(1.0)], [20, 0], clamp)}px)`,
              }}
            >
              {p.subtitle}
            </div>
          ) : null}
        </AbsoluteFill>
      ) : null}

      {/* ===== Scene B: hero count-up + spring bars ===== */}
      {frame >= bStart && frame < bEnd + 2 ? (
        <AbsoluteFill
          style={{
            alignItems: 'center',
            opacity: bVisible,
            transform: `translateY(${-bOut * 80}px)`,
          }}
        >
          {hero ? (
            <div
              style={{
                marginTop: 300,
                textAlign: 'center',
                transform: `scale(${(0.7 + heroIn * 0.3) * heroPulse})`,
              }}
            >
              <div style={{fontSize: 46, fontWeight: 700, opacity: 0.8, marginBottom: 8}}>{hero.label}</div>
              <div
                style={{
                  fontSize: 150,
                  fontWeight: 900,
                  letterSpacing: -5,
                  color: accent,
                  textShadow: `0 0 60px ${hexA(accent, 0.45)}`,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {hero.prefix ?? ''}
                {formatNumber(heroVal, hero.decimals ?? 0)}
                <span style={{fontSize: 72, marginLeft: 8}}>{hero.unit ?? ''}</span>
              </div>
            </div>
          ) : null}

          {/* bar chart */}
          <div
            style={{
              position: 'absolute',
              left: (width - chartW) / 2,
              top: 760,
              width: chartW,
              height: chartH + 140,
            }}
          >
            {/* baseline */}
            <div
              style={{
                position: 'absolute',
                left: -20,
                right: -20,
                top: chartH,
                height: 4,
                borderRadius: 2,
                background: hexA(text, 0.35),
                transform: `scaleX(${settle(frame, fps, bStart)})`,
              }}
            />
            {metrics.map((m, i) => {
              const delay = bStart + T(0.5) + i * T(0.35);
              const s = pop(frame, fps, delay);
              const h = (m.value / maxVal) * (chartH - 120) * Math.max(0, s);
              const v = countUp(frame, delay, delay + T(1.3), m.value);
              const isHero = m === hero;
              const color = isHero ? accent : primary;
              return (
                <div key={i}>
                  <div
                    style={{
                      position: 'absolute',
                      left: i * (barW + barGap),
                      top: chartH - h,
                      width: barW,
                      height: h,
                      borderRadius: '24px 24px 6px 6px',
                      background: `linear-gradient(180deg, ${color}, ${hexA(color, 0.55)})`,
                      boxShadow: isHero ? `0 0 50px ${hexA(accent, 0.55)}` : 'none',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      left: i * (barW + barGap) - 20,
                      width: barW + 40,
                      top: chartH - h - 72,
                      textAlign: 'center',
                      fontSize: 44,
                      fontWeight: 800,
                      opacity: interpolate(frame, [delay, delay + 6], [0, 1], clamp),
                      fontVariantNumeric: 'tabular-nums',
                      color: isHero ? accent : text,
                    }}
                  >
                    {m.prefix ?? ''}
                    {formatNumber(v, m.decimals ?? 0)}
                    {m.unit ?? ''}
                  </div>
                  <div
                    style={{
                      position: 'absolute',
                      left: i * (barW + barGap),
                      width: barW,
                      top: chartH + 28,
                      textAlign: 'center',
                      fontSize: 42,
                      fontWeight: 700,
                      opacity: 0.85,
                    }}
                  >
                    {m.label}
                  </div>
                </div>
              );
            })}
          </div>
        </AbsoluteFill>
      ) : null}

      {/* ===== Scene C: summary callout ===== */}
      {frame >= cStart ? (
        <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', opacity: cOpacity}}>
          {growth !== null ? (
            <div
              style={{
                fontSize: 220,
                fontWeight: 900,
                letterSpacing: -8,
                color: accent,
                textShadow: `0 0 80px ${hexA(accent, 0.5)}`,
                transform: `scale(${0.6 + cIn * 0.4})`,
              }}
            >
              ×{formatNumber(countUp(frame, cStart, cStart + T(0.9), growth), 1)}
            </div>
          ) : null}
          <div
            style={{
              marginTop: 30,
              width: 900,
              padding: '56px 48px',
              borderRadius: 40,
              background: hexA('#FFFFFF', 0.08),
              border: `3px solid ${hexA(primary, 0.8)}`,
              boxShadow: `0 30px 80px ${hexA('#000000', 0.45)}, inset 0 0 60px ${hexA(primary, 0.18)}`,
              textAlign: 'center',
              transform: `translateY(${(1 - cIn) * 200}px)`,
            }}
          >
            <div style={{fontSize: 40, fontWeight: 700, opacity: 0.75, marginBottom: 18}}>SUMMARY</div>
            <div style={{fontSize: 74, fontWeight: 900, lineHeight: 1.25, letterSpacing: -2, whiteSpace: 'pre-line'}}>{p.callout ?? p.title}</div>
            {keywords.length ? (
              <div style={{display: 'flex', gap: 18, justifyContent: 'center', flexWrap: 'wrap', marginTop: 36}}>
                {keywords.map((kw, i) => {
                  const s = pop(frame, fps, cStart + T(0.4) + i * 4);
                  return (
                    <span
                      key={kw}
                      style={{
                        padding: '12px 30px',
                        borderRadius: 999,
                        fontSize: 38,
                        fontWeight: 800,
                        background: i === 0 ? accent : hexA(primary, 0.35),
                        color: i === 0 ? bg : text,
                        transform: `scale(${s})`,
                        display: 'inline-block',
                      }}
                    >
                      #{kw}
                    </span>
                  );
                })}
              </div>
            ) : null}
          </div>
        </AbsoluteFill>
      ) : null}

      {p.footnote ? (
        <div
          style={{
            position: 'absolute',
            bottom: 90,
            left: 60,
            right: 60,
            textAlign: 'center',
            fontSize: 28,
            opacity: 0.55,
          }}
        >
          {p.footnote}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
