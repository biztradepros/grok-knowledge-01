// Copies bundled Pretendard TTF (OFL-1.1, npm `pretendard`) into public/fonts so renders never touch the network.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(ROOT, 'node_modules/pretendard/dist/public/static/alternative');
const dst = path.join(ROOT, 'public/fonts');
fs.mkdirSync(dst, {recursive: true});
for (const w of ['Regular', 'Bold', 'ExtraBold', 'Black']) {
  const f = `Pretendard-${w}.ttf`;
  if (!fs.existsSync(path.join(dst, f))) fs.copyFileSync(path.join(src, f), path.join(dst, f));
}
export const FONTS_DIR = dst;
