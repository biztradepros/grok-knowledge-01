import React from 'react';
import {AbsoluteFill, Composition} from 'remotion';
import {DEFAULT_DURATION, MotionInput} from './types';
import {ensureFonts} from './lib/fonts';
import {MetricCounter} from './templates/MetricCounter';
import {KineticTypography} from './templates/KineticTypography';

ensureFonts();

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;

const defaultProps: MotionInput = {
  template: 'metric_counter',
  title: '제휴 수익\n한 달 만에 3배',
  subtitle: '데이터로 보는 성장 곡선',
  keywords: ['3배'],
  metrics: [
    {label: '1월', value: 1200000, unit: '원'},
    {label: '2월', value: 2400000, unit: '원'},
    {label: '3월', value: 3600000, unit: '원', highlight: true},
  ],
  callout: '핵심은 채널 집중',
  brand: {primary: '#3B82F6', accent: '#F59E0B', background: '#0B1020', text: '#FFFFFF'},
};

const Main: React.FC<MotionInput> = (props) => {
  if (props.template === 'kinetic_typography') return <KineticTypography {...props} />;
  if (props.template === 'metric_counter') return <MetricCounter {...props} />;
  return <AbsoluteFill style={{backgroundColor: 'red'}} />;
};

export const Root: React.FC = () => (
  <Composition
    id="DFMotion"
    component={Main as unknown as React.FC<Record<string, unknown>>}
    width={WIDTH}
    height={HEIGHT}
    fps={FPS}
    durationInFrames={DEFAULT_DURATION.metric_counter * FPS}
    defaultProps={defaultProps as unknown as Record<string, unknown>}
    calculateMetadata={({props}) => {
      const p = props as unknown as MotionInput;
      const sec = p.durationSec ?? DEFAULT_DURATION[p.template] ?? 10;
      return {durationInFrames: Math.round(sec * FPS)};
    }}
  />
);
