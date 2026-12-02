import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

for (const ef of ['.env.local', '.env']) {
  const p = path.resolve(process.cwd(), ef);
  if (!fs.existsSync(p)) continue;
  for (const l of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const t = l.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq > 0 && !(t.slice(0, eq).trim() in process.env)) {
      process.env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    }
  }
}

const out = path.resolve(
  process.cwd(),
  'artifacts/video-mathtutor-promo/public/mathtutor-promo-sfx/audio/ambient-loop.mp3',
);
const payload = JSON.stringify({
  text: 'Deep dark cinematic ambient technology underscore pad, warm evolving minor-to-hopeful synth chords, subtle soft atmospheric pulse, spacious clean documentary background music bed without drums or vocals',
  model_id: 'eleven_text_to_sound_v3',
  duration_seconds: 22.0,
  prompt_influence: 0.55,
  loop: true,
});

const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
execFileSync(
  npxCmd,
  ['-y', '@elevenlabs/cli@latest', 'text-to-sound-effects', 'convert', '--json', '-', '--output', out],
  {input: payload, env: process.env, shell: process.platform === 'win32', stdio: ['pipe', 'inherit', 'inherit']},
);
console.log('Saved ambient-loop.mp3:', (fs.statSync(out).size / 1024).toFixed(1), 'KB');
