import React from 'react';
import {interpolate, useVideoConfig} from 'remotion';
import {wrapKorean} from '../lib/fonts';
import {clamp, countUp, formatNumber, hexA, spr, STAGGER} from '../lib/motion';
import {BarsScene, CompareBarsScene, CounterScene, fmtDate, isDraft, KineticScene, NewsJob, Palette, Scene, shortUrl, SourceCardScene, SummaryScene} from './types';

/**
 * Scene renderers. Every scene gets its local frame `lf` explicitly (not useCurrentFrame) so the
 * card-news renderer can draw the same scene at a "settled" frame. `dz` = layout density
 * (video 1.0, 4:5 card ~0.8). Entrance animations run on `af = lf * speed`.
 */
export type SceneProps = {job: NewsJob; lf: number; dur: number; dz: number; hold?: boolean};

export const fmtVal = (v: number, unit: string, decimals = 0) => {
  if (v === 0 && unit.trim().startsWith('만')) return '0원';
  return `${formatNumber(v, decimals)}${unit}`;
};

const useF = (job: NewsJob, dz: number) => (n: number) => n * dz * job.style.fontScale;

/** Shared enter/exit wrapper: spring in from below, spring out upward over the last 12 frames. */
const Wrap: React.FC<{lf: number; dur: number; hold?: boolean; speed: number; children: React.ReactNode}> = ({
  lf,
  dur,
  hold,
  speed,
  children,
}) => {
  const {fps} = useVideoConfig();
  const enter = spr(lf * speed, fps, 0);
  const exit = hold ? 0 : Math.max(0, spr(lf, fps, dur - 12));
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '0 64px',
        opacity: Math.min(1, Math.max(0, enter)) * (1 - exit),
        transform: `translateY(${(1 - enter) * 50 - exit * 60}px)`,
      }}
    >
      {children}
    </div>
  );
};

/** Word-by-word kinetic lines; highlight words get a wipe-in accent box (spec HighlightWord pattern). */
export const KineticLines: React.FC<{
  lines: string[];
  highlight?: string[];
  af: number;
  size: number;
  weight?: number;
  palette: Palette;
  start?: number;
  color?: string;
}> = ({lines, highlight = [], af, size, weight = 900, palette, start = 0, color}) => {
  const {fps} = useVideoConfig();
  let idx = 0;
  return (
    <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: size * 0.18}}>
      {lines.map((line, li) => (
        <div key={li} style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: size * 0.28}}>
          {line.split(' ').map((w, wi) => {
            const at = start + idx++ * STAGGER + li * STAGGER * 2;
            const s = spr(af, fps, at);
            const isKey = highlight.some((h) => h && w.includes(h));
            const wipe = isKey ? Math.max(0, Math.min(1, spr(af, fps, at + 6))) : 0;
            return (
              <span
                key={wi}
                style={{
                  position: 'relative',
                  display: 'inline-block',
                  fontSize: size,
                  fontWeight: weight,
                  lineHeight: 1.22,
                  letterSpacing: -size * 0.03,
                  padding: isKey ? `0 ${size * 0.12}px` : 0,
                  color: isKey && wipe > 0.6 ? palette.background : color ?? palette.text,
                  opacity: Math.min(1, Math.max(0, s) * 1.5),
                  transform: `translateY(${(1 - s) * size * 0.5}px)`,
                }}
              >
                {isKey ? (
                  <span
                    style={{
                      position: 'absolute',
                      inset: `${size * 0.06}px 0`,
                      borderRadius: size * 0.14,
                      background: palette.accent,
                      transform: `scaleX(${wipe})`,
                      transformOrigin: 'left center',
                      zIndex: -1,
                      boxShadow: `0 0 ${size * 0.4}px ${hexA(palette.accent, 0.45)}`,
                    }}
                  />
                ) : null}
                {w}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------- hook (first 3s, title is replaceable)
export const HookView: React.FC<SceneProps> = ({job, lf, dur, dz, hold}) => {
  const f = useF(job, dz);
  const p = job.style.palette;
  const af = lf * job.style.speed;
  const {fps} = useVideoConfig();
  // chars per line follow the title size, so editing style.titleSize re-wraps automatically
  const lines = wrapKorean(job.hook.title, Math.max(4, Math.floor(900 / (job.style.titleSize * job.style.fontScale))));
  return (
    <Wrap lf={lf} dur={dur} hold={hold} speed={job.style.speed}>
      {job.hook.kicker ? (
        <div
          style={{
            fontSize: f(44),
            fontWeight: 800,
            color: p.accent,
            marginBottom: f(30),
            opacity: Math.min(1, Math.max(0, spr(af, fps, 0))),
          }}
        >
          {job.hook.kicker}
        </div>
      ) : null}
      <KineticLines lines={lines} highlight={job.hook.highlight} af={af} size={f(job.style.titleSize)} palette={p} start={3} />
      {job.hook.subtitle ? (
        <div
          style={{
            marginTop: f(40),
            fontSize: f(46),
            fontWeight: 500,
            color: p.muted,
            textAlign: 'center',
            opacity: interpolate(af, [24, 36], [0, 1], clamp),
          }}
        >
          {job.hook.subtitle}
        </div>
      ) : null}
    </Wrap>
  );
};

// ---------------------------------------------------------------- kinetic
export const KineticView: React.FC<SceneProps & {scene: KineticScene}> = ({job, scene, lf, dur, dz, hold}) => {
  const f = useF(job, dz);
  const p = job.style.palette;
  const af = lf * job.style.speed;
  return (
    <Wrap lf={lf} dur={dur} hold={hold} speed={job.style.speed}>
      {scene.kicker ? <div style={{fontSize: f(40), fontWeight: 800, color: p.primary, marginBottom: f(36)}}>{scene.kicker}</div> : null}
      <KineticLines lines={scene.lines} highlight={scene.highlight} af={af} size={f(86)} palette={p} />
    </Wrap>
  );
};

// ---------------------------------------------------------------- compare bars (before → after)
export const CompareBarsView: React.FC<SceneProps & {scene: CompareBarsScene}> = ({job, scene, lf, dur, dz, hold}) => {
  const f = useF(job, dz);
  const p = job.style.palette;
  const af = lf * job.style.speed;
  const {fps} = useVideoConfig();
  const max = Math.max(1, ...scene.items.flatMap((i) => [i.before, i.after]));
  const trackW = 952 - f(210); // leave room for the value label after the longest bar
  return (
    <Wrap lf={lf} dur={dur} hold={hold} speed={job.style.speed}>
      <div style={{fontSize: f(64), fontWeight: 900, letterSpacing: -1, textAlign: 'center', marginBottom: f(18)}}>{scene.title}</div>
      <div style={{display: 'flex', gap: f(30), fontSize: f(32), fontWeight: 700, color: p.muted, marginBottom: f(44)}}>
        <span>
          <span style={{display: 'inline-block', width: f(26), height: f(26), borderRadius: 6, background: p.before, marginRight: 10, verticalAlign: 'middle'}} />
          {scene.beforeLabel ?? '기존'}
        </span>
        <span>
          <span style={{display: 'inline-block', width: f(26), height: f(26), borderRadius: 6, background: p.accent, marginRight: 10, verticalAlign: 'middle'}} />
          {scene.afterLabel ?? '개정'}
        </span>
      </div>
      <div style={{width: 952, display: 'flex', flexDirection: 'column', gap: f(46)}}>
        {scene.items.map((it, i) => {
          const enter = spr(af, fps, 6 + i * STAGGER);
          const shrinkAt = 30 + i * 26; // items resolve one after another
          const shrink = Math.max(0, spr(af, fps, shrinkAt));
          const beforeW = (it.before / max) * trackW * Math.max(0, enter);
          const afterVal = it.before + (it.after - it.before) * Math.min(1, shrink);
          const afterW = Math.max(0, (afterVal / max) * trackW) * Math.max(0, enter);
          const delta = it.after - it.before;
          const dec = scene.decimals ?? 0;
          const good = (scene.better ?? 'down') === 'up' ? delta > 0 : delta < 0;
          const chip = spr(af, fps, shrinkAt + 14);
          const barH = f(46);
          return (
            <div key={i} style={{opacity: Math.min(1, Math.max(0, enter))}}>
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: f(12)}}>
                <span style={{fontSize: f(44), fontWeight: 800}}>
                  {it.label}
                  {it.hold ? (
                    <span style={{marginLeft: f(14), padding: `${f(4)}px ${f(12)}px`, borderRadius: 8, border: `2px solid ${p.warning}`, color: p.warning, fontSize: f(24), fontWeight: 800, verticalAlign: 'middle'}}>
                      원문 대조 전 · HOLD
                    </span>
                  ) : null}
                </span>
                <span
                  style={{
                    fontSize: f(40),
                    fontWeight: 900,
                    color: good ? p.accent : p.warning,
                    transform: `scale(${Math.max(0, chip)})`,
                    display: 'inline-block',
                  }}
                >
                  {delta < 0 ? '−' : '+'}
                  {fmtVal(+Math.abs(delta).toFixed(dec), scene.deltaUnit ?? scene.unit, dec)}
                </span>
              </div>
              <div style={{position: 'relative', height: barH, marginBottom: f(10)}}>
                <div style={{position: 'absolute', left: 0, top: 0, height: barH, width: beforeW, borderRadius: barH / 2, background: p.before}} />
                <span style={{position: 'absolute', left: beforeW + 14, top: 0, lineHeight: `${barH}px`, fontSize: f(34), fontWeight: 700, color: p.muted, whiteSpace: 'nowrap'}}>
                  {fmtVal(it.before, scene.unit, dec)}
                </span>
              </div>
              <div style={{position: 'relative', height: barH}}>
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    height: barH,
                    width: Math.max(barH * 0.3, afterW),
                    borderRadius: barH / 2,
                    background: p.accent,
                    boxShadow: `0 0 ${f(30)}px ${hexA(p.accent, 0.5 * Math.min(1, shrink))}`,
                  }}
                />
                <span
                  style={{
                    position: 'absolute',
                    left: Math.max(barH * 0.3, afterW) + 14,
                    top: 0,
                    lineHeight: `${barH}px`,
                    fontSize: f(38),
                    fontWeight: 900,
                    color: p.text,
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {fmtVal(shrink >= 1 ? it.after : +afterVal.toFixed(dec), scene.unit, dec)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </Wrap>
  );
};

// ---------------------------------------------------------------- big number counter
export const CounterView: React.FC<SceneProps & {scene: CounterScene}> = ({job, scene, lf, dur, dz, hold}) => {
  const f = useF(job, dz);
  const p = job.style.palette;
  const af = lf * job.style.speed;
  const {fps} = useVideoConfig();
  const from = scene.from ?? 0;
  const v = from + countUp(af, 8, 68, scene.value - from);
  const pop = spr(af, fps, 8);
  return (
    <Wrap lf={lf} dur={dur} hold={hold} speed={job.style.speed}>
      <div style={{fontSize: f(50), fontWeight: 800, color: p.muted, marginBottom: f(16), textAlign: 'center'}}>{scene.label}</div>
      <div
        style={{
          fontSize: f(190),
          fontWeight: 900,
          letterSpacing: -f(6),
          lineHeight: 1.05,
          color: p.accent,
          textShadow: `0 0 ${f(70)}px ${hexA(p.accent, 0.4)}`,
          fontVariantNumeric: 'tabular-nums',
          transform: `scale(${0.75 + 0.25 * pop})`,
          whiteSpace: 'nowrap',
        }}
      >
        {formatNumber(v, scene.decimals ?? 0)}
        <span style={{fontSize: f(80), marginLeft: f(10), color: p.text}}>{scene.unit}</span>
      </div>
      {scene.caption?.length ? (
        <div style={{marginTop: f(50)}}>
          <KineticLines lines={scene.caption} highlight={scene.highlight} af={af} size={f(56)} weight={800} palette={p} start={40} />
        </div>
      ) : null}
    </Wrap>
  );
};

// ---------------------------------------------------------------- horizontal bars (composition / breakdown)
export const BarsView: React.FC<SceneProps & {scene: BarsScene}> = ({job, scene, lf, dur, dz, hold}) => {
  const f = useF(job, dz);
  const p = job.style.palette;
  const af = lf * job.style.speed;
  const {fps} = useVideoConfig();
  const max = Math.max(1, ...scene.items.map((i) => i.value));
  const trackW = 952 - f(240) - f(210); // label column + room for the value after the longest bar
  return (
    <Wrap lf={lf} dur={dur} hold={hold} speed={job.style.speed}>
      <div style={{fontSize: f(64), fontWeight: 900, textAlign: 'center', marginBottom: f(20)}}>{scene.title}</div>
      {scene.total ? (
        <div style={{fontSize: f(44), fontWeight: 800, color: p.muted, marginBottom: f(40)}}>
          {scene.total.label}{' '}
          <span style={{color: p.accent, fontSize: f(70), fontWeight: 900, fontVariantNumeric: 'tabular-nums'}}>
            {fmtVal(Math.round(countUp(af, 6, 60, scene.total.value)), scene.unit, scene.decimals)}
          </span>
        </div>
      ) : null}
      <div style={{width: 952, display: 'flex', flexDirection: 'column', gap: f(26)}}>
        {scene.items.map((it, i) => {
          const at = 10 + i * STAGGER;
          const s = Math.max(0, spr(af, fps, at));
          const w = (it.value / max) * trackW * s;
          const color = it.highlight ? p.accent : p.primary;
          return (
            <div key={i} style={{display: 'flex', alignItems: 'center', gap: f(20), opacity: Math.min(1, s * 1.5)}}>
              <div style={{width: f(220), textAlign: 'right', fontSize: f(38), fontWeight: 800, lineHeight: 1.15}}>
                {it.group ? <div style={{fontSize: f(26), color: p.muted, fontWeight: 700}}>{it.group}</div> : null}
                {it.label}
              </div>
              <div style={{position: 'relative', flex: 1, height: f(58)}}>
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    height: '100%',
                    width: w,
                    borderRadius: f(14),
                    background: `linear-gradient(90deg, ${hexA(color, 0.7)}, ${color})`,
                    boxShadow: it.highlight ? `0 0 ${f(28)}px ${hexA(color, 0.5)}` : 'none',
                  }}
                />
                <span style={{position: 'absolute', left: w + 14, top: 0, lineHeight: `${f(58)}px`, fontSize: f(36), fontWeight: 900, whiteSpace: 'nowrap'}}>
                  {fmtVal(Math.round(countUp(af, at, at + 45, it.value) * 10 ** (scene.decimals ?? 0)) / 10 ** (scene.decimals ?? 0), scene.unit, scene.decimals)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </Wrap>
  );
};

// ---------------------------------------------------------------- summary
export const SummaryView: React.FC<SceneProps & {scene: SummaryScene}> = ({job, scene, lf, dur, dz, hold}) => {
  const f = useF(job, dz);
  const p = job.style.palette;
  const af = lf * job.style.speed;
  const {fps} = useVideoConfig();
  const call = spr(af, fps, 30);
  return (
    <Wrap lf={lf} dur={dur} hold={hold ?? true} speed={job.style.speed}>
      <KineticLines lines={scene.lines} highlight={scene.highlight} af={af} size={f(80)} palette={p} />
      {scene.callout ? (
        <div
          style={{
            marginTop: f(60),
            width: 952,
            boxSizing: 'border-box',
            padding: `${f(36)}px ${f(40)}px`,
            borderRadius: f(28),
            border: `3px solid ${p.accent}`,
            background: hexA(p.surface, 0.85),
            boxShadow: `0 0 ${f(40)}px ${hexA(p.accent, 0.3)}`,
            textAlign: 'center',
            fontSize: f(46),
            fontWeight: 800,
            lineHeight: 1.35,
            whiteSpace: 'pre-line',
            transform: `scale(${Math.max(0, call)})`,
            opacity: Math.min(1, Math.max(0, call)),
          }}
        >
          {scene.callout}
        </div>
      ) : null}
    </Wrap>
  );
};

// ---------------------------------------------------------------- end source card (auto from job.source)
export const SourceCardView: React.FC<SceneProps & {scene: SourceCardScene}> = ({job, scene, lf, dur, dz, hold}) => {
  const f = useF(job, dz);
  const p = job.style.palette;
  const s = job.source;
  const rows: Array<[string, React.ReactNode]> = [
    ['발표기관', s.org + (s.channel ? ` (${s.channel})` : '')],
    ['발표일', `${fmtDate(s.publishedAt)}${s.publishedTime ? ` ${s.publishedTime}` : ''}`],
    ['원문', <span key="u" style={{wordBreak: 'break-all'}}>{s.url}</span>],
    ...(s.references ?? []).map((r, i): [string, React.ReactNode] => [
      r.label,
      <span key={`r${i}`} style={{wordBreak: 'break-all'}}>
        {r.publishedAt ? `${fmtDate(r.publishedAt)} · ` : ''}
        {r.url}
      </span>,
    ]),
    ['이용조건', s.license ?? '미기재'],
    ['검증 상태', isDraft(job) ? '공개 승인 전 (검증 원장 HOLD 항목 있음)' : '검증 원장 승인 완료'],
  ];
  return (
    <Wrap lf={lf} dur={dur} hold={hold ?? true} speed={job.style.speed}>
      <div style={{alignSelf: 'stretch', fontSize: f(58), fontWeight: 900, marginBottom: f(30)}}>{scene.title ?? '출처'}</div>
      <div style={{alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: f(18)}}>
        {rows.map(([k, v], i) => (
          <div key={i} style={{display: 'flex', gap: f(20), paddingBottom: f(14), borderBottom: `1px solid ${hexA(p.muted, 0.3)}`}}>
            <div style={{width: f(190), flexShrink: 0, fontSize: f(30), fontWeight: 800, color: p.primary}}>{k}</div>
            <div style={{flex: 1, fontSize: f(k === '원문' || i > 2 ? 26 : 32), fontWeight: 600, lineHeight: 1.4, color: p.text}}>{v}</div>
          </div>
        ))}
      </div>
      {job.disclaimer ? <div style={{alignSelf: 'stretch', marginTop: f(26), fontSize: f(30), fontWeight: 700, color: p.accent, lineHeight: 1.4}}>{job.disclaimer}</div> : null}
      <div style={{alignSelf: 'stretch', marginTop: f(18), fontSize: f(24), color: p.muted}}>공식 발표 수치와 자체 제작 그래픽 · 외부 언론사 사진·영상 미사용</div>
    </Wrap>
  );
};
void shortUrl;

export const SceneView: React.FC<SceneProps & {scene: Scene}> = (props) => {
  switch (props.scene.type) {
    case 'source_card':
      return <SourceCardView {...props} scene={props.scene} />;
    case 'hook':
      return <HookView {...props} />;
    case 'kinetic':
      return <KineticView {...props} scene={props.scene} />;
    case 'compare_bars':
      return <CompareBarsView {...props} scene={props.scene} />;
    case 'counter':
      return <CounterView {...props} scene={props.scene} />;
    case 'bars':
      return <BarsView {...props} scene={props.scene} />;
    case 'summary':
      return <SummaryView {...props} scene={props.scene} />;
  }
};
