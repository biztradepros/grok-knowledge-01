import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONT_FAMILY, wrapKorean} from '../lib/fonts';
import {hexA} from '../lib/motion';
import {Background, DraftWatermark, Progress, SourceFooter, TopBar} from './chrome';
import {CompareBarsView, KineticLines, SceneView} from './scenes';
import {NewsJob, sceneFrames} from './types';
import {isStyled, StyledCard, StyledVideo} from './styled';

const Stage: React.FC<{top: number; bottom: number; children: React.ReactNode}> = ({top, bottom, children}) => (
  <div style={{position: 'absolute', left: 0, right: 0, top, bottom}}>{children}</div>
);

/** 30s 9:16 news video: hook (replaceable title) → data scenes → summary, source/date always on screen. */
export const NewsVideo: React.FC<{job: NewsJob}> = ({job}) => (isStyled(job) ? <StyledVideo job={job} /> : <NewsVideoR1 job={job} />);

const NewsVideoR1: React.FC<{job: NewsJob}> = ({job}) => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  const frames = sceneFrames(job);
  let start = 0;
  let idx = 0;
  while (idx < frames.length - 1 && frame >= start + frames[idx]) start += frames[idx++];
  const scene = job.scenes[idx];
  return (
    <AbsoluteFill style={{fontFamily: FONT_FAMILY, color: job.style.palette.text, overflow: 'hidden'}}>
      <Background job={job} drift={interpolate(frame, [0, durationInFrames], [0, 1])} />
      <Progress job={job} frames={frames} frame={frame} />
      <TopBar job={job} dz={1} />
      <Stage top={230} bottom={230}>
        <SceneView key={idx} job={job} scene={scene} lf={frame - start} dur={frames[idx]} dz={1} hold={idx === frames.length - 1} />
      </Stage>
      <SourceFooter job={job} dz={1} />
      <DraftWatermark job={job} dz={1} />
    </AbsoluteFill>
  );
};

/** Card news page = one scene at its settled frame, same JSON, 4:5 by default. */
export const NewsCard: React.FC<{job: NewsJob; index: number}> = ({job, index}) =>
  isStyled(job) ? <StyledCard job={job} index={index} /> : <NewsCardR1 job={job} index={index} />;

const NewsCardR1: React.FC<{job: NewsJob; index: number}> = ({job, index}) => {
  const frames = sceneFrames(job);
  const si = job.card.scenes[index] ?? 0;
  const dz = 0.8;
  const settled = Math.max(0, frames[si] - 14);
  return (
    <AbsoluteFill style={{fontFamily: FONT_FAMILY, color: job.style.palette.text, overflow: 'hidden'}}>
      <Background job={job} drift={index / Math.max(1, job.card.scenes.length)} />
      <TopBar job={job} dz={dz} />
      <Stage top={150} bottom={150}>
        <SceneView job={job} scene={job.scenes[si]} lf={settled + 400} dur={frames[si] + 1000} dz={dz} hold />
      </Stage>
      <div
        style={{
          position: 'absolute',
          top: 44,
          right: 64,
          fontSize: 26,
          fontWeight: 800,
          color: job.style.palette.muted,
        }}
      >
        {index + 1} / {job.card.scenes.length}
      </div>
      <SourceFooter job={job} dz={dz} />
      <DraftWatermark job={job} dz={dz} />
    </AbsoluteFill>
  );
};

/** Thumbnail candidates (9:16 shorts cover). layout 'number' = giant figure, 'compare' = settled compare chart. */
export const NewsThumb: React.FC<{job: NewsJob; index: number}> = ({job, index}) => {
  const t = job.thumbnails[index];
  const p = job.style.palette;
  const compareIdx = job.scenes.findIndex((s) => s.type === 'compare_bars');
  return (
    <AbsoluteFill style={{fontFamily: FONT_FAMILY, color: p.text, overflow: 'hidden'}}>
      <Background job={job} drift={0.3 + index * 0.4} />
      <TopBar job={job} dz={1} />
      <div style={{position: 'absolute', top: 260, left: 0, right: 0, display: 'flex', justifyContent: 'center'}}>
        <KineticLines lines={wrapKorean(t.title, 9)} highlight={job.hook.highlight} af={999} size={118} palette={p} />
      </div>
      {t.layout === 'number' || compareIdx < 0 ? (
        <div style={{position: 'absolute', top: 900, left: 0, right: 0, textAlign: 'center'}}>
          <div
            style={{
              fontSize: 240,
              fontWeight: 900,
              letterSpacing: -10,
              color: p.accent,
              textShadow: `0 0 90px ${hexA(p.accent, 0.5)}`,
              whiteSpace: 'nowrap',
            }}
          >
            {t.bigText}
          </div>
          {t.sub ? <div style={{fontSize: 56, fontWeight: 800, color: p.text, marginTop: 20}}>{t.sub}</div> : null}
        </div>
      ) : (
        <div style={{position: 'absolute', top: 720, left: 0, right: 0, bottom: 260}}>
          <div style={{position: 'absolute', inset: 0}}>
            {/* reuse the real compare scene, settled */}
            <CompareBarsView job={{...job, style: {...job.style, fontScale: job.style.fontScale * 0.92}}} scene={job.scenes[compareIdx] as never} lf={600} dur={2000} dz={1} hold />
          </div>
          {t.sub ? (
            <div style={{position: 'absolute', top: -70, left: 0, right: 0, textAlign: 'center', fontSize: 60, fontWeight: 900, color: p.accent}}>
              {t.bigText}
            </div>
          ) : null}
        </div>
      )}
      <SourceFooter job={job} dz={1} />
      <DraftWatermark job={job} dz={1} />
    </AbsoluteFill>
  );
};
