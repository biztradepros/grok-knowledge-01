import React from 'react';
import {AbsoluteFill} from 'remotion';
import {FONT_FAMILY, wrapKorean} from '../lib/fonts';
import {hexA} from '../lib/motion';
import {DraftWatermark} from '../news/chrome';
import {fmtDate, NewsJob, shortUrl} from '../news/types';

/**
 * DF MOTION LITE — Canva-style static card. Rendered as layers so FFmpeg can animate only the hero:
 *   base = everything except the hero text (incl. watermark), hero = hero text only on transparent 1000x440.
 * HERO_BOX must match scripts/lite.mjs.
 */
export const HERO_BOX = {x: 40, y: 760, w: 1000, h: 440};

export type LiteCardData = {kicker?: string; title: string; hero?: {text: string; label?: string; color?: string}; body?: string[]; hold?: boolean};
export type LiteJob = {
  job_id: string;
  video_id: string;
  version: string;
  source: NewsJob['source'];
  verification: NewsJob['verification'];
  disclaimer?: string;
  style: {
    palette: NewsJob['style']['palette'];
    fontScale: number;
    titleSize: number;
    heroSize: number;
    motion: {hero: 'pop' | 'fade' | 'slide' | 'highlight'; transition: 'slide' | 'fade' | 'cut'; speed: number};
  };
  durationSec: number;
  cards: LiteCardData[];
  release?: {approved: boolean};
};

const asNews = (j: LiteJob) => j as unknown as NewsJob;

export const LiteBase: React.FC<{job: LiteJob; index: number}> = ({job, index}) => {
  const p = job.style.palette;
  const c = job.cards[index];
  const k = job.style.fontScale;
  const s = job.source;
  const titleLines = wrapKorean(c.title, Math.max(5, Math.floor(880 / (job.style.titleSize * k))));
  return (
    <AbsoluteFill style={{fontFamily: FONT_FAMILY, backgroundColor: p.background, color: p.text, overflow: 'hidden'}}>
      {/* static decoration */}
      <div style={{position: 'absolute', width: 900, height: 900, borderRadius: '50%', right: -420, top: -380, background: hexA(p.primary, 0.16)}} />
      <div style={{position: 'absolute', width: 640, height: 640, borderRadius: '50%', left: -300, bottom: -260, background: hexA(p.accent, 0.14)}} />
      <div style={{position: 'absolute', left: 40, right: 40, top: 110, bottom: 110, borderRadius: 48, background: p.surface, boxShadow: `0 30px 80px ${hexA('#000000', 0.12)}`}} />
      <div style={{position: 'absolute', top: 170, left: 100, right: 100, display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
        <span style={{padding: '12px 28px', borderRadius: 999, background: p.primary, color: '#FFFFFF', fontSize: 34 * k, fontWeight: 800}}>{c.kicker ?? s.org}</span>
        <span style={{fontSize: 32, fontWeight: 800, color: p.muted}}>
          {index + 1} / {job.cards.length}
        </span>
      </div>
      <div style={{position: 'absolute', top: 300, left: 100, right: 100}}>
        {titleLines.map((l, i) => (
          <div key={i} style={{fontSize: job.style.titleSize * k, fontWeight: 900, lineHeight: 1.18, letterSpacing: -2}}>
            {l}
          </div>
        ))}
      </div>
      {c.hero?.label ? (
        <div style={{position: 'absolute', top: HERO_BOX.y - 70, left: 0, right: 0, textAlign: 'center', fontSize: 44 * k, fontWeight: 800, color: p.muted}}>{c.hero.label}</div>
      ) : null}
      {c.hold ? (
        <div style={{position: 'absolute', top: HERO_BOX.y + HERO_BOX.h + 6, left: 0, right: 0, textAlign: 'center'}}>
          <span style={{padding: '6px 18px', borderRadius: 10, border: `3px solid ${p.warning}`, color: p.warning, fontSize: 28, fontWeight: 800}}>원문 대조 전 · HOLD</span>
        </div>
      ) : null}
      <div style={{position: 'absolute', top: 1290, left: 100, right: 100, display: 'flex', flexDirection: 'column', gap: 18}}>
        {(c.body ?? []).map((l, i) => (
          <div key={i} style={{fontSize: 46 * k, fontWeight: 700, lineHeight: 1.35, display: 'flex', gap: 18}}>
            <span style={{color: p.primary}}>●</span>
            <span>{l}</span>
          </div>
        ))}
      </div>
      <div style={{position: 'absolute', bottom: 150, left: 100, right: 100, fontSize: 26, lineHeight: 1.45, color: p.muted}}>
        {job.disclaimer ? <div style={{color: p.text, fontWeight: 700}}>{job.disclaimer}</div> : null}
        출처: {s.org}
        {s.channel ? ` (${s.channel})` : ''} · 발표일 {fmtDate(s.publishedAt)}
        {s.publishedTime ? ` ${s.publishedTime}` : ''}
        {s.license ? ` · ${s.license}` : ''}
        <div>
          {shortUrl(s.url)} · {s.sourceId}
        </div>
      </div>
      <DraftWatermark job={asNews(job)} dz={1} />
    </AbsoluteFill>
  );
};

export const LiteHero: React.FC<{job: LiteJob; index: number}> = ({job, index}) => {
  const c = job.cards[index];
  const p = job.style.palette;
  if (!c.hero) return null;
  return (
    <AbsoluteFill style={{fontFamily: FONT_FAMILY, justifyContent: 'center', alignItems: 'center'}}>
      <div
        style={{
          fontSize: job.style.heroSize * job.style.fontScale,
          fontWeight: 900,
          letterSpacing: -6,
          lineHeight: 1,
          whiteSpace: 'nowrap',
          color: c.hero.color ?? p.primary,
        }}
      >
        {c.hero.text}
      </div>
    </AbsoluteFill>
  );
};
