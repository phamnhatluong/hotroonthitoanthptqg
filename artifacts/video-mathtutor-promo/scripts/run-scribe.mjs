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

const base = path.resolve(process.cwd(), 'artifacts/video-mathtutor-promo');
const voicePath = path.join(base, 'public/mathtutor-promo-sfx/voice.mp3');
const sttOut = path.join(base, 'public/mathtutor-promo-sfx/audio/voice-stt.json');
const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';

const jsonOut = execFileSync(
  npxCmd,
  [
    '-y',
    '@elevenlabs/cli@latest',
    'speech-to-text',
    'convert',
    '--file',
    voicePath,
    '--model-id',
    'scribe_v3',
    '--language-code',
    'vi',
    '--timestamps-granularity',
    'word',
    '--format',
    'json',
  ],
  {env: process.env, shell: process.platform === 'win32', encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']},
);
fs.writeFileSync(sttOut, jsonOut, 'utf8');
console.log('Updated voice-stt.json:', (fs.statSync(sttOut).size / 1024).toFixed(1), 'KB');
