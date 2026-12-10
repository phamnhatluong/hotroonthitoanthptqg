'use strict';

const PLACEHOLDER_HOSTS = new Set([
  'your-mathtutor-site.vercel.app',
  'your-app.vercel.app',
  'example.com',
  'www.example.com',
]);

const IN_APP_EXTERNAL_HOST_PATTERNS = [
  /^accounts\.google\.com$/i,
  /^appleid\.apple\.com$/i,
  /^auth\.firebase\.com$/i,
  /\.firebaseapp\.com$/i,
  /\.web\.app$/i,
  /\.googleapis\.com$/i,
  /\.gstatic\.com$/i,
  /\.google\.com$/i,
  /^open\.spotify\.com$/i,
];

/**
 * Validates and normalizes EXPO_PUBLIC_APP_URL for the native WebView container.
 */
function normalizeAppUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      url: '',
      origin: '',
      reason: 'Chưa cấu hình EXPO_PUBLIC_APP_URL trong mobile/.env.',
    };
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return {
      ok: false,
      url: '',
      origin: '',
      reason: 'EXPO_PUBLIC_APP_URL phải bắt đầu bằng https:// hoặc http://.',
    };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return {
      ok: false,
      url: '',
      origin: '',
      reason: 'EXPO_PUBLIC_APP_URL không đúng định dạng URL hợp lệ.',
    };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      url: '',
      origin: '',
      reason: 'Chỉ hỗ trợ giao thức http:// hoặc https://.',
    };
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || PLACEHOLDER_HOSTS.has(host)) {
    return {
      ok: false,
      url: '',
      origin: '',
      reason: 'EXPO_PUBLIC_APP_URL vẫn đang là địa chỉ mẫu. Hãy thay bằng URL MathTutor thật trong mobile/.env.',
    };
  }
  return {
    ok: true,
    url: parsed.href,
    origin: parsed.origin,
    reason: '',
  };
}

/**
 * Decides whether a navigation target should stay inside WebView or open in external browser.
 */
function isInAppNavigationUrl(targetUrl, appOrigin) {
  const s = String(targetUrl || '').trim();
  if (!s) return false;
  if (s === 'about:blank' || s.startsWith('blob:') || s.startsWith('data:')) {
    return true;
  }
  let parsed;
  try {
    parsed = new URL(s);
  } catch (_) {
    return false;
  }
  if (appOrigin && parsed.origin === appOrigin) {
    return true;
  }
  const host = parsed.hostname.toLowerCase();
  for (let i = 0; i < IN_APP_EXTERNAL_HOST_PATTERNS.length; i++) {
    if (IN_APP_EXTERNAL_HOST_PATTERNS[i].test(host)) {
      return true;
    }
  }
  return false;
}

/**
 * Builds the pre-content-load bridge script unifying MathTutor web UI with Expo WebView.
 */
function buildInjectedBridgeScript() {
  return `(function () {
  if (window.__MT_EXPO_BRIDGE_INSTALLED__) return true;
  window.__MT_EXPO_BRIDGE_INSTALLED__ = true;
  window.MT_EXPO_APP = true;
  window.MT_PAKEPLUS = true;

  var root = document.documentElement;
  if (root) {
    root.setAttribute('data-app-shell', 'expo');
  }

  function post(payload) {
    try {
      if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    } catch (_) {}
  }

  function syncTheme() {
    try {
      var r = document.documentElement;
      var body = document.body;
      var themeAttr = r ? r.getAttribute('data-theme') : '';
      var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      var dark = themeAttr ? themeAttr === 'dark' : !!(body && body.classList.contains('dark')) || prefersDark;
      var bg = '';
      if (body && window.getComputedStyle) {
        bg = window.getComputedStyle(body).backgroundColor || '';
      }
      if (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') {
        bg = dark ? '#0f172a' : '#f8fafc';
      }
      post({ type: 'theme', dark: !!dark, bg: bg });
    } catch (_) {}
  }

  window.__MT_HANDLE_NATIVE_BACK__ = function () {
    var handled = false;
    try {
      if (window.MTMobileShell && typeof window.MTMobileShell.dismissTopOverlay === 'function') {
        handled = !!window.MTMobileShell.dismissTopOverlay(document);
      }
    } catch (_) {}
    post({ type: 'backResult', handled: handled });
    return handled;
  };

  var lastTouchEnd = 0;
  document.addEventListener('touchend', function (e) {
    var now = Date.now();
    var t = e.target;
    var tag = t && t.tagName ? t.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      lastTouchEnd = now;
      return;
    }
    if (now - lastTouchEnd <= 280) {
      e.preventDefault();
    }
    lastTouchEnd = now;
  }, { passive: false });

  function startObserver() {
    syncTheme();
    try {
      var obs = new MutationObserver(syncTheme);
      if (document.documentElement) {
        obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
      }
      if (document.body) {
        obs.observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
      }
    } catch (_) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  } else {
    startObserver();
  }
  window.addEventListener('load', syncTheme, { once: true });
  return true;
})();`;
}

module.exports = {
  normalizeAppUrl,
  isInAppNavigationUrl,
  buildInjectedBridgeScript,
};
