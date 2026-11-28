#!/usr/bin/env node
// DF NEWS MOTION builder — one job JSON -> 30s 9:16 MP4 + card-news PNGs + 2 thumbnail PNGs + ffprobe report.
//
//   node scripts/news.mjs --job <job.json>                      # first render = the job's version (v1)
//   node scripts/news.mjs --job <job.json> --set hook.title="새 제목"           # one-field edit -> next vN
//   node scripts/news.mjs --job <job.json> --patch edits.json --set style.speed=1.3
//   options: --only video,cards,thumbs   --out-root <dir>   --force (allow overwriting an existing version dir)
//            --release  public (watermark-free) build; refused unless the approval-ledger gate passes
//            --ledger <path>  default: projects/df-motion/verification/approval_ledger.json
//
// The base job file is never modified. Each run writes out/<video_id>/<version>/input.json (the fully
// resolved JSON actually rendered), so every version is reproducible and v1 stays untouched.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import Ajv from 'ajv';
import {loadLedger, runGate, shownNumbers} from './lib/gate.mjs';
import crypto from 'node:crypto';
import {bundle} from '@remotion/bundler';
import {renderMedia, renderStill, selectComposition} from '@remotion/renderer';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------- args (repeatable --set / --patch) ----------
const argv = process.argv.slice(2);
const opt = {sets: [], patches: []};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  const next = () => argv[++i];
  if (a === '--job') opt.job = next();
  else if (a === '--set') opt.sets.push(next());
  else if (a === '--patch') opt.patches.push(next());
  else if (a === '--only') opt.only = next().split(',');
  else if (a === '--out-root') opt.outRoot = next();
  else if (a === '--force') opt.force = true;
  else if (a === '--release') opt.release = true;
  else if (a === '--ledger') opt.ledger = next();
  else {
    console.error(`unknown arg ${a}`);
    process.exit(2);
  }
}
if (!opt.job) {
  console.error('usage: node scripts/news.mjs --job <job.json> [--set path=value]... [--patch file.json]... [--only video,cards,thumbs] [--force]');
  process.exit(2);
}
const want = (k) => !opt.only || opt.only.includes(k);

// ---------- load + apply edits ----------
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
// Deep merge; arrays merge by index when the patch gives an array (null entries = keep).
const merge = (base, patch) => {
  if (Array.isArray(base) && Array.isArray(patch)) {
    const out = [...base];
    patch.forEach((v, i) => {
      if (v !== null) out[i] = isObj(v) && isObj(base[i]) ? merge(base[i], v) : v;
    });
    return out;
  }
  if (isObj(base) && isObj(patch)) {
    // "$replace": ["scenes", ...] swaps those keys wholesale (scene lists whose types change can't merge by index)
    const replace = new Set(patch.$replace ?? []);
    const out = {...base};
    for (const [k, v] of Object.entries(patch)) {
      if (k === '$replace') continue;
      out[k] = k in base && !replace.has(k) ? merge(base[k], v) : v;
    }
    return out;
  }
  return patch;
};
const setPath = (obj, dotted, raw) => {
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    value = raw;
  }
  const keys = dotted.split('.');
  let cur = obj;
  keys.slice(0, -1).forEach((k) => {
    if (!(k in cur)) throw new Error(`--set ${dotted}: no such path segment "${k}"`);
    cur = cur[k];
  });
  const last = keys[keys.length - 1];
  if (!(last in cur)) console.warn(`[news] --set ${dotted}: creating new field "${last}"`);
  cur[last] = value;
};

const jobPath = path.resolve(opt.job);
let job = JSON.parse(fs.readFileSync(jobPath, 'utf8'));
for (const p of opt.patches) job = merge(job, JSON.parse(fs.readFileSync(path.resolve(p), 'utf8')));
for (const s of opt.sets) {
  const eq = s.indexOf('=');
  setPath(job, s.slice(0, eq), s.slice(eq + 1));
}
const edited = opt.sets.length > 0 || opt.patches.length > 0;

// ---------- validate ----------
const ajv = new Ajv({allErrors: true, strict: false});
const validate = ajv.compile(JSON.parse(fs.readFileSync(path.join(ROOT, 'news.schema.json'), 'utf8')));
if (!validate(job)) {
  console.error('[news] job JSON failed schema validation:');
  for (const e of validate.errors) console.error(`  ${e.instancePath || '/'} ${e.message}`);
  process.exit(1);
}
const sceneSec = job.scenes.reduce((s, sc) => s + (sc.type === 'hook' ? job.hook.durationSec : sc.durationSec), 0);
if (Math.abs(sceneSec - job.format.durationSec) > 0.5)
  console.warn(`[news] scenes sum to ${sceneSec}s, format says ${job.format.durationSec}s: last scene absorbs the difference`);

// ---------- verification gate (status alone never removes the watermark) ----------
const ledgerPath = path.resolve(opt.ledger ?? path.join(ROOT, '../../../verification/approval_ledger.json'));
const gate = fs.existsSync(ledgerPath)
  ? runGate(job, loadLedger(ledgerPath), ledgerPath)
  : {status: 'HOLD', approved: false, reasons: [`승인 원장 없음: ${ledgerPath}`], uncovered: [], holdClaimsUsed: []};
console.log(`[news] verification gate: ${gate.status}${gate.reasons.length ? '\n  - ' + gate.reasons.join('\n  - ') : ''}`);
if (opt.release && !gate.approved) {
  console.error('[news] --release 거부: 게이트 HOLD. 워터마크 없는 공개본을 만들 수 없습니다. (워터마크 미리보기는 --release 없이 실행)');
  process.exit(3);
}

// ---------- versioning: edits never overwrite an existing version ----------
const outRoot = path.resolve(opt.outRoot ?? path.join(path.dirname(jobPath), '..', 'out'));
const videoDir = path.join(outRoot, job.video_id);
if (edited && !opt.sets.some((s) => s.startsWith('version='))) {
  const used = fs.existsSync(videoDir) ? fs.readdirSync(videoDir).filter((d) => /^v\d+$/.test(d)).map((d) => +d.slice(1)) : [];
  job.version = `v${Math.max(0, ...used) + 1}`;
}
const outDir = path.join(videoDir, opt.release ? `${job.version}_release` : job.version);
if (fs.existsSync(path.join(outDir, 'input.json')) && !opt.force) {
  console.error(`[news] ${outDir} already exists — refusing to overwrite (V1 원본 보존). Use --set/--patch for a new version, or --force.`);
  process.exit(1);
}
fs.mkdirSync(outDir, {recursive: true});
fs.writeFileSync(path.join(outDir, 'input.json'), JSON.stringify(job, null, 2) + '\n');
fs.writeFileSync(path.join(outDir, 'gate.json'), JSON.stringify({...gate, ledger: path.relative(outDir, ledgerPath)}, null, 2) + '\n');
// injected AFTER validation: the schema has no `release` field, so JSON/--set cannot fake it
if (opt.release && gate.approved) job.release = {approved: true, dataSha256: gate.dataSha256, sourceId: job.source.sourceId};
if (edited)
  fs.writeFileSync(
    path.join(outDir, 'edits.json'),
    JSON.stringify({base: path.relative(outDir, jobPath), sets: opt.sets, patches: opt.patches.map((p) => path.relative(outDir, path.resolve(p)))}, null, 2) + '\n',
  );

// ---------- render ----------
await import('./stage-fonts.mjs');
const chrome = [process.env.DF_CHROME, '/opt/pw-browsers/chromium_headless_shell', '/opt/pw-browsers/chromium'].find(
  (p) => p && fs.existsSync(p),
);
const tag = `${job.video_id}_${job.version}`;
const timings = {};
const t = async (k, fn) => {
  const t0 = Date.now();
  await fn();
  timings[k] = +((Date.now() - t0) / 1000).toFixed(1);
};

let serveUrl;
await t('bundle_sec', async () => {
  serveUrl = await bundle({entryPoint: path.join(ROOT, 'src/index.ts'), publicDir: path.join(ROOT, 'public')});
});
const base = {serveUrl, browserExecutable: chrome ?? null, chromiumOptions: {gl: 'swangle'}};
const files = {video: null, cards: [], thumbnails: []};

if (want('video')) {
  const inputProps = {job};
  const composition = await selectComposition({...base, id: 'DFNewsVideo', inputProps});
  files.video = path.join(outDir, `${tag}.mp4`);
  console.log(`[news] ${tag}: ${composition.width}x${composition.height} @${composition.fps}fps ${composition.durationInFrames}f`);
  await t('video_render_sec', () =>
    renderMedia({
      ...base,
      composition,
      inputProps,
      codec: 'h264',
      pixelFormat: 'yuv420p',
      colorSpace: 'bt709',
      crf: 18,
      outputLocation: files.video,
      onProgress: ({progress}) => {
        if (Math.round(progress * 100) % 25 === 0) process.stdout.write(`\r[news] video ${Math.round(progress * 100)}%   `);
      },
    }),
  );
  process.stdout.write('\n');
}
if (want('cards')) {
  await t('cards_render_sec', async () => {
    for (let i = 0; i < job.card.scenes.length; i++) {
      const inputProps = {job, index: i};
      const composition = await selectComposition({...base, id: 'DFNewsCard', inputProps});
      const out = path.join(outDir, `${tag}_card_${String(i + 1).padStart(2, '0')}.png`);
      await renderStill({...base, composition, inputProps, frame: 0, output: out});
      files.cards.push(out);
    }
  });
}
if (want('thumbs')) {
  await t('thumbs_render_sec', async () => {
    for (let i = 0; i < job.thumbnails.length; i++) {
      const inputProps = {job, index: i};
      const composition = await selectComposition({...base, id: 'DFNewsThumb', inputProps});
      const out = path.join(outDir, `${tag}_thumb_${job.thumbnails[i].id}.png`);
      await renderStill({...base, composition, inputProps, frame: 0, output: out});
      files.thumbnails.push(out);
    }
  });
}

// ---------- ffprobe gate ----------
let ffprobe = null;
if (files.video) {
  try {
    ffprobe = JSON.parse(
      execFileSync('python3', [path.join(ROOT, 'scripts/verify.py'), '--duration', String(job.format.durationSec), files.video], {encoding: 'utf8'}),
    )[0];
  } catch (e) {
    ffprobe = JSON.parse(e.stdout)[0];
  }
}
const rel = (p) => (p ? path.relative(outDir, p) : p);
const audioStreams = files.video
  ? execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', files.video], {encoding: 'utf8'}).trim().split('\n').filter(Boolean).length
  : null;
const result = {
  job_id: job.job_id,
  video_id: job.video_id,
  version: job.version,
  verification: job.verification.status,
  gate: {status: gate.status, approved: gate.approved, reasons: gate.reasons},
  public: Boolean(job.release?.approved),
  audio_streams: audioStreams,
  source: job.source,
  files: {video: rel(files.video), cards: files.cards.map(rel), thumbnails: files.thumbnails.map(rel), input: 'input.json'},
  timings_sec: timings,
  ffprobe,
};
// ---------- source_manifest.json + publish_metadata.json (generated from job + ledger + gate) ----------
const ledgerEntry = fs.existsSync(ledgerPath) ? loadLedger(ledgerPath).sources?.[job.source.sourceId] : undefined;
const near = (a, b) => Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * 1e-9);
const claimOf = (v) => (ledgerEntry?.claims ?? []).filter((c) => c.values.some((x) => near(x, v)));
const onScreen = shownNumbers(job).map((n) => {
  const cs = n.derivedFrom ? n.derivedFrom.flatMap(claimOf) : claimOf(n.value);
  const status = cs.length && cs.every((c) => c.status === 'PASS') ? 'PASS' : cs.some((c) => c.status === 'PASS') && !n.derivedFrom ? 'PASS' : cs.length ? 'HOLD' : 'NOT_IN_LEDGER';
  return {where: n.where, value: n.value, derived: Boolean(n.derivedFrom), claims: [...new Set(cs.map((c) => c.id))], status};
});
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const sourceManifest = {
  job_id: job.job_id,
  video_id: job.video_id,
  version: job.version,
  source: {...job.source},
  official_urls: [job.source.url, ...(job.source.references ?? []).map((r) => r.url)],
  ledger: {path: path.relative(outDir, ledgerPath), entry_found: Boolean(ledgerEntry), license: ledgerEntry?.license ?? null, evidence: ledgerEntry?.evidence ?? [], caveats: ledgerEntry?.caveats ?? []},
  on_screen_numbers: onScreen,
  summary: {
    total: onScreen.length,
    pass: onScreen.filter((x) => x.status === 'PASS').length,
    hold: onScreen.filter((x) => x.status === 'HOLD').length,
    not_in_ledger: onScreen.filter((x) => x.status === 'NOT_IN_LEDGER').length,
  },
  gate: {status: gate.status, reasons: gate.reasons, dataSha256: gate.dataSha256},
  watermark: !job.release?.approved,
  media_policy: '공식 발표 수치 + 자체 제작 그래픽. 외부 언론사 사진·영상 미사용.',
};
const s0 = job.source;
const descLines = [
  job.publish?.summary ?? job.hook.title,
  '',
  '■ 출처 (공식 원문)',
  `${s0.org}${s0.channel ? ` (${s0.channel})` : ''} · 발표일 ${s0.publishedAt}${s0.publishedTime ? ` ${s0.publishedTime}` : ''}`,
  s0.url,
  ...(s0.references ?? []).map((r) => `${r.label}${r.publishedAt ? ` (${r.publishedAt})` : ''}: ${r.url}`),
  s0.license ? `이용조건: ${s0.license}` : null,
  '',
  ...(job.disclaimer ? [job.disclaimer] : []),
  // ledger caveats are internal editorial rules (kept in source_manifest), not public description text
  '※ 공식 발표 수치를 바탕으로 자체 제작한 그래픽입니다. 외부 언론사 사진·영상은 사용하지 않았습니다.',
  `검증 상태: ${gate.approved ? '검증 원장 승인' : '공개 승인 전 (검증 원장 HOLD)'} · ${s0.sourceId}`,
].filter((x) => x !== null);
const publishMetadata = {
  platform: 'youtube',
  visibility: 'NOT_UPLOADED',
  upload_allowed: Boolean(job.release?.approved),
  upload_blocked_reason: job.release?.approved ? null : 'verification gate HOLD — 공개 업로드 금지',
  title: job.hook.title,
  title_candidates: [job.hook.title, ...job.thumbnails.map((t) => t.title)],
  description: descLines.join('\n'),
  source_links: sourceManifest.official_urls,
  tags: job.publish?.tags ?? [],
  thumbnails: files.thumbnails.map(rel),
  video: rel(files.video),
  video_sha256: files.video ? sha(files.video) : null,
  contains_third_party_media: false,
};
fs.writeFileSync(path.join(outDir, 'source_manifest.json'), JSON.stringify(sourceManifest, null, 2) + '\n');
fs.writeFileSync(path.join(outDir, 'publish_metadata.json'), JSON.stringify(publishMetadata, null, 2) + '\n');
result.files.source_manifest = 'source_manifest.json';
result.files.publish_metadata = 'publish_metadata.json';
result.sha256 = Object.fromEntries(
  [files.video, ...files.cards, ...files.thumbnails, path.join(outDir, 'input.json'), path.join(outDir, 'source_manifest.json'), path.join(outDir, 'publish_metadata.json')]
    .filter(Boolean)
    .map((f) => [rel(f), sha(f)]),
);
fs.writeFileSync(path.join(outDir, 'result.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
if (ffprobe && ffprobe.status !== 'PASS') process.exit(1);
