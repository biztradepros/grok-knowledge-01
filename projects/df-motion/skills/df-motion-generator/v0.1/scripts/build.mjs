#!/usr/bin/env node
// DF Motion Generator v0.1 — JSON in, 1080x1920 / 30fps / H.264 MP4 out. 100% local (Remotion + Chromium + FFmpeg).
// Usage: node scripts/build.mjs --input <config.json> [--out out/name.mp4] [--still <frame>] [--composition MetricCounter|KineticTypography|DFMotion]
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import Ajv from 'ajv';
import {bundle} from '@remotion/bundler';
import {renderMedia, renderStill, selectComposition} from '@remotion/renderer';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
    return acc;
  }, []),
);
if (!args.input) {
  console.error('usage: node scripts/build.mjs --input <config.json> [--out out/x.mp4] [--still <frame>]');
  process.exit(2);
}

// 1) validate input against config.schema.json
const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.schema.json'), 'utf8'));
const input = JSON.parse(fs.readFileSync(path.resolve(args.input), 'utf8'));
const ajv = new Ajv({allErrors: true, strict: false});
const validate = ajv.compile(schema);
if (!validate(input)) {
  console.error('[df-motion] input JSON failed schema validation:');
  for (const e of validate.errors) console.error(`  ${e.instancePath || '/'} ${e.message}`);
  process.exit(1);
}

// 2) stage bundled Pretendard TTF (OFL-1.1) into public/fonts (no network fonts at render time)
await import('./stage-fonts.mjs');

// 2b) pick the composition: flat form -> DFMotion; spec nested form -> MetricCounter / KineticTypography
let compositionId = args.composition;
if (!compositionId) {
  if (input.template) compositionId = 'DFMotion';
  else if (input.metricCounter && input.kineticTypography) {
    console.error('[df-motion] input has both metricCounter and kineticTypography: pass --composition MetricCounter|KineticTypography');
    process.exit(2);
  } else compositionId = input.metricCounter ? 'MetricCounter' : 'KineticTypography';
}

// 3) local Chromium (pre-installed Playwright build if present, else Remotion's own headless shell)
const candidates = [process.env.DF_CHROME, '/opt/pw-browsers/chromium_headless_shell', '/opt/pw-browsers/chromium'].filter(Boolean);
let browserExecutable = null;
for (const c of candidates) {
  if (!fs.existsSync(c)) continue;
  if (fs.statSync(c).isFile()) { browserExecutable = c; break; }
  const found = fs.readdirSync(c, {recursive: true}).map(String).find((p) => /(^|\/)(chrome|headless_shell)$/.test(p));
  if (found) { browserExecutable = path.join(c, found); break; }
}

const base = path.basename(args.input, '.json') + (args.composition ? `_${args.composition}` : '');
const out = path.resolve(args.out ?? path.join(ROOT, 'out', `${base}.mp4`));
fs.mkdirSync(path.dirname(out), {recursive: true});

const t0 = Date.now();
const serveUrl = await bundle({entryPoint: path.join(ROOT, 'src/index.ts'), publicDir: path.join(ROOT, 'public')});
const common = {serveUrl, inputProps: input, browserExecutable, chromiumOptions: {gl: 'swangle'}};
const composition = await selectComposition({...common, id: compositionId});
console.log(`[df-motion] ${compositionId}: ${composition.width}x${composition.height} @${composition.fps}fps, ${composition.durationInFrames} frames`);

if (args.still !== undefined) {
  const frame = Number(args.still);
  const png = out.replace(/\.mp4$/, `_f${frame}.png`);
  await renderStill({...common, composition, frame, output: png});
  console.log(`[df-motion] still -> ${png}`);
} else {
  let last = -1;
  await renderMedia({
    ...common,
    composition,
    codec: 'h264',
    pixelFormat: 'yuv420p',
    colorSpace: 'bt709',
    crf: 18,
    outputLocation: out,
    onProgress: ({progress}) => {
      const pct = Math.floor(progress * 10) * 10;
      if (pct !== last) { last = pct; process.stdout.write(`[df-motion] ${pct}%\n`); }
    },
  });
  console.log(`[df-motion] done in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${out}`);
}
