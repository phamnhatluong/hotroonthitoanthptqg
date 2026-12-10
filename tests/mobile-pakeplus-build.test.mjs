import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { PNG } from 'pngjs';

import { handleAi } from '../lib/ai-core.mjs';
import { handleMusicRequest } from '../lib/music-core.mjs';

const require = createRequire(import.meta.url);
const MTMobileShell = require('../js/mt-mobile-shell.js');
const MTMusic = require('../js/mt-music.js');

const ROOT = process.cwd();

test('MTMobileShell detects iOS, Android, PakePlus WebView, and PWA standalone + resolves API endpoints', () => {
  const iosPake = MTMobileShell.detectEnvironment({
    navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Mobile/15E148 PakePlus', maxTouchPoints: 5, platform: 'iPhone' },
    location: { protocol: 'tauri:', hostname: 'localhost' },
    MT_PAKEPLUS: true,
  });
  assert.equal(iosPake.platform, 'ios');
  assert.equal(iosPake.shell, 'pakeplus');
  assert.equal(iosPake.isTouch, true);
  assert.equal(iosPake.isLocalWebView, true);

  const androidPwa = MTMobileShell.detectEnvironment({
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36', maxTouchPoints: 5, platform: 'Linux armv8l' },
    location: { protocol: 'https:', hostname: 'hotroonthitoanthptqg.web.app' },
    matchMedia: (q) => ({ matches: q.includes('standalone') }),
  });
  assert.equal(androidPwa.platform, 'android');
  assert.equal(androidPwa.shell, 'pwa');
  assert.equal(androidPwa.isLocalWebView, false);

  const webDesktop = MTMobileShell.detectEnvironment({
    navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0', maxTouchPoints: 0, platform: 'Win32' },
    location: { protocol: 'https:', hostname: 'mathtutor.vercel.app' },
  });
  assert.equal(webDesktop.platform, 'desktop');
  assert.equal(webDesktop.shell, 'web');

  // Endpoint helpers respect apiBaseUrl for PakePlus static builds
  const cfg = { apiBaseUrl: 'https://my-app.vercel.app/' };
  assert.equal(MTMobileShell.buildEndpointUrl('ai', cfg), 'https://my-app.vercel.app/ai');
  assert.equal(MTMobileShell.buildEndpointUrl('music', cfg), 'https://my-app.vercel.app/music');
  assert.equal(MTMusic.resolveMusicEndpoint(cfg), 'https://my-app.vercel.app/music');
});

test('Backend AI and Music gateways allow PakePlus WebView origins cleanly and reject arbitrary origins', async () => {
  for (const okOrigin of ['tauri://localhost', 'https://tauri.localhost', 'capacitor://localhost']) {
    const mr = await handleMusicRequest(new Request('https://app.test/music?action=status', { headers: { origin: okOrigin } }));
    assert.equal(mr.status, 200, `music gateway should allow ${okOrigin}`);
    assert.equal(mr.headers.get('access-control-allow-origin'), okOrigin);

    const ar = await handleAi(new Request('https://app.test/ai', { headers: { origin: okOrigin } }));
    assert.equal(ar.status, 200, `ai gateway should allow ${okOrigin}`);
    assert.equal(ar.headers.get('access-control-allow-origin'), okOrigin);
  }

  // Origin: null must never throw TypeError in new URL('null')
  const nullMusic = await handleMusicRequest(new Request('https://app.test/music?action=status', { headers: { origin: 'null' } }));
  assert.equal(nullMusic.status, 200);
  const nullAi = await handleAi(new Request('https://app.test/ai', { headers: { origin: 'null' } }));
  assert.equal(nullAi.status, 200);

  // Arbitrary unknown website origins stay blocked with 403
  const badMusic = await handleMusicRequest(new Request('https://app.test/music?action=status', { headers: { origin: 'https://evil.example.com' } }));
  assert.equal(badMusic.status, 403);
  const badAi = await handleAi(new Request('https://app.test/ai', { headers: { origin: 'https://evil.example.com' } }));
  assert.equal(badAi.status, 403);
});

test('PWA manifest, Service Worker, PakePlus assets, generated PNG icons, and mobile dist/ build integrity', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192' && i.src === 'img/icon-192.png'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.src === 'img/icon-512.png'));

  const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(swSrc.includes('isBypassPath') && swSrc.includes('music') && swSrc.includes('ai'));

  const ppCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'pakeplus', 'pakeplus.config.json'), 'utf8'));
  assert.equal(ppCfg.appName, 'MathTutor');
  assert.equal(ppCfg.distDir, 'dist');
  assert.ok(fs.existsSync(path.join(ROOT, 'pakeplus', 'inject.js')));
  assert.ok(fs.existsSync(path.join(ROOT, 'PAKEPLUS-MOBILE.md')));

  // Generated square PNG icons exist with exact expected sizes
  for (const [rel, expectedSize] of [
    ['img/icon-180.png', 180],
    ['img/icon-192.png', 192],
    ['img/icon-512.png', 512],
    ['pakeplus/app-icon.png', 512],
  ]) {
    const p = path.join(ROOT, rel);
    assert.ok(fs.existsSync(p), `Missing icon ${rel}`);
    const parsed = PNG.sync.read(fs.readFileSync(p));
    assert.equal(parsed.width, expectedSize);
    assert.equal(parsed.height, expectedSize);
  }

  // index.html & 404.html parity + mobile CSS responsive rules + dist/ build verification
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const err = fs.readFileSync(path.join(ROOT, '404.html'), 'utf8');
  assert.equal(idx, err, 'index.html and 404.html must remain byte-identical');
  assert.ok(idx.includes('manifest.webmanifest'));
  assert.ok(idx.includes('js/mt-mobile-shell.js'));
  assert.ok(idx.includes('apple-mobile-web-app-capable'));

  const mobCss = fs.readFileSync(path.join(ROOT, 'css', 'mobile.css'), 'utf8');
  assert.ok(mobCss.includes('--vvh') && mobCss.includes('body.kb') && mobCss.includes('max(16px, 1rem)'));

  const distDir = path.join(ROOT, 'dist');
  for (const rel of ['index.html', '404.html', 'manifest.webmanifest', 'sw.js', 'img/icon-192.png', 'img/icon-512.png', 'js/mt-mobile-shell.js', 'js/mt-music-offline.js', 'vendor/three/three.bundle.js']) {
    assert.ok(fs.existsSync(path.join(distDir, rel)), `dist/${rel} missing`);
  }
  assert.equal(fs.existsSync(path.join(distDir, '.env')), false);
  assert.equal(fs.existsSync(path.join(distDir, 'lib')), false);
});
