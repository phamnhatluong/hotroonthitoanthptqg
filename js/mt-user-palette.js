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
  var BG_IMG_PREFIX = 'mt_user_bg_img_';
  var LAST_UID_KEY = 'mt_user_palette_last_uid';
  var BOOT_CACHE_KEY = 'mt_palette_boot';
  var GLOBAL_DEFAULT_KEY = 'mt_global_default_theme';
  var LOCAL_SHARED_GALLERY_KEY = 'mt_shared_themes_cache';
  var LOCAL_ADMIN_POLICY_KEY = 'mt_admin_theme_policy';
  var DEFAULT_PRIMARY = '#1B5E43';
  var DEFAULT_SECONDARY = '#1D4ED8';
  var DEFAULT_STUDY_STYLE = 'phieu-thi';
  var DEFAULT_BG_OPACITY = 0.85;
  var DEFAULT_BG_BLUR = 2;
  var DEFAULT_BG_SCRIM = 0.22;

  var PAPER_PATTERNS = ['ruled', 'grid', 'dots', 'plain'];
  var BTN_STYLES = ['soft', 'pill', 'sharp', 'tactile'];
  var CARD_RADII = ['sm', 'md', 'lg'];
  var BG_MODES = ['none', 'off', 'color', 'image'];
  var BG_MOTIONS = [
    { id: 'none', label: 'Tĩnh' },
    { id: 'kenburns', label: 'Zoom điện ảnh' },
    { id: 'drift', label: 'Trôi nhẹ' },
    { id: 'breathe', label: 'Hơi thở êm' },
    { id: 'wave', label: 'Sóng nghiêng' },
    { id: 'aurora', label: 'Ánh sáng trôi' }
  ];
  var BG_MOTION_IDS = BG_MOTIONS.map(function (m) { return m.id; });
  var LAZI_BG_SWATCHES = ['#DC2626', '#E11D48', '#1D4ED8', '#0F766E', '#059669', '#7C3AED', '#EA580C', '#EC4899', '#0F172A', '#FEF3C7'];

  var STUDY_STYLE_BASES = {
    'phieu-thi': { pageL: '#F3F6FA', surfL: '#FCFDFE', pageD: '#10141C', surfD: '#171C27' },
    'vo-highlight': { pageL: '#F7F6F0', surfL: '#FFFEFA', pageD: '#111617', surfD: '#182022' },
    'bang-phan': { pageL: '#EFF3F1', surfL: '#FBFCFB', pageD: '#0E1614', surfD: '#15211E' },
    'ngoc-cam': { pageL: '#F1F8F7', surfL: '#FCFEFE', pageD: '#0C1716', surfD: '#122220' }
  };

  var STUDY_STYLES = [
    {
      id: 'phieu-thi',
      name: 'Phiếu Thi',
      sub: 'Giấy thi dịu mắt · Mực Cobalt · Điểm cam ấm',
      dot: '#1D4ED8',
      lightBg: '#F3F6FA',
      darkBg: '#10141C'
    },
    {
      id: 'vo-highlight',
      name: 'Vở Highlight',
      sub: 'Giấy ngà · Mực Teal · Bút dạ quang vàng',
      dot: '#0F5E63',
      lightBg: '#F7F6F0',
      darkBg: '#111617'
    },
    {
      id: 'bang-phan',
      name: 'Bảng Phấn',
      sub: 'Khoáng nhạt · Bảng xanh từ · Phấn Ochre',
      dot: '#1F4D3F',
      lightBg: '#EFF3F1',
      darkBg: '#0E1614'
    },
    {
      id: 'ngoc-cam',
      name: 'Ngọc & Cam',
      sub: 'Xanh ngọc tập trung · Cam hành động · Dịu mắt',
      dot: '#0F766E',
      lightBg: '#F1F8F7',
      darkBg: '#0C1716'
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
    '--line',
    '--line-strong',
    '--r',
    '--r-sm',
    '--r-lg',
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
    '--sc-hero-ink',
    '--sc-hero-muted',
    '--sc-hero-cta-bg',
    '--sc-hero-cta-ink',
    '--sc-hero-sec-bg',
    '--sc-hero-sec-ink',
    '--sc-hero-sec-border',
    '--sc-hero-btn-fg',
    '--sc-hero-glow-1',
    '--sc-hero-glow-2',
    '--sc-hero-shine',
    '--sc-cover-bg',
    '--good',
    '--good-soft',
    '--warn',
    '--warn-soft',
    '--bad',
    '--bad-soft',
    '--chalk-tray',
    '--chalk-tray-deep',
    '--mc-accent',
    '--mc-accent-hover',
    '--mc-accent-bright',
    '--mc-accent-soft',
    '--mc-accent-border',
    '--mc-accent-ink',
    '--mc-bar-grad',
    '--mt-surface-alpha',
    '--mt-bg-blur',
    '--mt-bg-scrim'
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

  function sanitizeOptionalHex(input) {
    if (input === null || input === undefined || input === '') return null;
    return sanitizeHex(String(input), null);
  }

  function normalizePaperPattern(v, paperGridBool) {
    if (PAPER_PATTERNS.indexOf(v) >= 0) return v;
    return paperGridBool === false ? 'plain' : 'ruled';
  }

  function normalizeBtnStyle(v) {
    return BTN_STYLES.indexOf(v) >= 0 ? v : 'soft';
  }

  function normalizeCardRadius(v) {
    return CARD_RADII.indexOf(v) >= 0 ? v : 'md';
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
      var lo = 0.01, hi = l, bestDark = rgbToHex(hslToRgb(h, s, 0.02));
      for (var i = 0; i < 22; i++) {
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
    var loL = l, hiL = 0.98, bestLight = rgbToHex(hslToRgb(h, sLift, 0.98));
    for (var j = 0; j < 22; j++) {
      var midL = (loL + hiL) / 2;
      var candL = rgbToHex(hslToRgb(h, sLift, midL));
      if (minContrastAgainstAll(candL, bgList) >= minRatio) {
        bestLight = candL;
        hiL = midL;
      } else {
        loL = midL;
      }
    }
    if (minContrastAgainstAll(bestLight, bgList) < minRatio && minContrastAgainstAll('#FFFFFF', bgList) > minContrastAgainstAll(bestLight, bgList)) {
      return '#FFFFFF';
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

  function pickBestDirection(bgList) {
    var whiteMin = minContrastAgainstAll('#FFFFFF', bgList);
    var darkMin = minContrastAgainstAll('#0B1120', bgList);
    return whiteMin > darkMin ? 'lighten' : 'darken';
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

  function clampNum(v, min, max, def, decimals) {
    var n = Number(v);
    if (!Number.isFinite(n)) return def;
    var c = Math.max(min, Math.min(max, n));
    if (decimals !== undefined) {
      var mul = Math.pow(10, decimals);
      c = Math.round(c * mul) / mul;
    }
    return c;
  }

  function normalizeBgMode(v) {
    return BG_MODES.indexOf(v) >= 0 ? v : 'none';
  }

  function normalizeBgMotion(val) {
    return BG_MOTION_IDS.indexOf(val) >= 0 ? val : 'none';
  }

  function createDefaultPalette() {
    return {
      custom: false,
      studyStyle: DEFAULT_STUDY_STYLE,
      presetId: 'bang-xanh',
      primary: DEFAULT_PRIMARY,
      secondary: DEFAULT_SECONDARY,
      pageBg: null,
      darkPageBg: null,
      surfaceBg: null,
      darkSurfaceBg: null,
      inkColor: null,
      darkInkColor: null,
      btnInk: null,
      borderColor: null,
      darkBorderColor: null,
      paperPattern: 'ruled',
      btnStyle: 'soft',
      cardRadius: 'md',
      bgMode: 'none',
      bgColor: null,
      bgOpacity: DEFAULT_BG_OPACITY,
      bgBlur: DEFAULT_BG_BLUR,
      bgScrim: DEFAULT_BG_SCRIM,
      bgMotion: 'none',
      themeName: '',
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
    var pageBg = sanitizeOptionalHex(raw.pageBg);
    var darkPageBg = sanitizeOptionalHex(raw.darkPageBg);
    var surfaceBg = sanitizeOptionalHex(raw.surfaceBg);
    var darkSurfaceBg = sanitizeOptionalHex(raw.darkSurfaceBg);
    var inkColor = sanitizeOptionalHex(raw.inkColor);
    var darkInkColor = sanitizeOptionalHex(raw.darkInkColor);
    var btnInk = sanitizeOptionalHex(raw.btnInk);
    var borderColor = sanitizeOptionalHex(raw.borderColor);
    var darkBorderColor = sanitizeOptionalHex(raw.darkBorderColor);
    var paperPattern = normalizePaperPattern(raw.paperPattern, raw.paperGrid);
    var btnStyle = normalizeBtnStyle(raw.btnStyle);
    var cardRadius = normalizeCardRadius(raw.cardRadius);
    var bgMode = normalizeBgMode(raw.bgMode);
    var bgColor = sanitizeOptionalHex(raw.bgColor);
    var bgOpacity = clampNum(raw.bgOpacity, 0.2, 1, DEFAULT_BG_OPACITY, 2);
    var bgBlur = Math.round(clampNum(raw.bgBlur, 0, 20, DEFAULT_BG_BLUR, 0));
    var bgScrim = clampNum(raw.bgScrim, 0, 0.75, DEFAULT_BG_SCRIM, 2);
    var bgMotion = normalizeBgMotion(raw.bgMotion);
    var themeName = String(raw.themeName || '').trim().slice(0, 48);
    var boardTint = raw.boardTint !== false;
    var hudSync = raw.hudSync !== false;
    var paperGrid = paperPattern !== 'plain';
    var matched = findMatchingPreset(primary, secondary);
    var hasColorSlotOverrides = !!(
      pageBg || darkPageBg || surfaceBg || darkSurfaceBg ||
      inkColor || darkInkColor || btnInk || borderColor || darkBorderColor
    );
    var hasShapeOverrides = !!(paperPattern !== 'ruled' || btnStyle !== 'soft' || cardRadius !== 'md');
    var hasSlotOverrides = hasColorSlotOverrides || hasShapeOverrides;
    var presetId = (!hasColorSlotOverrides && matched) ? matched.id : 'custom';
    var isDefaultExact = (
      primary === DEFAULT_PRIMARY &&
      secondary === DEFAULT_SECONDARY &&
      boardTint === true &&
      hudSync === true &&
      paperGrid === true &&
      !hasSlotOverrides
    );
    var custom = raw.custom !== undefined ? ((!!raw.custom || hasSlotOverrides) && !isDefaultExact) : !isDefaultExact;

    if (!custom) {
      return {
        custom: false,
        studyStyle: studyStyle,
        presetId: 'bang-xanh',
        primary: DEFAULT_PRIMARY,
        secondary: DEFAULT_SECONDARY,
        pageBg: null,
        darkPageBg: null,
        surfaceBg: null,
        darkSurfaceBg: null,
        inkColor: null,
        darkInkColor: null,
        btnInk: null,
        borderColor: null,
        darkBorderColor: null,
        paperPattern: 'ruled',
        btnStyle: 'soft',
        cardRadius: 'md',
        bgMode: bgMode,
        bgColor: bgColor,
        bgOpacity: bgOpacity,
        bgBlur: bgBlur,
        bgScrim: bgScrim,
        bgMotion: bgMotion,
        themeName: themeName,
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
      pageBg: pageBg,
      darkPageBg: darkPageBg,
      surfaceBg: surfaceBg,
      darkSurfaceBg: darkSurfaceBg,
      inkColor: inkColor,
      darkInkColor: darkInkColor,
      btnInk: btnInk,
      borderColor: borderColor,
      darkBorderColor: darkBorderColor,
      paperPattern: paperPattern,
      btnStyle: btnStyle,
      cardRadius: cardRadius,
      bgMode: bgMode,
      bgColor: bgColor,
      bgOpacity: bgOpacity,
      bgBlur: bgBlur,
      bgScrim: bgScrim,
      bgMotion: bgMotion,
      themeName: themeName,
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

    // 1. Derive hue-harmonized Light & Dark neutral surfaces, then layer user slot overrides
    var isDefColors = (cfg.primary === DEFAULT_PRIMARY && cfg.secondary === DEFAULT_SECONDARY);
    var styleBase = STUDY_STYLE_BASES[cfg.studyStyle] || STUDY_STYLE_BASES[DEFAULT_STUDY_STYLE];
    var useStyleBaseNeutrals = isDefColors && (
      cfg.pageBg || cfg.darkPageBg || cfg.surfaceBg || cfg.darkSurfaceBg ||
      cfg.inkColor || cfg.darkInkColor || cfg.btnInk || cfg.borderColor || cfg.darkBorderColor ||
      cfg.paperPattern !== 'ruled' || cfg.btnStyle !== 'soft' || cfg.cardRadius !== 'md'
    );
    var sL = isChrom ? Math.min(0.24, Math.max(0.10, pHsl[1] * 0.26)) : 0;
    var pageL = useStyleBaseNeutrals ? styleBase.pageL : (isDefColors ? '#F7F8F5' : rgbToHex(hslToRgb(h, sL * 0.65, 0.973)));
    var surfL = useStyleBaseNeutrals ? styleBase.surfL : '#FFFFFF';
    var surf2L = isDefColors ? '#EDF2EE' : rgbToHex(hslToRgb(h, sL * 1.05, 0.942));
    var surf3L = isDefColors ? '#E1E9E3' : rgbToHex(hslToRgb(h, sL * 1.22, 0.902));
    var inkL = isDefColors ? '#1C2421' : rgbToHex(hslToRgb(h, Math.min(0.20, sL * 1.1), 0.125));
    var ink2L = isDefColors ? '#47544E' : rgbToHex(hslToRgb(h, Math.min(0.16, sL), 0.305));
    var ink3L = isDefColors ? '#5C6A63' : rgbToHex(hslToRgb(h, Math.min(0.14, sL * 0.9), 0.385));

    var sD = isChrom ? Math.min(0.27, Math.max(0.12, pHsl[1] * 0.32)) : 0;
    var pageD = useStyleBaseNeutrals ? styleBase.pageD : (isDefColors ? '#0F1915' : rgbToHex(hslToRgb(h, sD, 0.078)));
    var surfD = useStyleBaseNeutrals ? styleBase.surfD : (isDefColors ? '#16241E' : rgbToHex(hslToRgb(h, sD * 1.05, 0.116)));
    var surf2D = isDefColors ? '#1E3028' : rgbToHex(hslToRgb(h, sD * 1.10, 0.158));
    var surf3D = isDefColors ? '#283E34' : rgbToHex(hslToRgb(h, sD * 1.12, 0.208));
    var inkD = isDefColors ? '#F4F6F0' : rgbToHex(hslToRgb(h, Math.min(0.18, sD * 0.7), 0.955));
    var ink2D = isDefColors ? '#B5C4BC' : rgbToHex(hslToRgb(h, Math.min(0.16, sD * 0.8), 0.760));
    var ink3D = isDefColors ? '#98ABA1' : rgbToHex(hslToRgb(h, Math.min(0.14, sD * 0.75), 0.655));

    if (cfg.pageBg) {
      pageL = cfg.pageBg;
      var pLumL = relativeLuminance(pageL);
      var pLitL = pLumL > 0.45;
      if (!cfg.surfaceBg) {
        if (pLumL < 0.22) {
          // Dark custom pageBg in Light mode: derive elevated dark surfaces (staying in dark luminance range)
          surfL = shiftLightness(pageL, 0.035, 0.08, 0.22);
          surf2L = shiftLightness(surfL, 0.035, 0.10, 0.25);
          surf3L = shiftLightness(surfL, 0.065, 0.12, 0.29);
        } else {
          surf2L = shiftLightness(pageL, pLitL ? -0.035 : 0.05, 0.04, 0.98);
          surf3L = shiftLightness(pageL, pLitL ? -0.07 : 0.09, 0.04, 0.98);
        }
      }
    }
    if (cfg.surfaceBg) {
      surfL = cfg.surfaceBg;
      var sLitL = relativeLuminance(surfL) > 0.45;
      surf2L = shiftLightness(surfL, sLitL ? -0.035 : 0.045, 0.04, 0.97);
      surf3L = shiftLightness(surfL, sLitL ? -0.07 : 0.085, 0.05, 0.96);
    }
    if (cfg.darkPageBg) {
      pageD = cfg.darkPageBg;
      var pLitD = relativeLuminance(pageD) > 0.45;
      if (!cfg.darkSurfaceBg) {
        surfD = shiftLightness(pageD, pLitD ? -0.035 : 0.04, 0.05, 0.95);
        surf2D = shiftLightness(pageD, pLitD ? -0.07 : 0.08, 0.06, 0.95);
        surf3D = shiftLightness(pageD, pLitD ? -0.10 : 0.12, 0.08, 0.95);
      }
    }
    if (cfg.darkSurfaceBg) {
      surfD = cfg.darkSurfaceBg;
      var sLitD = relativeLuminance(surfD) < 0.45;
      surf2D = shiftLightness(surfD, sLitD ? 0.045 : -0.04, 0.05, 0.95);
      surf3D = shiftLightness(surfD, sLitD ? 0.09 : -0.08, 0.06, 0.96);
    }

    var lightSurfaces = [pageL, surfL, surf2L];
    var darkSurfaces = [pageD, surfD, surf2D];
    var lDir = pickBestDirection(lightSurfaces);
    var dDir = pickBestDirection(darkSurfaces);

    if (cfg.pageBg || cfg.surfaceBg || cfg.inkColor || lDir === 'lighten') {
      var lDefaultInk = lDir === 'lighten' ? '#F3F6FA' : inkL;
      var lDefaultInk2 = lDir === 'lighten' ? '#CBD5E1' : ink2L;
      var lDefaultInk3 = lDir === 'lighten' ? '#94A3B8' : ink3L;
      inkL = ensureContrastAgainst(cfg.inkColor || lDefaultInk, lightSurfaces, cfg.inkColor ? 4.5 : 7.0, lDir);
      if (minContrastAgainstAll(inkL, lightSurfaces) < 4.5) inkL = bestInkOn(surfL);
      ink2L = ensureContrastAgainst(lDefaultInk2, lightSurfaces, 4.5, lDir);
      if (minContrastAgainstAll(ink2L, lightSurfaces) < 4.5) ink2L = bestInkOn(surfL);
      ink3L = ensureContrastAgainst(lDefaultInk3, [pageL, surfL], 4.5, lDir);
      if (minContrastAgainstAll(ink3L, [pageL, surfL]) < 4.5) ink3L = ink2L;
    }
    if (cfg.darkPageBg || cfg.darkSurfaceBg || cfg.darkInkColor || dDir === 'darken') {
      var dDefaultInk = dDir === 'darken' ? '#1A2233' : inkD;
      var dDefaultInk2 = dDir === 'darken' ? '#4A5568' : ink2D;
      var dDefaultInk3 = dDir === 'darken' ? '#5A667A' : ink3D;
      inkD = ensureContrastAgainst(cfg.darkInkColor || dDefaultInk, darkSurfaces, cfg.darkInkColor ? 4.5 : 7.0, dDir);
      if (minContrastAgainstAll(inkD, darkSurfaces) < 4.5) inkD = bestInkOn(surfD);
      ink2D = ensureContrastAgainst(dDefaultInk2, darkSurfaces, 4.5, dDir);
      if (minContrastAgainstAll(ink2D, darkSurfaces) < 4.5) ink2D = bestInkOn(surfD);
      ink3D = ensureContrastAgainst(dDefaultInk3, [pageD, surfD], 4.5, dDir);
      if (minContrastAgainstAll(ink3D, [pageD, surfD]) < 4.5) ink3D = ink2D;
    }

    var lightAccent = ensureContrastAgainst(cfg.primary, lightSurfaces, 4.6, lDir);
    var lightSecondary = ensureContrastAgainst(cfg.secondary, lightSurfaces, 4.5, lDir);
    var darkAccent = ensureContrastAgainst(cfg.primary, darkSurfaces, 4.8, dDir);
    var darkSecondary = ensureContrastAgainst(cfg.secondary, darkSurfaces, 4.6, dDir);

    var activeAccent = isDark ? darkAccent : lightAccent;
    var activeSecondary = isDark ? darkSecondary : lightSecondary;
    var activeInk = bestInkOn(activeAccent);
    if (cfg.btnInk) {
      var btnInkDir = relativeLuminance(activeAccent) < 0.22 ? 'lighten' : 'darken';
      var candBtnInk = ensureContrastAgainst(cfg.btnInk, [activeAccent], 4.5, btnInkDir);
      activeInk = contrastRatio(candBtnInk, activeAccent) >= 4.5 ? candBtnInk : bestInkOn(activeAccent);
    } else if (isDark && activeInk !== '#FFFFFF') {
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

    var customBd = isDark ? cfg.darkBorderColor : cfg.borderColor;
    if (customBd) {
      vars['--ux-line'] = rgbaStr(customBd, isDark ? 0.42 : 0.38);
      vars['--ux-line-2'] = customBd;
      vars['--line'] = vars['--ux-line'];
      vars['--line-strong'] = customBd;
    }

    var activeDir = isDark ? dDir : lDir;
    if (!isDark && activeDir === 'lighten') {
      vars['--good'] = '#4ADE80';
      vars['--good-soft'] = 'rgba(74, 222, 128, 0.14)';
      vars['--warn'] = '#FBBF24';
      vars['--warn-soft'] = 'rgba(251, 191, 36, 0.14)';
      vars['--bad'] = '#F87171';
      vars['--bad-soft'] = 'rgba(248, 113, 113, 0.15)';
    } else if (isDark && activeDir === 'darken') {
      vars['--good'] = '#15803D';
      vars['--good-soft'] = '#DCFCE7';
      vars['--warn'] = '#B45309';
      vars['--warn-soft'] = '#FEF3C7';
      vars['--bad'] = '#B91C1C';
      vars['--bad-soft'] = '#FEE2E2';
    }

    if (cfg.cardRadius === 'sm') {
      vars['--r'] = '6px';
      vars['--r-sm'] = '4px';
      vars['--r-lg'] = '10px';
    } else if (cfg.cardRadius === 'lg') {
      vars['--r'] = '18px';
      vars['--r-sm'] = '10px';
      vars['--r-lg'] = '24px';
    }

    var heroSample = activeSurf;
    if (cfg.boardTint) {
      var boardSat = pHsl[1] > 0.05 ? Math.min(0.68, Math.max(0.28, pHsl[1])) : 0.08;
      var b1 = rgbToHex(hslToRgb(h, boardSat, isDark ? 0.18 : 0.23));
      var b2 = rgbToHex(hslToRgb(h, boardSat, isDark ? 0.13 : 0.18));
      var b3 = rgbToHex(hslToRgb(h, boardSat, isDark ? 0.09 : 0.13));
      heroSample = b2;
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
      vars['--sc-hero-ink'] = '#FFFEFA';
      vars['--sc-hero-muted'] = 'rgba(255, 254, 250, 0.88)';
      vars['--sc-hero-cta-bg'] = '#FFFEFA';
      vars['--sc-hero-cta-ink'] = btnFg;
      vars['--sc-hero-sec-bg'] = 'rgba(255, 254, 250, 0.14)';
      vars['--sc-hero-sec-ink'] = '#FFFEFA';
      vars['--sc-hero-sec-border'] = 'rgba(255, 254, 250, 0.42)';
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
      inkContrast: Math.round(contrastRatio(activeInkMain, activeSurf) * 10) / 10,
      heroBgSample: heroSample,
      surfaceContrast: Math.round(contrastRatio(activeAccent, surfaceRef) * 10) / 10,
      buttonContrast: Math.round(contrastRatio(activeAccent, activeInk) * 10) / 10,
      vars: vars
    };
  }

  // =========================================================================
  // 1.5 Compact Share Code Engine (`MT1-...`) & Most-Used / Admin Theme Ranking
  // =========================================================================
  function b64UrlEncodeUtf8(str) {
    var b64;
    if (typeof Buffer === 'function') {
      b64 = Buffer.from(String(str), 'utf8').toString('base64');
    } else {
      b64 = btoa(unescape(encodeURIComponent(String(str))));
    }
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64UrlDecodeUtf8(token) {
    var b64 = String(token || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    if (typeof Buffer === 'function') {
      return Buffer.from(b64, 'base64').toString('utf8');
    }
    return decodeURIComponent(escape(atob(b64)));
  }

  function encodeShareCode(rawCfg) {
    var cfg = normalizePaletteConfig(rawCfg);
    var p = {
      v: 1,
      s: cfg.studyStyle,
      p: cfg.primary,
      c: cfg.secondary
    };
    if (cfg.pageBg) p.pg = cfg.pageBg;
    if (cfg.darkPageBg) p.dpg = cfg.darkPageBg;
    if (cfg.surfaceBg) p.sf = cfg.surfaceBg;
    if (cfg.darkSurfaceBg) p.dsf = cfg.darkSurfaceBg;
    if (cfg.inkColor) p.ik = cfg.inkColor;
    if (cfg.darkInkColor) p.dik = cfg.darkInkColor;
    if (cfg.btnInk) p.bi = cfg.btnInk;
    if (cfg.borderColor) p.bd = cfg.borderColor;
    if (cfg.darkBorderColor) p.dbd = cfg.darkBorderColor;
    if (cfg.paperPattern !== 'ruled') p.pt = cfg.paperPattern;
    if (cfg.btnStyle !== 'soft') p.bs = cfg.btnStyle;
    if (cfg.cardRadius !== 'md') p.cr = cfg.cardRadius;
    if (!cfg.boardTint) p.bt = 0;
    if (!cfg.hudSync) p.hs = 0;
    if (cfg.themeName) p.n = cfg.themeName;
    return 'MT1-' + b64UrlEncodeUtf8(JSON.stringify(p));
  }

  function decodeShareCode(input) {
    if (typeof input !== 'string') return null;
    var m = /(MT1-[A-Za-z0-9_-]{6,})/.exec(input.trim());
    if (!m) return null;
    try {
      var json = b64UrlDecodeUtf8(m[1].slice(4));
      var p = JSON.parse(json);
      if (!p || typeof p !== 'object' || p.v !== 1) return null;
      var raw = {
        studyStyle: p.s,
        primary: p.p,
        secondary: p.c,
        pageBg: p.pg || null,
        darkPageBg: p.dpg || null,
        surfaceBg: p.sf || null,
        darkSurfaceBg: p.dsf || null,
        inkColor: p.ik || null,
        darkInkColor: p.dik || null,
        btnInk: p.bi || null,
        borderColor: p.bd || null,
        darkBorderColor: p.dbd || null,
        paperPattern: p.pt || 'ruled',
        btnStyle: p.bs || 'soft',
        cardRadius: p.cr || 'md',
        boardTint: p.bt !== 0,
        hudSync: p.hs !== 0,
        themeName: p.n || ''
      };
      var norm = normalizePaletteConfig(raw);
      return {
        code: encodeShareCode(norm),
        config: norm,
        name: norm.themeName || ''
      };
    } catch (_) {
      return null;
    }
  }

  function themeFingerprint(rawCfg) {
    var cfg = normalizePaletteConfig(rawCfg);
    return encodeShareCode(Object.assign({}, cfg, { themeName: '' }));
  }

  function shortHash(str) {
    var h1 = 2166136261;
    var s = String(str || '');
    for (var i = 0; i < s.length; i++) {
      h1 ^= s.charCodeAt(i);
      h1 = Math.imul(h1, 16777619);
    }
    return 'th_' + (h1 >>> 0).toString(36);
  }

  function labelForConfig(cfg) {
    if (cfg.themeName) return cfg.themeName;
    var matched = findMatchingPreset(cfg.primary, cfg.secondary);
    var st = findStudyStyle(cfg.studyStyle);
    if (!cfg.custom) return st.name + ' (Mặc định)';
    if (matched && cfg.presetId === matched.id) return matched.name + ' · ' + st.name;
    return 'Tùy chỉnh (' + st.name + ')';
  }

  function computeMostUsedTheme(opts) {
    opts = opts || {};
    var adminPolicy = opts.adminPolicy && typeof opts.adminPolicy === 'object' ? opts.adminPolicy : null;
    var studyPublicDocs = Array.isArray(opts.studyPublicDocs) ? opts.studyPublicDocs : [];
    var sharedThemes = Array.isArray(opts.sharedThemes) ? opts.sharedThemes : [];

    var buckets = {};
    function ensureBucket(cfg, meta) {
      var fp = themeFingerprint(cfg);
      if (!buckets[fp]) {
        buckets[fp] = {
          fingerprint: fp,
          code: encodeShareCode(cfg),
          config: normalizePaletteConfig(cfg),
          label: (meta && meta.label) || labelForConfig(cfg),
          authorName: (meta && meta.authorName) || 'Hệ thống',
          uses: 0,
          updatedAt: Number(meta && meta.updatedAt) || 0,
          voters: {}
        };
      } else {
        if (meta && meta.label && (!buckets[fp].config.themeName || meta.preferLabel)) {
          buckets[fp].label = meta.label;
        }
        if (meta && meta.authorName && buckets[fp].authorName === 'Hệ thống') {
          buckets[fp].authorName = meta.authorName;
        }
        if (meta && Number(meta.updatedAt) > buckets[fp].updatedAt) {
          buckets[fp].updatedAt = Number(meta.updatedAt);
        }
      }
      return buckets[fp];
    }

    STUDY_STYLES.forEach(function (st) {
      ensureBucket({ studyStyle: st.id, primary: DEFAULT_PRIMARY, secondary: DEFAULT_SECONDARY }, {
        label: st.name,
        authorName: 'Hệ thống'
      });
    });
    PRESETS.forEach(function (pr) {
      if (pr.isDefault) return;
      ensureBucket({ studyStyle: DEFAULT_STUDY_STYLE, primary: pr.primary, secondary: pr.secondary }, {
        label: pr.name,
        authorName: 'Hệ thống'
      });
    });

    sharedThemes.forEach(function (sh) {
      if (!sh || !sh.code) return;
      var dec = decodeShareCode(sh.code);
      if (!dec) return;
      var b = ensureBucket(dec.config, {
        label: sh.title || dec.name || labelForConfig(dec.config),
        authorName: sh.authorName || 'Học sinh',
        updatedAt: sh.updatedAt || sh.createdAt || 0,
        preferLabel: !!sh.title
      });
      var explicitUses = Math.max(0, Math.round(Number(sh.usesCount) || 0));
      if (explicitUses > b.uses) b.uses = explicitUses;
    });

    studyPublicDocs.forEach(function (doc) {
      if (!doc || !doc.themeCode) return;
      var dec = decodeShareCode(doc.themeCode);
      if (!dec) return;
      var voter = String(doc.uid || doc.id || '');
      var b = ensureBucket(dec.config, {
        label: doc.themeName || dec.name || labelForConfig(dec.config),
        authorName: doc.name || 'Học sinh',
        updatedAt: doc.updatedAt || 0
      });
      if (voter) {
        if (!b.voters[voter]) {
          b.voters[voter] = true;
          b.uses += 1;
        }
      } else {
        b.uses += 1;
      }
    });

    var ranked = Object.keys(buckets).map(function (fp) { return buckets[fp]; }).sort(function (a, b) {
      if (b.uses !== a.uses) return b.uses - a.uses;
      if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt;
      var aDef = (a.config.studyStyle === DEFAULT_STUDY_STYLE && !a.config.custom) ? 1 : 0;
      var bDef = (b.config.studyStyle === DEFAULT_STUDY_STYLE && !b.config.custom) ? 1 : 0;
      return bDef - aDef;
    });

    var top = ranked[0];
    if (top && top.uses === 0) {
      var defFp = themeFingerprint(createDefaultPalette());
      if (buckets[defFp]) top = buckets[defFp];
    }

    if (adminPolicy && adminPolicy.mode === 'admin_pinned' && adminPolicy.pinnedCode) {
      var pDec = decodeShareCode(adminPolicy.pinnedCode);
      if (pDec) {
        var matchedBucket = buckets[themeFingerprint(pDec.config)];
        var pinWinner = {
          source: 'admin_pinned',
          code: pDec.code,
          config: pDec.config,
          label: String(adminPolicy.label || pDec.name || labelForConfig(pDec.config)).slice(0, 60),
          uses: matchedBucket ? matchedBucket.uses : 0,
          updatedAt: Number(adminPolicy.updatedAt) || 0
        };
        return { mode: 'admin_pinned', winner: pinWinner, ranked: ranked };
      }
    }

    var winner = {
      source: 'most_used',
      code: top ? top.code : encodeShareCode(createDefaultPalette()),
      config: top ? top.config : createDefaultPalette(),
      label: top ? top.label : 'Phiếu Thi (Mặc định)',
      uses: top ? top.uses : 0,
      updatedAt: top ? top.updatedAt : 0
    };
    return { mode: 'most_used', winner: winner, ranked: ranked };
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

  function bgStorageKeyForUid(uid) {
    return BG_IMG_PREFIX + sanitizeUid(uid);
  }

  function createPaletteManager(opts) {
    opts = opts || {};
    var win = opts.window || browserWin || null;
    var storage = opts.localStorage || (win && win.localStorage) || null;
    var nowFn = opts.now || function () { return Date.now(); };
    var listeners = [];
    var currentUid = null;
    var profileBackdropOverride = null;

    function setProfileBackdrop(overrideOrNull) {
      profileBackdropOverride = (overrideOrNull && typeof overrideOrNull === 'object') ? Object.assign({}, overrideOrNull) : null;
      applyToDocument();
      return profileBackdropOverride;
    }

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

    function getBackgroundImage(explicitUid) {
      var uid = resolveActiveUid(explicitUid);
      if (!storage) return '';
      try {
        var val = String(storage.getItem(bgStorageKeyForUid(uid)) || '').trim();
        return /^data:image\/[a-z0-9.+-]+;base64,/i.test(val) ? val : '';
      } catch (_) {
        return '';
      }
    }

    function setBackgroundImage(dataUrl, explicitUid) {
      var uid = resolveActiveUid(explicitUid);
      var clean = String(dataUrl || '').trim();
      if (clean && !/^data:image\/[a-z0-9.+-]+;base64,/i.test(clean)) {
        throw new Error('Định dạng ảnh nền không hợp lệ.');
      }
      if (storage) {
        try {
          if (clean) storage.setItem(bgStorageKeyForUid(uid), clean);
          else if (storage.removeItem) storage.removeItem(bgStorageKeyForUid(uid));
        } catch (err) {
          throw new Error('Ảnh quá lớn với bộ nhớ trình duyệt. Hãy chọn ảnh nhẹ hơn.');
        }
      }
      if (uid === resolveActiveUid()) applyToDocument(readLocal(uid));
      notify(readLocal(uid), uid);
      return clean;
    }

    function clearBackgroundImage(explicitUid) {
      return setBackgroundImage('', explicitUid);
    }

    function compressBackgroundFile(file) {
      return new Promise(function (resolve, reject) {
        if (!file || !/^image\//i.test(file.type || '')) {
          reject(new Error('Vui lòng chọn tệp ảnh (.jpg, .png, .webp, .gif).'));
          return;
        }
        if (file.size > 10 * 1024 * 1024) {
          reject(new Error('Ảnh quá lớn (tối đa 10 MB).'));
          return;
        }
        if (/image\/gif/i.test(file.type) && file.size <= 1.5 * 1024 * 1024 && typeof FileReader !== 'undefined') {
          var rdGif = new FileReader();
          rdGif.onload = function () { resolve(String(rdGif.result || '')); };
          rdGif.onerror = function () { reject(new Error('Không đọc được ảnh GIF này.')); };
          rdGif.readAsDataURL(file);
          return;
        }
        if (!win || !win.document || typeof Image === 'undefined' || typeof URL === 'undefined') {
          reject(new Error('Trình duyệt không hỗ trợ nén ảnh.'));
          return;
        }
        var img = new Image();
        var objUrl = URL.createObjectURL(file);
        img.onload = function () {
          try {
            var maxSide = 1600;
            var w = img.naturalWidth || img.width || 1200;
            var hImg = img.naturalHeight || img.height || 800;
            var scale = Math.min(1, maxSide / Math.max(w, hImg));
            var cw = Math.max(1, Math.round(w * scale));
            var ch = Math.max(1, Math.round(hImg * scale));
            var cv = win.document.createElement('canvas');
            cv.width = cw;
            cv.height = ch;
            var ctx = cv.getContext('2d');
            ctx.drawImage(img, 0, 0, cw, ch);
            URL.revokeObjectURL(objUrl);
            var q = 0.84;
            var out = cv.toDataURL('image/jpeg', q);
            while (out.length > 520000 && q > 0.36) {
              q -= 0.1;
              out = cv.toDataURL('image/jpeg', q);
            }
            resolve(out);
          } catch (e) {
            URL.revokeObjectURL(objUrl);
            reject(e);
          }
        };
        img.onerror = function () {
          URL.revokeObjectURL(objUrl);
          reject(new Error('Không đọc được tệp ảnh này.'));
        };
        img.src = objUrl;
      });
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

    function readGlobalDefaultFromStorage() {
      if (!storage) return null;
      try {
        var raw = storage.getItem(GLOBAL_DEFAULT_KEY);
        if (!raw) return null;
        var parsed = JSON.parse(raw);
        if (!parsed || !parsed.config) return null;
        return {
          source: parsed.source === 'admin_pinned' ? 'admin_pinned' : 'most_used',
          label: String(parsed.label || ''),
          code: String(parsed.code || ''),
          uses: Math.max(0, Math.round(Number(parsed.uses) || 0)),
          config: normalizePaletteConfig(parsed.config),
          updatedAt: Number(parsed.updatedAt) || 0
        };
      } catch (_) {
        return null;
      }
    }

    function hasUserSavedPalette(uid) {
      if (!storage) return false;
      try {
        return storage.getItem(storageKeyForUid(uid)) !== null;
      } catch (_) {
        return false;
      }
    }

    function readLocal(uid) {
      var key = storageKeyForUid(uid);
      if (!storage) return createDefaultPalette();
      try {
        var raw = storage.getItem(key);
        if (raw) return normalizePaletteConfig(JSON.parse(raw));
      } catch (_) {}
      var glob = readGlobalDefaultFromStorage();
      if (glob && glob.config) {
        return normalizePaletteConfig(Object.assign({}, glob.config, { updatedAt: 0 }));
      }
      return createDefaultPalette();
    }

    function syncBootCache(uid, norm) {
      if (!storage) return;
      try {
        var st = findStudyStyle(norm && norm.studyStyle);
        var hasShapeOrStyle = !norm || (
          norm.custom ||
          st.id !== DEFAULT_STUDY_STYLE ||
          norm.paperPattern !== 'ruled' ||
          norm.btnStyle !== 'soft' ||
          norm.cardRadius !== 'md'
        );
        if (!norm || (!norm.custom && st.id === DEFAULT_STUDY_STYLE && !hasShapeOrStyle)) {
          if (storage.removeItem) storage.removeItem(BOOT_CACHE_KEY);
          return;
        }
        if (!norm.custom) {
          storage.setItem(BOOT_CACHE_KEY, JSON.stringify({
            uid: sanitizeUid(uid),
            studyStyle: st.id,
            paperPattern: norm.paperPattern,
            btnStyle: norm.btnStyle,
            cardRadius: norm.cardRadius,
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
          paperPattern: norm.paperPattern,
          btnStyle: norm.btnStyle,
          cardRadius: norm.cardRadius,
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
      if (cfg.paperPattern === 'plain') rootEl.setAttribute('data-paper-grid', 'off');
      else if (cfg.paperPattern === 'grid' || cfg.paperPattern === 'dots') rootEl.setAttribute('data-paper-grid', cfg.paperPattern);
      else rootEl.removeAttribute('data-paper-grid');

      if (cfg.btnStyle && cfg.btnStyle !== 'soft') rootEl.setAttribute('data-btn-style', cfg.btnStyle);
      else rootEl.removeAttribute('data-btn-style');

      if (cfg.cardRadius && cfg.cardRadius !== 'md') rootEl.setAttribute('data-card-radius', cfg.cardRadius);
      else rootEl.removeAttribute('data-card-radius');

      if (cfg.custom) {
        rootEl.setAttribute('data-user-palette', cfg.presetId || 'custom');
        var keys = Object.keys(derived.vars);
        for (var k = 0; k < keys.length; k++) {
          rootEl.style.setProperty(keys[k], derived.vars[keys[k]]);
        }
      } else {
        rootEl.removeAttribute('data-user-palette');
      }

      var bgImg = getBackgroundImage(uid);
      var effMode = 'none';
      var effImg = '';
      var effColor = '';
      var effOp = cfg.bgOpacity;
      var effBlur = cfg.bgBlur;
      var effScrim = cfg.bgScrim;
      var effMotion = normalizeBgMotion(profileBackdropOverride ? profileBackdropOverride.motion : cfg.bgMotion);

      if (profileBackdropOverride && (profileBackdropOverride.mode === 'color' || profileBackdropOverride.mode === 'image')) {
        if (profileBackdropOverride.mode === 'color' && profileBackdropOverride.color) {
          effMode = 'color';
          effColor = sanitizeHex(profileBackdropOverride.color, '#DC2626');
        } else if (profileBackdropOverride.mode === 'image' && profileBackdropOverride.imageUrl) {
          effMode = 'image';
          effImg = String(profileBackdropOverride.imageUrl);
        }
        effOp = clampNum(profileBackdropOverride.opacity, 0.2, 1, cfg.bgOpacity, 2);
        effBlur = Math.round(clampNum(profileBackdropOverride.blur, 0, 20, cfg.bgBlur, 0));
        effScrim = clampNum(profileBackdropOverride.scrim, 0, 0.75, cfg.bgScrim, 2);
      } else {
        var wantedMode = cfg.bgMode || 'none';
        if (wantedMode === 'color' && cfg.bgColor) {
          effMode = 'color';
          effColor = cfg.bgColor;
        } else if (wantedMode === 'image' && bgImg) {
          effMode = 'image';
          effImg = bgImg;
        } else if (wantedMode === 'none' && bgImg) {
          effMode = 'image';
          effImg = bgImg;
        }
      }

      if (effMode === 'color' || effMode === 'image') {
        rootEl.setAttribute('data-has-bg-img', '1');
        rootEl.setAttribute('data-bg-mode', effMode);
        if (effMotion !== 'none') rootEl.setAttribute('data-bg-motion', effMotion);
        else rootEl.removeAttribute('data-bg-motion');
        rootEl.style.setProperty('--mt-surface-alpha', String(effOp));
        rootEl.style.setProperty('--mt-bg-blur', String(effBlur) + 'px');
        rootEl.style.setProperty('--mt-bg-scrim', effMode === 'color' ? '0' : String(effScrim));
      } else {
        rootEl.removeAttribute('data-has-bg-img');
        rootEl.removeAttribute('data-bg-mode');
        rootEl.removeAttribute('data-bg-motion');
      }
      if (win.document.body && win.document.getElementById && win.document.createElement) {
        var bdEl = win.document.getElementById('mt-bg-backdrop');
        if (effMode === 'color' || effMode === 'image') {
          if (!bdEl) {
            bdEl = win.document.createElement('div');
            bdEl.id = 'mt-bg-backdrop';
            bdEl.setAttribute('aria-hidden', 'true');
            var imgLayer = win.document.createElement('div');
            imgLayer.className = 'mt-bg-img';
            var scrimLayer = win.document.createElement('div');
            scrimLayer.className = 'mt-bg-scrim';
            bdEl.appendChild(imgLayer);
            bdEl.appendChild(scrimLayer);
            win.document.body.insertBefore(bdEl, win.document.body.firstChild);
          }
          var il = bdEl.querySelector('.mt-bg-img');
          if (il) {
            if (effMode === 'image') {
              il.style.backgroundImage = 'url("' + effImg.replace(/"/g, '\\"') + '")';
              il.style.backgroundColor = '';
              il.style.filter = '';
            } else {
              il.style.backgroundImage = '';
              il.style.backgroundColor = effColor;
              il.style.filter = 'none';
            }
            if (effMotion !== 'none') il.setAttribute('data-bg-motion', effMotion);
            else il.removeAttribute('data-bg-motion');
          }
          bdEl.hidden = false;
        } else if (bdEl) {
          var ilOff = bdEl.querySelector('.mt-bg-img');
          if (ilOff) {
            ilOff.style.backgroundImage = '';
            ilOff.style.backgroundColor = '';
            ilOff.removeAttribute('data-bg-motion');
          }
          bdEl.hidden = true;
        }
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
      patch = patch || {};
      var uid = resolveActiveUid(saveOpts.uid);
      currentUid = uid;
      var prev = readLocal(uid);
      var merged = Object.assign({}, prev, patch);
      if (patch.paperPattern !== undefined) {
        merged.paperPattern = normalizePaperPattern(patch.paperPattern, merged.paperGrid);
        merged.paperGrid = merged.paperPattern !== 'plain';
      } else if (patch.paperGrid === false) {
        merged.paperPattern = 'plain';
        merged.paperGrid = false;
      } else if (patch.paperGrid === true && prev.paperPattern === 'plain') {
        merged.paperPattern = 'ruled';
        merged.paperGrid = true;
      }
      if (patch.custom === undefined) delete merged.custom;
      if (patch.presetId === undefined) delete merged.presetId;
      var norm = normalizePaletteConfig(merged);
      norm.updatedAt = saveOpts.updatedAt !== undefined ? Number(saveOpts.updatedAt) : nowFn();
      var saved = writeLocal(uid, norm);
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
      var glob = !saveOpts.ignoreGlobal ? readGlobalDefaultFromStorage() : null;
      var resetCfg = (glob && glob.config)
        ? Object.assign({}, glob.config, { updatedAt: saveOpts.updatedAt !== undefined ? Number(saveOpts.updatedAt) : nowFn() })
        : {
            custom: false,
            studyStyle: (saveOpts && saveOpts.keepStudyStyle) ? prev.studyStyle : DEFAULT_STUDY_STYLE,
            presetId: 'bang-xanh',
            primary: DEFAULT_PRIMARY,
            secondary: DEFAULT_SECONDARY,
            pageBg: null,
            darkPageBg: null,
            surfaceBg: null,
            darkSurfaceBg: null,
            inkColor: null,
            darkInkColor: null,
            btnInk: null,
            borderColor: null,
            darkBorderColor: null,
            paperPattern: 'ruled',
            btnStyle: 'soft',
            cardRadius: 'md',
            bgMode: 'none',
            bgColor: null,
            bgOpacity: DEFAULT_BG_OPACITY,
            bgBlur: DEFAULT_BG_BLUR,
            bgScrim: DEFAULT_BG_SCRIM,
            bgMotion: 'none',
            themeName: '',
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

    function applyGlobalDefault(winner) {
      if (!winner || !winner.config) return null;
      var payload = {
        source: winner.source === 'admin_pinned' ? 'admin_pinned' : 'most_used',
        label: String(winner.label || ''),
        code: String(winner.code || encodeShareCode(winner.config)),
        uses: Math.max(0, Math.round(Number(winner.uses) || 0)),
        config: normalizePaletteConfig(winner.config),
        updatedAt: Number(winner.updatedAt) || nowFn()
      };
      if (storage) {
        try { storage.setItem(GLOBAL_DEFAULT_KEY, JSON.stringify(payload)); } catch (_) {}
      }
      var uid = resolveActiveUid();
      if (!hasUserSavedPalette(uid) || readLocal(uid).updatedAt === 0) {
        var appliedCfg = normalizePaletteConfig(Object.assign({}, payload.config, { updatedAt: 0 }));
        applyToDocument(appliedCfg);
        notify(appliedCfg, uid);
      }
      return payload;
    }

    function readCachedSharedGallery() {
      if (!storage) return [];
      try {
        var raw = storage.getItem(LOCAL_SHARED_GALLERY_KEY);
        var arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (_) {
        return [];
      }
    }

    function writeCachedSharedGallery(list) {
      if (!storage) return;
      try { storage.setItem(LOCAL_SHARED_GALLERY_KEY, JSON.stringify((list || []).slice(0, 40))); } catch (_) {}
    }

    function readAdminPolicyLocal() {
      if (!storage) return { mode: 'most_used', pinnedCode: '', label: '', updatedAt: 0 };
      try {
        var raw = storage.getItem(LOCAL_ADMIN_POLICY_KEY);
        return raw ? JSON.parse(raw) : { mode: 'most_used', pinnedCode: '', label: '', updatedAt: 0 };
      } catch (_) {
        return { mode: 'most_used', pinnedCode: '', label: '', updatedAt: 0 };
      }
    }

    var globalStatsCache = null;
    function getGlobalThemeStats() {
      if (globalStatsCache) return globalStatsCache;
      return computeMostUsedTheme({
        adminPolicy: readAdminPolicyLocal(),
        sharedThemes: readCachedSharedGallery(),
        studyPublicDocs: []
      });
    }

    function syncGlobalThemeStats() {
      var localAdmin = readAdminPolicyLocal();
      var localGallery = readCachedSharedGallery();
      var hasCloud = !!(win && win.MTCloud && win.MTCloud.firebaseReady && win.MTCloud.firebaseReady() && win.MTCloud.init);
      if (!hasCloud) {
        globalStatsCache = computeMostUsedTheme({ adminPolicy: localAdmin, sharedThemes: localGallery, studyPublicDocs: [] });
        return Promise.resolve(globalStatsCache);
      }
      return win.MTCloud.init().then(function (S) {
        if (!S || !S.FS || !S.db) return null;
        var F = S.FS, db = S.db;
        var signed = !!(win.MTCloud.state && win.MTCloud.state.user);
        return Promise.all([
          F.getDoc(F.doc(db, 'siteConfig', 'theme')).catch(function () { return null; }),
          F.getDocs(F.query(F.collection(db, 'sharedThemes'), F.limit(40))).catch(function () { return null; }),
          signed ? F.getDocs(F.query(F.collection(db, 'studyPublic'), F.limit(300))).catch(function () { return null; }) : Promise.resolve(null)
        ]).then(function (res) {
          var policy = (res[0] && res[0].exists && res[0].exists()) ? res[0].data() : localAdmin;
          if (policy && storage) { try { storage.setItem(LOCAL_ADMIN_POLICY_KEY, JSON.stringify(policy)); } catch (_) {} }
          var cloudGallery = res[1] ? res[1].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }) : [];
          var mergedGallery = cloudGallery.length ? cloudGallery : localGallery;
          if (cloudGallery.length) writeCachedSharedGallery(cloudGallery);
          var studyDocs = res[2] ? res[2].docs.map(function (d) { return Object.assign({ uid: d.id }, d.data()); }) : [];
          var computed = computeMostUsedTheme({ adminPolicy: policy, sharedThemes: mergedGallery, studyPublicDocs: studyDocs });
          globalStatsCache = computed;
          if (computed && computed.winner && (computed.winner.uses > 0 || computed.mode === 'admin_pinned')) {
            applyGlobalDefault(computed.winner);
          }
          return computed;
        });
      }).catch(function () {
        globalStatsCache = computeMostUsedTheme({ adminPolicy: localAdmin, sharedThemes: localGallery, studyPublicDocs: [] });
        return globalStatsCache;
      });
    }

    function publishSharedTheme(customTitle) {
      var cfg = getPalette();
      var code = encodeShareCode(cfg);
      var fp = themeFingerprint(cfg);
      var id = shortHash(fp);
      var uApp = (win && win.App && win.App.state && win.App.state.user) || {};
      var cleanTitle = String(customTitle || cfg.themeName || labelForConfig(cfg)).trim().slice(0, 80) || 'Giao diện tùy chỉnh';
      var item = {
        id: id,
        title: cleanTitle,
        code: code,
        fingerprint: fp,
        authorUid: uApp.uid || 'guest',
        authorName: String(uApp.name || 'Học sinh').slice(0, 60),
        usesCount: 1,
        createdAt: nowFn(),
        updatedAt: nowFn()
      };
      var list = readCachedSharedGallery().filter(function (x) { return x.id !== id; });
      list.unshift(item);
      writeCachedSharedGallery(list);

      if (cfg.themeName !== cleanTitle) setPalette({ themeName: cleanTitle });

      var hasCloud = !!(win && win.MTCloud && win.MTCloud.firebaseReady && win.MTCloud.firebaseReady() && win.MTCloud.state && win.MTCloud.state.user);
      if (!hasCloud) {
        return Promise.resolve({ ok: true, cloud: false, item: item });
      }
      return win.MTCloud.fsApi().then(function (A) {
        var ref = A.F.doc(A.db, 'sharedThemes', id);
        return A.F.getDoc(ref).then(function (snap) {
          var prevUses = snap.exists() ? (Number(snap.data().usesCount) || 0) : 0;
          var docData = Object.assign({}, item, {
            usesCount: Math.max(prevUses + 1, 1),
            createdAt: snap.exists() ? (snap.data().createdAt || item.createdAt) : item.createdAt
          });
          return A.F.setDoc(ref, docData, { merge: true }).then(function () {
            return syncGlobalThemeStats().then(function () {
              return { ok: true, cloud: true, item: docData };
            });
          });
        });
      }).catch(function () {
        return { ok: true, cloud: false, item: item };
      });
    }

    function saveAdminThemePolicy(policy) {
      var uApp = (win && win.App && win.App.state && win.App.state.user) || {};
      if (uApp.role !== 'admin') {
        return Promise.reject(new Error('Chỉ Quản trị viên mới đổi được cấu hình mặc định toàn web.'));
      }
      var mode = policy && policy.mode === 'admin_pinned' ? 'admin_pinned' : 'most_used';
      var pinnedCode = mode === 'admin_pinned' ? String(policy.pinnedCode || encodeShareCode(getPalette())) : '';
      var label = String((policy && policy.label) || '').trim().slice(0, 60);
      var rec = {
        mode: mode,
        pinnedCode: pinnedCode,
        label: label,
        updatedBy: uApp.uid || '',
        updatedAt: nowFn()
      };
      if (storage) {
        try { storage.setItem(LOCAL_ADMIN_POLICY_KEY, JSON.stringify(rec)); } catch (_) {}
      }
      var hasCloud = !!(win && win.MTCloud && win.MTCloud.firebaseReady && win.MTCloud.firebaseReady() && win.MTCloud.state && win.MTCloud.state.user);
      var syncLocalDone = function () {
        return syncGlobalThemeStats();
      };
      if (!hasCloud) {
        var localStats = computeMostUsedTheme({ adminPolicy: rec, sharedThemes: readCachedSharedGallery(), studyPublicDocs: [] });
        globalStatsCache = localStats;
        applyGlobalDefault(localStats.winner);
        return Promise.resolve({ ok: true, cloud: false, stats: localStats });
      }
      return win.MTCloud.fsApi().then(function (A) {
        return A.F.setDoc(A.F.doc(A.db, 'siteConfig', 'theme'), rec, { merge: true }).then(syncLocalDone).then(function (st) {
          return { ok: true, cloud: true, stats: st };
        });
      }).catch(function (err) {
        var st = computeMostUsedTheme({ adminPolicy: rec, sharedThemes: readCachedSharedGallery(), studyPublicDocs: [] });
        globalStatsCache = st;
        applyGlobalDefault(st.winner);
        return { ok: true, cloud: false, error: err && err.message, stats: st };
      });
    }

    function buildShareUrl(rawCfg) {
      var code = encodeShareCode(rawCfg || getPalette());
      var base = (win && win.location) ? (win.location.origin + win.location.pathname) : '';
      return base + '#/?theme=' + encodeURIComponent(code);
    }

    function checkIncomingShareUrl() {
      if (!win || !win.location) return false;
      var m = /[?&]theme=(MT1-[A-Za-z0-9_-]+)/.exec(win.location.hash || '');
      if (!m) return false;
      var decoded = decodeShareCode(decodeURIComponent(m[1]));
      var cleanedHash = String(win.location.hash).replace(/([?&])theme=MT1-[A-Za-z0-9_-]+(&?)/, function (_, pre, post) {
        return post ? pre : '';
      }).replace(/\?$/, '');
      if (win.history && win.history.replaceState) {
        try { win.history.replaceState(null, '', win.location.pathname + win.location.search + (cleanedHash || '#/')); } catch (_) {}
      }
      if (!decoded || !win.App || !win.App.modal) return false;
      var preview = deriveThemeTokens(decoded.config, currentThemeMode());
      var body = el('div', 'col');
      body.style.gap = '10px';
      body.appendChild(el('p', 'small muted', 'Bạn bè đã chia sẻ một giao diện bàn học (' + (decoded.name || labelForConfig(decoded.config)) + '). Xem trước màu sắc bên dưới:'));
      var dots = el('div', 'up-share-preview-dots');
      [
        ['Nền', preview.pageBg],
        ['Thẻ', preview.vars['--ux-surface']],
        ['Nút', preview.activeAccent],
        ['Nhấn phụ', preview.activeSecondary]
      ].forEach(function (pair) {
        var item = el('span', 'up-share-dot-item');
        var sw = el('i');
        sw.style.background = pair[1];
        item.appendChild(sw);
        item.appendChild(el('span', '', pair[0]));
        dots.appendChild(item);
      });
      body.appendChild(dots);
      win.App.modal('Áp dụng giao diện được chia sẻ?', body, [
        { label: 'Giữ giao diện cũ' },
        {
          label: 'Áp dụng ngay',
          cls: 'pri',
          onclick: function (close) {
            setPalette(decoded.config);
            if (typeof close === 'function') close();
            if (win.App && win.App.toast) win.App.toast('Đã áp dụng giao diện được chia sẻ!', 'ok');
          }
        }
      ]);
      return true;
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
      var allowedTabs = ['presets', 'customize', 'bg', 'share'];
      var activeTab = allowedTabs.indexOf(uiOpts.initialTab) >= 0 ? uiOpts.initialTab : 'presets';
      var activeSlot = 'primary'; // 'primary' | 'secondary' | 'page' | 'surface' | 'ink' | 'btnInk' | 'border'
      var wrap = el('div', 'up-panel');

      // 4.1 Compact Top Meta: User Scope + Theme Mode (Sáng / Tối / Tự động) + Reset
      var metaRow = el('div', 'up-head-meta');
      var scopeLeft = el('div', 'row');
      scopeLeft.style.gap = '6px';
      var scopePill = el('span', 'up-scope-pill');
      if (win.App && win.App.icon) scopePill.appendChild(win.App.icon('user'));
      var scopeText = el('span', '', 'Lưu riêng: ' + resolveActiveUserLabel());
      scopePill.appendChild(scopeText);
      var contrastBadge = el('span', 'up-contrast-badge');
      scopeLeft.appendChild(scopePill);
      scopeLeft.appendChild(contrastBadge);
      metaRow.appendChild(scopeLeft);

      var modeRight = el('div', 'row');
      modeRight.style.gap = '8px';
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
      var resetBtn = el('button', 'btn sm', '');
      resetBtn.type = 'button';
      if (win.App && win.App.icon) resetBtn.appendChild(win.App.icon('refresh'));
      resetBtn.appendChild(el('span', '', 'Về mặc định'));
      resetBtn.addEventListener('click', function () {
        resetPalette();
        if (win.App && win.App.toast) win.App.toast('Đã khôi phục giao diện mặc định', 'ok');
      });
      modeRight.appendChild(modeBar);
      modeRight.appendChild(resetBtn);
      metaRow.appendChild(modeRight);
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

      // 4.2 Realistic Mini Study-Desk Preview Strip
      var liveStage = el('div', 'up-live-stage');
      var liveCard = el('div', 'up-live-card');
      var liveTop = el('div', 'up-live-top');
      liveTop.appendChild(el('b', '', 'Câu 12 · Khảo sát hàm số bậc ba'));
      var liveTag = el('span', 'up-live-tag', 'Lớp 12');
      liveTop.appendChild(liveTag);
      var liveSub = el('div', 'up-live-sub', 'Tìm khoảng đồng biến và cực trị của hàm số y = x³ − 3x + 2.');
      var liveActions = el('div', 'up-live-actions');
      var liveBtn = el('span', 'up-live-btn', 'Bắt đầu làm');
      var liveGhost = el('span', 'up-live-ghost', 'Xem gợi ý');
      liveActions.appendChild(liveBtn);
      liveActions.appendChild(liveGhost);
      liveCard.appendChild(liveTop);
      liveCard.appendChild(liveSub);
      liveCard.appendChild(liveActions);
      liveStage.appendChild(liveCard);
      wrap.appendChild(liveStage);

      // 4.3 Clean 3-Tab Navigation Bar
      var navTabs = el('div', 'up-nav-tabs');
      navTabs.setAttribute('role', 'tablist');
      navTabs.setAttribute('aria-label', 'Danh mục tùy chỉnh giao diện');
      var TAB_DEFS = [
        { id: 'presets', label: 'Mẫu & Phổ biến' },
        { id: 'customize', label: 'Tự chỉnh màu' },
        { id: 'bg', label: 'Ảnh nền' },
        { id: 'share', label: 'Chia sẻ' }
      ];
      var panels = {
        presets: el('div', 'up-tab-panel'),
        customize: el('div', 'up-tab-panel'),
        bg: el('div', 'up-tab-panel'),
        share: el('div', 'up-tab-panel')
      };
      var navBtns = TAB_DEFS.map(function (t) {
        var tb = el('button', 'up-nav-tab');
        tb.type = 'button';
        tb.setAttribute('role', 'tab');
        tb.dataset.tab = t.id;
        tb.textContent = t.label;
        tb.addEventListener('click', function () {
          activeTab = t.id;
          syncTabUI();
        });
        navTabs.appendChild(tb);
        return tb;
      });
      wrap.appendChild(navTabs);

      function syncTabUI() {
        navBtns.forEach(function (b) {
          var on = b.dataset.tab === activeTab;
          b.setAttribute('aria-selected', String(on));
        });
        Object.keys(panels).forEach(function (k) {
          panels[k].hidden = (k !== activeTab);
        });
      }

      // ---------------- TAB 1: Mẫu & Phổ biến ----------------
      var p1 = panels.presets;
      var featuredDefBox = el('div', 'up-featured-def');
      p1.appendChild(featuredDefBox);

      p1.appendChild(el('div', 'up-sec-title', '4 phong cách bàn học'));
      var styleBar = el('div', 'up-style-grid');
      styleBar.setAttribute('role', 'group');
      styleBar.setAttribute('aria-label', 'Phong cách bàn học');
      var styleBtns = STUDY_STYLES.map(function (st) {
        var sb = el('button', 'up-style-card');
        sb.type = 'button';
        sb.dataset.style = st.id;
        var swRow = el('span', 'up-style-swatches');
        var dPage = el('i'); dPage.style.background = currentThemeMode() === 'dark' ? st.darkBg : st.lightBg;
        var dDot = el('i'); dDot.style.background = st.dot;
        swRow.appendChild(dPage);
        swRow.appendChild(dDot);
        var tx = el('span', 'up-style-txt');
        tx.appendChild(el('strong', '', st.name));
        tx.appendChild(el('small', '', st.sub));
        sb.appendChild(swRow);
        sb.appendChild(tx);
        sb.addEventListener('click', function () {
          setPalette({
            studyStyle: st.id,
            custom: false,
            primary: DEFAULT_PRIMARY,
            secondary: DEFAULT_SECONDARY,
            pageBg: null,
            darkPageBg: null,
            surfaceBg: null,
            darkSurfaceBg: null,
            inkColor: null,
            darkInkColor: null,
            btnInk: null,
            borderColor: null,
            darkBorderColor: null
          });
        });
        styleBar.appendChild(sb);
        return sb;
      });
      p1.appendChild(styleBar);

      p1.appendChild(el('div', 'up-sec-title', 'Bảng màu gợi ý & cộng đồng chia sẻ'));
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
            setPalette({
              primary: DEFAULT_PRIMARY,
              secondary: DEFAULT_SECONDARY,
              pageBg: null,
              darkPageBg: null,
              surfaceBg: null,
              darkSurfaceBg: null,
              inkColor: null,
              darkInkColor: null,
              btnInk: null,
              borderColor: null,
              darkBorderColor: null
            });
            return;
          }
          setPalette({ primary: pr.primary, secondary: pr.secondary });
        });
        presetGrid.appendChild(btn);
        return btn;
      });
      p1.appendChild(presetGrid);

      var communityGrid = el('div', 'up-community-list');
      p1.appendChild(communityGrid);
      wrap.appendChild(p1);

      // ---------------- TAB 2: Tự chỉnh chi tiết ----------------
      var p2 = panels.customize;
      var SLOT_DEFS = [
        {
          id: 'primary',
          label: 'Nút bấm',
          swatches: ['1D4ED8', '0F766E', '1B5E43', 'BE123C'],
          getVal: function (c) { return c.primary; },
          setVal: function (hex) { setPalette({ primary: hex }); },
          canAuto: false
        },
        {
          id: 'secondary',
          label: 'Nhấn phụ',
          swatches: ['C2410C', '0F766E', 'B45309', '0369A1'],
          getVal: function (c) { return c.secondary; },
          setVal: function (hex) { setPalette({ secondary: hex }); },
          canAuto: false
        },
        {
          id: 'page',
          label: 'Nền trang',
          swatches: ['F3F6FA', 'F7F6F0', 'F1F8F7', '10141C'],
          getVal: function (c, dark) { return (dark ? c.darkPageBg : c.pageBg) || deriveThemeTokens(c, dark ? 'dark' : 'light').pageBg; },
          hasOverride: function (c, dark) { return !!(dark ? c.darkPageBg : c.pageBg); },
          setVal: function (hex, dark) { setPalette(dark ? { darkPageBg: hex } : { pageBg: hex }); },
          clearVal: function (dark) { setPalette(dark ? { darkPageBg: null } : { pageBg: null }); },
          canAuto: true
        },
        {
          id: 'surface',
          label: 'Nền thẻ',
          swatches: ['FCFDFE', 'FFFEFA', 'EEF2F8', '171C27'],
          getVal: function (c, dark) { return (dark ? c.darkSurfaceBg : c.surfaceBg) || deriveThemeTokens(c, dark ? 'dark' : 'light').vars['--ux-surface']; },
          hasOverride: function (c, dark) { return !!(dark ? c.darkSurfaceBg : c.surfaceBg); },
          setVal: function (hex, dark) { setPalette(dark ? { darkSurfaceBg: hex } : { surfaceBg: hex }); },
          clearVal: function (dark) { setPalette(dark ? { darkSurfaceBg: null } : { surfaceBg: null }); },
          canAuto: true
        },
        {
          id: 'ink',
          label: 'Màu chữ',
          swatches: ['1A2233', '133B38', '1C1F1E', 'E6EAF2'],
          getVal: function (c, dark) { return (dark ? c.darkInkColor : c.inkColor) || deriveThemeTokens(c, dark ? 'dark' : 'light').vars['--ux-ink']; },
          hasOverride: function (c, dark) { return !!(dark ? c.darkInkColor : c.inkColor); },
          setVal: function (hex, dark) { setPalette(dark ? { darkInkColor: hex } : { inkColor: hex }); },
          clearVal: function (dark) { setPalette(dark ? { darkInkColor: null } : { inkColor: null }); },
          canAuto: true
        },
        {
          id: 'btnInk',
          label: 'Chữ trên nút',
          swatches: ['FFFFFF', 'FEF9C3', '0B1530', '141D1A'],
          getVal: function (c, dark) { return c.btnInk || deriveThemeTokens(c, dark ? 'dark' : 'light').activeInk; },
          hasOverride: function (c) { return !!c.btnInk; },
          setVal: function (hex) { setPalette({ btnInk: hex }); },
          clearVal: function () { setPalette({ btnInk: null }); },
          canAuto: true
        },
        {
          id: 'border',
          label: 'Viền khung',
          swatches: ['C3CEDC', 'A9CBC6', 'CBD5E1', '3A4558'],
          getVal: function (c, dark) { return (dark ? c.darkBorderColor : c.borderColor) || deriveThemeTokens(c, dark ? 'dark' : 'light').vars['--ux-accent']; },
          hasOverride: function (c, dark) { return !!(dark ? c.darkBorderColor : c.borderColor); },
          setVal: function (hex, dark) { setPalette(dark ? { darkBorderColor: hex } : { borderColor: hex }); },
          clearVal: function (dark) { setPalette(dark ? { darkBorderColor: null } : { borderColor: null }); },
          canAuto: true
        }
      ];

      function findSlotDef(id) {
        for (var i = 0; i < SLOT_DEFS.length; i++) {
          if (SLOT_DEFS[i].id === id) return SLOT_DEFS[i];
        }
        return SLOT_DEFS[0];
      }

      p2.appendChild(el('div', 'up-sec-title', '1. Chọn thành phần muốn đổi màu'));
      var slotGrid = el('div', 'up-slot-grid');
      slotGrid.setAttribute('role', 'group');
      slotGrid.setAttribute('aria-label', 'Thành phần giao diện cần chỉnh');
      var slotBtns = SLOT_DEFS.map(function (sl) {
        var b = el('button', 'up-slot-pill');
        b.type = 'button';
        b.dataset.slot = sl.id;
        var chip = el('span', 'up-slot-dot');
        var lbl = el('span', '', sl.label);
        b.appendChild(chip);
        b.appendChild(lbl);
        b.addEventListener('click', function () {
          activeSlot = sl.id;
          picker.setSwatches(sl.swatches);
          syncUI(getPalette());
        });
        slotGrid.appendChild(b);
        return { btn: b, chip: chip, def: sl };
      });
      p2.appendChild(slotGrid);

      var workbench = el('div', 'up-workbench' + (uiOpts.wide !== false ? ' is-wide' : ''));
      var editorCard = el('div', 'up-slot-editor col');
      var editorHead = el('div', 'row sp');
      var editorTitle = el('b', '', 'Đang chỉnh: Nút bấm');
      var autoResetSlotBtn = el('button', 'btn sm', 'Tự động');
      autoResetSlotBtn.type = 'button';
      autoResetSlotBtn.addEventListener('click', function () {
        var sl = findSlotDef(activeSlot);
        if (sl.clearVal) sl.clearVal(currentThemeMode() === 'dark');
      });
      editorHead.appendChild(editorTitle);
      editorHead.appendChild(autoResetSlotBtn);
      editorCard.appendChild(editorHead);

      var initCfg = getPalette();
      var picker = createLucian479Picker(initCfg.primary, function (pickedHex) {
        var sl = findSlotDef(activeSlot);
        sl.setVal(pickedHex, currentThemeMode() === 'dark');
      });
      editorCard.appendChild(picker.el);
      workbench.appendChild(editorCard);

      var shapesCol = el('div', 'up-style-options col');
      function buildPillOptionRow(titleText, items, onPick) {
        var box = el('div', 'up-opt-group');
        box.appendChild(el('span', 'up-opt-label', titleText));
        var grp = el('div', 'up-opt-pills');
        grp.setAttribute('role', 'group');
        grp.setAttribute('aria-label', titleText);
        var btns = items.map(function (it) {
          var b = el('button', 'up-opt-pill');
          b.type = 'button';
          b.dataset.val = it[0];
          b.textContent = it[1];
          b.addEventListener('click', function () { onPick(it[0]); });
          grp.appendChild(b);
          return b;
        });
        box.appendChild(grp);
        shapesCol.appendChild(box);
        return btns;
      }

      var patternBtns = buildPillOptionRow('Họa tiết nền trang', [
        ['ruled', 'Kẻ ngang'],
        ['grid', 'Ô vuông'],
        ['dots', 'Chấm bi'],
        ['plain', 'Trơn']
      ], function (v) { setPalette({ paperPattern: v }); });

      var btnStyleBtns = buildPillOptionRow('Kiểu nút bấm', [
        ['soft', 'Bo vừa'],
        ['pill', 'Bo tròn'],
        ['sharp', 'Vuông gọn'],
        ['tactile', 'Nổi khối']
      ], function (v) { setPalette({ btnStyle: v }); });

      var radiusBtns = buildPillOptionRow('Bo góc thẻ', [
        ['sm', 'Gọn'],
        ['md', 'Vừa'],
        ['lg', 'Mềm']
      ], function (v) { setPalette({ cardRadius: v }); });

      var toggles = el('div', 'up-toggles');
      var swBoard = createLucian433Switch('Đồng bộ Hero & Bìa hồ sơ', initCfg.boardTint !== false, function (v) {
        setPalette({ boardTint: v });
      });
      var swHud = createLucian433Switch('Đồng bộ HUD Thế giới 3D', initCfg.hudSync !== false, function (v) {
        setPalette({ hudSync: v });
      });
      toggles.appendChild(swBoard.el);
      toggles.appendChild(swHud.el);
      shapesCol.appendChild(toggles);
      workbench.appendChild(shapesCol);
      p2.appendChild(workbench);
      wrap.appendChild(p2);

      // ---------------- TAB 2B: Nền phía sau (Màu tùy chọn kiểu Lazi hoặc Ảnh tải lên) & Độ mờ trang ----------------
      var pBg = panels.bg;
      var bgBox = el('div', 'up-bg-panel col');
      bgBox.appendChild(el('div', 'up-sec-title', 'Chế độ nền phía sau trang (kiểu Lazi — riêng theo tài khoản)'));

      var bgModePills = el('div', 'up-opt-pills');
      var bgModeBtns = [
        ['none', 'Mặc định'],
        ['color', 'Màu nền (kiểu Lazi)'],
        ['image', 'Ảnh nền tải lên']
      ].map(function (pair) {
        var b = el('button', 'up-opt-pill', pair[1]);
        b.type = 'button';
        b.dataset.bgmode = pair[0];
        b.addEventListener('click', function () {
          if (pair[0] === 'none') {
            setPalette({ bgMode: 'off', bgColor: null });
          } else if (pair[0] === 'color') {
            var curC = getPalette();
            setPalette({ bgMode: 'color', bgColor: curC.bgColor || '#DC2626' });
          } else {
            setPalette({ bgMode: 'image' });
          }
        });
        bgModePills.appendChild(b);
        return b;
      });
      bgBox.appendChild(bgModePills);

      var bgPreview = el('div', 'up-bg-preview');
      var bgPreviewImg = el('div', 'up-bg-preview-img');
      var bgPreviewScrim = el('div', 'up-bg-preview-scrim');
      var bgPreviewCard = el('div', 'up-bg-preview-card');
      bgPreviewCard.appendChild(el('b', '', 'Xem trước nền & độ mờ trang'));
      bgPreviewCard.appendChild(el('small', '', 'Chọn màu đậm kiểu Lazi hoặc tải ảnh lên rồi kéo độ mờ để cân bằng độ rõ chữ.'));
      bgPreview.appendChild(bgPreviewImg);
      bgPreview.appendChild(bgPreviewScrim);
      bgPreview.appendChild(bgPreviewCard);
      bgBox.appendChild(bgPreview);

      // Color Picker section (Lazi style)
      var bgColorBox = el('div', 'up-bg-color-box col');
      var bgColorRow = el('div', 'up-bg-color-row row');
      var bgColorNative = el('input');
      bgColorNative.type = 'color';
      bgColorNative.value = initCfg.bgColor || '#DC2626';
      bgColorNative.setAttribute('aria-label', 'Chọn màu nền phía sau');
      var bgColorHex = el('input');
      bgColorHex.type = 'text';
      bgColorHex.maxLength = 7;
      bgColorHex.placeholder = '#DC2626';
      bgColorHex.value = initCfg.bgColor || '#DC2626';
      bgColorHex.setAttribute('aria-label', 'Mã màu HEX nền phía sau');
      bgColorNative.addEventListener('input', function () {
        var hx = sanitizeHex(bgColorNative.value, '#DC2626');
        bgColorHex.value = hx;
        setPalette({ bgMode: 'color', bgColor: hx });
      });
      bgColorHex.addEventListener('change', function () {
        var hx = sanitizeOptionalHex(bgColorHex.value);
        if (hx) {
          bgColorNative.value = hx;
          setPalette({ bgMode: 'color', bgColor: hx });
        }
      });
      bgColorRow.appendChild(bgColorNative);
      bgColorRow.appendChild(bgColorHex);

      var bgSwatchRow = el('div', 'up-bg-swatches');
      var bgSwatchBtns = LAZI_BG_SWATCHES.map(function (hex) {
        var sb = el('button', 'up-bg-swatch');
        sb.type = 'button';
        sb.style.background = hex;
        sb.dataset.hex = hex;
        sb.title = 'Đổi nền màu ' + hex;
        sb.setAttribute('aria-label', 'Chọn màu nền ' + hex);
        sb.addEventListener('click', function () {
          setPalette({ bgMode: 'color', bgColor: hex });
        });
        bgSwatchRow.appendChild(sb);
        return sb;
      });
      bgColorBox.appendChild(bgColorRow);
      bgColorBox.appendChild(bgSwatchRow);
      bgBox.appendChild(bgColorBox);

      // Image Upload section
      var bgImgBox = el('div', 'row');
      bgImgBox.style.gap = '8px';
      var bgFileInp = el('input');
      bgFileInp.type = 'file';
      bgFileInp.accept = 'image/*';
      bgFileInp.hidden = true;

      var bgUploadBtn = el('button', 'btn sm pri', 'Tải ảnh nền từ máy');
      bgUploadBtn.type = 'button';
      if (win.App && win.App.icon) {
        bgUploadBtn.insertBefore(win.App.icon('upload'), bgUploadBtn.firstChild);
      }
      bgUploadBtn.addEventListener('click', function () {
        bgFileInp.click();
      });

      var bgClearBtn = el('button', 'btn sm', 'Xóa ảnh nền');
      bgClearBtn.type = 'button';
      bgClearBtn.addEventListener('click', function () {
        clearBackgroundImage();
        setPalette({ bgMode: 'off' });
        if (win.App && win.App.toast) win.App.toast('Đã gỡ ảnh nền cá nhân', 'ok');
      });

      bgFileInp.addEventListener('change', function () {
        var f = bgFileInp.files && bgFileInp.files[0];
        if (!f) return;
        bgUploadBtn.disabled = true;
        compressBackgroundFile(f).then(function (dataUrl) {
          setBackgroundImage(dataUrl);
          setPalette({ bgMode: 'image' });
          if (win.App && win.App.toast) win.App.toast('Đã cập nhật ảnh nền cá nhân!', 'ok');
        }).catch(function (err) {
          if (win.App && win.App.toast) win.App.toast((err && err.message) || 'Không tải được ảnh nền.', 'err');
        }).finally(function () {
          bgUploadBtn.disabled = false;
          bgFileInp.value = '';
        });
      });

      bgImgBox.appendChild(bgUploadBtn);
      bgImgBox.appendChild(bgClearBtn);
      bgImgBox.appendChild(bgFileInp);
      bgBox.appendChild(bgImgBox);

      var bgMotionLabel = el('div', 'up-sec-title', 'Chuyển động ảnh nền');
      var bgMotionPills = el('div', 'up-opt-pills');
      var bgMotionBtns = BG_MOTIONS.map(function (mObj) {
        var mb = el('button', 'up-opt-pill', mObj.label);
        mb.type = 'button';
        mb.dataset.bgmotion = mObj.id;
        mb.addEventListener('click', function () {
          setPalette({ bgMotion: mObj.id });
        });
        bgMotionPills.appendChild(mb);
        return mb;
      });
      bgBox.appendChild(bgMotionLabel);
      bgBox.appendChild(bgMotionPills);

      function buildBgSlider(title, minVal, maxVal, stepVal, initialVal, formatFn, onInputVal) {
        var row = el('div', 'up-slider-row');
        var head = el('div', 'up-slider-head');
        var lbl = el('span', '', title);
        var valBadge = el('strong', '', formatFn(initialVal));
        head.appendChild(lbl);
        head.appendChild(valBadge);
        var inp = el('input');
        inp.type = 'range';
        inp.min = String(minVal);
        inp.max = String(maxVal);
        inp.step = String(stepVal);
        inp.value = String(initialVal);
        inp.setAttribute('aria-label', title);
        inp.addEventListener('input', function () {
          var v = Number(inp.value);
          valBadge.textContent = formatFn(v);
          onInputVal(v);
        });
        row.appendChild(head);
        row.appendChild(inp);
        return { el: row, input: inp, valBadge: valBadge };
      }

      var slOpacity = buildBgSlider(
        'Độ mờ lớp trang (kéo trái để hiện rõ nền)',
        20, 100, 1, Math.round((initCfg.bgOpacity || DEFAULT_BG_OPACITY) * 100),
        function (v) { return Math.round(v) + '%'; },
        function (v) { setPalette({ bgOpacity: v / 100 }); }
      );
      var slBlur = buildBgSlider(
        'Độ làm mờ ảnh nền (Blur)',
        0, 20, 1, initCfg.bgBlur !== undefined ? initCfg.bgBlur : DEFAULT_BG_BLUR,
        function (v) { return Math.round(v) + 'px'; },
        function (v) { setPalette({ bgBlur: Math.round(v) }); }
      );
      var slScrim = buildBgSlider(
        'Lớp phủ dịu mắt trên ảnh nền',
        0, 75, 1, Math.round((initCfg.bgScrim !== undefined ? initCfg.bgScrim : DEFAULT_BG_SCRIM) * 100),
        function (v) { return Math.round(v) + '%'; },
        function (v) { setPalette({ bgScrim: v / 100 }); }
      );
      bgBox.appendChild(slOpacity.el);
      bgBox.appendChild(slBlur.el);
      bgBox.appendChild(slScrim.el);

      var bgQuickRow = el('div', 'up-opt-pills');
      [
        ['Rõ nền (65%)', { bgOpacity: 0.65, bgBlur: 1, bgScrim: 0.12 }],
        ['Cân bằng (82%)', { bgOpacity: 0.82, bgBlur: 2, bgScrim: 0.22 }],
        ['Tập trung (94%)', { bgOpacity: 0.94, bgBlur: 5, bgScrim: 0.35 }]
      ].forEach(function (pair) {
        var qb = el('button', 'up-opt-pill', pair[0]);
        qb.type = 'button';
        qb.addEventListener('click', function () { setPalette(pair[1]); });
        bgQuickRow.appendChild(qb);
      });
      bgBox.appendChild(bgQuickRow);
      pBg.appendChild(bgBox);
      wrap.appendChild(pBg);

      // ---------------- TAB 3: Chia sẻ & Bạn bè ----------------
      var p3 = panels.share;
      var shareOutBox = el('div', 'up-share-card col');
      shareOutBox.appendChild(el('b', '', 'Chia sẻ giao diện của bạn cho bạn bè'));
      var nameInput = el('input');
      nameInput.type = 'text';
      nameInput.maxLength = 48;
      nameInput.placeholder = 'Đặt tên gợi nhớ (ví dụ: Bàn học Xanh Ngọc dịu mắt)';
      nameInput.value = initCfg.themeName || '';
      nameInput.setAttribute('aria-label', 'Tên giao diện chia sẻ');

      var shareCodeOut = el('input');
      shareCodeOut.type = 'text';
      shareCodeOut.readOnly = true;
      shareCodeOut.setAttribute('aria-label', 'Mã chia sẻ giao diện');
      shareCodeOut.addEventListener('focus', function () { shareCodeOut.select(); });

      var shareBtnRow = el('div', 'row');
      shareBtnRow.style.gap = '8px';
      var copyLinkBtn = el('button', 'btn sm pri', 'Chép link gửi bạn bè');
      copyLinkBtn.type = 'button';
      var copyCodeBtn = el('button', 'btn sm', 'Chép mã MT1');
      copyCodeBtn.type = 'button';
      var publishBtn = el('button', 'btn sm', 'Đăng lên Thư viện Cộng đồng');
      publishBtn.type = 'button';

      function copyText(txt, msgOk) {
        if (win.navigator && win.navigator.clipboard && win.navigator.clipboard.writeText) {
          win.navigator.clipboard.writeText(txt).then(function () {
            if (win.App && win.App.toast) win.App.toast(msgOk, 'ok');
          }).catch(function () {
            shareCodeOut.select();
            if (win.App && win.App.toast) win.App.toast('Hãy bấm Ctrl+C để sao chép mã.', 'ok');
          });
        } else {
          shareCodeOut.select();
          if (win.App && win.App.toast) win.App.toast('Hãy bấm Ctrl+C để sao chép mã.', 'ok');
        }
      }
      copyLinkBtn.addEventListener('click', function () {
        var cleanN = nameInput.value.trim();
        var cfgNow = cleanN !== getPalette().themeName ? setPalette({ themeName: cleanN }) : getPalette();
        copyText(buildShareUrl(cfgNow), 'Đã sao chép đường dẫn giao diện để gửi bạn bè!');
      });
      copyCodeBtn.addEventListener('click', function () {
        var cleanN = nameInput.value.trim();
        var cfgNow = cleanN !== getPalette().themeName ? setPalette({ themeName: cleanN }) : getPalette();
        copyText(encodeShareCode(cfgNow), 'Đã sao chép mã giao diện!');
      });
      publishBtn.addEventListener('click', function () {
        var titleVal = nameInput.value.trim() || labelForConfig(getPalette());
        publishBtn.disabled = true;
        publishSharedTheme(titleVal).then(function (res) {
          publishBtn.disabled = false;
          renderCommunityAndDefault(getPalette());
          if (win.App && win.App.toast) {
            win.App.toast(res && res.cloud ? 'Đã đăng giao diện lên Thư viện Cộng đồng!' : 'Đã lưu vào Thư viện trên máy này.', 'ok');
          }
        }).catch(function () { publishBtn.disabled = false; });
      });

      shareBtnRow.appendChild(copyLinkBtn);
      shareBtnRow.appendChild(copyCodeBtn);
      shareBtnRow.appendChild(publishBtn);
      shareOutBox.appendChild(nameInput);
      shareOutBox.appendChild(shareCodeOut);
      shareOutBox.appendChild(shareBtnRow);
      p3.appendChild(shareOutBox);

      var shareInBox = el('div', 'up-share-card col');
      shareInBox.appendChild(el('b', '', 'Nhận giao diện từ bạn bè'));
      var importRow = el('div', 'row');
      importRow.style.gap = '8px';
      var importInput = el('input');
      importInput.type = 'text';
      importInput.placeholder = 'Dán mã MT1-... hoặc link #/?theme=MT1-...';
      importInput.style.flex = '1 1 200px';
      importInput.setAttribute('aria-label', 'Nhập mã hoặc link giao diện từ bạn bè');
      var importBtn = el('button', 'btn sm pri', 'Áp dụng');
      importBtn.type = 'button';
      importBtn.addEventListener('click', function () {
        var dec = decodeShareCode(importInput.value);
        if (!dec) {
          if (win.App && win.App.toast) win.App.toast('Mã hoặc đường dẫn giao diện chưa đúng định dạng MT1-.', 'err');
          return;
        }
        setPalette(dec.config);
        importInput.value = '';
        if (win.App && win.App.toast) win.App.toast('Đã áp dụng giao diện: ' + (dec.name || labelForConfig(dec.config)), 'ok');
      });
      importRow.appendChild(importInput);
      importRow.appendChild(importBtn);
      shareInBox.appendChild(importRow);
      p3.appendChild(shareInBox);

      var adminBox = el('div', 'up-share-card col');
      adminBox.hidden = true;
      p3.appendChild(adminBox);
      wrap.appendChild(p3);

      function renderAdminSection() {
        var uApp = (win.App && win.App.state && win.App.state.user) || {};
        if (uApp.role !== 'admin') {
          adminBox.hidden = true;
          return;
        }
        adminBox.hidden = false;
        while (adminBox.firstChild) adminBox.removeChild(adminBox.firstChild);
        var stats = getGlobalThemeStats();
        var curMode = stats ? stats.mode : 'most_used';
        adminBox.appendChild(el('b', '', 'Quản trị viên · Giao diện mặc định toàn web'));
        adminBox.appendChild(el('p', 'small muted', 'Chọn mặc định cho người dùng mới hoặc chưa tự chỉnh: tự lấy giao diện nhiều người dùng nhất, hoặc ghim giao diện bạn đang chọn.'));
        var modeSel = curMode;
        var radRow = el('div', 'up-opt-pills');
        var btnMost = el('button', 'up-opt-pill', 'Tự động: Nhiều người dùng nhất');
        btnMost.type = 'button';
        btnMost.setAttribute('aria-pressed', String(modeSel === 'most_used'));
        var btnPin = el('button', 'up-opt-pill', 'Ghim giao diện QTV đang dùng');
        btnPin.type = 'button';
        btnPin.setAttribute('aria-pressed', String(modeSel === 'admin_pinned'));
        btnMost.addEventListener('click', function () {
          modeSel = 'most_used';
          btnMost.setAttribute('aria-pressed', 'true');
          btnPin.setAttribute('aria-pressed', 'false');
        });
        btnPin.addEventListener('click', function () {
          modeSel = 'admin_pinned';
          btnMost.setAttribute('aria-pressed', 'false');
          btnPin.setAttribute('aria-pressed', 'true');
        });
        radRow.appendChild(btnMost);
        radRow.appendChild(btnPin);
        var admLabel = el('input');
        admLabel.type = 'text';
        admLabel.maxLength = 60;
        admLabel.placeholder = 'Tên hiển thị cho mặc định QTV (tùy chọn)';
        admLabel.value = (stats && stats.winner && stats.winner.label) || '';
        var admSave = el('button', 'btn sm pri', 'Lưu cài đặt mặc định QTV');
        admSave.type = 'button';
        admSave.addEventListener('click', function () {
          admSave.disabled = true;
          saveAdminThemePolicy({
            mode: modeSel,
            pinnedCode: encodeShareCode(getPalette()),
            label: admLabel.value.trim() || labelForConfig(getPalette())
          }).then(function () {
            admSave.disabled = false;
            renderCommunityAndDefault(getPalette());
            if (win.App && win.App.toast) win.App.toast('Đã cập nhật giao diện mặc định toàn web!', 'ok');
          }).catch(function (e) {
            admSave.disabled = false;
            if (win.App && win.App.toast) win.App.toast(e.message || 'Không lưu được', 'err');
          });
        });
        adminBox.appendChild(radRow);
        adminBox.appendChild(admLabel);
        adminBox.appendChild(el('div', 'row', '')).appendChild(admSave);
      }

      function renderCommunityAndDefault() {
        var stats = getGlobalThemeStats();
        while (featuredDefBox.firstChild) featuredDefBox.removeChild(featuredDefBox.firstChild);
        if (stats && stats.winner) {
          var w = stats.winner;
          var wDeriv = deriveThemeTokens(w.config, currentThemeMode());
          var top = el('div', 'row sp');
          var left = el('div', 'col');
          left.style.gap = '2px';
          var badgeTxt = w.source === 'admin_pinned'
            ? 'Mặc định do Quản trị viên ghim'
            : ('Đang dùng nhiều nhất' + (w.uses > 0 ? (' · ' + w.uses + ' người dùng') : ''));
          left.appendChild(el('span', 'up-def-badge', badgeTxt));
          left.appendChild(el('strong', '', w.label || labelForConfig(w.config)));
          var wDots = el('span', 'up-preset-dots');
          [wDeriv.pageBg, wDeriv.vars['--ux-surface'], wDeriv.activeAccent, wDeriv.activeSecondary].forEach(function (hx) {
            var d = el('i'); d.style.background = hx; wDots.appendChild(d);
          });
          var useDefBtn = el('button', 'btn sm pri', 'Dùng mẫu này');
          useDefBtn.type = 'button';
          useDefBtn.addEventListener('click', function () {
            setPalette(w.config);
          });
          top.appendChild(left);
          top.appendChild(el('div', 'row', ''));
          top.lastChild.style.gap = '8px';
          top.lastChild.appendChild(wDots);
          top.lastChild.appendChild(useDefBtn);
          featuredDefBox.appendChild(top);
        }

        while (communityGrid.firstChild) communityGrid.removeChild(communityGrid.firstChild);
        var gallery = readCachedSharedGallery();
        var merged = [];
        var seenFp = {};
        if (stats && stats.ranked) {
          stats.ranked.forEach(function (r) {
            if (r.uses > 0) { seenFp[r.fingerprint] = true; merged.push(r); }
          });
        }
        gallery.forEach(function (g) {
          var dec = decodeShareCode(g.code);
          if (!dec) return;
          var fp = themeFingerprint(dec.config);
          if (seenFp[fp]) return;
          seenFp[fp] = true;
          merged.push({
            fingerprint: fp,
            code: dec.code,
            config: dec.config,
            label: g.title || dec.name || labelForConfig(dec.config),
            authorName: g.authorName || 'Bạn bè',
            uses: Math.max(0, Number(g.usesCount) || 0)
          });
        });
        merged.slice(0, 6).forEach(function (item) {
          var deriv = deriveThemeTokens(item.config, currentThemeMode());
          var cBtn = el('button', 'up-preset-btn');
          cBtn.type = 'button';
          var dts = el('span', 'up-preset-dots');
          [deriv.pageBg, deriv.activeAccent, deriv.activeSecondary].forEach(function (hx) {
            var d = el('i'); d.style.background = hx; dts.appendChild(d);
          });
          var tx = el('span', 'up-preset-txt');
          tx.appendChild(el('strong', '', item.label));
          tx.appendChild(el('small', '', (item.uses > 0 ? item.uses + ' người dùng · ' : '') + (item.authorName || 'Cộng đồng')));
          cBtn.appendChild(dts);
          cBtn.appendChild(tx);
          cBtn.addEventListener('click', function () {
            setPalette(item.config);
          });
          communityGrid.appendChild(cBtn);
        });
      }

      function syncUI(cfg) {
        syncModeUI();
        syncTabUI();
        var effMode = currentThemeMode();
        var isDark = effMode === 'dark';
        var derived = deriveThemeTokens(cfg, effMode);

        scopeText.textContent = 'Lưu riêng: ' + resolveActiveUserLabel();
        contrastBadge.textContent = 'WCAG AA ' + derived.surfaceContrast.toFixed(1) + ':1';
        resetBtn.disabled = !cfg.custom && cfg.studyStyle === DEFAULT_STUDY_STYLE && cfg.paperPattern === 'ruled' && cfg.btnStyle === 'soft' && cfg.cardRadius === 'md';

        var curStyle = normalizeStudyStyle(cfg.studyStyle);
        styleBtns.forEach(function (sb) {
          sb.setAttribute('aria-pressed', String(sb.dataset.style === curStyle));
        });

        presetBtns.forEach(function (b) {
          var isMatch = !hasCustomShape(cfg) && cfg.presetId === b.dataset.preset && (b.dataset.preset !== 'bang-xanh' || !cfg.custom);
          if (!hasCustomShape(cfg) && b.dataset.preset === 'bang-xanh' && cfg.primary === DEFAULT_PRIMARY && cfg.secondary === DEFAULT_SECONDARY) {
            isMatch = true;
          }
          b.setAttribute('aria-pressed', String(isMatch));
        });

        slotBtns.forEach(function (entry) {
          entry.btn.setAttribute('aria-pressed', String(entry.def.id === activeSlot));
          entry.chip.style.background = entry.def.getVal(cfg, isDark);
        });
        var curSlotDef = findSlotDef(activeSlot);
        var hasOv = curSlotDef.hasOverride ? curSlotDef.hasOverride(cfg, isDark) : false;
        editorTitle.textContent = 'Chỉnh: ' + curSlotDef.label + (isDark ? ' (Nền tối)' : ' (Nền sáng)');
        autoResetSlotBtn.hidden = !curSlotDef.canAuto;
        autoResetSlotBtn.disabled = !hasOv;
        picker.setHexSilent(curSlotDef.getVal(cfg, isDark));

        patternBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.val === cfg.paperPattern)); });
        btnStyleBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.val === cfg.btnStyle)); });
        radiusBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.val === cfg.cardRadius)); });
        swBoard.input.checked = cfg.boardTint !== false;
        swHud.input.checked = cfg.hudSync !== false;

        // Live stage preview styling
        liveStage.style.background = derived.pageBg;
        liveStage.style.borderColor = derived.vars['--ux-line-2'];
        liveCard.style.background = derived.vars['--ux-surface'];
        liveCard.style.borderColor = derived.vars['--ux-line-2'];
        liveCard.style.color = derived.vars['--ux-ink'];
        liveCard.style.borderRadius = cfg.cardRadius === 'sm' ? '6px' : (cfg.cardRadius === 'lg' ? '18px' : '12px');
        liveSub.style.color = derived.vars['--ux-ink-2'];
        liveBtn.style.background = derived.activeAccent;
        liveBtn.style.color = derived.activeInk;
        liveBtn.style.borderRadius = cfg.btnStyle === 'pill' ? '999px' : (cfg.btnStyle === 'sharp' ? '6px' : '10px');
        liveGhost.style.borderColor = derived.vars['--ux-line-2'];
        liveGhost.style.color = derived.vars['--ux-ink'];
        liveTag.style.background = derived.vars['--accent2-soft'];
        liveTag.style.color = derived.activeSecondary;

        var activeBgImg = getBackgroundImage();
        var curBgMode = (cfg.bgMode === 'color' && cfg.bgColor)
          ? 'color'
          : ((cfg.bgMode === 'image' && activeBgImg) || (cfg.bgMode === 'none' && activeBgImg))
            ? 'image'
            : (cfg.bgMode === 'image' ? 'image' : 'none');
        bgModeBtns.forEach(function (b) {
          b.setAttribute('aria-pressed', String(b.dataset.bgmode === curBgMode));
        });
        bgColorBox.hidden = curBgMode !== 'color';
        bgImgBox.hidden = curBgMode === 'color';
        bgClearBtn.disabled = !activeBgImg;
        var curBgHex = cfg.bgColor || '#DC2626';
        bgColorNative.value = curBgHex;
        bgColorHex.value = curBgHex;
        bgSwatchBtns.forEach(function (sb) {
          sb.setAttribute('aria-pressed', String(sb.dataset.hex === curBgHex && curBgMode === 'color'));
        });

        bgPreviewImg.style.backgroundImage = (curBgMode === 'image' && activeBgImg) ? ('url("' + activeBgImg.replace(/"/g, '\\"') + '")') : '';
        bgPreviewImg.style.backgroundColor = curBgMode === 'color' ? curBgHex : '';
        bgPreviewImg.style.filter = curBgMode === 'image' ? ('blur(' + (cfg.bgBlur !== undefined ? cfg.bgBlur : DEFAULT_BG_BLUR) + 'px)') : 'none';
        var curMotion = normalizeBgMotion(cfg.bgMotion);
        if (curBgMode !== 'none' && curMotion !== 'none') bgPreviewImg.setAttribute('data-bg-motion', curMotion);
        else bgPreviewImg.removeAttribute('data-bg-motion');
        bgMotionBtns.forEach(function (mb) {
          mb.setAttribute('aria-pressed', String(mb.dataset.bgmotion === curMotion));
        });
        bgPreview.classList.toggle('is-empty', curBgMode === 'none');
        var effOp = cfg.bgOpacity !== undefined ? cfg.bgOpacity : DEFAULT_BG_OPACITY;
        var effScrim = cfg.bgScrim !== undefined ? cfg.bgScrim : DEFAULT_BG_SCRIM;
        bgPreviewScrim.style.background = curBgMode === 'color' ? 'transparent' : rgbaStr(derived.pageBg, effScrim);
        slBlur.el.hidden = curBgMode !== 'image';
        slScrim.el.hidden = curBgMode !== 'image';
        bgPreviewCard.style.background = rgbaStr(derived.vars['--ux-surface'], effOp);
        bgPreviewCard.style.color = derived.vars['--ux-ink'];
        slOpacity.input.value = String(Math.round(effOp * 100));
        slOpacity.valBadge.textContent = Math.round(effOp * 100) + '%';
        slBlur.input.value = String(cfg.bgBlur !== undefined ? cfg.bgBlur : DEFAULT_BG_BLUR);
        slBlur.valBadge.textContent = (cfg.bgBlur !== undefined ? cfg.bgBlur : DEFAULT_BG_BLUR) + 'px';
        slScrim.input.value = String(Math.round(effScrim * 100));
        slScrim.valBadge.textContent = Math.round(effScrim * 100) + '%';

        shareCodeOut.value = encodeShareCode(cfg);
        renderCommunityAndDefault();
        renderAdminSection();
      }

      function hasCustomShape(cfg) {
        return !!(cfg.pageBg || cfg.darkPageBg || cfg.surfaceBg || cfg.darkSurfaceBg ||
          cfg.inkColor || cfg.darkInkColor || cfg.btnInk || cfg.borderColor || cfg.darkBorderColor);
      }

      syncUI(initCfg);
      syncGlobalThemeStats().then(function () {
        if (wrap.isConnected) renderCommunityAndDefault();
      });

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

    function adminThemesTab() {
      if (!win || !win.document) return Promise.resolve(null);
      return syncGlobalThemeStats().then(function (stats) {
        var box = el('div', 'col');
        box.style.gap = '12px';
        var hFn = win.App && win.App.h;
        var modeTxt = stats && stats.mode === 'admin_pinned' ? 'Quản trị viên đã ghim giao diện mặc định' : 'Tự động theo giao diện nhiều người dùng nhất';
        var topCard = el('div', 'card col');
        topCard.style.gap = '8px';
        topCard.appendChild(el('b', '', 'Chế độ mặc định toàn web: ' + modeTxt));
        if (stats && stats.winner) {
          topCard.appendChild(el('div', 'small muted', 'Đang áp dụng cho người mới: ' + stats.winner.label + ' (' + stats.winner.uses + ' lượt dùng)'));
        }
        var actRow = el('div', 'row');
        actRow.style.gap = '8px';
        var bAuto = el('button', 'btn sm' + (stats && stats.mode === 'most_used' ? ' pri' : ''), 'Dùng tự động (Phổ biến nhất)');
        bAuto.type = 'button';
        bAuto.addEventListener('click', function () {
          saveAdminThemePolicy({ mode: 'most_used' }).then(function () {
            if (win.App && win.App.toast) win.App.toast('Đã bật mặc định theo số đông!', 'ok');
            if (win.App && win.App.render) win.App.render();
          });
        });
        var bPin = el('button', 'btn sm' + (stats && stats.mode === 'admin_pinned' ? ' pri' : ''), 'Ghim giao diện QTV đang bật');
        bPin.type = 'button';
        bPin.addEventListener('click', function () {
          saveAdminThemePolicy({ mode: 'admin_pinned', pinnedCode: encodeShareCode(getPalette()), label: labelForConfig(getPalette()) }).then(function () {
            if (win.App && win.App.toast) win.App.toast('Đã ghim giao diện làm mặc định toàn web!', 'ok');
            if (win.App && win.App.render) win.App.render();
          });
        });
        actRow.appendChild(bAuto);
        actRow.appendChild(bPin);
        topCard.appendChild(actRow);
        box.appendChild(topCard);

        var ranked = (stats && stats.ranked) || [];
        var listCard = el('div', 'card col');
        listCard.style.gap = '8px';
        listCard.appendChild(el('b', '', 'Thống kê giao diện được dùng nhiều nhất'));
        ranked.slice(0, 12).forEach(function (r, idx) {
          var row = el('div', 'row sp');
          row.style.borderTop = '1px solid var(--line)';
          row.style.paddingTop = '8px';
          var inf = el('div', 'col');
          inf.appendChild(el('b', '', '#' + (idx + 1) + ' · ' + r.label));
          inf.appendChild(el('span', 'small muted', r.uses + ' người dùng · Tác giả: ' + r.authorName));
          var btns = el('div', 'row');
          btns.style.gap = '6px';
          var bPrev = el('button', 'btn sm', 'Dùng thử');
          bPrev.type = 'button';
          bPrev.addEventListener('click', function () { setPalette(r.config); });
          var bGhim = el('button', 'btn sm pri', 'Ghim mặc định');
          bGhim.type = 'button';
          bGhim.addEventListener('click', function () {
            saveAdminThemePolicy({ mode: 'admin_pinned', pinnedCode: r.code, label: r.label }).then(function () {
              if (win.App && win.App.toast) win.App.toast('Đã ghim: ' + r.label, 'ok');
              if (win.App && win.App.render) win.App.render();
            });
          });
          btns.appendChild(bPrev);
          btns.appendChild(bGhim);
          row.appendChild(inf);
          row.appendChild(btns);
          listCard.appendChild(row);
        });
        if (hFn) box.appendChild(hFn('div', { class: 'tbl-wrap' }, listCard));
        else box.appendChild(listCard);
        return box;
      });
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

    function openModal(initialTab) {
      if (!win || !win.App || !win.App.modal) return null;
      var content = buildCustomizerContent({ wide: true, initialTab: initialTab });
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
      PAPER_PATTERNS: PAPER_PATTERNS,
      BTN_STYLES: BTN_STYLES,
      CARD_RADII: CARD_RADII,
      getStudyStyle: getStudyStyle,
      setStudyStyle: setStudyStyle,
      encodeShareCode: encodeShareCode,
      decodeShareCode: decodeShareCode,
      themeFingerprint: themeFingerprint,
      computeMostUsedTheme: computeMostUsedTheme,
      applyGlobalDefault: applyGlobalDefault,
      getGlobalThemeStats: getGlobalThemeStats,
      syncGlobalThemeStats: syncGlobalThemeStats,
      publishSharedTheme: publishSharedTheme,
      saveAdminThemePolicy: saveAdminThemePolicy,
      buildShareUrl: buildShareUrl,
      checkIncomingShareUrl: checkIncomingShareUrl,
      adminThemesTab: adminThemesTab,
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
      bgStorageKeyForUid: bgStorageKeyForUid,
      getBackgroundImage: getBackgroundImage,
      setBackgroundImage: setBackgroundImage,
      clearBackgroundImage: clearBackgroundImage,
      compressBackgroundFile: compressBackgroundFile,
      setProfileBackdrop: setProfileBackdrop,
      BG_MOTIONS: BG_MOTIONS,
      normalizeBgMotion: normalizeBgMotion,
      LAZI_BG_SWATCHES: LAZI_BG_SWATCHES,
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
    if (browserWin.App) {
      browserWin.App.extAdmin = (browserWin.App.extAdmin || []).filter(function (x) { return x[0] !== 'themes'; }).concat([['themes', 'Giao diện mặc định', singleton.adminThemesTab]]);
    }
  }

  var exported = singleton || createPaletteManager({});
  exported.createPaletteManager = createPaletteManager;
  return exported;
});
