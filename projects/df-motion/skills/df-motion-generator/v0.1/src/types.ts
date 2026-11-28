export type Metric = {
  label: string;
  value: number;
  prefix?: string;
  unit?: string;
  decimals?: number;
  highlight?: boolean;
};

export type Card = {step?: string; title: string; body?: string};

export type Brand = {
  primary: string;
  accent?: string;
  background?: string;
  text?: string;
  name?: string;
};

export type MotionInput = {
  template: 'metric_counter' | 'kinetic_typography';
  durationSec?: number;
  title: string;
  subtitle?: string;
  keywords?: string[];
  metrics?: Metric[];
  sentences?: string[];
  cards?: Card[];
  callout?: string;
  footnote?: string;
  brand: Brand;
};

export const DEFAULT_DURATION: Record<MotionInput['template'], number> = {
  metric_counter: 10,
  kinetic_typography: 12,
};
