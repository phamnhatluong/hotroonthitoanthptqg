/* Lucian UX/UI Prompt #479 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#479 */
/*
 * MTUserPalette — Hệ thống tùy chỉnh màu sắc cá nhân riêng biệt cho từng người dùng (`uid`).
 *  - Cô lập theo từng tài khoản (`mt_user_palette_<uid>`, khách `mt_user_palette_guest`) + đồng bộ đám mây Firebase (`users/{uid}/progress/main`).
 *  - Tự động tính toán sắc độ thích ứng Sáng / Tối đạt chuẩn tương phản chữ WCAG AA (>= 4.6:1) & đồng bộ HUD Thế giới 3D (`--mc-accent*`).
 *  - Tích hợp bộ chọn màu HSV + #HEX từ Lucian UX/UI #479 cùng 6 bảng màu Học Đường tuyển chọn.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(null);
  } else {
    root.MTUserPalette = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (browserWin) {
  'use strict';

  var STORAGE_PREFIX = 'mt_user_palette_';
  var LAST_UID_KEY = 'mt_user_palette_last_uid';
  var DEFAULT_PRIMARY = '#1B5E43';
  var DEFAULT_SECONDARY = '#1D4ED8';

  var PRESETS = [
    {
      id: 'bang-xanh',
      name: 'Bảng Xanh Lớp Học',
      sub: 'Mặc định · Phấn trắng bảng xanh',
      primary: '#1B5E43',
      secondary: '#1D4ED8',
      isDefault: true
    },
    {
      id: 'but-bi-xanh',
      name: 'Bút Bi Xanh Cổ Điển',
      sub: 'Mực bút bi trên giấy kẻ ngang',
      primary: '#1D4ED8',
      secondary: '#0F766E',
      isDefault: false
    },
    {
      id: 'phuong-do',
      name: 'Phượng Đỏ Mùa Thi',
      sub: 'Hoa phượng vĩ & nắng tháng Sáu',
      primary: '#BE123C',
      secondary: '#B45309',
      isDefault: false
    },
    {
      id: 'go-thu-vien',
      name: 'Gỗ Nâu Thư Viện',
      sub: 'Bàn gỗ sồi & bìa sách giáo khoa',
      primary: '#854D0E',
      secondary: '#1B5E43',
      isDefault: false
    },
    {
      id: 'lam-chuyen-toan',
      name: 'Lam Đậm Chuyên Toán',
      sub: 'Xanh đề Olympic & compa thép',
      primary: '#0369A1',
      secondary: '#1E40AF',
      isDefault: false
    },
    {
      id: 'muc-tim',
      name: 'Mực Tím Học Trò',
      sub: 'Lưu bút mực tím viết tay',
      primary: '#6D28D9',
      secondary: '#0F766E',
      isDefault: false
    }
  ];

  var QUICK_SWATCHES = ['1B5E43', '1D4ED8', 'BE123C', '854D0E'];

  var CUSTOM_CSS_VARS = [
    '--ux-accent',
    '--ux-accent-2',
    '--ux-accent-soft',
    '--ux-accent-ink',
    '--ux-grad',
    '--accent',
    '--accent-hover',
    '--accent-ink',
    '--accent-soft',
    '--accent2',
    '--accent2-soft',
    '--focus',
    '--aurora',
    '--sc-hero-bg',
    '--sc-hero-btn-fg',
    '--sc-cover-bg',
    '--mc-accent',
    '--mc-accent-hover',
    '--mc-accent-bright',
    '--mc-accent-soft',
    '--mc-accent-border',
    '--mc-accent-ink',
    '--mc-bar-grad'
  ];

  // =========================================================================
  // 1. Pure Color Space & WCAG AA Contrast Mathematics
  // =========================================================================
  function sanitizeHex(input, fallback) {
    if (typeof input !== 'string') return fallback || null;
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
    if (!m) return fallback || null;
    var s = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    return '#' + s.toUpperCase();
  }

  function hexToRgb(hex) {
    var clean = sanitizeHex(hex, DEFAULT_PRIMARY).slice(1);
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16)
    ];
  }

  function rgbToHex(rgb) {
    return '#' + rgb.map(function (v) {
      var c = Math.max(0, Math.min(255, Math.round(Number(v) || 0)));
      return ('0' + c.toString(16)).slice(-2).toUpperCase();
    }).join('');
  }

  function hsvToRgb(h, s, v) {
    h = ((Number(h) || 0) % 360 + 360) % 360;
    s = Math.max(0, Math.min(1, Number(s) || 0));
    v = Math.max(0, Math.min(1, Number(v) || 0));
    var f = function (n) {
      var k = (n + h / 60) % 6;
      return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    };
    return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)];
  }

  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
    if (d) {
      h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    }
    return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx];
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    var h = 0, s = 0, l = (mx + mn) / 2;
    if (mx !== mn) {
      var d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      switch (mx) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h /= 6;
    }
    return [h * 360, s, l];
  }

  function hslToRgb(h, s, l) {
    h = (((Number(h) || 0) % 360) + 360) % 360 / 360;
    s = Math.max(0, Math.min(1, Number(s) || 0));
    l = Math.max(0, Math.min(1, Number(l) || 0));
    if (s === 0) {
      var gray = Math.round(l * 255);
      return [gray, gray, gray];
    }
    var hue2rgb = function (p, q, t) {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    var p = 2 * l - q;
    return [
      Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
      Math.round(hue2rgb(p, q, h) * 255),
      Math.round(hue2rgb(p, q, h - 1 / 3) * 255)
    ];
  }

  function relativeLuminance(hexOrRgb) {
    var rgb = Array.isArray(hexOrRgb) ? hexOrRgb : hexToRgb(hexOrRgb);
    var lin = rgb.map(function (v) {
      var x = v / 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }

  function contrastRatio(c1, c2) {
    var l1 = relativeLuminance(c1);
    var l2 = relativeLuminance(c2);
    var hi = Math.max(l1, l2);
    var lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }

  function minContrastAgainstAll(hex, bgList) {
    var min = Infinity;
    for (var i = 0; i < bgList.length; i++) {
      var r = contrastRatio(hex, bgList[i]);
      if (r < min) min = r;
    }
    return min;
  }

  function ensureContrastAgainst(hex, bgList, minRatio, direction) {
    var clean = sanitizeHex(hex, DEFAULT_PRIMARY);
    if (minContrastAgainstAll(clean, bgList) >= minRatio) return clean;

    var rgb = hexToRgb(clean);
    var hsl = rgbToHsl(rgb[0], rgb[1], rgb[2]);
    var h = hsl[0];
    var s = hsl[1];
    var l = hsl[2];

    if (direction === 'darken') {
      var lo = 0.04, hi = l, bestDark = rgbToHex(hslToRgb(h, s, 0.16));
      for (var i = 0; i < 20; i++) {
        var mid = (lo + hi) / 2;
        var cand = rgbToHex(hslToRgb(h, s, mid));
        if (minContrastAgainstAll(cand, bgList) >= minRatio) {
          bestDark = cand;
          lo = mid;
        } else {
          hi = mid;
        }
      }
      return bestDark;
    }

    // direction === 'lighten' (for dark surfaces)
    var sLift = s > 0.06 ? Math.min(0.92, Math.max(0.45, s)) : s;
    var loL = l, hiL = 0.95, bestLight = rgbToHex(hslToRgb(h, sLift, 0.78));
    for (var j = 0; j < 20; j++) {
      var midL = (loL + hiL) / 2;
      var candL = rgbToHex(hslToRgb(h, sLift, midL));
      if (minContrastAgainstAll(candL, bgList) >= minRatio) {
        bestLight = candL;
        hiL = midL;
      } else {
        loL = midL;
      }
    }
    return bestLight;
  }

  function shiftLightness(hex, deltaL, clampMin, clampMax) {
    var rgb = hexToRgb(hex);
    var hsl = rgbToHsl(rgb[0], rgb[1], rgb[2]);
    var nextL = Math.max(clampMin !== undefined ? clampMin : 0.05, Math.min(clampMax !== undefined ? clampMax : 0.95, hsl[2] + deltaL));
    return rgbToHex(hslToRgb(hsl[0], hsl[1], nextL));
  }

  function bestInkOn(bgHex) {
    var vsWhite = contrastRatio(bgHex, '#FFFFFF');
    var vsDark = contrastRatio(bgHex, '#081C15');
    return vsWhite >= vsDark ? '#FFFFFF' : '#081C15';
  }

  function rgbaStr(hex, alpha) {
    var rgb = hexToRgb(hex);
    return 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + alpha + ')';
  }

  function findMatchingPreset(primary, secondary) {
    var p = sanitizeHex(primary, DEFAULT_PRIMARY);
    var s = sanitizeHex(secondary, DEFAULT_SECONDARY);
    for (var i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].primary === p && PRESETS[i].secondary === s) return PRESETS[i];
    }
    return null;
  }

  function createDefaultPalette() {
    return {
      custom: false,
      presetId: 'bang-xanh',
      primary: DEFAULT_PRIMARY,
      secondary: DEFAULT_SECONDARY,
      boardTint: true,
      hudSync: true,
      updatedAt: 0
    };
  }

  function normalizePaletteConfig(raw) {
    var def = createDefaultPalette();
    if (!raw || typeof raw !== 'object') return def;

    var primary = sanitizeHex(raw.primary, DEFAULT_PRIMARY);
    var secondary = sanitizeHex(raw.secondary, DEFAULT_SECONDARY);
    var boardTint = raw.boardTint !== false;
    var hudSync = raw.hudSync !== false;
    var matched = findMatchingPreset(primary, secondary);
    var presetId = matched ? matched.id : 'custom';
    var isDefaultExact = (
      primary === DEFAULT_PRIMARY &&
      secondary === DEFAULT_SECONDARY &&
      boardTint === true &&
      hudSync === true
    );
    var custom = raw.custom !== undefined ? (!!raw.custom && !isDefaultExact) : !isDefaultExact;

    if (!custom) {
      return {
        custom: false,
        presetId: 'bang-xanh',
        primary: DEFAULT_PRIMARY,
        secondary: DEFAULT_SECONDARY,
        boardTint: true,
        hudSync: true,
        updatedAt: Math.max(0, Math.round(Number(raw.updatedAt) || 0))
      };
    }

    return {
      custom: true,
      presetId: presetId,
      primary: primary,
      secondary: secondary,
      boardTint: boardTint,
      hudSync: hudSync,
      updatedAt: Math.max(0, Math.round(Number(raw.updatedAt) || 0))
    };
  }

  /**
   * Computes a complete map of CSS custom properties for the given theme ('light' | 'dark').
   * Guarantees >= 4.5:1 WCAG AA contrast for accent text/links on surfaces AND button labels!
   */
  function deriveThemeTokens(rawConfig, themeMode) {
    var cfg = normalizePaletteConfig(rawConfig);
    var isDark = themeMode === 'dark';
    var lightSurfaces = ['#F7F8F5', '#FFFFFF', '#EDF2EE'];
    var darkSurfaces = ['#0F1915', '#16241E', '#1E3028'];

    var lightAccent = ensureContrastAgainst(cfg.primary, lightSurfaces, 4.6, 'darken');
    var lightSecondary = ensureContrastAgainst(cfg.secondary, lightSurfaces, 4.5, 'darken');
    var darkAccent = ensureContrastAgainst(cfg.primary, darkSurfaces, 4.8, 'lighten');
    var darkSecondary = ensureContrastAgainst(cfg.secondary, darkSurfaces, 4.6, 'lighten');

    var activeAccent = isDark ? darkAccent : lightAccent;
    var activeSecondary = isDark ? darkSecondary : lightSecondary;
    var activeInk = bestInkOn(activeAccent);
    var activeHover = isDark
      ? shiftLightness(activeAccent, 0.07, 0.35, 0.93)
      : shiftLightness(activeAccent, -0.07, 0.08, 0.65);

    var pRgb = hexToRgb(cfg.primary);
    var pHsl = rgbToHsl(pRgb[0], pRgb[1], pRgb[2]);
    var sRgb = hexToRgb(cfg.secondary);
    var sHsl = rgbToHsl(sRgb[0], sRgb[1], sRgb[2]);

    var gradMid = rgbToHex(hslToRgb(pHsl[0], Math.min(0.85, Math.max(0.30, pHsl[1])), isDark ? 0.30 : 0.28));
    var gradStart = ensureContrastAgainst(cfg.primary, ['#FFFFFF'], 4.6, 'darken');
    var gradEnd = ensureContrastAgainst(cfg.secondary, ['#FFFFFF'], 4.5, 'darken');

    var vars = {
      '--ux-accent': activeAccent,
      '--ux-accent-2': activeSecondary,
      '--ux-accent-soft': rgbaStr(activeAccent, isDark ? 0.15 : 0.12),
      '--ux-accent-ink': activeInk,
      '--ux-grad': 'linear-gradient(125deg, ' + gradStart + ', ' + gradMid + ' 58%, ' + gradEnd + ')',
      '--accent': activeAccent,
      '--accent-hover': activeHover,
      '--accent-ink': activeInk,
      '--accent-soft': rgbaStr(activeAccent, isDark ? 0.15 : 0.12),
      '--accent2': activeSecondary,
      '--accent2-soft': rgbaStr(activeSecondary, isDark ? 0.14 : 0.11),
      '--focus': '0 0 0 3px ' + rgbaStr(activeAccent, isDark ? 0.34 : 0.28),
      '--aurora': 'radial-gradient(56% 42% at 88% -6%, ' + rgbaStr(activeAccent, isDark ? 0.09 : 0.07) + ', transparent 62%), ' +
                  'radial-gradient(46% 36% at -4% 28%, ' + rgbaStr(activeSecondary, isDark ? 0.06 : 0.05) + ', transparent 62%)'
    };

    if (cfg.boardTint) {
      var boardSat = pHsl[1] > 0.05 ? Math.min(0.68, Math.max(0.28, pHsl[1])) : 0.08;
      var b1 = rgbToHex(hslToRgb(pHsl[0], boardSat, isDark ? 0.18 : 0.23));
      var b2 = rgbToHex(hslToRgb(pHsl[0], boardSat, isDark ? 0.13 : 0.18));
      var b3 = rgbToHex(hslToRgb(pHsl[0], boardSat, isDark ? 0.09 : 0.13));
      var btnFg = ensureContrastAgainst(rgbToHex(hslToRgb(pHsl[0], Math.min(0.76, boardSat + 0.08), 0.20)), ['#FFFEFA', '#FAF6EC'], 7.0, 'darken');
      var cMid = rgbToHex(hslToRgb((pHsl[0] + sHsl[0]) / 2, Math.max(0.28, (boardSat + sHsl[1]) / 2), isDark ? 0.19 : 0.24));
      var cEnd = rgbToHex(hslToRgb(sHsl[0], Math.min(0.75, Math.max(0.28, sHsl[1])), isDark ? 0.24 : 0.32));
      vars['--sc-hero-bg'] = 'linear-gradient(145deg, ' + b1 + ' 0%, ' + b2 + ' 62%, ' + b3 + ' 100%)';
      vars['--sc-hero-btn-fg'] = btnFg;
      vars['--sc-cover-bg'] = 'linear-gradient(135deg, ' + b1 + ' 0%, ' + cMid + ' 56%, ' + cEnd + ' 100%)';
    }

    if (cfg.hudSync) {
      var mcFill = ensureContrastAgainst(cfg.primary, ['#FFFFFF'], 4.5, 'darken');
      var mcHover = shiftLightness(mcFill, -0.06, 0.08, 0.55);
      var mcBright = ensureContrastAgainst(cfg.primary, ['#0B0F1A', '#0F172A', '#1E293B'], 5.2, 'lighten');
      var mcMid = shiftLightness(mcBright, -0.14, 0.24, 0.72);
      vars['--mc-accent'] = mcFill;
      vars['--mc-accent-hover'] = mcHover;
      vars['--mc-accent-bright'] = mcBright;
      vars['--mc-accent-soft'] = rgbaStr(mcBright, 0.20);
      vars['--mc-accent-border'] = rgbaStr(mcBright, 0.50);
      vars['--mc-accent-ink'] = '#FFFFFF';
      vars['--mc-bar-grad'] = 'linear-gradient(90deg, ' + mcMid + ', ' + mcBright + ')';
    }

    var surfaceRef = isDark ? '#16241E' : '#F7F8F5';
    return {
      config: cfg,
      themeMode: isDark ? 'dark' : 'light',
      lightAccent: lightAccent,
      darkAccent: darkAccent,
      activeAccent: activeAccent,
      activeSecondary: activeSecondary,
      activeInk: activeInk,
      surfaceContrast: Math.round(contrastRatio(activeAccent, surfaceRef) * 10) / 10,
      buttonContrast: Math.round(contrastRatio(activeAccent, activeInk) * 10) / 10,
      vars: vars
    };
  }

  // =========================================================================
  // 2. Per-User Storage & Live DOM / Cloud Sync Manager
  // =========================================================================
  function sanitizeUid(uid) {
    var s = String(uid || '').trim();
    if (!s) return 'guest';
    return s.replace(/[^a-zA-Z0-9_:@.-]/g, '_').slice(0, 96) || 'guest';
  }

  function storageKeyForUid(uid) {
    return STORAGE_PREFIX + sanitizeUid(uid);
  }

  function createPaletteManager(opts) {
    opts = opts || {};
    var win = opts.window || browserWin || null;
    var storage = opts.localStorage || (win && win.localStorage) || null;
    var nowFn = opts.now || function () { return Date.now(); };
    var listeners = [];
    var currentUid = null;

    function resolveActiveUid(explicitUid) {
      if (explicitUid !== undefined && explicitUid !== null && String(explicitUid).trim() !== '') {
        return sanitizeUid(explicitUid);
      }
      if (win) {
        var uApp = win.App && win.App.state && win.App.state.user;
        if (uApp && (uApp.uid || uApp.id)) return sanitizeUid(uApp.uid || uApp.id);
        if (win.MT_CUR && win.MT_CUR.uid) return sanitizeUid(win.MT_CUR.uid);
        var uCloud = win.MTCloud && win.MTCloud.state && win.MTCloud.state.user;
        if (uCloud && uCloud.uid) return sanitizeUid(uCloud.uid);
        var progSvc = win.MTFirebaseProgress && win.MTFirebaseProgress.service;
        if (progSvc && progSvc.getUid && progSvc.getUid()) return sanitizeUid(progSvc.getUid());
      }
      if (currentUid) return currentUid;
      return 'guest';
    }

    function resolveActiveUserLabel() {
      if (!win) return 'Tài khoản hiện tại';
      var uApp = win.App && win.App.state && win.App.state.user;
      if (uApp && uApp.name) {
        return uApp.isAnonymous ? (uApp.name + ' (Khách)') : (uApp.name + ' · Đồng bộ tài khoản');
      }
      var uCloud = win.MTCloud && win.MTCloud.state && win.MTCloud.state.user;
      if (uCloud) {
        return uCloud.isAnonymous ? 'Phiên Khách (Lưu riêng theo UID)' : ((uCloud.displayName || uCloud.email || 'Học sinh') + ' · Đồng bộ tài khoản');
      }
      return 'Thiết bị này (Chế độ trình duyệt)';
    }

    function readLocal(uid) {
      var key = storageKeyForUid(uid);
      if (!storage) return createDefaultPalette();
      try {
        var raw = storage.getItem(key);
        if (!raw) return createDefaultPalette();
        return normalizePaletteConfig(JSON.parse(raw));
      } catch (_) {
        return createDefaultPalette();
      }
    }

    function writeLocal(uid, cfg) {
      var norm = normalizePaletteConfig(cfg);
      if (storage) {
        try {
          storage.setItem(storageKeyForUid(uid), JSON.stringify(norm));
          storage.setItem(LAST_UID_KEY, sanitizeUid(uid));
        } catch (_) {}
      }
      return norm;
    }

    function currentThemeMode() {
      if (win && win.document && win.document.documentElement) {
        return win.document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      }
      return 'light';
    }

    function applyToDocument(cfgOverride) {
      if (!win || !win.document || !win.document.documentElement) return null;
      var rootEl = win.document.documentElement;
      var uid = resolveActiveUid();
      currentUid = uid;
      var cfg = cfgOverride ? normalizePaletteConfig(cfgOverride) : readLocal(uid);

      // Always clear any stale inline custom properties first so switching users or toggling options is 100% clean
      for (var i = 0; i < CUSTOM_CSS_VARS.length; i++) {
        rootEl.style.removeProperty(CUSTOM_CSS_VARS[i]);
      }

      var derived = deriveThemeTokens(cfg, currentThemeMode());
      if (cfg.custom) {
        rootEl.setAttribute('data-user-palette', cfg.presetId || 'custom');
        var keys = Object.keys(derived.vars);
        for (var k = 0; k < keys.length; k++) {
          rootEl.style.setProperty(keys[k], derived.vars[keys[k]]);
        }
      } else {
        rootEl.removeAttribute('data-user-palette');
      }

      // Update any live header indicator buttons
      if (win.document.querySelectorAll) {
        var hdrBtns = win.document.querySelectorAll('.up-hdr-btn');
        for (var b = 0; b < hdrBtns.length; b++) {
          hdrBtns[b].classList.toggle('is-custom', !!cfg.custom);
        }
      }
      return derived;
    }

    function notify(cfg, uid) {
      var snap = normalizePaletteConfig(cfg);
      listeners.slice().forEach(function (fn) {
        try { fn(snap, uid); } catch (_) {}
      });
    }

    function pushToCloudIfAvailable(uid, normCfg) {
      if (!win || !uid || uid === 'guest') return;
      try {
        if (win.MTPlatform && typeof win.MTPlatform.saveInputPreferences === 'function') {
          win.MTPlatform.saveInputPreferences({ userPalette: normCfg });
          return;
        }
        var svc = win.MTFirebaseProgress && win.MTFirebaseProgress.service;
        if (svc && svc.getCached && svc.getCached() && svc.getUid && svc.getUid() === uid) {
          svc.updateDebounced(function (doc) {
            doc.playerState.settings.userPalette = normCfg;
          }, 1000);
        }
      } catch (_) {}
    }

    function setPalette(patch, saveOpts) {
      saveOpts = saveOpts || {};
      var uid = resolveActiveUid(saveOpts.uid);
      currentUid = uid;
      var prev = readLocal(uid);
      var merged = Object.assign({}, prev, patch || {});
      if (patch && (patch.primary || patch.secondary)) {
        var matched = findMatchingPreset(merged.primary, merged.secondary);
        var isExactDefault = (
          sanitizeHex(merged.primary, DEFAULT_PRIMARY) === DEFAULT_PRIMARY &&
          sanitizeHex(merged.secondary, DEFAULT_SECONDARY) === DEFAULT_SECONDARY &&
          merged.boardTint !== false &&
          merged.hudSync !== false
        );
        merged.custom = !isExactDefault;
        merged.presetId = matched ? matched.id : 'custom';
      } else if (patch && (patch.boardTint !== undefined || patch.hudSync !== undefined)) {
        var isDef2 = (
          sanitizeHex(merged.primary, DEFAULT_PRIMARY) === DEFAULT_PRIMARY &&
          sanitizeHex(merged.secondary, DEFAULT_SECONDARY) === DEFAULT_SECONDARY &&
          merged.boardTint !== false &&
          merged.hudSync !== false
        );
        merged.custom = !isDef2;
      }
      merged.updatedAt = saveOpts.updatedAt !== undefined ? Number(saveOpts.updatedAt) : nowFn();
      var saved = writeLocal(uid, merged);
      if (uid === resolveActiveUid()) applyToDocument(saved);
      if (!saveOpts.skipCloud) pushToCloudIfAvailable(uid, saved);
      notify(saved, uid);
      return saved;
    }

    function resetPalette(saveOpts) {
      saveOpts = saveOpts || {};
      var uid = resolveActiveUid(saveOpts.uid);
      currentUid = uid;
      var resetCfg = {
        custom: false,
        presetId: 'bang-xanh',
        primary: DEFAULT_PRIMARY,
        secondary: DEFAULT_SECONDARY,
        boardTint: true,
        hudSync: true,
        updatedAt: saveOpts.updatedAt !== undefined ? Number(saveOpts.updatedAt) : nowFn()
      };
      var saved = writeLocal(uid, resetCfg);
      if (uid === resolveActiveUid()) applyToDocument(saved);
      if (!saveOpts.skipCloud) pushToCloudIfAvailable(uid, saved);
      notify(saved, uid);
      return saved;
    }

    function syncActiveUser(explicitUid) {
      var nextUid = explicitUid ? sanitizeUid(explicitUid) : 'guest';
      currentUid = nextUid;
      if (storage) {
        try { storage.setItem(LAST_UID_KEY, nextUid); } catch (_) {}
      }
      var cfg = readLocal(nextUid);
      applyToDocument(cfg);
      notify(cfg, nextUid);
      return cfg;
    }

    function syncFromProgressDoc(uid, progressDoc) {
      if (!uid) return null;
      var cleanUid = sanitizeUid(uid);
      currentUid = cleanUid;
      var localCfg = readLocal(cleanUid);
      var remoteRaw = progressDoc &&
                      progressDoc.playerState &&
                      progressDoc.playerState.settings &&
                      progressDoc.playerState.settings.userPalette;
      var remoteCfg = remoteRaw ? normalizePaletteConfig(remoteRaw) : null;

      if (remoteCfg && (remoteCfg.updatedAt || 0) > (localCfg.updatedAt || 0)) {
        var applied = writeLocal(cleanUid, remoteCfg);
        applyToDocument(applied);
        notify(applied, cleanUid);
        return applied;
      }
      if ((localCfg.updatedAt || 0) > (remoteCfg ? (remoteCfg.updatedAt || 0) : 0)) {
        pushToCloudIfAvailable(cleanUid, localCfg);
      }
      applyToDocument(localCfg);
      notify(localCfg, cleanUid);
      return localCfg;
    }

    function bootInitial() {
      if (!win) return;
      var bootUid = null;
      var uApp = win.App && win.App.state && win.App.state.user;
      if (uApp && (uApp.uid || uApp.id)) bootUid = uApp.uid || uApp.id;
      else if (win.MT_CUR && win.MT_CUR.uid) bootUid = win.MT_CUR.uid;
      else if (storage) {
        try { bootUid = storage.getItem(LAST_UID_KEY) || 'guest'; } catch (_) { bootUid = 'guest'; }
      }
      currentUid = sanitizeUid(bootUid || 'guest');
      applyToDocument(readLocal(currentUid));
    }

    function onChange(cb) {
      if (typeof cb === 'function') listeners.push(cb);
      return function () {
        listeners = listeners.filter(function (x) { return x !== cb; });
      };
    }

    // =======================================================================
    // 3. Ported Lucian #479 Interactive HSV/HEX Color Picker DOM Builder
    // =======================================================================
    function el(tag, cls, text) {
      var doc = win.document;
      var node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined && text !== null) node.textContent = text;
      return node;
    }

    function createLucian479Picker(initialHex, onColorPick) {
      var root = el('div', 'ux u479');
      var sec = el('section', 'u479-c');
      var sv = el('div', 'u479-sv');
      var hs = el('span', 'u479-h');
      hs.setAttribute('role', 'slider');
      hs.setAttribute('tabindex', '0');
      hs.setAttribute('aria-label', 'Độ bão hòa và độ sáng màu');
      sv.appendChild(hs);

      var hue = el('div', 'u479-hue');
      var hh = el('span', 'u479-h');
      hh.setAttribute('role', 'slider');
      hh.setAttribute('tabindex', '0');
      hh.setAttribute('aria-label', 'Tông màu (Hue)');
      hh.setAttribute('aria-valuemin', '0');
      hh.setAttribute('aria-valuemax', '360');
      hue.appendChild(hh);

      var row = el('div', 'u479-row');
      var pv = el('span', 'u479-pv', 'Aa');
      pv.setAttribute('role', 'img');
      pv.setAttribute('aria-label', 'Xem trước tương phản chữ');

      var hxw = el('label', 'u479-hx');
      var hashSpan = el('span', '', '#');
      hashSpan.setAttribute('aria-hidden', 'true');
      var hx = el('input');
      hx.type = 'text';
      hx.maxLength = 7;
      hx.spellcheck = false;
      hx.autocomplete = 'off';
      hx.setAttribute('aria-label', 'Mã màu HEX');
      hxw.appendChild(hashSpan);
      hxw.appendChild(hx);

      var swList = el('ul', 'u479-sws');
      swList.setAttribute('aria-label', 'Màu mẫu nhanh');
      var swBtns = QUICK_SWATCHES.map(function (h6) {
        var li = el('li');
        var b = el('button', 'u479-sw');
        b.type = 'button';
        b.style.setProperty('--u479-s', '#' + h6);
        b.dataset.hex = h6;
        b.setAttribute('aria-label', 'Màu mẫu #' + h6);
        li.appendChild(b);
        swList.appendChild(li);
        return b;
      });

      row.appendChild(pv);
      row.appendChild(hxw);
      row.appendChild(swList);
      sec.appendChild(sv);
      sec.appendChild(hue);
      sec.appendChild(row);
      root.appendChild(sec);

      var H = 155, S = 0.71, V = 0.37;

      function draw(fromInput, silent) {
        var rgb = hsvToRgb(H, S, V);
        var c = rgbToHex(rgb);
        var h6 = c.slice(1);
        var pureHueHex = rgbToHex(hsvToRgb(H, 1, 1));
        root.style.setProperty('--u479-c', c);
        sv.style.setProperty('--u479-hc', pureHueHex);
        hs.style.setProperty('--u479-x', S.toFixed(4));
        hs.style.setProperty('--u479-y', (1 - V).toFixed(4));
        hh.style.setProperty('--u479-x', (H / 360).toFixed(4));
        hh.style.setProperty('--u479-c', pureHueHex);
        var L = relativeLuminance(rgb);
        pv.style.setProperty('--u479-fg', (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? '#16151B' : '#FFFFFF');
        if (!fromInput) hx.value = h6;
        hs.setAttribute('aria-valuetext', 'Độ đậm ' + Math.round(S * 100) + '%, độ sáng ' + Math.round(V * 100) + '%');
        hh.setAttribute('aria-valuenow', String(Math.round(H)));
        swBtns.forEach(function (b) {
          b.setAttribute('aria-pressed', String(b.dataset.hex === h6));
        });
        if (!silent && typeof onColorPick === 'function') {
          onColorPick(c);
        }
      }

      function setHex(hexStr, fromInput, silent) {
        var clean = sanitizeHex(hexStr, null);
        if (!clean) return false;
        var rgb = hexToRgb(clean);
        var hsv = rgbToHsv(rgb[0], rgb[1], rgb[2]);
        if (hsv[1] > 0 && hsv[2] > 0) H = hsv[0];
        S = hsv[1];
        V = hsv[2];
        draw(fromInput, silent);
        return true;
      }

      function dragger(area, handle, updateFn) {
        var dragging = false, x0 = 0, y0 = 0;
        function at(e) {
          var r = area.getBoundingClientRect();
          if (!r.width || !r.height) return;
          var rx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
          var ry = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
          updateFn(rx, ry);
          draw(false, false);
        }
        area.addEventListener('pointerdown', function (e) {
          if (e.button !== undefined && e.button !== 0) return;
          dragging = true;
          x0 = e.clientX;
          y0 = e.clientY;
          handle.classList.add('is-press');
          try { area.setPointerCapture(e.pointerId); } catch (_) {}
          at(e);
          try { handle.focus({ preventScroll: true }); } catch (_) {}
          e.preventDefault();
        });
        area.addEventListener('pointermove', function (e) {
          if (!dragging) return;
          if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 3) handle.classList.add('is-drag');
          at(e);
        });
        function stopDrag() {
          if (!dragging) return;
          dragging = false;
          handle.classList.remove('is-press', 'is-drag');
        }
        area.addEventListener('pointerup', stopDrag);
        area.addEventListener('pointercancel', stopDrag);
        area.addEventListener('lostpointercapture', stopDrag);
      }

      dragger(sv, hs, function (x, y) { S = x; V = 1 - y; });
      dragger(hue, hh, function (x) { H = Math.min(359.9, x * 360); });

      function stepKeys(e) {
        var k = e.shiftKey ? 10 : 2;
        var map = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, k], ArrowDown: [0, -k] };
        var d = map[e.key];
        if (!d && e.key !== 'Home' && e.key !== 'End') return null;
        e.preventDefault();
        return d || (e.key === 'Home' ? [-1000, -1000] : [1000, 1000]);
      }

      hs.addEventListener('keydown', function (e) {
        var d = stepKeys(e);
        if (!d) return;
        S = Math.max(0, Math.min(1, S + d[0] / 100));
        V = Math.max(0, Math.min(1, V + d[1] / 100));
        draw(false, false);
      });
      hh.addEventListener('keydown', function (e) {
        var d = stepKeys(e);
        if (!d) return;
        H = Math.max(0, Math.min(359, H + d[0] + d[1]));
        draw(false, false);
      });

      hx.addEventListener('input', function () {
        hxw.classList.remove('is-bad');
        var v = hx.value.trim().replace(/^#/, '');
        if (/^[0-9a-f]{6}$/i.test(v)) setHex(v, true, false);
      });

      function commitHex() {
        var v = hx.value.trim().replace(/^#/, '');
        if (!setHex(v, false, false)) {
          hxw.classList.remove('is-bad');
          void hxw.offsetWidth;
          hxw.classList.add('is-bad');
          draw(false, true);
        }
      }
      hx.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); commitHex(); }
      });
      hx.addEventListener('blur', commitHex);

      swBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          setHex(b.dataset.hex, false, false);
        });
      });

      setHex(initialHex || DEFAULT_PRIMARY, false, true);

      return {
        el: root,
        setHexSilent: function (hexVal) { setHex(hexVal, false, true); }
      };
    }

    // =======================================================================
    // 4. Full Customizer Panel (`card()`, `openModal()`, `headerButton()`, `worldSettingsSection()`)
    // =======================================================================
    function buildCustomizerContent(uiOpts) {
      uiOpts = uiOpts || {};
      var activeChannel = 'primary'; // 'primary' | 'secondary'
      var wrap = el('div', 'up-panel');

      var metaRow = el('div', 'up-head-meta');
      var scopePill = el('span', 'up-scope-pill');
      if (win.App && win.App.icon) scopePill.appendChild(win.App.icon('user'));
      var scopeText = el('span', '', 'Lưu riêng cho: ' + resolveActiveUserLabel());
      scopePill.appendChild(scopeText);
      metaRow.appendChild(scopePill);
      wrap.appendChild(metaRow);

      var presetGrid = el('div', 'up-presets');
      presetGrid.setAttribute('role', 'group');
      presetGrid.setAttribute('aria-label', 'Bảng màu học đường gợi ý');
      var presetBtns = PRESETS.map(function (pr) {
        var btn = el('button', 'up-preset-btn');
        btn.type = 'button';
        btn.dataset.preset = pr.id;
        var dots = el('span', 'up-preset-dots');
        var d1 = el('i'); d1.style.background = pr.primary;
        var d2 = el('i'); d2.style.background = pr.secondary;
        dots.appendChild(d1);
        dots.appendChild(d2);
        var txt = el('span', 'up-preset-txt');
        txt.appendChild(el('strong', '', pr.name));
        txt.appendChild(el('small', '', pr.sub));
        btn.appendChild(dots);
        btn.appendChild(txt);
        btn.addEventListener('click', function () {
          if (pr.isDefault) {
            var cur = getPalette();
            if (cur.boardTint === true && cur.hudSync === true) {
              resetPalette();
              return;
            }
          }
          setPalette({ primary: pr.primary, secondary: pr.secondary });
        });
        presetGrid.appendChild(btn);
        return btn;
      });
      wrap.appendChild(presetGrid);

      var workbench = el('div', 'up-workbench' + (uiOpts.wide !== false ? ' is-wide' : ''));
      var leftCol = el('div', 'col');
      leftCol.style.gap = '10px';

      var chanTabs = el('div', 'up-chan-tabs');
      chanTabs.setAttribute('role', 'group');
      chanTabs.setAttribute('aria-label', 'Chọn kênh màu cần pha');
      var btnPri = el('button', 'up-chan-btn');
      btnPri.type = 'button';
      var chipPri = el('span', 'up-chan-chip');
      btnPri.appendChild(chipPri);
      btnPri.appendChild(el('span', '', 'Màu chủ đạo'));

      var btnSec = el('button', 'up-chan-btn');
      btnSec.type = 'button';
      var chipSec = el('span', 'up-chan-chip');
      btnSec.appendChild(chipSec);
      btnSec.appendChild(el('span', '', 'Màu nhấn phụ'));

      chanTabs.appendChild(btnPri);
      chanTabs.appendChild(btnSec);
      leftCol.appendChild(chanTabs);

      var initCfg = getPalette();
      var picker = createLucian479Picker(initCfg.primary, function (pickedHex) {
        if (activeChannel === 'secondary') {
          setPalette({ secondary: pickedHex });
        } else {
          setPalette({ primary: pickedHex });
        }
      });
      leftCol.appendChild(picker.el);

      btnPri.addEventListener('click', function () {
        activeChannel = 'primary';
        syncUI(getPalette());
        picker.setHexSilent(getPalette().primary);
      });
      btnSec.addEventListener('click', function () {
        activeChannel = 'secondary';
        syncUI(getPalette());
        picker.setHexSilent(getPalette().secondary);
      });

      var rightCol = el('div', 'col');
      rightCol.style.gap = '12px';

      var pvCard = el('div', 'up-preview-card');
      var contrastRow = el('div', 'up-contrast-row');
      contrastRow.appendChild(el('strong', '', 'Kiểm chứng độ tương phản tự động'));
      var contrastBadge = el('span', 'up-contrast-badge');
      contrastRow.appendChild(contrastBadge);
      pvCard.appendChild(contrastRow);

      var contrastNote = el('div', 'small muted');
      pvCard.appendChild(contrastNote);

      var sampleStrip = el('div', 'up-sample-strip');
      var sampleBtn = el('span', 'btn sm pri', 'Nút hành động');
      sampleBtn.style.pointerEvents = 'none';
      var sampleTag = el('span', 'tag', 'Nhãn chuyên đề');
      sampleTag.style.background = 'var(--accent-soft)';
      sampleTag.style.color = 'var(--accent)';
      var sampleHud = el('span', 'up-sample-hud');
      sampleHud.appendChild(el('i'));
      sampleHud.appendChild(el('span', '', 'HUD 3D · Đặc quyền'));
      sampleStrip.appendChild(sampleBtn);
      sampleStrip.appendChild(sampleTag);
      sampleStrip.appendChild(sampleHud);
      pvCard.appendChild(sampleStrip);
      rightCol.appendChild(pvCard);

      var toggles = el('div', 'up-toggles');
      var lblBoard = el('label', 'up-toggle-lbl');
      var chkBoard = el('input');
      chkBoard.type = 'checkbox';
      lblBoard.appendChild(chkBoard);
      lblBoard.appendChild(el('span', '', 'Đồng bộ màu Bảng phấn Trang chủ & Bìa hồ sơ'));

      var lblHud = el('label', 'up-toggle-lbl');
      var chkHud = el('input');
      chkHud.type = 'checkbox';
      lblHud.appendChild(chkHud);
      lblHud.appendChild(el('span', '', 'Đồng bộ màu nút & thanh kỹ năng trong Thế giới 3D'));

      chkBoard.addEventListener('change', function () {
        setPalette({ boardTint: chkBoard.checked });
      });
      chkHud.addEventListener('change', function () {
        setPalette({ hudSync: chkHud.checked });
      });

      toggles.appendChild(lblBoard);
      toggles.appendChild(lblHud);
      rightCol.appendChild(toggles);

      var footRow = el('div', 'up-foot-row');
      var resetBtn = el('button', 'btn sm', 'Khôi phục mặc định');
      resetBtn.type = 'button';
      resetBtn.addEventListener('click', function () {
        resetPalette();
        picker.setHexSilent(activeChannel === 'secondary' ? DEFAULT_SECONDARY : DEFAULT_PRIMARY);
        if (win.App && win.App.toast) win.App.toast('Đã khôi phục màu Bảng Xanh Lớp Học mặc định', 'ok');
      });
      footRow.appendChild(resetBtn);
      rightCol.appendChild(footRow);

      workbench.appendChild(leftCol);
      workbench.appendChild(rightCol);
      wrap.appendChild(workbench);

      function syncUI(cfg) {
        scopeText.textContent = 'Lưu riêng cho: ' + resolveActiveUserLabel();
        chipPri.style.background = cfg.primary;
        chipSec.style.background = cfg.secondary;
        btnPri.setAttribute('aria-pressed', String(activeChannel === 'primary'));
        btnSec.setAttribute('aria-pressed', String(activeChannel === 'secondary'));
        chkBoard.checked = cfg.boardTint !== false;
        chkHud.checked = cfg.hudSync !== false;
        resetBtn.disabled = !cfg.custom;

        presetBtns.forEach(function (b) {
          var isMatch = cfg.presetId === b.dataset.preset && (b.dataset.preset !== 'bang-xanh' || !cfg.custom);
          if (b.dataset.preset === 'bang-xanh' && cfg.primary === DEFAULT_PRIMARY && cfg.secondary === DEFAULT_SECONDARY) {
            isMatch = true;
          }
          b.setAttribute('aria-pressed', String(isMatch));
        });

        var derived = deriveThemeTokens(cfg, currentThemeMode());
        contrastBadge.textContent = 'WCAG AA ' + derived.surfaceContrast.toFixed(1) + ':1';
        contrastNote.textContent = 'Sáng: ' + derived.lightAccent + ' · Tối: ' + derived.darkAccent + ' (tự động cân bằng độ đọc rõ chữ & công thức Toán).';
        picker.setHexSilent(activeChannel === 'secondary' ? cfg.secondary : cfg.primary);
      }

      syncUI(initCfg);
      var unsub = onChange(function (nextCfg) {
        if (!wrap.isConnected && uiOpts.autoCleanup !== false) {
          unsub();
          return;
        }
        syncUI(nextCfg);
      });

      return wrap;
    }

    function card(uiOpts) {
      if (!win || !win.document) return null;
      var box = el('div', 'card col');
      box.style.gap = '10px';
      var title = el('h2', '', 'Màu sắc giao diện cá nhân');
      title.style.margin = '0';
      var sub = el('p', 'small muted', 'Chọn bảng màu học đường yêu thích hoặc tự pha màu riêng. Cấu hình được lưu độc lập cho từng tài khoản người dùng.');
      sub.style.margin = '0';
      box.appendChild(title);
      box.appendChild(sub);
      box.appendChild(buildCustomizerContent(Object.assign({ wide: false }, uiOpts || {})));
      return box;
    }

    function openModal() {
      if (!win || !win.App || !win.App.modal) return null;
      var content = buildCustomizerContent({ wide: true });
      return win.App.modal('Tùy chỉnh màu sắc cá nhân', content, [
        { label: 'Xong', cls: 'pri' }
      ]);
    }

    function headerButton() {
      if (!win || !win.document) return null;
      var cfg = getPalette();
      var btn = el('button', 'hbtn up-hdr-btn' + (cfg.custom ? ' is-custom' : ''));
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Tùy chỉnh màu sắc cá nhân');
      btn.setAttribute('data-tip', 'Màu sắc cá nhân');
      if (win.App && win.App.icon) btn.appendChild(win.App.icon('palette'));
      var dot = el('span', 'up-hdr-dot');
      dot.setAttribute('aria-hidden', 'true');
      btn.appendChild(dot);
      btn.addEventListener('click', function () {
        openModal();
      });
      return btn;
    }

    function worldSettingsSection() {
      if (!win || !win.document) return null;
      var box = el('div', 'up-world-box');
      var top = el('div', 'row sp');
      top.appendChild(el('b', '', 'Màu sắc HUD & Giao diện cá nhân'));
      var fullBtn = el('button', 'btn sm', 'Pha màu (#HEX / HSV)');
      fullBtn.type = 'button';
      fullBtn.addEventListener('click', function () {
        openModal();
      });
      top.appendChild(fullBtn);
      box.appendChild(top);

      var swRow = el('div', 'up-world-swatches');
      swRow.setAttribute('role', 'group');
      swRow.setAttribute('aria-label', 'Chọn nhanh màu HUD 3D');
      var swBtns = PRESETS.map(function (pr) {
        var b = el('button', 'up-world-sw');
        b.type = 'button';
        b.dataset.preset = pr.id;
        b.title = pr.name;
        b.setAttribute('aria-label', pr.name);
        var dot = el('i');
        dot.style.background = pr.primary;
        b.appendChild(dot);
        b.addEventListener('click', function () {
          if (pr.isDefault) resetPalette();
          else setPalette({ primary: pr.primary, secondary: pr.secondary, hudSync: true });
        });
        swRow.appendChild(b);
        return b;
      });
      box.appendChild(swRow);

      function paint(cfg) {
        swBtns.forEach(function (b) {
          var active = (b.dataset.preset === 'bang-xanh' && !cfg.custom) || (cfg.custom && cfg.presetId === b.dataset.preset);
          b.setAttribute('aria-pressed', String(active));
        });
      }
      paint(getPalette());
      var unsub = onChange(function (c) {
        if (!box.isConnected) { unsub(); return; }
        paint(c);
      });
      return box;
    }

    function getPalette(explicitUid) {
      return readLocal(resolveActiveUid(explicitUid));
    }

    return {
      PRESETS: PRESETS,
      DEFAULT_PRIMARY: DEFAULT_PRIMARY,
      DEFAULT_SECONDARY: DEFAULT_SECONDARY,
      sanitizeHex: sanitizeHex,
      hexToRgb: hexToRgb,
      rgbToHex: rgbToHex,
      hsvToRgb: hsvToRgb,
      rgbToHsv: rgbToHsv,
      rgbToHsl: rgbToHsl,
      hslToRgb: hslToRgb,
      relativeLuminance: relativeLuminance,
      contrastRatio: contrastRatio,
      ensureContrastAgainst: ensureContrastAgainst,
      normalizePaletteConfig: normalizePaletteConfig,
      deriveThemeTokens: deriveThemeTokens,
      storageKeyForUid: storageKeyForUid,
      resolveActiveUid: resolveActiveUid,
      getPalette: getPalette,
      setPalette: setPalette,
      reset: resetPalette,
      resetPalette: resetPalette,
      refreshTheme: function () { return applyToDocument(); },
      applyToDocument: applyToDocument,
      syncActiveUser: syncActiveUser,
      syncFromProgressDoc: syncFromProgressDoc,
      bootInitial: bootInitial,
      onChange: onChange,
      card: card,
      openModal: openModal,
      headerButton: headerButton,
      worldSettingsSection: worldSettingsSection
    };
  }

  var singleton = browserWin ? createPaletteManager({ window: browserWin }) : null;
  if (singleton) {
    singleton.bootInitial();
  }

  var exported = singleton || createPaletteManager({});
  exported.createPaletteManager = createPaletteManager;
  return exported;
});
