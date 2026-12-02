import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const query = process.argv[2] || 'student studying math desk dark';
const cliPath = path.resolve(process.cwd(), 'scripts/capabilities/pexels-video/v2/cli.mjs');

if (!fs.existsSync(cliPath)) {
  console.error(
    `Missing Pexels capability CLI at ${cliPath}.\n` +
      `Run this script from the root of your premium-video-tool project after running npm run sync-templates.`,
  );
  process.exit(1);
}

const raw = execFileSync(
  process.execPath,
  [cliPath, '--orientation', 'portrait', '--aspect-ratio', '9:16', query],
  {encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']},
);

const backgroundVideo = JSON.parse(raw);
if (!backgroundVideo?.src || typeof backgroundVideo.src !== 'string') {
  console.error('No usable remote Pexels video/mp4 URL was returned. Halting without modifying specs.');
  process.exit(1);
}

const specPaths = [
  'videos/mathtutor-promo-silent/spec.json',
  'videos/mathtutor-promo-sfx/spec.json',
];

for (const rel of specPaths) {
  const full = path.resolve(process.cwd(), rel);
  if (!fs.existsSync(full)) {
    console.warn(`Skipped missing spec: ${rel}`);
    continue;
  }
  const spec = JSON.parse(fs.readFileSync(full, 'utf8'));
  spec.scenes[0].backgroundVideo = backgroundVideo;
  fs.writeFileSync(full, `${JSON.stringify(spec, null, 2)}\n`, 'utf8');
  console.log(`Updated ${rel} -> ${backgroundVideo.src}`);
}
