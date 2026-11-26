/*
 * v-world.js — Unified 4-Chapter Minecraft Math-Curriculum Adventure, Unrestricted Creative Sandbox,
 * Inter-Dimensional Portals, Ender Dragon + End Crystal Boss Fight, Dragon Egg Reality <-> Minecraft Travel,
 * & Live Firebase Perfection Rate ("Điểm Hoàn Hảo") Additive Privileges Controller.
 *
 * Works seamlessly in BOTH:
 * 1. Main MathTutor SPA (`index.html#/world`, `#/world/:uid`, `#/worlds`) synced live with Firebase Firestore (`mathtutor-bb425`).
 * 2. Standalone full-viewport game (`world.html` or `#/world?local=1`).
 */
(function () {
  'use strict';

  var h = window.App && App.h;

  function loadScriptOnce(src, checkFn) {
    if (checkFn()) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = res;
      s.onerror = function () { rej(new Error('Không tải được ' + src)); };
      document.head.appendChild(s);
    });
  }

  function ensureWorldScripts() {
    return loadScriptOnce('vendor/three/three.bundle.js?v=stu2', function () { return !!window.THREE; })
      .then(function () {
        return loadScriptOnce('js/v-block-models.js?v=stu2', function () { return !!window.MTBlockModels; });
      })
      .then(function () {
        return loadScriptOnce('js/mt-world-data.js?v=stu2', function () { return !!window.MTWorldData; });
      })
      .then(function () {
        return loadScriptOnce('js/mt-world-audio.js?v=stu2', function () { return !!window.MTWorldAudio; });
      })
      .then(function () {
        return loadScriptOnce('js/mt-voxel.js?v=stu2', function () { return !!window.MTVoxel; });
      });
  }

  function svgIcon(pathD) {
    var span = document.createElement('span');
    span.style.display = 'inline-flex';
    span.style.alignItems = 'center';
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px">' + pathD + '</svg>';
    return span;
  }

  var ICONS = {
    cube:     '<path d="M12 2l9 5v10l-9 5-9-5V7l9-5z"/><path d="M12 22V12"/><path d="M21 7l-9 5-9-5"/>',
    portal:   '<circle cx="12" cy="12" r="9"/><path d="M12 3a6 6 0 0 0 0 18 6 6 0 0 0 0-18z"/>',
    book:     '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    eye:      '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    globe:    '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    upload:   '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    trophy:   '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    home:     '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    egg:      '<path d="M12 22c4.97 0 8-3.58 8-8.5C20 7.5 15.5 2 12 2S4 7.5 4 13.5C4 18.42 7.03 22 12 22z"/>',
    sword:    '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" y1="19" x2="19" y2="13"/><line x1="16" y1="16" x2="20" y2="20"/>',
    feather:  '<path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"/><line x1="16" y1="8" x2="2" y2="22"/>'
  };

  function webglSupported() {
    try {
      var c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (_) {
      return false;
    }
  }

  function renderMathText(el, text) {
    if (window.App && App.md) {
      App.md(el, text);
      return;
    }
    el.textContent = String(text || '').replace(/\$/g, '');
  }

  // =========================================================================
  // Main Unified Voxel World Controller
  // =========================================================================
  function mountVoxelWorld(ownerUid, root, opts) {
    opts = opts || {};
    if (window.__mtWorld && typeof window.__mtWorld.cleanup === 'function') {
      try { window.__mtWorld.cleanup(); } catch (_) {}
    }
    h = window.App && App.h;
    var alive = true;
    var isSolo = !!opts.solo;
    var visitingMap = opts.visitingMap || null;

    root.innerHTML = '';
    if (window.App && App.loading) root.appendChild(App.loading(2));

    ensureWorldScripts().then(function () {
      if (!alive) return;
      bootWorld();
    }).catch(function (err) {
      root.innerHTML = '';
      root.appendChild(h('div', { class: 'card' }, 'Không tải được thế giới 3D: ' + (err && err.message ? err.message : err)));
    });

    async function bootWorld() {
      var BM = window.MTBlockModels;
      var D = window.MTWorldData;
      var P = window.MTPlatform;

      if (!webglSupported()) {
        root.innerHTML = '';
        root.appendChild(h('div', { class: 'card' }, 'Trình duyệt hiện tại chưa bật WebGL. Hãy mở bằng Chrome, Edge, Firefox hoặc Safari mới.'));
        return;
      }

      // 1. Load Dynamic Curriculum (Grade 9, 10, 11, 12), Firebase Perfection Snapshot, & 4-Chapter Campaign State
      var curClient = P ? P.getCurriculum() : (window.MTCurriculum ? window.MTCurriculum.createBrowserClient(window.App) : null);
      var topicsByGrade = curClient
        ? await curClient.loadLiveCurriculumByGrade()
        : (window.MTCurriculum ? window.MTCurriculum.getCurriculumByGrade() : { 9: [], 10: [], 11: [], 12: [] });

      var masterySnap = P ? await P.getMySnapshot().catch(function () { return null; }) : null;
      var grant = (masterySnap && masterySnap.grant) || (window.MTStudyCore
        ? window.MTStudyCore.createPrivilegeGate().resolveGrant(0)
        : {
            tier: 0,
            tierName: 'Khởi Nguyên Sáng Tạo',
            ratePct: 0,
            sandboxUnlocked: true,
            unlockedBlockTiers: ['core'],
            miningSpeedMultiplier: 1.0,
            canVisitMaps: false,
            canFlyCreative: false,
            canPublishMaps: false,
            hasHallOfFameMonument: false
          });

      var rawCamp = P ? await P.loadCampaignProgress().catch(function () { return null; }) : null;
      var campaignState = D.cloneState(rawCamp || D.createInitialCampaignState());

      // Parse per-dimension block deltas `{ overworld: { "x,y,z": "oak_planks" }, __signposts: { "x,y,z": { text, tx, ty, tz } }, ... }`
      var dimDeltasObj = {};
      try { dimDeltasObj = JSON.parse(campaignState.dimensionDeltasJson || '{}') || {}; } catch (_) { dimDeltasObj = {}; }
      var hofMonuments = [];
      if (P && P.realmRepo && P.realmRepo.listHallOfFameMonuments) {
        try { hofMonuments = await P.realmRepo.listHallOfFameMonuments(); } catch (_) { hofMonuments = []; }
      }

      function getDeltaMapForDim(dim) {
        var m = new Map();
        var sub = dimDeltasObj[dim] || {};
        Object.keys(sub).forEach(function (k) { m.set(k, sub[k]); });
        return m;
      }

      function setDeltaCell(dim, x, y, z, blockNameOrNull, baseName) {
        if (!dimDeltasObj[dim]) dimDeltasObj[dim] = {};
        var k = x + ',' + y + ',' + z;
        var normNew = blockNameOrNull || null;
        var normBase = baseName || null;
        if (normNew === normBase) delete dimDeltasObj[dim][k];
        else dimDeltasObj[dim][k] = normNew;
        campaignState.dimensionDeltasJson = JSON.stringify(dimDeltasObj);
      }

      var saveDebounce = 0;
      function scheduleCampaignSave() {
        clearTimeout(saveDebounce);
        saveDebounce = setTimeout(function () {
          if (P && !visitingMap) P.saveCampaignProgress(campaignState).catch(function () {});
        }, 550);
      }

      // 2. Build DOM Stage & Canvas
      root.innerHTML = '';
      var wrap = h('div', { class: 'mc-world-wrap' });
      var stage = h('div', { class: 'mc-stage' });
      var canvas = h('canvas', { class: 'mc-canvas', id: 'game-canvas', tabindex: '0', 'aria-label': 'Thế giới Voxel Minecraft 3D' });
      stage.appendChild(canvas);
      wrap.appendChild(stage);
      root.appendChild(wrap);

      var eng = window.MTVoxel.create(canvas);
      await eng.ready;
      var audio = window.MTWorldAudio ? window.MTWorldAudio.create(function () { return eng.rng(); }) : null;

      var prefs = P ? P.getInputPreferences() : { invertY: false, sensitivity: 1.0, firstPerson: true, reducedMotion: false, muted: false };
      eng.invertY = !!prefs.invertY;
      eng.sensitivity = prefs.sensitivity || 1.0;
      eng.cam.firstPerson = prefs.firstPerson !== false;
      eng.setReducedMotion(!!prefs.reducedMotion);
      eng.canFlyCreative = !!grant.canFlyCreative;
      if (audio) audio.setMuted(!!prefs.muted);

      // Hotbar initialization (9 slots using Resource-Pack isometric icons!)
      var hotbar = D.DEFAULT_HOTBAR.slice(0, 9);
      if (campaignState.hasDragonEgg && hotbar.indexOf('dragon_egg') < 0) {
        hotbar[8] = 'dragon_egg';
      }
      var selSlot = 0;
      var activeModalEl = null;
      var miningState = null; // { x, y, z, name, elapsed, need, tickAcc }
      var mouseButtons = { left: false, right: false };
      var stepSoundAcc = 0;

      // 3. Construct Clean Vietnamese HUD
      var hud = {};
      hud.chTitle = h('h2', { class: 'mc-chapter-title' }, '');
      hud.chSub = h('div', { class: 'mc-chapter-sub' }, '');
      hud.mastLabel = h('span', null, '');
      hud.mastCount = h('span', null, '');
      hud.mastFill = h('i', { style: { width: '0%' } });
      hud.chActions = h('div', { class: 'mc-chapter-actions' });

      var leftCard = h('div', { class: 'mc-card-hud' },
        hud.chTitle,
        hud.chSub,
        h('div', { class: 'mc-mastery-row' }, hud.mastLabel, hud.mastCount),
        h('div', { class: 'mc-mini-bar' }, hud.mastFill),
        hud.chActions
      );

      hud.compassTxt = h('div', { class: 'mc-compass-pill' }, 'Bắc · Phía trước: Thánh Địa Cổng Liên Kết');
      hud.bossTitle = h('span', null, 'Rồng Ender — Chúa Tể Hư Không');
      hud.bossState = h('span', null, '');
      hud.bossFill = h('div', { class: 'mc-boss-fill', style: { width: '100%' } });
      hud.bossBox = h('div', { class: 'mc-boss-box' },
        h('div', { class: 'mc-boss-head' }, hud.bossTitle, hud.bossState),
        h('div', { class: 'mc-boss-track' }, hud.bossFill)
      );
      var centerCol = h('div', { class: 'mc-center-col' }, hud.compassTxt, hud.bossBox);

      hud.privRate = h('span', { class: 'mc-priv-rate' }, '0%');
      hud.privText = h('span', null, 'Bậc 0 · Xây dựng tự do');
      var privBadge = h('div', { class: 'mc-priv-badge' }, hud.privRate, hud.privText);

      hud.toolStrip = h('div', { class: 'mc-tool-strip' });
      var rightCol = h('div', { class: 'mc-right-col' }, privBadge, hud.toolStrip);

      var topHud = h('div', { class: 'mc-hud-top' }, leftCard, centerCol, rightCol);
      hud.crosshair = h('div', { class: 'mc-crosshair', 'aria-hidden': 'true' });
      hud.tags = h('div', { class: 'mc-tags-layer' });
      hud.prompt = h('button', { class: 'mc-prompt-btn', type: 'button', style: { display: 'none' } });
      hud.toast = h('div', { class: 'mc-toast', role: 'status' });
      hud.heldLabel = h('div', { class: 'mc-held-label' }, '');
      hud.hotbar = h('div', { class: 'mc-hotbar', role: 'toolbar', 'aria-label': 'Thanh khối nhanh Minecraft (1-9)' });
      var bottomBar = h('div', { class: 'mc-bottom-bar' }, hud.heldLabel, hud.hotbar);
      hud.statusLine = h('div', { class: 'mc-status-line' }, '');
      hud.warpFlash = h('div', { class: 'mc-warp-flash', 'aria-hidden': 'true' });

      stage.appendChild(topHud);
      stage.appendChild(hud.crosshair);
      stage.appendChild(hud.tags);
      stage.appendChild(hud.prompt);
      stage.appendChild(hud.toast);
      stage.appendChild(bottomBar);
      stage.appendChild(hud.statusLine);
      stage.appendChild(hud.warpFlash);

      // Mobile Virtual Joystick & Touch Buttons
      var touchJoy = h('div', { class: 'mc-touch-joy', id: 'touch-stick' }, h('div', { class: 'mc-touch-knob', id: 'touch-knob' }));
      var joyKnob = touchJoy.firstChild;
      var joyPtrId = null;
      function updateJoy(e) {
        var r = touchJoy.getBoundingClientRect();
        var dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
        var dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        var len = Math.hypot(dx, dy);
        if (len > 1) { dx /= len; dy /= len; }
        eng.joy.x = dx;
        eng.joy.y = dy;
        joyKnob.style.transform = 'translate(' + (dx * 24) + 'px,' + (dy * 24) + 'px)';
      }
      touchJoy.addEventListener('pointerdown', function (e) {
        e.stopPropagation();
        if (audio) audio.unlock();
        joyPtrId = e.pointerId;
        if (touchJoy.setPointerCapture) touchJoy.setPointerCapture(e.pointerId);
        updateJoy(e);
      });
      touchJoy.addEventListener('pointermove', function (e) { if (e.pointerId === joyPtrId) updateJoy(e); });
      function endJoy(e) {
        if (joyPtrId !== null && (!e || e.pointerId === joyPtrId)) {
          joyPtrId = null;
          eng.joy.x = 0;
          eng.joy.y = 0;
          joyKnob.style.transform = '';
        }
      }
      touchJoy.addEventListener('pointerup', endJoy);
      touchJoy.addEventListener('pointercancel', endJoy);

      var btnSneakTouch = h('button', {
        class: 'mc-tbtn',
        type: 'button',
        onclick: function () {
          eng.keys.__touchSneak = !eng.keys.__touchSneak;
          btnSneakTouch.classList.toggle('on', !!eng.keys.__touchSneak);
          showToast(eng.keys.__touchSneak ? 'Đã bật Ngồi lén (Giữ mép khối an toàn)' : 'Đã tắt Ngồi lén');
        }
      }, 'Lén');

      var btnFlyTouch = h('button', {
        class: 'mc-tbtn',
        type: 'button',
        onclick: function () {
          if (!eng.canFlyCreative) {
            showToast('Đạt 60% Điểm Hoàn Hảo để mở khóa Bay Sáng Tạo!');
            return;
          }
          eng.player.flying = !eng.player.flying;
          btnFlyTouch.classList.toggle('on', !!eng.player.flying);
          showToast(eng.player.flying ? 'Đang Bay Sáng Tạo!' : 'Đã hạ cánh');
        }
      }, 'Bay');

      var touchCluster = h('div', { class: 'mc-touch-cluster' },
        h('button', { class: 'mc-tbtn', type: 'button', onclick: function () { if (audio) audio.unlock(); eng.handleSpaceTap(); } }, 'Nhảy'),
        btnSneakTouch,
        h('button', { class: 'mc-tbtn', type: 'button', onclick: function () { instantMineOrAttack(); } }, 'Đào'),
        h('button', { class: 'mc-tbtn', type: 'button', onclick: function () { performRightClickAction(); } }, 'Đặt'),
        h('button', { class: 'mc-tbtn', type: 'button', onclick: function () { openPaletteInventoryModal(); } }, 'Kho'),
        btnFlyTouch
      );
      stage.appendChild(touchCluster);
      stage.appendChild(touchJoy);

      var toastTimer = 0;
      function showToast(msg) {
        hud.toast.textContent = msg;
        hud.toast.classList.add('on');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { hud.toast.classList.remove('on'); }, 2800);
      }

      // 4. Dimension & Entity Builder
      function currentChapterNum() {
        return D.DIMENSION_TO_CHAPTER[campaignState.currentDimension] || 1;
      }

      function currentGradeNum() {
        var ch = D.CHAPTERS[currentChapterNum()] || D.CHAPTERS[1];
        return ch.grade;
      }

      function buildPortalsForDimension(dim) {
        if (dim === 'overworld') {
          return D.OVERWORLD_PORTAL_SPECS.map(function (sp) {
            var unlocked = sp.requiresDragonDefeated
              ? (campaignState.dragonDefeated || campaignState.hasDragonEgg)
              : campaignState.unlockedChapters.indexOf(sp.requiredChapter) >= 0;
            var reqText = sp.requiresDragonDefeated
              ? 'Đánh bại Rồng Ender (Chương 4)'
              : 'Vượt Đề tổng hợp Lớp ' + (sp.requiredChapter + 7);
            return Object.assign({}, sp, {
              y: sp.requiresDragonDefeated ? 9.6 : 10.5,
              width: sp.requiresDragonDefeated ? 1.5 : 2.0,
              height: sp.requiresDragonDefeated ? 2.0 : 3.0,
              unlocked: unlocked,
              reqTextVi: reqText
            });
          });
        }
        if (dim === 'nether') {
          return [{
            id: 'return_overworld_nether',
            targetDimension: 'overworld',
            labelVi: 'Cổng Về Thảo Nguyên Khởi Nguyên (Overworld)',
            colorHex: 0xa855f7,
            x: 31,
            y: 10.5,
            z: 24,
            width: 2.0,
            height: 3.0,
            unlocked: true
          }];
        }
        if (dim === 'end') {
          return [{
            id: 'return_overworld_end',
            targetDimension: 'overworld',
            labelVi: 'Cổng Về Thảo Nguyên Khởi Nguyên (Overworld)',
            colorHex: 0x38bdf8,
            x: 32,
            y: 10.8,
            z: 32,
            width: 2.4,
            height: 2.2,
            unlocked: true
          }];
        }
        // `dragon_arena`
        var list = [{
          id: 'return_overworld_dragon',
          targetDimension: 'overworld',
          labelVi: 'Đài Phun Về Thảo Nguyên Khởi Nguyên (Overworld)',
          colorHex: 0x60a5fa,
          x: 32,
          y: 9.4,
          z: 34,
          width: 2.0,
          height: 2.0,
          unlocked: true
        }];
        if (campaignState.dragonDefeated || campaignState.hasDragonEgg) {
          list.push({
            id: 'arena_dragon_egg_reality',
            targetDimension: 'reality',
            labelVi: 'Trứng Rồng — Dịch Chuyển Về Thực Tại (Web Học Tập)',
            colorHex: 0xfbbf24,
            x: 32,
            y: 11.6,
            z: 32,
            width: 1.4,
            height: 1.8,
            unlocked: true
          });
        }
        return list;
      }

      function refreshEntitiesAndHud() {
        var dim = visitingMap ? (visitingMap.theme || 'overworld') : campaignState.currentDimension;
        var chNum = D.DIMENSION_TO_CHAPTER[dim] || 1;
        var ch = D.CHAPTERS[chNum] || D.CHAPTERS[1];
        var grade = ch.grade;
        var gradeTopics = topicsByGrade[grade] || [];

        if (visitingMap) {
          eng.syncWorldEntities({ npcs: [], crystals: [], portals: [], dragonActive: false, dragonVulnerable: false });
        } else {
          var built = D.buildChapterEntities(chNum, gradeTopics, campaignState, eng.seed);
          var g12Topics = topicsByGrade[12] || [];
          var vulnerable = D.isDragonVulnerable(campaignState, g12Topics);
          eng.syncWorldEntities({
            npcs: built.npcs,
            crystals: built.crystals,
            portals: buildPortalsForDimension(dim),
            dragonActive: dim === 'dragon_arena' && !campaignState.dragonDefeated,
            dragonVulnerable: vulnerable
          });
        }

        if (audio) audio.setAmbience(dim);
        renderChapterHud();
        renderPrivilegeAndToolsHud();
        renderHotbarHud();
      }

      function loadDimensionWorld(targetDim, customSpawn) {
        if (targetDim === 'reality') {
          travelToRealityViaDragonEgg();
          return;
        }
        var chReq = D.DIMENSION_TO_CHAPTER[targetDim] || 1;
        if (!visitingMap && campaignState.unlockedChapters.indexOf(chReq) < 0) {
          var prevGrade = chReq + 7;
          showToast('Cần hoàn thành Đề tổng hợp Lớp ' + prevGrade + ' để mở khóa ' + D.CHAPTERS[chReq].title + '!');
          openChapterExamModal(prevGrade);
          return;
        }

        hud.warpFlash.classList.add('on');
        setTimeout(function () { hud.warpFlash.classList.remove('on'); }, 360);
        if (audio) audio.play('portal_warp');

        campaignState.currentDimension = targetDim;
        var chNum = D.DIMENSION_TO_CHAPTER[targetDim] || 1;
        var grade = D.CHAPTERS[chNum].grade;
        var gTopics = topicsByGrade[grade] || [];

        if (visitingMap) {
          if (visitingMap.snapshotCode && window.MTStudyCore) {
            var decoded = window.MTStudyCore.decodeMapSnapshot(visitingMap.snapshotCode);
            var visitDelta = new Map();
            (decoded.blocks || []).forEach(function (c) { visitDelta.set(c[0] + ',' + c[1] + ',' + c[2], c[3]); });
            eng.buildDimension(decoded.theme || 'overworld', decoded.seed || 42, campaignState, [], visitDelta);
          } else {
            eng.buildDimension(visitingMap.theme || 'overworld', visitingMap.seed || 42, D.createInitialCampaignState(), [], new Map());
          }
        } else {
          eng.buildDimension(targetDim, 42, campaignState, gTopics, getDeltaMapForDim(targetDim));
          if (targetDim === 'overworld' && (hofMonuments.length > 0 || grant.canPlaceHallOfFameMonument)) {
            eng.setBlock(27, 8, 26, 'gold_block');
            eng.setBlock(27, 9, 26, 'diamond_block');
            eng.setBlock(27, 10, 26, 'emerald_block');
            eng.setBlock(27, 11, 26, 'glowstone');
            eng.flush();
          }
        }

        var sx = customSpawn ? customSpawn[0] : 32.5;
        var sz = customSpawn ? customSpawn[1] : (targetDim === 'dragon_arena' ? 42.5 : targetDim === 'end' ? 32.5 : 34.5);
        eng.spawn(sx, sz);
        eng.cam.yaw = 0;
        eng.cam.pitch = targetDim === 'dragon_arena' ? 0.12 : -0.06;

        refreshEntitiesAndHud();
        scheduleCampaignSave();
      }

      // 5. Render Vietnamese HUD Sections
      function renderChapterHud() {
        if (visitingMap) {
          hud.chTitle.textContent = 'Tham Quan: ' + visitingMap.title;
          hud.chSub.textContent = 'Chủ thế giới: ' + visitingMap.ownerName + ' · Chế độ tham quan & thả tim (40%+)';
          hud.mastLabel.textContent = 'Lượt yêu thích';
          hud.mastCount.textContent = String(visitingMap.likes || 0);
          hud.mastFill.style.width = '100%';
          hud.chActions.innerHTML = '';
          hud.chActions.appendChild(h('button', {
            class: 'mc-hbtn pri',
            type: 'button',
            onclick: function () {
              if (!P) return;
              P.realmRepo.toggleMapLike(P.currentLearner().uid, visitingMap.mapId, grant).then(function (r) {
                visitingMap.likes = r.likes;
                renderChapterHud();
                showToast(r.liked ? 'Đã thả tim thế giới này!' : 'Đã bỏ tim');
              }).catch(function (e) { showToast(e.message); });
            }
          }, 'Thả tim (' + (visitingMap.likes || 0) + ')'));
          hud.chActions.appendChild(h('button', {
            class: 'mc-hbtn',
            type: 'button',
            onclick: function () {
              visitingMap = null;
              loadDimensionWorld(campaignState.currentDimension);
            }
          }, 'Về Thế Giới Của Tôi'));
          hud.bossBox.classList.remove('on');
          return;
        }

        var chNum = currentChapterNum();
        var ch = D.CHAPTERS[chNum] || D.CHAPTERS[1];
        var grade = ch.grade;
        var list = topicsByGrade[grade] || [];

        hud.chTitle.textContent = ch.title;
        hud.chSub.textContent = ch.subtitle;

        if (chNum <= 3) {
          var doneCnt = list.filter(function (t) { return campaignState.masteredTopics.indexOf(t.id) >= 0; }).length;
          var totalCnt = list.length;
          hud.mastLabel.textContent = 'Kiến thức Lớp ' + grade + ' (' + ch.npcRoleVi + ')';
          hud.mastCount.textContent = doneCnt + '/' + totalCnt + ' NPC';
          hud.mastFill.style.width = (totalCnt ? Math.round((doneCnt / totalCnt) * 100) : 0) + '%';

          hud.chActions.innerHTML = '';
          var nextUnlocked = campaignState.unlockedChapters.indexOf(chNum + 1) >= 0;
          var examBtn = h('button', {
            class: 'mc-hbtn ' + (nextUnlocked ? '' : 'pri'),
            type: 'button',
            onclick: function () { openChapterExamModal(grade); }
          }, svgIcon(ICONS.book), nextUnlocked ? ('Đã vượt ' + ch.unlockExamLabel) : ('Làm ' + ch.unlockExamLabel));
          hud.chActions.appendChild(examBtn);

          if (chNum > 1) {
            hud.chActions.appendChild(h('button', {
              class: 'mc-hbtn',
              type: 'button',
              onclick: function () { loadDimensionWorld('overworld'); }
            }, svgIcon(ICONS.portal), 'Về Cổng Overworld'));
          }
          hud.bossBox.classList.remove('on');
        } else {
          // Chapter 4: Ender Dragon + Dynamic Grade 12 End Crystals!
          var totalCrys = list.length;
          var shatCnt = list.filter(function (t) { return campaignState.shatteredCrystals.indexOf(t.id) >= 0; }).length;
          var remCnt = Math.max(0, totalCrys - shatCnt);
          hud.mastLabel.textContent = 'Tinh Thể End Lớp 12 đã phá';
          hud.mastCount.textContent = shatCnt + '/' + totalCrys;
          hud.mastFill.style.width = (totalCrys ? Math.round((shatCnt / totalCrys) * 100) : 0) + '%';

          hud.chActions.innerHTML = '';
          if (campaignState.dragonDefeated) {
            hud.bossBox.classList.remove('on');
            hud.chActions.appendChild(h('button', {
              class: 'mc-hbtn egg',
              type: 'button',
              onclick: function () { openDragonEggEpilogueModal(); }
            }, svgIcon(ICONS.egg), 'Xem Bài Thơ Khởi Nguyên & Trứng Rồng'));
          } else {
            hud.bossBox.classList.add('on');
            if (remCnt > 0) {
              hud.bossState.textContent = 'Khiên Tinh Thể: còn ' + remCnt + '/' + totalCrys + ' tinh thể hồi máu';
              hud.bossFill.style.width = Math.max(12, Math.round((remCnt / Math.max(1, totalCrys)) * 100)) + '%';
            } else {
              hud.bossState.textContent = 'KHIÊN ĐÃ VỠ! Chạm Rồng Ender để thi THPTQG!';
              hud.bossFill.style.width = '15%';
              hud.chActions.appendChild(h('button', {
                class: 'mc-hbtn pri',
                type: 'button',
                onclick: function () { openChapterExamModal(12); }
              }, svgIcon(ICONS.sword), 'Quyết chiến Rồng Ender (Đề THPTQG)'));
            }
          }
          hud.chActions.appendChild(h('button', {
            class: 'mc-hbtn',
            type: 'button',
            onclick: function () { loadDimensionWorld('overworld'); }
          }, svgIcon(ICONS.portal), 'Về Cổng Overworld'));
        }
      }

      function renderPrivilegeAndToolsHud() {
        eng.canFlyCreative = !!grant.canFlyCreative;
        hud.privRate.textContent = grant.ratePct.toFixed(0) + '%';
        hud.privText.textContent = 'Bậc ' + grant.tier + ' · ' + grant.tierName + (grant.canFlyCreative ? ' · Bay 2×Space' : '');

        hud.toolStrip.innerHTML = '';

        function addToolBtn(label, iconSvg, cls, onClick, title) {
          var b = h('button', {
            class: 'mc-hbtn ' + (cls || ''),
            type: 'button',
            title: title || label,
            onclick: function () {
              if (audio) audio.play('ui_click');
              onClick();
            }
          }, svgIcon(iconSvg), h('span', null, label));
          hud.toolStrip.appendChild(b);
        }

        addToolBtn('Kho Khối (E)', ICONS.cube, 'pri', openPaletteInventoryModal, 'Mở Kho Khối & Chế Tạo (E)');
        addToolBtn('Cổng Thế Giới', ICONS.portal, '', openPortalDirectoryModal, 'Danh sách 4 Chương & Cổng Liên Kết');
        addToolBtn('Góc Nhìn (F5)', ICONS.eye, '', function () {
          var fp = eng.toggleView();
          if (P) P.saveInputPreferences({ firstPerson: fp });
          showToast(fp ? 'Đã chuyển sang Góc nhìn thứ nhất' : 'Đã chuyển sang Góc nhìn thứ ba');
        }, 'Đổi góc nhìn thứ nhất / thứ ba (F5)');

        if (grant.canVisitMaps) {
          addToolBtn('Tham Quan', ICONS.globe, '', openVisitWorldsModal, 'Tham quan thế giới người chơi khác (40%+)');
        }
        if (grant.canPublishMap || grant.canPublishMaps) {
          addToolBtn('Xuất Bản', ICONS.upload, '', openPublishWorldModal, 'Xuất bản thế giới lên Firebase (60%+)');
        }
        if (grant.canPlaceHallOfFameMonument || grant.hasHallOfFameMonument) {
          addToolBtn('Đài Danh Vọng', ICONS.trophy, 'gold', openHallOfFameModal, 'Khắc tên Đài Danh Vọng 100%');
        }
        if (campaignState.hasDragonEgg) {
          addToolBtn('Trứng Rồng: Về Thực Tại', ICONS.egg, 'egg', travelToRealityViaDragonEgg, 'Dùng Trứng Rồng dịch chuyển về Web Học Tập');
        } else if (isSolo) {
          addToolBtn('Về Web Học Toán', ICONS.home, '', function () { window.location.href = 'index.html#/'; }, 'Trở về trang học tập chính');
        }
        addToolBtn('Cài Đặt', ICONS.settings, '', openSettingsModal, 'Cài đặt chuột, âm thanh & hướng dẫn điều khiển');
      }

      function renderHotbarHud() {
        hud.hotbar.innerHTML = '';
        var icons = (eng.atlas && eng.atlas.iconUrls) || {};
        hotbar.forEach(function (blockId, idx) {
          var def = BM.BLOCKS[BM.resolveBlockId(blockId) || 'stone'] || BM.BLOCKS.stone;
          var btn = h('button', {
            class: 'mc-slot' + (idx === selSlot ? ' active' : ''),
            type: 'button',
            title: def.name + ' (Phím ' + (idx + 1) + ')',
            onclick: function () {
              selSlot = idx;
              eng.player.heldBlock = hotbar[selSlot];
              renderHotbarHud();
            }
          },
            h('span', { class: 'mc-slot-key' }, String(idx + 1)),
            icons[def.id] ? h('img', { src: icons[def.id], alt: def.name }) : h('span', null, def.name.slice(0, 2))
          );
          hud.hotbar.appendChild(btn);
        });
        var curDef = BM.BLOCKS[BM.resolveBlockId(hotbar[selSlot]) || 'stone'];
        hud.heldLabel.textContent = curDef ? (curDef.name + ' · Chuột trái: Đào · Chuột phải: Đặt / Tương tác · Shift: Giữ mép khối') : '';
        eng.player.heldBlock = hotbar[selSlot];
      }

      // 6. Modals: Inventory (`E`), NPC/Crystal Math Mastery, Chapter Gate Exam, Portal Hub, Dragon Egg Epilogue
      function releasePointerLock() {
        if (document.pointerLockElement) {
          try { document.exitPointerLock(); } catch (_) {}
        }
      }

      function closeActiveModal() {
        if (activeModalEl) {
          activeModalEl.remove();
          activeModalEl = null;
        }
        eng.frozen = false;
      }

      function openWorldModal(buildContentFn) {
        closeActiveModal();
        releasePointerLock();
        eng.frozen = true;
        eng.keys = {};
        mouseButtons.left = false;
        mouseButtons.right = false;
        if (audio) audio.play('ui_open');

        var backdrop = h('div', {
          class: 'mc-modal-backdrop',
          onclick: function (e) { if (e.target === backdrop) closeActiveModal(); }
        });
        var card = h('div', { class: 'mc-modal-card' });
        buildContentFn(card, closeActiveModal);
        backdrop.appendChild(card);
        stage.appendChild(backdrop);
        activeModalEl = backdrop;
      }

      // --- 6A. Minecraft Resource-Pack Block Palette & Inventory Modal (`E`) ---
      function openPaletteInventoryModal() {
        openWorldModal(function (card, close) {
          var icons = (eng.atlas && eng.atlas.iconUrls) || {};
          var head = h('div', { class: 'row sp', style: { marginBottom: '8px' } },
            h('h3', { style: { margin: 0 } }, 'Kho Khối Tài Nguyên Minecraft (Tự Do Sáng Tạo)'),
            h('button', { class: 'btn sm', type: 'button', onclick: close }, 'Đóng (Esc)')
          );
          var sub = h('p', { class: 'small muted', style: { margin: '0 0 10px' } },
            'Chọn bất kỳ khối nào đã mở khóa để đưa vào ô đang chọn (Ô #' + (selSlot + 1) + ') trên thanh công cụ nhanh. Xây dựng không bao giờ bị khóa ở mọi chương! Tăng Điểm Hoàn Hảo (20%/40%/60%/80%/100%) để mở thêm khối quý hiếm.'
          );
          card.appendChild(head);
          card.appendChild(sub);

          var gridEl = h('div', { class: 'mc-palette-grid' });
          BM.BLOCK_ORDER.slice(1).forEach(function (bid) {
            var b = BM.BLOCKS[bid];
            if (!b || b.id === 'water') return;
            var unlocked = BM.isBlockUnlockedForGrant(b.id, grant) || (b.id === 'dragon_egg' && campaignState.hasDragonEgg);

            var reqPct = b.tierGroup === 'variants' ? 20 : b.tierGroup === 'decorative' ? 40 : b.tierGroup === 'emissive_arch' ? 60 : b.tierGroup === 'rare_crystal' ? 80 : b.tierGroup === 'legend' ? 100 : 0;
            var itemBtn = h('button', {
              class: 'mc-pal-item',
              type: 'button',
              disabled: !unlocked,
              title: unlocked ? ('Đặt ' + b.name + ' vào Ô #' + (selSlot + 1)) : ('Cần ' + reqPct + '% Điểm Hoàn Hảo'),
              onclick: function () {
                hotbar[selSlot] = b.id;
                renderHotbarHud();
                showToast('Đã trang bị ' + b.name + ' vào Ô #' + (selSlot + 1));
                close();
              }
            },
              icons[b.id] ? h('img', { src: icons[b.id], alt: b.name }) : null,
              h('span', null, b.name),
              !unlocked ? h('span', { class: 'small muted' }, 'Mở ở ' + reqPct + '%') : null
            );
            gridEl.appendChild(itemBtn);
          });
          card.appendChild(gridEl);
        });
      }

      // --- 6B. Interactive Question Renderer (Works in both SPA `App.questionBlock` & standalone `world.html`) ---
      function mountInteractiveQuestion(container, q, onCheckAnswer) {
        if (window.App && App.questionBlock && !q.standalone) {
          var blk = App.questionBlock({ question: q, saved: null }, { hints: false });
          var btn = h('button', {
            class: 'btn pri block',
            type: 'button',
            style: { marginTop: '10px' },
            onclick: function () {
              var ans = blk.getAnswer();
              if (!ans) { showToast('Hãy chọn hoặc nhập đáp án trước khi nộp!'); return; }
              onCheckAnswer(ans);
            }
          }, 'Kiểm tra đáp án');
          container.appendChild(blk.el);
          container.appendChild(btn);
          return;
        }

        // Standalone MCQ / Short renderer (used in `world.html` or fallback questions)
        var stemBox = h('div', { style: { margin: '10px 0', lineHeight: '1.55', fontWeight: '500' } });
        renderMathText(stemBox, q.stem);
        container.appendChild(stemBox);

        var selectedChoice = null;
        var optsWrap = h('div', { class: 'mc-quiz-opts' });
        (q.options || []).forEach(function (opt, idx) {
          var ob = h('button', {
            class: 'mc-quiz-opt',
            type: 'button',
            onclick: function () {
              selectedChoice = idx;
              Array.from(optsWrap.children).forEach(function (c, j) { c.classList.toggle('selected', j === idx); });
            }
          });
          renderMathText(ob, String.fromCharCode(65 + idx) + '. ' + (opt.text || opt));
          optsWrap.appendChild(ob);
        });
        container.appendChild(optsWrap);

        var submitBtn = h('button', {
          class: 'btn pri block',
          type: 'button',
          onclick: function () {
            if (selectedChoice === null) { showToast('Hãy chọn 1 phương án A, B, C hoặc D!'); return; }
            onCheckAnswer({ choice: selectedChoice });
          }
        }, 'Kiểm tra đáp án');
        container.appendChild(submitBtn);
      }

      // --- 6C. Curriculum NPC (Grades 9, 10, 11) & End Crystal (Grade 12) Mastery Modal ---
      function openTopicMasteryModal(target, isCrystal) {
        var topicId = target.topicId;
        var topicTitle = target.topicTitle;
        var grade = target.grade || currentGradeNum();
        var needCorrect = 2; // Crisp 2-question in-world mastery check (full 10x remedial remains at #/remedial)
        var solved = 0;
        var seenFp = [];

        openWorldModal(function (card, close) {
          function renderStep() {
            card.innerHTML = '';
            var header = h('div', { class: 'row sp', style: { marginBottom: '8px' } },
              h('div', null,
                h('h3', { style: { margin: 0 } }, isCrystal ? ('Phá Hủy ' + target.name) : target.name),
                h('div', { class: 'small muted' },
                  isCrystal
                    ? 'Giải đúng ' + needCorrect + ' câu Toán Lớp 12 của chủ đề này để phá vỡ Tinh Thể End đang hồi máu cho Rồng Ender!'
                    : 'Hoàn thành ' + needCorrect + ' câu thực hành chuẩn xác để làm chủ chủ đề Toán Lớp ' + grade + ' này.'
                )
              ),
              h('button', { class: 'btn sm', type: 'button', onclick: close }, 'Đóng')
            );
            card.appendChild(header);

            var prog = h('div', { class: 'row sp', style: { margin: '8px 0 12px', padding: '8px 12px', borderRadius: '10px', background: 'rgba(37,99,235,0.10)', border: '1px solid rgba(37,99,235,0.28)' } },
              h('span', { style: { fontWeight: 600 } }, 'Tiến độ thử thách: ' + solved + '/' + needCorrect + ' câu đúng'),
              !isSolo ? h('a', { class: 'btn sm', href: '#/lesson/' + encodeURIComponent(topicId), onclick: close }, 'Xem lý thuyết bài học') : null
            );
            card.appendChild(prog);

            var qHost = h('div', null, 'Đang tải câu hỏi Toán Lớp ' + grade + '...');
            card.appendChild(qHost);

            curClient.nextRemedialQuestion(topicId, seenFp, solved).then(function (q) {
              qHost.innerHTML = '';
              mountInteractiveQuestion(qHost, q, function (ans) {
                curClient.checkRemedialAnswer(q, ans).then(function (res) {
                  if (q.fingerprint) seenFp.push(q.fingerprint);
                  qHost.innerHTML = '';
                  if (res.correct) {
                    solved++;
                    if (audio) audio.play('ui_click');
                    if (solved >= needCorrect) {
                      onMasteryComplete(close);
                      return;
                    }
                    qHost.appendChild(h('div', { class: 'mc-inset-box', style: { borderColor: 'rgba(16,185,129,0.5)', marginBottom: '10px' } },
                      h('b', { style: { color: '#10b981' } }, 'Chính xác! Tiếp tục câu quyết định (' + solved + '/' + needCorrect + ').')
                    ));
                    qHost.appendChild(h('button', { class: 'btn pri block', type: 'button', onclick: renderStep }, 'Sang câu tiếp theo'));
                  } else {
                    var revealTxt = (res.reveal && res.reveal.finalMd) ? (' Đáp án đúng: ' + res.reveal.finalMd) : '';
                    var fb = h('div', { class: 'mc-inset-box', style: { borderColor: 'rgba(239,68,68,0.45)', marginBottom: '10px' } });
                    renderMathText(fb, '**Chưa chính xác.** Hãy bình tĩnh thử một câu tương tự nhé!' + revealTxt);
                    qHost.appendChild(fb);
                    qHost.appendChild(h('button', { class: 'btn pri block', type: 'button', onclick: renderStep }, 'Thử câu khác cùng dạng'));
                  }
                });
              });
            }).catch(function (e) {
              qHost.textContent = 'Không sinh được câu hỏi: ' + (e.message || e);
            });
          }

          function onMasteryComplete(closeFn) {
            closeFn();
            if (isCrystal) {
              campaignState = D.recordCrystalShattered(campaignState, topicId);
              if (audio) audio.play('crystal_shatter');
              eng.addTrauma(0.55);
              eng.burstHit(target.x, target.y, target.z, [244, 114, 182], 36);
              refreshEntitiesAndHud();
              scheduleCampaignSave();
              var g12 = topicsByGrade[12] || [];
              if (D.isDragonVulnerable(campaignState, g12)) {
                showToast('TOÀN BỘ TINH THỂ END ĐÃ VỠ! Khiên Rồng Ender sụp đổ — hãy chạm Rồng để thi THPTQG!');
              } else {
                showToast('Đã phá hủy ' + target.name + '!');
              }
            } else {
              campaignState = D.recordTopicMastered(campaignState, topicId);
              if (audio) audio.play('npc_mastered');
              eng.burstHit(target.x, target.y + 1.2, target.z, [52, 211, 153], 24);
              refreshEntitiesAndHud();
              scheduleCampaignSave();
              showToast('Đã làm chủ: ' + topicTitle + '!');
            }
          }

          renderStep();
        });
      }

      // --- 6D. Chapter Gate Comprehensive Exam (`Đề tổng hợp Lớp 9 / 10 / 11` & `Đề thi thử THPTQG` Boss Battle) ---
      function openChapterExamModal(gradeNum) {
        var g = Number(gradeNum) || 9;
        var isFinalBoss = g === 12;
        if (isFinalBoss && !D.isDragonVulnerable(campaignState, topicsByGrade[12] || [])) {
          showToast('Rồng Ender vẫn được Tinh Thể End Lớp 12 hồi máu! Hãy phá hủy hết Tinh Thể End trên đỉnh trụ Hắc Diện Thạch trước!');
          return;
        }

        var examTitle = isFinalBoss ? 'Đề thi thử THPTQG — Đòn Quyết Định Rồng Ender' : ('Đề tổng hợp kiến thức Lớp ' + g);
        var topicPool = (topicsByGrade[g] && topicsByGrade[g].length) ? topicsByGrade[g] : topicsByGrade[12] || [];
        var totalQ = isFinalBoss ? 5 : 4;
        var qIdx = 0;
        var correctCnt = 0;
        var gradedItems = [];
        var seenFp = [];
        var startedAt = Date.now();

        openWorldModal(function (card, close) {
          function showIntro() {
            card.innerHTML = '';
            card.appendChild(h('div', { class: 'row sp', style: { marginBottom: '8px' } },
              h('h3', { style: { margin: 0 } }, examTitle),
              h('button', { class: 'btn sm', type: 'button', onclick: close }, 'Đóng')
            ));
            card.appendChild(h('p', { class: 'small muted' },
              isFinalBoss
                ? 'Khiên Tinh Thể đã tan vỡ! Đạt tối thiểu 60% điểm Đề thi thử THPTQG để đánh bại Rồng Ender, mở Bài Thơ Khởi Nguyên và nhận Trứng Rồng Dịch Chuyển Thực Tại!'
                : 'Hoàn thành bài kiểm tra tổng hợp các chuyên đề Lớp ' + g + ' (đạt >= 50%) để mở khóa Chương ' + (g - 7) + ' và kích hoạt Cổng Liên Kết Thế Giới mới tại Overworld!'
            ));

            var btnRow = h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap', marginTop: '14px' } },
              h('button', { class: 'btn pri', type: 'button', onclick: runNextQuestion }, 'Làm đề ngay trong Thế giới 3D (' + totalQ + ' câu đại diện)'),
              (!isSolo && window.App && App.post) ? h('button', {
                class: 'btn',
                type: 'button',
                onclick: function () {
                  curClient.startChapterGateExam(isFinalBoss ? 'thptqg' : g).then(function (created) {
                    close();
                    if (created && created.attemptId) App.go('#/attempt/' + created.attemptId);
                    else App.go('#/exams');
                  }).catch(function () { close(); App.go('#/exams'); });
                }
              }, 'Mở Phòng Thi Đầy Đủ (#/exams)') : null
            );
            card.appendChild(btnRow);
          }

          function runNextQuestion() {
            if (qIdx >= totalQ) {
              finishGateExam();
              return;
            }
            card.innerHTML = '';
            var topic = topicPool[qIdx % Math.max(1, topicPool.length)] || { id: 'g09-phan-so', title: 'Tổng hợp' };
            card.appendChild(h('div', { class: 'row sp', style: { marginBottom: '8px' } },
              h('b', null, examTitle + ' · Câu ' + (qIdx + 1) + '/' + totalQ),
              h('span', { class: 'small muted' }, topic.title)
            ));
            var host = h('div', null, 'Đang tải câu hỏi...');
            card.appendChild(host);

            curClient.nextRemedialQuestion(topic.id, seenFp, qIdx).then(function (q) {
              host.innerHTML = '';
              mountInteractiveQuestion(host, q, function (ans) {
                curClient.checkRemedialAnswer(q, ans).then(function (res) {
                  if (q.fingerprint) seenFp.push(q.fingerprint);
                  if (res.correct) correctCnt++;
                  gradedItems.push({
                    position: qIdx + 1,
                    questionId: q.id,
                    type: q.type || 'mcq',
                    archetypeId: topic.id + '/tong-hop',
                    archetypeTitle: topic.title,
                    lessonCode: topic.id,
                    lessonName: topic.title,
                    points: 1,
                    score: res.correct ? 1 : 0,
                    correct: !!res.correct,
                    answered: true
                  });
                  qIdx++;
                  runNextQuestion();
                });
              });
            });
          }

          async function finishGateExam() {
            var score10 = Math.round((correctCnt / totalQ) * 100) / 10;
            var passed = isFinalBoss ? (score10 >= 6.0) : (score10 >= 5.0);

            // Record into live Perfection Rate & Firebase Leaderboards!
            if (P && P.engine) {
              try {
                await P.engine.recordExamAttempt(P.currentLearner(), {
                  attemptId: 'world_gate_' + g + '_' + Date.now(),
                  examId: 'world_gate_' + g,
                  examKey: 'exam_world_gate_g' + g,
                  examName: isFinalBoss ? 'Đề thi thử THPTQG' : ('Đề tổng hợp kiến thức Lớp ' + g),
                  score10: score10,
                  durationSec: Math.max(5, Math.round((Date.now() - startedAt) / 1000)),
                  isOfficialTemplate: true,
                  allowFastTest: true,
                  flagged: false,
                  items: gradedItems
                });
                masterySnap = await P.getMySnapshot();
                if (masterySnap && masterySnap.grant) grant = masterySnap.grant;
              } catch (_) {}
            }

            if (!passed) {
              card.innerHTML = '';
              card.appendChild(h('h3', { style: { marginTop: 0 } }, 'Kết quả: ' + score10.toFixed(1).replace('.', ',') + '/10 điểm (' + correctCnt + '/' + totalQ + ' câu đúng)'));
              card.appendChild(h('p', null, 'Bạn cần đạt tối thiểu ' + (isFinalBoss ? '6,0' : '5,0') + '/10 để vượt qua thử thách này. Các dạng câu sai đã được ghi nhận vào Phòng Luyện 10x để bạn củng cố kiến thức!'));
              card.appendChild(h('div', { class: 'row', style: { gap: '8px' } },
                h('button', { class: 'btn pri', type: 'button', onclick: function () { qIdx = 0; correctCnt = 0; gradedItems = []; runNextQuestion(); } }, 'Thi lại ngay'),
                h('button', { class: 'btn', type: 'button', onclick: close }, 'Quay lại Thế giới 3D')
              ));
              renderPrivilegeAndToolsHud();
              return;
            }

            close();
            if (isFinalBoss) {
              completeDragonVictory();
            } else {
              campaignState = D.recordChapterExamCleared(campaignState, g);
              if (audio) audio.play('chapter_unlock');
              eng.addTrauma(0.35);
              refreshEntitiesAndHud();
              scheduleCampaignSave();
              var unlockedCh = g - 7;
              showToast('XUẤT SẮC (' + score10.toFixed(1).replace('.', ',') + '/10)! Đã mở khóa ' + D.CHAPTERS[unlockedCh].title + ' & kích hoạt Cổng Liên Kết tại Overworld!');
            }
          }

          showIntro();
        });
      }

      function completeDragonVictory() {
        campaignState = D.recordDragonDefeated(campaignState);
        if (hotbar.indexOf('dragon_egg') < 0) hotbar[8] = 'dragon_egg';
        if (audio) audio.play('victory');
        eng.addTrauma(0.75);
        eng.burstHit(32.5, 13.5, 30.5, [216, 180, 254], 55);
        eng.burstHit(32.5, 12.0, 32.5, [251, 191, 36], 35);
        // Place the collectible 3D Dragon Egg right atop the End Fountain!
        eng.setBlock(32, 11, 32, 'dragon_egg');
        eng.flush();
        refreshEntitiesAndHud();
        scheduleCampaignSave();
        openDragonEggEpilogueModal();
      }

      function openDragonEggEpilogueModal() {
        campaignState.epilogueSeen = true;
        scheduleCampaignSave();
        if (audio) audio.play('dragon_egg');

        openWorldModal(function (card, close) {
          card.appendChild(h('div', { class: 'row sp', style: { marginBottom: '10px' } },
            h('h2', { style: { margin: 0 } }, 'Bài Thơ Khởi Nguyên — Chiến Thắng Rồng Ender'),
            h('button', { class: 'btn sm', type: 'button', onclick: close }, 'Đóng')
          ));
          D.END_POEM_VI.forEach(function (para) {
            card.appendChild(h('p', { style: { lineHeight: '1.65', margin: '10px 0' } }, para));
          });
          card.appendChild(h('div', {
            class: 'mc-inset-box',
            style: { margin: '14px 0', background: 'rgba(168,85,247,0.10)', border: '1px solid rgba(168,85,247,0.38)' }
          },
            h('b', null, 'Phần thưởng Huyền Thoại: Trứng Rồng (Ô #9 trên Hotbar & Bệ Vàng Overworld)'),
            h('p', { class: 'small muted', style: { margin: '4px 0 0' } },
              'Bạn có thể đặt Trứng Rồng ở bất kỳ đâu trong thế giới và nhấp Chuột phải vào Trứng Rồng (hoặc bấm nút "Trứng Rồng: Về Thực Tại" trên góc phải) để du hành hai chiều giữa Thế giới Minecraft và Web Học Tập Thực Tại bất cứ lúc nào!'
            )
          ));
          card.appendChild(h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } },
            h('button', { class: 'btn pri', type: 'button', onclick: travelToRealityViaDragonEgg }, 'Chạm Trứng Rồng: Trở Về Thực Tại (Web Học Tập)'),
            h('button', { class: 'btn', type: 'button', onclick: close }, 'Tiếp tục sáng tạo trong Minecraft')
          ));
        });
      }

      function travelToRealityViaDragonEgg() {
        if (audio) audio.play('dragon_egg');
        if (P && !visitingMap) {
          P.saveCampaignProgress(campaignState).catch(function () {});
        }
        closeActiveModal();
        if (isSolo) {
          window.location.href = 'index.html#/';
        } else if (window.App && App.go) {
          App.go('#/');
        }
      }

      // --- 6E. Portal Sanctuary Directory, Visit Worlds, Publish World, Hall of Fame & Settings ---
      function openPortalDirectoryModal() {
        openWorldModal(function (card, close) {
          card.appendChild(h('div', { class: 'row sp', style: { marginBottom: '10px' } },
            h('h3', { style: { margin: 0 } }, 'Thánh Địa Cổng Liên Kết Thế Giới (4 Chương Toán THPT)'),
            h('button', { class: 'btn sm', type: 'button', onclick: close }, 'Đóng')
          ));
          [1, 2, 3, 4].forEach(function (cNum) {
            var ch = D.CHAPTERS[cNum];
            var isUnl = campaignState.unlockedChapters.indexOf(cNum) >= 0;
            var isCur = !visitingMap && campaignState.currentDimension === ch.dimension;
            card.appendChild(h('div', {
              class: 'mc-inset-box row sp',
              style: { marginBottom: '8px', opacity: isUnl ? 1 : 0.75 }
            },
              h('div', null,
                h('b', null, ch.title),
                h('div', { class: 'small muted' }, ch.subtitle)
              ),
              isUnl
                ? h('button', {
                    class: 'btn sm ' + (isCur ? '' : 'pri'),
                    type: 'button',
                    onclick: function () { close(); visitingMap = null; loadDimensionWorld(ch.dimension); }
                  }, isCur ? 'Đang ở đây' : 'Dịch chuyển ngay')
                : h('button', {
                    class: 'btn sm',
                    type: 'button',
                    onclick: function () { close(); openChapterExamModal(cNum + 7); }
                  }, 'Thi mở khóa (Lớp ' + (cNum + 7) + ')')
            ));
          });
        });
      }

      function openVisitWorldsModal() {
        openWorldModal(function (card, close) {
          card.appendChild(h('div', { class: 'row sp', style: { marginBottom: '10px' } },
            h('h3', { style: { margin: 0 } }, 'Tham Quan Thế Giới Cộng Đồng (Đặc Quyền 40%+)'),
            h('button', { class: 'btn sm', type: 'button', onclick: close }, 'Đóng')
          ));
          var listBox = h('div', null, 'Đang tải danh sách thế giới trực tiếp từ Firebase...');
          card.appendChild(listBox);

          var viewerUid = P ? P.currentLearner().uid : 'guest_local';
          P.realmRepo.listVisitableMaps(viewerUid).then(function (maps) {
            listBox.innerHTML = '';
            maps.forEach(function (m) {
              listBox.appendChild(h('div', { class: 'mc-inset-box row sp', style: { marginBottom: '8px' } },
                h('div', null,
                  h('b', null, m.title),
                  h('div', { class: 'small muted' }, 'Tác giả: ' + m.ownerName + ' · ' + (m.likes || 0) + ' lượt thích')
                ),
                h('button', {
                  class: 'btn sm pri',
                  type: 'button',
                  onclick: function () {
                    close();
                    if (m.worldOwnerUid && !m.snapshotCode && window.App && App.go && !isSolo) {
                      App.go('#/world/' + m.worldOwnerUid);
                      return;
                    }
                    visitingMap = m;
                    loadDimensionWorld(m.theme || 'overworld');
                  }
                }, 'Ghép Cổng Tham Quan')
              ));
            });
          });
        });
      }

      function openPublishWorldModal() {
        openWorldModal(function (card, close) {
          var learner = P.currentLearner();
          var titleInp = h('input', { class: 'inp', value: 'Vương Quốc Khối Vuông của ' + learner.name, maxlength: 60 });
          var descInp = h('input', { class: 'inp', placeholder: 'Mô tả công trình sáng tạo của bạn...', maxlength: 140 });
          card.appendChild(h('div', { class: 'row sp', style: { marginBottom: '10px' } },
            h('h3', { style: { margin: 0 } }, 'Xuất Bản & Chia Sẻ Thế Giới (Đặc Quyền 60%+)'),
            h('button', { class: 'btn sm', type: 'button', onclick: close }, 'Đóng')
          ));
          card.appendChild(h('div', { class: 'col', style: { gap: '8px' } },
            h('label', null, 'Tên thế giới', titleInp),
            h('label', null, 'Mô tả ngắn', descInp),
            h('button', {
              class: 'btn pri',
              type: 'button',
              onclick: function () {
                var curDelta = dimDeltasObj[campaignState.currentDimension] || {};
                var blocks = Object.keys(curDelta).filter(function (k) { return !!curDelta[k]; }).map(function (k) {
                  var p = k.split(',').map(Number);
                  return [p[0], p[1], p[2], curDelta[k]];
                });
                var snapCode = window.MTStudyCore.encodeMapSnapshot({
                  title: titleInp.value,
                  desc: descInp.value,
                  theme: campaignState.currentDimension,
                  seed: eng.seed,
                  blocks: blocks
                });
                P.realmRepo.publishMap(learner.uid, {
                  ownerName: learner.name,
                  title: titleInp.value,
                  desc: descInp.value,
                  snapshotCode: snapCode
                }, grant).then(function () {
                  close();
                  showToast('Đã xuất bản thế giới lên Firebase thành công!');
                }).catch(function (e) { showToast(e.message); });
              }
            }, 'Xuất bản lên Firebase')
          ));
        });
      }

      function openHallOfFameModal() {
        openWorldModal(function (card, close) {
          var learner = P.currentLearner();
          var inp = h('input', { class: 'inp', placeholder: 'Khắc châm ngôn học tập 100% Hoàn Hảo của bạn...', maxlength: 120 });
          card.appendChild(h('div', { class: 'row sp', style: { marginBottom: '10px' } },
            h('h3', { style: { margin: 0 } }, 'Đài Danh Vọng Huyền Thoại 100%'),
            h('button', { class: 'btn sm', type: 'button', onclick: close }, 'Đóng')
          ));
          card.appendChild(h('p', { class: 'small muted' }, 'Tượng đài vĩnh cửu vinh danh học sinh đạt 100% Điểm Hoàn Hảo trên Firebase.'));
          card.appendChild(inp);
          card.appendChild(h('button', {
            class: 'btn pri',
            type: 'button',
            style: { marginTop: '10px' },
            onclick: function () {
              P.realmRepo.placeHallOfFameMonument(learner.uid, {
                ownerName: learner.name,
                school: learner.school,
                inscription: inp.value || 'Chinh phục 100% Hoàn Hảo!'
              }, grant).then(function (doc) {
                hofMonuments = [doc].concat(hofMonuments.filter(function (m) { return m.ownerId !== doc.ownerId; }));
                if (!visitingMap && campaignState.currentDimension === 'overworld') {
                  eng.setBlock(27, 8, 26, 'gold_block');
                  eng.setBlock(27, 9, 26, 'diamond_block');
                  eng.setBlock(27, 10, 26, 'emerald_block');
                  eng.setBlock(27, 11, 26, 'glowstone');
                  eng.flush();
                }
                close();
                showToast('Đã dựng Đài Danh Vọng 3D & khắc tên lên Firebase!');
              }).catch(function (e) { showToast(e.message); });
            }
          }, 'Khắc Tên Lên Đài Danh Vọng'));
        });
      }

      function openSettingsModal() {
        openWorldModal(function (card, close) {
          var invChk = h('input', { type: 'checkbox', checked: eng.invertY });
          var rmChk = h('input', { type: 'checkbox', checked: eng.reducedMotion });
          var muteChk = h('input', { type: 'checkbox', checked: audio ? audio.isMuted() : false });
          var sensRange = h('input', { type: 'range', min: '0.4', max: '2.2', step: '0.1', value: String(eng.sensitivity || 1.0) });

          invChk.onchange = function () {
            eng.invertY = invChk.checked;
            if (P) P.saveInputPreferences({ invertY: eng.invertY });
          };
          rmChk.onchange = function () {
            eng.setReducedMotion(rmChk.checked);
            if (P) P.saveInputPreferences({ reducedMotion: rmChk.checked });
          };
          muteChk.onchange = function () {
            if (audio) audio.setMuted(muteChk.checked);
            if (P) P.saveInputPreferences({ muted: muteChk.checked });
          };
          sensRange.oninput = function () {
            eng.sensitivity = Number(sensRange.value) || 1.0;
            if (P) P.saveInputPreferences({ sensitivity: eng.sensitivity });
          };

          card.appendChild(h('div', { class: 'row sp', style: { marginBottom: '10px' } },
            h('h3', { style: { margin: 0 } }, 'Cài Đặt Điều Khiển & Hướng Dẫn Minecraft'),
            h('button', { class: 'btn sm', type: 'button', onclick: close }, 'Đóng')
          ));
          card.appendChild(h('div', { class: 'col', style: { gap: '10px' } },
            h('label', { class: 'row', style: { gap: '8px' } }, invChk, 'Đảo chiều dọc chuột (Mặc định TẮT: đẩy chuột lên nhìn lên)'),
            h('label', { class: 'row', style: { gap: '8px' } }, rmChk, 'Giảm hiệu ứng chuyển động & rung màn hình'),
            h('label', { class: 'row', style: { gap: '8px' } }, muteChk, 'Tắt âm thanh thế giới'),
            h('label', { class: 'col', style: { gap: '4px' } }, 'Độ nhạy chuột', sensRange),
            h('div', { class: 'mc-inset-box small', style: { lineHeight: '1.6' } },
              h('b', null, 'Phím điều khiển chuẩn Minecraft:'),
              h('div', null, '• WASD: Di chuyển · Left Ctrl: Chạy nhanh · Space: Nhảy (Nhấn đúp Space để Bay Sáng Tạo từ 60%+)'),
              h('div', null, '• Left Shift: Ngồi lén giữ mép khối (không bao giờ rơi khỏi mép khối khi bắc cầu!)'),
              h('div', null, '• Chuột trái: Đào khối / Đánh Tinh Thể End & Rồng Ender'),
              h('div', null, '• Chuột phải: Đặt khối / Trò chuyện NPC / Kích hoạt Trứng Rồng · Chuột giữa: Sao chép khối'),
              h('div', null, '• Phím 1–9 / Con lăn chuột: Đổi ô Hotbar · E: Mở Kho Khối · F5: Đổi góc nhìn thứ 1 / thứ 3')
            )
          ));
        });
      }

      // 7. Authentic Minecraft Input Handling (Desktop Pointer Lock + Keyboard + Mobile Touch)
      function instantMineOrAttack(screenX, screenY) {
        if (visitingMap) {
          showToast('Đang ở chế độ Tham Quan — hãy về Thế giới của bạn để đào/đặt khối!');
          return;
        }
        eng.swingHand();
        var entHit = eng.raycastEntity(screenX, screenY, 6.5);
        if (entHit) {
          if (entHit.kind === 'end_crystal') {
            openTopicMasteryModal(entHit.entity, true);
            return;
          }
          if (entHit.kind === 'ender_dragon') {
            openChapterExamModal(12);
            return;
          }
          if (entHit.kind === 'npc') {
            openTopicMasteryModal(entHit.entity, false);
            return;
          }
        }
        var hit = eng.pick(screenX, screenY, 6.2);
        if (!hit) return;
        if (hit.y === 0) {
          showToast('Tầng đá nền sâu nhất (y=0) giữ đảo không rơi vào hư không!');
          return;
        }
        var prevBase = eng.baseName(hit.x, hit.y, hit.z);
        eng.setBlock(hit.x, hit.y, hit.z, null);
        setDeltaCell(campaignState.currentDimension, hit.x, hit.y, hit.z, null, prevBase);
        eng.burstBlockParticles(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, hit.name, 14);
        if (audio) audio.play('block_break', { blockId: hit.name });
        scheduleCampaignSave();
      }

      function performRightClickAction(screenX, screenY) {
        // 1. Entity interaction first (NPC, End Crystal, Ender Dragon)
        var entHit = eng.raycastEntity(screenX, screenY, 6.5);
        if (entHit) {
          if (entHit.kind === 'npc') { openTopicMasteryModal(entHit.entity, false); return; }
          if (entHit.kind === 'end_crystal') { openTopicMasteryModal(entHit.entity, true); return; }
          if (entHit.kind === 'ender_dragon') { openChapterExamModal(12); return; }
        }

        var hit = eng.pick(screenX, screenY, 6.2);
        if (!hit) return;

        // 2. Right-clicking a placed Dragon Egg warps seamlessly between Minecraft & Reality!
        if (hit.name === 'dragon_egg') {
          openDragonEggEpilogueModal();
          return;
        }

        // 2B. Right-clicking a Signpost (`80%+` custom inscription & warp beacon!)
        if (hit.name === 'signpost') {
          openSignpostModal(hit.x, hit.y, hit.z);
          return;
        }

        if (visitingMap) {
          showToast('Đang ở chế độ Tham Quan — hãy về Thế giới của bạn để xây dựng!');
          return;
        }

        // 3. Place currently selected Hotbar block on adjacent voxel cell!
        var tx = hit.adj[0], ty = hit.adj[1], tz = hit.adj[2];
        if (tx < 0 || ty < 1 || tz < 0 || tx >= D.W || ty >= D.H || tz >= D.W) return;
        var chosenId = BM.resolveBlockId(hotbar[selSlot]) || 'grass_block';
        var chosenDef = BM.BLOCKS[chosenId];

        if (chosenDef && chosenDef.solid) {
          var p = eng.player, R = 0.29;
          var overlaps = (p.x + R > tx && p.x - R < tx + 1) &&
                         (p.z + R > tz && p.z - R < tz + 1) &&
                         (p.y + 1.78 > ty && p.y < ty + 1);
          if (overlaps) return;
        }

        eng.swingHand();
        var baseAtTarget = eng.baseName(tx, ty, tz);
        eng.setBlock(tx, ty, tz, chosenId);
        setDeltaCell(campaignState.currentDimension, tx, ty, tz, chosenId, baseAtTarget);
        if (audio) audio.play('block_place', { blockId: chosenId });
        scheduleCampaignSave();
      }

      function openSignpostModal(sx, sy, sz) {
        var spMap = dimDeltasObj.__signposts || {};
        var skey = campaignState.currentDimension + ':' + sx + ',' + sy + ',' + sz;
        var curSp = spMap[skey] || { text: 'Biển chỉ dẫn tại (' + sx + ', ' + sy + ', ' + sz + ')', tx: '', ty: '', tz: '' };

        openWorldModal(function (card, close) {
          card.appendChild(h('div', { class: 'row sp', style: { marginBottom: '10px' } },
            h('h3', { style: { margin: 0 } }, 'Biển Chỉ Dẫn & Điểm Dịch Chuyển (Đặc Quyền 80%+)'),
            h('button', { class: 'btn sm', type: 'button', onclick: close }, 'Đóng')
          ));
          card.appendChild(h('div', { class: 'mc-inset-box', style: { marginBottom: '10px' } }, h('b', null, curSp.text)));

          if (curSp.tx !== '' && curSp.tz !== '') {
            card.appendChild(h('button', {
              class: 'btn pri',
              type: 'button',
              style: { marginBottom: '10px' },
              onclick: function () {
                close();
                eng.spawn(Number(curSp.tx) + 0.5, Number(curSp.tz) + 0.5, curSp.ty !== '' ? Number(curSp.ty) : undefined);
                if (audio) audio.play('portal_warp');
                showToast('Đã dịch chuyển tới (' + curSp.tx + ', ' + (curSp.ty || '~') + ', ' + curSp.tz + ')!');
              }
            }, 'Dịch chuyển tới (' + curSp.tx + ', ' + curSp.tz + ')'));
          }

          if (!visitingMap && grant.canUsePortalsAndSignposts) {
            var txtInp = h('input', { class: 'inp', value: curSp.text, maxlength: 100 });
            var txInp = h('input', { class: 'inp', placeholder: 'X (0..63)', value: String(curSp.tx || ''), style: { width: '90px' } });
            var tyInp = h('input', { class: 'inp', placeholder: 'Y (1..38)', value: String(curSp.ty || ''), style: { width: '90px' } });
            var tzInp = h('input', { class: 'inp', placeholder: 'Z (0..63)', value: String(curSp.tz || ''), style: { width: '90px' } });
            card.appendChild(h('div', { class: 'col', style: { gap: '8px' } },
              h('label', null, 'Nội dung khắc trên biển', txtInp),
              h('div', { class: 'row', style: { gap: '8px' } }, txInp, tyInp, tzInp),
              h('button', {
                class: 'btn pri',
                type: 'button',
                onclick: function () {
                  if (!dimDeltasObj.__signposts) dimDeltasObj.__signposts = {};
                  dimDeltasObj.__signposts[skey] = {
                    text: txtInp.value || 'Biển chỉ dẫn',
                    tx: txInp.value.trim(),
                    ty: tyInp.value.trim(),
                    tz: tzInp.value.trim()
                  };
                  campaignState.dimensionDeltasJson = JSON.stringify(dimDeltasObj);
                  scheduleCampaignSave();
                  close();
                  showToast('Đã lưu Biển Chỉ Dẫn & Điểm Dịch Chuyển!');
                }
              }, 'Lưu Biển Chỉ Dẫn')
            ));
          }
        });
      }

      function performPickBlock() {
        var hit = eng.pick(undefined, undefined, 6.5);
        if (!hit || !hit.name) return;
        var b = BM.BLOCKS[hit.name];
        var allowed = BM.isBlockUnlockedForGrant(hit.name, grant) || (hit.name === 'dragon_egg' && campaignState.hasDragonEgg);
        if (!allowed) {
          showToast('Khối ' + (b ? b.name : hit.name) + ' sẽ mở khóa trong Kho Khối khi bạn tăng thêm Điểm Hoàn Hảo!');
          return;
        }
        var existing = hotbar.indexOf(hit.name);
        if (existing >= 0) {
          selSlot = existing;
        } else {
          hotbar[selSlot] = hit.name;
        }
        renderHotbarHud();
        if (b) showToast('Đã chọn khối: ' + b.name);
      }

      // Wire Pointer Lock, Mouse & Touch Drag Camera
      canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

      var touchLookId = null, lastTouchX = 0, lastTouchY = 0;
      canvas.addEventListener('pointerdown', function (e) {
        if (activeModalEl) return;
        if (audio) audio.unlock();
        canvas.focus();

        if (e.pointerType === 'touch') {
          touchLookId = e.pointerId;
          lastTouchX = e.clientX;
          lastTouchY = e.clientY;
          return;
        }

        if (!document.pointerLockElement && canvas.requestPointerLock) {
          try { canvas.requestPointerLock(); } catch (_) {}
        }

        if (e.button === 0) {
          mouseButtons.left = true;
          var entHit = eng.raycastEntity(undefined, undefined, 6.5);
          if (entHit) {
            mouseButtons.left = false;
            instantMineOrAttack();
          }
        } else if (e.button === 1) {
          e.preventDefault();
          performPickBlock();
        } else if (e.button === 2) {
          mouseButtons.right = true;
          performRightClickAction();
        }
      });

      function onPointerUp(e) {
        if (e.pointerType === 'touch' && e.pointerId === touchLookId) {
          touchLookId = null;
          return;
        }
        if (e.button === 0) {
          mouseButtons.left = false;
          miningState = null;
          eng.crackProgress = 0;
        }
        if (e.button === 2) mouseButtons.right = false;
      }

      function onPointerMove(e) {
        if (activeModalEl) return;
        if (e.pointerType === 'touch' && e.pointerId === touchLookId) {
          var dx = e.clientX - lastTouchX;
          var dy = e.clientY - lastTouchY;
          lastTouchX = e.clientX;
          lastTouchY = e.clientY;
          eng.applyLookDelta(dx * 1.4, dy * 1.4);
          return;
        }
        if (document.pointerLockElement === canvas) {
          eng.applyLookDelta(e.movementX || 0, e.movementY || 0);
        }
      }

      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointermove', onPointerMove);

      canvas.addEventListener('wheel', function (e) {
        if (activeModalEl) return;
        e.preventDefault();
        var dir = e.deltaY > 0 ? 1 : -1;
        selSlot = (selSlot + dir + 9) % 9;
        renderHotbarHud();
      }, { passive: false });

      function onKeyDown(e) {
        if (!alive) return;
        var tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if (e.code === 'Escape') {
          if (activeModalEl) closeActiveModal();
          return;
        }
        if (e.code === 'KeyE') {
          e.preventDefault();
          if (activeModalEl) closeActiveModal();
          else openPaletteInventoryModal();
          return;
        }
        if (activeModalEl) return;

        if (e.code === 'F5' || e.key === 'F5' || e.code === 'KeyV') {
          e.preventDefault();
          var fp = eng.toggleView();
          if (P) P.saveInputPreferences({ firstPerson: fp });
          publishDiagnostics();
          showToast(fp ? 'Đã chuyển sang Góc nhìn thứ nhất' : 'Đã chuyển sang Góc nhìn thứ ba');
          return;
        }
        if (e.code === 'KeyF' && hud.prompt.__action) {
          e.preventDefault();
          hud.prompt.click();
          return;
        }
        if (/^Digit[1-9]$/.test(e.code)) {
          selSlot = Number(e.code.slice(5)) - 1;
          renderHotbarHud();
          publishDiagnostics();
          return;
        }
        if (e.code === 'Space') {
          e.preventDefault();
          if (!e.repeat) {
            eng.handleSpaceTap();
            publishDiagnostics();
          }
        }
        eng.keys[e.code] = true;
      }

      function onKeyUp(e) {
        eng.keys[e.code] = false;
      }

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);

      // 8. Engine Events & Per-Frame HUD / Mining / Proximity Updates
      eng.on('portal_enter', function (prt) {
        loadDimensionWorld(prt.targetDimension);
      });
      eng.on('fly_toggle', function (st) {
        if (audio) audio.play('fly_toggle');
        showToast(st.flying ? 'Đã bật Bay Sáng Tạo (Space: Lên · Left Shift: Xuống)' : 'Đã tắt Bay Sáng Tạo');
      });
      eng.on('jump', function () { if (audio) audio.play('jump'); });
      eng.on('land', function (d) { if (audio) audio.play('land', d); });
      eng.on('void_rescue', function () {
        showToast('Cánh hư không đã đưa bạn trở lại mặt đảo an toàn!');
      });

      function updateProjectedTagsAndPrompt() {
        hud.tags.innerHTML = '';
        var p = eng.player;
        var bestDist = 4.2;
        var nearAction = null;

        // NPC tags & proximity
        eng.npcs.forEach(function (n) {
          var d = Math.hypot(n.x - p.x, n.z - p.z);
          if (d < 24) {
            var proj = eng.project(n.x, n.y + 2.15, n.z);
            if (proj) {
              var el = h('div', {
                class: 'mc-world-tag' + (n.mastered ? ' mastered' : ''),
                style: { left: proj.x + 'px', top: proj.y + 'px' }
              }, (n.mastered ? '[Đã làm chủ] ' : '') + n.roleLabel + ': ' + n.topicTitle);
              hud.tags.appendChild(el);
            }
          }
          if (d < bestDist) {
            bestDist = d;
            nearAction = {
              label: 'Trò chuyện & Giải Toán với ' + n.roleLabel + ' — ' + n.topicTitle + ' (Chuột phải / F)',
              run: function () { openTopicMasteryModal(n, false); }
            };
          }
        });

        // Intact End Crystal tags & proximity
        eng.crystals.forEach(function (c) {
          if (c.shattered) return;
          var d = Math.hypot(c.x - p.x, c.z - p.z);
          if (d < 34) {
            var proj = eng.project(c.x, c.y + 1.35, c.z);
            if (proj) {
              hud.tags.appendChild(h('div', {
                class: 'mc-world-tag crystal',
                style: { left: proj.x + 'px', top: proj.y + 'px' }
              }, c.name));
            }
          }
          if (d < 6.2 && d < bestDist + 2.2) {
            nearAction = {
              label: 'Phá hủy ' + c.name + ' (Chuột trái / Chuột phải)',
              run: function () { openTopicMasteryModal(c, true); }
            };
          }
        });

        // 100% Legend Aura & 3D Hall of Fame Monument nameplate in Overworld!
        if (!visitingMap && campaignState.currentDimension === 'overworld' && (hofMonuments.length > 0 || grant.canPlaceHallOfFameMonument)) {
          var mDoc = hofMonuments[0];
          var dHof = Math.hypot(27.5 - p.x, 26.5 - p.z);
          if (dHof < 22) {
            var projHof = eng.project(27.5, 12.4, 26.5);
            if (projHof) {
              hud.tags.appendChild(h('div', {
                class: 'mc-world-tag mastered',
                style: { left: projHof.x + 'px', top: projHof.y + 'px' }
              }, 'Đài Danh Vọng 100%: ' + (mDoc ? (mDoc.ownerName + ' — "' + mDoc.inscription + '"') : 'Sẵn sàng khắc tên!')));
            }
          }
        }
        eng.portals.forEach(function (prt) {
          var d = Math.hypot((prt.x + 0.5) - p.x, (prt.z + 0.5) - p.z);
          if (d < 22) {
            var proj = eng.project(prt.x + 0.5, (prt.y || 10.5) + 1.9, prt.z + 0.5);
            if (proj) {
              hud.tags.appendChild(h('div', {
                class: 'mc-world-tag portal',
                style: { left: proj.x + 'px', top: proj.y + 'px' }
              }, (prt.unlocked ? '' : 'Chưa kích hoạt: ') + prt.labelVi));
            }
          }
          if (!prt.unlocked && !prt.requiresDragonDefeated && d < 3.6 && !nearAction) {
            var gNeed = prt.requiredChapter + 7;
            nearAction = {
              label: 'Làm Đề tổng hợp Lớp ' + gNeed + ' để kích hoạt ' + prt.labelVi + ' (F)',
              run: function () { openChapterExamModal(gNeed); }
            };
          }
        });

        if (nearAction) {
          hud.prompt.style.display = '';
          hud.prompt.textContent = nearAction.label;
          hud.prompt.__action = nearAction;
          hud.prompt.onclick = nearAction.run;
        } else {
          hud.prompt.style.display = 'none';
          hud.prompt.__action = null;
        }
      }

      function tickMiningAndCompass(dt) {
        var hit = eng.pick(undefined, undefined, 6.2);
        eng.cursor = hit;

        // Progressive Left-Click Hold Block Mining (scaled by Perfection Rate `miningSpeedMultiplier`!)
        if (mouseButtons.left && !activeModalEl && !visitingMap && hit && hit.y > 0) {
          var speedMul = Math.max(1.0, Number(grant.miningSpeedMultiplier) || 1.0) * (eng.player.flying ? 2.5 : 1.0);
          var hardness = (hit.def && hit.def.hardness) || 1.0;
          var needSec = Math.max(0.14, Math.min(0.65, (hardness * 0.24) / speedMul));

          if (!miningState || miningState.x !== hit.x || miningState.y !== hit.y || miningState.z !== hit.z) {
            miningState = { x: hit.x, y: hit.y, z: hit.z, name: hit.name, elapsed: 0, need: needSec, tickAcc: 0 };
          }
          miningState.elapsed += dt;
          miningState.tickAcc += dt;
          eng.crackProgress = Math.min(1, miningState.elapsed / miningState.need);
          eng.swingHand();

          if (miningState.tickAcc >= 0.14) {
            miningState.tickAcc = 0;
            if (audio) audio.play('mine_tick', { blockId: hit.name });
          }
          if (miningState.elapsed >= miningState.need) {
            var bx = hit.x, by = hit.y, bz = hit.z, bName = hit.name;
            miningState = null;
            eng.crackProgress = 0;
            var baseB = eng.baseName(bx, by, bz);
            eng.setBlock(bx, by, bz, null);
            setDeltaCell(campaignState.currentDimension, bx, by, bz, null, baseB);
            eng.burstBlockParticles(bx + 0.5, by + 0.5, bz + 0.5, bName, 14);
            if (audio) audio.play('block_break', { blockId: bName });
            scheduleCampaignSave();
          }
        } else {
          miningState = null;
          eng.crackProgress = 0;
        }

        // Footstep SFX
        var p = eng.player;
        var hSpd = Math.hypot(p.vx, p.vz);
        if (p.ground && hSpd > 0.6 && !p.sneaking) {
          stepSoundAcc += hSpd * dt;
          if (stepSoundAcc >= 2.2) {
            stepSoundAcc = 0;
            var under = eng.getName(Math.floor(p.x), Math.floor(p.y - 0.2), Math.floor(p.z));
            if (audio) audio.play('step', { blockId: under });
          }
        }

        if (grant.hasLegendAura && !eng.reducedMotion && Math.random() < 0.18) {
          eng.burstHit(p.x, p.y + 1.0, p.z, [251, 191, 36], 1);
        }

        // Compass & Coordinates
        var deg = (((-eng.cam.yaw * 180 / Math.PI) % 360) + 360) % 360;
        var dirVi = deg < 45 || deg >= 315 ? 'Bắc (-Z)' : deg < 135 ? 'Đông (+X)' : deg < 225 ? 'Nam (+Z)' : 'Tây (-X)';
        var modeTag = p.flying ? ' · Đang Bay' : p.sneaking ? ' · Ngồi Lén (Giữ Mép Khối)' : p.sprinting ? ' · Chạy Nhanh' : '';
        hud.compassTxt.textContent = dirVi + ' · Tọa độ (' + Math.floor(p.x) + ', ' + Math.floor(p.y) + ', ' + Math.floor(p.z) + ')' + modeTag;

        var st = eng.stats();
        hud.statusLine.textContent = st.fps + ' FPS · ' + st.calls + ' lệnh vẽ · ' + st.loadedTextures + '/' + st.totalTextures + ' ảnh khối tài nguyên · Tự do xây dựng';
      }

      eng.on('tick', function (dt) {
        tickMiningAndCompass(dt);
        updateProjectedTagsAndPrompt();
        publishDiagnostics();
      });

      // 9. QA Diagnostics & Automated Playtest / Inspector Hooks
      function publishDiagnostics() {
        var st = eng.stats();
        var p = eng.player;
        var chNum = currentChapterNum();
        var grade = currentGradeNum();
        var gTopics = topicsByGrade[grade] || [];
        window.__THREE_GAME_DIAGNOSTICS__ = {
          frame: st.frame,
          elapsed: Number((st.elapsed || 0).toFixed(2)),
          fps: st.fps,
          dimension: campaignState.currentDimension,
          chapter: chNum,
          grade: grade,
          curriculumTopicCount: gTopics.length,
          npcCount: eng.npcs.length,
          intactCrystals: eng.crystals.filter(function (c) { return !c.shattered; }).length,
          dragonActive: eng.dragonActive,
          dragonVulnerable: eng.dragonVulnerable,
          dragonDefeated: campaignState.dragonDefeated,
          hasDragonEgg: campaignState.hasDragonEgg,
          unlockedChapters: campaignState.unlockedChapters.slice(),
          perfectionRate: grant.ratePct,
          privilegeTier: grant.tier,
          canFlyCreative: !!eng.canFlyCreative,
          player: {
            position: { x: Number(p.x.toFixed(3)), y: Number(p.y.toFixed(3)), z: Number(p.z.toFixed(3)) },
            sneaking: !!p.sneaking,
            flying: !!p.flying,
            sprinting: !!p.sprinting,
            ground: !!p.ground,
            firstPerson: !!eng.cam.firstPerson,
            pitch: Number(eng.cam.pitch.toFixed(4)),
            yaw: Number(eng.cam.yaw.toFixed(4)),
            heldBlock: hotbar[selSlot]
          },
          renderer: {
            calls: st.calls,
            triangles: st.triangles,
            geometries: st.geometries,
            textures: st.textures,
            loadedResourcePackPngs: st.loadedTextures,
            expectedResourcePackPngs: st.totalTextures
          },
          canvas: {
            clientWidth: canvas.clientWidth,
            clientHeight: canvas.clientHeight,
            width: canvas.width,
            height: canvas.height,
            dpr: st.dpr
          }
        };
      }

      window.__THREE_GAME_TEST_HOOKS__ = {
        seed: function (val) {
          eng.setSeed(val);
          loadDimensionWorld(campaignState.currentDimension);
          eng.renderOnce();
          publishDiagnostics();
        },
        setState: function (stateName) {
          closeActiveModal();
          visitingMap = null;
          if (stateName === 'overworld-play' || stateName === 'active-play') {
            loadDimensionWorld('overworld', [32.5, 34.5]);
            eng.cam.firstPerson = true;
            eng.cam.yaw = 0.05;
            eng.cam.pitch = -0.05;
          } else if (stateName === 'portal-hub') {
            campaignState.unlockedChapters = [1, 2, 3, 4];
            campaignState.hasDragonEgg = true;
            loadDimensionWorld('overworld', [32.5, 31.5]);
            eng.cam.firstPerson = false;
            eng.cam.yaw = 0;
            eng.cam.pitch = -0.08;
          } else if (stateName === 'nether-play') {
            if (campaignState.unlockedChapters.indexOf(2) < 0) campaignState.unlockedChapters.push(2);
            loadDimensionWorld('nether', [32.5, 34.5]);
            eng.cam.firstPerson = true;
            eng.cam.yaw = 0.12;
            eng.cam.pitch = -0.04;
          } else if (stateName === 'end-play') {
            if (campaignState.unlockedChapters.indexOf(3) < 0) campaignState.unlockedChapters.push(3);
            loadDimensionWorld('end', [32.5, 35.5]);
            eng.cam.firstPerson = false;
            eng.cam.yaw = 0.22;
            eng.cam.pitch = -0.10;
          } else if (stateName === 'dragon-boss' || stateName === 'boss-encounter') {
            campaignState.unlockedChapters = [1, 2, 3, 4];
            campaignState.dragonDefeated = false;
            loadDimensionWorld('dragon_arena', [32.5, 44.5]);
            eng.cam.firstPerson = false;
            eng.cam.yaw = 0;
            eng.cam.pitch = 0.22;
          } else if (stateName === 'dragon-egg-epilogue' || stateName === 'complete') {
            campaignState.unlockedChapters = [1, 2, 3, 4];
            (topicsByGrade[12] || []).forEach(function (t) {
              campaignState = D.recordCrystalShattered(campaignState, t.id);
            });
            campaignState = D.recordDragonDefeated(campaignState);
            if (hotbar.indexOf('dragon_egg') < 0) hotbar[8] = 'dragon_egg';
            loadDimensionWorld('dragon_arena', [32.5, 36.5]);
            openDragonEggEpilogueModal();
          } else {
            throw new Error('Unknown test state: ' + stateName);
          }
          eng.renderOnce();
          updateProjectedTagsAndPrompt();
          publishDiagnostics();
          return { state: stateName };
        },
        simulatePerfectionRate: function (pctOrNull) {
          if (P && P.gate) {
            P.simulatePerfectionRate(pctOrNull);
            grant = P.gate.getEffectiveGrant(masterySnap ? masterySnap.accountPerfectionRate : 0);
          } else if (window.MTStudyCore) {
            var gGate = window.MTStudyCore.createPrivilegeGate();
            gGate.setSimulationOverride(pctOrNull);
            grant = gGate.getEffectiveGrant(0);
          }
          renderPrivilegeAndToolsHud();
          publishDiagnostics();
          return grant;
        },
        warpToDimension: function (dim) {
          var ch = D.DIMENSION_TO_CHAPTER[dim] || 1;
          if (campaignState.unlockedChapters.indexOf(ch) < 0) campaignState.unlockedChapters.push(ch);
          loadDimensionWorld(dim);
          eng.renderOnce();
          publishDiagnostics();
          return campaignState.currentDimension;
        },
        masterNpcTopic: function (topicId) {
          campaignState = D.recordTopicMastered(campaignState, topicId);
          refreshEntitiesAndHud();
          scheduleCampaignSave();
          publishDiagnostics();
          return campaignState;
        },
        completeChapterExam: function (gradeNum) {
          campaignState = D.recordChapterExamCleared(campaignState, gradeNum);
          refreshEntitiesAndHud();
          scheduleCampaignSave();
          publishDiagnostics();
          return campaignState;
        },
        shatterCrystal: function (topicId) {
          campaignState = D.recordCrystalShattered(campaignState, topicId);
          refreshEntitiesAndHud();
          scheduleCampaignSave();
          publishDiagnostics();
          return campaignState;
        },
        shatterAllCrystals: function () {
          (topicsByGrade[12] || []).forEach(function (t) {
            campaignState = D.recordCrystalShattered(campaignState, t.id);
          });
          refreshEntitiesAndHud();
          scheduleCampaignSave();
          publishDiagnostics();
          return campaignState;
        },
        defeatEnderDragon: function () {
          (topicsByGrade[12] || []).forEach(function (t) {
            campaignState = D.recordCrystalShattered(campaignState, t.id);
          });
          completeDragonVictory();
          publishDiagnostics();
          return campaignState;
        },
        useDragonEggToReality: function () {
          travelToRealityViaDragonEgg();
          return true;
        },
        testSneakLedgePhysics: function () {
          // Deterministic verification helper: place isolated 1x1 block at (20, 25, 20), put player on it holding ShiftLeft + KeyW, step 60 frames!
          eng.setBlock(20, 25, 20, 'stone');
          eng.setBlock(20, 25, 19, null);
          eng.setBlock(20, 24, 19, null);
          eng.flush();
          eng.spawn(20.5, 20.5, 26);
          eng.cam.yaw = 0; // Facing -Z towards empty air at z=19!
          eng.player.ground = true;
          eng.keys.ShiftLeft = true;
          eng.keys.KeyW = true;
          for (var i = 0; i < 60; i++) eng.stepPhysics(1 / 60);
          eng.keys.ShiftLeft = false;
          eng.keys.KeyW = false;
          publishDiagnostics();
          return {
            x: eng.player.x,
            y: eng.player.y,
            z: eng.player.z,
            stayedOnBlock: eng.player.y >= 25.9 && eng.player.z >= 19.7
          };
        },
        placeBlockAt: function (x, y, z, blockId) {
          var resolved = BM.resolveBlockId(blockId);
          var baseB = eng.baseName(x, y, z);
          eng.setBlock(x, y, z, resolved);
          setDeltaCell(campaignState.currentDimension, x, y, z, resolved, baseB);
          eng.flush();
          eng.renderOnce();
          publishDiagnostics();
          return eng.getName(x, y, z);
        },
        setPausedForScreenshot: function (paused) {
          eng.setPausedForScreenshot(paused);
          publishDiagnostics();
        },
        setReducedMotion: function (rm) {
          eng.setReducedMotion(rm);
          publishDiagnostics();
        },
        getState: function () {
          publishDiagnostics();
          return window.__THREE_GAME_DIAGNOSTICS__;
        }
      };

      // 10. Boot Active Dimension & Start 60 FPS Render Loop!
      loadDimensionWorld(campaignState.currentDimension || 'overworld');
      eng.renderOnce();
      updateProjectedTagsAndPrompt();
      publishDiagnostics();
      eng.start();

      function cleanup() {
        alive = false;
        clearTimeout(saveDebounce);
        clearTimeout(toastTimer);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointermove', onPointerMove);
        if (P && !visitingMap) P.saveCampaignProgress(campaignState).catch(function () {});
        if (audio) audio.dispose();
        if (eng) eng.destroy();
        window.__THREE_GAME_DIAGNOSTICS__ = undefined;
        window.__THREE_GAME_TEST_HOOKS__ = undefined;
        if (window.__mtWorld && window.__mtWorld.eng === eng) window.__mtWorld = undefined;
      }

      if (window.App && App.onLeave) App.onLeave(cleanup);
      window.__mtWorld = { eng: eng, cleanup: cleanup };
    }
  }

  // =========================================================================
  // SPA Routes (`#/world`, `#/world/:uid`, `#/worlds`) & Standalone Entrypoint
  // =========================================================================
  if (window.App && App.route) {
    App.route('/world', function () {
      var root = App.h('div', { class: 'wd' });
      var uid = (App.state && App.state.user && (App.state.user.uid || App.state.user.id)) || 'guest_local';
      mountVoxelWorld(uid, root, { solo: false });
      return root;
    }, { title: 'Cõi Tri Thức Minecraft 3D' });

    App.route('/world/:uid', function (p) {
      var root = App.h('div', { class: 'wd' });
      if (window.MTPlatform) {
        Promise.all([MTPlatform.getMySnapshot(), MTPlatform.realmRepo.listVisitableMaps(MTPlatform.currentLearner().uid)]).then(function (pair) {
          var snap = pair[0], maps = pair[1];
          if (!snap.grant.canVisitMaps) {
            root.innerHTML = '';
            root.appendChild(App.h('div', { class: 'card col', style: { gap: '8px' } },
              App.h('h3', { style: { margin: 0 } }, 'Chế độ Tham Quan mở khóa từ Bậc 2 (40% Điểm Hoàn Hảo)'),
              App.h('p', { class: 'small muted' }, 'Bạn vẫn được tự do xây dựng trên Thế Giới Minecraft 3D của riêng mình! Hãy nâng Điểm Hoàn Hảo lên 40% để ghé thăm thế giới của người chơi khác.'),
              App.h('div', { class: 'row', style: { gap: '8px' } },
                App.h('a', { class: 'btn pri', href: '#/world' }, 'Vào Thế Giới Của Tôi'),
                App.h('a', { class: 'btn', href: '#/remedial' }, 'Mở Phòng Luyện 10x')
              )
            ));
            return;
          }
          var found = maps.find(function (m) { return m.ownerId === p.uid || m.mapId === p.uid || m.worldOwnerUid === p.uid; });
          mountVoxelWorld(p.uid, root, {
            solo: false,
            visitingMap: found || {
              mapId: 'world_' + p.uid,
              ownerId: p.uid,
              ownerName: p.uid,
              title: 'Thế giới của ' + p.uid,
              theme: 'overworld',
              likes: 0
            }
          });
        });
      }
      return root;
    }, { title: 'Tham quan Thế giới 3D' });

    App.route('/worlds', function () {
      var root = App.h('div', { class: 'col', style: { gap: '12px' } });
      root.appendChild(App.h('div', { class: 'row sp' },
        App.h('h1', { style: { margin: 0 } }, 'Cộng Đồng Thế Giới Sáng Tạo 3D'),
        App.h('a', { class: 'btn pri', href: '#/world' }, App.icon('cube'), 'Vào Thế Giới Của Tôi')
      ));
      var grid = App.h('div', { class: 'grid g3' }, App.loading(3));
      root.appendChild(grid);

      if (window.MTPlatform) {
        Promise.all([MTPlatform.getMySnapshot(), MTPlatform.realmRepo.listVisitableMaps(MTPlatform.currentLearner().uid)]).then(function (pair) {
          var snap = pair[0], maps = pair[1];
          grid.innerHTML = '';
          maps.forEach(function (m) {
            grid.appendChild(App.h('div', { class: 'card col', style: { gap: '6px' } },
              App.h('b', null, m.title),
              App.h('div', { class: 'small muted' }, 'Tác giả: ' + m.ownerName + ' · ' + (m.likes || 0) + ' lượt thích'),
              App.h('p', { class: 'small', style: { margin: '4px 0' } }, m.desc || 'Công trình sáng tạo khối vuông Minecraft.'),
              snap.grant.canVisitMaps
                ? App.h('button', {
                    class: 'btn sm pri',
                    type: 'button',
                    onclick: function () {
                      var host = document.getElementById('main');
                      if (host) mountVoxelWorld('visitor', host, { visitingMap: m });
                    }
                  }, 'Tham quan ngay')
                : App.h('a', { class: 'btn sm', href: '#/remedial' }, 'Đạt 40% Hoàn Hảo để tham quan')
            ));
          });
        });
      }
      return root;
    }, { title: 'Cộng Đồng Thế Giới 3D' });
  }

  window.MTWorldBootSolo = function (mountEl) {
    mountVoxelWorld('local_explorer', mountEl, { solo: true });
  };
})();
