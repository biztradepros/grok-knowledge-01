import React from 'react';
import {AbsoluteFill, Audio, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONT_FAMILY, wrapKorean} from '../lib/fonts';
import {clamp, formatNumber, hexA} from '../lib/motion';
import {DraftWatermark} from './chrome';
import {fmtVal} from './scenes';
import {
  CompareBarsScene,
  CounterScene,
  fmtDate,
  KineticScene,
  NewsJob,
  Preset,
  Scene,
  sceneFrames,
  SummaryScene,
} from './types';

/**
 * R2 style presets for the same job data. Selected by job.style.preset; jobs without a preset keep
 * rendering through the GOLDEN R1 path (compositions.tsx / scenes.tsx), which this file does not touch.
 *
 *   broadcast  A 전문 방송 뉴스형 : smooth overdamped motion, left->right wipe, lower-third headline,
 *                                  numbers as a table with % change, source ticker
 *   savings    B 생활경제·할인형  : light background, bouncy pop, price-tag cards with strike-through
 *                                  original price and an "OO 아낌" sticker
 *   shorts     C 쇼츠 키네틱형     : black background, one phrase per beat, hard cuts + flash,
 *                                  number slam with shake, biggest type
 */

type SP = 'broadcast' | 'savings' | 'shorts';
const MOTION: Record<SP, {damping: number; stiffness: number; mass?: number}> = {
  broadcast: {damping: 200, stiffness: 110},
  savings: {damping: 10, stiffness: 170, mass: 0.8},
  shorts: {damping: 18, stiffness: 320, mass: 0.6},
};

type Ctx = {job: NewsJob; preset: SP; lf: number; dur: number; dz: number; hold: boolean; fps: number};
const sp = (c: Ctx, delay = 0) =>
  spring({frame: (c.hold ? 10_000 : c.lf * c.job.style.speed) - delay, fps: c.fps, config: MOTION[c.preset]});
const fz = (c: Ctx, n: number) => n * c.dz * c.job.style.fontScale;
const pal = (c: Ctx) => c.job.style.palette;
const pct = (before: number, after: number) => (before === 0 ? 0 : Math.round(((after - before) / before) * 1000) / 10);
const sign = (d: number) => (d < 0 ? '−' : '+');

// ------------------------------------------------------------------ highlight words per preset
const Words: React.FC<{c: Ctx; text: string; size: number; weight?: number; highlight?: string[]; color?: string; delay?: number}> = ({
  c,
  text,
  size,
  weight = 900,
  highlight = [],
  color,
  delay = 0,
}) => {
  const p = pal(c);
  return (
    <span style={{display: 'inline-flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: size * 0.26}}>
      {text.split(' ').map((w, i) => {
        const key = highlight.some((h) => h && w.includes(h));
        const s = Math.max(0, sp(c, delay + i * 3));
        const mark = key ? Math.min(1, Math.max(0, sp(c, delay + i * 3 + 8))) : 0;
        const markStyle: React.CSSProperties =
          c.preset === 'savings'
            ? {backgroundImage: `linear-gradient(transparent 58%, ${hexA(p.accent, 0.55)} 58%)`, backgroundSize: `${mark * 100}% 100%`, backgroundRepeat: 'no-repeat'}
            : {};
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              fontSize: size,
              fontWeight: weight,
              lineHeight: 1.2,
              letterSpacing: -size * 0.03,
              color: key ? (c.preset === 'savings' ? p.text : p.accent) : color ?? p.text,
              opacity: Math.min(1, s * 1.4),
              transform: c.preset === 'broadcast' ? `translateX(${(1 - s) * -30}px)` : `translateY(${(1 - s) * size * 0.4}px)`,
              ...markStyle,
            }}
          >
            {w}
          </span>
        );
      })}
    </span>
  );
};

// ------------------------------------------------------------------ chrome
const Chrome: React.FC<{c: Ctx; frame: number}> = ({c, frame}) => {
  const p = pal(c);
  const s = c.job.source;
  const srcLine = `출처: ${s.org}${s.channel ? ` (${s.channel})` : ''} · 발표일 ${fmtDate(s.publishedAt)}${s.license ? ` · ${s.license}` : ''}`;
  const dz = c.dz;
  if (c.preset === 'broadcast') {
    const tick = `${srcLine}   ·   ${c.job.disclaimer ?? ''}   ·   ${s.sourceId}   ·   `;
    return (
      <>
        <div style={{position: 'absolute', top: 70 * dz, left: 56, right: 56, display: 'flex', alignItems: 'center', gap: 16}}>
          <div style={{width: 14, height: 44 * dz, background: p.warning}} />
          <div style={{fontSize: 36 * dz, fontWeight: 800, letterSpacing: 2}}>정책 브리핑</div>
          <div style={{flex: 1, height: 2, background: hexA(p.text, 0.25), marginLeft: 12}} />
          <div style={{fontSize: 32 * dz, fontWeight: 700, color: p.muted}}>{fmtDate(s.publishedAt)} 발표</div>
        </div>
        <div style={{position: 'absolute', left: 0, right: 0, bottom: 70 * dz, height: 74 * dz, background: p.surface, display: 'flex', alignItems: 'center', overflow: 'hidden'}}>
          <div style={{flexShrink: 0, zIndex: 1, height: '100%', padding: `0 ${26 * dz}px`, display: 'flex', alignItems: 'center', background: p.warning, fontSize: 30 * dz, fontWeight: 900}}>출처</div>
          <div style={{whiteSpace: 'nowrap', fontSize: 30 * dz, fontWeight: 600, color: p.text, transform: `translateX(${c.hold ? 20 : 20 - ((frame * 3) % 1600)}px)`}}>
            {tick}
            {tick}
          </div>
        </div>
      </>
    );
  }
  if (c.preset === 'savings') {
    return (
      <>
        <div style={{position: 'absolute', top: 70 * dz, left: 56, right: 56, display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
          <span style={{padding: `${10 * dz}px ${28 * dz}px`, borderRadius: 999, background: p.primary, color: '#FFFFFF', fontSize: 34 * dz, fontWeight: 800}}>
            생활경제 · {s.org}
          </span>
          <span style={{fontSize: 32 * dz, fontWeight: 700, color: p.muted}}>{fmtDate(s.publishedAt)} 발표</span>
        </div>
        <div
          style={{
            position: 'absolute',
            left: 56,
            right: 56,
            bottom: 60 * dz,
            padding: `${18 * dz}px ${24 * dz}px`,
            borderRadius: 24,
            background: p.surface,
            boxShadow: `0 8px 30px ${hexA('#000000', 0.08)}`,
            fontSize: 27 * dz,
            lineHeight: 1.45,
            color: p.muted,
            textAlign: 'center',
          }}
        >
          {srcLine}
          {c.job.disclaimer ? <div style={{fontSize: 24 * dz, color: p.text, fontWeight: 600}}>{c.job.disclaimer}</div> : null}
        </div>
      </>
    );
  }
  return (
    <>
      <div style={{position: 'absolute', top: 64 * dz, left: 56, fontSize: 32 * dz, fontWeight: 700, color: hexA(p.text, 0.7)}}>
        {s.org} · {fmtDate(s.publishedAt)} 발표
      </div>
      <div style={{position: 'absolute', bottom: 56 * dz, left: 56, right: 56, textAlign: 'center', fontSize: 26 * dz, lineHeight: 1.45, color: hexA(p.text, 0.6)}}>
        {srcLine}
        {c.job.disclaimer ? <div>{c.job.disclaimer}</div> : null}
      </div>
    </>
  );
};

// ------------------------------------------------------------------ scene transition wrapper
const Shell: React.FC<{c: Ctx; children: React.ReactNode}> = ({c, children}) => {
  const enter = c.hold ? 1 : sp(c, 0);
  const exitRaw = c.hold ? 0 : spring({frame: c.lf - (c.dur - 10), fps: c.fps, config: MOTION[c.preset]});
  const exit = Math.max(0, Math.min(1, exitRaw));
  let style: React.CSSProperties = {};
  if (c.preset === 'broadcast') {
    const e = Math.max(0, Math.min(1, enter));
    style = {clipPath: `inset(0 ${(1 - e) * 100}% 0 0)`, transform: `translateX(${-exit * 80}px)`, opacity: 1 - exit};
  } else if (c.preset === 'savings') {
    style = {transform: `scale(${0.86 + 0.14 * enter - exit * 0.08})`, opacity: Math.min(1, Math.max(0, enter)) * (1 - exit)};
  } else {
    style = {}; // shorts: hard cut, the flash is drawn by the video
  }
  return (
    <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', padding: '0 56px', ...style}}>
      {children}
    </div>
  );
};

/** shorts: split content into beats shown one at a time; hold mode shows all stacked. */
const Beats: React.FC<{c: Ctx; beats: React.ReactNode[]; lead?: number}> = ({c, beats, lead = 0}) => {
  if (c.hold) return <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: fz(c, 30)}}>{beats}</div>;
  const usable = Math.max(1, c.dur - lead - 4);
  const per = usable / beats.length;
  const i = Math.min(beats.length - 1, Math.max(0, Math.floor((c.lf - lead) / per)));
  const local = c.lf - lead - i * per;
  const slam = spring({frame: local, fps: c.fps, config: MOTION.shorts});
  return (
    <div style={{transform: `scale(${1.35 - 0.35 * slam})`, opacity: Math.min(1, slam * 2)}}>{c.lf < lead ? null : beats[i]}</div>
  );
};

// ------------------------------------------------------------------ hook (first 3 s)
const Hook: React.FC<{c: Ctx}> = ({c}) => {
  const p = pal(c);
  const h = c.job.hook;
  const ts = c.job.style.titleSize;
  if (c.preset === 'broadcast') {
    const lines = wrapKorean(h.title, Math.max(6, Math.floor(860 / (ts * c.job.style.fontScale))));
    return (
      <Shell c={c}>
        <div style={{alignSelf: 'stretch', marginTop: fz(c, 380)}}>
          <div style={{display: 'inline-block', padding: `${fz(c, 10)}px ${fz(c, 24)}px`, background: p.warning, fontSize: fz(c, 34), fontWeight: 900}}>
            {h.kicker ?? c.job.source.org}
          </div>
          <div style={{background: '#FFFFFF', color: p.background, padding: `${fz(c, 26)}px ${fz(c, 30)}px`, boxShadow: `0 20px 60px ${hexA('#000000', 0.35)}`}}>
            {lines.map((l, i) => (
              <div key={i} style={{fontSize: fz(c, ts), fontWeight: 800, lineHeight: 1.22, letterSpacing: -1}}>
                {l}
              </div>
            ))}
          </div>
          {h.subtitle ? (
            <div style={{background: hexA(p.surface, 0.95), padding: `${fz(c, 16)}px ${fz(c, 30)}px`, fontSize: fz(c, 38), fontWeight: 600, color: p.text}}>{h.subtitle}</div>
          ) : null}
        </div>
      </Shell>
    );
  }
  if (c.preset === 'savings') {
    const lines = wrapKorean(h.title, Math.max(5, Math.floor(880 / (ts * c.job.style.fontScale))));
    const st = Math.max(0, sp(c, 24));
    return (
      <Shell c={c}>
        {h.kicker ? <div style={{fontSize: fz(c, 42), fontWeight: 800, color: p.primary, marginBottom: fz(c, 24)}}>{h.kicker}</div> : null}
        {lines.map((l, i) => (
          <Words key={i} c={c} text={l} size={fz(c, ts)} highlight={h.highlight} delay={3 + i * 6} />
        ))}
        {h.subtitle ? <div style={{marginTop: fz(c, 30), fontSize: fz(c, 42), fontWeight: 600, color: p.muted}}>{h.subtitle}</div> : null}
        {h.sticker ? (
          <div
            style={{
              marginTop: fz(c, 50),
              width: fz(c, 300),
              height: fz(c, 300),
              borderRadius: '50%',
              background: p.primary,
              color: '#FFFFFF',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              transform: `rotate(-10deg) scale(${st})`,
              boxShadow: `0 16px 40px ${hexA(p.primary, 0.4)}`,
              fontWeight: 900,
              fontSize: fz(c, 64),
              lineHeight: 1.1,
              textAlign: 'center',
              whiteSpace: 'pre-line',
            }}
          >
            {h.sticker}
          </div>
        ) : null}
      </Shell>
    );
  }
  // shorts
  const beats = wrapKorean(h.title, 5).map((l, i) => (
    <Words key={i} c={{...c, hold: true}} text={l} size={fz(c, 170)} highlight={h.highlight} />
  ));
  return (
    <Shell c={c}>
      {h.kicker && !c.hold ? <div style={{position: 'absolute', top: fz(c, 300), fontSize: fz(c, 44), fontWeight: 800, color: p.accent}}>{h.kicker}</div> : null}
      <Beats c={c} beats={beats} />
    </Shell>
  );
};

// ------------------------------------------------------------------ kinetic (context)
const Kinetic: React.FC<{c: Ctx; s: KineticScene}> = ({c, s}) => {
  const p = pal(c);
  if (c.preset === 'shorts') {
    const beats = s.lines.map((l, i) => <Words key={i} c={{...c, hold: true}} text={l} size={fz(c, 118)} highlight={s.highlight} />);
    return (
      <Shell c={c}>
        <Beats c={c} beats={beats} />
      </Shell>
    );
  }
  return (
    <Shell c={c}>
      {s.kicker ? (
        <div
          style={{
            alignSelf: c.preset === 'broadcast' ? 'flex-start' : 'center',
            fontSize: fz(c, 40),
            fontWeight: 800,
            color: c.preset === 'broadcast' ? p.text : p.primary,
            borderBottom: c.preset === 'broadcast' ? `4px solid ${p.warning}` : 'none',
            paddingBottom: 8,
            marginBottom: fz(c, 40),
          }}
        >
          {s.kicker}
        </div>
      ) : null}
      <div style={{alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: fz(c, 26)}}>
        {s.lines.map((l, i) => {
          const a = Math.max(0, sp(c, 6 + i * 9));
          if (c.preset === 'broadcast')
            return (
              <div key={i} style={{display: 'flex', alignItems: 'center', gap: 22, opacity: Math.min(1, a), transform: `translateX(${(1 - a) * -60}px)`}}>
                <div style={{width: fz(c, 18), height: fz(c, 18), background: p.warning, flexShrink: 0}} />
                <Words c={{...c, hold: true}} text={l} size={fz(c, 62)} weight={700} highlight={s.highlight} />
              </div>
            );
          return (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 22,
                padding: `${fz(c, 24)}px ${fz(c, 30)}px`,
                borderRadius: 26,
                background: p.surface,
                boxShadow: `0 10px 30px ${hexA('#000000', 0.07)}`,
                transform: `scale(${0.8 + 0.2 * a})`,
                opacity: Math.min(1, a),
              }}
            >
              <div style={{width: fz(c, 54), height: fz(c, 54), borderRadius: '50%', background: p.primary, color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: fz(c, 34), fontWeight: 900, flexShrink: 0}}>
                ✓
              </div>
              <Words c={{...c, hold: true}} text={l} size={fz(c, 54)} weight={800} highlight={s.highlight} />
            </div>
          );
        })}
      </div>
    </Shell>
  );
};

// ------------------------------------------------------------------ compare (before -> after)
const Compare: React.FC<{c: Ctx; s: CompareBarsScene}> = ({c, s}) => {
  const p = pal(c);
  const dec = s.decimals ?? 0;
  const v = (n: number) => fmtVal(+n.toFixed(dec), s.unit, dec);
  if (c.preset === 'broadcast') {
    const cols = ['항목', s.beforeLabel ?? '기존', s.afterLabel ?? '개정', '변화'];
    const W = [330, 170, 205, 263];
    return (
      <Shell c={c}>
        <div style={{alignSelf: 'flex-start', fontSize: fz(c, 54), fontWeight: 800, marginBottom: fz(c, 30)}}>{s.title}</div>
        <div style={{alignSelf: 'stretch', fontVariantNumeric: 'tabular-nums'}}>
          <div style={{display: 'flex', background: p.surface, fontSize: fz(c, 30), fontWeight: 700, color: p.muted, padding: `${fz(c, 14)}px 0`}}>
            {cols.map((h, i) => (
              <div key={h} style={{width: W[i] * c.dz, textAlign: i === 0 ? 'left' : 'right', paddingLeft: i === 0 ? 16 : 0, paddingRight: i === 3 ? 16 : 0}}>
                {h}
              </div>
            ))}
          </div>
          {s.items.map((it, r) => {
            const a = Math.max(0, sp(c, 10 + r * 30));
            const d = it.after - it.before;
            const good = (s.better ?? 'down') === 'up' ? d > 0 : d < 0;
            return (
              <div key={r} style={{display: 'flex', alignItems: 'center', borderBottom: `2px solid ${hexA(p.text, 0.15)}`, padding: `${fz(c, 24)}px 0`, opacity: Math.min(1, a), clipPath: `inset(0 ${(1 - Math.min(1, a)) * 100}% 0 0)`}}>
                <div style={{width: W[0] * c.dz, paddingLeft: 16, fontSize: fz(c, 36), fontWeight: 700, lineHeight: 1.25}}>{it.label}</div>
                <div style={{width: W[1] * c.dz, textAlign: 'right', fontSize: fz(c, 38), color: p.muted}}>{v(it.before)}</div>
                <div style={{width: W[2] * c.dz, textAlign: 'right', fontSize: fz(c, 42), fontWeight: 800, whiteSpace: 'nowrap'}}>{v(it.after)}</div>
                <div style={{width: W[3] * c.dz, textAlign: 'right', paddingRight: 16, fontSize: fz(c, 34), fontWeight: 800, color: good ? p.accent : p.warning}}>
                  {sign(d)}
                  {fmtVal(+Math.abs(d).toFixed(dec), s.deltaUnit ?? s.unit, dec)}
                  <div style={{fontSize: fz(c, 28), fontWeight: 700}}>({sign(d)}{formatNumber(Math.abs(pct(it.before, it.after)), 1)}%)</div>
                </div>
              </div>
            );
          })}
        </div>
      </Shell>
    );
  }
  if (c.preset === 'savings') {
    return (
      <Shell c={c}>
        <div style={{fontSize: fz(c, 56), fontWeight: 900, marginBottom: fz(c, 34)}}>{s.title}</div>
        <div style={{alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: fz(c, 28)}}>
          {s.items.map((it, i) => {
            const at = 8 + i * 28;
            const a = Math.max(0, sp(c, at));
            const strike = Math.min(1, Math.max(0, sp(c, at + 10)));
            const tag = Math.max(0, sp(c, at + 20));
            const d = Math.abs(it.after - it.before);
            return (
              <div
                key={i}
                style={{
                  position: 'relative',
                  padding: `${fz(c, 26)}px ${fz(c, 32)}px`,
                  borderRadius: 28,
                  background: p.surface,
                  boxShadow: `0 12px 34px ${hexA('#000000', 0.08)}`,
                  transform: `scale(${0.85 + 0.15 * a})`,
                  opacity: Math.min(1, a),
                }}
              >
                <div style={{fontSize: fz(c, 36), fontWeight: 800, marginBottom: fz(c, 10)}}>{it.label}</div>
                <div style={{display: 'flex', alignItems: 'baseline', gap: fz(c, 22)}}>
                  <span style={{position: 'relative', fontSize: fz(c, 40), fontWeight: 700, color: p.muted}}>
                    {v(it.before)}
                    <span style={{position: 'absolute', left: -4, right: -4, top: '52%', height: 5, background: p.warning, transform: `scaleX(${strike})`, transformOrigin: 'left'}} />
                  </span>
                  <span style={{fontSize: fz(c, 34), color: p.muted}}>→</span>
                  <span style={{fontSize: fz(c, 70), fontWeight: 900, color: p.primary}}>{v(it.after)}</span>
                </div>
                <div
                  style={{
                    position: 'absolute',
                    right: fz(c, 24),
                    top: '50%',
                    padding: `${fz(c, 12)}px ${fz(c, 20)}px`,
                    borderRadius: 16,
                    background: p.accent,
                    color: p.text,
                    fontSize: fz(c, 36),
                    fontWeight: 900,
                    transform: `translateY(-50%) rotate(6deg) scale(${tag})`,
                  }}
                >
                  {it.after === 0 ? '0원 부담' : `${fmtVal(+d.toFixed(dec), s.deltaUnit ?? s.unit, dec)} 아낌`}
                </div>
              </div>
            );
          })}
        </div>
      </Shell>
    );
  }
  // shorts: one item per beat, number counts down then slams, delta in accent
  const beats = s.items.map((it, i) => {
    const d = it.after - it.before;
    return (
      <div key={i} style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: fz(c, 18)}}>
        <div style={{fontSize: fz(c, 50), fontWeight: 800, color: hexA(p.text, 0.85), textAlign: 'center'}}>{it.label}</div>
        <div style={{fontSize: fz(c, 66), fontWeight: 700, color: p.muted, textDecoration: 'line-through'}}>{v(it.before)}</div>
        <div style={{fontSize: fz(c, 170), fontWeight: 900, lineHeight: 1, letterSpacing: -6, whiteSpace: 'nowrap'}}>{v(it.after)}</div>
        <div style={{fontSize: fz(c, 96), fontWeight: 900, color: p.accent}}>
          {sign(d)}
          {fmtVal(+Math.abs(d).toFixed(dec), s.deltaUnit ?? s.unit, dec)}
        </div>
      </div>
    );
  });
  return (
    <Shell c={c}>
      {c.hold ? <div style={{fontSize: fz(c, 54), fontWeight: 900, marginBottom: fz(c, 20)}}>{s.title}</div> : null}
      <Beats c={c} beats={beats} />
    </Shell>
  );
};

// ------------------------------------------------------------------ counter
const Counter: React.FC<{c: Ctx; s: CounterScene}> = ({c, s}) => {
  const p = pal(c);
  const from = s.from ?? 0;
  const t = c.hold ? 1 : Math.min(1, Math.max(0, sp(c, 6)));
  const val = from + (s.value - from) * (c.preset === 'shorts' ? (c.lf * c.job.style.speed >= 18 || c.hold ? 1 : 0) : t >= 0.999 ? 1 : t);
  const land = c.preset === 'shorts' ? Math.max(0, c.lf - 18) : 99;
  const shake = c.preset === 'shorts' && !c.hold ? Math.sin(land * 2.2) * 18 * Math.exp(-land / 5) : 0;
  const numColor = c.preset === 'broadcast' ? p.text : c.preset === 'savings' ? p.primary : p.accent;
  const size = c.preset === 'shorts' ? 230 : c.preset === 'savings' ? 170 : 150;
  const body = (
    <>
      <div style={{fontSize: fz(c, c.preset === 'shorts' ? 54 : 46), fontWeight: 800, color: c.preset === 'savings' ? p.text : p.muted, textAlign: 'center', marginBottom: fz(c, 14)}}>{s.label}</div>
      <div
        style={{
          fontSize: fz(c, size),
          fontWeight: 900,
          letterSpacing: -fz(c, 6),
          lineHeight: 1.05,
          color: numColor,
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
          transform: `translateX(${shake}px) scale(${c.preset === 'shorts' && !c.hold ? (c.lf < 18 ? 0.001 : 1.5 - 0.5 * Math.min(1, spring({frame: land, fps: c.fps, config: MOTION.shorts}))) : 1})`,
        }}
      >
        {formatNumber(val, s.decimals ?? 0)}
        <span style={{fontSize: fz(c, size * 0.42), marginLeft: fz(c, 10), color: c.preset === 'savings' ? p.text : p.text}}>{s.unit}</span>
      </div>
      {s.caption?.length ? (
        <div style={{marginTop: fz(c, 36), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8}}>
          {s.caption.map((l, i) => (
            <Words key={i} c={c} text={l} size={fz(c, c.preset === 'shorts' ? 64 : 48)} weight={800} highlight={s.highlight} delay={24 + i * 6} />
          ))}
        </div>
      ) : null}
    </>
  );
  return (
    <Shell c={c}>
      {c.preset === 'savings' ? (
        <div style={{alignSelf: 'stretch', padding: `${fz(c, 50)}px ${fz(c, 30)}px`, borderRadius: 36, background: p.surface, boxShadow: `0 14px 40px ${hexA('#000000', 0.08)}`, display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
          {body}
        </div>
      ) : c.preset === 'broadcast' ? (
        <div style={{alignSelf: 'stretch', borderLeft: `10px solid ${p.warning}`, background: hexA(p.surface, 0.9), padding: `${fz(c, 44)}px ${fz(c, 30)}px`, display: 'flex', flexDirection: 'column', alignItems: 'center'}}>{body}</div>
      ) : (
        body
      )}
    </Shell>
  );
};

// ------------------------------------------------------------------ summary
const Summary: React.FC<{c: Ctx; s: SummaryScene}> = ({c, s}) => {
  const p = pal(c);
  if (c.preset === 'shorts') {
    const beats = [
      ...s.lines.map((l, i) => <Words key={i} c={{...c, hold: true}} text={l} size={fz(c, 120)} highlight={s.highlight} />),
      s.callout ? (
        <div key="co" style={{fontSize: fz(c, 64), fontWeight: 900, lineHeight: 1.3, textAlign: 'center', whiteSpace: 'pre-line', color: p.accent}}>
          {s.callout}
        </div>
      ) : null,
    ].filter(Boolean) as React.ReactNode[];
    return (
      <Shell c={{...c, dur: c.dur + 1000}}>
        <Beats c={c} beats={beats} />
      </Shell>
    );
  }
  const a = Math.max(0, sp(c, 18));
  return (
    <Shell c={{...c, hold: c.hold, dur: c.dur + 1000}}>
      <div style={{alignSelf: c.preset === 'broadcast' ? 'flex-start' : 'center', fontSize: fz(c, 40), fontWeight: 800, color: c.preset === 'broadcast' ? p.text : p.primary, borderBottom: c.preset === 'broadcast' ? `4px solid ${p.warning}` : 'none', marginBottom: fz(c, 30)}}>
        {c.preset === 'broadcast' ? '정리' : '정리하면'}
      </div>
      {s.lines.map((l, i) => (
        <Words key={i} c={c} text={l} size={fz(c, c.preset === 'broadcast' ? 68 : 78)} weight={c.preset === 'broadcast' ? 800 : 900} highlight={s.highlight} delay={i * 6} />
      ))}
      {s.callout ? (
        <div
          style={{
            marginTop: fz(c, 46),
            alignSelf: 'stretch',
            padding: `${fz(c, 30)}px ${fz(c, 36)}px`,
            borderRadius: c.preset === 'broadcast' ? 0 : 28,
            borderLeft: c.preset === 'broadcast' ? `10px solid ${p.warning}` : 'none',
            background: p.surface,
            boxShadow: c.preset === 'savings' ? `0 12px 34px ${hexA('#000000', 0.08)}` : 'none',
            fontSize: fz(c, 44),
            fontWeight: 800,
            lineHeight: 1.4,
            whiteSpace: 'pre-line',
            textAlign: c.preset === 'broadcast' ? 'left' : 'center',
            opacity: Math.min(1, a),
            transform: `translateY(${(1 - a) * 30}px)`,
          }}
        >
          {s.callout}
        </div>
      ) : null}
    </Shell>
  );
};

export const StyledScene: React.FC<{c: Ctx; scene: Scene}> = ({c, scene}) => {
  switch (scene.type) {
    case 'hook':
      return <Hook c={c} />;
    case 'kinetic':
      return <Kinetic c={c} s={scene} />;
    case 'compare_bars':
      return <Compare c={c} s={scene} />;
    case 'counter':
      return <Counter c={c} s={scene} />;
    case 'summary':
      return <Summary c={c} s={scene} />;
    default:
      return null; // bars: not styled in R2 (VIDEO_01 has none)
  }
};

// ------------------------------------------------------------------ captions (synced to narration)
type Cue = {start: number; end: number; text: string};
export const buildCues = (job: NewsJob): Cue[] => {
  const n = job.narration;
  if (!n) return [];
  const fps = job.format.fps;
  if (n.wordTimings?.length) return n.wordTimings.map((w) => ({start: Math.round(w.start * fps), end: Math.round(w.end * fps), text: w.text}));
  const frames = sceneFrames(job);
  const starts = frames.map((_, i) => frames.slice(0, i).reduce((a, b) => a + b, 0));
  const cues: Cue[] = [];
  for (const seg of n.segments) {
    const lines = wrapKorean(seg.text, 14).map((l) => l.replace(/ /g, ' '));
    const total = lines.reduce((a, l) => a + l.length, 0);
    const span = frames[seg.scene] - 6;
    let t = starts[seg.scene] + 3;
    lines.forEach((l) => {
      const len = Math.round((span * l.length) / total);
      cues.push({start: t, end: t + len, text: l}); // zero-gap: next cue starts where this ends
      t += len;
    });
  }
  return cues;
};

const Captions: React.FC<{c: Ctx; frame: number}> = ({c, frame}) => {
  if (!c.job.captions?.enabled) return null;
  const cue = buildCues(c.job).find((q) => frame >= q.start && frame < q.end);
  if (!cue) return null;
  const top = c.preset === 'shorts' ? 1440 : 1500;
  return (
    <div style={{position: 'absolute', left: 40, right: 40, top, display: 'flex', justifyContent: 'center'}}>
      <span style={{padding: '14px 28px', borderRadius: 14, background: hexA('#000000', 0.72), color: '#FFFFFF', fontSize: 50, fontWeight: 800, lineHeight: 1.3, textAlign: 'center'}}>
        {cue.text}
      </span>
    </div>
  );
};

// ------------------------------------------------------------------ compositions
export const isStyled = (job: NewsJob): job is NewsJob & {style: {preset: SP}} =>
  !!job.style.preset && job.style.preset !== ('default' as Preset);

export const StyledVideo: React.FC<{job: NewsJob}> = ({job}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const frames = sceneFrames(job);
  let start = 0;
  let idx = 0;
  while (idx < frames.length - 1 && frame >= start + frames[idx]) start += frames[idx++];
  const preset = job.style.preset as SP;
  const c: Ctx = {job, preset, lf: frame - start, dur: frames[idx], dz: 1, hold: false, fps};
  const p = job.style.palette;
  const flash = preset === 'shorts' ? interpolate(frame - start, [0, 4], [0.55, 0], clamp) : 0;
  return (
    <AbsoluteFill style={{fontFamily: FONT_FAMILY, color: p.text, backgroundColor: p.background, overflow: 'hidden'}}>
      {preset === 'broadcast' ? (
        <AbsoluteFill style={{background: `linear-gradient(180deg, ${p.background} 0%, ${hexA(p.primary, 0.35)} 100%)`}} />
      ) : preset === 'savings' ? (
        <AbsoluteFill style={{background: `radial-gradient(circle at 80% 10%, ${hexA(p.accent, 0.35)} 0%, transparent 40%)`}} />
      ) : null}
      <Chrome c={c} frame={frame} />
      <div style={{position: 'absolute', left: 0, right: 0, top: 200, bottom: preset === 'broadcast' ? 260 : 240}}>
        <StyledScene key={idx} c={c} scene={job.scenes[idx]} />
      </div>
      <Captions c={c} frame={frame} />
      {flash > 0 ? <AbsoluteFill style={{background: '#FFFFFF', opacity: flash}} /> : null}
      {job.narration?.enabled && job.narration.audio ? <Audio src={staticFile(job.narration.audio.src)} volume={job.narration.audio.volume ?? 1} /> : null}
      <DraftWatermark job={job} dz={1} />
    </AbsoluteFill>
  );
};

export const StyledCard: React.FC<{job: NewsJob; index: number}> = ({job, index}) => {
  const {fps} = useVideoConfig();
  const frames = sceneFrames(job);
  const si = job.card.scenes[index] ?? 0;
  const preset = job.style.preset as SP;
  const c: Ctx = {job, preset, lf: frames[si] - 12, dur: frames[si], dz: 0.8, hold: true, fps};
  const p = job.style.palette;
  return (
    <AbsoluteFill style={{fontFamily: FONT_FAMILY, color: p.text, backgroundColor: p.background, overflow: 'hidden'}}>
      {preset === 'broadcast' ? <AbsoluteFill style={{background: `linear-gradient(180deg, ${p.background} 0%, ${hexA(p.primary, 0.35)} 100%)`}} /> : null}
      <Chrome c={c} frame={0} />
      <div style={{position: 'absolute', left: 0, right: 0, top: 150, bottom: 190}}>
        <StyledScene c={c} scene={job.scenes[si]} />
      </div>
      <div style={{position: 'absolute', top: 26, right: 56, fontSize: 24, fontWeight: 800, color: p.muted}}>
        {index + 1} / {job.card.scenes.length}
      </div>
      <DraftWatermark job={job} dz={0.8} />
    </AbsoluteFill>
  );
};
