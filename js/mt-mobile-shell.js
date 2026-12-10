/* MTMobileShell — Thích ứng đa nền tảng di động (Android · iOS · PakePlus WebView · PWA).
   - Phát hiện môi trường (platform: ios | android | desktop, shell: pakeplus | pwa | web)
   - Điều phối URL máy chủ /ai & /music khi đóng gói tĩnh (`MT_CONFIG.apiBaseUrl`)
   - Đồng bộ VisualViewport khi bàn phím ảo bật (`--vvh`, `body.kb`) & đóng modal/sheet mượt trên Back/Escape
   - Đăng ký Service Worker an toàn khi chạy qua HTTPS/localhost (bỏ qua tauri:/capacitor:/file:) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(null);
  else root.MTMobileShell = factory(root);
})(typeof self !== 'undefined' ? self : this, function (browserWin) {
  'use strict';

  function detectEnvironment(win) {
    win = win || browserWin || {};
    var nav = win.navigator || {};
    var ua = String(nav.userAgent || '');
    var maxTp = Number(nav.maxTouchPoints || 0);
    var platformStr = String(nav.platform || '');
    var loc = win.location || {};
    var proto = String(loc.protocol || '');
    var host = String(loc.hostname || '').toLowerCase();

    var isIos = /iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(platformStr) && maxTp > 1);
    var isAndroid = !isIos && /Android/i.test(ua);
    var platform = isIos ? 'ios' : (isAndroid ? 'android' : 'desktop');

    var isLocalWebView =
      proto === 'tauri:' ||
      proto === 'capacitor:' ||
      proto === 'ionic:' ||
      proto === 'file:' ||
      host === 'tauri.localhost';

    var isExpo = !!(win.MT_EXPO_APP || win.ReactNativeWebView);

    var isPakePlus = !!(
      win.MT_PAKEPLUS ||
      win.__TAURI__ ||
      win.__TAURI_INTERNALS__ ||
      /PakePlus/i.test(ua) ||
      proto === 'tauri:' ||
      host === 'tauri.localhost'
    );

    var isStandalone = false;
    try {
      if (nav.standalone === true) isStandalone = true;
      else if (typeof win.matchMedia === 'function') {
        if (win.matchMedia('(display-mode: standalone)').matches || win.matchMedia('(display-mode: fullscreen)').matches) {
          isStandalone = true;
        }
      }
    } catch (_) {}

    var shell = isExpo ? 'expo' : (isPakePlus ? 'pakeplus' : (isStandalone ? 'pwa' : 'web'));
    var isTouch = maxTp > 0 || isIos || isAndroid;

    return {
      platform: platform,
      shell: shell,
      isTouch: !!isTouch,
      isLocalWebView: !!isLocalWebView,
      isExpo: !!isExpo,
      isPakePlus: !!isPakePlus,
      isStandalone: !!isStandalone,
    };
  }

  function resolveApiBase(cfg, loc) {
    cfg = cfg || (browserWin && browserWin.MT_CONFIG) || {};
    var raw = String(cfg.apiBaseUrl || '').trim();
    if (/^https?:\/\//i.test(raw)) return raw.replace(/\/+$/, '');
    if (loc && typeof loc.origin === 'string' && /^https?:$/i.test(String(loc.protocol || ''))) {
      var h = String(loc.hostname || '').toLowerCase();
      if (h && h !== 'tauri.localhost') return '';
    }
    return '';
  }

  function buildEndpointUrl(kind, cfg, loc) {
    cfg = cfg || (browserWin && browserWin.MT_CONFIG) || {};
    var aiProxy = String(cfg.aiProxyUrl || '').trim();
    var musicProxy = String(cfg.musicProxyUrl || '').trim();
    var apiBase = resolveApiBase(cfg, loc);

    if (kind === 'ai') {
      if (aiProxy) return aiProxy.replace(/\/+$/, '');
      return apiBase ? (apiBase + '/ai') : '/ai';
    }
    if (kind === 'music') {
      if (musicProxy) return musicProxy.replace(/\/+$/, '');
      if (apiBase) return apiBase + '/music';
      if (/^https?:\/\//i.test(aiProxy)) return aiProxy.replace(/\/ai\/?$/, '/music');
      return '/music';
    }
    return apiBase || '';
  }

  function dismissTopOverlay(doc) {
    if (!doc) return false;
    var lb = doc.querySelector('.lightbox');
    if (lb) { lb.click(); return true; }
    var mb = doc.querySelector('.modal-bg');
    if (mb) {
      var cancelBtn = mb.querySelector('.acts button');
      if (cancelBtn) cancelBtn.click();
      else mb.click();
      return true;
    }
    var sb = doc.querySelector('.sheet-bg');
    if (sb) { sb.click(); return true; }
    var mp = doc.getElementById('mt-music-panel');
    if (mp && mp.classList.contains('is-open')) {
      var closeBtn = mp.querySelector('.mt-music-head .hbtn');
      if (closeBtn) closeBtn.click();
      return true;
    }
    return false;
  }

  function init(win) {
    win = win || browserWin;
    if (!win || !win.document || win.__MT_MOBILE_SHELL_INITED__) return null;
    win.__MT_MOBILE_SHELL_INITED__ = true;

    var doc = win.document;
    var rootEl = doc.documentElement;
    var env = detectEnvironment(win);

    if (rootEl) {
      rootEl.setAttribute('data-platform', env.platform);
      rootEl.setAttribute('data-app-shell', env.shell);
      if (env.isTouch) rootEl.setAttribute('data-touch', '1');
    }

    // VisualViewport keyboard tracking (`--vvh` + `body.kb`)
    var vv = win.visualViewport;
    var baseH = Math.max(win.innerHeight || 0, (vv && vv.height) || 0);
    function syncViewport() {
      var curH = (vv && vv.height) || win.innerHeight || baseH;
      if (curH > baseH) baseH = curH;
      if (rootEl && curH > 0) {
        rootEl.style.setProperty('--vvh', Math.round(curH) + 'px');
      }
      var active = doc.activeElement;
      var isField = !!(active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) &&
        ['checkbox', 'radio', 'range', 'button', 'submit', 'file', 'color'].indexOf((active.type || '').toLowerCase()) < 0);
      var kbOpen = isField && baseH > 0 && (baseH - curH) > 140;
      if (doc.body) doc.body.classList.toggle('kb', kbOpen);
      if (kbOpen && active && typeof active.scrollIntoView === 'function') {
        setTimeout(function () {
          try { active.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
        }, 60);
      }
    }

    if (vv && typeof vv.addEventListener === 'function') {
      vv.addEventListener('resize', syncViewport);
      vv.addEventListener('scroll', syncViewport);
    }
    win.addEventListener('resize', syncViewport);
    win.addEventListener('orientationchange', function () {
      baseH = win.innerHeight || 0;
      setTimeout(syncViewport, 180);
    });
    doc.addEventListener('focusin', function () { setTimeout(syncViewport, 80); });
    doc.addEventListener('focusout', function () {
      setTimeout(function () {
        if (doc.body && !(doc.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(doc.activeElement.tagName))) {
          doc.body.classList.remove('kb');
        }
        syncViewport();
      }, 120);
    });
    syncViewport();

    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') dismissTopOverlay(doc);
    });

    // Safe Service Worker registration only over HTTPS or localhost web origin
    var loc = win.location || {};
    var canRegisterSw = (
      (loc.protocol === 'https:' || loc.hostname === 'localhost' || loc.hostname === '127.0.0.1') &&
      loc.hostname !== 'tauri.localhost' &&
      win.navigator &&
      'serviceWorker' in win.navigator
    );
    if (canRegisterSw) {
      var doReg = function () {
        win.navigator.serviceWorker.register('./sw.js').catch(function () {});
      };
      if (doc.readyState === 'complete') doReg();
      else win.addEventListener('load', doReg, { once: true });
    }

    return env;
  }

  if (browserWin && browserWin.document) {
    init(browserWin);
  }

  return {
    detectEnvironment: detectEnvironment,
    resolveApiBase: resolveApiBase,
    buildEndpointUrl: buildEndpointUrl,
    dismissTopOverlay: dismissTopOverlay,
    init: init,
  };
});
