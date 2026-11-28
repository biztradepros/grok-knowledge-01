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

export type Template = 'metric_counter' | 'kinetic_typography';

/** Internal, normalized props every composition renders from. */
export type MotionInput = {
  template: Template;
  durationSec?: number;
  badge?: string;
  title: string;
  subtitle?: string;
  keywords?: string[];
  hero?: Metric;
  metrics?: Metric[];
  sentences?: string[];
  cards?: Card[];
  callout?: string;
  footnote?: string;
  brand: Brand;
};

/** DF_MOTION_TECH_SPEC_R01 §2.2 input shape (accepted as-is). */
export type SpecMetricCounter = {
  badgeText?: string;
  title: string;
  targetNumber: number;
  unit?: string;
  chartData: Array<{label: string; value: number; isHighlight?: boolean}>;
  summaryText?: string;
};
export type SpecKinetic = {
  hookText: string;
  highlightWords?: string[];
  steps: Array<{stepNumber: string; title: string; description: string}>;
  ctaText: string;
};
export type RawInput = Partial<MotionInput> & {
  metricCounter?: SpecMetricCounter;
  kineticTypography?: SpecKinetic;
};

export const DEFAULT_DURATION: Record<Template, number> = {
  metric_counter: 10,
  kinetic_typography: 12,
};

// Spec 3.3 / 3.4 palettes, used when the input carries no brand.
export const SPEC_BRAND: Record<Template, Required<Omit<Brand, 'name'>>> = {
  metric_counter: {primary: '#38BDF8', accent: '#10B981', background: '#0B0F19', text: '#F8FAFC'},
  kinetic_typography: {primary: '#0284C7', accent: '#FACC15', background: '#0F172A', text: '#F8FAFC'},
};
