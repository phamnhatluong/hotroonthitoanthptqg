/*
 * MTPersistence & MTPlatform — Concrete Local + Cloud Firestore Adapters for
 * ProgressPersistenceSeam and RealmPersistenceSeam, plus unified reactive MTPlatform singleton.
 *
 * Honesty & Trust Rule (PRODUCT.md):
 * - In Cloud mode (Firebase ready + signed in), syncs learner perfection state & leaderboards via Firestore
 *   and merges cleanly with local state so offline work is never lost.
 * - In Local / Offline mode, stores progress in localStorage and seeds clearly labeled "[Mẫu đối chiếu ngoại tuyến]"
 *   benchmark entries so all 3 Leaderboard tabs can be explored without faking live students.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mt-study-core.js'), require('./mt-curriculum.js'));
  else root.MTPlatform = factory(root.MTStudyCore, root.MTCurriculum);
})(typeof self !== 'undefined' ? self : this, function (Core, Curriculum) {
  'use strict';

  var LS_PROGRESS_PREFIX = 'mt_stu_progress_v1:';
  var LS_REALM_MAPS_KEY = 'mt_stu_published_maps_v1';
  var LS_REALM_LIKES_KEY = 'mt_stu_map_likes_v1';
  var LS_REALM_HOF_KEY = 'mt_stu_hof_monuments_v1';
  var LS_INPUT_PREFS_KEY = 'mt_world_input_prefs_v1';

  function safeJsonParse(raw, fallback) {
    try { return raw ? JSON.parse(raw) : fallback; } catch (_) { return fallback; }
  }

  function buildOfflineSampleRecords() {
    var baseTs = 1700000000000;
    return [
      {
        uid: 'sample_legend_1',
        name: 'Vũ Minh Khuê [Mẫu ngoại tuyến]',
        className: '12A1',
        school: 'THPT Nguyễn Du',
        isSample: true,
        drillsCleared: 8,
        qualifyingAttempts: 7,
        currentAccuracyStreak: 24,
        bestAccuracyStreak: 28,
        updatedAt: baseTs + 1000,
        exams: {
          tpl_thpt_2025: { examKey: 'tpl_thpt_2025', examName: 'Đề thi thử 90 phút (chuẩn 2025)', qualifying: true, gradableCount: 22, initialCorrectCount: 22, recoveredCount: 0, examPerfectionRate: 100, isPerfected: true, bestScore10: 10, fastestDurationSec: 2840, weaknessIds: [] },
          nd_midterm_1: { examKey: 'nd_midterm_1', examName: 'Đề cương Giữa kì 1 – THPT Nguyễn Du', qualifying: true, gradableCount: 20, initialCorrectCount: 18, recoveredCount: 2, examPerfectionRate: 100, isPerfected: true, bestScore10: 9.5, fastestDurationSec: 2410, weaknessIds: [] },
          tpl_g12_hamso: { examKey: 'tpl_g12_hamso', examName: 'Chuyên đề Hàm số & Đạo hàm', qualifying: true, gradableCount: 15, initialCorrectCount: 15, recoveredCount: 0, examPerfectionRate: 100, isPerfected: true, bestScore10: 10, fastestDurationSec: 1320, weaknessIds: [] },
          tpl_g12_tichphan: { examKey: 'tpl_g12_tichphan', examName: 'Chuyên đề Nguyên hàm & Tích phân', qualifying: true, gradableCount: 15, initialCorrectCount: 14, recoveredCount: 1, examPerfectionRate: 100, isPerfected: true, bestScore10: 9.4, fastestDurationSec: 1480, weaknessIds: [] },
          tpl_g12_oxyz: { examKey: 'tpl_g12_oxyz', examName: 'Chuyên đề Không gian Oxyz', qualifying: true, gradableCount: 15, initialCorrectCount: 15, recoveredCount: 0, examPerfectionRate: 100, isPerfected: true, bestScore10: 10, fastestDurationSec: 1290, weaknessIds: [] }
        },
        weaknesses: {}
      },
      {
        uid: 'sample_master_2',
        name: 'Đặng Quốc Bảo [Mẫu ngoại tuyến]',
        className: '12A2',
        school: 'THPT Nguyễn Du',
        isSample: true,
        drillsCleared: 6,
        qualifyingAttempts: 5,
        currentAccuracyStreak: 14,
        bestAccuracyStreak: 19,
        updatedAt: baseTs + 2000,
        exams: {
          tpl_thpt_2025: { examKey: 'tpl_thpt_2025', examName: 'Đề thi thử 90 phút (chuẩn 2025)', qualifying: true, gradableCount: 22, initialCorrectCount: 20, recoveredCount: 2, examPerfectionRate: 100, isPerfected: true, bestScore10: 9.25, fastestDurationSec: 3120, weaknessIds: [] },
          nd_midterm_1: { examKey: 'nd_midterm_1', examName: 'Đề cương Giữa kì 1 – THPT Nguyễn Du', qualifying: true, gradableCount: 20, initialCorrectCount: 20, recoveredCount: 0, examPerfectionRate: 100, isPerfected: true, bestScore10: 10, fastestDurationSec: 2590, weaknessIds: [] },
          tpl_g12_hamso: { examKey: 'tpl_g12_hamso', examName: 'Chuyên đề Hàm số & Đạo hàm', qualifying: true, gradableCount: 15, initialCorrectCount: 14, recoveredCount: 1, examPerfectionRate: 100, isPerfected: true, bestScore10: 9.3, fastestDurationSec: 1510, weaknessIds: [] },
          tpl_g12_tichphan: { examKey: 'tpl_g12_tichphan', examName: 'Chuyên đề Nguyên hàm & Tích phân', qualifying: true, gradableCount: 15, initialCorrectCount: 15, recoveredCount: 0, examPerfectionRate: 100, isPerfected: true, bestScore10: 10, fastestDurationSec: 1600, weaknessIds: [] }
        },
        weaknesses: {}
      },
      {
        uid: 'sample_architect_3',
        name: 'Hoàng Khánh Linh [Mẫu ngoại tuyến]',
        className: '11A1',
        school: 'THPT Nguyễn Du',
        isSample: true,
        drillsCleared: 4,
        qualifyingAttempts: 4,
        currentAccuracyStreak: 9,
        bestAccuracyStreak: 15,
        updatedAt: baseTs + 3000,
        exams: {
          tpl_thpt_2025: { examKey: 'tpl_thpt_2025', examName: 'Đề thi thử 90 phút (chuẩn 2025)', qualifying: true, gradableCount: 22, initialCorrectCount: 18, recoveredCount: 4, examPerfectionRate: 100, isPerfected: true, bestScore10: 8.6, fastestDurationSec: 3400, weaknessIds: [] },
          nd_midterm_1: { examKey: 'nd_midterm_1', examName: 'Đề cương Giữa kì 1 – THPT Nguyễn Du', qualifying: true, gradableCount: 20, initialCorrectCount: 17, recoveredCount: 3, examPerfectionRate: 100, isPerfected: true, bestScore10: 8.8, fastestDurationSec: 2790, weaknessIds: [] },
          tpl_g12_hamso: { examKey: 'tpl_g12_hamso', examName: 'Chuyên đề Hàm số & Đạo hàm', qualifying: true, gradableCount: 15, initialCorrectCount: 12, recoveredCount: 0, examPerfectionRate: 80, isPerfected: false, bestScore10: 8.0, fastestDurationSec: 1700, weaknessIds: ['w_pending'] }
        },
        weaknesses: {
          w_pending: { weaknessId: 'w_pending', status: 'pending', missedQuestionCount: 3, correctProgress: 5 }
        }
      },
      {
        uid: 'sample_explorer_4',
        name: 'Phạm Gia Huy [Mẫu ngoại tuyến]',
        className: '10A3',
        school: 'THPT Chuyên Lê Hồng Phong',
        isSample: true,
        drillsCleared: 2,
        qualifyingAttempts: 3,
        currentAccuracyStreak: 6,
        bestAccuracyStreak: 11,
        updatedAt: baseTs + 4000,
        exams: {
          tpl_thpt_2025: { examKey: 'tpl_thpt_2025', examName: 'Đề thi thử 90 phút (chuẩn 2025)', qualifying: true, gradableCount: 22, initialCorrectCount: 19, recoveredCount: 3, examPerfectionRate: 100, isPerfected: true, bestScore10: 8.75, fastestDurationSec: 3550, weaknessIds: [] },
          tpl_g12_hamso: { examKey: 'tpl_g12_hamso', examName: 'Chuyên đề Hàm số & Đạo hàm', qualifying: true, gradableCount: 15, initialCorrectCount: 15, recoveredCount: 0, examPerfectionRate: 100, isPerfected: true, bestScore10: 10, fastestDurationSec: 1850, weaknessIds: [] }
        },
        weaknesses: {}
      }
    ];
  }

  function createLocalAndCloudProgressAdapter(win) {
    function localKey(uid) { return LS_PROGRESS_PREFIX + String(uid || 'local_learner'); }

    function readLocal(uid) {
      try {
        return safeJsonParse(win.localStorage.getItem(localKey(uid)), null);
      } catch (_) {
        return null;
      }
    }

    function writeLocal(uid, record) {
      try {
        win.localStorage.setItem(localKey(uid), JSON.stringify(record));
      } catch (_) {}
      return record;
    }

    function listLocalRecords() {
      var out = [];
      try {
        for (var i = 0; i < win.localStorage.length; i++) {
          var k = win.localStorage.key(i);
          if (k && k.indexOf(LS_PROGRESS_PREFIX) === 0) {
            var r = safeJsonParse(win.localStorage.getItem(k), null);
            if (r && r.uid) out.push(r);
          }
        }
      } catch (_) {}
      return out;
    }

    function cloudAvailable() {
      return !!(win && win.MTCloud && win.MTCloud.firebaseReady && win.MTCloud.firebaseReady() && win.App && win.App.state && win.App.state.user && win.App.state.user.uid);
    }

    return {
      kind: 'hybrid_local_cloud',
      async getLearnerRecord(uid) {
        var loc = readLocal(uid);
        if (!cloudAvailable()) return loc;
        try {
          var A = await win.MTCloud.init().then(function () { return win.MTCloud.fsApi(); });
          if (!A || A.uid !== uid) return loc;
          var snap = await A.F.getDoc(A.F.doc(A.db, 'eco', uid, 'study', 'perfection'));
          if (snap.exists()) {
            var cloudData = snap.data();
            if (!loc || (cloudData.updatedAt || 0) >= (loc.updatedAt || 0)) {
              writeLocal(uid, cloudData);
              return cloudData;
            }
          }
        } catch (_) {}
        return loc;
      },
      async saveLearnerRecord(uid, record) {
        writeLocal(uid, record);
        if (cloudAvailable()) {
          try {
            var A = await win.MTCloud.init().then(function () { return win.MTCloud.fsApi(); });
            if (A && A.uid === uid) {
              await A.F.setDoc(A.F.doc(A.db, 'eco', uid, 'study', 'perfection'), record);
            }
          } catch (_) {}
        }
        return record;
      },
      async listAllLearnerRecords() {
        var locals = listLocalRecords();
        var byId = {};
        locals.forEach(function (r) { byId[r.uid] = r; });

        // Include clearly labeled offline benchmark profiles when no live cloud roster exists
        if (!cloudAvailable()) {
          buildOfflineSampleRecords().forEach(function (s) {
            if (!byId[s.uid]) byId[s.uid] = s;
          });
        } else {
          try {
            var A = await win.MTCloud.init().then(function () { return win.MTCloud.fsApi(); });
            var qSnap = await A.F.getDocs(A.F.query(A.F.collection(A.db, 'studyPublic'), A.F.limit(150)));
            qSnap.docs.forEach(function (d) {
              var data = d.data();
              if (data && data.uid && !byId[data.uid]) byId[data.uid] = data;
            });
          } catch (_) {
            buildOfflineSampleRecords().forEach(function (s) {
              if (!byId[s.uid]) byId[s.uid] = s;
            });
          }
        }
        return Object.keys(byId).map(function (k) { return byId[k]; });
      }
    };
  }

  function createLocalRealmAdapter(win) {
    function readMaps() {
      var saved = safeJsonParse(win && win.localStorage && win.localStorage.getItem(LS_REALM_MAPS_KEY), []);
      return Array.isArray(saved) ? saved : [];
    }
    function writeMaps(list) {
      try { win.localStorage.setItem(LS_REALM_MAPS_KEY, JSON.stringify(list)); } catch (_) {}
    }
    function readLikes() {
      return safeJsonParse(win && win.localStorage && win.localStorage.getItem(LS_REALM_LIKES_KEY), {});
    }
    function writeLikes(map) {
      try { win.localStorage.setItem(LS_REALM_LIKES_KEY, JSON.stringify(map)); } catch (_) {}
    }
    function readHof() {
      var saved = safeJsonParse(win && win.localStorage && win.localStorage.getItem(LS_REALM_HOF_KEY), null);
      if (Array.isArray(saved) && saved.length) return saved;
      return [
        {
          ownerId: 'sample_legend_1',
          ownerName: 'Vũ Minh Khuê [Mẫu ngoại tuyến]',
          school: 'THPT Nguyễn Du',
          inscription: '100% Hoàn Hảo — Mọi bài toán đều có lời giải khi kiên trì gấp 10 lần!',
          style: 'crystal_obelisk',
          placedAt: 1700000001000
        }
      ];
    }
    function writeHof(list) {
      try { win.localStorage.setItem(LS_REALM_HOF_KEY, JSON.stringify(list)); } catch (_) {}
    }

    return {
      kind: 'local_realm',
      async listPublishedMaps() {
        var custom = readMaps();
        var byId = {};
        Core.SHOWCASE_MAPS.forEach(function (m) { byId[m.mapId] = JSON.parse(JSON.stringify(m)); });
        custom.forEach(function (m) { byId[m.mapId] = m; });
        var likes = readLikes();
        Object.keys(likes).forEach(function (key) {
          var mapId = key.split('::')[0];
          if (byId[mapId] && byId[mapId].isShowcase) {
            byId[mapId].likes = (byId[mapId].likes || 0) + (likes[key] ? 1 : 0);
          }
        });
        return Object.keys(byId).map(function (k) { return byId[k]; });
      },
      async upsertPublishedMap(doc) {
        var list = readMaps().filter(function (m) { return m.mapId !== doc.mapId; });
        list.unshift(doc);
        writeMaps(list.slice(0, 60));
        return doc;
      },
      async toggleLike(uid, mapId) {
        var likes = readLikes();
        var key = mapId + '::' + uid;
        var liked = !likes[key];
        if (liked) likes[key] = 1;
        else delete likes[key];
        writeLikes(likes);

        var custom = readMaps();
        var target = custom.find(function (m) { return m.mapId === mapId; });
        var totalLikes = 0;
        if (target) {
          target.likes = Math.max(0, (Number(target.likes) || 0) + (liked ? 1 : -1));
          totalLikes = target.likes;
          writeMaps(custom);
        } else {
          var sm = Core.SHOWCASE_MAPS.find(function (m) { return m.mapId === mapId; });
          var extra = Object.keys(likes).filter(function (k) { return k.indexOf(mapId + '::') === 0; }).length;
          totalLikes = (sm ? sm.likes : 0) + extra;
        }
        return { liked: liked, likes: totalLikes };
      },
      async hasLiked(uid, mapId) {
        var likes = readLikes();
        return !!likes[mapId + '::' + uid];
      },
      async upsertMonument(doc) {
        var list = readHof().filter(function (m) { return m.ownerId !== doc.ownerId; });
        list.unshift(doc);
        writeHof(list.slice(0, 24));
        return doc;
      },
      async listMonuments() {
        return readHof();
      }
    };
  }

  function createBrowserPlatform(win) {
    var gate = Core.createPrivilegeGate();
    var progressStorage = createLocalAndCloudProgressAdapter(win);
    var realmStorage = createLocalRealmAdapter(win);
    var engine = Core.createPerfectionEngine({ storage: progressStorage, gate: gate });
    var leaderboards = Core.createLeaderboardModule({ storage: progressStorage, gate: gate });
    var realmRepo = Core.createRealmMapRepository({ storage: realmStorage, gate: gate });

    function currentLearner() {
      var u = (win.App && win.App.state && win.App.state.user) || null;
      if (!u) return { uid: 'guest_local', name: 'Khách tự học', className: '', school: '' };
      var pf = u.profile || {};
      return {
        uid: String(u.uid || u.id || u.email || 'local_user'),
        name: String(u.name || 'Học sinh'),
        className: String(pf.className || ''),
        school: String(pf.school || '')
      };
    }

    function getCurriculum() {
      return Curriculum.createBrowserClient(win.App);
    }

    async function getMySnapshot() {
      return engine.getMasterySnapshot(currentLearner());
    }

    async function recordGradedExamResult(resultPayload) {
      if (!resultPayload || !resultPayload.attempt || !resultPayload.exam) return null;
      var a = resultPayload.attempt;
      var e = resultPayload.exam;
      var rows = resultPayload.rows || [];
      var cur = getCurriculum();
      var items = cur.mapGradedRowsToArchetypeItems(rows, null);
      var durSec = a.submittedAt && a.startedAt ? Math.max(1, Math.round((a.submittedAt - a.startedAt) / 1000)) : 300;
      var examKey = 'exam_' + String(e.templateCode || e.name || e.id).toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 48);

      var transition = await engine.recordExamAttempt(currentLearner(), {
        attemptId: String(a.id),
        examId: e.id,
        examKey: examKey,
        examName: e.name,
        score10: a.score10,
        durationSec: durSec,
        isOfficialTemplate: rows.length >= 10,
        flagged: !!a.cheatFlagged,
        items: items
      });

      // Award idempotent Perfect Points via MTEcon when available
      if (transition && transition.qualifying && win.MTEcon && win.MTCloud && win.MTCloud.firebaseReady && win.MTCloud.firebaseReady()) {
        try {
          win.MTEcon.award('exam_first', { key: 'first' }).catch(function () {});
          if (Number(a.score10) >= 5) win.MTEcon.award('exam_pass').catch(function () {});
        } catch (_) {}
      }
      return transition;
    }

    function getInputPreferences() {
      var def = { invertY: false, sensitivity: 1.0, firstPerson: false, reducedMotion: false, muted: false };
      try {
        var saved = safeJsonParse(win.localStorage.getItem(LS_INPUT_PREFS_KEY), null);
        if (saved && typeof saved === 'object') {
          return {
            invertY: !!saved.invertY,
            sensitivity: Math.max(0.3, Math.min(2.5, Number(saved.sensitivity) || 1.0)),
            firstPerson: !!saved.firstPerson,
            reducedMotion: !!saved.reducedMotion,
            muted: !!saved.muted
          };
        }
      } catch (_) {}
      return def;
    }

    function saveInputPreferences(patch) {
      var next = Object.assign({}, getInputPreferences(), patch || {});
      next.invertY = !!next.invertY;
      next.sensitivity = Math.max(0.3, Math.min(2.5, Number(next.sensitivity) || 1.0));
      try { win.localStorage.setItem(LS_INPUT_PREFS_KEY, JSON.stringify(next)); } catch (_) {}
      return next;
    }

    return {
      Core: Core,
      Curriculum: Curriculum,
      gate: gate,
      engine: engine,
      leaderboards: leaderboards,
      realmRepo: realmRepo,
      currentLearner: currentLearner,
      getCurriculum: getCurriculum,
      getMySnapshot: getMySnapshot,
      recordGradedExamResult: recordGradedExamResult,
      getInputPreferences: getInputPreferences,
      saveInputPreferences: saveInputPreferences,
      simulatePerfectionRate: function (pctOrNull) {
        return gate.setSimulationOverride(pctOrNull);
      }
    };
  }

  if (typeof window !== 'undefined') {
    return createBrowserPlatform(window);
  }
  return {
    createBrowserPlatform: createBrowserPlatform,
    createLocalAndCloudProgressAdapter: createLocalAndCloudProgressAdapter,
    createLocalRealmAdapter: createLocalRealmAdapter,
    buildOfflineSampleRecords: buildOfflineSampleRecords
  };
});
