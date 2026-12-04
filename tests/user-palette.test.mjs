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
