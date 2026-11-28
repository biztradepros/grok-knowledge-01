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
export type CompareItem = {label: string; before: number; after: number; note?: string; hold?: boolean};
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
/** End card listing the official source(s), auto-filled from job.source (+ references). */
export type SourceCardScene = {type: 'source_card'; durationSec: number; title?: string};
export type Scene = HookScene | KineticScene | CompareBarsScene | CounterScene | BarsScene | SummaryScene | SourceCardScene;

export type NewsJob = {
  job_id: string;
  video_id: string;
  version: string;
  format: {width: number; height: number; fps: number; durationSec: number};
  hook: {title: string; subtitle?: string; kicker?: string; durationSec: number; highlight?: string[]; sticker?: string};
  source: {
    sourceId: string;
    org: string;
    channel?: string;
    publishedAt: string; // YYYY-MM-DD
    url: string;
    license?: string;
    badge?: string; // top-left label, default `${org} 발표`
    publishedTime?: string; // e.g. "14:00 KST"
    /** additional official documents (e.g. comparison release, portfolio page) shown on the end card + description */
    references?: Array<{label: string; url: string; publishedAt?: string}>;
    /** show the short source URL in the bottom footer (R4+) */
    footerUrl?: boolean;
  };
  /** YouTube description/tag inputs; the description itself is generated from source data. */
  publish?: {tags?: string[]; summary?: string};
  verification: {status: 'VERIFIED' | 'UNVERIFIED'; note?: string; checkedAt?: string};
  style: {palette: Palette; fontScale: number; titleSize: number; speed: number; preset?: Preset};
  /** Small on-screen qualifier, e.g. "보건복지부 제시 사례 기준 · 개인별 부담은 다를 수 있음" */
  disclaimer?: string;
  /** Optional voice-over. Without `audio` nothing is played; segments still drive captions. */
  narration?: Narration;
  /** Burned-in subtitles synced to narration segments (or to wordTimings when provided). */
  captions?: {enabled: boolean};
  scenes: Scene[];
  card: {width: number; height: number; scenes: number[]};
  thumbnails: Array<{id: string; layout: 'number' | 'compare'; title: string; bigText: string; sub?: string}>;
};

export type Preset = 'default' | 'broadcast' | 'savings' | 'shorts';

export type Narration = {
  enabled: boolean;
  /** public/-relative audio file (recorded voice or an approved TTS output). Never fetched from the network. */
  audio?: {src: string; volume?: number};
  /** One text segment per scene index; captions split each into <=14-char lines timed across the scene. */
  segments: Array<{scene: number; text: string}>;
  /** Optional precise timings (e.g. local faster-whisper output), seconds from video start. Overrides segment timing. */
  wordTimings?: Array<{start: number; end: number; text: string}>;
  tts?: {engine: 'none' | 'file' | 'local'; approvedPaidApi?: false};
};

/**
 * Watermark decision. `release` is injected ONLY by scripts/news.mjs after the verification gate
 * (ledger + evidence + per-number coverage) passes. verification.status alone never removes it.
 */
export const isDraft = (job: NewsJob & {release?: {approved: boolean}}) => !(job.release && job.release.approved === true);
export const fmtDate = (d: string) => d.replace(/-/g, '.');
/** "https://www.korea.kr/...?newsId=156791229" -> "korea.kr · newsId=156791229" */
export const shortUrl = (u: string) => {
  try {
    const url = new URL(u);
    const host = url.hostname.replace(/^(www|m)\./, '');
    const key = ['newsId', 'pstId', 'id', 'list_no'].find((k) => url.searchParams.get(k));
    return key ? `${host} · ${key}=${url.searchParams.get(key)}` : `${host}${url.pathname.length > 1 ? url.pathname : ''}`;
  } catch {
    return u;
  }
};

/** Seconds per scene, hook first. The last scene absorbs any rounding so the total equals format.durationSec. */
export const sceneFrames = (job: NewsJob): number[] => {
  const fps = job.format.fps;
  const total = Math.round(job.format.durationSec * fps);
  const frames = job.scenes.map((s) => Math.round((s.type === 'hook' ? job.hook.durationSec : s.durationSec ?? 3) * fps));
  const sum = frames.reduce((a, b) => a + b, 0);
  frames[frames.length - 1] += total - sum;
  return frames;
};
