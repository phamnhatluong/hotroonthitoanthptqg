/* MTAppDownload — Trung tâm tải App Android (.apk), Hồ sơ iOS App Web + DNS mã hóa (.mobileconfig) & DNS tên miền riêng */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(null);
  else root.MTAppDownload = factory(root);
})(typeof self !== 'undefined' ? self : this, function (browserWin) {
  'use strict';

  var DNS_PRESETS = {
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
      label: 'AdGuard DNS (Chặn quảng cáo)',
      serverUrl: 'https://dns.adguard-dns.com/dns-query',
      serverAddresses: ['94.140.14.14', '94.140.15.15', '2a10:50c0::ad1:ff', '2a10:50c0::ad2:ff'],
    },
  };

  var deferredInstallPrompt = null;
  if (browserWin && typeof browserWin.addEventListener === 'function') {
    browserWin.addEventListener('beforeinstallprompt', function (e) {
      try { e.preventDefault(); } catch (_) {}
      deferredInstallPrompt = e;
    });
    browserWin.addEventListener('appinstalled', function () {
      deferredInstallPrompt = null;
    });
  }

  function detectDeviceKind(win) {
    win = win || browserWin || {};
    var nav = win.navigator || {};
    var ua = String(nav.userAgent || '');
    var maxTp = Number(nav.maxTouchPoints || 0);
    var platform = String(nav.platform || '');
    var isIos = /iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(platform) && maxTp > 1);
    var isAndroid = !isIos && /Android/i.test(ua);
    var os = isIos ? 'ios' : (isAndroid ? 'android' : 'desktop');
    var isInAppBrowser = /(FBAN|FBAV|Zalo|Messenger|Line\/|Instagram|MicroMessenger)/i.test(ua);
    var isSafari = isIos && /Safari/i.test(ua) && !/(CriOS|FxiOS|EdgiOS|OPiOS)/i.test(ua) && !isInAppBrowser;
    var isStandalone = false;
    try {
      if (nav.standalone === true) isStandalone = true;
      else if (typeof win.matchMedia === 'function' && win.matchMedia('(display-mode: standalone)').matches) isStandalone = true;
    } catch (_) {}
    return {
      os: os,
      isSafari: !!isSafari,
      isInAppBrowser: !!isInAppBrowser,
      isStandalone: !!isStandalone,
    };
  }

  function resolveBaseOrigin(cfg, loc) {
    cfg = cfg || (browserWin && browserWin.MT_CONFIG) || {};
    loc = loc || (browserWin && browserWin.location) || {};
    var apiBase = String(cfg.apiBaseUrl || '').trim().replace(/\/+$/, '');
    if (/^https?:\/\//i.test(apiBase)) return apiBase;
    if (loc && /^https?:$/i.test(String(loc.protocol || '')) && String(loc.hostname || '').toLowerCase() !== 'tauri.localhost') {
      return String(loc.origin || (loc.protocol + '//' + loc.host));
    }
    return '';
  }

  function buildItmsUrl(manifestUrl) {
    var clean = String(manifestUrl || '').trim();
    if (!clean) return '';
    return 'itms-services://?action=download-manifest&url=' + encodeURIComponent(clean);
  }

  function resolveDownloadEndpoints(cfg, loc) {
    cfg = cfg || (browserWin && browserWin.MT_CONFIG) || {};
    loc = loc || (browserWin && browserWin.location) || {};
    var origin = resolveBaseOrigin(cfg, loc);
    var prefix = origin || '';
    var explicitApk = String(cfg.androidApkUrl || '').trim();
    var explicitIpa = String(cfg.iosIpaUrl || '').trim();
    var manifestUrl = prefix ? (prefix + '/downloads/manifest.plist' + (explicitIpa ? '?ipa=' + encodeURIComponent(explicitIpa) : '')) : '';

    return {
      origin: origin,
      infoUrl: prefix ? (prefix + '/app-download?action=info') : '/app-download?action=info',
      apkUrl: /^https?:\/\//i.test(explicitApk) ? explicitApk : (prefix ? (prefix + '/downloads/mathtutor-android.apk') : '/downloads/mathtutor-android.apk'),
      hasExplicitApk: /^https?:\/\//i.test(explicitApk),
      iosWebClipUrl: prefix ? (prefix + '/downloads/MathTutor-iOS.mobileconfig') : '/downloads/MathTutor-iOS.mobileconfig',
      iosDnsWebClipUrl: prefix ? (prefix + '/downloads/MathTutor-iOS-DNS.mobileconfig') : '/downloads/MathTutor-iOS-DNS.mobileconfig',
      iosDnsOnlyUrl: prefix ? (prefix + '/downloads/MathTutor-DNS-Only.mobileconfig') : '/downloads/MathTutor-DNS-Only.mobileconfig',
      iosManifestUrl: manifestUrl,
      iosIpaUrl: /^https?:\/\//i.test(explicitIpa) ? explicitIpa : '',
      itmsUrl: (/^https:\/\//i.test(explicitIpa) && manifestUrl) ? buildItmsUrl(manifestUrl) : '',
    };
  }

  function escapeXml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function pseudoUuid(seed) {
    var s = String(seed || 'mathtutor');
    var h = [0x9e3779b9, 0x7f4a7c15, 0xf39cc060, 0x106689d4];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h[i % 4] = Math.imul(h[i % 4] ^ c, 0x01000193) >>> 0;
      h[(i + 1) % 4] = (h[(i + 1) % 4] + c + i) >>> 0;
    }
    var hex = h.map(function (n) { return ('00000000' + n.toString(16)).slice(-8); }).join('');
    return (hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-4' + hex.slice(13, 16) + '-8' + hex.slice(17, 20) + '-' + hex.slice(20, 32)).toUpperCase();
  }

  function buildClientIosMobileConfig(opts) {
    opts = opts || {};
    var includeWebClip = opts.includeWebClip !== false;
    var cleanUrl = includeWebClip ? String(opts.appUrl || '').trim() : '';
    if (includeWebClip && !/^https?:\/\//i.test(cleanUrl)) {
      throw new Error('URL web MathTutor phải bắt đầu bằng https:// hoặc http://');
    }
    var appName = String(opts.appName || 'MathTutor').trim() || 'MathTutor';
    var bundleId = String(opts.bundleId || 'vn.mathtutor.thptqg').replace(/[^a-zA-Z0-9.-]/g, '') || 'vn.mathtutor.thptqg';
    var iconB64 = String(opts.iconBase64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
    var includeDns = !!opts.includeDns;
    var presetKey = String(opts.dnsPreset || 'cloudflare').toLowerCase();
    var preset = DNS_PRESETS[presetKey] || DNS_PRESETS.cloudflare;
    var customDoh = String(opts.customDohUrl || '').trim();
    var dnsUrl = (presetKey === 'custom' && /^https:\/\//i.test(customDoh)) ? customDoh : preset.serverUrl;
    var dnsAddrs = (presetKey === 'custom' && /^https:\/\//i.test(customDoh)) ? [] : preset.serverAddresses;
    var dnsLabel = (presetKey === 'custom' && /^https:\/\//i.test(customDoh)) ? 'DoH Tùy chỉnh' : preset.label;
    var modeTag = (includeWebClip && includeDns) ? 'dns-webclip' : (includeDns ? 'dns-only' : 'webclip');

    var payloads = [];
    if (includeWebClip) {
      payloads.push(
        '    <dict>\n' +
        '      <key>FullScreen</key>\n      <true/>\n' +
        (iconB64 ? '      <key>Icon</key>\n      <data>' + iconB64 + '</data>\n' : '') +
        '      <key>IgnoreManifestScope</key>\n      <false/>\n' +
        '      <key>IsRemovable</key>\n      <true/>\n' +
        '      <key>Label</key>\n      <string>' + escapeXml(appName) + '</string>\n' +
        '      <key>PayloadDescription</key>\n      <string>' + escapeXml('Cài đặt phím tắt ứng dụng web toàn màn hình ' + appName) + '</string>\n' +
        '      <key>PayloadDisplayName</key>\n      <string>' + escapeXml(appName + ' Web App') + '</string>\n' +
        '      <key>PayloadIdentifier</key>\n      <string>' + escapeXml(bundleId + '.webclip') + '</string>\n' +
        '      <key>PayloadType</key>\n      <string>com.apple.webClip.managed</string>\n' +
        '      <key>PayloadUUID</key>\n      <string>' + pseudoUuid('webclip:' + cleanUrl) + '</string>\n' +
        '      <key>PayloadVersion</key>\n      <integer>1</integer>\n' +
        '      <key>Precomposed</key>\n      <true/>\n' +
        '      <key>URL</key>\n      <string>' + escapeXml(cleanUrl) + '</string>\n' +
        '    </dict>'
      );
    }

    if (includeDns) {
      var addrXml = dnsAddrs.length
        ? '\n        <key>ServerAddresses</key>\n        <array>\n' + dnsAddrs.map(function (ip) { return '          <string>' + escapeXml(ip) + '</string>'; }).join('\n') + '\n        </array>'
        : '';
      payloads.push(
        '    <dict>\n' +
        '      <key>DNSSettings</key>\n      <dict>\n' +
        '        <key>DNSProtocol</key>\n        <string>HTTPS</string>' + addrXml + '\n' +
        '        <key>ServerURL</key>\n        <string>' + escapeXml(dnsUrl) + '</string>\n' +
        '      </dict>\n' +
        '      <key>PayloadDescription</key>\n      <string>' + escapeXml('Cấu hình DNS mã hóa (' + dnsLabel + ') cho iOS') + '</string>\n' +
        '      <key>PayloadDisplayName</key>\n      <string>' + escapeXml('DNS mã hóa (' + dnsLabel + ')') + '</string>\n' +
        '      <key>PayloadIdentifier</key>\n      <string>' + escapeXml(bundleId + '.dnssettings') + '</string>\n' +
        '      <key>PayloadType</key>\n      <string>com.apple.dnsSettings.managed</string>\n' +
        '      <key>PayloadUUID</key>\n      <string>' + pseudoUuid('dns:' + dnsUrl) + '</string>\n' +
        '      <key>PayloadVersion</key>\n      <integer>1</integer>\n' +
        '    </dict>'
      );
    }

    var pTitle = includeDns ? (appName + ' iOS App + DNS') : (appName + ' iOS App Web');
    var pDesc = includeDns
      ? ('Cài đặt biểu tượng ' + appName + ' toàn màn hình và DNS-over-HTTPS (' + dnsLabel + ') cho iPhone / iPad.')
      : ('Cài đặt biểu tượng ' + appName + ' toàn màn hình lên Màn hình chính iPhone / iPad.');

    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
      '<plist version="1.0">\n<dict>\n' +
      '  <key>PayloadContent</key>\n  <array>\n' + payloads.join('\n') + '\n  </array>\n' +
      '  <key>PayloadDescription</key>\n  <string>' + escapeXml(pDesc) + '</string>\n' +
      '  <key>PayloadDisplayName</key>\n  <string>' + escapeXml(pTitle) + '</string>\n' +
      '  <key>PayloadIdentifier</key>\n  <string>' + escapeXml(bundleId + '.profile.' + modeTag) + '</string>\n' +
      '  <key>PayloadOrganization</key>\n  <string>MathTutor THPTQG</string>\n' +
      '  <key>PayloadRemovalDisallowed</key>\n  <false/>\n' +
      '  <key>PayloadType</key>\n  <string>Configuration</string>\n' +
      '  <key>PayloadUUID</key>\n  <string>' + pseudoUuid('profile:' + modeTag + ':' + cleanUrl) + '</string>\n' +
      '  <key>PayloadVersion</key>\n  <integer>1</integer>\n' +
      '</dict>\n</plist>\n';
  }

  function buildDnsRecordsForDomain(rawDomain) {
    var cleaned = String(rawDomain || '').trim().toLowerCase()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .replace(/:\d+$/, '')
      .trim();
    var ok = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(cleaned) && cleaned.length <= 253;
    if (!ok) {
      return {
        ok: false,
        domain: '',
        records: [],
        urls: { appUrl: '', androidApkUrl: '', iosProfileUrl: '', iosDnsProfileUrl: '', iosManifestUrl: '' },
        reason: 'Hãy nhập tên miền hợp lệ (VD: onthitoan.vn hoặc app.onthitoan.vn).',
      };
    }
    var parts = cleaned.split('.');
    var isSub = parts.length > 2 && !(parts.length === 3 && ['com', 'net', 'org', 'edu', 'gov', 'id'].indexOf(parts[1]) >= 0 && parts[2].length === 2);
    var records = isSub
      ? [{ type: 'CNAME', host: parts[0], fqdn: cleaned, value: 'cname.vercel-dns.com', ttl: 'Auto', note: 'Trỏ subdomain về Vercel (nếu dùng Cloudflare bật SSL Full Strict).' }]
      : [
          { type: 'A', host: '@', fqdn: cleaned, value: '76.76.21.21', ttl: 'Auto', note: 'Bản ghi gốc trỏ tên miền chính về Vercel.' },
          { type: 'CNAME', host: 'www', fqdn: 'www.' + cleaned, value: 'cname.vercel-dns.com', ttl: 'Auto', note: 'Đồng bộ www với HTTPS chuẩn cho iOS.' },
        ];
    var base = 'https://' + cleaned;
    return {
      ok: true,
      domain: cleaned,
      isSubdomain: isSub,
      records: records,
      urls: {
        appUrl: base,
        androidApkUrl: base + '/downloads/mathtutor-android.apk',
        iosProfileUrl: base + '/downloads/MathTutor-iOS.mobileconfig',
        iosDnsProfileUrl: base + '/downloads/MathTutor-iOS-DNS.mobileconfig',
        iosManifestUrl: base + '/downloads/manifest.plist',
      },
      reason: '',
    };
  }

  function copyText(text) {
    if (!text) return;
    if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        if (window.App && App.toast) App.toast('Đã sao chép vào bộ nhớ tạm.', 'ok');
      }).catch(function () {});
    } else if (document) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        if (window.App && App.toast) App.toast('Đã sao chép vào bộ nhớ tạm.', 'ok');
      } catch (_) {}
    }
  }

  function formatBytes(bytes) {
    var b = Number(bytes || 0);
    if (!b || b <= 0) return '';
    if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(1) + ' MB';
    return Math.max(1, Math.round(b / 1024)) + ' KB';
  }

  function openDownloadUrl(url, filename) {
    if (!document) return;
    var a = document.createElement('a');
    a.href = url;
    if (filename) a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function downloadBlobText(filename, mime, content) {
    if (!document || typeof Blob === 'undefined' || !URL.createObjectURL) return;
    var blob = new Blob([content], { type: mime });
    var objUrl = URL.createObjectURL(blob);
    openDownloadUrl(objUrl, filename);
    setTimeout(function () { try { URL.revokeObjectURL(objUrl); } catch (_) {} }, 15000);
  }

  function createBodyEl(initialTab) {
    var h = (window.App && App.h) || function () { return document.createElement('div'); };
    var ic = (window.App && App.icon) || function () { return document.createElement('span'); };
    var cfg = window.MT_CONFIG || {};
    var envInfo = detectDeviceKind(browserWin);
    var endpoints = resolveDownloadEndpoints(cfg, window.location);
    var startTab = initialTab || (envInfo.os === 'ios' ? 'ios' : 'android');
    if (startTab !== 'android' && startTab !== 'ios' && startTab !== 'dns') startTab = 'android';

    var state = {
      tab: startTab,
      dnsPreset: String(cfg.iosDnsPreset || 'cloudflare').toLowerCase(),
      customDoh: '',
      domain: String(cfg.iosAppDomain || '').trim() ||
        (location && location.hostname && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.hostname : 'app.mathtutor.vn'),
      serverInfo: null,
      infoLoaded: false,
      backendOnline: false,
    };

    var wrap = h('div', { class: 'mtdl-wrap' });
    var tabBar = h('div', { class: 'mtdl-tabs', role: 'tablist', 'aria-label': 'Chọn nền tảng tải ứng dụng' });
    var panel = h('div', { class: 'mtdl-panel' });
    wrap.appendChild(tabBar);
    wrap.appendChild(panel);

    function fetchIconB64Fallback() {
      return fetch('img/icon-180.png')
        .then(function (r) { return r.ok ? r.arrayBuffer() : null; })
        .then(function (buf) {
          if (!buf) return '';
          var bytes = new Uint8Array(buf);
          var bin = '';
          for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
          return btoa(bin);
        })
        .catch(function () { return ''; });
    }

    function triggerIosProfile(includeDns, includeWebClip) {
      if (includeWebClip === undefined) includeWebClip = true;
      var fname = !includeWebClip
        ? ('MathTutor-DNS-' + (state.dnsPreset || 'cloudflare') + '.mobileconfig')
        : (includeDns ? 'MathTutor-iOS-DNS.mobileconfig' : 'MathTutor-iOS.mobileconfig');
      if (state.backendOnline) {
        var qs = [];
        qs.push('dns=' + encodeURIComponent(state.dnsPreset || 'cloudflare'));
        if (state.dnsPreset === 'custom' && state.customDoh) {
          qs.push('doh=' + encodeURIComponent(state.customDoh));
        }
        var baseTarget = !includeWebClip
          ? endpoints.iosDnsOnlyUrl
          : (includeDns ? endpoints.iosDnsWebClipUrl : endpoints.iosWebClipUrl);
        openDownloadUrl(baseTarget + '?' + qs.join('&'), fname);
        if (window.App && App.toast) App.toast('Đang tải hồ sơ iOS (.mobileconfig). Sau khi Cho phép, vào Cài đặt -> Đã tải về hồ sơ.', 'ok');
        return;
      }

      var iconP = includeWebClip ? fetchIconB64Fallback() : Promise.resolve('');
      iconP.then(function (iconB64) {
        try {
          var appUrl = (location && /^https?:$/i.test(location.protocol)) ? (location.origin + '/') : 'https://mathtutor-thptnd.vercel.app/';
          var xml = buildClientIosMobileConfig({
            appUrl: appUrl,
            appName: 'MathTutor',
            iconBase64: iconB64,
            includeWebClip: includeWebClip,
            includeDns: includeDns,
            dnsPreset: state.dnsPreset,
            customDohUrl: state.customDoh,
          });
          downloadBlobText(fname, 'application/x-apple-aspen-config', xml);
          if (window.App && App.toast) App.toast('Đã tạo tệp hồ sơ iOS (.mobileconfig). Mở trong Cài đặt để cài đặt.', 'ok');
        } catch (err) {
          if (window.App && App.toast) App.toast(err.message || 'Không tạo được hồ sơ iOS.', 'err');
        }
      });
    }

    function renderTabs() {
      tabBar.innerHTML = '';
      [
        ['android', 'Android (.apk)'],
        ['ios', 'iOS (App Web & DNS)'],
        ['dns', 'DNS tên miền'],
      ].forEach(function (it) {
        var on = state.tab === it[0];
        tabBar.appendChild(h('button', {
          type: 'button',
          role: 'tab',
          class: 'mtdl-tab' + (on ? ' is-on' : ''),
          'aria-selected': String(on),
          onclick: function () { state.tab = it[0]; renderTabs(); renderPanel(); }
        }, it[1]));
      });
    }

    function renderAndroidTab() {
      var sAnd = state.serverInfo && state.serverInfo.android;
      var hasExplicit = endpoints.hasExplicitApk;
      var serverAvailable = !!(sAnd && sAnd.available);
      var apkReady = hasExplicit || serverAvailable;
      var ver = (sAnd && sAnd.version) || cfg.androidApkVersion || '5.5.0';
      var sizeStr = (sAnd && sAnd.sizeBytes ? formatBytes(sAnd.sizeBytes) : '') || String(cfg.androidApkSize || '');
      var dlHref = hasExplicit ? endpoints.apkUrl : ((sAnd && sAnd.url) || endpoints.apkUrl);

      panel.appendChild(h('div', { class: 'mtdl-hero-card' },
        h('div', { class: 'mtdl-hero-head' },
          h('div', null,
            h('div', { class: 'mtdl-badges' },
              h('span', { class: 'tag ' + (apkReady ? 'ok' : 'warn') }, apkReady ? ('Sẵn sàng tải · v' + ver) : 'Chờ xuất bản file .apk'),
              sizeStr ? h('span', { class: 'tag' }, sizeStr) : null,
              envInfo.os === 'android' ? h('span', { class: 'tag ok' }, 'Thiết bị Android') : null
            ),
            h('h4', { class: 'mtdl-title' }, 'Tải MathTutor về điện thoại Android (.apk)'),
            h('p', { class: 'small muted' }, apkReady
              ? 'Cài trực tiếp bằng tệp APK chính thức của MathTutor (Expo React Native): hỗ trợ Camera chấm bài tự luận, nút Back vật lý, nhạc nền & học ngoại tuyến.'
              : 'Máy chủ hiện chưa có sẵn tệp .apk. Bạn có thể cài ngay bản Web App (PWA) mượt như app thật trong 1 chạm, hoặc tự đóng gói file .apk rồi đặt vào downloads/mathtutor-android.apk.')
          )
        ),
        h('div', { class: 'mtdl-actions' },
          apkReady
            ? h('button', {
                type: 'button',
                class: 'btn pri',
                onclick: function () {
                  openDownloadUrl(dlHref, 'MathTutor-v' + ver + '-android.apk');
                  if (window.App && App.toast) App.toast('Đang tải MathTutor-android.apk…', 'ok');
                }
              }, ic('download'), 'Tải file APK (' + 'v' + ver + ')')
            : h('button', {
                type: 'button',
                class: 'btn',
                onclick: function () {
                  if (window.App && App.toast) App.toast('Chưa có file .apk trên server. Hãy build bằng `npm --prefix mobile run build:android:apk` và đặt vào `downloads/mathtutor-android.apk` hoặc điền `MT_CONFIG.androidApkUrl`.', 'err');
                }
              }, ic('download'), 'Kiểm tra file APK'),
          deferredInstallPrompt
            ? h('button', {
                type: 'button',
                class: 'btn' + (apkReady ? '' : ' pri'),
                onclick: function () {
                  var p = deferredInstallPrompt;
                  deferredInstallPrompt = null;
                  p.prompt();
                }
              }, ic('smartphone'), 'Cài nhanh Web App (PWA)')
            : null
        )
      ));

      panel.appendChild(h('div', { class: 'mtdl-steps' },
        h('b', null, 'Hướng dẫn cài đặt trên Android:'),
        h('ol', { class: 'mtdl-ol' },
          h('li', null, 'Bấm ', h('b', null, 'Tải file APK'), ' ở trên để lưu ', h('code', null, 'MathTutor-android.apk'), ' về máy.'),
          h('li', null, 'Mở tệp vừa tải trong thông báo hoặc ứng dụng ', h('b', null, 'Tệp (Files)'), '.'),
          h('li', null, 'Nếu máy hỏi bảo mật, bật ', h('b', null, 'Cho phép cài ứng dụng không xác định'), ' rồi nhấn ', h('b', null, 'Cài đặt'), '.')
        ),
        !apkReady ? h('div', { class: 'mtdl-dev-note small muted' },
          'Dành cho quản trị viên: build file APK bằng lệnh ', h('code', null, 'npm --prefix mobile run build:android:apk'),
          ', sau đó lưu vào ', h('code', null, 'downloads/mathtutor-android.apk'),
          ' hoặc dán link tải vào ', h('code', null, 'config.js (androidApkUrl)'), ' / biến ', h('code', null, 'ANDROID_APK_URL'), '.'
        ) : null
      ));
    }

    function renderIosTab() {
      var sIos = state.serverInfo && state.serverInfo.ios;
      var ipaReady = endpoints.itmsUrl || (sIos && sIos.itmsUrl);

      if (envInfo.os === 'ios' && !envInfo.isSafari) {
        panel.appendChild(h('div', { class: 'alert info small', style: { marginBottom: '10px' } },
          'Mẹo iPhone/iPad: Hãy mở trang này bằng trình duyệt ', h('b', null, 'Safari'), ' để iOS cho phép tải & cài đặt hồ sơ ', h('code', null, '.mobileconfig'), ' trực tiếp!'
        ));
      }

      var presetSel = h('select', {
        class: 'mtdl-select',
        'aria-label': 'Chọn máy chủ DNS mã hóa cho iOS',
        onchange: function (e) { state.dnsPreset = e.target.value; renderPanel(); }
      }, [
        ['cloudflare', 'Cloudflare 1.1.1.1 (Khuyên dùng · Nhanh & Riêng tư)'],
        ['google', 'Google Public DNS (8.8.8.8)'],
        ['adguard', 'AdGuard DNS (Chặn quảng cáo & theo dõi)'],
        ['custom', 'Tự nhập máy chủ DoH (https://...)'],
      ].map(function (it) {
        return h('option', { value: it[0], selected: state.dnsPreset === it[0] }, it[1]);
      }));

      var customInp = state.dnsPreset === 'custom'
        ? h('input', {
            type: 'url',
            class: 'mtdl-input',
            placeholder: 'https://dns.example.com/dns-query',
            value: state.customDoh,
            oninput: function (e) { state.customDoh = e.target.value; }
          })
        : null;

      panel.appendChild(h('div', { class: 'mtdl-hero-card' },
        h('div', { class: 'mtdl-badges' },
          h('span', { class: 'tag ok' }, 'Không cần App Store'),
          h('span', { class: 'tag' }, 'iOS 14+ DoH DNS + Web App')
        ),
        h('h4', { class: 'mtdl-title' }, 'Cài App Web + DNS mã hóa về iPhone / iPad'),
        h('p', { class: 'small muted' }, 'Tải hồ sơ cấu hình Apple (.mobileconfig) để đưa biểu tượng MathTutor toàn màn hình ra Màn hình chính, kèm tùy chọn DNS-over-HTTPS giúp truy cập web học tập ổn định và nhanh hơn.'),
        h('div', { class: 'mtdl-field' },
          h('label', { class: 'small' }, h('b', null, 'Máy chủ DNS mã hóa (DoH) kèm theo:')),
          presetSel,
          customInp
        ),
        h('div', { class: 'mtdl-actions' },
          h('button', {
            type: 'button',
            class: 'btn pri',
            onclick: function () { triggerIosProfile(true, true); }
          }, ic('shield'), 'Tải App Web + DNS iOS (.mobileconfig)'),
          h('button', {
            type: 'button',
            class: 'btn',
            onclick: function () { triggerIosProfile(false, true); }
          }, ic('download'), 'Chỉ tải App Web iOS (.mobileconfig)'),
          h('button', {
            type: 'button',
            class: 'btn',
            onclick: function () { triggerIosProfile(true, false); }
          }, ic('shield'), 'Chỉ tải DNS mã hóa iOS (.mobileconfig)'),
          ipaReady
            ? h('a', { class: 'btn', href: ipaReady }, ic('smartphone'), 'Cài bản Native (.ipa)')
            : null
        )
      ));

      panel.appendChild(h('div', { class: 'mtdl-steps' },
        h('b', null, 'Cách cài đặt hồ sơ .mobileconfig trên iOS:'),
        h('ol', { class: 'mtdl-ol' },
          h('li', null, 'Mở bằng ', h('b', null, 'Safari'), ' và bấm nút tải ở trên → chọn ', h('b', null, 'Cho phép (Allow)'), '.'),
          h('li', null, 'Mở ứng dụng ', h('b', null, 'Cài đặt (Settings)'), ' → bấm vào dòng ', h('b', null, 'Đã tải về hồ sơ (Profile Downloaded)'), ' ngay đầu trang (hoặc ', h('i', null, 'Cài đặt chung → VPN & Quản lý thiết bị'), ').'),
          h('li', null, 'Nhấn ', h('b', null, 'Cài đặt (Install)'), ' → nhập mật khẩu máy → biểu tượng ', h('b', null, 'MathTutor'), ' sẽ xuất hiện ngay trên Màn hình chính.')
        ),
        h('div', { class: 'small muted', style: { marginTop: '6px' } },
          'Hoặc cài nhanh không dùng hồ sơ: trong Safari bấm nút ', h('b', null, 'Chia sẻ (Share)'), ' → chọn ', h('b', null, 'Thêm vào MH chính (Add to Home Screen)'), '.'
        )
      ));
    }

    function renderDnsTab() {
      var dnsData = buildDnsRecordsForDomain(state.domain);
      var domInput = h('input', {
        type: 'text',
        class: 'mtdl-input',
        value: state.domain,
        placeholder: 'onthitoan.vn hoặc app.onthitoan.vn',
        oninput: function (e) { state.domain = e.target.value; }
      });

      panel.appendChild(h('div', { class: 'mtdl-hero-card' },
        h('h4', { class: 'mtdl-title' }, 'Tạo DNS tên miền riêng để cài App Web về iOS & Android'),
        h('p', { class: 'small muted' }, 'iOS Safari & cài đặt OTA bắt buộc kết nối HTTPS có tên miền hợp lệ. Nhập tên miền của bạn để lấy đúng bản ghi DNS trỏ về máy chủ (Vercel / Cloudflare) và link cài iOS / Android.'),
        h('div', { class: 'mtdl-domain-row' },
          domInput,
          h('button', {
            type: 'button',
            class: 'btn pri',
            onclick: function () { renderPanel(); }
          }, ic('refresh'), 'Tạo bản ghi DNS')
        )
      ));

      if (!dnsData.ok) {
        panel.appendChild(h('div', { class: 'alert warn small' }, dnsData.reason));
        return;
      }

      var recRows = dnsData.records.map(function (r) {
        return h('div', { class: 'mtdl-rec-row' },
          h('span', { class: 'mtdl-rec-type' }, r.type),
          h('div', { class: 'mtdl-rec-info' },
            h('div', null, h('b', null, 'Host: '), h('code', null, r.host), '  →  ', h('b', null, 'Giá trị: '), h('code', null, r.value)),
            h('div', { class: 'small muted' }, r.note)
          ),
          h('button', { type: 'button', class: 'btn sm', onclick: function () { copyText(r.value); } }, 'Chép')
        );
      });

      var linkList = [
        ['App Web iOS (.mobileconfig)', dnsData.urls.iosProfileUrl],
        ['App Web + DNS mã hóa iOS (.mobileconfig)', dnsData.urls.iosDnsProfileUrl],
        ['File cài đặt Android (.apk)', dnsData.urls.androidApkUrl],
      ].map(function (it) {
        return h('div', { class: 'mtdl-link-row' },
          h('div', { class: 'mtdl-link-meta' },
            h('b', { class: 'small' }, it[0]),
            h('code', { class: 'mtdl-url-code' }, it[1])
          ),
          h('button', { type: 'button', class: 'btn sm', onclick: function () { copyText(it[1]); } }, 'Chép link')
        );
      });

      panel.appendChild(h('div', { class: 'mtdl-steps' },
        h('b', null, '1. Bản ghi DNS cần thêm tại Cloudflare / Nhà đăng ký tên miền:'),
        h('div', { class: 'mtdl-rec-list' }, recRows),
        h('b', { style: { display: 'block', marginTop: '12px' } }, '2. Đường dẫn chia sẻ cài App trực tiếp trên tên miền ', dnsData.domain, ':'),
        h('div', { class: 'mtdl-rec-list' }, linkList)
      ));
    }

    function renderPanel() {
      panel.innerHTML = '';
      if (state.tab === 'android') renderAndroidTab();
      else if (state.tab === 'ios') renderIosTab();
      else renderDnsTab();
    }

    renderTabs();
    renderPanel();

    fetch(endpoints.infoUrl, { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        state.infoLoaded = true;
        if (data && data.ok) {
          state.backendOnline = true;
          state.serverInfo = data;
          if (!cfg.iosAppDomain && data.dns && data.dns.ok && data.dns.domain) {
            state.domain = data.dns.domain;
          }
          renderPanel();
        }
      })
      .catch(function () { state.infoLoaded = true; });

    return wrap;
  }

  function openModal(initialTab) {
    if (!(window.App && App.modal)) return null;
    return App.modal('Tải App Android (.apk) & iOS (App Web / DNS)', createBodyEl(initialTab), [
      { label: 'Đóng', cls: 'pri' },
    ]);
  }

  if (browserWin && browserWin.App && typeof browserWin.App.route === 'function') {
    browserWin.App.route('/download', function () {
      var h = browserWin.App.h;
      return h('div', { class: 'page-download' },
        h('div', { class: 'card' },
          h('h1', { style: { marginTop: 0 } }, 'Tải ứng dụng MathTutor (Android & iOS)'),
          createBodyEl()
        )
      );
    });
  }

  return {
    DNS_PRESETS: DNS_PRESETS,
    detectDeviceKind: detectDeviceKind,
    resolveDownloadEndpoints: resolveDownloadEndpoints,
    buildClientIosMobileConfig: buildClientIosMobileConfig,
    buildDnsRecordsForDomain: buildDnsRecordsForDomain,
    buildItmsUrl: buildItmsUrl,
    openModal: openModal,
  };
});
