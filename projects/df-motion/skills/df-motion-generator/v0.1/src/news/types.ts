// DF NEWS MOTION — one job JSON drives the 30s video, the card-news PNGs and the thumbnails.

export type Palette = {
  background: string;
  surface: string;
  primary: string;
  accent: string;
  before: string; // "before" / comparison bars
  text: string;
  muted: string;
  warning: string; // draft watermark / negative deltas
};

export type HookScene = {type: 'hook'; durationSec?: number};
export type KineticScene = {type: 'kinetic'; durationSec: number; kicker?: string; lines: string[]; highlight?: string[]};
export type CompareItem = {label: string; before: number; after: number; note?: string};
export type CompareBarsScene = {
  type: 'compare_bars';
  durationSec: number;
  title: string;
  unit: string;
  beforeLabel?: string;
  afterLabel?: string;
  decimals?: number;
  deltaUnit?: string; // e.g. '%p' when unit is '%'
  better?: 'up' | 'down'; // which direction is good (colors the delta); default 'down'
  items: CompareItem[];
};
export type CounterScene = {
  type: 'counter';
  durationSec: number;
  label: string;
  from?: number;
  value: number;
  unit: string;
  decimals?: number;
  caption?: string[];
  highlight?: string[];
};
export type BarItem = {label: string; value: number; group?: string; highlight?: boolean};
export type BarsScene = {type: 'bars'; durationSec: number; title: string; unit: string; decimals?: number; items: BarItem[]; total?: {label: string; value: number}};
export type SummaryScene = {type: 'summary'; durationSec: number; lines: string[]; highlight?: string[]; callout?: string};
export type Scene = HookScene | KineticScene | CompareBarsScene | CounterScene | BarsScene | SummaryScene;

export type NewsJob = {
  job_id: string;
  video_id: string;
  version: string;
  format: {width: number; height: number; fps: number; durationSec: number};
  hook: {title: string; subtitle?: string; kicker?: string; durationSec: number; highlight?: string[]};
  source: {
    sourceId: string;
    org: string;
    channel?: string;
    publishedAt: string; // YYYY-MM-DD
    url: string;
    license?: string;
    badge?: string; // top-left label, default `${org} 발표`
  };
  verification: {status: 'VERIFIED' | 'UNVERIFIED'; note?: string; checkedAt?: string};
  style: {palette: Palette; fontScale: number; titleSize: number; speed: number};
  scenes: Scene[];
  card: {width: number; height: number; scenes: number[]};
  thumbnails: Array<{id: string; layout: 'number' | 'compare'; title: string; bigText: string; sub?: string}>;
};

export const isDraft = (job: NewsJob) => job.verification.status !== 'VERIFIED';
export const fmtDate = (d: string) => d.replace(/-/g, '.');

/** Seconds per scene, hook first. The last scene absorbs any rounding so the total equals format.durationSec. */
export const sceneFrames = (job: NewsJob): number[] => {
  const fps = job.format.fps;
  const total = Math.round(job.format.durationSec * fps);
  const frames = job.scenes.map((s) => Math.round((s.type === 'hook' ? job.hook.durationSec : s.durationSec ?? 3) * fps));
  const sum = frames.reduce((a, b) => a + b, 0);
  frames[frames.length - 1] += total - sum;
  return frames;
};
