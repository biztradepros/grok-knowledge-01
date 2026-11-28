// Applies to `npx remotion render|studio` (spec R01 CLI path). scripts/build.mjs sets the same values programmatically.
import fs from 'node:fs';
import {Config} from '@remotion/cli/config';

Config.setCodec('h264');
Config.setPixelFormat('yuv420p');
Config.setColorSpace('bt709'); // TV-range BT.709 (Remotion default is full-range yuvj420p)
Config.setCrf(18);
Config.setChromiumOpenGlRenderer('swangle');

const chrome = [process.env.DF_CHROME, '/opt/pw-browsers/chromium_headless_shell', '/opt/pw-browsers/chromium'].find(
  (p): p is string => Boolean(p) && fs.existsSync(p as string),
);
if (chrome) Config.setBrowserExecutable(chrome);
