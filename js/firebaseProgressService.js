/*
 * firebaseProgressService.js — Unified Single-Source-of-Truth Player Progress Service on Firebase Firestore.
 *
 * Canonical Firestore Path: `users/{uid}/progress/main`
 * Schema (`schemaVersion: 1`):
 *   - meta: { updatedAt, clientUpdatedAt, schemaVersion, displayName, deviceType }
 *   - story: { currentDimension, unlockedChapters, unlockedPortals, masteredTopics, clearedGradeExams, destroyedCrystals, enderDragonDefeated, epilogueSeen }
 *   - playerState: { position: {x,y,z}, rotation: {yaw,pitch}, selectedHotbarSlot, hotbar, flyMode, privilegeTier, settings }
 *   - mathProgress: { perfectionRate, perfectionScore, highScore, totalAttempts, totalCorrect, bestAccuracyStreak, completedExams, retryQueues }
 *   - worldEdits: { overworld: {"x,y,z": blockId|0}, nether: {...}, end: {...}, dragon_arena: {...}, signposts: {...} }
 *
 * Dual UMD export: `window.MTFirebaseProgress` in Browser, `module.exports` in Node for automated TDD tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.MTFirebaseProgress = factory(root);
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var SCHEMA_VERSION = 1;
  var DEBOUNCE_DEFAULT_MS = 3800;
  var LEGACY_MIGRATED_FLAG_PREFIX = 'mt_fb_migrated_v1:';

  function detectDeviceType(win) {
    if (!win) return 'desktop';
    var coarse = !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches);
    var touchPts = (win.navigator && Number(win.navigator.maxTouchPoints)) || 0;
    return (coarse || touchPts > 0 || (win.innerWidth && win.innerWidth <= 860)) ? 'mobile' : 'desktop';
  }

  function privilegeMilestoneForRate(ratePct) {
    var r = Math.max(0, Math.min(100, Number(ratePct) || 0));
    if (r >= 100) return 100;
    if (r >= 80) return 80;
    if (r >= 60) return 60;
    if (r >= 40) return 40;
    if (r >= 20) return 20;
    return 0;
  }

  function createDefaultProgress(uid, displayName, deviceType) {
    var isMob = deviceType === 'mobile';
    return {
      uid: String(uid || 'guest'),
      meta: {
        updatedAt: null,
        clientUpdatedAt: 0,
        schemaVersion: SCHEMA_VERSION,
        displayName: String(displayName || 'Nhà Thám Hiểm').slice(0, 80),
        deviceType: deviceType || 'desktop'
      },
      story: {
        currentDimension: 'overworld',
        unlockedChapters: [1],
        unlockedPortals: {
          nether: false,
          end: false,
          dragonArena: false,
          realityEgg: false
        },
        masteredTopics: [],
        clearedGradeExams: [],
        destroyedCrystals: [],
        enderDragonDefeated: false,
        epilogueSeen: false
      },
      playerState: {
        position: { x: 32.5, y: 9.02, z: 34.5 },
        rotation: { yaw: 0, pitch: -0.06 },
        selectedHotbarSlot: 0,
        hotbar: [
          'grass_block', 'oak_planks', 'cobblestone', 'stone_bricks',
          'oak_log', 'crafting_table', 'bookshelf', 'torch', 'glass'
        ],
        flyMode: false,
        privilegeTier: 0,
        settings: {
          touchMode: 'auto', // 'auto' | 'on' | 'off'
          autoJump: isMob,
          sensitivity: 1.0,
          touchSensitivity: 1.0,
          invertY: false,
          firstPerson: true,
          reducedMotion: false,
          muted: false,
          graphicsPreset: isMob ? 'medium' : 'high', // 'low' | 'medium' | 'high'
          renderDistanceChunks: isMob ? 4 : 6,
          userPalette: {
            custom: false,
            studyStyle: 'phieu-thi',
            presetId: 'bang-xanh',
            primary: '#1B5E43',
            secondary: '#1D4ED8',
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
            bgOpacity: 0.85,
            bgBlur: 2,
            bgScrim: 0.22,
            bgMotion: 'none',
            themeName: '',
            boardTint: true,
            hudSync: true,
            paperGrid: true,
            updatedAt: 0
          }
        }
      },
      mathProgress: {
        perfectionRate: 0,
        perfectionScore: 0,
        highScore: 0,
        totalAttempts: 0,
        totalCorrect: 0,
        bestAccuracyStreak: 0,
        drillsCleared: 0,
        completedExams: {},
        retryQueues: {}
      },
      worldEdits: {
        overworld: {},
        nether: {},
        end: {},
        dragon_arena: {},
        signposts: {}
      }
    };
  }

  /**
   * Sanitizes and normalizes any incoming progress object to guarantee strict schema compliance
   * and compact Delta-only `worldEdits`.
   */
  function normalizeProgressDoc(raw, uid, fallbackName, fallbackDevice) {
    var base = createDefaultProgress(uid, fallbackName, fallbackDevice);
    if (!raw || typeof raw !== 'object') return base;

    var m = raw.meta || {};
    base.uid = String(uid || raw.uid || base.uid);
    base.meta.clientUpdatedAt = Number(m.clientUpdatedAt) || Number(raw.updatedAt) || 0;
    base.meta.updatedAt = m.updatedAt || null;
    base.meta.schemaVersion = SCHEMA_VERSION;
    base.meta.displayName = String(m.displayName || fallbackName || base.meta.displayName).slice(0, 80);
    base.meta.deviceType = m.deviceType === 'mobile' ? 'mobile' : (m.deviceType === 'desktop' ? 'desktop' : base.meta.deviceType);

    var st = raw.story || {};
    var validDims = ['overworld', 'nether', 'end', 'dragon_arena'];
    base.story.currentDimension = validDims.indexOf(st.currentDimension) >= 0 ? st.currentDimension : 'overworld';
    var chs = Array.isArray(st.unlockedChapters) ? st.unlockedChapters.map(Number).filter(function (n) { return n >= 1 && n <= 4; }) : [1];
    if (chs.indexOf(1) < 0) chs.push(1);
    base.story.unlockedChapters = Array.from(new Set(chs)).sort(function (a, b) { return a - b; });
    base.story.masteredTopics = Array.isArray(st.masteredTopics) ? Array.from(new Set(st.masteredTopics.map(String))) : [];
    base.story.clearedGradeExams = Array.isArray(st.clearedGradeExams) ? Array.from(new Set(st.clearedGradeExams.map(Number))) : [];
    base.story.destroyedCrystals = Array.isArray(st.destroyedCrystals) ? Array.from(new Set(st.destroyedCrystals.map(String))) : [];
    base.story.enderDragonDefeated = !!st.enderDragonDefeated;
    base.story.epilogueSeen = !!st.epilogueSeen;

    var up = st.unlockedPortals || {};
    base.story.unlockedPortals = {
      nether: !!(up.nether || base.story.unlockedChapters.indexOf(2) >= 0),
      end: !!(up.end || base.story.unlockedChapters.indexOf(3) >= 0),
      dragonArena: !!(up.dragonArena || base.story.unlockedChapters.indexOf(4) >= 0),
      realityEgg: !!(up.realityEgg || base.story.enderDragonDefeated)
    };

    var ps = raw.playerState || {};
    var pos = ps.position || {};
    var rot = ps.rotation || {};
    base.playerState.position = {
      x: Number.isFinite(Number(pos.x)) ? Math.round(Number(pos.x) * 100) / 100 : 32.5,
      y: Number.isFinite(Number(pos.y)) ? Math.round(Number(pos.y) * 100) / 100 : 9.02,
      z: Number.isFinite(Number(pos.z)) ? Math.round(Number(pos.z) * 100) / 100 : 34.5
    };
    base.playerState.rotation = {
      yaw: Number.isFinite(Number(rot.yaw)) ? Math.round(Number(rot.yaw) * 1000) / 1000 : 0,
      pitch: Number.isFinite(Number(rot.pitch)) ? Math.round(Number(rot.pitch) * 1000) / 1000 : -0.06
    };
    base.playerState.selectedHotbarSlot = Math.max(0, Math.min(8, Math.floor(Number(ps.selectedHotbarSlot) || 0)));
    if (Array.isArray(ps.hotbar) && ps.hotbar.length === 9) {
      base.playerState.hotbar = ps.hotbar.map(function (id) { return String(id || 'grass_block'); });
    }
    if (base.story.enderDragonDefeated && base.playerState.hotbar.indexOf('dragon_egg') < 0) {
      base.playerState.hotbar[8] = 'dragon_egg';
    }

    var mp = raw.mathProgress || {};
    var pr = Math.max(0, Math.min(100, Math.round((Number(mp.perfectionRate) || 0) * 10) / 10));
    base.mathProgress.perfectionRate = pr;
    base.mathProgress.perfectionScore = Math.max(0, Math.round(Number(mp.perfectionScore) || 0));
    base.mathProgress.highScore = Math.max(0, Math.min(10, Math.round((Number(mp.highScore) || 0) * 100) / 100));
    base.mathProgress.totalAttempts = Math.max(0, Math.round(Number(mp.totalAttempts) || 0));
    base.mathProgress.totalCorrect = Math.max(0, Math.round(Number(mp.totalCorrect) || 0));
    base.mathProgress.bestAccuracyStreak = Math.max(0, Math.round(Number(mp.bestAccuracyStreak) || 0));
    base.mathProgress.drillsCleared = Math.max(0, Math.round(Number(mp.drillsCleared) || 0));

    base.playerState.privilegeTier = privilegeMilestoneForRate(pr);
    base.playerState.flyMode = !!(ps.flyMode && pr >= 60);

    if (ps.settings && typeof ps.settings === 'object') {
      var s = ps.settings;
      base.playerState.settings = {
        touchMode: ['auto', 'on', 'off'].indexOf(s.touchMode) >= 0 ? s.touchMode : base.playerState.settings.touchMode,
        autoJump: s.autoJump !== undefined ? !!s.autoJump : base.playerState.settings.autoJump,
        sensitivity: Math.max(0.3, Math.min(2.5, Number(s.sensitivity) || 1.0)),
        touchSensitivity: Math.max(0.3, Math.min(2.5, Number(s.touchSensitivity) || 1.0)),
        invertY: !!s.invertY,
        firstPerson: s.firstPerson !== undefined ? !!s.firstPerson : true,
        reducedMotion: !!s.reducedMotion,
        muted: !!s.muted,
        graphicsPreset: ['low', 'medium', 'high'].indexOf(s.graphicsPreset) >= 0 ? s.graphicsPreset : base.playerState.settings.graphicsPreset,
        renderDistanceChunks: Math.max(2, Math.min(8, Math.round(Number(s.renderDistanceChunks) || base.playerState.settings.renderDistanceChunks))),
        userPalette: (function (up) {
          if (!up || typeof up !== 'object') return base.playerState.settings.userPalette;
          var rxHex = /^#[0-9A-Fa-f]{6}$/;
          var optHex = function (v) { return (typeof v === 'string' && rxHex.test(v.trim())) ? v.trim().toUpperCase() : null; };
          var stIds = ['phieu-thi', 'vo-highlight', 'bang-phan', 'ngoc-cam'];
          var st = stIds.indexOf(up.studyStyle) >= 0 ? up.studyStyle : 'phieu-thi';
          var pri = optHex(up.primary) || '#1B5E43';
          var sec = optHex(up.secondary) || '#1D4ED8';
          var pageBg = optHex(up.pageBg);
          var darkPageBg = optHex(up.darkPageBg);
          var surfaceBg = optHex(up.surfaceBg);
          var darkSurfaceBg = optHex(up.darkSurfaceBg);
          var inkColor = optHex(up.inkColor);
          var darkInkColor = optHex(up.darkInkColor);
          var btnInk = optHex(up.btnInk);
          var borderColor = optHex(up.borderColor);
          var darkBorderColor = optHex(up.darkBorderColor);
          var patIds = ['ruled', 'grid', 'dots', 'plain'];
          var paperPattern = patIds.indexOf(up.paperPattern) >= 0 ? up.paperPattern : (up.paperGrid === false ? 'plain' : 'ruled');
          var btnStyle = ['soft', 'pill', 'sharp', 'tactile'].indexOf(up.btnStyle) >= 0 ? up.btnStyle : 'soft';
          var cardRadius = ['sm', 'md', 'lg'].indexOf(up.cardRadius) >= 0 ? up.cardRadius : 'md';
          var bgMode = ['none', 'off', 'color', 'image'].indexOf(up.bgMode) >= 0 ? up.bgMode : 'none';
          var bgColor = optHex(up.bgColor);
          var bgOpRaw = Number(up.bgOpacity);
          var bgOpacity = Number.isFinite(bgOpRaw) ? Math.round(Math.max(0.2, Math.min(1, bgOpRaw)) * 100) / 100 : 0.85;
          var bgBlurRaw = Number(up.bgBlur);
          var bgBlur = Number.isFinite(bgBlurRaw) ? Math.round(Math.max(0, Math.min(20, bgBlurRaw))) : 2;
          var bgScrimRaw = Number(up.bgScrim);
          var bgScrim = Number.isFinite(bgScrimRaw) ? Math.round(Math.max(0, Math.min(0.75, bgScrimRaw)) * 100) / 100 : 0.22;
          var bgMotion = ['none', 'kenburns', 'drift', 'breathe', 'wave', 'aurora'].indexOf(up.bgMotion) >= 0 ? up.bgMotion : 'none';
          var themeName = String(up.themeName || '').trim().slice(0, 48);
          var bTint = up.boardTint !== false;
          var hSync = up.hudSync !== false;
          var pGrid = paperPattern !== 'plain';
          var hasSlotOv = !!(pageBg || darkPageBg || surfaceBg || darkSurfaceBg || inkColor || darkInkColor || btnInk || borderColor || darkBorderColor || paperPattern !== 'ruled' || btnStyle !== 'soft' || cardRadius !== 'md');
          var isDef = pri === '#1B5E43' && sec === '#1D4ED8' && bTint && hSync && pGrid && !hasSlotOv;
          var isCust = up.custom !== undefined ? ((!!up.custom || hasSlotOv) && !isDef) : !isDef;
          return {
            custom: isCust,
            studyStyle: st,
            presetId: String(up.presetId || (isCust ? 'custom' : 'bang-xanh')).slice(0, 32),
            primary: isCust ? pri : '#1B5E43',
            secondary: isCust ? sec : '#1D4ED8',
            pageBg: isCust ? pageBg : null,
            darkPageBg: isCust ? darkPageBg : null,
            surfaceBg: isCust ? surfaceBg : null,
            darkSurfaceBg: isCust ? darkSurfaceBg : null,
            inkColor: isCust ? inkColor : null,
            darkInkColor: isCust ? darkInkColor : null,
            btnInk: isCust ? btnInk : null,
            borderColor: isCust ? borderColor : null,
            darkBorderColor: isCust ? darkBorderColor : null,
            paperPattern: isCust ? paperPattern : 'ruled',
            btnStyle: isCust ? btnStyle : 'soft',
            cardRadius: isCust ? cardRadius : 'md',
            bgMode: bgMode,
            bgColor: bgColor,
            bgOpacity: bgOpacity,
            bgBlur: bgBlur,
            bgScrim: bgScrim,
            bgMotion: bgMotion,
            themeName: themeName,
            boardTint: isCust ? bTint : true,
            hudSync: isCust ? hSync : true,
            paperGrid: isCust ? pGrid : true,
            updatedAt: Math.max(0, Math.round(Number(up.updatedAt) || 0))
          };
        })(s.userPalette)
      };
    }

    var ce = mp.completedExams || {};
    Object.keys(ce).forEach(function (ek) {
      var ex = ce[ek];
      if (!ex || typeof ex !== 'object') return;
      base.mathProgress.completedExams[ek] = {
        examKey: ek,
        examId: ex.examId || ek,
        examName: String(ex.examName || ek).slice(0, 140),
        qualifying: ex.qualifying !== false,
        bestScore10: Math.max(0, Math.min(10, Number(ex.bestScore10) || 0)),
        fastestDurationSec: Math.max(1, Math.round(Number(ex.fastestDurationSec) || 300)),
        gradableCount: Math.max(1, Math.round(Number(ex.gradableCount) || 10)),
        initialCorrectCount: Math.max(0, Math.round(Number(ex.initialCorrectCount) || 0)),
        recoveredCount: Math.max(0, Math.round(Number(ex.recoveredCount) || 0)),
        examPerfectionRate: Math.max(0, Math.min(100, Number(ex.examPerfectionRate) || 0)),
        isPerfected: !!ex.isPerfected,
        attemptsCount: Math.max(1, Math.round(Number(ex.attemptsCount) || 1)),
        lastAttemptAt: Number(ex.lastAttemptAt) || 0,
        weaknessIds: Array.isArray(ex.weaknessIds) ? ex.weaknessIds.map(String) : []
      };
    });

    var rq = mp.retryQueues || {};
    Object.keys(rq).forEach(function (qk) {
      var item = rq[qk];
      if (!item || typeof item !== 'object') return;
      var comp = Math.max(0, Math.min(10, Math.round(Number(item.completed !== undefined ? item.completed : item.correctProgress) || 0)));
      var target = Math.max(1, Math.round(Number(item.target !== undefined ? item.target : item.requiredCorrect) || 10));
      var mastered = !!(item.mastered || item.status === 'cleared' || comp >= target);
      base.mathProgress.retryQueues[qk] = {
        weaknessId: String(item.weaknessId || qk),
        examKey: String(item.examKey || 'exam_general'),
        examName: String(item.examName || 'Đề thi thử').slice(0, 140),
        archetypeId: String(item.archetypeId || qk),
        title: String(item.title || item.archetypeTitle || qk).slice(0, 140),
        lessonCode: String(item.lessonCode || String(qk).split('/')[0] || ''),
        missedCount: Math.max(1, Math.round(Number(item.missedCount || item.missedQuestionCount) || 1)),
        completed: mastered ? target : comp,
        target: target,
        mastered: mastered,
        seenFingerprints: Array.isArray(item.seenFingerprints) ? item.seenFingerprints.slice(-25) : []
      };
    });

    // Strict Delta-only worldEdits (`"x,y,z": blockId | 0`)
    var we = raw.worldEdits || {};
    ['overworld', 'nether', 'end', 'dragon_arena'].forEach(function (dim) {
      var srcDim = we[dim];
      if (!srcDim || typeof srcDim !== 'object') return;
      var keys = Object.keys(srcDim);
      // Guard cap per dimension so document never approaches Firestore 1 MiB limit
      var maxEntries = 6000;
      for (var i = Math.max(0, keys.length - maxEntries); i < keys.length; i++) {
        var k = keys[i];
        if (!/^\d{1,2},\d{1,2},\d{1,2}$/.test(k)) continue;
        var v = srcDim[k];
        if (v === 0 || v === null || v === '') base.worldEdits[dim][k] = 0;
        else if (typeof v === 'string' && v.length <= 40) base.worldEdits[dim][k] = v;
      }
    });
    if (we.signposts && typeof we.signposts === 'object') {
      Object.keys(we.signposts).slice(0, 64).forEach(function (sk) {
        var sp = we.signposts[sk];
        if (sp && typeof sp === 'object') {
          base.worldEdits.signposts[sk] = {
            text: String(sp.text || '').slice(0, 120),
            tx: String(sp.tx || '').slice(0, 6),
            ty: String(sp.ty || '').slice(0, 6),
            tz: String(sp.tz || '').slice(0, 6)
          };
        }
      });
    }

    return base;
  }

  /**
   * Converts `users/{uid}/progress/main` into the learner record format expected by `MTStudyCore`
   * (`PerfectionEngineModule` & `LeaderboardModule`).
   */
  function progressToLearnerRecord(prog) {
    var mp = (prog && prog.mathProgress) || {};
    var weaknesses = {};
    Object.keys(mp.retryQueues || {}).forEach(function (qk) {
      var q = mp.retryQueues[qk];
      var wid = q.weaknessId || qk;
      weaknesses[wid] = {
        weaknessId: wid,
        examKey: q.examKey,
        examName: q.examName,
        archetypeId: q.archetypeId || qk,
        archetypeTitle: q.title,
        lessonCode: q.lessonCode,
        missedQuestionCount: q.missedCount || 1,
        requiredCorrect: q.target || 10,
        correctProgress: q.completed || 0,
        status: q.mastered ? 'cleared' : 'pending',
        seenFingerprints: (q.seenFingerprints || []).slice()
      };
    });

    var highScore = Number(mp.highScore) || 0;
    Object.keys(mp.completedExams || {}).forEach(function (ek) {
      highScore = Math.max(highScore, Number(mp.completedExams[ek].bestScore10) || 0);
    });

    var examsCopy = JSON.parse(JSON.stringify(mp.completedExams || {}));
    Object.keys(weaknesses).forEach(function (wid) {
      var w = weaknesses[wid];
      if (w.examKey && examsCopy[w.examKey]) {
        if (!Array.isArray(examsCopy[w.examKey].weaknessIds)) examsCopy[w.examKey].weaknessIds = [];
        if (examsCopy[w.examKey].weaknessIds.indexOf(wid) < 0) examsCopy[w.examKey].weaknessIds.push(wid);
      }
    });

    return {
      uid: prog.uid,
      name: (prog.meta && prog.meta.displayName) || 'Học sinh',
      accountPerfectionRate: Number(mp.perfectionRate) || 0,
      perfectionScore: Number(mp.perfectionScore) || 0,
      qualifyingAttempts: Number(mp.totalAttempts) || 0,
      totalCorrect: Number(mp.totalCorrect) || 0,
      highScore: highScore,
      drillsCleared: Number(mp.drillsCleared) || 0,
      currentAccuracyStreak: Number(mp.currentAccuracyStreak) || 0,
      bestAccuracyStreak: Number(mp.bestAccuracyStreak) || 0,
      tier: Math.floor(privilegeMilestoneForRate(mp.perfectionRate) / 20),
      exams: examsCopy,
      weaknesses: weaknesses,
      updatedAt: (prog.meta && prog.meta.clientUpdatedAt) || Date.now()
    };
  }

  /**
   * Merges an updated `MTStudyCore` learner record back into a `users/{uid}/progress/main` object.
   */
  function applyLearnerRecordToProgress(prog, record) {
    if (!record || typeof record !== 'object') return prog;
    var mp = prog.mathProgress;
    var prevMilestone = prog.playerState.privilegeTier;

    mp.perfectionRate = Math.max(0, Math.min(100, Number(record.accountPerfectionRate) || 0));
    mp.perfectionScore = Math.max(0, Math.round(Number(record.perfectionScore) || 0));
    mp.totalAttempts = Math.max(mp.totalAttempts || 0, Math.round(Number(record.qualifyingAttempts) || 0));
    mp.currentAccuracyStreak = Math.max(0, Math.round(Number(record.currentAccuracyStreak) || 0));
    mp.bestAccuracyStreak = Math.max(mp.bestAccuracyStreak || 0, Math.round(Number(record.bestAccuracyStreak) || 0));
    mp.drillsCleared = Math.max(mp.drillsCleared || 0, Math.round(Number(record.drillsCleared) || 0));

    var maxScore = mp.highScore || 0;
    var totalRight = 0;
    mp.completedExams = {};
    Object.keys(record.exams || {}).forEach(function (ek) {
      var ex = record.exams[ek];
      maxScore = Math.max(maxScore, Number(ex.bestScore10) || 0);
      totalRight += (Number(ex.initialCorrectCount) || 0) + (Number(ex.recoveredCount) || 0);
      mp.completedExams[ek] = {
        examKey: ek,
        examId: ex.examId || ek,
        examName: String(ex.examName || ek).slice(0, 140),
        qualifying: ex.qualifying !== false,
        bestScore10: Number(ex.bestScore10) || 0,
        fastestDurationSec: Number(ex.fastestDurationSec) || 300,
        gradableCount: Number(ex.gradableCount) || 10,
        initialCorrectCount: Number(ex.initialCorrectCount) || 0,
        recoveredCount: Number(ex.recoveredCount) || 0,
        examPerfectionRate: Number(ex.examPerfectionRate) || 0,
        isPerfected: !!ex.isPerfected,
        attemptsCount: Number(ex.attemptsCount) || 1,
        lastAttemptAt: Number(ex.lastAttemptAt) || Date.now(),
        weaknessIds: Array.isArray(ex.weaknessIds) ? ex.weaknessIds.map(String) : []
      };
    });
    mp.highScore = maxScore;
    mp.totalCorrect = Math.max(mp.totalCorrect || 0, totalRight);

    mp.retryQueues = {};
    Object.keys(record.weaknesses || {}).forEach(function (wid) {
      var w = record.weaknesses[wid];
      var key = w.weaknessId || wid;
      var comp = Number(w.correctProgress) || 0;
      var req = Number(w.requiredCorrect) || 10;
      var mastered = w.status === 'cleared' || comp >= req;
      mp.retryQueues[key] = {
        weaknessId: key,
        examKey: w.examKey || 'exam_general',
        examName: String(w.examName || 'Đề thi thử').slice(0, 140),
        archetypeId: w.archetypeId || key,
        title: String(w.archetypeTitle || w.archetypeId || key).slice(0, 140),
        lessonCode: w.lessonCode || '',
        missedCount: Number(w.missedQuestionCount) || 1,
        completed: mastered ? req : comp,
        target: req,
        mastered: mastered,
        seenFingerprints: Array.isArray(w.seenFingerprints) ? w.seenFingerprints.slice(-25) : []
      };
    });

    var newMilestone = privilegeMilestoneForRate(mp.perfectionRate);
    prog.playerState.privilegeTier = newMilestone;
    if (record.name) prog.meta.displayName = String(record.name).slice(0, 80);

    return {
      progress: prog,
      milestoneChanged: newMilestone > prevMilestone
    };
  }

  /**
   * Converts `users/{uid}/progress/main` story + worldEdits into `MTWorldData` campaignState.
   */
  function progressToCampaignState(prog) {
    var st = (prog && prog.story) || {};
    var we = (prog && prog.worldEdits) || {};
    var deltas = {
      overworld: Object.assign({}, we.overworld || {}),
      nether: Object.assign({}, we.nether || {}),
      end: Object.assign({}, we.end || {}),
      dragon_arena: Object.assign({}, we.dragon_arena || {}),
      __signposts: Object.assign({}, we.signposts || {})
    };
    return {
      v: 2,
      currentDimension: st.currentDimension || 'overworld',
      unlockedChapters: (st.unlockedChapters || [1]).slice(),
      masteredTopics: (st.masteredTopics || []).slice(),
      shatteredCrystals: (st.destroyedCrystals || []).slice(),
      clearedGradeExams: (st.clearedGradeExams || []).slice(),
      dragonDefeated: !!st.enderDragonDefeated,
      hasDragonEgg: !!(st.enderDragonDefeated || (st.unlockedPortals && st.unlockedPortals.realityEgg)),
      epilogueSeen: !!st.epilogueSeen,
      dimensionDeltasJson: JSON.stringify(deltas)
    };
  }

  function applyCampaignStateToProgress(prog, camp) {
    if (!camp || typeof camp !== 'object') return prog;
    var st = prog.story;
    st.currentDimension = camp.currentDimension || st.currentDimension || 'overworld';
    st.unlockedChapters = Array.from(new Set([1].concat(camp.unlockedChapters || []))).sort(function (a, b) { return a - b; });
    st.masteredTopics = Array.from(new Set(camp.masteredTopics || []));
    st.destroyedCrystals = Array.from(new Set(camp.shatteredCrystals || camp.destroyedCrystals || []));
    st.clearedGradeExams = Array.from(new Set(camp.clearedGradeExams || []));
    st.enderDragonDefeated = !!(camp.dragonDefeated || camp.enderDragonDefeated);
    st.epilogueSeen = !!camp.epilogueSeen;
    st.unlockedPortals = {
      nether: st.unlockedChapters.indexOf(2) >= 0,
      end: st.unlockedChapters.indexOf(3) >= 0,
      dragonArena: st.unlockedChapters.indexOf(4) >= 0,
      realityEgg: !!(st.enderDragonDefeated || camp.hasDragonEgg)
    };

    var parsedDeltas = null;
    if (typeof camp.dimensionDeltasJson === 'string') {
      try { parsedDeltas = JSON.parse(camp.dimensionDeltasJson); } catch (_) { parsedDeltas = null; }
    } else if (camp.dimensionDeltas && typeof camp.dimensionDeltas === 'object') {
      parsedDeltas = camp.dimensionDeltas;
    }

    if (parsedDeltas) {
      ['overworld', 'nether', 'end', 'dragon_arena'].forEach(function (dim) {
        var nextDim = {};
        var src = parsedDeltas[dim] || {};
        Object.keys(src).forEach(function (k) {
          var v = src[k];
          nextDim[k] = (v === null || v === 0 || v === '') ? 0 : String(v);
        });
        prog.worldEdits[dim] = nextDim;
      });
      if (parsedDeltas.__signposts) {
        prog.worldEdits.signposts = Object.assign({}, parsedDeltas.__signposts);
      }
    }
    return prog;
  }

  /**
   * Scans legacy localStorage keys once per UID, builds a migrated unified progress document if any
   * legacy data exists, and returns `{ migrated: boolean, progress, legacyKeysToClean }`.
   */
  function extractLegacyLocalStorage(storageLike, uid, displayName, deviceType) {
    var prog = createDefaultProgress(uid, displayName, deviceType);
    if (!storageLike || typeof storageLike.getItem !== 'function') {
      return { hasLegacy: false, progress: prog, keysToClean: [] };
    }

    var keysToClean = [];
    var hasLegacy = false;

    function tryJson(k) {
      try {
        var raw = storageLike.getItem(k);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }

    // 1. Legacy math & remedial progress (`mt_stu_progress_v2:<uid>` or `guest_local`)
    var mathCandKeys = ['mt_stu_progress_v2:' + uid, 'mt_stu_progress_v2:guest_local', 'mt_stu_progress_v2:local_learner'];
    mathCandKeys.forEach(function (mk) {
      var rec = tryJson(mk);
      if (rec && typeof rec === 'object') {
        applyLearnerRecordToProgress(prog, rec);
        keysToClean.push(mk);
        hasLegacy = true;
      }
    });

    // 2. Legacy 4-chapter campaign & dimension deltas (`mt_mc_campaign_v2:<uid>` or `guest_local`)
    var campCandKeys = ['mt_mc_campaign_v2:' + uid, 'mt_mc_campaign_v2:guest_local', 'mt_mc_campaign_v2:local_explorer'];
    campCandKeys.forEach(function (ck) {
      var camp = tryJson(ck);
      if (camp && typeof camp === 'object') {
        applyCampaignStateToProgress(prog, camp);
        keysToClean.push(ck);
        hasLegacy = true;
      }
    });

    // 3. Legacy world chunk deltas (`mt_world_local_v2`)
    var oldWorld = tryJson('mt_world_local_v2');
    if (oldWorld && oldWorld.chunks && typeof oldWorld.chunks === 'object') {
      Object.keys(oldWorld.chunks).forEach(function (cid) {
        try {
          var entries = JSON.parse(oldWorld.chunks[cid] || '[]');
          entries.forEach(function (e) {
            if (Array.isArray(e) && e.length >= 4) {
              prog.worldEdits.overworld[e[0] + ',' + e[1] + ',' + e[2]] = e[3] || 0;
            }
          });
        } catch (_) {}
      });
      keysToClean.push('mt_world_local_v2');
      hasLegacy = true;
    }

    // 4. Input preferences (`mt_world_input_prefs_v2`)
    var oldPrefs = tryJson('mt_world_input_prefs_v2');
    if (oldPrefs && typeof oldPrefs === 'object') {
      Object.assign(prog.playerState.settings, {
        invertY: !!oldPrefs.invertY,
        sensitivity: Number(oldPrefs.sensitivity) || 1.0,
        firstPerson: oldPrefs.firstPerson !== false,
        reducedMotion: !!oldPrefs.reducedMotion,
        muted: !!oldPrefs.muted
      });
      keysToClean.push('mt_world_input_prefs_v2');
      hasLegacy = true;
    }

    return { hasLegacy: hasLegacy, progress: prog, keysToClean: keysToClean };
  }

  // =========================================================================
  // Stateful Service Factory (Injectable Cloud Adapter for TDD + Live Browser)
  // =========================================================================
  function createProgressService(opts) {
    opts = opts || {};
    var win = opts.window || (typeof window !== 'undefined' ? window : null);
    var storageLike = opts.localStorage || (win && win.localStorage) || null;
    var nowFn = opts.now || function () { return Date.now(); };
    var debounceMs = opts.debounceMs !== undefined ? opts.debounceMs : DEBOUNCE_DEFAULT_MS;

    // Cloud backend interface: `{ ensureUid(), readRemote(uid), writeRemote(uid, doc, syncLeaderboardMeta), isOnline() }`
    var backend = opts.backend || createBrowserFirestoreBackend(win);

    var activeUid = null;
    var cacheDoc = null;
    var lastKnownRemoteStamp = 0;
    var dirtyPending = false;
    var debounceTimer = null;
    var inFlightPromise = null;
    var syncState = 'synced'; // 'synced' | 'syncing' | 'offline' | 'error'
    var statusListeners = [];
    var initPromise = null;

    function nextClientStamp() {
      var cur = (cacheDoc && cacheDoc.meta && Number(cacheDoc.meta.clientUpdatedAt)) || 0;
      return Math.max(cur + 1, lastKnownRemoteStamp + 1, nowFn());
    }

    function setSyncStatus(nextStatus, detail) {
      syncState = nextStatus;
      statusListeners.slice().forEach(function (fn) {
        try { fn(syncState, detail || ''); } catch (_) {}
      });
    }

    function onSyncStatus(cb) {
      if (typeof cb === 'function') {
        statusListeners.push(cb);
        try { cb(syncState, ''); } catch (_) {}
      }
      return function () {
        statusListeners = statusListeners.filter(function (x) { return x !== cb; });
      };
    }

    async function ensureLoaded(forceUid, displayName) {
      var authInfo = await backend.ensureUid(forceUid, displayName);
      var uid = authInfo.uid;
      var uName = displayName || authInfo.displayName || 'Nhà Thám Hiểm';
      var devType = detectDeviceType(win);

      if (cacheDoc && activeUid === uid) return cacheDoc;
      if (initPromise && activeUid === uid) return initPromise;

      activeUid = uid;
      setSyncStatus(backend.isOnline() ? 'syncing' : 'offline', 'Đang tải tiến trình từ Firebase…');

      initPromise = (async function () {
        var remoteDoc = null;
        try {
          remoteDoc = await backend.readRemote(uid);
        } catch (_) {
          remoteDoc = null;
        }

        var migFlagKey = LEGACY_MIGRATED_FLAG_PREFIX + uid;
        var alreadyMigrated = false;
        try { alreadyMigrated = !!(storageLike && storageLike.getItem(migFlagKey)); } catch (_) {}

        if (remoteDoc) {
          cacheDoc = normalizeProgressDoc(remoteDoc, uid, uName, devType);
          lastKnownRemoteStamp = Number(cacheDoc.meta.clientUpdatedAt) || 0;
          setSyncStatus(backend.isOnline() ? 'synced' : 'offline');
          return cacheDoc;
        }

        // Auto-Migration: Remote Firebase has no document yet -> check legacy localStorage once!
        if (!alreadyMigrated && storageLike) {
          var mig = extractLegacyLocalStorage(storageLike, uid, uName, devType);
          cacheDoc = normalizeProgressDoc(mig.progress, uid, uName, devType);
          if (mig.hasLegacy) {
            cacheDoc.meta.clientUpdatedAt = nowFn();
            try {
              await backend.writeRemote(uid, cacheDoc, true);
              lastKnownRemoteStamp = cacheDoc.meta.clientUpdatedAt;
              mig.keysToClean.forEach(function (k) {
                try { storageLike.removeItem(k); } catch (_) {}
              });
              try { storageLike.setItem(migFlagKey, String(nowFn())); } catch (_) {}
              setSyncStatus('synced', 'Đã di chuyển tiến trình lên Firebase');
              return cacheDoc;
            } catch (_) {
              setSyncStatus('offline');
              return cacheDoc;
            }
          }
        }

        cacheDoc = createDefaultProgress(uid, uName, devType);
        cacheDoc.meta.clientUpdatedAt = nowFn();
        try {
          await backend.writeRemote(uid, cacheDoc, false);
          lastKnownRemoteStamp = cacheDoc.meta.clientUpdatedAt;
          setSyncStatus(backend.isOnline() ? 'synced' : 'offline');
        } catch (_) {
          setSyncStatus('offline');
        }
        return cacheDoc;
      })();

      try {
        return await initPromise;
      } finally {
        initPromise = null;
      }
    }

    async function flushNow(syncLeaderboard) {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      if (!cacheDoc || !activeUid) return null;
      if (!dirtyPending && !syncLeaderboard) return cacheDoc;

      if (!backend.isOnline()) {
        setSyncStatus('offline', 'Ngoại tuyến — lưu đệm tự động');
        // Still call writeRemote so Firestore IndexedDB offline cache persists the write!
        try {
          await backend.writeRemote(activeUid, cacheDoc, !!syncLeaderboard);
          dirtyPending = false;
        } catch (_) {}
        return cacheDoc;
      }

      setSyncStatus('syncing', 'Đang đồng bộ đám mây…');
      var targetUid = activeUid;
      var localStamp = cacheDoc.meta.clientUpdatedAt || nowFn();
      cacheDoc.meta.clientUpdatedAt = localStamp;

      inFlightPromise = (async function () {
        try {
          // Conflict Guard: never overwrite a newer remote document from another device/tab!
          var remoteCheck = await backend.readRemote(targetUid).catch(function () { return null; });
          var remoteStamp = remoteCheck && remoteCheck.meta ? (Number(remoteCheck.meta.clientUpdatedAt) || 0) : 0;
          if (remoteCheck && remoteStamp > lastKnownRemoteStamp && remoteStamp > localStamp) {
            // Merge worldEdits & higher mathProgress rather than clobbering newer cloud state
            var newerNorm = normalizeProgressDoc(remoteCheck, targetUid, cacheDoc.meta.displayName, cacheDoc.meta.deviceType);
            if ((cacheDoc.mathProgress.perfectionRate || 0) > (newerNorm.mathProgress.perfectionRate || 0)) {
              newerNorm.mathProgress = cacheDoc.mathProgress;
            }
            ['overworld', 'nether', 'end', 'dragon_arena'].forEach(function (dim) {
              Object.assign(newerNorm.worldEdits[dim], cacheDoc.worldEdits[dim] || {});
            });
            cacheDoc = newerNorm;
            cacheDoc.meta.clientUpdatedAt = Math.max(remoteStamp + 1, nowFn());
          }

          await backend.writeRemote(targetUid, cacheDoc, !!syncLeaderboard);
          lastKnownRemoteStamp = Number(cacheDoc.meta.clientUpdatedAt) || lastKnownRemoteStamp;
          dirtyPending = false;
          setSyncStatus('synced', 'Đã lưu đám mây');
          return cacheDoc;
        } catch (err) {
          setSyncStatus(backend.isOnline() ? 'error' : 'offline', (err && err.message) || 'Chờ mạng');
          return cacheDoc;
        }
      })();

      return inFlightPromise;
    }

    async function updateAndSyncImmediate(mutatorFn, optsSync) {
      optsSync = optsSync || {};
      var doc = await ensureLoaded();
      mutatorFn(doc);
      doc.meta.deviceType = detectDeviceType(win);
      doc.meta.clientUpdatedAt = nextClientStamp();
      dirtyPending = true;
      return flushNow(optsSync.syncLeaderboard !== false);
    }

    async function updateDebounced(mutatorFn, customDelayMs, optsSync) {
      var doc = await ensureLoaded();
      mutatorFn(doc);
      doc.meta.deviceType = detectDeviceType(win);
      doc.meta.clientUpdatedAt = nextClientStamp();
      dirtyPending = true;
      setSyncStatus(backend.isOnline() ? 'syncing' : 'offline');

      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        debounceTimer = null;
        flushNow(!!(optsSync && optsSync.syncLeaderboard));
      }, customDelayMs || debounceMs);
      return doc;
    }

    // Set a single voxel block delta (`null`/`0` = broken terrain block; equal to `baseBlock` removes entry!)
    function setBlockDeltaInMemory(dimension, x, y, z, newBlockIdOrNull, baseBlockIdOrNull) {
      if (!cacheDoc) return;
      var dim = ['overworld', 'nether', 'end', 'dragon_arena'].indexOf(dimension) >= 0 ? dimension : 'overworld';
      if (!cacheDoc.worldEdits[dim]) cacheDoc.worldEdits[dim] = {};
      var key = Math.floor(x) + ',' + Math.floor(y) + ',' + Math.floor(z);
      var normNew = newBlockIdOrNull ? String(newBlockIdOrNull) : null;
      var normBase = baseBlockIdOrNull ? String(baseBlockIdOrNull) : null;
      if (normNew === normBase) {
        delete cacheDoc.worldEdits[dim][key];
      } else {
        cacheDoc.worldEdits[dim][key] = normNew ? normNew : 0;
      }
      cacheDoc.meta.clientUpdatedAt = nextClientStamp();
      dirtyPending = true;
      setSyncStatus(backend.isOnline() ? 'syncing' : 'offline');
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        debounceTimer = null;
        flushNow(false);
      }, debounceMs);
    }

    function updatePlayerPoseDebounced(pose) {
      if (!cacheDoc || !pose) return;
      var ps = cacheDoc.playerState;
      if (pose.position) {
        ps.position.x = Math.round(Number(pose.position.x) * 100) / 100;
        ps.position.y = Math.round(Number(pose.position.y) * 100) / 100;
        ps.position.z = Math.round(Number(pose.position.z) * 100) / 100;
      }
      if (pose.rotation) {
        ps.rotation.yaw = Math.round(Number(pose.rotation.yaw) * 1000) / 1000;
        ps.rotation.pitch = Math.round(Number(pose.rotation.pitch) * 1000) / 1000;
      }
      if (pose.selectedHotbarSlot !== undefined) ps.selectedHotbarSlot = pose.selectedHotbarSlot;
      if (Array.isArray(pose.hotbar) && pose.hotbar.length === 9) ps.hotbar = pose.hotbar.slice();
      if (pose.flyMode !== undefined) ps.flyMode = !!pose.flyMode;

      cacheDoc.meta.clientUpdatedAt = nextClientStamp();
      dirtyPending = true;
      if (!debounceTimer) {
        debounceTimer = setTimeout(function () {
          debounceTimer = null;
          flushNow(false);
        }, debounceMs);
      }
    }

    // Wire Mobile Lifecycle (`visibilitychange`, `pagehide`, `online`, `offline`) so switching apps NEVER loses progress!
    if (win && win.addEventListener) {
      var onHideFlush = function () {
        if (dirtyPending) flushNow(false);
      };
      if (win.document && win.document.addEventListener) {
        win.document.addEventListener('visibilitychange', function () {
          if (win.document.visibilityState === 'hidden') onHideFlush();
        });
      }
      win.addEventListener('pagehide', onHideFlush);
      win.addEventListener('beforeunload', onHideFlush);
      win.addEventListener('online', function () {
        setSyncStatus(dirtyPending ? 'syncing' : 'synced');
        if (dirtyPending) flushNow(true);
      });
      win.addEventListener('offline', function () {
        setSyncStatus('offline');
      });
    }

    return {
      ensureLoaded: ensureLoaded,
      getCached: function () { return cacheDoc; },
      getUid: function () { return activeUid; },
      getSyncStatus: function () { return syncState; },
      onSyncStatus: onSyncStatus,
      updateAndSyncImmediate: updateAndSyncImmediate,
      updateDebounced: updateDebounced,
      setBlockDeltaInMemory: setBlockDeltaInMemory,
      updatePlayerPoseDebounced: updatePlayerPoseDebounced,
      flushNow: flushNow,
      resetSession: function () {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = null;
        activeUid = null;
        cacheDoc = null;
        dirtyPending = false;
      }
    };
  }

  // =========================================================================
  // Live Browser Firestore Adapter (Reuses `window.MTCloud` — ZERO duplicate SDKs!)
  // =========================================================================
  function createBrowserFirestoreBackend(win) {
    // Ephemeral in-RAM fallback ONLY if `MT_CLOUD` keys are completely unconfigured or network is completely unreachable before first auth
    var ramStore = {};
    var sessionFallbackUid = 'anon_session_' + Math.random().toString(36).slice(2, 10);
    var cloudBackoffUntil = 0;

    function isOnline() {
      if (!win || !win.navigator) return true;
      return win.navigator.onLine !== false;
    }

    async function getCloudFs() {
      if (!win || !win.MTCloud || !win.MTCloud.firebaseReady || !win.MTCloud.firebaseReady()) {
        return null;
      }
      var isLocalSolo = !!(win.document && win.document.body && win.document.body.classList && win.document.body.classList.contains('wd-solo') && win.location && (win.location.hostname === '127.0.0.1' || win.location.hostname === 'localhost'));
      if (isLocalSolo || !isOnline() || Date.now() < cloudBackoffUntil) {
        return null;
      }
      try {
        await win.MTCloud.init();
        if (win.MTCloud.whenAuthReady) {
          await win.MTCloud.whenAuthReady();
        }
        if (!win.MTCloud.state.user) return null;
        return await win.MTCloud.fsApi();
      } catch (_) {
        cloudBackoffUntil = Date.now() + 30000;
        return null;
      }
    }

    return {
      isOnline: isOnline,
      async ensureUid(preferredUid, preferredName) {
        var uApp = (win && win.App && win.App.state && win.App.state.user) || null;
        var uCloud = (win && win.MTCloud && win.MTCloud.state && win.MTCloud.state.user) || null;
        if (uCloud && uCloud.uid) {
          return {
            uid: uCloud.uid,
            displayName: (uApp && uApp.name) || uCloud.displayName || preferredName || (uCloud.isAnonymous ? 'Khách Khám Phá' : 'Học sinh')
          };
        }
        var A = await getCloudFs();
        if (A && A.uid) {
          var cu = win.MTCloud.state.user || {};
          return {
            uid: A.uid,
            displayName: (uApp && uApp.name) || cu.displayName || preferredName || (cu.isAnonymous ? 'Khách Khám Phá' : 'Học sinh')
          };
        }
        if (uApp && (uApp.uid || uApp.id)) {
          return { uid: String(uApp.uid || uApp.id), displayName: uApp.name || preferredName || 'Học sinh' };
        }
        return { uid: preferredUid || sessionFallbackUid, displayName: preferredName || 'Khách Khám Phá' };
      },

      async readRemote(uid) {
        var A = await getCloudFs();
        if (!A || A.uid !== uid) {
          return ramStore[uid] ? JSON.parse(JSON.stringify(ramStore[uid])) : null;
        }
        var ref = A.F.doc(A.db, 'users', uid, 'progress', 'main');
        var snap = await A.F.getDoc(ref);
        if (snap && snap.exists()) {
          var d = snap.data();
          ramStore[uid] = d;
          return d;
        }
        // Fallback check if earlier data existed in `eco/{uid}/story/progress` or `eco/{uid}/study/perfection`
        var legacyPair = await Promise.all([
          A.F.getDoc(A.F.doc(A.db, 'eco', uid, 'study', 'perfection')).catch(function () { return null; }),
          A.F.getDoc(A.F.doc(A.db, 'eco', uid, 'story', 'progress')).catch(function () { return null; })
        ]);
        var oldStudy = legacyPair[0] && legacyPair[0].exists() ? legacyPair[0].data() : null;
        var oldStory = legacyPair[1] && legacyPair[1].exists() ? legacyPair[1].data() : null;
        if (oldStudy || oldStory) {
          var merged = createDefaultProgress(uid, (oldStudy && oldStudy.name) || 'Học sinh', detectDeviceType(win));
          if (oldStudy) applyLearnerRecordToProgress(merged, oldStudy);
          if (oldStory) applyCampaignStateToProgress(merged, oldStory);
          return merged;
        }
        return null;
      },

      async writeRemote(uid, docObj, syncLeaderboard) {
        ramStore[uid] = JSON.parse(JSON.stringify(docObj));
        var A = await getCloudFs();
        if (!A || A.uid !== uid) return docObj;

        var F = A.F;
        var payload = JSON.parse(JSON.stringify(docObj));
        if (F.serverTimestamp) payload.meta.updatedAt = F.serverTimestamp();

        // 1. Primary Single Source of Truth: `users/{uid}/progress/main`
        await F.setDoc(F.doc(A.db, 'users', uid, 'progress', 'main'), payload, { merge: true }).catch(function () {});

        // 2. Keep `eco/{uid}/story/progress` & `eco/{uid}/study/perfection` mirrored for backward-compatible rules
        var campMirror = progressToCampaignState(docObj);
        F.setDoc(F.doc(A.db, 'eco', uid, 'story', 'progress'), Object.assign({}, campMirror, { updatedAt: Date.now() })).catch(function () {});

        if (syncLeaderboard) {
          var uApp = (win && win.App && win.App.state && win.App.state.user) || {};
          var pf = uApp.profile || {};
          var mp = docObj.mathProgress;
          var up = (docObj.playerState && docObj.playerState.settings && docObj.playerState.settings.userPalette) || null;
          var themeCode = (up && win && win.MTUserPalette && win.MTUserPalette.encodeShareCode) ? win.MTUserPalette.encodeShareCode(up) : '';
          var pubDoc = {
            uid: uid,
            hidden: false,
            name: String(docObj.meta.displayName || uApp.name || 'Học sinh').slice(0, 80),
            className: String(pf.className || '').slice(0, 40),
            school: String(pf.school || '').slice(0, 100),
            avatarUrl: String(uApp.avatarUrl || pf.avatarUrl || '').slice(0, 500),
            accountPerfectionRate: Number(mp.perfectionRate) || 0,
            perfectionScore: Math.round(Number(mp.perfectionScore) || 0),
            highScore: Number(mp.highScore) || 0,
            qualifyingAttempts: Math.round(Number(mp.totalAttempts) || 0),
            totalCorrect: Math.round(Number(mp.totalCorrect) || 0),
            drillsCleared: Math.round(Number(mp.drillsCleared) || 0),
            bestAccuracyStreak: Math.round(Number(mp.bestAccuracyStreak) || 0),
            tier: Math.floor(privilegeMilestoneForRate(mp.perfectionRate) / 20),
            themeCode: String(themeCode || '').slice(0, 900),
            themeName: String((up && up.themeName) || '').slice(0, 48),
            exams: mp.completedExams || {},
            updatedAt: Date.now()
          };
          F.setDoc(F.doc(A.db, 'studyPublic', uid), pubDoc).catch(function () {});
          F.setDoc(F.doc(A.db, 'eco', uid, 'study', 'perfection'), progressToLearnerRecord(docObj)).catch(function () {});
          if (win.MTEcon && win.MTEcon.publish) {
            try { win.MTEcon.publish().catch(function () {}); } catch (_) {}
          }
        }
        return docObj;
      }
    };
  }

  var singleton = typeof window !== 'undefined' ? createProgressService({ window: window }) : null;

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    detectDeviceType: detectDeviceType,
    privilegeMilestoneForRate: privilegeMilestoneForRate,
    createDefaultProgress: createDefaultProgress,
    normalizeProgressDoc: normalizeProgressDoc,
    progressToLearnerRecord: progressToLearnerRecord,
    applyLearnerRecordToProgress: applyLearnerRecordToProgress,
    progressToCampaignState: progressToCampaignState,
    applyCampaignStateToProgress: applyCampaignStateToProgress,
    extractLegacyLocalStorage: extractLegacyLocalStorage,
    createProgressService: createProgressService,
    service: singleton
  };
});
