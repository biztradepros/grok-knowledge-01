import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {MotionInput} from '../types';
import {FONT_FAMILY, wrapKorean} from '../lib/fonts';
import {clamp, countUp, formatNumber, hexA, spr, STAGGER} from '../lib/motion';

/**
 * Sample 1 — metric_counter. Spec R01 §3.3 timeline (10s = 300f, scales with durationSec):
 *   0-60f    badge + hook title spring intro, centered (title words 3f stagger)
 *   ~54f     header docks to the top and stays
 *   60-210f  hero number count-up (Easing.out(exp)); comparison bars spring up 3f apart,
 *            value labels count with them
 *   210-300f highlight bar neon glow + bottom summary callout box pop (chart stays on screen)
 */
export const MetricCounter: React.FC<MotionInput> = (p) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width, height} = useVideoConfig();
  const k = durationInFrames / 300;
  const F = (f: number) => Math.round(f * k);

  const bg = p.brand.background ?? '#0B0F19';
  const primary = p.brand.primary;
  const accent = p.brand.accent ?? primary;
  const text = p.brand.text ?? '#FFFFFF';
  const metrics = p.metrics ?? [];
  const heroMetric = metrics.find((m) => m.highlight) ?? metrics[metrics.length - 1];
  const hero = p.hero ?? heroMetric;
  const keywords = p.keywords ?? [];
  const badge = p.badge ?? keywords[0];

  // background drift
  const drift = interpolate(frame, [0, durationInFrames], [0, 1]);
  const sweepX = interpolate(frame % F(100), [0, F(100)], [-600, width + 600]);

  // ---- phase 1: intro + dock ----
  const titleLines = wrapKorean(p.title, 12);
  const dockAt = F(54);
  const dock = spr(frame, fps, dockAt);
  const introCenterY = height / 2 - 60;
  const dockedCenterY = 300;
  const headerScale = 1 - 0.5 * dock;

  // ---- phase 2: count-up + bars ----
  const cStart = F(60);
  const cEnd = F(210);
  const heroIn = spr(frame, fps, cStart);
  const heroVal = hero ? countUp(frame, cStart, cEnd, hero.value) : 0;
  const maxVal = Math.max(1, ...metrics.map((m) => m.value));
  const chartTop = 760;
  const chartH = 540;
  const chartW = 880;
  const barGap = 40;
  const barW = metrics.length ? (chartW - barGap * (metrics.length - 1)) / metrics.length : 0;

  // ---- phase 3: glow + callout ----
  const gAt = F(210);
  const glow = spr(frame, fps, gAt);
  const callAt = F(216);
  const call = spr(frame, fps, callAt);

  return (
    <AbsoluteFill style={{backgroundColor: bg, fontFamily: FONT_FAMILY, color: text, overflow: 'hidden'}}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${30 + drift * 40}% ${20 + drift * 15}%, ${hexA(primary, 0.3)} 0%, transparent 55%),
                       radial-gradient(circle at ${80 - drift * 30}% ${85 - drift * 10}%, ${hexA(accent, 0.18)} 0%, transparent 50%)`,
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
          background: `linear-gradient(90deg, transparent, ${hexA('#FFFFFF', 0.05)}, transparent)`,
        }}
      />
      {p.brand.name ? (
        <div style={{position: 'absolute', top: 70, left: 0, right: 0, textAlign: 'center', fontSize: 30, fontWeight: 700, letterSpacing: 6, opacity: 0.6}}>
          {p.brand.name.toUpperCase()}
        </div>
      ) : null}

      {/* ===== header: intro centered, then docks to top ===== */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          width,
          top: introCenterY + (dockedCenterY - introCenterY) * dock,
          transform: `translateY(-50%) scale(${headerScale})`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        {badge ? (
          <div
            style={{
              marginBottom: 44,
              padding: '14px 38px',
              borderRadius: 999,
              background: hexA(primary, 0.18),
              border: `2px solid ${hexA(primary, 0.8)}`,
              color: primary,
              fontWeight: 800,
              fontSize: 40,
              letterSpacing: 3,
              transform: `scale(${Math.max(0, spr(frame, fps, 0))})`,
            }}
          >
            {badge}
          </div>
        ) : null}
        {titleLines.map((line, li) => (
          <div key={li} style={{display: 'flex', gap: 28, justifyContent: 'center'}}>
            {line.split(' ').map((w, wi) => {
              const idx = titleLines.slice(0, li).reduce((n, l) => n + l.split(' ').length, 0) + wi;
              const s = spr(frame, fps, 4 + idx * STAGGER);
              const isKey = keywords.some((kw) => kw && w.includes(kw));
              return (
                <span
                  key={wi}
                  style={{
                    fontSize: 128,
                    fontWeight: 900,
                    lineHeight: 1.18,
                    letterSpacing: -4,
                    display: 'inline-block',
                    opacity: Math.min(1, Math.max(0, s) * 1.4),
                    transform: `translateY(${(1 - s) * 80}px)`,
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
              marginTop: 36,
              fontSize: 48,
              opacity: interpolate(frame, [F(18), F(30), dockAt, dockAt + 8], [0, 0.85, 0.85, 0], clamp),
            }}
          >
            {p.subtitle}
          </div>
        ) : null}
      </div>

      {/* ===== hero counter ===== */}
      {hero && frame >= cStart ? (
        <div
          style={{
            position: 'absolute',
            top: 470,
            left: 0,
            right: 0,
            textAlign: 'center',
            opacity: Math.min(1, Math.max(0, heroIn)),
            transform: `scale(${0.7 + 0.3 * heroIn})`,
          }}
        >
          {hero.label ? <div style={{fontSize: 40, fontWeight: 700, opacity: 0.75, marginBottom: 4}}>{hero.label}</div> : null}
          <div
            style={{
              fontSize: 150,
              fontWeight: 900,
              lineHeight: 1.05,
              letterSpacing: -5,
              color: accent,
              textShadow: `0 0 60px ${hexA(accent, 0.45)}`,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {hero.prefix ?? ''}
            {formatNumber(Math.floor(heroVal), hero.decimals ?? 0)}
            <span style={{fontSize: 72, marginLeft: 8, color: primary}}>{hero.unit ?? ''}</span>
          </div>
        </div>
      ) : null}

      {/* ===== bar chart ===== */}
      <div style={{position: 'absolute', left: (width - chartW) / 2, top: chartTop, width: chartW, height: chartH + 90}}>
        <div
          style={{
            position: 'absolute',
            left: -20,
            right: -20,
            top: chartH,
            height: 4,
            borderRadius: 2,
            background: hexA(text, 0.3),
            transform: `scaleX(${Math.max(0, spr(frame, fps, cStart))})`,
          }}
        />
        {metrics.map((m, i) => {
          const at = cStart + i * STAGGER;
          const s = spr(frame, fps, at);
          const h = (m.value / maxVal) * (chartH - 110) * Math.max(0, s);
          const v = countUp(frame, at, cEnd, m.value);
          const isHero = m === heroMetric;
          const color = isHero ? accent : primary;
          const g = isHero ? Math.max(0, glow) : 0;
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
                  background: `linear-gradient(180deg, ${color}, ${hexA(color, isHero ? 0.7 : 0.45)})`,
                  boxShadow: isHero ? `0 0 ${20 + 50 * g}px ${hexA(accent, 0.35 + 0.5 * g)}` : 'none',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: i * (barW + barGap) - 30,
                  width: barW + 60,
                  top: chartH - h - 68,
                  textAlign: 'center',
                  fontSize: 42,
                  fontWeight: 800,
                  fontVariantNumeric: 'tabular-nums',
                  opacity: Math.min(1, Math.max(0, s)),
                  color: isHero ? accent : text,
                }}
              >
                {m.prefix ?? ''}
                {formatNumber(Math.floor(v), m.decimals ?? 0)}
                {m.unit ?? ''}
              </div>
              <div
                style={{
                  position: 'absolute',
                  left: i * (barW + barGap),
                  width: barW,
                  top: chartH + 24,
                  textAlign: 'center',
                  fontSize: 40,
                  fontWeight: 700,
                  opacity: 0.8 * Math.min(1, Math.max(0, s)),
                }}
              >
                {m.label}
              </div>
            </div>
          );
        })}
      </div>

      {/* ===== summary callout ===== */}
      {p.callout && frame >= callAt ? (
        <div
          style={{
            position: 'absolute',
            left: 80,
            right: 80,
            top: 1440,
            padding: '40px 40px',
            borderRadius: 32,
            background: hexA('#FFFFFF', 0.07),
            border: `3px solid ${accent}`,
            boxShadow: `0 0 50px ${hexA(accent, 0.35)}, 0 30px 80px ${hexA('#000000', 0.4)}`,
            textAlign: 'center',
            transform: `scale(${Math.max(0, call)})`,
            opacity: Math.min(1, Math.max(0, call)),
          }}
        >
          <div style={{fontSize: 62, fontWeight: 900, lineHeight: 1.25, letterSpacing: -1, color: text, whiteSpace: 'pre-line'}}>
            {p.callout.includes('\n') ? p.callout : wrapKorean(p.callout, 14).join('\n')}
          </div>
          {keywords.length ? (
            <div style={{display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap', marginTop: 26}}>
              {keywords.map((kw, i) => {
                const s = spr(frame, fps, callAt + 6 + i * STAGGER);
                return (
                  <span
                    key={kw}
                    style={{
                      display: 'inline-block',
                      padding: '10px 28px',
                      borderRadius: 999,
                      fontSize: 34,
                      fontWeight: 800,
                      background: i === 0 ? accent : hexA(primary, 0.3),
                      color: i === 0 ? bg : text,
                      transform: `scale(${Math.max(0, s)})`,
                    }}
                  >
                    #{kw}
                  </span>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {p.footnote ? (
        <div style={{position: 'absolute', bottom: 56, left: 60, right: 60, textAlign: 'center', fontSize: 26, opacity: 0.5}}>
          {p.footnote}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
