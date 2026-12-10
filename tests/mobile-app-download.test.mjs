import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

import {
  IOS_DNS_PRESETS,
  escapeXml,
  sanitizePublicUrl,
  deterministicUuid,
  buildIosMobileConfigXml,
  buildIosOtaManifestPlist,
  buildDnsSetupRecords,
  handleAppDownloadRequest,
} from '../lib/mobile-download-core.mjs';
import { createDevServer } from '../scripts/dev-server.mjs';

const require = createRequire(import.meta.url);
const MTAppDownload = require('../js/mt-app-download.js');

const ROOT = process.cwd();

test('buildIosMobileConfigXml generates valid Apple plist for WebClip & DoH DNS with XML escaping', () => {
  assert.equal(escapeXml('<a&"b\'>'), '&lt;a&amp;&quot;b&apos;&gt;');
  assert.equal(deterministicUuid('seed-1'), deterministicUuid('seed-1'));
  assert.notEqual(deterministicUuid('seed-1'), deterministicUuid('seed-2'));

  assert.equal(sanitizePublicUrl('javascript:alert(1)'), '');
  assert.equal(sanitizePublicUrl('https://user:pass@evil.com'), '');
  assert.equal(sanitizePublicUrl('http://evil.example.com'), '');
  assert.equal(sanitizePublicUrl('http://192.168.1.50:3000', { allowHttpLocal: true }), 'http://192.168.1.50:3000/');

  const webClipOnly = buildIosMobileConfigXml({
    appUrl: 'https://onthitoan.vn/?mode=app&v=1',
    appName: 'MathTutor <12>',
    iconBase64: 'AAAA==',
    includeDns: false,
  });
  assert.ok(webClipOnly.includes('com.apple.webClip.managed'));
  assert.equal(webClipOnly.includes('com.apple.dnsSettings.managed'), false);
  assert.ok(webClipOnly.includes('<key>Icon</key>'));
  assert.ok(webClipOnly.includes('<data>AAAA==</data>'));
  assert.ok(webClipOnly.includes('MathTutor &lt;12&gt;'));
  assert.ok(webClipOnly.includes('https://onthitoan.vn/?mode=app&amp;v=1'));

  const dnsClip = buildIosMobileConfigXml({
    appUrl: 'https://onthitoan.vn/',
    includeDns: true,
    dnsPreset: 'adguard',
  });
  assert.ok(dnsClip.includes('com.apple.webClip.managed'));
  assert.ok(dnsClip.includes('com.apple.dnsSettings.managed'));
  assert.ok(dnsClip.includes(IOS_DNS_PRESETS.adguard.serverUrl));
  assert.ok(dnsClip.includes('94.140.14.14'));

  const customClip = buildIosMobileConfigXml({
    appUrl: 'https://onthitoan.vn/',
    includeDns: true,
    dnsPreset: 'custom',
    customDohUrl: 'https://dns.nextdns.io/abc123',
  });
  assert.ok(customClip.includes('https://dns.nextdns.io/abc123'));
});

test('buildIosOtaManifestPlist & buildDnsSetupRecords handle OTA manifests, apex domains, and subdomains', () => {
  const plist = buildIosOtaManifestPlist({
    ipaUrl: 'https://cdn.onthitoan.vn/MathTutor.ipa',
    version: '5.5.0',
    iconUrl: 'https://onthitoan.vn/img/icon-180.png',
  });
  assert.ok(plist.includes('software-package'));
  assert.ok(plist.includes('https://cdn.onthitoan.vn/MathTutor.ipa'));
  assert.ok(plist.includes('display-image'));
  assert.ok(plist.includes('vn.mathtutor.thptqg'));

  const apex = buildDnsSetupRecords('https://onthitoan.vn/hello');
  assert.equal(apex.ok, true);
  assert.equal(apex.domain, 'onthitoan.vn');
  assert.equal(apex.isSubdomain, false);
  assert.equal(apex.records[0].type, 'A');
  assert.equal(apex.records[0].value, '76.76.21.21');
  assert.equal(apex.records[1].type, 'CNAME');
  assert.equal(apex.urls.iosDnsProfileUrl, 'https://onthitoan.vn/downloads/MathTutor-iOS-DNS.mobileconfig');

  const sub = buildDnsSetupRecords('app.onthitoan.vn');
  assert.equal(sub.ok, true);
  assert.equal(sub.isSubdomain, true);
  assert.equal(sub.records.length, 1);
  assert.equal(sub.records[0].type, 'CNAME');
  assert.equal(sub.records[0].host, 'app');
  assert.equal(sub.records[0].value, 'cname.vercel-dns.com');

  assert.equal(buildDnsSetupRecords('invalid host').ok, false);
});

test('handleAppDownloadRequest serves APK (redirect/local/404), iOS mobileconfig, info JSON & OTA manifest', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-dl-'));
  try {
    // 1. No APK configured -> info reports available:false & apk returns 404 APK_NOT_PUBLISHED
    const infoEmpty = await handleAppDownloadRequest(
      new Request('https://onthitoan.vn/app-download?action=info'),
      {},
      { rootDir: tmpDir }
    );
    assert.equal(infoEmpty.status, 200);
    const infoJson = await infoEmpty.json();
    assert.equal(infoJson.ok, true);
    assert.equal(infoJson.android.available, false);
    assert.equal(infoJson.ios.dnsPresets.length, 3);

    const noApk = await handleAppDownloadRequest(
      new Request('https://onthitoan.vn/app-download?action=apk'),
      {},
      { rootDir: tmpDir }
    );
    assert.equal(noApk.status, 404);
    assert.equal((await noApk.json()).code, 'APK_NOT_PUBLISHED');

    // 2. External ANDROID_APK_URL -> 302 redirect
    const redirApk = await handleAppDownloadRequest(
      new Request('https://onthitoan.vn/app-download?action=apk'),
      { ANDROID_APK_URL: 'https://github.com/org/repo/releases/download/v5.5.0/mathtutor.apk' },
      { rootDir: tmpDir }
    );
    assert.equal(redirApk.status, 302);
    assert.equal(
      redirApk.headers.get('location'),
      'https://github.com/org/repo/releases/download/v5.5.0/mathtutor.apk'
    );

    // 3. Local downloads/mathtutor-android.apk -> 200 binary with APK content-type
    fs.mkdirSync(path.join(tmpDir, 'downloads'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'downloads', 'mathtutor-android.apk'), Buffer.from('PK\x03\x04FAKEAPK'));
    const localApk = await handleAppDownloadRequest(
      new Request('https://onthitoan.vn/app-download?action=apk'),
      {},
      { rootDir: tmpDir }
    );
    assert.equal(localApk.status, 200);
    assert.equal(localApk.headers.get('content-type'), 'application/vnd.android.package-archive');
    assert.ok((localApk.headers.get('content-disposition') || '').includes('.apk'));
    assert.equal(Buffer.from(await localApk.arrayBuffer()).toString(), 'PK\x03\x04FAKEAPK');

    // 4. iOS mobileconfig profiles with icon from workspace img/icon-180.png
    const iosDns = await handleAppDownloadRequest(
      new Request('https://onthitoan.vn/app-download?action=ios-profile&mode=dns-webclip&dns=google'),
      {},
      { rootDir: ROOT }
    );
    assert.equal(iosDns.status, 200);
    assert.equal(iosDns.headers.get('content-type'), 'application/x-apple-aspen-config');
    const xml = await iosDns.text();
    assert.ok(xml.includes('com.apple.webClip.managed'));
    assert.ok(xml.includes('com.apple.dnsSettings.managed'));
    assert.ok(xml.includes('https://dns.google/dns-query'));
    assert.ok(xml.includes('<key>Icon</key>'));

    // 5. OTA manifest.plist with IOS_IPA_URL
    const manifestRes = await handleAppDownloadRequest(
      new Request('https://onthitoan.vn/app-download?action=ios-manifest'),
      { IOS_IPA_URL: 'https://cdn.onthitoan.vn/MathTutor.ipa' },
      { rootDir: ROOT }
    );
    assert.equal(manifestRes.status, 200);
    assert.ok((manifestRes.headers.get('content-type') || '').includes('application/xml'));
    assert.ok((await manifestRes.text()).includes('https://cdn.onthitoan.vn/MathTutor.ipa'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Live dev-server serves /app-download & /downloads/*.mobileconfig + Frontend MTAppDownload helpers + parity', async () => {
  const server = createDevServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;

    const rInfo = await fetch(`${base}/app-download?action=info`);
    assert.equal(rInfo.status, 200);
    const jInfo = await rInfo.json();
    assert.equal(jInfo.ok, true);

    const rProf = await fetch(`${base}/downloads/MathTutor-iOS-DNS.mobileconfig?dns=cloudflare`);
    assert.equal(rProf.status, 200);
    assert.equal(rProf.headers.get('content-type'), 'application/x-apple-aspen-config');
    const xmlProf = await rProf.text();
    assert.ok(xmlProf.includes('com.apple.dnsSettings.managed'));
    assert.ok(xmlProf.includes('https://cloudflare-dns.com/dns-query'));

    const rWebClip = await fetch(`${base}/downloads/MathTutor-iOS.mobileconfig`);
    assert.equal(rWebClip.status, 200);
    const xmlClip = await rWebClip.text();
    assert.equal(xmlClip.includes('com.apple.dnsSettings.managed'), false);

    const rApk = await fetch(`${base}/downloads/mathtutor-android.apk`);
    assert.ok(rApk.status === 200 || rApk.status === 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  // Frontend UMD helpers
  const iosSafari = MTAppDownload.detectDeviceKind({
    navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1', maxTouchPoints: 5, platform: 'iPhone' },
  });
  assert.equal(iosSafari.os, 'ios');
  assert.equal(iosSafari.isSafari, true);

  const eps = MTAppDownload.resolveDownloadEndpoints(
    { apiBaseUrl: 'https://onthitoan.vn', iosIpaUrl: 'https://cdn.onthitoan.vn/app.ipa' },
    { protocol: 'https:', origin: 'https://onthitoan.vn', host: 'onthitoan.vn' }
  );
  assert.equal(eps.apkUrl, 'https://onthitoan.vn/downloads/mathtutor-android.apk');
  assert.ok(eps.itmsUrl.startsWith('itms-services://?action=download-manifest&url='));

  const clientXml = MTAppDownload.buildClientIosMobileConfig({
    appUrl: 'https://onthitoan.vn/',
    includeDns: true,
    dnsPreset: 'cloudflare',
  });
  assert.ok(clientXml.includes('https://cloudflare-dns.com/dns-query'));

  const dnsRecs = MTAppDownload.buildDnsRecordsForDomain('app.onthitoan.vn');
  assert.equal(dnsRecs.ok, true);
  assert.equal(dnsRecs.records[0].type, 'CNAME');

  // Vercel, SW, Core & HTML parity checks
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  assert.ok(vercel.rewrites.some((r) => r.source === '/downloads/mathtutor-android.apk'));
  assert.ok(vercel.rewrites.some((r) => r.source === '/downloads/MathTutor-iOS-DNS.mobileconfig'));

  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(sw.includes('app-download') && sw.includes('downloads'));

  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const err = fs.readFileSync(path.join(ROOT, '404.html'), 'utf8');
  assert.equal(idx, err);
  assert.ok(idx.includes('js/mt-app-download.js'));
  assert.ok(idx.includes('css/app-download.css'));
});
