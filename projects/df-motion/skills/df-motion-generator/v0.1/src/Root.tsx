import React from 'react';
import {Composition} from 'remotion';
import {DEFAULT_DURATION, RawInput, Template} from './types';
import {ensureFonts} from './lib/fonts';
import {normalize} from './lib/normalize';
import {MetricCounter} from './compositions/MetricCounter';
import {KineticTypography} from './compositions/KineticTypography';

ensureFonts();

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;

// Spec R01 §3.1 defaultProps, so `remotion studio` / a props-less render shows the reference samples.
const SPEC_DEFAULTS: RawInput = {
  metricCounter: {
    badgeText: 'PERFORMANCE REPORT',
    title: '월간 성과 지표 달성률',
    targetNumber: 245,
    unit: '%',
    chartData: [
      {label: 'Q1', value: 110, isHighlight: false},
      {label: 'Q2', value: 165, isHighlight: false},
      {label: 'Q3', value: 245, isHighlight: true},
    ],
    summaryText: '목표 대비 145% 초과 달성 완료',
  },
  kineticTypography: {
    hookText: '자동화 파이프라인으로 압도적 생산성을 확보하세요',
    highlightWords: ['자동화', '생산성'],
    steps: [
      {stepNumber: '01', title: '데이터 수집', description: '로컬 Whisper 모델을 통한 음성 파싱'},
      {stepNumber: '02', title: '모션 렌더링', description: 'Remotion 엔진 기반 타임스탬프 동기화'},
      {stepNumber: '03', title: 'FFmpeg 병합', description: '무재인코딩 기반 고속 파이프라인 완성'},
    ],
    ctaText: '지금 바로 DF MOTION LAB을 시작하세요',
  },
};

const make = (forced?: Template): React.FC<Record<string, unknown>> => {
  const C: React.FC<Record<string, unknown>> = (raw) => {
    const p = normalize(raw as RawInput, forced);
    return p.template === 'kinetic_typography' ? <KineticTypography {...p} /> : <MetricCounter {...p} />;
  };
  return C;
};

const meta =
  (forced?: Template) =>
  ({props}: {props: Record<string, unknown>}) => {
    const p = normalize(props as RawInput, forced);
    return {durationInFrames: Math.round((p.durationSec ?? DEFAULT_DURATION[p.template]) * FPS)};
  };

const common = {width: WIDTH, height: HEIGHT, fps: FPS, defaultProps: SPEC_DEFAULTS as Record<string, unknown>};

export const Root: React.FC = () => (
  <>
    {/* Spec R01 ids: npx remotion render src/index.ts MetricCounter out/x.mp4 --props=config.json */}
    <Composition id="MetricCounter" component={make('metric_counter')} durationInFrames={300} calculateMetadata={meta('metric_counter')} {...common} />
    <Composition id="KineticTypography" component={make('kinetic_typography')} durationInFrames={360} calculateMetadata={meta('kinetic_typography')} {...common} />
    {/* Generic id: template chosen by props.template (scripts/build.mjs uses this) */}
    <Composition id="DFMotion" component={make()} durationInFrames={300} calculateMetadata={meta()} {...common} />
  </>
);
