/*
 * MTPersistence & MTPlatform — Unified Bridge connecting `MTStudyCore`, `MTCurriculum`,
 * `MTFirebaseProgress` (`users/{uid}/progress/main` Single Source of Truth), and Live Firebase Leaderboards.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./mt-study-core.js'),
      require('./mt-curriculum.js'),
      require('./firebaseProgressService.js')
    );
  } else {
    root.MTPlatform = factory(root.MTStudyCore, root.MTCurriculum, root.MTFirebaseProgress);
  }
})(typeof self !== 'undefined' ? self : this, function (Core, Curriculum, FBProg) {
  'use strict';

  function createLiveFirebaseProgressAdapter(win, progService) {
    progService = progService || (FBProg ? FBProg.createProgressService({ window: win }) : null);
    function firebaseConfigured() {
      return !!(win && win.MTCloud && win.MTCloud.firebaseReady && win.MTCloud.firebaseReady());
    }

    async function getFsApiIfSignedIn() {
      if (!firebaseConfigured()) return null;
      var isLocalSolo = !!(win && win.document && win.document.body && win.document.body.classList && win.document.body.classList.contains('wd-solo') && win.location && (win.location.hostname === '127.0.0.1' || win.location.hostname === 'localhost'));
      if (isLocalSolo) return null;
      try {
        await win.MTCloud.init();
        if (!win.MTCloud.state.user && win.MTCloud.ensureAnonymousOrCurrentUser) {
          await win.MTCloud.ensureAnonymousOrCurrentUser();
        }
        if (!win.MTCloud.state || !win.MTCloud.state.user) return null;
        return await win.MTCloud.fsApi();
      } catch (_) {
        return null;
      }
    }

    return {
      kind: 'firebase_unified',
      getFsApiIfSignedIn: getFsApiIfSignedIn,

      async getLearnerRecord(uid) {
        if (progService) {
          var doc = await progService.ensureLoaded(uid);
          var rec = FBProg.progressToLearnerRecord(doc);

          // Also merge higher external `ecoPublic` PR if present on Firebase
          var A = await getFsApiIfSignedIn();
          if (A && A.uid === doc.uid) {
            try {
              var ecoSnap = await A.F.getDoc(A.F.doc(A.db, 'ecoPublic', A.uid)).catch(function () { return null; });
              if (ecoSnap && ecoSnap.exists()) {
                var ep = ecoSnap.data();
                rec.externalPr = Math.max(Number(rec.externalPr) || 0, Number(ep.pr) || 0);
                rec.accountPerfectionRate = Math.max(Number(rec.accountPerfectionRate) || 0, Number(ep.pr) || 0);
                rec.qualifyingAttempts = Math.max(Number(rec.qualifyingAttempts) || 0, Number(ep.attempts) || 0);
                rec.drillsCleared = Math.max(Number(rec.drillsCleared) || 0, Number(ep.mastered) || 0);
                if (ep.name && !ep.hidden) rec.name = ep.name;
                if (ep.className) rec.className = ep.className;
                if (ep.school) rec.school = ep.school;
              }
            } catch (_) {}
          }
          return rec;
        }
        return { uid: uid, exams: {}, weaknesses: {} };
      },

      async saveLearnerRecord(uid, record) {
        if (progService) {
          await progService.updateAndSyncImmediate(function (doc) {
            FBProg.applyLearnerRecordToProgress(doc, record);
          }, { syncLeaderboard: true });
        }
        return record;
      },

      async listAllLearnerRecords() {
        var A = await getFsApiIfSignedIn();
        if (!A) {
          if (progService && progService.getCached()) {
            return [FBProg.progressToLearnerRecord(progService.getCached())];
          }
          return [];
        }

        // Fetch directly from ruled live Firebase collections in parallel (ZERO fake sample rows!)
        var snaps = await Promise.all([
          A.F.getDocs(A.F.query(A.F.collection(A.db, 'ecoPublic'), A.F.limit(400))).catch(function () { return null; }),
          A.F.getDocs(A.F.query(A.F.collection(A.db, 'studyPublic'), A.F.limit(400))).catch(function () { return null; }),
          A.F.getDocs(A.F.query(A.F.collection(A.db, 'examScores'), A.F.limit(600))).catch(function () { return null; })
        ]);

        var ecoPublicDocs = snaps[0] ? snaps[0].docs.map(function (d) { return Object.assign({ uid: d.id }, d.data()); }) : [];
        var studyPublicDocs = snaps[1] ? snaps[1].docs.map(function (d) { return Object.assign({ uid: d.id }, d.data()); }) : [];
        var examScoreDocs = snaps[2] ? snaps[2].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }) : [];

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
          publicUserDocs: []
        });

        // Merge current session's latest `users/{uid}/progress/main` record so immediate updates reflect instantly
        if (progService && progService.getCached()) {
          var myRec = FBProg.progressToLearnerRecord(progService.getCached());
          if (myRec && myRec.uid === A.uid && (myRec.qualifyingAttempts > 0 || myRec.accountPerfectionRate > 0)) {
            var idx = merged.findIndex(function (x) { return x.uid === A.uid; });
            if (idx >= 0) {
              var m = merged[idx];
              m.accountPerfectionRate = Math.max(m.accountPerfectionRate || 0, myRec.accountPerfectionRate || 0);
              m.externalPr = Math.max(m.externalPr || 0, myRec.accountPerfectionRate || 0);
              m.perfectionScore = Math.max(m.perfectionScore || 0, myRec.perfectionScore || 0);
              m.drillsCleared = Math.max(m.drillsCleared || 0, myRec.drillsCleared || 0);
              m.qualifyingAttempts = Math.max(m.qualifyingAttempts || 0, myRec.qualifyingAttempts || 0);
              Object.assign(m.exams, myRec.exams || {});
            } else {
              merged.push(myRec);
            }
          }
        }
        return merged;
      }
    };
  }

  function createLiveFirebaseRealmAdapter(getFsApiIfSignedIn) {
    // Ephemeral in-memory cache mirrored straight to/from Firestore `publishedMaps` & `hallOfFame`
    var memMaps = [];
    var memLikes = {};
    var memHof = [];

    return {
      kind: 'firebase_realm',
      async listPublishedMaps() {
        var byId = {};
        Core.SHOWCASE_MAPS.forEach(function (m) { byId[m.mapId] = JSON.parse(JSON.stringify(m)); });
        memMaps.forEach(function (m) { byId[m.mapId] = m; });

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
        memMaps = [doc].concat(memMaps.filter(function (m) { return m.mapId !== doc.mapId; })).slice(0, 60);
        var A = await getFsApiIfSignedIn();
        if (A) {
          try { await A.F.setDoc(A.F.doc(A.db, 'publishedMaps', doc.mapId), doc); } catch (_) {}
        }
        return doc;
      },

      async toggleLike(uid, mapId) {
        var key = mapId + '::' + uid;
        var liked = !memLikes[key];
        if (liked) memLikes[key] = 1;
        else delete memLikes[key];

        var target = memMaps.find(function (m) { return m.mapId === mapId; });
        var totalLikes = 0;
        if (target) {
          target.likes = Math.max(0, (Number(target.likes) || 0) + (liked ? 1 : -1));
          totalLikes = target.likes;
        } else {
          var sm = Core.SHOWCASE_MAPS.find(function (m) { return m.mapId === mapId; });
          var extra = Object.keys(memLikes).filter(function (k) { return k.indexOf(mapId + '::') === 0; }).length;
          totalLikes = (sm ? sm.likes : 0) + extra;
        }

        var A = await getFsApiIfSignedIn();
        if (A) {
          try {
            var lref = A.F.doc(A.db, 'publishedMaps', mapId, 'likes', uid);
            if (liked) await A.F.setDoc(lref, { uid: uid, at: Date.now() });
            else await A.F.deleteDoc(lref);
          } catch (_) {}
        }
        return { liked: liked, likes: totalLikes };
      },

      async hasLiked(uid, mapId) {
        return !!memLikes[mapId + '::' + uid];
      },

      async upsertMonument(doc) {
        memHof = [doc].concat(memHof.filter(function (m) { return m.ownerId !== doc.ownerId; })).slice(0, 24);
        var A = await getFsApiIfSignedIn();
        if (A) {
          try { await A.F.setDoc(A.F.doc(A.db, 'hallOfFame', doc.ownerId), doc); } catch (_) {}
        }
        return doc;
      },

      async listMonuments() {
        var byOwner = {};
        memHof.forEach(function (m) { byOwner[m.ownerId] = m; });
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
    var gate = Core.createPrivilegeGate();
    var progService = (FBProg && FBProg.service) || (FBProg ? FBProg.createProgressService({ window: win }) : null);
    var progressStorage = createLiveFirebaseProgressAdapter(win, progService);
    var realmStorage = createLiveFirebaseRealmAdapter(progressStorage.getFsApiIfSignedIn);
    var engine = Core.createPerfectionEngine({ storage: progressStorage, gate: gate });
    var leaderboards = Core.createLeaderboardModule({ storage: progressStorage, gate: gate });
    var realmRepo = Core.createRealmMapRepository({ storage: realmStorage, gate: gate });

    function currentLearner() {
      var u = (win.App && win.App.state && win.App.state.user) || (win.MTCloud && win.MTCloud.state && win.MTCloud.state.user) || null;
      var cachedUid = progService && progService.getUid();
      if (!u) {
        return {
          uid: cachedUid || 'guest_local',
          name: 'Khách Khám Phá',
          className: '',
          school: '',
          signedIn: false,
          isAnonymous: true
        };
      }
      var pf = u.profile || {};
      return {
        uid: String(u.uid || u.id || cachedUid || 'local_user'),
        name: String(u.name || u.displayName || (u.isAnonymous ? 'Khách Khám Phá' : (u.email || '').split('@')[0]) || 'Học sinh'),
        className: String(pf.className || ''),
        school: String(pf.school || ''),
        avatarUrl: String(u.avatarUrl || pf.avatarUrl || ''),
        signedIn: true,
        isAnonymous: !!u.isAnonymous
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
      if (win.MTEcon && win.MTEcon.ensure && isFirebaseSignedIn() && !learner.isAnonymous) {
        try { await win.MTEcon.ensure(); } catch (_) {}
      }
      return engine.getMasterySnapshot(learner);
    }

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

    async function loadCampaignProgress() {
      if (!progService) return null;
      var doc = await progService.ensureLoaded(currentLearner().uid, currentLearner().name);
      return FBProg.progressToCampaignState(doc);
    }

    async function saveCampaignProgress(campaignState, opts) {
      if (!progService) return campaignState;
      var immediate = !!(opts && opts.immediate);
      if (immediate) {
        await progService.updateAndSyncImmediate(function (doc) {
          FBProg.applyCampaignStateToProgress(doc, campaignState);
        }, { syncLeaderboard: false });
      } else {
        await progService.updateDebounced(function (doc) {
          FBProg.applyCampaignStateToProgress(doc, campaignState);
        });
      }
      return campaignState;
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

      // Immediate Firebase sync via `saveLearnerRecord`!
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
        if (changed) await saveCampaignProgress(camp, { immediate: true });
      }

      if (transition && transition.qualifying && win.MTEcon && isFirebaseSignedIn() && !currentLearner().isAnonymous) {
        try {
          win.MTEcon.award('exam_first', { key: 'first' }).catch(function () {});
          if (Number(a.score10) >= 5) win.MTEcon.award('exam_pass').catch(function () {});
        } catch (_) {}
      }
      return transition;
    }

    function getInputPreferences() {
      var osReduced = !!(win && win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
      var isMob = FBProg ? FBProg.detectDeviceType(win) === 'mobile' : false;
      var cached = progService && progService.getCached();
      if (cached && cached.playerState && cached.playerState.settings) {
        return Object.assign({}, cached.playerState.settings);
      }
      return {
        touchMode: 'auto',
        autoJump: isMob,
        sensitivity: 1.0,
        touchSensitivity: 1.0,
        invertY: false,
        firstPerson: true,
        reducedMotion: osReduced,
        muted: false,
        graphicsPreset: isMob ? 'medium' : 'high',
        renderDistanceChunks: isMob ? 4 : 6
      };
    }

    function saveInputPreferences(patch) {
      var next = Object.assign({}, getInputPreferences(), patch || {});
      if (progService) {
        progService.updateDebounced(function (doc) {
          Object.assign(doc.playerState.settings, next);
        }, 1200);
      }
      return next;
    }

    return {
      Core: Core,
      Curriculum: Curriculum,
      FBProg: FBProg,
      progressService: progService,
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
