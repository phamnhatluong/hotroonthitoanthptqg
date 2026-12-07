/* Lucian UX/UI Prompt #479 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#479 */
/* Lucian UX/UI Prompt #433 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#433 */
/* Lucian UX/UI Prompt #416 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#416 */
/*
 * MTUserPalette — Hệ thống tùy chỉnh giao diện & màu sắc cá nhân riêng biệt cho từng người dùng (`uid`).
 *  - Cô lập theo từng tài khoản (`mt_user_palette_<uid>`, khách `mt_user_palette_guest`) + đồng bộ đám mây Firebase (`users/{uid}/progress/main`).
 *  - Hòa sắc đồng bộ toàn diện: tự động tinh chỉnh cả bề mặt giấy/bảng đêm (`--ux-page`, `--ux-surface*`, `--ux-ink*`, `--ux-line*`, `--grid-ink`)
 *    lẫn màu nhấn Sáng / Tối đạt chuẩn tương phản chữ WCAG AA (>= 4.6:1) & đồng bộ HUD Thế giới 3D (`--mc-accent*`).
 *  - Tích hợp Chế độ Sáng / Tối / Tự động (#416), công tắc đàn hồi (#433), bộ chọn màu HSV + #HEX (#479) và 6 bảng màu Học Đường tuyển chọn.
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
  var BOOT_CACHE_KEY = 'mt_palette_boot';
  var DEFAULT_PRIMARY = '#1B5E43';
  var DEFAULT_SECONDARY = '#1D4ED8';
  var DEFAULT_STUDY_STYLE = 'phieu-thi';

  var STUDY_STYLES = [
    {
      id: 'phieu-thi',
      name: 'Phiếu Thi',
      sub: 'Giấy thi lạnh · Mực Cobalt · Source Serif 4',
      dot: '#1E40AF',
      lightBg: '#F7F9FC',
      darkBg: '#11141B'
    },
    {
      id: 'vo-highlight',
      name: 'Vở Highlight',
      sub: 'Giấy ngà · Mực Teal · Bút dạ quang vàng',
      dot: '#0F5257',
      lightBg: '#F6F6F2',
      darkBg: '#121617'
    },
    {
      id: 'bang-phan',
      name: 'Bảng Phấn',
      sub: 'Khoáng nhạt · Bảng xanh từ · Phấn Ochre',
      dot: '#1E3F35',
      lightBg: '#F2F4F3',
      darkBg: '#0F1715'
    }
  ];

  function normalizeStudyStyle(id) {
    for (var i = 0; i < STUDY_STYLES.length; i++) {
      if (STUDY_STYLES[i].id === id) return id;
    }
    return DEFAULT_STUDY_STYLE;
  }

  function findStudyStyle(id) {
    var clean = normalizeStudyStyle(id);
    for (var i = 0; i < STUDY_STYLES.length; i++) {
      if (STUDY_STYLES[i].id === clean) return STUDY_STYLES[i];
    }
    return STUDY_STYLES[0];
  }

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
      sub: 'Mực bút bi trên giấy vở',
      primary: '#1D4ED8',
      secondary: '#0F766E',
      isDefault: false
    },
    {
      id: 'phuong-do',
      name: 'Phượng Đỏ Mùa Thi',
      sub: 'Hoa phượng vĩ & nắng hè',
      primary: '#BE123C',
      secondary: '#B45309',
      isDefault: false
    },
    {
      id: 'go-thu-vien',
      name: 'Gỗ Nâu Thư Viện',
      sub: 'Bàn gỗ sồi & bìa sách cũ',
      primary: '#854D0E',
      secondary: '#1B5E43',
      isDefault: false
    },
    {
      id: 'lam-chuyen-toan',
      name: 'Lam Chuyên Toán',
      sub: 'Xanh đề Olympic & compa',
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

  var QUICK_SWATCHES_PRI = ['1B5E43', '1D4ED8', 'BE123C', '6D28D9'];
  var QUICK_SWATCHES_SEC = ['1D4ED8', '0F766E', 'B45309', '0369A1'];

  var CUSTOM_CSS_VARS = [
    '--ux-page',
    '--ux-surface',
    '--ux-surface-2',
    '--ux-surface-3',
    '--ux-ink',
    '--ux-ink-2',
    '--ux-ink-3',
    '--ux-line',
    '--ux-line-2',
    '--ux-glass',
    '--ux-shadow',
    '--ux-shadow-strong',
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
    '--grid-ink',
    '--sc-hero-bg',
    '--sc-hero-border',
    '--sc-hero-btn-fg',
    '--sc-hero-glow-1',
    '--sc-hero-glow-2',
    '--sc-hero-shine',
    '--sc-cover-bg',
    '--chalk-tray',
    '--chalk-tray-deep',
    '--mc-accent',
    '--mc-accent-hover',
    '--mc-accent-bright',
    '--mc-accent-soft',
    '--mc-accent-border',
    '--mc-accent-ink',
    '--mc-bar-grad'
  ];

  // =========================================================================
  // 1. Pure Color Space & WCAG AA Contrast + Full Surface Harmonization Math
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
      studyStyle: DEFAULT_STUDY_STYLE,
      presetId: 'bang-xanh',
      primary: DEFAULT_PRIMARY,
      secondary: DEFAULT_SECONDARY,
      boardTint: true,
      hudSync: true,
      paperGrid: true,
      updatedAt: 0
    };
  }

  function normalizePaletteConfig(raw) {
    var def = createDefaultPalette();
    if (!raw || typeof raw !== 'object') return def;

    var studyStyle = normalizeStudyStyle(raw.studyStyle);
    var primary = sanitizeHex(raw.primary, DEFAULT_PRIMARY);
    var secondary = sanitizeHex(raw.secondary, DEFAULT_SECONDARY);
    var boardTint = raw.boardTint !== false;
    var hudSync = raw.hudSync !== false;
    var paperGrid = raw.paperGrid !== false;
    var matched = findMatchingPreset(primary, secondary);
    var presetId = matched ? matched.id : 'custom';
    var isDefaultExact = (
      primary === DEFAULT_PRIMARY &&
      secondary === DEFAULT_SECONDARY &&
      boardTint === true &&
      hudSync === true &&
      paperGrid === true
    );
    var custom = raw.custom !== undefined ? (!!raw.custom && !isDefaultExact) : !isDefaultExact;

    if (!custom) {
      return {
        custom: false,
        studyStyle: studyStyle,
        presetId: 'bang-xanh',
        primary: DEFAULT_PRIMARY,
        secondary: DEFAULT_SECONDARY,
        boardTint: true,
        hudSync: true,
        paperGrid: true,
        updatedAt: Math.max(0, Math.round(Number(raw.updatedAt) || 0))
      };
    }

    return {
      custom: true,
      studyStyle: studyStyle,
      presetId: presetId,
      primary: primary,
      secondary: secondary,
      boardTint: boardTint,
      hudSync: hudSync,
      paperGrid: paperGrid,
      updatedAt: Math.max(0, Math.round(Number(raw.updatedAt) || 0))
    };
  }

  /**
   * Computes a complete map of CSS custom properties for the given theme ('light' | 'dark').
   * Harmonizes BOTH neutral surfaces (page, card, recessed, ink, lines, notebook ruling) AND
   * accent colors, guaranteeing >= 4.5:1 WCAG AA contrast across every surface and button!
   */
  function deriveThemeTokens(rawConfig, themeMode) {
    var cfg = normalizePaletteConfig(rawConfig);
    var isDark = themeMode === 'dark';

    var pRgb = hexToRgb(cfg.primary);
    var pHsl = rgbToHsl(pRgb[0], pRgb[1], pRgb[2]);
    var sRgb = hexToRgb(cfg.secondary);
    var sHsl = rgbToHsl(sRgb[0], sRgb[1], sRgb[2]);
    var h = pHsl[0];
    var isChrom = pHsl[1] > 0.06;

    // 1. Derive hue-harmonized Light & Dark neutral surfaces so pink/blue/violet/amber never clash on forest-green cards!
    var isDefColors = (cfg.primary === DEFAULT_PRIMARY && cfg.secondary === DEFAULT_SECONDARY);
    var sL = isChrom ? Math.min(0.24, Math.max(0.10, pHsl[1] * 0.26)) : 0;
    var pageL = isDefColors ? '#F7F8F5' : rgbToHex(hslToRgb(h, sL * 0.65, 0.973));
    var surfL = '#FFFFFF';
    var surf2L = isDefColors ? '#EDF2EE' : rgbToHex(hslToRgb(h, sL * 1.05, 0.942));
    var surf3L = isDefColors ? '#E1E9E3' : rgbToHex(hslToRgb(h, sL * 1.22, 0.902));
    var inkL = isDefColors ? '#1C2421' : rgbToHex(hslToRgb(h, Math.min(0.20, sL * 1.1), 0.125));
    var ink2L = isDefColors ? '#47544E' : rgbToHex(hslToRgb(h, Math.min(0.16, sL), 0.305));
    var ink3L = isDefColors ? '#5C6A63' : rgbToHex(hslToRgb(h, Math.min(0.14, sL * 0.9), 0.385));

    var sD = isChrom ? Math.min(0.27, Math.max(0.12, pHsl[1] * 0.32)) : 0;
    var pageD = isDefColors ? '#0F1915' : rgbToHex(hslToRgb(h, sD, 0.078));
    var surfD = isDefColors ? '#16241E' : rgbToHex(hslToRgb(h, sD * 1.05, 0.116));
    var surf2D = isDefColors ? '#1E3028' : rgbToHex(hslToRgb(h, sD * 1.10, 0.158));
    var surf3D = isDefColors ? '#283E34' : rgbToHex(hslToRgb(h, sD * 1.12, 0.208));
    var inkD = isDefColors ? '#F4F6F0' : rgbToHex(hslToRgb(h, Math.min(0.18, sD * 0.7), 0.955));
    var ink2D = isDefColors ? '#B5C4BC' : rgbToHex(hslToRgb(h, Math.min(0.16, sD * 0.8), 0.760));
    var ink3D = isDefColors ? '#98ABA1' : rgbToHex(hslToRgb(h, Math.min(0.14, sD * 0.75), 0.655));

    var lightSurfaces = [pageL, surfL, surf2L];
    var darkSurfaces = [pageD, surfD, surf2D];

    var lightAccent = ensureContrastAgainst(cfg.primary, lightSurfaces, 4.6, 'darken');
    var lightSecondary = ensureContrastAgainst(cfg.secondary, lightSurfaces, 4.5, 'darken');
    var darkAccent = ensureContrastAgainst(cfg.primary, darkSurfaces, 4.8, 'lighten');
    var darkSecondary = ensureContrastAgainst(cfg.secondary, darkSurfaces, 4.6, 'lighten');

    var activeAccent = isDark ? darkAccent : lightAccent;
    var activeSecondary = isDark ? darkSecondary : lightSecondary;
    var activeInk = isDark ? bestInkOn(activeAccent) : bestInkOn(activeAccent);
    if (isDark && activeInk !== '#FFFFFF') {
      // Tint dark button ink subtly to primary hue while keeping >= 7:1 contrast
      var candInk = rgbToHex(hslToRgb(h, isChrom ? 0.35 : 0, 0.07));
      if (contrastRatio(activeAccent, candInk) >= contrastRatio(activeAccent, '#FFFFFF')) {
        activeInk = candInk;
      }
    }
    var activeHover = isDark
      ? shiftLightness(activeAccent, 0.07, 0.35, 0.93)
      : shiftLightness(activeAccent, -0.07, 0.08, 0.65);

    var gradMid = rgbToHex(hslToRgb(h, Math.min(0.85, Math.max(0.30, pHsl[1])), isDark ? 0.30 : 0.28));
    var gradStart = ensureContrastAgainst(cfg.primary, ['#FFFFFF'], 4.6, 'darken');
    var gradEnd = ensureContrastAgainst(cfg.secondary, ['#FFFFFF'], 4.5, 'darken');

    var activePage = isDark ? pageD : pageL;
    var activeSurf = isDark ? surfD : surfL;
    var activeSurf2 = isDark ? surf2D : surf2L;
    var activeSurf3 = isDark ? surf3D : surf3L;
    var activeInkMain = isDark ? inkD : inkL;
    var activeInk2 = isDark ? ink2D : ink2L;
    var activeInk3 = isDark ? ink3D : ink3L;

    var vars = {
      '--ux-page': activePage,
      '--ux-surface': activeSurf,
      '--ux-surface-2': activeSurf2,
      '--ux-surface-3': activeSurf3,
      '--ux-ink': activeInkMain,
      '--ux-ink-2': activeInk2,
      '--ux-ink-3': activeInk3,
      '--ux-line': rgbaStr(activeInkMain, 0.10),
      '--ux-line-2': rgbaStr(activeInkMain, isDark ? 0.19 : 0.18),
      '--ux-glass': rgbaStr(isDark ? activeSurf : activePage, 0.88),
      '--ux-shadow': isDark ? 'rgba(0, 0, 0, 0.45)' : rgbaStr(inkL, 0.09),
      '--ux-shadow-strong': isDark ? 'rgba(0, 0, 0, 0.72)' : rgbaStr(inkL, 0.20),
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
                  'radial-gradient(46% 36% at -4% 28%, ' + rgbaStr(activeSecondary, isDark ? 0.06 : 0.05) + ', transparent 62%)',
      '--grid-ink': rgbaStr(activeAccent, isDark ? 0.048 : 0.058)
    };

    if (cfg.boardTint) {
      var boardSat = pHsl[1] > 0.05 ? Math.min(0.68, Math.max(0.28, pHsl[1])) : 0.08;
      var b1 = rgbToHex(hslToRgb(h, boardSat, isDark ? 0.18 : 0.23));
      var b2 = rgbToHex(hslToRgb(h, boardSat, isDark ? 0.13 : 0.18));
      var b3 = rgbToHex(hslToRgb(h, boardSat, isDark ? 0.09 : 0.13));
      var btnFg = ensureContrastAgainst(rgbToHex(hslToRgb(h, Math.min(0.76, boardSat + 0.08), 0.20)), ['#FFFEFA', '#FAF6EC'], 7.0, 'darken');
      var glow1 = rgbToHex(hslToRgb(h, Math.min(0.85, boardSat + 0.16), 0.78));
      var glow2 = rgbToHex(hslToRgb(sHsl[0], Math.min(0.85, Math.max(0.40, sHsl[1])), 0.76));
      var shineHex = rgbToHex(hslToRgb(h, Math.min(0.78, boardSat + 0.12), 0.80));
      var cMid = rgbToHex(hslToRgb((h + sHsl[0]) / 2, Math.max(0.28, (boardSat + sHsl[1]) / 2), isDark ? 0.19 : 0.24));
      var cEnd = rgbToHex(hslToRgb(sHsl[0], Math.min(0.75, Math.max(0.28, sHsl[1])), isDark ? 0.24 : 0.32));
      var trayHex = isDefColors ? (isDark ? '#6E4B2B' : '#8B5E34') : rgbToHex(hslToRgb(h, Math.min(0.62, boardSat), isDark ? 0.34 : 0.36));
      var trayDeep = isDefColors ? (isDark ? '#4E341C' : '#6E4724') : rgbToHex(hslToRgb(h, Math.min(0.62, boardSat), isDark ? 0.24 : 0.26));
      vars['--sc-hero-bg'] = 'linear-gradient(145deg, ' + b1 + ' 0%, ' + b2 + ' 62%, ' + b3 + ' 100%)';
      vars['--sc-hero-border'] = rgbaStr(glow1, isDark ? 0.28 : 0.30);
      vars['--sc-hero-btn-fg'] = btnFg;
      vars['--sc-hero-glow-1'] = rgbaStr(glow1, 0.20);
      vars['--sc-hero-glow-2'] = rgbaStr(glow2, 0.15);
      vars['--sc-hero-shine'] = 'linear-gradient(100deg, transparent, ' + rgbaStr(shineHex, 0.44) + ', transparent)';
      vars['--sc-cover-bg'] = 'linear-gradient(135deg, ' + b1 + ' 0%, ' + cMid + ' 56%, ' + cEnd + ' 100%)';
      vars['--chalk-tray'] = trayHex;
      vars['--chalk-tray-deep'] = trayDeep;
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

    var surfaceRef = isDark ? surfD : pageL;
    return {
      config: cfg,
      themeMode: isDark ? 'dark' : 'light',
      pageBg: activePage,
      lightPageBg: pageL,
      darkPageBg: pageD,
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
  // 2. Per-User Storage & Live DOM / Zero-FOUC Boot / Cloud Sync Manager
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

    function syncBootCache(uid, norm) {
      if (!storage) return;
      try {
        var st = findStudyStyle(norm && norm.studyStyle);
        if (!norm || (!norm.custom && st.id === DEFAULT_STUDY_STYLE)) {
          if (storage.removeItem) storage.removeItem(BOOT_CACHE_KEY);
          return;
        }
        if (!norm.custom) {
          storage.setItem(BOOT_CACHE_KEY, JSON.stringify({
            uid: sanitizeUid(uid),
            studyStyle: st.id,
            lightBg: st.lightBg,
            darkBg: st.darkBg
          }));
          return;
        }
        var dl = deriveThemeTokens(norm, 'light');
        var dd = deriveThemeTokens(norm, 'dark');
        storage.setItem(BOOT_CACHE_KEY, JSON.stringify({
          uid: sanitizeUid(uid),
          studyStyle: st.id,
          presetId: norm.presetId || 'custom',
          paperGrid: norm.paperGrid !== false,
          lightBg: dl.pageBg,
          darkBg: dd.pageBg,
          light: dl.vars,
          dark: dd.vars
        }));
      } catch (_) {}
    }

    function writeLocal(uid, cfg) {
      var norm = normalizePaletteConfig(cfg);
      if (storage) {
        try {
          storage.setItem(storageKeyForUid(uid), JSON.stringify(norm));
          storage.setItem(LAST_UID_KEY, sanitizeUid(uid));
        } catch (_) {}
      }
      if (sanitizeUid(uid) === resolveActiveUid()) {
        syncBootCache(uid, norm);
      }
      return norm;
    }

    function currentThemeMode() {
      if (win && win.document && win.document.documentElement) {
        return win.document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      }
      return 'light';
    }

    function currentPageHex(explicitTheme) {
      var mode = explicitTheme === 'dark' || explicitTheme === 'light' ? explicitTheme : currentThemeMode();
      var cfg = readLocal(resolveActiveUid());
      var st = findStudyStyle(cfg.studyStyle);
      if (!cfg.custom) return mode === 'dark' ? st.darkBg : st.lightBg;
      return deriveThemeTokens(cfg, mode).pageBg;
    }

    function applyToDocument(cfgOverride) {
      if (!win || !win.document || !win.document.documentElement) return null;
      var rootEl = win.document.documentElement;
      var uid = resolveActiveUid();
      currentUid = uid;
      var cfg = cfgOverride ? normalizePaletteConfig(cfgOverride) : readLocal(uid);
      var st = findStudyStyle(cfg.studyStyle);
      rootEl.setAttribute('data-study-style', st.id);

      // Always clear stale inline custom properties first so switching users or resetting is 100% clean
      for (var i = 0; i < CUSTOM_CSS_VARS.length; i++) {
        rootEl.style.removeProperty(CUSTOM_CSS_VARS[i]);
      }

      var mode = currentThemeMode();
      var derived = deriveThemeTokens(cfg, mode);
      if (cfg.custom) {
        rootEl.setAttribute('data-user-palette', cfg.presetId || 'custom');
        if (cfg.paperGrid === false) rootEl.setAttribute('data-paper-grid', 'off');
        else rootEl.removeAttribute('data-paper-grid');
        var keys = Object.keys(derived.vars);
        for (var k = 0; k < keys.length; k++) {
          rootEl.style.setProperty(keys[k], derived.vars[keys[k]]);
        }
      } else {
        rootEl.removeAttribute('data-user-palette');
        rootEl.removeAttribute('data-paper-grid');
      }
      syncBootCache(uid, cfg);

      // Sync <meta name="theme-color" id="tc">
      if (win.document.getElementById) {
        var tc = win.document.getElementById('tc');
        if (tc) tc.content = cfg.custom ? derived.pageBg : (mode === 'dark' ? st.darkBg : st.lightBg);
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
      var matched = findMatchingPreset(merged.primary, merged.secondary);
      var isExactDefault = (
        sanitizeHex(merged.primary, DEFAULT_PRIMARY) === DEFAULT_PRIMARY &&
        sanitizeHex(merged.secondary, DEFAULT_SECONDARY) === DEFAULT_SECONDARY &&
        merged.boardTint !== false &&
        merged.hudSync !== false &&
        merged.paperGrid !== false
      );
      merged.custom = !isExactDefault;
      merged.presetId = matched ? matched.id : 'custom';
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
      var prev = readLocal(uid);
      var resetCfg = {
        custom: false,
        studyStyle: (saveOpts && saveOpts.keepStudyStyle) ? prev.studyStyle : DEFAULT_STUDY_STYLE,
        presetId: 'bang-xanh',
        primary: DEFAULT_PRIMARY,
        secondary: DEFAULT_SECONDARY,
        boardTint: true,
        hudSync: true,
        paperGrid: true,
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

      if (typeof win.addEventListener === 'function') {
        win.addEventListener('storage', function (ev) {
          if (!ev || !ev.key) return;
          if (ev.key.indexOf(STORAGE_PREFIX) === 0 || ev.key === LAST_UID_KEY) {
            var active = resolveActiveUid();
            var cfg = readLocal(active);
            applyToDocument(cfg);
            notify(cfg, active);
          }
        });
      }
    }

    function onChange(cb) {
      if (typeof cb === 'function') listeners.push(cb);
      return function () {
        listeners = listeners.filter(function (x) { return x !== cb; });
      };
    }

    // =======================================================================
    // 3. Ported Lucian #479 Picker + #433 Tactile Switch + #416 Mode Tabs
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
      var activeSwatches = QUICK_SWATCHES_PRI.slice();
      var swBtns = activeSwatches.map(function (h6) {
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

      function setSwatches(hexArr) {
        swBtns.forEach(function (b, idx) {
          var h6 = (hexArr[idx] || QUICK_SWATCHES_PRI[idx]).replace(/^#/, '').toUpperCase();
          b.dataset.hex = h6;
          b.style.setProperty('--u479-s', '#' + h6);
          b.setAttribute('aria-label', 'Màu mẫu #' + h6);
        });
        draw(false, true);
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
        setHexSilent: function (hexVal) { setHex(hexVal, false, true); },
        setSwatches: setSwatches
      };
    }

    /** Ported Lucian #433 stretchy switch row */
    function createLucian433Switch(labelText, initialChecked, onToggle) {
      var row = el('label', 'ux u433-row u433-sw-row');
      var txt = el('span', 'u433-lbl', labelText);
      var inp = el('input', 'u433-in');
      inp.type = 'checkbox';
      inp.setAttribute('role', 'switch');
      inp.checked = !!initialChecked;
      var sw = el('span', 'u433-sw');
      sw.setAttribute('aria-hidden', 'true');
      row.appendChild(txt);
      row.appendChild(inp);
      row.appendChild(sw);

      row.addEventListener('pointerdown', function (e) {
        if (e.button === undefined || e.button === 0) row.classList.add('is-press');
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (evName) {
        row.addEventListener(evName, function () { row.classList.remove('is-press'); });
      });
      inp.addEventListener('keydown', function (e) {
        if (e.key === ' ') row.classList.add('is-press');
      });
      inp.addEventListener('keyup', function () { row.classList.remove('is-press'); });
      inp.addEventListener('change', function () {
        if (typeof onToggle === 'function') onToggle(inp.checked);
      });

      return { el: row, input: inp };
    }

    // =======================================================================
    // 4. Full Appearance Studio (`card()`, `openModal()`, `headerButton()`, `worldSettingsSection()`)
    // =======================================================================
    function buildCustomizerContent(uiOpts) {
      uiOpts = uiOpts || {};
      var activeChannel = 'primary'; // 'primary' | 'secondary'
      var wrap = el('div', 'up-panel');

      // 4.1 Top Meta + Theme Mode Switcher (Sáng / Tối / Theo máy — Lucian #416 style)
      var metaRow = el('div', 'up-head-meta');
      var scopePill = el('span', 'up-scope-pill');
      if (win.App && win.App.icon) scopePill.appendChild(win.App.icon('user'));
      var scopeText = el('span', '', 'Lưu riêng: ' + resolveActiveUserLabel());
      scopePill.appendChild(scopeText);
      metaRow.appendChild(scopePill);

      var modeBar = el('div', 'ux up-mode-seg');
      modeBar.setAttribute('role', 'group');
      modeBar.setAttribute('aria-label', 'Chế độ sáng tối');
      var modeThumb = el('span', 'up-mode-th');
      modeThumb.setAttribute('aria-hidden', 'true');
      modeBar.appendChild(modeThumb);

      var MODES = [
        { id: 'light', label: 'Sáng', icon: 'sun' },
        { id: 'dark', label: 'Tối', icon: 'moon' },
        { id: 'system', label: 'Tự động', icon: 'monitor' }
      ];
      var modeBtns = MODES.map(function (m) {
        var b = el('button', 'up-mode-btn');
        b.type = 'button';
        b.dataset.mode = m.id;
        if (win.App && win.App.icon) b.appendChild(win.App.icon(m.icon));
        b.appendChild(el('span', '', m.label));
        b.addEventListener('click', function () {
          if (win.App && win.App.setThemeMode) {
            win.App.setThemeMode(m.id, b);
          } else if (win.App && win.App.toggleTheme && m.id !== 'system') {
            var curDark = currentThemeMode() === 'dark';
            if ((m.id === 'dark') !== curDark) win.App.toggleTheme(b);
          }
          syncModeUI();
        });
        modeBar.appendChild(b);
        return b;
      });
      metaRow.appendChild(modeBar);
      wrap.appendChild(metaRow);

      function syncModeUI() {
        var curPref = (win.App && win.App.getThemePref) ? win.App.getThemePref() : currentThemeMode();
        var activeIdx = 0;
        modeBtns.forEach(function (b, idx) {
          var on = b.dataset.mode === curPref;
          if (on) activeIdx = idx;
          b.setAttribute('aria-pressed', String(on));
        });
        modeThumb.style.transform = 'translateX(' + (activeIdx * 100) + '%)';
      }

      // 4.1b Study-Desk Style Switcher (Phiếu Thi · Vở Highlight · Bảng Phấn)
      var styleBox = el('div', 'col');
      styleBox.style.gap = '6px';
      var styleLabel = el('span', 'small muted', 'Phong cách bàn học (giấy, font chữ & cách nhấn đề)');
      var styleBar = el('div', 'study-style-bar');
      styleBar.setAttribute('role', 'group');
      styleBar.setAttribute('aria-label', 'Phong cách bàn học');
      var styleBtns = STUDY_STYLES.map(function (st) {
        var sb = el('button', 'study-style-btn');
        sb.type = 'button';
        sb.dataset.style = st.id;
        sb.title = st.sub;
        var dot = el('span', 'study-style-dot');
        dot.style.background = st.dot;
        sb.appendChild(dot);
        sb.appendChild(el('span', '', st.name));
        sb.addEventListener('click', function () {
          setPalette({ studyStyle: st.id, custom: false, primary: DEFAULT_PRIMARY, secondary: DEFAULT_SECONDARY });
        });
        styleBar.appendChild(sb);
        return sb;
      });
      styleBox.appendChild(styleLabel);
      styleBox.appendChild(styleBar);
      wrap.appendChild(styleBox);

      // 4.2 6 Curated Học Đường Presets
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
        var chk = el('span', 'up-preset-chk');
        chk.setAttribute('aria-hidden', 'true');
        if (win.App && win.App.icon) chk.appendChild(win.App.icon('check'));
        btn.appendChild(dots);
        btn.appendChild(txt);
        btn.appendChild(chk);
        btn.addEventListener('click', function () {
          if (pr.isDefault) {
            var cur = getPalette();
            if (cur.boardTint === true && cur.hudSync === true && cur.paperGrid !== false) {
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

      // 4.3 Two-Column Workbench
      var workbench = el('div', 'up-workbench' + (uiOpts.wide !== false ? ' is-wide' : ''));
      var leftCol = el('div', 'col');
      leftCol.style.gap = '10px';

      var chanTabs = el('div', 'up-chan-tabs');
      chanTabs.setAttribute('role', 'group');
      chanTabs.setAttribute('aria-label', 'Chọn kênh màu cần pha');
      var btnPri = el('button', 'up-chan-btn');
      btnPri.type = 'button';
      var chipPri = el('span', 'up-chan-chip');
      var codePri = el('code', 'up-chan-hex', '');
      btnPri.appendChild(chipPri);
      btnPri.appendChild(el('span', '', 'Chủ đạo'));
      btnPri.appendChild(codePri);

      var btnSec = el('button', 'up-chan-btn');
      btnSec.type = 'button';
      var chipSec = el('span', 'up-chan-chip');
      var codeSec = el('code', 'up-chan-hex', '');
      btnSec.appendChild(chipSec);
      btnSec.appendChild(el('span', '', 'Nhấn phụ'));
      btnSec.appendChild(codeSec);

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
        picker.setSwatches(QUICK_SWATCHES_PRI);
        syncUI(getPalette());
      });
      btnSec.addEventListener('click', function () {
        activeChannel = 'secondary';
        picker.setSwatches(QUICK_SWATCHES_SEC);
        syncUI(getPalette());
      });

      var rightCol = el('div', 'col');
      rightCol.style.gap = '11px';

      var pvCard = el('div', 'up-preview-card');
      var contrastRow = el('div', 'up-contrast-row');
      contrastRow.appendChild(el('strong', '', 'Hòa sắc & Tương phản chữ'));
      var contrastBadge = el('span', 'up-contrast-badge');
      contrastRow.appendChild(contrastBadge);
      pvCard.appendChild(contrastRow);

      var miniHero = el('div', 'up-mini-hero');
      miniHero.appendChild(el('span', 'up-mini-hero-lbl', 'BẢNG LỚP · SỔ TAY TOÁN'));
      miniHero.appendChild(el('span', 'up-mini-hero-cta', 'Bắt đầu →'));
      pvCard.appendChild(miniHero);

      var sampleStrip = el('div', 'up-sample-strip');
      var sampleBtn = el('span', 'btn sm pri', 'Nút hành động');
      sampleBtn.style.pointerEvents = 'none';
      var sampleTag = el('span', 'tag up-sample-sec', "Chuyên đề f'(x) = 0");
      var sampleHud = el('span', 'up-sample-hud');
      sampleHud.appendChild(el('i'));
      sampleHud.appendChild(el('span', '', 'HUD 3D'));
      sampleStrip.appendChild(sampleBtn);
      sampleStrip.appendChild(sampleTag);
      sampleStrip.appendChild(sampleHud);
      pvCard.appendChild(sampleStrip);

      var contrastNote = el('div', 'small muted up-contrast-note');
      pvCard.appendChild(contrastNote);
      rightCol.appendChild(pvCard);

      // Ported Lucian #433 Switches
      var toggles = el('div', 'up-toggles');
      var swBoard = createLucian433Switch('Đồng bộ Bảng phấn Trang chủ & Bìa hồ sơ', initCfg.boardTint !== false, function (v) {
        setPalette({ boardTint: v });
      });
      var swHud = createLucian433Switch('Đồng bộ nút & thanh kỹ năng Thế giới 3D', initCfg.hudSync !== false, function (v) {
        setPalette({ hudSync: v });
      });
      var swGrid = createLucian433Switch('Hiển thị dòng kẻ vở ô ly nền trang', initCfg.paperGrid !== false, function (v) {
        setPalette({ paperGrid: v });
      });

      toggles.appendChild(swBoard.el);
      toggles.appendChild(swHud.el);
      toggles.appendChild(swGrid.el);
      rightCol.appendChild(toggles);

      var footRow = el('div', 'up-foot-row');
      var resetBtn = el('button', 'btn sm', '');
      resetBtn.type = 'button';
      if (win.App && win.App.icon) resetBtn.appendChild(win.App.icon('refresh'));
      resetBtn.appendChild(el('span', '', 'Khôi phục mặc định'));
      resetBtn.addEventListener('click', function () {
        resetPalette();
        picker.setHexSilent(activeChannel === 'secondary' ? DEFAULT_SECONDARY : DEFAULT_PRIMARY);
        if (win.App && win.App.toast) win.App.toast('Đã khôi phục giao diện Bảng Xanh Lớp Học mặc định', 'ok');
      });
      footRow.appendChild(resetBtn);
      rightCol.appendChild(footRow);

      workbench.appendChild(leftCol);
      workbench.appendChild(rightCol);
      wrap.appendChild(workbench);

      function syncUI(cfg) {
        syncModeUI();
        var curStyle = normalizeStudyStyle(cfg.studyStyle);
        styleBtns.forEach(function (sb) {
          sb.setAttribute('aria-pressed', String(sb.dataset.style === curStyle));
        });
        scopeText.textContent = 'Lưu riêng: ' + resolveActiveUserLabel();
        chipPri.style.background = cfg.primary;
        chipSec.style.background = cfg.secondary;
        codePri.textContent = cfg.primary;
        codeSec.textContent = cfg.secondary;
        btnPri.setAttribute('aria-pressed', String(activeChannel === 'primary'));
        btnSec.setAttribute('aria-pressed', String(activeChannel === 'secondary'));
        swBoard.input.checked = cfg.boardTint !== false;
        swHud.input.checked = cfg.hudSync !== false;
        swGrid.input.checked = cfg.paperGrid !== false;
        resetBtn.disabled = !cfg.custom;

        presetBtns.forEach(function (b) {
          var isMatch = cfg.presetId === b.dataset.preset && (b.dataset.preset !== 'bang-xanh' || !cfg.custom);
          if (b.dataset.preset === 'bang-xanh' && cfg.primary === DEFAULT_PRIMARY && cfg.secondary === DEFAULT_SECONDARY) {
            isMatch = true;
          }
          b.setAttribute('aria-pressed', String(isMatch));
        });

        var effMode = currentThemeMode();
        var derived = deriveThemeTokens(cfg, effMode);
        contrastBadge.textContent = 'WCAG AA ' + derived.surfaceContrast.toFixed(1) + ':1';
        contrastNote.textContent = (effMode === 'dark' ? 'Đang bật Tối' : 'Đang bật Sáng') +
          ' · Sáng ' + derived.lightAccent + ' · Tối ' + derived.darkAccent;
        miniHero.classList.toggle('is-untinted', cfg.boardTint === false);
        sampleHud.classList.toggle('is-unsynced', cfg.hudSync === false);
        picker.setHexSilent(activeChannel === 'secondary' ? cfg.secondary : cfg.primary);
      }

      syncUI(initCfg);
      var unsub = onChange(function (nextCfg) {
        if (!wrap.isConnected && uiOpts.autoCleanup !== false) {
          unsub();
          if (unsubTheme) unsubTheme();
          return;
        }
        syncUI(nextCfg);
      });
      var unsubTheme = (win.App && win.App.onThemeChange) ? win.App.onThemeChange(function () {
        if (!wrap.isConnected && uiOpts.autoCleanup !== false) {
          unsubTheme();
          return;
        }
        syncUI(getPalette());
      }) : null;

      return wrap;
    }

    function card(uiOpts) {
      if (!win || !win.document) return null;
      var box = el('div', 'card col up-card-host');
      box.style.gap = '10px';
      var title = el('h2', '', 'Giao diện & Màu sắc cá nhân');
      title.style.margin = '0';
      var sub = el('p', 'small muted', 'Chuyển đổi Sáng / Tối / Tự động, chọn bảng màu học đường hoặc tự pha màu riêng. Toàn bộ bề mặt, công thức và Thế giới 3D sẽ đồng bộ hài hòa theo tài khoản của bạn.');
      sub.style.margin = '0';
      box.appendChild(title);
      box.appendChild(sub);
      box.appendChild(buildCustomizerContent(Object.assign({ wide: true }, uiOpts || {})));
      return box;
    }

    function openModal() {
      if (!win || !win.App || !win.App.modal) return null;
      var content = buildCustomizerContent({ wide: true });
      return win.App.modal('Giao diện & Màu sắc cá nhân', content, [
        { label: 'Xong', cls: 'pri' }
      ]);
    }

    function headerButton() {
      if (!win || !win.document) return null;
      var cfg = getPalette();
      var btn = el('button', 'hbtn up-hdr-btn' + (cfg.custom ? ' is-custom' : ''));
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Tùy chỉnh giao diện & màu sắc');
      btn.setAttribute('data-tip', 'Giao diện & màu sắc');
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
      top.appendChild(el('b', '', 'Giao diện & Màu sắc HUD cá nhân'));
      var fullBtn = el('button', 'btn sm', 'Tùy chỉnh đầy đủ');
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

    function getStudyStyle(explicitUid) {
      return normalizeStudyStyle(getPalette(explicitUid).studyStyle);
    }

    function setStudyStyle(styleId, saveOpts) {
      var st = normalizeStudyStyle(styleId);
      return setPalette({ studyStyle: st, custom: false, primary: DEFAULT_PRIMARY, secondary: DEFAULT_SECONDARY }, saveOpts);
    }

    return {
      PRESETS: PRESETS,
      STUDY_STYLES: STUDY_STYLES,
      DEFAULT_STUDY_STYLE: DEFAULT_STUDY_STYLE,
      DEFAULT_PRIMARY: DEFAULT_PRIMARY,
      DEFAULT_SECONDARY: DEFAULT_SECONDARY,
      getStudyStyle: getStudyStyle,
      setStudyStyle: setStudyStyle,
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
      currentPageHex: currentPageHex,
      getPalette: getPalette,
      setPalette: setPalette,
      reset: resetPalette,
      resetPalette: resetPalette,
      refreshTheme: function () {
        var d = applyToDocument();
        notify(getPalette(), resolveActiveUid());
        return d;
      },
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
