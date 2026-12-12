import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { handleAppDownloadRequest, resolveBuildId } from '../lib/mobile-download-core.mjs';

const require = createRequire(import.meta.url);
const MTMobileShell = require('../js/mt-mobile-shell.js');
const mobileCfg = require('../mobile/src/config.js');

const ROOT = process.cwd();
const MOBILE = path.join(ROOT, 'mobile');

test('mobile/package.json, app.json, eas.json, and assets are properly configured for Expo Android & iOS', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(MOBILE, 'package.json'), 'utf8'));
  const deps = pkg.dependencies || {};
  for (const dep of ['expo', 'react', 'react-native', 'react-native-webview', 'react-native-safe-area-context', 'expo-status-bar', 'expo-splash-screen']) {
    assert.ok(deps[dep], `Missing dependency ${dep} in mobile/package.json`);
  }
  for (const sc of ['start', 'android', 'ios', 'build:android:apk', 'build:android:aab', 'build:ios']) {
    assert.ok(pkg.scripts && pkg.scripts[sc], `Missing script ${sc} in mobile/package.json`);
  }

  const appJson = JSON.parse(fs.readFileSync(path.join(MOBILE, 'app.json'), 'utf8'));
  const expo = appJson.expo || {};
  assert.equal(expo.name, 'MathTutor');
  assert.equal(expo.android && expo.android.package, 'vn.mathtutor.thptqg');
  assert.equal(expo.ios && expo.ios.bundleIdentifier, 'vn.mathtutor.thptqg');

  const androidPerms = (expo.android && expo.android.permissions) || [];
  assert.ok(androidPerms.includes('android.permission.CAMERA'));
  assert.ok(androidPerms.includes('android.permission.RECORD_AUDIO'));

  const plist = (expo.ios && expo.ios.infoPlist) || {};
  assert.ok(plist.NSCameraUsageDescription);
  assert.ok(plist.NSPhotoLibraryUsageDescription);
  assert.ok(Array.isArray(plist.UIBackgroundModes) && plist.UIBackgroundModes.includes('audio'));

  for (const rel of [expo.icon, expo.splash && expo.splash.image, expo.android && expo.android.adaptiveIcon && expo.android.adaptiveIcon.foregroundImage]) {
    assert.ok(rel && fs.existsSync(path.join(MOBILE, rel)), `Missing mobile icon asset ${rel}`);
  }

  const eas = JSON.parse(fs.readFileSync(path.join(MOBILE, 'eas.json'), 'utf8'));
  assert.equal(eas.build.preview.android.buildType, 'apk');
  assert.equal(eas.build.production.android.buildType, 'app-bundle');
});

test('mobile/src/config.js validates EXPO_PUBLIC_APP_URL, routes external links, and builds WebView bridge', () => {
  const { normalizeAppUrl, isInAppNavigationUrl, buildInjectedBridgeScript } = mobileCfg;

  assert.equal(normalizeAppUrl('').ok, false);
  assert.equal(normalizeAppUrl('ftp://mathtutor.vn').ok, false);
  assert.equal(normalizeAppUrl('https://your-mathtutor-site.vercel.app').ok, false);
  assert.equal(normalizeAppUrl('https://example.com').ok, false);

  const okVercel = normalizeAppUrl('  https://hotroonthitoanthptqg.vercel.app/  ');
  assert.equal(okVercel.ok, true);
  assert.equal(okVercel.origin, 'https://hotroonthitoanthptqg.vercel.app');

  const okLan = normalizeAppUrl('http://192.168.1.25:3000');
  assert.equal(okLan.ok, true);
  assert.equal(okLan.origin, 'http://192.168.1.25:3000');

  assert.equal(isInAppNavigationUrl('https://hotroonthitoanthptqg.vercel.app/#/exam', okVercel.origin), true);
  assert.equal(isInAppNavigationUrl('https://accounts.google.com/o/oauth2/v2/auth', okVercel.origin), true);
  assert.equal(isInAppNavigationUrl('https://mathtutor.firebaseapp.com/__/auth/handler', okVercel.origin), true);
  assert.equal(isInAppNavigationUrl('about:blank', okVercel.origin), true);
  assert.equal(isInAppNavigationUrl('https://evil.example.org/phish', okVercel.origin), false);
  assert.equal(isInAppNavigationUrl('https://www.nhaccuatui.com/playlist/xyz', okVercel.origin), false);

  const bridge = buildInjectedBridgeScript();
  assert.ok(bridge.includes('MT_EXPO_APP = true'));
  assert.ok(bridge.includes('__MT_HANDLE_NATIVE_BACK__'));
  assert.ok(bridge.includes("setAttribute('data-app-shell', 'expo')"));
});

test('mobile/App.js locks URL to EXPO_PUBLIC_APP_URL with native BackHandler, permissions, retry & MTMobileShell detection', () => {
  const appSrc = fs.readFileSync(path.join(MOBILE, 'App.js'), 'utf8');
  assert.ok(appSrc.includes('EXPO_PUBLIC_APP_URL'));
  assert.equal(/\bTextInput\b/.test(appSrc), false, 'App.js must not expose a user-editable URL TextInput');
  assert.ok(appSrc.includes('BackHandler'));
  assert.ok(appSrc.includes('onPermissionRequest'));
  assert.ok(appSrc.includes('Thử tải lại'));

  const expoEnv = MTMobileShell.detectEnvironment({
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14)', maxTouchPoints: 5, platform: 'Linux' },
    location: { protocol: 'https:', hostname: 'hotroonthitoanthptqg.vercel.app' },
    MT_EXPO_APP: true,
  });
  assert.equal(expoEnv.shell, 'expo');
  assert.equal(expoEnv.isExpo, true);
  assert.equal(expoEnv.platform, 'android');

  const mobCss = fs.readFileSync(path.join(ROOT, 'css', 'mobile.css'), 'utf8');
  assert.ok(mobCss.includes('html[data-app-shell="expo"]'));
});

test('Live commit auto-update: /app-download?action=version, Network-First SW, AppState sync, and exam-safe reload deferral', async () => {
  // 1. Backend buildId reflects VERCEL_GIT_COMMIT_SHA on deploy
  assert.equal(resolveBuildId({ VERCEL_GIT_COMMIT_SHA: '9f8e7d6c5b4a' }, ROOT), '9f8e7d6c5b4a');
  const verRes = await handleAppDownloadRequest(
    new Request('https://hotroonthitoanthptqg.vercel.app/app-download?action=version'),
    { VERCEL_GIT_COMMIT_SHA: 'commit_abc_111' },
    { rootDir: ROOT }
  );
  assert.equal(verRes.status, 200);
  const verJson = await verRes.json();
  assert.equal(verJson.ok, true);
  assert.equal(verJson.buildId, 'commit_abc_111');

  // 2. Idle user auto-reloads immediately when a new commit is deployed
  let currentRemoteSha = 'sha_v1';
  let reloadCount = 0;
  const deletedCaches = [];
  const mockWin = {
    location: { hash: '#/home', protocol: 'https:', hostname: 'hotroonthitoanthptqg.vercel.app' },
    caches: {
      keys: async () => ['mathtutor-shell-v1', 'mathtutor-shell-v2', 'other-cache'],
      delete: async (k) => { deletedCaches.push(k); return true; },
    },
  };
  const watcher = MTMobileShell.createLiveUpdateWatcher(mockWin, {
    versionUrl: 'https://hotroonthitoanthptqg.vercel.app/app-download?action=version',
    fetchImpl: async () => new Response(JSON.stringify({ ok: true, buildId: currentRemoteSha }), { status: 200 }),
    onReload: () => { reloadCount++; },
  });

  await watcher.checkNow();
  assert.equal(watcher.state.initialBuildId, 'sha_v1');
  assert.equal(reloadCount, 0);

  // Same commit -> no reload
  await watcher.checkNow();
  assert.equal(reloadCount, 0);

  // New commit WHILE user is in an active exam (#/attempt/99) -> defer reload!
  mockWin.location.hash = '#/attempt/99';
  currentRemoteSha = 'sha_v2_new_commit';
  await watcher.checkNow();
  assert.equal(watcher.state.pendingReload, true);
  assert.equal(reloadCount, 0, 'Must never interrupt an active exam');

  // As soon as student finishes/leaves the exam -> auto-reloads and clears shell caches!
  mockWin.location.hash = '#/result/99';
  watcher.onHashChange();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(reloadCount, 1);
  assert.deepEqual(deletedCaches, ['mathtutor-shell-v1', 'mathtutor-shell-v2']);

  // 3. Service Worker Network-First + AppState resume hook + GitHub Actions workflow
  const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(swSrc.includes('mathtutor-shell-v2'));
  assert.ok(swSrc.includes('MT_CLEAR_RUNTIME_CACHE'));
  assert.ok(swSrc.includes("cache: 'no-cache'"));

  const appSrc = fs.readFileSync(path.join(MOBILE, 'App.js'), 'utf8');
  assert.ok(appSrc.includes('AppState.addEventListener'));
  assert.ok(appSrc.includes('__MT_CHECK_LIVE_UPDATE__'));

  assert.ok(fs.existsSync(path.join(ROOT, '.github', 'workflows', 'mobile-release-and-ota.yml')));
  assert.ok(fs.existsSync(path.join(ROOT, 'HUONG-DAN-XUAT-APK-IPA-AUTO-UPDATE.md')));
});
