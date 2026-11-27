/*
 * MTPersistence & MTPlatform — Unified Bridge connecting `MTStudyCore`, `MTCurriculum`,
 * `MTFirebaseProgress` (`users/{uid}/progress/main` Single Source of Truth), and Live Firebase Leaderboards.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./mt-study-core.js'),
      require('./mt-curriculum.js'),
      require('./firebaseProgressService.js'),
      require('./mt-custom-materials.js')
    );
  } else {
    root.MTPlatform = factory(root.MTStudyCore, root.MTCurriculum, root.MTFirebaseProgress, root.MTCustomMaterials);
  }
})(typeof self !== 'undefined' ? self : this, function (Core, Curriculum, FBProg, CustomMaterials) {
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

  // =========================================================================
  // Normalized Firestore + Offline Cache Repository for User-Uploaded Materials
  // Collections: `user_outlines/{id}`, `user_exams/{id}`, `exam_attempts/{id}`
  // (+ `/chunks/{idx}` subcollection when > `maxChunkBytes`)
  // =========================================================================
  function createFirestoreCloudMaterialsStore(getFsApiIfSignedIn) {
    return {
      async isOnlineSignedIn() {
        var A = await getFsApiIfSignedIn();
        return A ? { uid: A.uid } : null;
      },
      async writeChunkedDoc(colName, docId, packed) {
        var A = await getFsApiIfSignedIn();
        if (!A) return false;
        await A.F.setDoc(A.F.doc(A.db, colName, docId), packed.mainDoc);
        var chunks = packed.chunks || [];
        for (var i = 0; i < chunks.length; i++) {
          var ch = chunks[i];
          await A.F.setDoc(A.F.doc(A.db, colName, docId, 'chunks', String(ch.idx)), {
            idx: ch.idx,
            items: ch.items,
            ownerId: packed.mainDoc.ownerId,
            updatedAt: packed.mainDoc.updatedAt || Date.now()
          });
        }
        return true;
      },
      async readChunkedDoc(colName, docId) {
        var A = await getFsApiIfSignedIn();
        if (!A) return null;
        var snap = await A.F.getDoc(A.F.doc(A.db, colName, docId));
        if (!snap || !snap.exists()) return null;
        var mainDoc = Object.assign({ id: snap.id }, snap.data());
        var chunks = [];
        if (Number(mainDoc.chunkCount) > 0) {
          var cSnap = await A.F.getDocs(A.F.collection(A.db, colName, docId, 'chunks'));
          chunks = cSnap.docs.map(function (d) { return d.data(); });
        }
        return CustomMaterials.unpackFromFirestore(mainDoc, chunks);
      },
      async queryCollection(colName, field, op, val, maxRows) {
        var A = await getFsApiIfSignedIn();
        if (!A) return [];
        var q = A.F.query(A.F.collection(A.db, colName), A.F.where(field, op, val), A.F.limit(maxRows || 60));
        var snap = await A.F.getDocs(q);
        var results = [];
        for (var i = 0; i < snap.docs.length; i++) {
          var d = snap.docs[i];
          var mainDoc = Object.assign({ id: d.id }, d.data());
          var chunks = [];
          if (Number(mainDoc.chunkCount) > 0) {
            try {
              var cSnap = await A.F.getDocs(A.F.collection(A.db, colName, d.id, 'chunks'));
              chunks = cSnap.docs.map(function (cd) { return cd.data(); });
            } catch (_) {}
          }
          results.push(CustomMaterials.unpackFromFirestore(mainDoc, chunks));
        }
        return results;
      },
      async deleteChunkedDoc(colName, docId, chunkCount) {
        var A = await getFsApiIfSignedIn();
        if (!A) return false;
        var n = Math.max(0, Number(chunkCount) || 0);
        for (var i = 0; i < n; i++) {
          try { await A.F.deleteDoc(A.F.doc(A.db, colName, docId, 'chunks', String(i))); } catch (_) {}
        }
        await A.F.deleteDoc(A.F.doc(A.db, colName, docId));
        return true;
      },
      async writeAttempt(attemptId, payload) {
        var A = await getFsApiIfSignedIn();
        if (!A) return false;
        await A.F.setDoc(A.F.doc(A.db, 'exam_attempts', attemptId), payload);
        return true;
      },
      async listUserAttempts(uid, examId) {
        var A = await getFsApiIfSignedIn();
        if (!A) return [];
        var q = A.F.query(A.F.collection(A.db, 'exam_attempts'), A.F.where('uid', '==', uid), A.F.limit(120));
        var snap = await A.F.getDocs(q);
        var rows = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
        if (examId) rows = rows.filter(function (r) { return String(r.examId) === String(examId); });
        return rows.sort(function (a, b) { return (b.submittedAt || b.createdAt || 0) - (a.submittedAt || a.createdAt || 0); });
      },
      async readExamSolver(examId, solverUid) {
        var A = await getFsApiIfSignedIn();
        if (!A) return null;
        var snap = await A.F.getDoc(A.F.doc(A.db, 'user_exams', examId, 'solvers', solverUid));
        return snap && snap.exists() ? Object.assign({ uid: snap.id }, snap.data()) : null;
      },
      async writeExamSolver(examId, solverUid, payload) {
        var A = await getFsApiIfSignedIn();
        if (!A) return false;
        await A.F.setDoc(A.F.doc(A.db, 'user_exams', examId, 'solvers', solverUid), payload);
        return true;
      },
      async listExamSolvers(examId, maxRows) {
        var A = await getFsApiIfSignedIn();
        if (!A) return [];
        var q = A.F.query(A.F.collection(A.db, 'user_exams', examId, 'solvers'), A.F.limit(maxRows || 100));
        var snap = await A.F.getDocs(q);
        return snap.docs.map(function (d) { return Object.assign({ uid: d.id }, d.data()); });
      }
    };
  }

  function createMaterialsRepository(opts) {
    opts = opts || {};
    var maxChunkBytes = Number(opts.maxChunkBytes) || 700000;
    var cloud = opts.cloudStore || (opts.getFsApiIfSignedIn ? createFirestoreCloudMaterialsStore(opts.getFsApiIfSignedIn) : null);
    var kvStore = opts.localStore || (function () {
      var mem = {};
      return {
        getItem: function (k) {
          try { if (typeof localStorage !== 'undefined') return localStorage.getItem(k); } catch (_) {}
          return mem[k] || null;
        },
        setItem: function (k, v) {
          mem[k] = String(v);
          try { if (typeof localStorage !== 'undefined') localStorage.setItem(k, String(v)); } catch (_) {}
        }
      };
    })();

    function readCacheMap(prefix, uid) {
      var raw = kvStore.getItem(prefix + ':' + (uid || 'guest_local'));
      if (!raw) return {};
      try { return JSON.parse(raw) || {}; } catch (_) { return {}; }
    }
    function writeCacheMap(prefix, uid, obj) {
      kvStore.setItem(prefix + ':' + (uid || 'guest_local'), JSON.stringify(obj || {}));
    }

    function syncPublicCacheEntry(prefix, docObj) {
      var pubMap = readCacheMap(prefix, 'global');
      if (docObj && docObj.id) {
        if (docObj.visibility === 'public' || docObj.sourceType === 'official_school_exam') {
          pubMap[docObj.id] = docObj;
        } else {
          delete pubMap[docObj.id];
        }
        writeCacheMap(prefix, 'global', pubMap);
      }
    }

    function removePublicCacheEntry(prefix, docId) {
      var pubMap = readCacheMap(prefix, 'global');
      if (pubMap[docId]) {
        delete pubMap[docId];
        writeCacheMap(prefix, 'global', pubMap);
      }
    }

    return {
      async saveOutline(uid, outlineInput) {
        if (!CustomMaterials) throw new Error('Thiếu module MTCustomMaterials');
        var clean = CustomMaterials.createOutlineDocument(Object.assign({}, outlineInput, { ownerId: uid }));
        var check = CustomMaterials.validateQuestionPool(clean.questions);
        if (!check.ok) {
          var err = new Error('Đề cương chưa hợp lệ: ' + check.errors[0]);
          err.validationErrors = check.errors;
          throw err;
        }
        var cache = readCacheMap('mt_materials_outlines_v1', uid);
        cache[clean.id] = clean;
        writeCacheMap('mt_materials_outlines_v1', uid, cache);
        syncPublicCacheEntry('mt_materials_public_outlines_v1', clean);

        var syncedCloud = false;
        if (cloud) {
          var packed = CustomMaterials.packForFirestore(clean, maxChunkBytes);
          syncedCloud = await cloud.writeChunkedDoc('user_outlines', clean.id, packed);
        }
        return { outline: clean, syncedCloud: !!syncedCloud };
      },

      async getOutline(uid, outlineId) {
        if (cloud) {
          try {
            var remote = await cloud.readChunkedDoc('user_outlines', outlineId);
            if (remote) {
              if (!CustomMaterials.canAccessMaterial(remote, uid)) return null;
              if (remote.ownerId === uid) {
                var c = readCacheMap('mt_materials_outlines_v1', uid);
                c[remote.id] = remote;
                writeCacheMap('mt_materials_outlines_v1', uid, c);
              }
              syncPublicCacheEntry('mt_materials_public_outlines_v1', remote);
              return remote;
            }
          } catch (_) {}
        }
        var ownCache = readCacheMap('mt_materials_outlines_v1', uid);
        if (ownCache[outlineId] && CustomMaterials.canAccessMaterial(ownCache[outlineId], uid)) {
          return ownCache[outlineId];
        }
        var pubCache = readCacheMap('mt_materials_public_outlines_v1', 'global');
        if (pubCache[outlineId] && CustomMaterials.canAccessMaterial(pubCache[outlineId], uid)) {
          return pubCache[outlineId];
        }
        return null;
      },

      async listOutlines(uid, optsList) {
        optsList = optsList || {};
        var scope = optsList.scope || (optsList.includePublic === false ? 'own' : 'all');
        var ownMap = Object.assign({}, readCacheMap('mt_materials_outlines_v1', uid));
        var pubMap = Object.assign({}, readCacheMap('mt_materials_public_outlines_v1', 'global'));

        if (cloud) {
          try {
            if (uid && (scope === 'all' || scope === 'own')) {
              var ownList = await cloud.queryCollection('user_outlines', 'ownerId', '==', uid, 60);
              ownList.forEach(function (d) {
                if (d && d.id) {
                  ownMap[d.id] = d;
                  syncPublicCacheEntry('mt_materials_public_outlines_v1', d);
                }
              });
              writeCacheMap('mt_materials_outlines_v1', uid, ownMap);
            }
            if (scope === 'all' || scope === 'public') {
              var pubList = await cloud.queryCollection('user_outlines', 'visibility', '==', 'public', 60);
              var freshPub = {};
              // Keep offline-created local public items owned by current uid if not yet synced, replace remote public
              Object.keys(pubMap).forEach(function (k) {
                if (pubMap[k] && pubMap[k].ownerId === uid && pubMap[k].visibility === 'public') freshPub[k] = pubMap[k];
              });
              pubList.forEach(function (d) { if (d && d.id && d.visibility === 'public') freshPub[d.id] = d; });
              pubMap = freshPub;
              writeCacheMap('mt_materials_public_outlines_v1', 'global', pubMap);
            }
          } catch (_) {}
        }

        var merged = {};
        if (scope === 'own' || scope === 'all') {
          Object.keys(ownMap).forEach(function (k) {
            var d = ownMap[k];
            if (d && String(d.ownerId) === String(uid)) merged[k] = d;
          });
        }
        if (scope === 'public' || scope === 'all') {
          Object.keys(pubMap).forEach(function (k) {
            var d = pubMap[k];
            if (d && d.visibility === 'public') merged[k] = d;
          });
        }

        return Object.keys(merged)
          .map(function (k) { return merged[k]; })
          .filter(function (d) {
            if (scope === 'own') return String(d.ownerId) === String(uid);
            if (scope === 'public') return d.visibility === 'public';
            return CustomMaterials.canAccessMaterial(d, uid);
          })
          .sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      },

      async setOutlineVisibility(uid, outlineId, visibility) {
        var existing = await this.getOutline(uid, outlineId);
        if (!existing) throw new Error('Không tìm thấy đề cương cần đổi quyền hiển thị.');
        if (String(existing.ownerId) !== String(uid)) {
          throw new Error('Chỉ người đăng tải mới có quyền đổi chế độ Công khai / Riêng tư.');
        }
        var nextVis = visibility === 'public' ? 'public' : 'private';
        return this.saveOutline(uid, Object.assign({}, existing, { visibility: nextVis }));
      },

      async deleteOutline(uid, outlineId) {
        var cache = readCacheMap('mt_materials_outlines_v1', uid);
        var existing = cache[outlineId] || (await this.getOutline(uid, outlineId));
        if (existing && String(existing.ownerId) !== String(uid)) {
          throw new Error('Chỉ người đăng tải mới có quyền xóa đề cương này.');
        }
        delete cache[outlineId];
        writeCacheMap('mt_materials_outlines_v1', uid, cache);
        removePublicCacheEntry('mt_materials_public_outlines_v1', outlineId);
        if (cloud) {
          var chunks = existing && existing.questions ? CustomMaterials.packForFirestore(existing, maxChunkBytes).chunks.length : 4;
          await cloud.deleteChunkedDoc('user_outlines', outlineId, chunks);
        }
        return true;
      },

      async saveExam(uid, examInput) {
        if (!CustomMaterials) throw new Error('Thiếu module MTCustomMaterials');
        var owner = examInput && examInput.sourceType === 'official_school_exam'
          ? (examInput.ownerId || 'official_nguyendu')
          : uid;
        var clean = CustomMaterials.createExamDocument(Object.assign({}, examInput, { ownerId: owner }));
        var check = CustomMaterials.validateQuestionPool(clean.questions);
        if (!check.ok) {
          var err = new Error('Đề thi chưa hợp lệ: ' + check.errors[0]);
          err.validationErrors = check.errors;
          throw err;
        }
        var cache = readCacheMap('mt_materials_exams_v1', uid);
        if (String(clean.ownerId) === String(uid) || clean.sourceType === 'official_school_exam') {
          cache[clean.id] = clean;
          writeCacheMap('mt_materials_exams_v1', uid, cache);
        }
        syncPublicCacheEntry('mt_materials_public_exams_v1', clean);

        var syncedCloud = false;
        if (cloud) {
          var packed = CustomMaterials.packForFirestore(clean, maxChunkBytes);
          try {
            syncedCloud = await cloud.writeChunkedDoc('user_exams', clean.id, packed);
          } catch (cloudErr) {
            if (clean.sourceType !== 'official_school_exam') throw cloudErr;
          }
        }
        return { exam: clean, syncedCloud: !!syncedCloud };
      },

      async getExam(uid, examId) {
        if (cloud) {
          try {
            var remote = await cloud.readChunkedDoc('user_exams', examId);
            if (remote) {
              if (!CustomMaterials.canAccessMaterial(remote, uid)) return null;
              if (String(remote.ownerId) === String(uid) || remote.sourceType === 'official_school_exam') {
                var c = readCacheMap('mt_materials_exams_v1', uid);
                c[remote.id] = remote;
                writeCacheMap('mt_materials_exams_v1', uid, c);
              }
              syncPublicCacheEntry('mt_materials_public_exams_v1', remote);
              return remote;
            }
          } catch (_) {}
        }
        var ownCache = readCacheMap('mt_materials_exams_v1', uid);
        if (ownCache[examId] && CustomMaterials.canAccessMaterial(ownCache[examId], uid)) {
          return ownCache[examId];
        }
        var pubCache = readCacheMap('mt_materials_public_exams_v1', 'global');
        if (pubCache[examId] && CustomMaterials.canAccessMaterial(pubCache[examId], uid)) {
          return pubCache[examId];
        }
        return null;
      },

      async listExams(uid, optsList) {
        optsList = optsList || {};
        var scope = optsList.scope || (optsList.includePublic === false ? 'own' : 'all');
        var ownMap = Object.assign({}, readCacheMap('mt_materials_exams_v1', uid));
        var pubMap = Object.assign({}, readCacheMap('mt_materials_public_exams_v1', 'global'));

        if (cloud) {
          try {
            if (uid && (scope === 'all' || scope === 'own')) {
              var ownExams = await cloud.queryCollection('user_exams', 'ownerId', '==', uid, 60);
              ownExams.forEach(function (d) {
                if (d && d.id) {
                  ownMap[d.id] = d;
                  syncPublicCacheEntry('mt_materials_public_exams_v1', d);
                }
              });
              writeCacheMap('mt_materials_exams_v1', uid, ownMap);
            }
            if (scope === 'all' || scope === 'public') {
              var pubExams = await cloud.queryCollection('user_exams', 'visibility', '==', 'public', 60);
              var freshPubEx = {};
              Object.keys(pubMap).forEach(function (k) {
                var loc = pubMap[k];
                if (loc && (loc.sourceType === 'official_school_exam' || (String(loc.ownerId) === String(uid) && loc.visibility === 'public'))) {
                  freshPubEx[k] = loc;
                }
              });
              pubExams.forEach(function (d) {
                if (d && d.id && (d.visibility === 'public' || d.sourceType === 'official_school_exam')) freshPubEx[d.id] = d;
              });
              pubMap = freshPubEx;
              writeCacheMap('mt_materials_public_exams_v1', 'global', pubMap);
            }
          } catch (_) {}
        }

        var merged = {};
        if (scope === 'own' || scope === 'all') {
          Object.keys(ownMap).forEach(function (k) {
            var d = ownMap[k];
            if (d && (String(d.ownerId) === String(uid) || (optsList.includeOfficial !== false && d.sourceType === 'official_school_exam'))) {
              merged[k] = d;
            }
          });
        }
        if (scope === 'public' || scope === 'all') {
          Object.keys(pubMap).forEach(function (k) {
            var d = pubMap[k];
            if (d && (d.visibility === 'public' || d.sourceType === 'official_school_exam')) {
              if (optsList.excludeOfficial && d.sourceType === 'official_school_exam') return;
              merged[k] = d;
            }
          });
        }

        return Object.keys(merged)
          .map(function (k) { return merged[k]; })
          .filter(function (d) {
            if (optsList.excludeOfficial && d.sourceType === 'official_school_exam') return false;
            if (scope === 'own') return String(d.ownerId) === String(uid) || (optsList.includeOfficial !== false && d.sourceType === 'official_school_exam');
            if (scope === 'public') return d.visibility === 'public' || d.sourceType === 'official_school_exam';
            return CustomMaterials.canAccessMaterial(d, uid);
          })
          .sort(function (a, b) {
            var aOff = a.sourceType === 'official_school_exam' ? 1 : 0;
            var bOff = b.sourceType === 'official_school_exam' ? 1 : 0;
            if (aOff !== bOff) return bOff - aOff;
            return (b.updatedAt || 0) - (a.updatedAt || 0);
          });
      },

      async setExamVisibility(uid, examId, visibility) {
        var existing = await this.getExam(uid, examId);
        if (!existing) throw new Error('Không tìm thấy đề thi cần đổi quyền hiển thị.');
        if (existing.sourceType === 'official_school_exam' || String(existing.ownerId) !== String(uid)) {
          throw new Error('Chỉ người đăng tải mới có quyền đổi chế độ Công khai / Riêng tư.');
        }
        var nextVis = visibility === 'public' ? 'public' : 'private';
        return this.saveExam(uid, Object.assign({}, existing, { visibility: nextVis }));
      },

      async deleteExam(uid, examId) {
        var cache = readCacheMap('mt_materials_exams_v1', uid);
        var existing = cache[examId] || (await this.getExam(uid, examId));
        if (existing && (existing.sourceType === 'official_school_exam' || String(existing.ownerId) !== String(uid))) {
          throw new Error('Chỉ người đăng tải mới có quyền xóa đề thi này.');
        }
        delete cache[examId];
        writeCacheMap('mt_materials_exams_v1', uid, cache);
        removePublicCacheEntry('mt_materials_public_exams_v1', examId);
        if (cloud) {
          var chunks = existing && existing.questions ? CustomMaterials.packForFirestore(existing, maxChunkBytes).chunks.length : 4;
          await cloud.deleteChunkedDoc('user_exams', examId, chunks);
        }
        return true;
      },

      async recordExamSolver(uid, solverInput) {
        if (!CustomMaterials || !solverInput || !solverInput.examId) return null;
        var examId = String(solverInput.examId);
        var examDoc = await this.getExam(uid, examId);
        if (!examDoc || !CustomMaterials.canAccessMaterial(examDoc, uid)) return null;

        var solverMap = readCacheMap('mt_materials_solvers_v1', examId);
        var prev = solverMap[uid] || null;
        if (cloud && cloud.readExamSolver) {
          try {
            var remotePrev = await cloud.readExamSolver(examId, uid);
            if (remotePrev) prev = remotePrev;
          } catch (_) {}
        }
        var entry = CustomMaterials.normalizeSolverEntry(prev, Object.assign({}, solverInput, {
          uid: uid,
          examId: examId
        }));
        solverMap[uid] = entry;
        writeCacheMap('mt_materials_solvers_v1', examId, solverMap);

        var syncedCloud = false;
        if (cloud && cloud.writeExamSolver) {
          try {
            syncedCloud = await cloud.writeExamSolver(examId, uid, entry);
          } catch (_) {}
        }
        return { solver: entry, syncedCloud: !!syncedCloud };
      },

      async listExamSolvers(uid, examId) {
        if (!CustomMaterials || !examId) return [];
        var examDoc = await this.getExam(uid, examId);
        if (!examDoc || !CustomMaterials.canAccessMaterial(examDoc, uid)) return [];

        var solverMap = Object.assign({}, readCacheMap('mt_materials_solvers_v1', examId));
        if (cloud && cloud.listExamSolvers) {
          try {
            var remoteList = await cloud.listExamSolvers(examId, 100);
            remoteList.forEach(function (r) {
              if (r && r.uid) solverMap[r.uid] = r;
            });
            writeCacheMap('mt_materials_solvers_v1', examId, solverMap);
          } catch (_) {}
        }
        var rows = Object.keys(solverMap).map(function (k) { return solverMap[k]; });
        return CustomMaterials.rankExamSolvers(rows);
      },

      async syncOfficialNguyenDuExam(uid, exportedExamDoc) {
        if (!exportedExamDoc || !CustomMaterials) return null;
        var existing = await this.getExam(uid, CustomMaterials.NGUYEN_DU_CLOUD_EXAM_ID);
        if (existing && existing.questions && existing.questions.length >= 20) return existing;
        var saved = await this.saveExam(uid, exportedExamDoc);
        return saved.exam;
      },

      async recordAttempt(uid, attemptInput) {
        var now = Date.now();
        var docId = String(
          attemptInput.id ||
          (uid + '_' + String(attemptInput.examId || 'exam').replace(/[^a-zA-Z0-9_-]/g, '_') + '_' + (attemptInput.sqlAttemptId || now))
        );
        var clean = {
          id: docId,
          uid: String(uid),
          userName: String(attemptInput.userName || 'Học sinh').slice(0, 80),
          examId: String(attemptInput.examId || 'exam'),
          sqlExamId: Number(attemptInput.sqlExamId) || 0,
          sqlAttemptId: Number(attemptInput.sqlAttemptId) || 0,
          examTitle: String(attemptInput.examTitle || 'Đề thi').slice(0, 160),
          sourceType: String(attemptInput.sourceType || 'uploaded_exam'),
          mode: attemptInput.mode === 'strict' ? 'strict' : 'practice',
          score: Math.round((Number(attemptInput.score) || 0) * 100) / 100,
          maxScore: Math.max(0.25, Math.round((Number(attemptInput.maxScore) || 10) * 100) / 100),
          score10: Math.max(0, Math.min(10, Math.round((Number(attemptInput.score10) || 0) * 100) / 100)),
          correctCount: Math.max(0, Math.round(Number(attemptInput.correctCount) || 0)),
          totalQuestions: Math.max(1, Math.round(Number(attemptInput.totalQuestions) || 1)),
          durationSec: Math.max(1, Math.round(Number(attemptInput.durationSec) || 60)),
          answersSummary: Array.isArray(attemptInput.answersSummary) ? attemptInput.answersSummary.slice(0, 80) : [],
          wrongQuestionIds: Array.isArray(attemptInput.wrongQuestionIds) ? attemptInput.wrongQuestionIds.slice(0, 80).map(String) : [],
          startedAt: Number(attemptInput.startedAt) || now,
          submittedAt: Number(attemptInput.submittedAt) || now,
          createdAt: now
        };
        var cache = readCacheMap('mt_materials_attempts_v1', uid);
        cache[clean.id] = clean;
        writeCacheMap('mt_materials_attempts_v1', uid, cache);
        var syncedCloud = false;
        if (cloud) {
          syncedCloud = await cloud.writeAttempt(clean.id, clean);
        }
        if (clean.examId && clean.examId.indexOf('sqlexam_') !== 0) {
          try {
            await this.recordExamSolver(uid, {
              examId: clean.examId,
              userName: clean.userName,
              score10: clean.score10,
              durationSec: clean.durationSec,
              correctCount: clean.correctCount,
              totalQuestions: clean.totalQuestions,
              updatedAt: clean.submittedAt
            });
          } catch (_) {}
        }
        return { attempt: clean, syncedCloud: !!syncedCloud };
      },

      async recordAttemptFromResult(uid, userName, resultPayload) {
        if (!resultPayload || !resultPayload.attempt || !resultPayload.exam) return null;
        var a = resultPayload.attempt;
        var e = resultPayload.exam;
        var rows = resultPayload.rows || [];
        var durSec = a.submittedAt && a.startedAt ? Math.max(1, Math.round((a.submittedAt - a.startedAt) / 1000)) : 60;
        var cloudExamId = (e.cloudExamId) || (e.name === (CustomMaterials && CustomMaterials.NGUYEN_DU_MIDTERM_TITLE) ? CustomMaterials.NGUYEN_DU_CLOUD_EXAM_ID : ('sqlexam_' + e.id));
        var answersSummary = rows.slice(0, 60).map(function (rw) {
          return {
            pos: rw.position,
            qid: String(rw.question && rw.question.id),
            correct: !!rw.correct,
            score: Number(rw.score) || 0
          };
        });
        return this.recordAttempt(uid, {
          uid: uid,
          userName: userName,
          examId: cloudExamId,
          sqlExamId: Number(e.id) || 0,
          sqlAttemptId: Number(a.id) || 0,
          examTitle: e.name,
          sourceType: e.cloudSourceType || (e.name === (CustomMaterials && CustomMaterials.NGUYEN_DU_MIDTERM_TITLE) ? 'official_school_exam' : 'uploaded_exam'),
          mode: a.mode,
          score: a.score,
          maxScore: a.maxScore,
          score10: a.score10,
          correctCount: rows.filter(function (x) { return x.correct; }).length,
          totalQuestions: Math.max(1, rows.length),
          durationSec: durSec,
          answersSummary: answersSummary,
          wrongQuestionIds: (resultPayload.wrongQuestionIds || []).map(String),
          startedAt: a.startedAt,
          submittedAt: a.submittedAt
        });
      },

      async listAttemptsForExam(uid, examId) {
        var merged = Object.assign({}, readCacheMap('mt_materials_attempts_v1', uid));
        if (cloud && uid) {
          try {
            var remoteRows = await cloud.listUserAttempts(uid, examId);
            remoteRows.forEach(function (r) { if (r && r.id) merged[r.id] = r; });
            writeCacheMap('mt_materials_attempts_v1', uid, merged);
          } catch (_) {}
        }
        return Object.keys(merged)
          .map(function (k) { return merged[k]; })
          .filter(function (r) { return !examId || String(r.examId) === String(examId) || String(r.sqlExamId) === String(examId); })
          .sort(function (a, b) { return (b.submittedAt || 0) - (a.submittedAt || 0); });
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
    var materialsRepo = createMaterialsRepository({ getFsApiIfSignedIn: progressStorage.getFsApiIfSignedIn });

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
      CustomMaterials: CustomMaterials,
      progressService: progService,
      gate: gate,
      engine: engine,
      leaderboards: leaderboards,
      realmRepo: realmRepo,
      materialsRepo: materialsRepo,
      createMaterialsRepository: createMaterialsRepository,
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
    createLiveFirebaseRealmAdapter: createLiveFirebaseRealmAdapter,
    createMaterialsRepository: createMaterialsRepository
  };
});
