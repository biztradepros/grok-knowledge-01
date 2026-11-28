import React from 'react';
import {AbsoluteFill} from 'remotion';
import {hexA} from '../lib/motion';
import {fmtDate, isDraft, NewsJob, shortUrl} from './types';

/** Persistent frame furniture shared by video, card news and thumbnails. */

export const Background: React.FC<{job: NewsJob; drift?: number}> = ({job, drift = 0}) => {
  const p = job.style.palette;
  return (
    <>
      <AbsoluteFill style={{backgroundColor: p.background}} />
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${25 + drift * 30}% 18%, ${hexA(p.primary, 0.22)} 0%, transparent 50%),
                       radial-gradient(circle at ${85 - drift * 25}% 88%, ${hexA(p.accent, 0.14)} 0%, transparent 45%)`,
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(${hexA(p.muted, 0.18)} 1.5px, transparent 1.5px)`,
          backgroundSize: '36px 36px',
        }}
      />
    </>
  );
};

/** Top: org badge + publish date. Always visible (출처·발표일 표시 requirement). */
export const TopBar: React.FC<{job: NewsJob; dz: number}> = ({job, dz}) => {
  const p = job.style.palette;
  return (
    <div
      style={{
        position: 'absolute',
        top: 96 * dz,
        left: 64,
        right: 64,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        fontSize: 34 * dz,
        fontWeight: 700,
      }}
    >
      <span
        style={{
          padding: `${10 * dz}px ${26 * dz}px`,
          borderRadius: 999,
          background: hexA(p.primary, 0.16),
          border: `2px solid ${hexA(p.primary, 0.7)}`,
          color: p.primary,
        }}
      >
        {job.source.badge ?? `${job.source.org} 발표`}
      </span>
      <span style={{color: p.muted}}>{fmtDate(job.source.publishedAt)}</span>
    </div>
  );
};

/** Bottom: full source line. */
export const SourceFooter: React.FC<{job: NewsJob; dz: number}> = ({job, dz}) => {
  const p = job.style.palette;
  const s = job.source;
  const parts = [`출처: ${s.org}${s.channel ? ` (${s.channel})` : ''}`, `발표일 ${fmtDate(s.publishedAt)}${s.publishedTime ? ` ${s.publishedTime}` : ''}`, s.license].filter(Boolean);
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 70 * dz,
        left: 64,
        right: 64,
        textAlign: 'center',
        fontSize: 27 * dz,
        lineHeight: 1.45,
        color: p.muted,
      }}
    >
      {parts.join(' · ')}
      <div style={{fontSize: 22 * dz, opacity: 0.8}}>
        {s.footerUrl ? `${shortUrl(s.url)} · ` : ''}
        {s.sourceId}
      </div>
    </div>
  );
};

/** Segment progress bar (one segment per scene). */
export const Progress: React.FC<{job: NewsJob; frames: number[]; frame: number}> = ({job, frames, frame}) => {
  const p = job.style.palette;
  let start = 0;
  return (
    <div style={{position: 'absolute', top: 44, left: 64, right: 64, display: 'flex', gap: 8}}>
      {frames.map((f, i) => {
        const fill = Math.max(0, Math.min(1, (frame - start) / f));
        start += f;
        return (
          <div key={i} style={{flex: f, height: 8, borderRadius: 4, background: hexA(p.muted, 0.25), overflow: 'hidden'}}>
            <div style={{width: `${fill * 100}%`, height: '100%', background: p.primary}} />
          </div>
        );
      })}
    </div>
  );
};

/** "검증 전 시안" watermark — shown whenever verification.status !== VERIFIED. */
export const DraftWatermark: React.FC<{job: NewsJob; dz: number}> = ({job, dz}) => {
  if (!isDraft(job)) return null;
  const p = job.style.palette;
  return (
    <>
      <AbsoluteFill style={{pointerEvents: 'none', justifyContent: 'center', alignItems: 'center', overflow: 'hidden'}}>
        {[-1, 0, 1].map((r) => (
          <div
            key={r}
            style={{
              position: 'absolute',
              top: `${50 + r * 30}%`,
              transform: 'translateY(-50%) rotate(-28deg)',
              fontSize: 150 * dz,
              fontWeight: 900,
              letterSpacing: 8,
              whiteSpace: 'nowrap',
              color: hexA(p.warning, 0.1),
            }}
          >
            검증 전 시안 · DRAFT
          </div>
        ))}
      </AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          top: 170 * dz,
          right: 64,
          padding: `${6 * dz}px ${18 * dz}px`,
          borderRadius: 10,
          background: hexA(p.warning, 0.9),
          color: '#FFFFFF',
          fontSize: 26 * dz,
          fontWeight: 800,
        }}
      >
        검증 전 시안
      </div>
    </>
  );
};
