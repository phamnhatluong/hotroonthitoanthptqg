/*
 * MTPersistence & MTPlatform — Direct Live Firebase Firestore Integration (`mathtutor-bb425`)
 * with Graceful Local Cache Fallback (ZERO fake/dummy leaderboard rows).
 *
 * Syncs:
 * 1. Live Leaderboards directly from Firebase collections (`ecoPublic`, `studyPublic`, `examScores`, `publicUsers`)
 *    plus real-time `onSnapshot` subscriptions.
 * 2. Live Perfection Rate ("điểm hoàn hảo" / "tỷ lệ hoàn hảo") & 20% Additive Privileges.
 * 3. Voxel 4-Chapter Campaign State (`unlockedChapters`, `masteredTopics`, `shatteredCrystals`, `dragonDefeated`,
 *    `hasDragonEgg`, and per-dimension block deltas) to Firebase `eco/{uid}/story/progress` & `worlds/{uid}`.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mt-study-core.js'), require('./mt-curriculum.js'));
  else root.MTPlatform = factory(root.MTStudyCore, root.MTCurriculum);
})(typeof self !== 'undefined' ? self : this, function (Core, Curriculum) {
  'use strict';

  var LS_PROGRESS_PREFIX = 'mt_stu_progress_v2:';
  var LS_CAMPAIGN_PREFIX = 'mt_mc_campaign_v2:';
  var LS_REALM_MAPS_KEY = 'mt_stu_published_maps_v2';
  var LS_REALM_LIKES_KEY = 'mt_stu_map_likes_v2';
  var LS_REALM_HOF_KEY = 'mt_stu_hof_monuments_v2';
  var LS_INPUT_PREFS_KEY = 'mt_world_input_prefs_v2';

  function safeJsonParse(raw, fallback) {
    try { return raw ? JSON.parse(raw) : fallback; } catch (_) { return fallback; }
  }

  function createLiveFirebaseProgressAdapter(win) {
    function localKey(uid) { return LS_PROGRESS_PREFIX + String(uid || 'local_learner'); }

    function readLocal(uid) {
      try { return safeJsonParse(win.localStorage.getItem(localKey(uid)), null); } catch (_) { return null; }
    }

    function writeLocal(uid, record) {
      try { win.localStorage.setItem(localKey(uid), JSON.stringify(record)); } catch (_) {}
      return record;
    }

    function listRealLocalRecords() {
      var out = [];
      try {
        for (var i = 0; i < win.localStorage.length; i++) {
          var k = win.localStorage.key(i);
          if (k && k.indexOf(LS_PROGRESS_PREFIX) === 0) {
            var r = safeJsonParse(win.localStorage.getItem(k), null);
            if (r && r.uid && !r.isSample && r.uid.indexOf('sample_') !== 0) out.push(r);
          }
        }
      } catch (_) {}
      return out;
    }

    function firebaseConfigured() {
      return !!(win && win.MTCloud && win.MTCloud.firebaseReady && win.MTCloud.firebaseReady());
    }

    async function getFsApiIfSignedIn() {
      if (!firebaseConfigured()) return null;
      try {
        await win.MTCloud.init();
        if (!win.MTCloud.state || !win.MTCloud.state.user) return null;
        return await win.MTCloud.fsApi();
      } catch (_) {
        return null;
      }
    }

    return {
      kind: 'firebase_live',
      getFsApiIfSignedIn: getFsApiIfSignedIn,
      async getLearnerRecord(uid) {
        var loc = readLocal(uid);
        var A = await getFsApiIfSignedIn();
        if (!A || A.uid !== uid) return loc;

        try {
          var results = await Promise.all([
            A.F.getDoc(A.F.doc(A.db, 'ecoPublic', uid)).catch(function () { return null; }),
            A.F.getDoc(A.F.doc(A.db, 'studyPublic', uid)).catch(function () { return null; }),
            A.F.getDoc(A.F.doc(A.db, 'eco', uid, 'study', 'perfection')).catch(function () { return null; })
          ]);
          var ecoPub = results[0] && results[0].exists() ? results[0].data() : null;
          var studyPub = results[1] && results[1].exists() ? results[1].data() : null;
          var studyPriv = results[2] && results[2].exists() ? results[2].data() : null;

          var base = studyPriv && (!loc || (studyPriv.updatedAt || 0) >= (loc.updatedAt || 0))
            ? studyPriv
            : (loc || { uid: uid, exams: {}, weaknesses: {} });

          if (ecoPub) {
            base.externalPr = Math.max(Number(base.externalPr) || 0, Number(ecoPub.pr) || 0);
            base.accountPerfectionRate = Math.max(Number(base.accountPerfectionRate) || 0, Number(ecoPub.pr) || 0);
            base.qualifyingAttempts = Math.max(Number(base.qualifyingAttempts) || 0, Number(ecoPub.attempts) || 0);
            base.drillsCleared = Math.max(Number(base.drillsCleared) || 0, Number(ecoPub.mastered) || 0);
            if (ecoPub.name) base.name = ecoPub.name;
            if (ecoPub.className) base.className = ecoPub.className;
            if (ecoPub.school) base.school = ecoPub.school;
          }
          if (studyPub) {
            base.accountPerfectionRate = Math.max(Number(base.accountPerfectionRate) || 0, Number(studyPub.accountPerfectionRate) || 0);
            base.perfectionScore = Math.max(Number(base.perfectionScore) || 0, Number(studyPub.perfectionScore) || 0);
          }
          writeLocal(uid, base);
          return base;
        } catch (_) {
          return loc;
        }
      },

      async saveLearnerRecord(uid, record) {
        writeLocal(uid, record);
        var A = await getFsApiIfSignedIn();
        if (!A || A.uid !== uid) return record;

        // 1. Sync to studyPublic/{uid} + eco/{uid}/study/perfection (gracefully handled if custom rules pending publish)
        var pubDoc = {
          uid: uid,
          hidden: false,
          name: String(record.name || 'Học sinh').slice(0, 80),
          className: String(record.className || '').slice(0, 40),
          school: String(record.school || '').slice(0, 100),
          avatarUrl: String(record.avatarUrl || '').slice(0, 500),
          accountPerfectionRate: Number(record.accountPerfectionRate) || 0,
          perfectionScore: Math.round(Number(record.perfectionScore) || 0),
          qualifyingAttempts: Math.round(Number(record.qualifyingAttempts) || 0),
          drillsCleared: Math.round(Number(record.drillsCleared) || 0),
          bestAccuracyStreak: Math.round(Number(record.bestAccuracyStreak) || 0),
          tier: Math.round(Number(record.tier) || 0),
          exams: record.exams || {},
          updatedAt: Date.now()
        };
        try { await A.F.setDoc(A.F.doc(A.db, 'eco', uid, 'study', 'perfection'), record); } catch (_) {}
        try { await A.F.setDoc(A.F.doc(A.db, 'studyPublic', uid), pubDoc); } catch (_) {}

        // 2. Also trigger MTEcon.publish() so already-deployed `ecoPublic/{uid}` stays live in sync!
        if (win.MTEcon && win.MTEcon.publish) {
          try { await win.MTEcon.publish(); } catch (_) {}
        }
        return record;
      },

      async listAllLearnerRecords() {
        var A = await getFsApiIfSignedIn();
        if (!A) {
          // Not signed into Firebase yet -> return only real local user record (ZERO fake sample rows!)
          return listRealLocalRecords();
        }

        // Fetch directly from ruled live Firebase collections in parallel!
        var snaps = await Promise.all([
          A.F.getDocs(A.F.query(A.F.collection(A.db, 'ecoPublic'), A.F.limit(400))).catch(function () { return null; }),
          A.F.getDocs(A.F.query(A.F.collection(A.db, 'studyPublic'), A.F.limit(400))).catch(function () { return null; }),
          A.F.getDocs(A.F.query(A.F.collection(A.db, 'examScores'), A.F.limit(600))).catch(function () { return null; })
        ]);

        var ecoPublicDocs = snaps[0] ? snaps[0].docs.map(function (d) { return Object.assign({ uid: d.id }, d.data()); }) : [];
        var studyPublicDocs = snaps[1] ? snaps[1].docs.map(function (d) { return Object.assign({ uid: d.id }, d.data()); }) : [];
        var examScoreDocs = snaps[2] ? snaps[2].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }) : [];
        var publicUserDocs = [];

        // If non-admin couldn't list all examScores, still fetch signed-in user's own examScores via uid filter!
        if (!snaps[2] && A.uid) {
          try {
            var myScores = await A.F.getDocs(A.F.query(A.F.collection(A.db, 'examScores'), A.F.where('uid', '==', A.uid), A.F.limit(100)));
            examScoreDocs = myScores.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
          } catch (_) {}
        }

        var merged = Core.mergeFirebaseLeaderboardDocs({
          ecoPublicDocs: ecoPublicDocs,
          studyPublicDocs: studyPublicDocs,
          examScoreDocs: examScoreDocs,
          publicUserDocs: publicUserDocs
        });

        // Merge signed-in user's latest local progress if newer
        var myLocal = readLocal(A.uid);
        if (myLocal && myLocal.uid === A.uid) {
          var existingIdx = merged.findIndex(function (x) { return x.uid === A.uid; });
          if (existingIdx >= 0) {
            var m = merged[existingIdx];
            if ((myLocal.accountPerfectionRate || 0) > (m.accountPerfectionRate || 0)) {
              m.accountPerfectionRate = myLocal.accountPerfectionRate;
              m.externalPr = Math.max(m.externalPr || 0, myLocal.accountPerfectionRate);
            }
            m.perfectionScore = Math.max(m.perfectionScore || 0, myLocal.perfectionScore || 0);
            m.drillsCleared = Math.max(m.drillsCleared || 0, myLocal.drillsCleared || 0);
            m.qualifyingAttempts = Math.max(m.qualifyingAttempts || 0, myLocal.qualifyingAttempts || 0);
            Object.keys(myLocal.exams || {}).forEach(function (ek) {
              if (!m.exams[ek] || (myLocal.exams[ek].examPerfectionRate || 0) >= (m.exams[ek].examPerfectionRate || 0)) {
                m.exams[ek] = myLocal.exams[ek];
              }
            });
          } else {
            merged.push(myLocal);
          }
        }
        return merged;
      }
    };
  }

  function createLiveFirebaseRealmAdapter(win, getFsApiIfSignedIn) {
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
      var saved = safeJsonParse(win && win.localStorage && win.localStorage.getItem(LS_REALM_HOF_KEY), []);
      return Array.isArray(saved) ? saved : [];
    }
    function writeHof(list) {
      try { win.localStorage.setItem(LS_REALM_HOF_KEY, JSON.stringify(list)); } catch (_) {}
    }

    return {
      kind: 'firebase_realm',
      async listPublishedMaps() {
        var byId = {};
        Core.SHOWCASE_MAPS.forEach(function (m) { byId[m.mapId] = JSON.parse(JSON.stringify(m)); });
        readMaps().forEach(function (m) { byId[m.mapId] = m; });

        var A = await getFsApiIfSignedIn();
        if (A) {
          try {
            var snaps = await Promise.all([
              A.F.getDocs(A.F.query(A.F.collection(A.db, 'publishedMaps'), A.F.limit(60))).catch(function () { return null; }),
              A.F.getDocs(A.F.query(A.F.collection(A.db, 'worlds'), A.F.where('mode', '==', 'public'), A.F.limit(60))).catch(function () { return null; })
            ]);
            if (snaps[0]) {
              snaps[0].docs.forEach(function (d) {
                var data = d.data();
                if (data && data.snapshotCode) byId[d.id] = Object.assign({ mapId: d.id }, data);
              });
            }
            if (snaps[1]) {
              snaps[1].docs.forEach(function (d) {
                var w = d.data();
                if (w && w.uid && !byId['world_' + w.uid]) {
                  byId['world_' + w.uid] = {
                    mapId: 'world_' + w.uid,
                    worldOwnerUid: w.uid,
                    ownerId: w.uid,
                    ownerName: w.ownerName || 'Người chơi Firebase',
                    isShowcase: false,
                    title: w.name || 'Thế giới công khai',
                    desc: w.desc || '',
                    theme: w.theme || 'overworld',
                    seed: 42,
                    likes: Number(w.likes) || 0,
                    snapshotCode: null,
                    updatedAt: w.updatedAt || 0
                  };
                }
              });
            }
          } catch (_) {}
        }
        return Object.keys(byId).map(function (k) { return byId[k]; });
      },

      async upsertPublishedMap(doc) {
        var list = readMaps().filter(function (m) { return m.mapId !== doc.mapId; });
        list.unshift(doc);
        writeMaps(list.slice(0, 60));

        var A = await getFsApiIfSignedIn();
        if (A) {
          try { await A.F.setDoc(A.F.doc(A.db, 'publishedMaps', doc.mapId), doc); } catch (_) {}
        }
        return doc;
      },

      async toggleLike(uid, mapId) {
        var likes = readLikes();
        var key = mapId + '::' + uid;
        var liked = !likes[key];
        if (liked) likes[key] = 1;
        else delete likes[key];
        writeLikes(likes);

        var A = await getFsApiIfSignedIn();
        if (A) {
          try {
            var lref = A.F.doc(A.db, 'publishedMaps', mapId, 'likes', uid);
            if (liked) await A.F.setDoc(lref, { uid: uid, at: Date.now() });
            else await A.F.deleteDoc(lref);
          } catch (_) {}
        }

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
        var A = await getFsApiIfSignedIn();
        if (A) {
          try { await A.F.setDoc(A.F.doc(A.db, 'hallOfFame', doc.ownerId), doc); } catch (_) {}
        }
        return doc;
      },

      async listMonuments() {
        var list = readHof();
        var byOwner = {};
        list.forEach(function (m) { byOwner[m.ownerId] = m; });
        var A = await getFsApiIfSignedIn();
        if (A) {
          try {
            var snap = await A.F.getDocs(A.F.query(A.F.collection(A.db, 'hallOfFame'), A.F.limit(30)));
            snap.docs.forEach(function (d) { byOwner[d.id] = Object.assign({ ownerId: d.id }, d.data()); });
          } catch (_) {}
        }
        return Object.keys(byOwner).map(function (k) { return byOwner[k]; });
      }
    };
  }

  function createBrowserPlatform(win) {
    // Purge legacy offline sample keys if any existed from older dev sessions
    try {
      for (var i = win.localStorage.length - 1; i >= 0; i--) {
        var k = win.localStorage.key(i);
        if (k && k.indexOf('mt_stu_progress_v1:') === 0) win.localStorage.removeItem(k);
      }
    } catch (_) {}

    var gate = Core.createPrivilegeGate();
    var progressStorage = createLiveFirebaseProgressAdapter(win);
    var realmStorage = createLiveFirebaseRealmAdapter(win, progressStorage.getFsApiIfSignedIn);
    var engine = Core.createPerfectionEngine({ storage: progressStorage, gate: gate });
    var leaderboards = Core.createLeaderboardModule({ storage: progressStorage, gate: gate });
    var realmRepo = Core.createRealmMapRepository({ storage: realmStorage, gate: gate });

    function currentLearner() {
      var u = (win.App && win.App.state && win.App.state.user) || (win.MTCloud && win.MTCloud.state && win.MTCloud.state.user) || null;
      if (!u) return { uid: 'guest_local', name: 'Nhà Thám Hiểm', className: '', school: '', signedIn: false };
      var pf = u.profile || {};
      return {
        uid: String(u.uid || u.id || u.email || 'local_user'),
        name: String(u.name || u.displayName || (u.email || '').split('@')[0] || 'Học sinh'),
        className: String(pf.className || ''),
        school: String(pf.school || ''),
        avatarUrl: String(u.avatarUrl || pf.avatarUrl || ''),
        signedIn: true
      };
    }

    function isFirebaseSignedIn() {
      return !!(win.MTCloud && win.MTCloud.firebaseReady && win.MTCloud.firebaseReady() && win.MTCloud.state && win.MTCloud.state.user);
    }

    function getCurriculum() {
      return Curriculum.createBrowserClient(win.App);
    }

    async function getMySnapshot() {
      var learner = currentLearner();
      // Also pull live MTEcon state if signed in so `ecoPublic.pr` and `MTPlatform` stay unified!
      if (win.MTEcon && win.MTEcon.ensure && isFirebaseSignedIn()) {
        try { await win.MTEcon.ensure(); } catch (_) {}
      }
      return engine.getMasterySnapshot(learner);
    }

    /**
     * Subscribes to real-time Firebase Firestore changes on `ecoPublic` and `studyPublic`
     * so leaderboards update live without polling or fake data.
     */
    function subscribeLiveLeaderboards(onUpdate) {
      var unsubs = [];
      var active = true;
      progressStorage.getFsApiIfSignedIn().then(function (A) {
        if (!active || !A || !A.F.onSnapshot) return;
        try {
          var q1 = A.F.query(A.F.collection(A.db, 'ecoPublic'), A.F.limit(200));
          unsubs.push(A.F.onSnapshot(q1, function () { if (active) onUpdate(); }, function () {}));
        } catch (_) {}
        try {
          var q2 = A.F.query(A.F.collection(A.db, 'studyPublic'), A.F.limit(200));
          unsubs.push(A.F.onSnapshot(q2, function () { if (active) onUpdate(); }, function () {}));
        } catch (_) {}
      });
      return function () {
        active = false;
        unsubs.forEach(function (u) { try { u(); } catch (_) {} });
      };
    }

    /**
     * Syncs the 4-Chapter Minecraft Story & Dimension Edits to Firebase `eco/{uid}/story/progress` (<= 40 keys,
     * already permitted in deployed firestore.rules!) + localStorage cache.
     */
    async function loadCampaignProgress() {
      var uid = currentLearner().uid;
      var loc = safeJsonParse(win.localStorage && win.localStorage.getItem(LS_CAMPAIGN_PREFIX + uid), null);
      var A = await progressStorage.getFsApiIfSignedIn();
      if (A && A.uid === uid) {
        try {
          var snap = await A.F.getDoc(A.F.doc(A.db, 'eco', uid, 'story', 'progress'));
          if (snap.exists()) {
            var cloud = snap.data();
            if (!loc || (cloud.updatedAt || 0) >= (loc.updatedAt || 0)) {
              try { win.localStorage.setItem(LS_CAMPAIGN_PREFIX + uid, JSON.stringify(cloud)); } catch (_) {}
              return cloud;
            }
          }
        } catch (_) {}
      }
      return loc;
    }

    async function saveCampaignProgress(campaignState) {
      var uid = currentLearner().uid;
      // Keep strictly <= 15 top-level keys so `firestore.rules` (`keys().size() <= 40` on `eco/{uid}/story/progress`) ALWAYS accepts it!
      var doc = {
        v: 2,
        currentDimension: String(campaignState.currentDimension || 'overworld'),
        unlockedChapters: Array.isArray(campaignState.unlockedChapters) ? campaignState.unlockedChapters : [1],
        masteredTopics: Array.isArray(campaignState.masteredTopics) ? campaignState.masteredTopics : [],
        shatteredCrystals: Array.isArray(campaignState.shatteredCrystals) ? campaignState.shatteredCrystals : [],
        clearedGradeExams: Array.isArray(campaignState.clearedGradeExams) ? campaignState.clearedGradeExams : [],
        dragonDefeated: !!campaignState.dragonDefeated,
        hasDragonEgg: !!campaignState.hasDragonEgg,
        epilogueSeen: !!campaignState.epilogueSeen,
        dimensionDeltasJson: String(campaignState.dimensionDeltasJson || '{}').slice(0, 350000),
        updatedAt: Date.now()
      };
      try { win.localStorage.setItem(LS_CAMPAIGN_PREFIX + uid, JSON.stringify(doc)); } catch (_) {}
      var A = await progressStorage.getFsApiIfSignedIn();
      if (A && A.uid === uid) {
        try { await A.F.setDoc(A.F.doc(A.db, 'eco', uid, 'story', 'progress'), doc); } catch (_) {}
      }
      return doc;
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
        isOfficialTemplate: rows.length >= 8,
        flagged: !!a.cheatFlagged,
        items: items
      });

      // Automatically unlock next Minecraft Story Chapter if this exam is a Grade 9/10/11 or THPTQG gate exam!
      var ename = String(e.name || '').toLowerCase();
      var passedGate = Number(a.score10) >= 5.0;
      if (passedGate && win.MTWorldData) {
        var camp = (await loadCampaignProgress()) || win.MTWorldData.createInitialCampaignState();
        var changed = false;
        if (/lớp\s*9/.test(ename)) { camp = win.MTWorldData.recordChapterExamCleared(camp, 9); changed = true; }
        if (/lớp\s*10/.test(ename)) { camp = win.MTWorldData.recordChapterExamCleared(camp, 10); changed = true; }
        if (/lớp\s*11/.test(ename)) { camp = win.MTWorldData.recordChapterExamCleared(camp, 11); changed = true; }
        if (/thpt\s*qg|thptqg|tốt nghiệp|90 phút/.test(ename)) {
          var g12Topics = Curriculum.getTopicsForGrade(12);
          if (win.MTWorldData.isDragonVulnerable(camp, g12Topics)) {
            camp = win.MTWorldData.recordDragonDefeated(camp);
            changed = true;
          }
        }
        if (changed) await saveCampaignProgress(camp);
      }

      if (transition && transition.qualifying && win.MTEcon && isFirebaseSignedIn()) {
        try {
          win.MTEcon.award('exam_first', { key: 'first' }).catch(function () {});
          if (Number(a.score10) >= 5) win.MTEcon.award('exam_pass').catch(function () {});
        } catch (_) {}
      }
      return transition;
    }

    function getInputPreferences() {
      var osReduced = !!(win && win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
      var def = { invertY: false, sensitivity: 1.0, firstPerson: true, reducedMotion: osReduced, muted: false };
      try {
        var saved = safeJsonParse(win.localStorage.getItem(LS_INPUT_PREFS_KEY), null);
        if (saved && typeof saved === 'object') {
          return {
            invertY: !!saved.invertY,
            sensitivity: Math.max(0.3, Math.min(2.5, Number(saved.sensitivity) || 1.0)),
            firstPerson: saved.firstPerson !== undefined ? !!saved.firstPerson : true,
            reducedMotion: saved.reducedMotion !== undefined ? !!saved.reducedMotion : osReduced,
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
      isFirebaseSignedIn: isFirebaseSignedIn,
      getCurriculum: getCurriculum,
      getMySnapshot: getMySnapshot,
      subscribeLiveLeaderboards: subscribeLiveLeaderboards,
      loadCampaignProgress: loadCampaignProgress,
      saveCampaignProgress: saveCampaignProgress,
      recordGradedExamResult: recordGradedExamResult,
      getInputPreferences: getInputPreferences,
      saveInputPreferences: saveInputPreferences,
      simulatePerfectionRate: function (pctOrNull) {
        return gate.setSimulationOverride(pctOrNull);
      }
    };
  }

  if (typeof window !== 'undefined') return createBrowserPlatform(window);
  return {
    createBrowserPlatform: createBrowserPlatform,
    createLiveFirebaseProgressAdapter: createLiveFirebaseProgressAdapter,
    createLiveFirebaseRealmAdapter: createLiveFirebaseRealmAdapter
  };
});
