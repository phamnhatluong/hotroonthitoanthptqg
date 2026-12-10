import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const MTUserPalette = require('../js/mt-user-palette.js');
const FBProg = require('../js/firebaseProgressService.js');

function createMockEnv(initialTheme = 'light') {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };

  const styleMap = new Map();
  const attrs = new Map([['data-theme', initialTheme]]);
  const rootEl = {
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    setAttribute: (k, v) => attrs.set(k, String(v)),
    removeAttribute: (k) => attrs.delete(k),
    style: {
      setProperty: (k, v) => styleMap.set(k, String(v)),
      removeProperty: (k) => styleMap.delete(k),
      getPropertyValue: (k) => styleMap.get(k) || '',
    },
  };

  const cloudSaves = [];
  const win = {
    localStorage,
    App: { state: { user: null } },
    MT_CUR: null,
    MTPlatform: {
      saveInputPreferences: (patch) => cloudSaves.push(patch),
    },
    document: {
      documentElement: rootEl,
      querySelectorAll: () => [],
    },
  };

  let clock = 1700000000000;
  const mgr = MTUserPalette.createPaletteManager({
    window: win,
    localStorage,
    now: () => ++clock,
  });

  return { win, localStorage, rootEl, styleMap, attrs, cloudSaves, mgr };
}

test('WCAG AA auto-adaptation guarantees >= 4.5:1 contrast across extreme hues in both Light and Dark modes', () => {
  const extremes = ['#FFFFFF', '#000000', '#FFE066', '#38BDF8', '#05070B', '#BE123C', '#1D4ED8', '#6D28D9'];
  for (const hex of extremes) {
    const light = MTUserPalette.deriveThemeTokens({ custom: true, primary: hex, secondary: '#0369A1' }, 'light');
    assert.ok(
      light.surfaceContrast >= 4.5,
      `Light mode accent (${light.activeAccent} from ${hex}) contrast vs #F7F8F5 was ${light.surfaceContrast}`
    );
    assert.ok(
      light.buttonContrast >= 4.5,
      `Light mode button ink (${light.activeInk} on ${light.activeAccent}) contrast was ${light.buttonContrast}`
    );

    const dark = MTUserPalette.deriveThemeTokens({ custom: true, primary: hex, secondary: '#0369A1' }, 'dark');
    assert.ok(
      dark.surfaceContrast >= 4.7,
      `Dark mode accent (${dark.activeAccent} from ${hex}) contrast vs #16241E was ${dark.surfaceContrast}`
    );
    assert.ok(
      dark.buttonContrast >= 4.5,
      `Dark mode button ink (${dark.activeInk} on ${dark.activeAccent}) contrast was ${dark.buttonContrast}`
    );

    // 3D HUD bright accent must be crisp against dark HUD plate #0F172A
    const hudContrast = MTUserPalette.contrastRatio(dark.vars['--mc-accent-bright'], '#0F172A');
    assert.ok(hudContrast >= 5.0, `3D HUD bright accent contrast was ${hudContrast}`);
  }
});

test('Per-user palette isolation: Account A, Account B, and Guest never bleed colors into one another', () => {
  const env = createMockEnv('light');
  const { win, rootEl, styleMap, cloudSaves, mgr } = env;

  // 1. Login as Alice and pick Phượng Đỏ (#BE123C)
  win.App.state.user = { uid: 'uid_alice', name: 'Alice' };
  mgr.syncActiveUser('uid_alice');
  assert.equal(mgr.getPalette().custom, false);
  assert.equal(styleMap.get('--ux-accent'), undefined);

  mgr.setPalette({ primary: '#BE123C', secondary: '#B45309' });
  assert.equal(mgr.getPalette().presetId, 'phuong-do');
  assert.equal(styleMap.get('--ux-accent'), '#BE123C');
  assert.equal(rootEl.getAttribute('data-user-palette'), 'phuong-do');
  assert.equal(cloudSaves.length, 1);
  assert.equal(cloudSaves[0].userPalette.primary, '#BE123C');

  // 2. Switch session to Bob -> must immediately reset inline CSS to default (#1B5E43, no inline override!)
  win.App.state.user = { uid: 'uid_bob', name: 'Bob' };
  mgr.syncActiveUser('uid_bob');
  assert.equal(mgr.getPalette().custom, false);
  assert.equal(styleMap.get('--ux-accent'), undefined);
  assert.equal(rootEl.getAttribute('data-user-palette'), null);

  // 3. Bob picks Bút Bi Xanh (#1D4ED8)
  mgr.setPalette({ primary: '#1D4ED8', secondary: '#0F766E' });
  assert.equal(styleMap.get('--ux-accent'), '#1D4ED8');

  // 4. Sign out to Guest -> must revert to Guest's clean default
  win.App.state.user = null;
  mgr.syncActiveUser('guest');
  assert.equal(mgr.getPalette().custom, false);
  assert.equal(styleMap.get('--ux-accent'), undefined);

  // 5. Sign back in as Alice -> Alice's Phượng Đỏ (#BE123C) returns immediately!
  win.App.state.user = { uid: 'uid_alice', name: 'Alice' };
  mgr.syncActiveUser('uid_alice');
  assert.equal(mgr.getPalette().primary, '#BE123C');
  assert.equal(styleMap.get('--ux-accent'), '#BE123C');

  // 6. Toggle Dark theme -> Alice's crimson automatically adapts to luminous dark-safe rose!
  rootEl.setAttribute('data-theme', 'dark');
  const darkTokens = mgr.refreshTheme();
  assert.notEqual(styleMap.get('--ux-accent'), '#BE123C');
  assert.ok(darkTokens.surfaceContrast >= 4.8);
});

test('Firebase progress normalization & cloud timestamp reconciliation work cleanly', () => {
  const normalized = FBProg.normalizeProgressDoc(
    {
      uid: 'uid_cloud',
      playerState: {
        settings: {
          userPalette: {
            custom: true,
            presetId: 'lam-chuyen-toan',
            primary: '#0369a1',
            secondary: '#1e40af',
            boardTint: false,
            hudSync: true,
            updatedAt: 1750000000123,
          },
        },
      },
    },
    'uid_cloud',
    'Học sinh Cloud',
    'desktop'
  );

  const up = normalized.playerState.settings.userPalette;
  assert.equal(up.custom, true);
  assert.equal(up.primary, '#0369A1');
  assert.equal(up.secondary, '#1E40AF');
  assert.equal(up.boardTint, false);
  assert.equal(up.hudSync, true);
  assert.equal(up.updatedAt, 1750000000123);

  // Cloud doc newer than local -> applies remote palette and respects boardTint=false
  const env = createMockEnv('light');
  env.win.App.state.user = { uid: 'uid_cloud', name: 'Cloud' };
  const synced = env.mgr.syncFromProgressDoc('uid_cloud', normalized);
  assert.equal(synced.primary, '#0369A1');
  assert.equal(env.styleMap.get('--ux-accent'), '#0369A1');
  assert.equal(env.styleMap.get('--sc-hero-bg'), undefined); // boardTint was false!
  assert.ok(env.styleMap.get('--mc-accent')); // hudSync was true!

  // Reset restores exact school default and removes inline overrides
  env.mgr.reset();
  assert.equal(env.mgr.getPalette().custom, false);
  assert.equal(env.styleMap.get('--ux-accent'), undefined);
});

test('Full surface harmonization, paperGrid toggle, refreshTheme listener sync, and mt_palette_boot cache', () => {
  const env = createMockEnv('dark');
  const { localStorage, rootEl, styleMap, mgr } = env;
  env.win.App.state.user = { uid: 'uid_harmony', name: 'Harmony' };
  mgr.syncActiveUser('uid_harmony');

  const events = [];
  mgr.onChange((cfg) => events.push(cfg));

  // Pick Phượng Đỏ (#BE123C) with paperGrid disabled
  mgr.setPalette({ primary: '#BE123C', secondary: '#B45309', paperGrid: false });
  assert.equal(rootEl.getAttribute('data-paper-grid'), 'off');

  // Dark surfaces must harmonize with crimson hue instead of staying forest-green (#0F1915 / #16241E)
  const darkPage = styleMap.get('--ux-page');
  const darkSurface = styleMap.get('--ux-surface');
  assert.ok(darkPage && darkPage !== '#0F1915', `Expected harmonized dark --ux-page, got ${darkPage}`);
  assert.ok(darkSurface && darkSurface !== '#16241E', `Expected harmonized dark --ux-surface, got ${darkSurface}`);
  assert.ok(MTUserPalette.contrastRatio(styleMap.get('--ux-ink'), darkPage) >= 12.0);
  assert.ok(MTUserPalette.contrastRatio(styleMap.get('--ux-accent'), darkSurface) >= 4.7);

  // Zero-FOUC boot cache must store precomputed light & dark variable maps
  const bootRaw = localStorage.getItem('mt_palette_boot');
  assert.ok(bootRaw, 'Expected mt_palette_boot cache in localStorage');
  const boot = JSON.parse(bootRaw);
  assert.equal(boot.presetId, 'phuong-do');
  assert.equal(boot.paperGrid, false);
  assert.equal(boot.darkBg, darkPage);
  assert.ok(boot.light['--ux-page'] && boot.dark['--ux-page']);

  // Switching to Light theme and calling refreshTheme() must update harmonized surfaces AND notify listeners
  const countBefore = events.length;
  rootEl.setAttribute('data-theme', 'light');
  const lightDerived = mgr.refreshTheme();
  assert.equal(events.length, countBefore + 1, 'refreshTheme() should notify onChange listeners');
  assert.equal(styleMap.get('--ux-page'), boot.lightBg);
  assert.ok(lightDerived.surfaceContrast >= 4.5);

  // Reset clears data-paper-grid, harmonized surface vars, and mt_palette_boot cache
  mgr.reset();
  assert.equal(rootEl.getAttribute('data-paper-grid'), null);
  assert.equal(styleMap.get('--ux-page'), undefined);
  assert.equal(localStorage.getItem('mt_palette_boot'), null);
});

test('Full slot customization (background, cards, text, buttons, borders, pattern, shapes) & dynamic WCAG contrast', () => {
  const env = createMockEnv('light');
  const { rootEl, styleMap, localStorage, mgr } = env;
  env.win.App.state.user = { uid: 'uid_full', name: 'Full Slots' };
  mgr.syncActiveUser('uid_full');

  const saved = mgr.setPalette({
    studyStyle: 'ngoc-cam',
    primary: '#0F766E',
    secondary: '#C2410C',
    pageBg: '#10141C', // Extreme test: picking a dark background while still in Light mode!
    surfaceBg: '#18202C',
    btnInk: '#FEF08A',
    borderColor: '#3B4761',
    paperPattern: 'dots',
    btnStyle: 'pill',
    cardRadius: 'lg',
    themeName: 'Đêm Xanh Ngọc'
  });

  assert.equal(saved.custom, true);
  assert.equal(saved.paperPattern, 'dots');
  assert.equal(saved.btnStyle, 'pill');
  assert.equal(saved.cardRadius, 'lg');
  assert.equal(rootEl.getAttribute('data-study-style'), 'ngoc-cam');
  assert.equal(rootEl.getAttribute('data-paper-grid'), 'dots');
  assert.equal(rootEl.getAttribute('data-btn-style'), 'pill');
  assert.equal(rootEl.getAttribute('data-card-radius'), 'lg');
  assert.equal(styleMap.get('--ux-page'), '#10141C');
  assert.equal(styleMap.get('--ux-surface'), '#18202C');
  assert.equal(styleMap.get('--line-strong'), '#3B4761');
  assert.equal(styleMap.get('--r'), '18px');

  // Dynamic luminance contrast must keep text & accent >= 4.5:1 even on dark pageBg in Light mode!
  assert.ok(MTUserPalette.contrastRatio(styleMap.get('--ux-ink'), '#10141C') >= 7.0);
  assert.ok(MTUserPalette.contrastRatio(styleMap.get('--ux-accent'), '#18202C') >= 4.5);
  assert.ok(MTUserPalette.contrastRatio(styleMap.get('--ux-accent-ink'), styleMap.get('--ux-accent')) >= 4.5);

  // Boot cache preserves shape & pattern
  const boot = JSON.parse(localStorage.getItem('mt_palette_boot'));
  assert.equal(boot.paperPattern, 'dots');
  assert.equal(boot.btnStyle, 'pill');
  assert.equal(boot.cardRadius, 'lg');
});

test('Share code round-trip, Most-Used ranking, Admin pinned default & FBProg preservation', () => {
  const sampleCfg = {
    studyStyle: 'vo-highlight',
    primary: '#0F5E63',
    secondary: '#B45309',
    pageBg: '#F7F6F0',
    surfaceBg: '#FFFEFA',
    inkColor: '#1C1F1E',
    btnInk: '#FFFFFF',
    borderColor: '#C4C3B5',
    paperPattern: 'grid',
    btnStyle: 'tactile',
    cardRadius: 'sm',
    themeName: 'Vở Toán Siêu Rõ'
  };

  const code = MTUserPalette.encodeShareCode(sampleCfg);
  assert.ok(code.startsWith('MT1-'));
  const decodedRaw = MTUserPalette.decodeShareCode(code);
  assert.ok(decodedRaw);
  assert.equal(decodedRaw.name, 'Vở Toán Siêu Rõ');
  assert.equal(decodedRaw.config.studyStyle, 'vo-highlight');
  assert.equal(decodedRaw.config.paperPattern, 'grid');
  assert.equal(decodedRaw.config.btnStyle, 'tactile');
  assert.equal(decodedRaw.config.cardRadius, 'sm');
  assert.equal(decodedRaw.config.pageBg, '#F7F6F0');

  const fullUrl = 'https://hotroonthitoanthptqg.web.app/#/?theme=' + encodeURIComponent(code);
  const decodedUrl = MTUserPalette.decodeShareCode(fullUrl);
  assert.ok(decodedUrl);
  assert.equal(decodedUrl.config.primary, '#0F5E63');

  // Popularity ranking: 3 users vote for sampleCfg -> becomes most_used winner
  const popStats = MTUserPalette.computeMostUsedTheme({
    adminPolicy: { mode: 'most_used' },
    studyPublicDocs: [
      { uid: 'u1', name: 'An', themeCode: code },
      { uid: 'u2', name: 'Bình', themeCode: code },
      { uid: 'u3', name: 'Chi', themeCode: code },
      { uid: 'u4', name: 'Dũng', themeCode: MTUserPalette.encodeShareCode({ primary: '#1D4ED8', secondary: '#0F766E' }) }
    ]
  });
  assert.equal(popStats.mode, 'most_used');
  assert.equal(popStats.winner.uses, 3);
  assert.equal(popStats.winner.config.btnStyle, 'tactile');

  // Admin pinned overrides most_used winner
  const adminPinnedCode = MTUserPalette.encodeShareCode({ studyStyle: 'ngoc-cam', primary: '#0F766E', secondary: '#C2410C', btnStyle: 'pill' });
  const pinStats = MTUserPalette.computeMostUsedTheme({
    adminPolicy: { mode: 'admin_pinned', pinnedCode: adminPinnedCode, label: 'Chủ đề Tuần Lễ Thi Thử' },
    studyPublicDocs: [
      { uid: 'u1', themeCode: code },
      { uid: 'u2', themeCode: code }
    ]
  });
  assert.equal(pinStats.mode, 'admin_pinned');
  assert.equal(pinStats.winner.source, 'admin_pinned');
  assert.equal(pinStats.winner.label, 'Chủ đề Tuần Lễ Thi Thử');
  assert.equal(pinStats.winner.config.studyStyle, 'ngoc-cam');

  // applyGlobalDefault updates unconfigured users without overwriting personal customizations
  const env = createMockEnv('light');
  const { mgr } = env;
  env.win.App.state.user = { uid: 'uid_newbie', name: 'Newbie' };
  mgr.syncActiveUser('uid_newbie');
  mgr.applyGlobalDefault(pinStats.winner);
  assert.equal(mgr.getPalette('uid_newbie').studyStyle, 'ngoc-cam');
  assert.equal(mgr.getPalette('uid_newbie').btnStyle, 'pill');

  // User with saved personal palette keeps their own choice
  env.win.App.state.user = { uid: 'uid_custom', name: 'Custom' };
  mgr.syncActiveUser('uid_custom');
  mgr.setPalette({ primary: '#BE123C', secondary: '#B45309', btnStyle: 'sharp' });
  mgr.applyGlobalDefault(popStats.winner);
  assert.equal(mgr.getPalette('uid_custom').primary, '#BE123C');
  assert.equal(mgr.getPalette('uid_custom').btnStyle, 'sharp');

  // FBProg preserves all new slots
  const fbNorm = FBProg.normalizeProgressDoc({
    uid: 'uid_fb',
    playerState: { settings: { userPalette: sampleCfg } }
  }, 'uid_fb', 'Học sinh', 'desktop');
  const fbUp = fbNorm.playerState.settings.userPalette;
  assert.equal(fbUp.studyStyle, 'vo-highlight');
  assert.equal(fbUp.pageBg, '#F7F6F0');
  assert.equal(fbUp.paperPattern, 'grid');
  assert.equal(fbUp.btnStyle, 'tactile');
  assert.equal(fbUp.cardRadius, 'sm');
  assert.equal(fbUp.themeName, 'Vở Toán Siêu Rõ');
});

test('Light mode with boardTint or dark custom colors guarantees crisp hero and surface text contrast', () => {
  // 1. boardTint: true emits light hero ink & CTA button contrast >= 7.0:1 across all presets
  for (const preset of MTUserPalette.PRESETS) {
    const t = MTUserPalette.deriveThemeTokens({
      custom: true,
      primary: preset.primary,
      secondary: preset.secondary,
      boardTint: true
    }, 'light');
    assert.ok(t.vars['--sc-hero-ink'], `Missing --sc-hero-ink for preset ${preset.id}`);
    assert.ok(t.vars['--sc-hero-muted'], `Missing --sc-hero-muted for preset ${preset.id}`);
    assert.ok(t.vars['--sc-hero-cta-ink'], `Missing --sc-hero-cta-ink for preset ${preset.id}`);
    const heroInkRatio = MTUserPalette.contrastRatio(t.vars['--sc-hero-ink'], t.heroBgSample);
    const ctaRatio = MTUserPalette.contrastRatio(t.vars['--sc-hero-cta-ink'], t.vars['--sc-hero-cta-bg']);
    const secRatio = MTUserPalette.contrastRatio(t.vars['--sc-hero-sec-ink'], t.heroBgSample);
    assert.ok(heroInkRatio >= 7.0, `Preset ${preset.id} hero ink contrast ${heroInkRatio} < 7.0`);
    assert.ok(ctaRatio >= 7.0, `Preset ${preset.id} CTA contrast ${ctaRatio} < 7.0`);
    assert.ok(secRatio >= 7.0, `Preset ${preset.id} secondary CTA contrast ${secRatio} < 7.0`);
  }

  // 2. User chooses dark custom pageBg in Light mode (with and without explicit surfaceBg / inkColor)
  const darkConfigs = [
    { custom: true, primary: '#1B5E43', secondary: '#1D4ED8', pageBg: '#0F172A' },
    { custom: true, primary: '#1D4ED8', secondary: '#0F766E', pageBg: '#1B543D', inkColor: '#111827' },
    { custom: true, primary: '#6D28D9', secondary: '#BE123C', pageBg: '#1E1B4B', surfaceBg: '#111827' },
    { custom: true, primary: '#0369A1', secondary: '#1E40AF', pageBg: '#18181B', surfaceBg: '#27272A', inkColor: '#09090B' }
  ];
  for (const cfg of darkConfigs) {
    const t = MTUserPalette.deriveThemeTokens(cfg, 'light');
    const inkOnPage = MTUserPalette.contrastRatio(t.vars['--ux-ink'], t.vars['--ux-page']);
    const inkOnSurf = MTUserPalette.contrastRatio(t.vars['--ux-ink'], t.vars['--ux-surface']);
    const ink2OnSurf = MTUserPalette.contrastRatio(t.vars['--ux-ink-2'], t.vars['--ux-surface']);
    const ink3OnPage = MTUserPalette.contrastRatio(t.vars['--ux-ink-3'], t.vars['--ux-page']);
    const accOnSurf = MTUserPalette.contrastRatio(t.vars['--accent'], t.vars['--ux-surface']);
    assert.ok(inkOnPage >= 4.5, `Light mode dark-bg --ux-ink vs --ux-page was ${inkOnPage}`);
    assert.ok(inkOnSurf >= 4.5, `Light mode dark-bg --ux-ink vs --ux-surface was ${inkOnSurf}`);
    assert.ok(ink2OnSurf >= 4.5, `Light mode dark-bg --ux-ink-2 vs --ux-surface was ${ink2OnSurf}`);
    assert.ok(ink3OnPage >= 4.5, `Light mode dark-bg --ux-ink-3 vs --ux-page was ${ink3OnPage}`);
    assert.ok(accOnSurf >= 4.5, `Light mode dark-bg --accent vs --ux-surface was ${accOnSurf}`);
  }
});

test('Personal background image upload storage, per-user isolation, and page opacity/blur/scrim controls', () => {
  const env = createMockEnv('light');
  const { win, localStorage, rootEl, styleMap, mgr } = env;

  // 1. User A uploads a personal background photo and lowers opacity to 0.62
  win.App.state.user = { uid: 'uid_bg_a', name: 'An' };
  mgr.syncActiveUser('uid_bg_a');
  const dummyImgA = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
  mgr.setBackgroundImage(dummyImgA);
  mgr.setPalette({ bgOpacity: 0.62, bgBlur: 4, bgScrim: 0.15 });

  assert.equal(mgr.getBackgroundImage(), dummyImgA);
  assert.equal(rootEl.getAttribute('data-has-bg-img'), '1');
  assert.equal(styleMap.get('--mt-surface-alpha'), '0.62');
  assert.equal(styleMap.get('--mt-bg-blur'), '4px');
  assert.equal(styleMap.get('--mt-bg-scrim'), '0.15');

  // Share code & boot cache never embed base64 image data
  const shareCode = mgr.encodeShareCode(mgr.getPalette());
  assert.equal(shareCode.includes('data:image'), false);
  const boot = JSON.parse(localStorage.getItem('mt_palette_boot') || 'null');
  if (boot) assert.equal(JSON.stringify(boot).includes('data:image'), false);

  // 2. Switching to User B or Guest cleanly isolates background photo
  win.App.state.user = { uid: 'uid_bg_b', name: 'Binh' };
  mgr.syncActiveUser('uid_bg_b');
  assert.equal(mgr.getBackgroundImage(), '');
  assert.equal(rootEl.getAttribute('data-has-bg-img'), null);

  // 3. Clamping extreme opacity/blur/scrim bounds
  mgr.setPalette({ bgOpacity: 0.01, bgBlur: 99, bgScrim: 5 });
  assert.equal(mgr.getPalette().bgOpacity, 0.2);
  assert.equal(mgr.getPalette().bgBlur, 20);
  assert.equal(mgr.getPalette().bgScrim, 0.75);

  // 4. Returning to User A restores photo & opacity cleanly, then clearBackgroundImage removes it
  win.App.state.user = { uid: 'uid_bg_a', name: 'An' };
  mgr.syncActiveUser('uid_bg_a');
  assert.equal(mgr.getBackgroundImage(), dummyImgA);
  assert.equal(rootEl.getAttribute('data-has-bg-img'), '1');
  mgr.clearBackgroundImage();
  assert.equal(mgr.getBackgroundImage(), '');
  assert.equal(rootEl.getAttribute('data-has-bg-img'), null);

  // 5. Lazi-style custom solid color backdrop & temporary profile backdrop override
  mgr.setPalette({ bgMode: 'color', bgColor: '#FF0000', bgOpacity: 0.78 });
  assert.equal(mgr.getPalette().bgMode, 'color');
  assert.equal(mgr.getPalette().bgColor, '#FF0000');
  assert.equal(rootEl.getAttribute('data-has-bg-img'), '1');
  assert.equal(rootEl.getAttribute('data-bg-mode'), 'color');
  assert.equal(styleMap.get('--mt-surface-alpha'), '0.78');
  assert.equal(styleMap.get('--mt-bg-scrim'), '0');

  // Temporary profile override changes rendered backdrop without mutating user's saved palette
  mgr.setProfileBackdrop({ mode: 'image', imageUrl: dummyImgA, opacity: 0.9, blur: 1, scrim: 0.12 });
  assert.equal(rootEl.getAttribute('data-bg-mode'), 'image');
  assert.equal(styleMap.get('--mt-surface-alpha'), '0.9');
  mgr.setProfileBackdrop(null);
  assert.equal(rootEl.getAttribute('data-bg-mode'), 'color');
  assert.equal(styleMap.get('--mt-surface-alpha'), '0.78');
});

import fs from 'node:fs';
import path from 'node:path';

test('Public profile backdrop visibility, background motion effects, GIF support, and avatar-adjacent controls', () => {
  assert.ok(Array.isArray(MTUserPalette.BG_MOTIONS) && MTUserPalette.BG_MOTIONS.length >= 6);
  assert.equal(MTUserPalette.normalizeBgMotion('kenburns'), 'kenburns');
  assert.equal(MTUserPalette.normalizeBgMotion('unknown_fx'), 'none');

  const env = createMockEnv('light');
  const { win, rootEl, styleMap, mgr } = env;
  win.App.state.user = { uid: 'uid_visitor', name: 'Visitor' };
  mgr.syncActiveUser('uid_visitor');

  // 1. Global backdrop motion sets data-bg-motion on root without changing custom:false default colors
  const res = mgr.setPalette({ bgMode: 'color', bgColor: '#DC2626', bgOpacity: 0.88, bgMotion: 'aurora' });
  assert.equal(res.bgMotion, 'aurora');
  assert.equal(rootEl.getAttribute('data-bg-motion'), 'aurora');

  // 2. Visiting another user's profile overrides backdrop + motion temporarily, and leaving restores visitor's own backdrop
  const dummyImg = 'https://res.cloudinary.com/demo/image/upload/v1/sample.gif';
  mgr.setProfileBackdrop({ mode: 'image', imageUrl: dummyImg, opacity: 0.72, blur: 2, scrim: 0.15, motion: 'kenburns' });
  assert.equal(rootEl.getAttribute('data-bg-mode'), 'image');
  assert.equal(rootEl.getAttribute('data-bg-motion'), 'kenburns');
  assert.equal(styleMap.get('--mt-surface-alpha'), '0.72');

  mgr.setProfileBackdrop(null);
  assert.equal(rootEl.getAttribute('data-bg-mode'), 'color');
  assert.equal(rootEl.getAttribute('data-bg-motion'), 'aurora');
  assert.equal(styleMap.get('--mt-surface-alpha'), '0.88');

  // 3. Clearing global motion removes data-bg-motion cleanly
  mgr.setPalette({ bgMotion: 'none' });
  assert.equal(rootEl.getAttribute('data-bg-motion'), null);

  // 4. FBProg preserves bgMode, bgColor, bgOpacity, bgBlur, bgScrim, and bgMotion
  const fbNorm = FBProg.normalizeProgressDoc({
    uid: 'uid_bg_sync',
    playerState: {
      settings: {
        userPalette: {
          primary: '#1B5E43',
          secondary: '#1D4ED8',
          bgMode: 'color',
          bgColor: '#0F766E',
          bgOpacity: 0.74,
          bgBlur: 3,
          bgScrim: 0.3,
          bgMotion: 'drift'
        }
      }
    }
  }, 'uid_bg_sync', 'Student', 'desktop');
  const fbUp = fbNorm.playerState.settings.userPalette;
  assert.equal(fbUp.bgMode, 'color');
  assert.equal(fbUp.bgColor, '#0F766E');
  assert.equal(fbUp.bgOpacity, 0.74);
  assert.equal(fbUp.bgBlur, 3);
  assert.equal(fbUp.bgScrim, 0.3);
  assert.equal(fbUp.bgMotion, 'drift');

  // 5. Verify firestore.rules, cloud-account.js, mt-social.js, mt-auth.js, and CSS motion keyframes
  const rulesSrc = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
  assert.ok(rulesSrc.includes("'profileBg'"), 'firestore.rules must permit profileBg on publicUsers');
  assert.ok(rulesSrc.includes("'kenburns', 'drift', 'breathe', 'wave', 'aurora'"), 'firestore.rules must validate allowed motion types');

  const cloudSrc = fs.readFileSync(path.join(process.cwd(), 'js', 'cloud-account.js'), 'utf8');
  assert.ok(cloudSrc.includes('saveProfileBg') && cloudSrc.includes('loadProfileBg'), 'cloud-account.js must expose saveProfileBg/loadProfileBg');

  const socialSrc = fs.readFileSync(path.join(process.cwd(), 'js', 'mt-social.js'), 'utf8');
  assert.ok(socialSrc.includes('openProfileBgModal'), 'mt-social.js must export S.openProfileBgModal');
  assert.ok(socialSrc.includes('p-ava-wrap') && socialSrc.includes('p-ava-quick'), 'mt-social.js must render background button right next to avatar');
  assert.ok(socialSrc.includes('p-bg-banner'), 'mt-social.js must show visitor banner when viewing another user background');
  assert.ok(socialSrc.includes('preserveGif'), 'mt-social.js must preserve animated GIF uploads');

  const authSrc = fs.readFileSync(path.join(process.cwd(), 'js', 'mt-auth.js'), 'utf8');
  assert.ok(authSrc.includes('Đổi nền & chuyển động') && authSrc.includes('av-bg-mini-row'), 'mt-auth.js avatarCard must include adjacent background & motion controls');

  const cssSrc = fs.readFileSync(path.join(process.cwd(), 'css', 'user-palette.css'), 'utf8');
  for (const kf of ['mt-bg-kenburns', 'mt-bg-drift', 'mt-bg-breathe', 'mt-bg-wave', 'mt-bg-aurora', 'prefers-reduced-motion']) {
    assert.ok(cssSrc.includes(kf), `user-palette.css must define ${kf}`);
  }
});
