#!/usr/bin/env node
// DF MOTION LITE — 4 static Canva-style cards -> 15s 9:16 video. Cards via the existing Remotion renderer
// (stills only), motion via FFmpeg: the card background stays still, only the hero number/word moves.
//
//   node scripts/lite.mjs --job <lite.json> [--set path=value]... [--patch f.json]... [--release] [--force]
//
// Edits (--set/--patch) auto-create the next version; existing outputs are never overwritten.
// Verification: same approval ledger + gate as DF NEWS (scripts/lib/gate.mjs). Watermark stays unless
// --release AND the gate passes; JSON status alone never removes it.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import Ajv from 'ajv';
import {bundle} from '@remotion/bundler';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';
import {loadLedger, runGate} from './lib/gate.mjs';

const T0 = Date.now();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HERO = {x: 40, y: 760, w: 1000, h: 440}; // == src/lite/LiteCard.tsx HERO_BOX

// ---------- args ----------
const argv = process.argv.slice(2);
const opt = {sets: [], patches: []};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--job') opt.job = argv[++i];
  else if (a === '--set') opt.sets.push(argv[++i]);
  else if (a === '--patch') opt.patches.push(argv[++i]);
  else if (a === '--release') opt.release = true;
  else if (a === '--force') opt.force = true;
  else if (a === '--out-root') opt.outRoot = argv[++i];
  else throw new Error(`unknown arg ${a}`);
}
if (!opt.job) throw new Error('usage: node scripts/lite.mjs --job <lite.json> [--set k=v] [--patch f.json] [--release]');

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const merge = (b, p) => {
  if (Array.isArray(b) && Array.isArray(p)) return b.map((x, i) => (i < p.length && p[i] !== null ? (isObj(x) && isObj(p[i]) ? merge(x, p[i]) : p[i]) : x)).concat(p.slice(b.length));
  if (isObj(b) && isObj(p)) {
    const rep = new Set(p.$replace ?? []);
    const o = {...b};
    for (const [k, v] of Object.entries(p)) if (k !== '$replace') o[k] = k in b && !rep.has(k) ? merge(b[k], v) : v;
    return o;
  }
  return p;
};
const jobPath = path.resolve(opt.job);
let job = JSON.parse(fs.readFileSync(jobPath, 'utf8'));
for (const p of opt.patches) job = merge(job, JSON.parse(fs.readFileSync(path.resolve(p), 'utf8')));
for (const s of opt.sets) {
  const i = s.indexOf('=');
  const keys = s.slice(0, i).split('.');
  let v = s.slice(i + 1);
  try {
    v = JSON.parse(v);
  } catch {}
  let cur = job;
  keys.slice(0, -1).forEach((k) => (cur = cur[k]));
  cur[keys.at(-1)] = v;
}
const edited = opt.sets.length + opt.patches.length > 0;

// ---------- validate ----------
const ajv = new Ajv({allErrors: true, strict: false});
const validate = ajv.compile(JSON.parse(fs.readFileSync(path.join(ROOT, 'lite.schema.json'), 'utf8')));
if (!validate(job)) {
  console.error('[lite] schema validation failed:\n' + validate.errors.map((e) => `  ${e.instancePath || '/'} ${e.message}`).join('\n'));
  process.exit(1);
}

// ---------- verification gate (reused) ----------
const ledgerPath = path.resolve(ROOT, '../../../verification/approval_ledger.json');
const pseudo = {
  verification: job.verification,
  source: job.source,
  hook: {kicker: job.cards[0].kicker, title: job.cards[0].title},
  scenes: [{type: 'kinetic', lines: job.cards.flatMap((c) => [c.kicker, c.title, c.hero?.text, c.hero?.label, ...(c.body ?? [])].filter(Boolean))}],
  thumbnails: [],
  disclaimer: job.disclaimer,
};
const gate = runGate(pseudo, loadLedger(ledgerPath), ledgerPath);
if (opt.release && !gate.approved) {
  console.error('[lite] --release 거부: 게이트 HOLD\n  - ' + gate.reasons.join('\n  - '));
  process.exit(3);
}

// ---------- versioning ----------
const outRoot = path.resolve(opt.outRoot ?? path.join(path.dirname(jobPath), '..', 'out'));
const vdir = path.join(outRoot, job.video_id);
if (edited && !opt.sets.some((s) => s.startsWith('version='))) {
  const used = fs.existsSync(vdir) ? fs.readdirSync(vdir).filter((d) => /^v\d+$/.test(d)).map((d) => +d.slice(1)) : [];
  job.version = `v${Math.max(0, ...used) + 1}`;
}
const outDir = path.join(vdir, opt.release ? `${job.version}_release` : job.version);
if (fs.existsSync(path.join(outDir, 'input.json')) && !opt.force) {
  console.error(`[lite] ${outDir} exists — refusing to overwrite. Use --set/--patch for a new version.`);
  process.exit(1);
}
fs.mkdirSync(path.join(outDir, 'layers'), {recursive: true});
fs.writeFileSync(path.join(outDir, 'input.json'), JSON.stringify(job, null, 2) + '\n');
if (opt.release && gate.approved) job.release = {approved: true};
const tag = `${job.video_id}_${job.version}`;
const timings = {};
const t = async (k, fn) => {
  const s = Date.now();
  const r = await fn();
  timings[k] = +((Date.now() - s) / 1000).toFixed(2);
  return r;
};

// ---------- 1) cards (Remotion stills, cached bundle, one browser, parallel) ----------
await import('./stage-fonts.mjs');
const srcHash = crypto.createHash('sha256');
for (const f of fs.readdirSync(path.join(ROOT, 'src'), {recursive: true}).map(String).sort()) {
  const p = path.join(ROOT, 'src', f);
  if (fs.statSync(p).isFile()) srcHash.update(f).update(fs.readFileSync(p));
}
const bundleDir = path.join(ROOT, '.remotion-bundle', srcHash.digest('hex').slice(0, 16));
const chrome = [process.env.DF_CHROME, '/opt/pw-browsers/chromium_headless_shell', '/opt/pw-browsers/chromium'].find((p) => p && fs.existsSync(p));
const files = {cards: [], layers: []};
await t('cards_sec', async () => {
  const serveUrl = fs.existsSync(path.join(bundleDir, 'index.html'))
    ? bundleDir
    : await bundle({entryPoint: path.join(ROOT, 'src/index.ts'), publicDir: path.join(ROOT, 'public'), outDir: bundleDir});
  const browser = await openBrowser('chrome', {browserExecutable: chrome ?? null, chromiumOptions: {gl: 'swangle'}});
  const base = {serveUrl, puppeteerInstance: browser, browserExecutable: chrome ?? null, chromiumOptions: {gl: 'swangle'}};
  const [cBase, cHero] = await Promise.all([
    selectComposition({...base, id: 'DFLiteBase', inputProps: {job, index: 0}}),
    selectComposition({...base, id: 'DFLiteHero', inputProps: {job, index: 0}}),
  ]);
  const jobs = job.cards.flatMap((_, i) => [
    {comp: cBase, out: path.join(outDir, 'layers', `base_${i + 1}.png`), i},
    {comp: cHero, out: path.join(outDir, 'layers', `hero_${i + 1}.png`), i},
  ]);
  // the selected composition carries resolved `props` (index 0) which win over inputProps -> set per card
  await Promise.all(
    jobs.map((j) =>
      renderStill({...base, composition: {...j.comp, props: {job, index: j.i}}, inputProps: {job, index: j.i}, frame: 0, output: j.out, imageFormat: 'png'}),
    ),
  );
  await browser.close({silent: true});
  files.layers = jobs.map((j) => j.out);
  // full card PNG = base + hero at rest (FFmpeg, one process, 4 outputs)
  const args = ['-y', '-loglevel', 'error'];
  job.cards.forEach((_, i) => args.push('-i', path.join(outDir, 'layers', `base_${i + 1}.png`), '-i', path.join(outDir, 'layers', `hero_${i + 1}.png`)));
  const fc = job.cards.map((_, i) => `[${2 * i}][${2 * i + 1}]overlay=${HERO.x}:${HERO.y}[c${i}]`).join(';');
  args.push('-filter_complex', fc);
  job.cards.forEach((_, i) => {
    const out = path.join(outDir, `${tag}_card_${String(i + 1).padStart(2, '0')}.png`);
    args.push('-map', `[c${i}]`, '-frames:v', '1', out);
    files.cards.push(out);
  });
  execFileSync('ffmpeg', args);
});

// ---------- 2) video (FFmpeg only: still card + animated hero + transitions) ----------
const n = job.cards.length;
const fps = 30;
const sp = job.style.motion.speed;
const tr = job.style.motion.transition === 'cut' ? 0 : 0.4;
const D = (job.durationSec + (n - 1) * tr) / n; // per-card length so the total is exactly durationSec
const d0 = (0.25 / sp).toFixed(3);
const a = (0.4 / sp).toFixed(3);
const ease = `min(1,max(0,(t-${d0})/${a}))`;
const accent = job.style.palette.accent.replace('#', '0x');
const heroChain = (i) => {
  const m = job.style.motion.hero;
  const hin = `[${2 * i + 1}:v]format=rgba`;
  if (m === 'pop')
    return `${hin},scale=w='iw*(0.55+0.45*${ease}+0.12*sin(PI*${ease}))':h=-1:eval=frame,fade=in:st=${d0}:d=${a}:alpha=1[h${i}];[b${i}][h${i}]overlay=x='${HERO.x}+(${HERO.w}-w)/2':y='${HERO.y}+(${HERO.h}-h)/2':eval=frame[v${i}]`;
  if (m === 'slide') return `${hin},fade=in:st=${d0}:d=${a}:alpha=1[h${i}];[b${i}][h${i}]overlay=x='${HERO.x}+(1-${ease})*700':y=${HERO.y}:eval=frame[v${i}]`;
  if (m === 'highlight')
    return `${hin},fade=in:st=${d0}:d=${a}:alpha=1[h${i}];[b${i}]drawbox=x=140:y=${HERO.y + 250}:w='800*${ease}':h=120:color=${accent}@0.55:t=fill[bh${i}];[bh${i}][h${i}]overlay=${HERO.x}:${HERO.y}[v${i}]`;
  return `${hin},fade=in:st=${d0}:d=${a}:alpha=1[h${i}];[b${i}][h${i}]overlay=${HERO.x}:${HERO.y}[v${i}]`; // fade
};
const vArgs = ['-y', '-loglevel', 'error'];
job.cards.forEach((_, i) =>
  vArgs.push('-framerate', `${fps}`, '-loop', '1', '-t', D.toFixed(4), '-i', path.join(outDir, 'layers', `base_${i + 1}.png`), '-framerate', `${fps}`, '-loop', '1', '-t', D.toFixed(4), '-i', path.join(outDir, 'layers', `hero_${i + 1}.png`)),
);
const parts = job.cards.map((_, i) => `[${2 * i}:v]format=rgb24[b${i}];${heroChain(i)}`);
let chain = '';
if (tr > 0) {
  let prev = 'v0';
  for (let i = 1; i < n; i++) {
    const out = i === n - 1 ? 'vx' : `x${i}`;
    chain += `;[${prev}][v${i}]xfade=transition=${job.style.motion.transition === 'slide' ? 'slideleft' : 'fade'}:duration=${tr}:offset=${(i * (D - tr)).toFixed(4)}[${out}]`;
    prev = out;
  }
} else chain = `;${job.cards.map((_, i) => `[v${i}]`).join('')}concat=n=${n}:v=1:a=0[vx]`;
const video = path.join(outDir, `${tag}.mp4`);
vArgs.push(
  '-filter_complex',
  parts.join(';') + chain + `;[vx]fps=${fps},format=yuv420p[vout]`,
  '-map', '[vout]',
  '-frames:v', `${Math.round(job.durationSec * fps)}`,
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
  '-movflags', '+faststart', video,
);
await t('video_sec', async () => execFileSync('ffmpeg', vArgs));

// ---------- 3) ffprobe gate ----------
let ffprobe;
try {
  ffprobe = JSON.parse(execFileSync('python3', [path.join(ROOT, 'scripts/verify.py'), '--duration', String(job.durationSec), video], {encoding: 'utf8'}))[0];
} catch (e) {
  ffprobe = JSON.parse(e.stdout)[0];
}
timings.total_sec = +((Date.now() - T0) / 1000).toFixed(2);
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const rel = (f) => path.relative(outDir, f);
const result = {
  job_id: job.job_id,
  video_id: job.video_id,
  version: job.version,
  engine: 'DF MOTION LITE (Remotion stills + FFmpeg)',
  files: {video: rel(video), cards: files.cards.map(rel), input: 'input.json'},
  timings_sec: timings,
  targets_sec: {cards: 3, video: 10, total: 20},
  ffprobe,
  gate: {status: gate.status, reasons: gate.reasons},
  watermark: !job.release?.approved,
  sha256: Object.fromEntries([video, ...files.cards].map((f) => [rel(f), sha(f)])),
};
fs.writeFileSync(path.join(outDir, 'result.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
if (ffprobe.status !== 'PASS') process.exit(1);
