#!/usr/bin/env node
// Đóng gói hoàn chỉnh gói di động Android & iOS (PWA + PakePlus dist/ + bộ icon PNG chuẩn kích thước).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  let apiBase = String(process.env.MT_MOBILE_API_BASE || '').trim();
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--api-base' && argv[i + 1]) {
      apiBase = String(argv[++i]).trim();
    } else if (a.startsWith('--api-base=')) {
      apiBase = a.slice('--api-base='.length).trim();
    }
  }
  return { apiBase: apiBase.replace(/\/+$/, '') };
}

function resizeSquarePng(srcPng, size) {
  const sw = srcPng.width;
  const sh = srcPng.height;
  const side = Math.min(sw, sh);
  const ox = Math.floor((sw - side) / 2);
  const oy = Math.floor((sh - side) / 2);
  const dst = new PNG({ width: size, height: size });

  for (let y = 0; y < size; y++) {
    const syFloat = oy + ((y + 0.5) * side) / size - 0.5;
    const y0 = Math.max(oy, Math.min(oy + side - 1, Math.floor(syFloat)));
    const y1 = Math.max(oy, Math.min(oy + side - 1, y0 + 1));
    const fy = Math.max(0, Math.min(1, syFloat - y0));

    for (let x = 0; x < size; x++) {
      const sxFloat = ox + ((x + 0.5) * side) / size - 0.5;
      const x0 = Math.max(ox, Math.min(ox + side - 1, Math.floor(sxFloat)));
      const x1 = Math.max(ox, Math.min(ox + side - 1, x0 + 1));
      const fx = Math.max(0, Math.min(1, sxFloat - x0));

      const i00 = (y0 * sw + x0) << 2;
      const i10 = (y0 * sw + x1) << 2;
      const i01 = (y1 * sw + x0) << 2;
      const i11 = (y1 * sw + x1) << 2;
      const di = (y * size + x) << 2;

      for (let c = 0; c < 4; c++) {
        const top = srcPng.data[i00 + c] * (1 - fx) + srcPng.data[i10 + c] * fx;
        const bot = srcPng.data[i01 + c] * (1 - fx) + srcPng.data[i11 + c] * fx;
        dst.data[di + c] = Math.round(top * (1 - fy) + bot * fy);
      }
    }
  }
  return dst;
}

async function generateIcons() {
  const srcPath = path.join(ROOT, 'avt.png');
  const raw = await fsp.readFile(srcPath);
  const srcPng = PNG.sync.read(raw);

  const targets = [
    { rel: 'img/icon-180.png', size: 180 },
    { rel: 'img/icon-192.png', size: 192 },
    { rel: 'img/icon-512.png', size: 512 },
    { rel: 'pakeplus/app-icon.png', size: 512 },
  ];

  for (const t of targets) {
    const outPath = path.join(ROOT, t.rel);
    await fsp.mkdir(path.dirname(outPath), { recursive: true });
    const resized = resizeSquarePng(srcPng, t.size);
    await fsp.writeFile(outPath, PNG.sync.write(resized));
  }
  return targets;
}

async function folderBytes(dir) {
  let total = 0;
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) total += await folderBytes(p);
    else total += (await fsp.stat(p)).size;
  }
  return total;
}

async function main() {
  const { apiBase } = parseArgs(process.argv);
  const icons = await generateIcons();
  console.log('Generated mobile icons:', icons.map((i) => `${i.rel} (${i.size}x${i.size})`).join(', '));

  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-world.mjs')], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  const distDir = path.join(ROOT, 'dist');
  if (apiBase) {
    if (!/^https?:\/\//i.test(apiBase)) {
      throw new Error(`Invalid --api-base URL: ${apiBase}`);
    }
    const cfgOut = [
      '// Cấu hình được tạo tự động bởi build-mobile cho PakePlus tĩnh.',
      `window.MT_CONFIG = { apiBaseUrl: ${JSON.stringify(apiBase)}, aiProxyUrl: '', alertUrl: '', musicProxyUrl: '' };`,
      '',
    ].join('\n');
    await fsp.writeFile(path.join(distDir, 'config.js'), cfgOut, 'utf8');
    console.log(`Configured dist/config.js with apiBaseUrl = ${apiBase}`);
  }

  const requiredDistFiles = [
    'index.html',
    '404.html',
    'world.html',
    'manifest.webmanifest',
    'sw.js',
    'config.js',
    'img/icon-180.png',
    'img/icon-192.png',
    'img/icon-512.png',
    'js/mt-mobile-shell.js',
    'js/mt-music-offline.js',
    'css/mobile.css',
    'vendor/three/three.bundle.js',
  ];
  for (const rel of requiredDistFiles) {
    const p = path.join(distDir, rel);
    if (!fs.existsSync(p)) throw new Error(`Missing required mobile dist file: ${rel}`);
  }

  const forbiddenPaths = ['.env', '.env.local', 'lib', 'lib/server-secrets.local.mjs', 'server-secrets.local.mjs'];
  for (const rel of forbiddenPaths) {
    if (fs.existsSync(path.join(distDir, rel))) {
      throw new Error(`Security check failed: ${rel} must NOT exist in dist/`);
    }
  }

  const idxDist = await fsp.readFile(path.join(distDir, 'index.html'), 'utf8');
  const errDist = await fsp.readFile(path.join(distDir, '404.html'), 'utf8');
  if (idxDist !== errDist) {
    throw new Error('dist/index.html and dist/404.html diverged!');
  }

  const totalMb = ((await folderBytes(distDir)) / (1024 * 1024)).toFixed(2);
  console.log(`Mobile dist/ verified clean (${totalMb} MB). Ready for PakePlus Android (.apk) & iOS (.ipa) build.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
