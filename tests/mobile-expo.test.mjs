import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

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
