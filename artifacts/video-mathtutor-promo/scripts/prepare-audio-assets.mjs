import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

loadEnvFile(path.resolve(process.cwd(), '.env.local'));
loadEnvFile(path.resolve(process.cwd(), '.env'));

const base = path.resolve(process.cwd(), 'artifacts/video-mathtutor-promo');
const audioDir = path.join(base, 'public/mathtutor-promo-sfx/audio');
fs.mkdirSync(audioDir, {recursive: true});

const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
function runEleven(args, opts = {}) {
  return execFileSync(npxCmd, ['-y', '@elevenlabs/cli@latest', ...args], {
    env: process.env,
    shell: process.platform === 'win32',
    encoding: opts.encoding || 'utf8',
    stdio: opts.stdio || ['pipe', 'pipe', 'pipe'],
    input: opts.input,
  });
}

// 1. Exact word-level timestamps via Scribe v3
const voicePath = path.join(base, 'public/mathtutor-promo-sfx/voice.mp3');
const sttOut = path.join(audioDir, 'voice-stt.json');
if (!fs.existsSync(sttOut)) {
  console.log('1/3 Running ElevenLabs Scribe v3 STT for exact word timestamps...');
  try {
    const jsonOut = runEleven([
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
    ]);
    fs.writeFileSync(sttOut, jsonOut, 'utf8');
    console.log('   Saved word timestamps ->', sttOut);
  } catch (e) {
    console.warn('   Scribe STT failed (will keep scaled timestamps):', e.message?.slice(0, 200));
  }
}

// 2. Three restrained transition SFX via eleven_text_to_sound_v3
const sfxList = [
  {
    name: 'whoosh',
    text: 'Soft deep cinematic air whoosh transition, subtle warm low-pass sweep, clean modern documentary style',
    duration: 1.2,
  },
  {
    name: 'whip',
    text: 'Crisp restrained futuristic digital interface whip pan transition swoosh, short and clean',
    duration: 0.8,
  },
  {
    name: 'pageTurn',
    text: 'Gentle soft crisp paper page turn combined with subtle airy UI transition',
    duration: 0.9,
  },
];

console.log('2/3 Generating 3 transition SFX via ElevenLabs SFX v3...');
for (const sfx of sfxList) {
  const out = path.join(audioDir, `${sfx.name}.mp3`);
  if (fs.existsSync(out)) continue;
  try {
    const payload = JSON.stringify({
      text: sfx.text,
      model_id: 'eleven_text_to_sound_v3',
      duration_seconds: sfx.duration,
      prompt_influence: 0.6,
    });
    runEleven(
      ['text-to-sound-effects', 'convert', '--json', '-', '--output', out],
      {input: payload},
    );
    console.log(`   Saved ${sfx.name}.mp3 (${(fs.statSync(out).size / 1024).toFixed(1)} KB)`);
  } catch (e) {
    console.warn(`   SFX ${sfx.name} failed:`, e.message?.slice(0, 200));
  }
}

// 3. Dark cinematic ambient EdTech background music via music_v2_5
const musicOut = path.join(audioDir, 'bg-music.mp3');
if (!fs.existsSync(musicOut)) {
  console.log('3/3 Generating dark cinematic ambient EdTech music via ElevenLabs Music...');
  try {
    const payload = JSON.stringify({
      prompt:
        'Modern dark cinematic ambient technology documentary instrumental underscore, deep warm synth pads, subtle pulsing minimal electronic arpeggio, inspiring emotional build toward an uplifting hopeful resolution, no vocals, no drums overpowering speech, spacious mix for voiceover',
      music_length_ms: 135000,
      model_id: 'music_v2_5',
    });
    runEleven(['music', 'compose', '--json', '-', '--output', musicOut], {input: payload});
    console.log(`   Saved bg-music.mp3 (${(fs.statSync(musicOut).size / 1024).toFixed(1)} KB)`);
  } catch (e) {
    console.warn('   Music compose unavailable on current plan (will synthesize clean ambient underscore fallback):', e.message?.slice(0, 220));
  }
}
console.log('Audio asset preparation complete.');
