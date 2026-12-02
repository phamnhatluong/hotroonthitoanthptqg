import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

// Load ELEVENLABS_API_KEY from .env / .env.local without ever printing it
function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.resolve(process.cwd(), '.env.local'));
loadEnvFile(path.resolve(process.cwd(), '.env'));

if (!process.env.ELEVENLABS_API_KEY) {
  console.error(
    'Missing ELEVENLABS_API_KEY.\n' +
      'Run `npx -y @elevenlabs/cli@latest onboard init` or add ELEVENLABS_API_KEY=... to your .env file.',
  );
  process.exit(1);
}

const args = process.argv.slice(2);
const getArg = (flag, fallback) => {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
};

// Default to pre-made voice George (works on free & paid plans); override with --voice-id
const voiceId = getArg('--voice-id', 'JBFqnCBsd6RMkjVDRZzb');
const modelId = getArg('--model-id', 'eleven_v4');
const baseDir = fs.existsSync(path.resolve(process.cwd(), 'videos/mathtutor-promo-sfx/voiceover.txt'))
  ? process.cwd()
  : path.resolve(process.cwd(), 'artifacts/video-mathtutor-promo');
const scriptPath = path.resolve(
  baseDir,
  getArg('--input', 'videos/mathtutor-promo-sfx/voiceover.txt'),
);

if (!fs.existsSync(scriptPath)) {
  console.error(`Voiceover script not found: ${scriptPath}`);
  process.exit(1);
}

const text = fs.readFileSync(scriptPath, 'utf8').trim();
const outPaths = [
  path.resolve(baseDir, 'public/mathtutor-promo-sfx/voice.mp3'),
  path.resolve(baseDir, 'public/mathtutor-promo-silent/voice.mp3'),
];

fs.mkdirSync(path.dirname(outPaths[0]), {recursive: true});
fs.mkdirSync(path.dirname(outPaths[1]), {recursive: true});

console.log(`Generating Vietnamese voiceover (${modelId}, voice ${voiceId}, ${text.length} chars)...`);

let usedSdk = false;
try {
  const {ElevenLabsClient} = await import('@elevenlabs/elevenlabs-js');
  const client = new ElevenLabsClient();
  const audioStream = await client.textToSpeech.convert(voiceId, {
    text,
    modelId,
    languageCode: 'vi',
    applyTextNormalization: 'on',
    voiceSettings: {
      stability: 0.55,
      similarityBoost: 0.75,
    },
  });
  await pipeline(Readable.fromWeb(audioStream), fs.createWriteStream(outPaths[0]));
  usedSdk = true;
} catch (err) {
  if (err?.code !== 'ERR_MODULE_NOT_FOUND') {
    throw err;
  }
}

if (!usedSdk) {
  const payload = JSON.stringify({
    text,
    model_id: modelId,
    language_code: 'vi',
    apply_text_normalization: 'on',
    voice_settings: {
      stability: 0.55,
      similarity_boost: 0.75,
    },
  });
  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  execFileSync(
    npxCmd,
    [
      '-y',
      '@elevenlabs/cli@latest',
      'text-to-speech',
      'convert',
      '--voice-id',
      voiceId,
      '--json',
      '-',
      '--output',
      outPaths[0],
    ],
    {
      input: payload,
      env: process.env,
      stdio: ['pipe', 'inherit', 'inherit'],
      shell: process.platform === 'win32',
    },
  );
}

fs.copyFileSync(outPaths[0], outPaths[1]);

const stats = fs.statSync(outPaths[0]);
console.log(`Saved Vietnamese voiceover (${(stats.size / 1024).toFixed(1)} KB):`);
for (const out of outPaths) {
  console.log(`  - ${out}`);
}
