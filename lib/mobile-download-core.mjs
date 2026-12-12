// Cổng tải xuống ứng dụng Android (.apk) & Hồ sơ cấu hình App Web + DNS mã hóa cho iOS (.mobileconfig / OTA manifest.plist).
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_BUNDLE_ID = 'vn.mathtutor.thptqg';
const DEFAULT_VERSION = '5.5.0';

export const IOS_DNS_PRESETS = Object.freeze({
  cloudflare: {
    id: 'cloudflare',
    label: 'Cloudflare 1.1.1.1 (Nhanh & Ổn định)',
    serverUrl: 'https://cloudflare-dns.com/dns-query',
    serverAddresses: ['1.1.1.1', '1.0.0.1', '2606:4700:4700::1111', '2606:4700:4700::1001'],
  },
  google: {
    id: 'google',
    label: 'Google Public DNS (8.8.8.8)',
    serverUrl: 'https://dns.google/dns-query',
    serverAddresses: ['8.8.8.8', '8.8.4.4', '2001:4860:4860::8888', '2001:4860:4860::8844'],
  },
  adguard: {
    id: 'adguard',
    label: 'AdGuard DNS (Chặn quảng cáo & Tracker)',
    serverUrl: 'https://dns.adguard-dns.com/dns-query',
    serverAddresses: ['94.140.14.14', '94.140.15.15', '2a10:50c0::ad1:ff', '2a10:50c0::ad2:ff'],
  },
});

const iconBase64Cache = new Map();

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isLocalOrPrivateHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  if (!h) return false;
  if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.local')) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  const m172 = /^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(h);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function sanitizePublicUrl(raw, { allowHttpLocal = false } = {}) {
  const s = String(raw || '').trim();
  if (!s || s.length > 2000) return '';
  let u;
  try {
    u = new URL(s);
  } catch (_) {
    return '';
  }
  if (u.username || u.password) return '';
  if (u.protocol === 'https:') return u.href;
  if (u.protocol === 'http:' && allowHttpLocal && isLocalOrPrivateHost(u.hostname)) {
    return u.href;
  }
  return '';
}

export function deterministicUuid(seed) {
  const hex = crypto.createHash('sha256').update(String(seed || 'mathtutor')).digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    '4' + hex.slice(13, 16),
    '8' + hex.slice(17, 20),
    hex.slice(20, 32),
  ]
    .join('-')
    .toUpperCase();
}

function resolveDnsConfig(dnsPreset, customDohUrl, customDnsAddresses) {
  const presetKey = String(dnsPreset || 'cloudflare').trim().toLowerCase();
  const preset = IOS_DNS_PRESETS[presetKey];
  const validCustomDoh = sanitizePublicUrl(customDohUrl, { allowHttpLocal: false });

  if (presetKey === 'custom' && validCustomDoh) {
    const cleanAddrs = Array.isArray(customDnsAddresses)
      ? customDnsAddresses.map((x) => String(x || '').trim()).filter((x) => /^[0-9a-fA-F.:]{3,45}$/.test(x))
      : [];
    return {
      id: 'custom',
      label: 'DoH Tùy chỉnh',
      serverUrl: validCustomDoh,
      serverAddresses: cleanAddrs,
    };
  }
  if (preset) return preset;
  if (validCustomDoh) {
    return {
      id: 'custom',
      label: 'DoH Tùy chỉnh',
      serverUrl: validCustomDoh,
      serverAddresses: [],
    };
  }
  return IOS_DNS_PRESETS.cloudflare;
}

/**
 * Tạo nội dung tệp cấu hình Apple `.mobileconfig` cho iPhone / iPad:
 * - Luôn kèm Web Clip mở toàn màn hình MathTutor ngoài Màn hình chính.
 * - Khi `includeDns` = true, kèm cấu hình DNS-over-HTTPS (iOS 14+).
 */
export function buildIosMobileConfigXml({
  appUrl,
  appName = 'MathTutor',
  bundleId = DEFAULT_BUNDLE_ID,
  iconBase64 = '',
  includeWebClip = true,
  includeDns = false,
  dnsPreset = 'cloudflare',
  customDohUrl = '',
  customDnsAddresses = [],
} = {}) {
  const cleanUrl = includeWebClip ? sanitizePublicUrl(appUrl, { allowHttpLocal: true }) : '';
  if (includeWebClip && !cleanUrl) {
    throw new Error('URL ứng dụng web không hợp lệ cho hồ sơ iOS (.mobileconfig).');
  }
  if (!includeWebClip && !includeDns) {
    throw new Error('Hồ sơ iOS cần ít nhất một thành phần (Web Clip hoặc DNS).');
  }

  const label = String(appName || 'MathTutor').trim().slice(0, 40) || 'MathTutor';
  const baseId = String(bundleId || DEFAULT_BUNDLE_ID).replace(/[^a-zA-Z0-9.-]/g, '') || DEFAULT_BUNDLE_ID;
  const cleanB64 = String(iconBase64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
  const modeTag = includeWebClip && includeDns ? 'dns-webclip' : includeDns ? 'dns-only' : 'webclip';
  const dnsCfg = includeDns ? resolveDnsConfig(dnsPreset, customDohUrl, customDnsAddresses) : null;
  const profileUuid = deterministicUuid(`profile:${baseId}:${cleanUrl || (dnsCfg && dnsCfg.serverUrl) || 'dns'}:${modeTag}`);
  const webClipUuid = includeWebClip ? deterministicUuid(`webclip:${baseId}:${cleanUrl}`) : '';
  const dnsUuid = dnsCfg ? deterministicUuid(`dns:${baseId}:${dnsCfg.serverUrl}`) : '';

  const payloadParts = [];
  if (includeWebClip) {
    payloadParts.push(`    <dict>
      <key>FullScreen</key>
      <true/>
      ${cleanB64 ? `<key>Icon</key>\n      <data>${cleanB64}</data>\n      ` : ''}<key>IgnoreManifestScope</key>
      <false/>
      <key>IsRemovable</key>
      <true/>
      <key>Label</key>
      <string>${escapeXml(label)}</string>
      <key>PayloadDescription</key>
      <string>${escapeXml(`Cài đặt phím tắt ứng dụng web toàn màn hình ${label}`)}</string>
      <key>PayloadDisplayName</key>
      <string>${escapeXml(`${label} Web App`)}</string>
      <key>PayloadIdentifier</key>
      <string>${escapeXml(`${baseId}.webclip`)}</string>
      <key>PayloadType</key>
      <string>com.apple.webClip.managed</string>
      <key>PayloadUUID</key>
      <string>${webClipUuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>Precomposed</key>
      <true/>
      <key>URL</key>
      <string>${escapeXml(cleanUrl)}</string>
    </dict>`);
  }

  if (dnsCfg) {
    const addrXml = dnsCfg.serverAddresses && dnsCfg.serverAddresses.length
      ? `\n        <key>ServerAddresses</key>\n        <array>\n${dnsCfg.serverAddresses.map((ip) => `          <string>${escapeXml(ip)}</string>`).join('\n')}\n        </array>`
      : '';
    payloadParts.push(`    <dict>
      <key>DNSSettings</key>
      <dict>
        <key>DNSProtocol</key>
        <string>HTTPS</string>${addrXml}
        <key>ServerURL</key>
        <string>${escapeXml(dnsCfg.serverUrl)}</string>
      </dict>
      <key>PayloadDescription</key>
      <string>${escapeXml(`Cấu hình DNS mã hóa (${dnsCfg.label}) hỗ trợ truy cập nhanh ${label} trên iOS`)}</string>
      <key>PayloadDisplayName</key>
      <string>${escapeXml(`DNS mã hóa (${dnsCfg.label})`)}</string>
      <key>PayloadIdentifier</key>
      <string>${escapeXml(`${baseId}.dnssettings`)}</string>
      <key>PayloadType</key>
      <string>com.apple.dnsSettings.managed</string>
      <key>PayloadUUID</key>
      <string>${dnsUuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
    </dict>`);
  }

  const profileTitle = includeWebClip && includeDns
    ? `${label} iOS App + DNS`
    : includeDns
    ? `${label} DNS (${dnsCfg.label})`
    : `${label} iOS App Web`;
  const profileDesc = includeWebClip && includeDns
    ? `Cài đặt biểu tượng ${label} toàn màn hình và DNS-over-HTTPS (${dnsCfg.label}) cho iPhone / iPad.`
    : includeDns
    ? `Cấu hình DNS mã hóa (${dnsCfg.label}) cho iPhone / iPad giúp truy cập ${label} nhanh và ổn định.`
    : `Cài đặt biểu tượng ${label} toàn màn hình lên Màn hình chính iPhone / iPad (không cần App Store).`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
${payloadParts.join('\n')}
  </array>
  <key>PayloadDescription</key>
  <string>${escapeXml(profileDesc)}</string>
  <key>PayloadDisplayName</key>
  <string>${escapeXml(profileTitle)}</string>
  <key>PayloadIdentifier</key>
  <string>${escapeXml(`${baseId}.profile.${modeTag}`)}</string>
  <key>PayloadOrganization</key>
  <string>MathTutor THPTQG</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${profileUuid}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;
}

/**
 * Tạo `manifest.plist` để phân phối OTA `.ipa` qua HTTPS (`itms-services://`).
 */
export function buildIosOtaManifestPlist({
  ipaUrl,
  bundleId = DEFAULT_BUNDLE_ID,
  version = DEFAULT_VERSION,
  title = 'MathTutor',
  iconUrl = '',
} = {}) {
  const cleanIpa = sanitizePublicUrl(ipaUrl, { allowHttpLocal: false });
  if (!cleanIpa) {
    throw new Error('IOS_IPA_URL phải là địa chỉ https:// hợp lệ để phân phối OTA trên iOS.');
  }
  const cleanIcon = sanitizePublicUrl(iconUrl, { allowHttpLocal: false });
  const baseId = String(bundleId || DEFAULT_BUNDLE_ID).replace(/[^a-zA-Z0-9.-]/g, '') || DEFAULT_BUNDLE_ID;
  const cleanVer = String(version || DEFAULT_VERSION).trim() || DEFAULT_VERSION;
  const cleanTitle = String(title || 'MathTutor').trim() || 'MathTutor';

  const assets = [
    `      <dict>
        <key>kind</key>
        <string>software-package</string>
        <key>url</key>
        <string>${escapeXml(cleanIpa)}</string>
      </dict>`,
  ];
  if (cleanIcon) {
    assets.push(`      <dict>
        <key>kind</key>
        <string>display-image</string>
        <key>url</key>
        <string>${escapeXml(cleanIcon)}</string>
      </dict>`);
    assets.push(`      <dict>
        <key>kind</key>
        <string>full-size-image</string>
        <key>url</key>
        <string>${escapeXml(cleanIcon)}</string>
      </dict>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>items</key>
  <array>
    <dict>
      <key>assets</key>
      <array>
${assets.join('\n')}
      </array>
      <key>metadata</key>
      <dict>
        <key>bundle-identifier</key>
        <string>${escapeXml(baseId)}</string>
        <key>bundle-version</key>
        <string>${escapeXml(cleanVer)}</string>
        <key>kind</key>
        <string>software</string>
        <key>title</key>
        <string>${escapeXml(cleanTitle)}</string>
      </dict>
    </dict>
  </array>
</dict>
</plist>
`;
}

/**
 * Tạo bản ghi DNS tên miền riêng (A / CNAME cho Vercel + Cloudflare) & đường dẫn tải trực tiếp trên tên miền đó.
 */
export function buildDnsSetupRecords(rawDomain) {
  let cleaned = String(rawDomain || '').trim().toLowerCase();
  cleaned = cleaned.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').replace(/:\d+$/, '').trim();
  const isValidHost =
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(cleaned) && cleaned.length <= 253;

  if (!isValidHost) {
    return {
      ok: false,
      domain: '',
      isSubdomain: false,
      records: [],
      urls: { appUrl: '', androidApkUrl: '', iosProfileUrl: '', iosDnsProfileUrl: '', iosManifestUrl: '' },
      reason: 'Hãy nhập tên miền hợp lệ (VD: onthitoan.vn hoặc app.onthitoan.vn).',
    };
  }

  const parts = cleaned.split('.');
  const isSubdomain = parts.length > 2 && !(parts.length === 3 && ['com', 'net', 'org', 'edu', 'gov', 'id'].includes(parts[1]) && parts[2].length === 2);
  const subLabel = isSubdomain ? parts[0] : '@';

  const records = isSubdomain
    ? [
        {
          type: 'CNAME',
          host: subLabel,
          fqdn: cleaned,
          value: 'cname.vercel-dns.com',
          ttl: 'Auto',
          note: 'Trỏ tên miền phụ về máy chủ Vercel (Cloudflare bật chế độ SSL Full Strict).',
        },
      ]
    : [
        {
          type: 'A',
          host: '@',
          fqdn: cleaned,
          value: '76.76.21.21',
          ttl: 'Auto',
          note: 'Bản ghi gốc trỏ tên miền chính về Vercel.',
        },
        {
          type: 'CNAME',
          host: 'www',
          fqdn: `www.${cleaned}`,
          value: 'cname.vercel-dns.com',
          ttl: 'Auto',
          note: 'Chuyển hướng www đồng bộ HTTPS cho iOS Safari & Android.',
        },
      ];

  const base = `https://${cleaned}`;
  return {
    ok: true,
    domain: cleaned,
    isSubdomain,
    records,
    urls: {
      appUrl: base,
      androidApkUrl: `${base}/downloads/mathtutor-android.apk`,
      iosProfileUrl: `${base}/downloads/MathTutor-iOS.mobileconfig`,
      iosDnsProfileUrl: `${base}/downloads/MathTutor-iOS-DNS.mobileconfig`,
      iosManifestUrl: `${base}/downloads/manifest.plist`,
    },
    reason: '',
  };
}

async function loadIconBase64(rootDir) {
  if (iconBase64Cache.has(rootDir)) return iconBase64Cache.get(rootDir);
  for (const rel of ['img/icon-180.png', 'img/icon-192.png', 'pakeplus/app-icon.png']) {
    const abs = path.join(rootDir, rel);
    if (existsSync(abs)) {
      try {
        const b64 = (await fs.readFile(abs)).toString('base64');
        iconBase64Cache.set(rootDir, b64);
        return b64;
      } catch (_) {}
    }
  }
  return '';
}

export function resolveBuildId(env = {}, rootDir = DEFAULT_ROOT_DIR) {
  const fromEnv = String(
    env.VERCEL_GIT_COMMIT_SHA ||
      env.VERCEL_DEPLOYMENT_ID ||
      env.CF_PAGES_COMMIT_SHA ||
      env.RENDER_GIT_COMMIT ||
      env.GITHUB_SHA ||
      env.MT_BUILD_ID ||
      ''
  ).trim();
  if (fromEnv) return fromEnv.slice(0, 40);

  const h = crypto.createHash('sha256');
  for (const rel of ['index.html', 'config.js', 'sw.js', 'package.json']) {
    const abs = path.join(rootDir, rel);
    if (existsSync(abs)) {
      try {
        const st = statSync(abs);
        h.update(`${rel}:${st.size}:${Math.floor(st.mtimeMs)};`);
      } catch (_) {}
    }
  }
  return 'local-' + h.digest('hex').slice(0, 12);
}

const J = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extra,
    },
  });

export async function handleAppDownloadRequest(request, env = {}, opts = {}) {
  const rootDir = opts.rootDir || DEFAULT_ROOT_DIR;
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  const allowed = String((env && env.ALLOWED_ORIGINS) || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  let originHost = '';
  try {
    if (origin && origin !== 'null') originHost = new URL(origin).host;
  } catch (_) {}
  const isWebViewOrigin = !!(
    origin && /^(?:tauri:\/\/localhost|https?:\/\/tauri\.localhost|capacitor:\/\/localhost)$/i.test(origin)
  );
  const originOk =
    !origin || origin === 'null' || (originHost && originHost === url.host) || isWebViewOrigin || allowed.includes(origin);
  const cors =
    origin && origin !== 'null' && originOk && originHost !== url.host
      ? {
          'access-control-allow-origin': origin,
          'access-control-allow-headers': 'content-type',
          'access-control-allow-methods': 'GET, HEAD, OPTIONS',
          vary: 'origin',
        }
      : {};

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: originOk ? 204 : 403, headers: cors });
  }
  if (!originOk) {
    return J({ error: 'Nguồn gọi không được phép.' }, 403, cors);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return J({ error: 'Chỉ hỗ trợ phương thức GET / HEAD.' }, 405, cors);
  }

  const sp = url.searchParams;
  const action = String(sp.get('action') || 'info').trim().toLowerCase();
  const appVersion = String((env && env.APP_VERSION) || DEFAULT_VERSION).trim() || DEFAULT_VERSION;
  const buildId = resolveBuildId(env || {}, rootDir);

  if (action === 'version') {
    return J({ ok: true, version: appVersion, buildId }, 200, cors);
  }

  const envAppUrl = sanitizePublicUrl(env && env.MT_APP_URL, { allowHttpLocal: true });
  const reqAppUrl = sanitizePublicUrl(sp.get('url'), { allowHttpLocal: true });
  const defaultOrigin = `${url.protocol}//${url.host}`;
  const resolvedAppUrl = reqAppUrl || envAppUrl || defaultOrigin;

  const apkEnvUrl = sanitizePublicUrl(env && env.ANDROID_APK_URL, { allowHttpLocal: true });
  const localApkPath = path.join(rootDir, 'downloads', 'mathtutor-android.apk');
  let localApkSize = 0;
  if (existsSync(localApkPath)) {
    try {
      const st = statSync(localApkPath);
      if (st.isFile() && st.size > 0) localApkSize = st.size;
    } catch (_) {}
  }

  const ipaEnvUrl = sanitizePublicUrl(env && env.IOS_IPA_URL, { allowHttpLocal: false });
  const ipaReqUrl = sanitizePublicUrl(sp.get('ipa'), { allowHttpLocal: false });
  const resolvedIpaUrl = ipaReqUrl || ipaEnvUrl;

  if (action === 'info') {
    const hostHeader = String(url.hostname || '').trim();
    const dnsInfo = buildDnsSetupRecords(
      String((env && env.IOS_APP_DOMAIN) || '').trim() ||
        (/^[0-9.]+$/.test(hostHeader) || hostHeader === 'localhost' ? 'app.mathtutor.vn' : hostHeader)
    );
    const manifestUrl = `${defaultOrigin}/downloads/manifest.plist`;
    return J(
      {
        ok: true,
        version: appVersion,
        buildId,
        appUrl: resolvedAppUrl,
        android: {
          available: !!(apkEnvUrl || localApkSize > 0),
          source: apkEnvUrl ? 'external-url' : localApkSize > 0 ? 'local-file' : 'none',
          url: apkEnvUrl || `${defaultOrigin}/downloads/mathtutor-android.apk`,
          downloadEndpoint: `${defaultOrigin}/downloads/mathtutor-android.apk`,
          filename: `MathTutor-v${appVersion}-android.apk`,
          version: appVersion,
          sizeBytes: localApkSize,
        },
        ios: {
          webClipUrl: `${defaultOrigin}/downloads/MathTutor-iOS.mobileconfig`,
          dnsWebClipUrl: `${defaultOrigin}/downloads/MathTutor-iOS-DNS.mobileconfig`,
          dnsPresets: Object.values(IOS_DNS_PRESETS).map((p) => ({
            id: p.id,
            label: p.label,
            serverUrl: p.serverUrl,
            serverAddresses: p.serverAddresses,
          })),
          ipaAvailable: !!resolvedIpaUrl,
          manifestUrl,
          itmsUrl: resolvedIpaUrl
            ? `itms-services://?action=download-manifest&url=${encodeURIComponent(manifestUrl)}`
            : '',
        },
        dns: dnsInfo,
      },
      200,
      cors
    );
  }

  if (action === 'apk') {
    if (apkEnvUrl) {
      return new Response(null, {
        status: 302,
        headers: {
          location: apkEnvUrl,
          'cache-control': 'no-store',
          ...cors,
        },
      });
    }
    if (localApkSize > 0) {
      const filename = `MathTutor-v${appVersion}-android.apk`;
      const headers = {
        'content-type': 'application/vnd.android.package-archive',
        'content-disposition': `attachment; filename="${filename}"`,
        'content-length': String(localApkSize),
        'x-content-type-options': 'nosniff',
        'cache-control': 'public, max-age=300',
        ...cors,
      };
      if (request.method === 'HEAD') {
        return new Response(null, { status: 200, headers });
      }
      const buf = await fs.readFile(localApkPath);
      return new Response(buf, { status: 200, headers });
    }
    return J(
      {
        error: 'Chưa có tệp APK được phát hành trên máy chủ.',
        code: 'APK_NOT_PUBLISHED',
        instructions:
          'Hãy build file .apk bằng `npm --prefix mobile run build:android:apk`, sau đó đặt tệp vào `downloads/mathtutor-android.apk` hoặc khai báo biến ANDROID_APK_URL / MT_CONFIG.androidApkUrl.',
      },
      404,
      cors
    );
  }

  if (action === 'ios-profile') {
    const mode = String(sp.get('mode') || 'webclip').trim().toLowerCase();
    const isDnsOnly = mode === 'dns-only';
    const includeWebClip = !isDnsOnly;
    const includeDns = isDnsOnly || mode === 'dns' || mode === 'dns-webclip' || sp.get('dns') === '1' || Boolean(sp.get('dns') && mode !== 'webclip');
    const dnsPreset = String(sp.get('dns') || (env && env.IOS_DNS_PRESET) || 'cloudflare').trim().toLowerCase();
    const customDohUrl = String(sp.get('doh') || '').trim();
    const iconBase64 = includeWebClip ? await loadIconBase64(rootDir) : '';
    const xml = buildIosMobileConfigXml({
      appUrl: resolvedAppUrl,
      appName: 'MathTutor',
      bundleId: DEFAULT_BUNDLE_ID,
      iconBase64,
      includeWebClip,
      includeDns,
      dnsPreset,
      customDohUrl,
    });
    const filename = isDnsOnly
      ? `MathTutor-DNS-${dnsPreset}.mobileconfig`
      : includeDns
      ? 'MathTutor-iOS-DNS.mobileconfig'
      : 'MathTutor-iOS.mobileconfig';
    const headers = {
      'content-type': 'application/x-apple-aspen-config',
      'content-disposition': `attachment; filename="${filename}"`,
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
      ...cors,
    };
    return new Response(request.method === 'HEAD' ? null : xml, { status: 200, headers });
  }

  if (action === 'ios-manifest') {
    if (!resolvedIpaUrl) {
      return J(
        {
          error: 'Chưa cấu hình đường dẫn tệp .ipa (IOS_IPA_URL) để cài đặt trực tiếp qua OTA.',
          code: 'IPA_NOT_PUBLISHED',
        },
        404,
        cors
      );
    }
    const iconUrl = `${defaultOrigin}/img/icon-180.png`;
    const plist = buildIosOtaManifestPlist({
      ipaUrl: resolvedIpaUrl,
      bundleId: DEFAULT_BUNDLE_ID,
      version: appVersion,
      title: 'MathTutor',
      iconUrl,
    });
    const headers = {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'no-store',
      ...cors,
    };
    return new Response(request.method === 'HEAD' ? null : plist, { status: 200, headers });
  }

  return J({ error: 'Tham số action không hợp lệ (hỗ trợ: info, version, apk, ios-profile, ios-manifest).' }, 400, cors);
}
