/*
 * mt-study-room-core.js — Core Engine for Group Study Rooms ("Phòng học nhóm"):
 *   1. Room creation, 6-char invite codes, public/private access control & Pomodoro timer state
 *   2. Firestore real-time signaling (`studyRooms/{id}`) + BroadcastChannel/localStorage fallback
 *   3. Glare-free WebRTC Mesh (Voice, Camera, Computer Screen Sharing with system audio, ICE queue)
 *   4. Low-latency Collaborative Math Whiteboard over RTCDataChannel + persistent stroke sync
 *
 * Dual UMD export: `window.MTStudyRoomCore` in Browser, `module.exports` in Node for TDD.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.MTStudyRoomCore = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var STALE_MEMBER_MS = 95000;
  var HEARTBEAT_MS = 25000;
  var DEFAULT_ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ];

  function genId(prefix) {
    return (prefix || 'sr') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function generateRoomCode() {
    var out = '';
    for (var i = 0; i < 6; i++) {
      out += CODE_ALPHABET.charAt(Math.floor(Math.random() * CODE_ALPHABET.length));
    }
    return out;
  }

  function normalizeRoomCode(raw) {
    return String(raw || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8);
  }

  function normalizePomodoro(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var phase = ['focus', 'break', 'idle'].indexOf(raw.phase) >= 0 ? raw.phase : 'idle';
    var durationSec = Math.max(60, Math.min(7200, Math.round(Number(raw.durationSec) || 1500)));
    return {
      phase: phase,
      running: !!raw.running,
      durationSec: durationSec,
      endsAt: Number(raw.endsAt) || 0,
      remainingSec: Math.max(0, Math.round(Number(raw.remainingSec) || durationSec))
    };
  }

  function computePomodoroRemainingSec(pomo, nowMs) {
    var p = normalizePomodoro(pomo);
    var now = Number(nowMs) || Date.now();
    if (!p.running || !p.endsAt) return p.remainingSec || p.durationSec;
    return Math.max(0, Math.ceil((p.endsAt - now) / 1000));
  }

  function createStudyRoomDoc(input) {
    input = input || {};
    var now = Number(input.now) || Date.now();
    var gradeNum = Number(input.grade);
    var validGrade = [9, 10, 11, 12].indexOf(gradeNum) >= 0 ? gradeNum : 12;
    var code = normalizeRoomCode(input.code);
    if (code.length < 4) code = generateRoomCode();

    return {
      id: String(input.id || genId('room')),
      code: code,
      title: (String(input.title || '').trim() || 'Phòng học nhóm Toán THPT').slice(0, 120),
      topic: (String(input.topic || '').trim() || 'Giải đề & Thảo luận bài tập').slice(0, 90),
      grade: validGrade,
      visibility: input.visibility === 'private' ? 'private' : 'public',
      hostUid: String(input.hostUid || 'guest_local'),
      hostName: (String(input.hostName || '').trim() || 'Học sinh').slice(0, 80),
      maxMembers: Math.max(2, Math.min(8, Math.round(Number(input.maxMembers) || 6))),
      memberCount: Math.max(0, Math.round(Number(input.memberCount) || 1)),
      activeScreenUid: input.activeScreenUid ? String(input.activeScreenUid).slice(0, 120) : '',
      pinnedExamId: input.pinnedExamId ? String(input.pinnedExamId).slice(0, 120) : '',
      pinnedExamTitle: input.pinnedExamTitle ? String(input.pinnedExamTitle).slice(0, 140) : '',
      pomodoro: normalizePomodoro(input.pomodoro),
      status: input.status === 'ended' ? 'ended' : 'live',
      createdAt: Number(input.createdAt) || now,
      updatedAt: now
    };
  }

  function normalizeParticipant(input) {
    input = input || {};
    var now = Date.now();
    return {
      uid: String(input.uid || 'guest_local'),
      name: (String(input.name || '').trim() || 'Học sinh').slice(0, 80),
      className: String(input.className || '').slice(0, 40),
      avatarUrl: String(input.avatarUrl || '').slice(0, 500),
      micOn: !!input.micOn,
      camOn: !!input.camOn,
      screenSharing: !!input.screenSharing,
      handRaised: !!input.handRaised,
      joinedAt: Number(input.joinedAt) || now,
      lastSeenAt: Number(input.lastSeenAt) || now
    };
  }

  function filterActiveParticipants(list, nowMs) {
    var now = Number(nowMs) || Date.now();
    return (list || [])
      .filter(function (p) {
        return p && p.uid && (now - (Number(p.lastSeenAt) || 0)) <= STALE_MEMBER_MS;
      })
      .sort(function (a, b) {
        return (Number(a.joinedAt) || 0) - (Number(b.joinedAt) || 0);
      });
  }

  function canJoinStudyRoom(roomDoc, viewerUid, suppliedCode, participants, nowMs) {
    if (!roomDoc || typeof roomDoc !== 'object') {
      return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy phòng học nhóm này.' };
    }
    if (roomDoc.status === 'ended') {
      return { ok: false, code: 'ROOM_ENDED', error: 'Phòng học nhóm này đã kết thúc.' };
    }
    var active = filterActiveParticipants(participants || [], nowMs);
    var uid = String(viewerUid || '');
    var alreadyIn = active.some(function (p) { return String(p.uid) === uid; });
    var isHost = uid && String(roomDoc.hostUid) === uid;

    if (!alreadyIn && !isHost && active.length >= (Number(roomDoc.maxMembers) || 6)) {
      return {
        ok: false,
        code: 'ROOM_FULL',
        error: 'Phòng học đã đủ tối đa ' + (roomDoc.maxMembers || 6) + ' thành viên.'
      };
    }
    if (roomDoc.visibility === 'private' && !isHost && !alreadyIn) {
      var cleanSupplied = normalizeRoomCode(suppliedCode);
      var cleanTarget = normalizeRoomCode(roomDoc.code);
      if (!cleanSupplied || cleanSupplied !== cleanTarget) {
        return {
          ok: false,
          code: 'CODE_REQUIRED',
          error: 'Phòng học riêng tư yêu cầu nhập đúng mã mời 6 ký tự.'
        };
      }
    }
    return { ok: true, activeCount: active.length };
  }

  function shouldInitiateOffer(myUid, peerUid) {
    return String(myUid) < String(peerUid);
  }

  function normalizeStroke(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.points) || raw.points.length < 1) return null;
    var pts = raw.points.slice(0, 260).map(function (pt) {
      return [
        Math.max(0, Math.min(1, Math.round((Number(pt[0]) || 0) * 10000) / 10000)),
        Math.max(0, Math.min(1, Math.round((Number(pt[1]) || 0) * 10000) / 10000))
      ];
    });
    return {
      id: String(raw.id || genId('stk')),
      uid: String(raw.uid || 'guest_local'),
      userName: String(raw.userName || '').slice(0, 60),
      tool: raw.tool === 'eraser' ? 'eraser' : raw.tool === 'highlight' ? 'highlight' : 'pen',
      color: /^#[0-9a-fA-F]{3,8}$/.test(String(raw.color || '')) ? String(raw.color) : '#2550D6',
      width: Math.max(1, Math.min(28, Number(raw.width) || 3)),
      points: pts,
      createdAt: Number(raw.createdAt) || Date.now()
    };
  }

  // =========================================================================
  // Local / In-Memory + BroadcastChannel Signaling Transport (Offline & Multi-Tab QA)
  // =========================================================================
  function createLocalSignalingTransport(opts) {
    opts = opts || {};
    var STORAGE_KEY = opts.storageKey || 'mt_study_rooms_store_v1';
    var mem = { rooms: {}, participants: {}, signals: {}, messages: {}, board: {} };
    var listeners = [];
    var bc = null;

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(opts.channelName || 'mt_study_rooms_bc_v1');
        if (bc && typeof bc.unref === 'function') bc.unref();
        bc.onmessage = function () {
          loadFromStorage();
          notifyAll();
        };
      }
    } catch (_) {}

    function loadFromStorage() {
      try {
        if (typeof localStorage !== 'undefined') {
          var raw = localStorage.getItem(STORAGE_KEY);
          if (raw) {
            var parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') mem = Object.assign(mem, parsed);
          }
        }
      } catch (_) {}
    }

    function persistAndBroadcast() {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(mem));
        }
      } catch (_) {}
      try {
        if (bc) bc.postMessage({ at: Date.now() });
      } catch (_) {}
      notifyAll();
    }

    function notifyAll() {
      listeners.slice().forEach(function (fn) {
        try { fn(); } catch (_) {}
      });
    }

    loadFromStorage();

    return {
      kind: 'local',

      async createRoom(roomInput) {
        loadFromStorage();
        var doc = createStudyRoomDoc(roomInput);
        mem.rooms[doc.id] = doc;
        mem.participants[doc.id] = mem.participants[doc.id] || {};
        mem.messages[doc.id] = mem.messages[doc.id] || [];
        mem.board[doc.id] = mem.board[doc.id] || [];
        persistAndBroadcast();
        return doc;
      },

      async updateRoom(roomId, patch) {
        loadFromStorage();
        var cur = mem.rooms[roomId];
        if (!cur) return null;
        mem.rooms[roomId] = Object.assign({}, cur, patch, { updatedAt: Date.now() });
        persistAndBroadcast();
        return mem.rooms[roomId];
      },

      async deleteRoom(roomId) {
        loadFromStorage();
        delete mem.rooms[roomId];
        delete mem.participants[roomId];
        delete mem.signals[roomId];
        delete mem.messages[roomId];
        delete mem.board[roomId];
        persistAndBroadcast();
        return true;
      },

      async getRoom(roomId) {
        loadFromStorage();
        return mem.rooms[roomId] ? JSON.parse(JSON.stringify(mem.rooms[roomId])) : null;
      },

      async findRoomByCode(code) {
        loadFromStorage();
        var norm = normalizeRoomCode(code);
        if (!norm) return null;
        var ids = Object.keys(mem.rooms);
        for (var i = 0; i < ids.length; i++) {
          var r = mem.rooms[ids[i]];
          if (r && r.status !== 'ended' && normalizeRoomCode(r.code) === norm) {
            return JSON.parse(JSON.stringify(r));
          }
        }
        return null;
      },

      async listRooms(uid) {
        loadFromStorage();
        return Object.keys(mem.rooms)
          .map(function (id) { return mem.rooms[id]; })
          .filter(function (r) {
            return r && r.status === 'live' && (r.visibility === 'public' || (uid && String(r.hostUid) === String(uid)));
          })
          .sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      },

      async listParticipants(roomId) {
        loadFromStorage();
        var map = mem.participants[roomId] || {};
        return filterActiveParticipants(Object.keys(map).map(function (k) { return map[k]; }));
      },

      async upsertParticipant(roomId, partInput) {
        loadFromStorage();
        mem.participants[roomId] = mem.participants[roomId] || {};
        var clean = normalizeParticipant(partInput);
        mem.participants[roomId][clean.uid] = clean;
        if (mem.rooms[roomId]) {
          var active = filterActiveParticipants(Object.values(mem.participants[roomId]));
          mem.rooms[roomId].memberCount = active.length;
          var scr = active.find(function (p) { return p.screenSharing; });
          mem.rooms[roomId].activeScreenUid = scr ? scr.uid : '';
          mem.rooms[roomId].updatedAt = Date.now();
        }
        persistAndBroadcast();
        return clean;
      },

      async removeParticipant(roomId, uid) {
        loadFromStorage();
        if (mem.participants[roomId]) {
          delete mem.participants[roomId][uid];
          if (mem.rooms[roomId]) {
            var active = filterActiveParticipants(Object.values(mem.participants[roomId]));
            mem.rooms[roomId].memberCount = active.length;
            if (mem.rooms[roomId].activeScreenUid === uid) mem.rooms[roomId].activeScreenUid = '';
            mem.rooms[roomId].updatedAt = Date.now();
          }
          persistAndBroadcast();
        }
        return true;
      },

      subscribeRoom(roomId, cb) {
        var fn = function () {
          cb(mem.rooms[roomId] ? JSON.parse(JSON.stringify(mem.rooms[roomId])) : null);
        };
        listeners.push(fn);
        fn();
        return function () {
          var idx = listeners.indexOf(fn);
          if (idx >= 0) listeners.splice(idx, 1);
        };
      },

      subscribeParticipants(roomId, cb) {
        var fn = function () {
          var map = mem.participants[roomId] || {};
          cb(filterActiveParticipants(Object.keys(map).map(function (k) { return map[k]; })));
        };
        listeners.push(fn);
        fn();
        return function () {
          var idx = listeners.indexOf(fn);
          if (idx >= 0) listeners.splice(idx, 1);
        };
      },

      async sendSignal(roomId, sig) {
        loadFromStorage();
        mem.signals[roomId] = mem.signals[roomId] || [];
        var cleanSig = {
          id: genId('sig'),
          fromUid: String(sig.fromUid),
          toUid: String(sig.toUid),
          type: String(sig.type),
          payload: typeof sig.payload === 'string' ? sig.payload : JSON.stringify(sig.payload),
          createdAt: Date.now()
        };
        mem.signals[roomId].push(cleanSig);
        persistAndBroadcast();
        return cleanSig;
      },

      subscribeSignals(roomId, myUid, cb) {
        var seen = {};
        var fn = function () {
          var arr = mem.signals[roomId] || [];
          var remaining = [];
          var changed = false;
          arr.forEach(function (s) {
            if (String(s.toUid) === String(myUid)) {
              if (!seen[s.id]) {
                seen[s.id] = 1;
                changed = true;
                setTimeout(function () { cb(s); }, 0);
              }
            } else {
              remaining.push(s);
            }
          });
          if (changed) {
            mem.signals[roomId] = remaining;
            try {
              if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(mem));
            } catch (_) {}
          }
        };
        listeners.push(fn);
        fn();
        return function () {
          var idx = listeners.indexOf(fn);
          if (idx >= 0) listeners.splice(idx, 1);
        };
      },

      async sendMessage(roomId, msg) {
        loadFromStorage();
        mem.messages[roomId] = mem.messages[roomId] || [];
        var clean = {
          id: genId('msg'),
          uid: String(msg.uid || 'guest_local'),
          name: String(msg.name || 'Học sinh').slice(0, 80),
          avatarUrl: String(msg.avatarUrl || '').slice(0, 500),
          text: String(msg.text || '').slice(0, 1200),
          kind: msg.kind === 'system' ? 'system' : 'chat',
          createdAt: Date.now()
        };
        mem.messages[roomId].push(clean);
        if (mem.messages[roomId].length > 150) {
          mem.messages[roomId] = mem.messages[roomId].slice(-150);
        }
        persistAndBroadcast();
        return clean;
      },

      subscribeMessages(roomId, cb) {
        var fn = function () {
          cb((mem.messages[roomId] || []).slice());
        };
        listeners.push(fn);
        fn();
        return function () {
          var idx = listeners.indexOf(fn);
          if (idx >= 0) listeners.splice(idx, 1);
        };
      },

      async saveStroke(roomId, stroke) {
        var norm = normalizeStroke(stroke);
        if (!norm) return null;
        loadFromStorage();
        mem.board[roomId] = mem.board[roomId] || [];
        mem.board[roomId].push(norm);
        if (mem.board[roomId].length > 300) {
          mem.board[roomId] = mem.board[roomId].slice(-300);
        }
        persistAndBroadcast();
        return norm;
      },

      async clearBoard(roomId) {
        loadFromStorage();
        mem.board[roomId] = [];
        persistAndBroadcast();
        return true;
      },

      subscribeBoard(roomId, cb) {
        var fn = function () {
          cb((mem.board[roomId] || []).slice());
        };
        listeners.push(fn);
        fn();
        return function () {
          var idx = listeners.indexOf(fn);
          if (idx >= 0) listeners.splice(idx, 1);
        };
      }
    };
  }

  // =========================================================================
  // Live Firebase Firestore Signaling Transport (`studyRooms/{roomId}`)
  // =========================================================================
  function createFirestoreSignalingTransport(getFsApi) {
    return {
      kind: 'firestore',

      async createRoom(roomInput) {
        var A = await getFsApi();
        var doc = createStudyRoomDoc(Object.assign({}, roomInput, { hostUid: A.uid }));
        await A.F.setDoc(A.F.doc(A.db, 'studyRooms', doc.id), doc);
        return doc;
      },

      async updateRoom(roomId, patch) {
        var A = await getFsApi();
        var payload = Object.assign({}, patch, { updatedAt: Date.now() });
        await A.F.setDoc(A.F.doc(A.db, 'studyRooms', roomId), payload, { merge: true });
        return payload;
      },

      async deleteRoom(roomId) {
        var A = await getFsApi();
        await A.F.deleteDoc(A.F.doc(A.db, 'studyRooms', roomId));
        return true;
      },

      async getRoom(roomId) {
        var A = await getFsApi();
        var snap = await A.F.getDoc(A.F.doc(A.db, 'studyRooms', roomId));
        return snap && snap.exists() ? Object.assign({ id: snap.id }, snap.data()) : null;
      },

      async findRoomByCode(code) {
        var A = await getFsApi();
        var norm = normalizeRoomCode(code);
        if (!norm) return null;
        var q = A.F.query(A.F.collection(A.db, 'studyRooms'), A.F.where('code', '==', norm), A.F.limit(5));
        var snap = await A.F.getDocs(q);
        var hits = snap.docs
          .map(function (d) { return Object.assign({ id: d.id }, d.data()); })
          .filter(function (r) { return r.status !== 'ended'; });
        return hits[0] || null;
      },

      async listRooms(uid) {
        var A = await getFsApi();
        var pubQ = A.F.query(A.F.collection(A.db, 'studyRooms'), A.F.where('visibility', '==', 'public'), A.F.limit(60));
        var snaps = [A.F.getDocs(pubQ)];
        if (uid) {
          snaps.push(A.F.getDocs(A.F.query(A.F.collection(A.db, 'studyRooms'), A.F.where('hostUid', '==', uid), A.F.limit(30))).catch(function () { return null; }));
        }
        var res = await Promise.all(snaps);
        var byId = {};
        res.forEach(function (s) {
          if (!s) return;
          s.docs.forEach(function (d) {
            var r = Object.assign({ id: d.id }, d.data());
            if (r.status === 'live') byId[r.id] = r;
          });
        });
        return Object.keys(byId)
          .map(function (k) { return byId[k]; })
          .sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      },

      async listParticipants(roomId) {
        var A = await getFsApi();
        var snap = await A.F.getDocs(A.F.collection(A.db, 'studyRooms', roomId, 'participants'));
        var rows = snap.docs.map(function (d) { return Object.assign({ uid: d.id }, d.data()); });
        return filterActiveParticipants(rows);
      },

      async upsertParticipant(roomId, partInput) {
        var A = await getFsApi();
        var clean = normalizeParticipant(Object.assign({}, partInput, { uid: A.uid }));
        await A.F.setDoc(A.F.doc(A.db, 'studyRooms', roomId, 'participants', A.uid), clean);
        return clean;
      },

      async removeParticipant(roomId, uid) {
        var A = await getFsApi();
        await A.F.deleteDoc(A.F.doc(A.db, 'studyRooms', roomId, 'participants', uid || A.uid)).catch(function () {});
        return true;
      },

      subscribeRoom(roomId, cb) {
        var active = true;
        var unsub = null;
        getFsApi().then(function (A) {
          if (!active || !A) return;
          unsub = A.F.onSnapshot(
            A.F.doc(A.db, 'studyRooms', roomId),
            function (snap) {
              if (!active) return;
              cb(snap && snap.exists() ? Object.assign({ id: snap.id }, snap.data()) : null);
            },
            function () {}
          );
        }).catch(function () {});
        return function () {
          active = false;
          if (unsub) { try { unsub(); } catch (_) {} }
        };
      },

      subscribeParticipants(roomId, cb) {
        var active = true;
        var unsub = null;
        getFsApi().then(function (A) {
          if (!active || !A) return;
          unsub = A.F.onSnapshot(
            A.F.collection(A.db, 'studyRooms', roomId, 'participants'),
            function (snap) {
              if (!active) return;
              var rows = snap.docs.map(function (d) { return Object.assign({ uid: d.id }, d.data()); });
              cb(filterActiveParticipants(rows));
            },
            function () {}
          );
        }).catch(function () {});
        return function () {
          active = false;
          if (unsub) { try { unsub(); } catch (_) {} }
        };
      },

      async sendSignal(roomId, sig) {
        var A = await getFsApi();
        var cleanSig = {
          fromUid: String(A.uid),
          toUid: String(sig.toUid),
          type: String(sig.type),
          payload: typeof sig.payload === 'string' ? sig.payload : JSON.stringify(sig.payload),
          createdAt: Date.now()
        };
        await A.F.addDoc(A.F.collection(A.db, 'studyRooms', roomId, 'signals'), cleanSig);
        return cleanSig;
      },

      subscribeSignals(roomId, myUid, cb) {
        var active = true;
        var unsub = null;
        var handled = {};
        getFsApi().then(function (A) {
          if (!active || !A) return;
          var q = A.F.query(A.F.collection(A.db, 'studyRooms', roomId, 'signals'), A.F.where('toUid', '==', String(myUid)));
          unsub = A.F.onSnapshot(
            q,
            function (snap) {
              if (!active) return;
              snap.docs.forEach(function (d) {
                if (handled[d.id]) return;
                handled[d.id] = 1;
                var data = Object.assign({ id: d.id }, d.data());
                A.F.deleteDoc(d.ref || A.F.doc(A.db, 'studyRooms', roomId, 'signals', d.id)).catch(function () {});
                cb(data);
              });
            },
            function () {}
          );
        }).catch(function () {});
        return function () {
          active = false;
          if (unsub) { try { unsub(); } catch (_) {} }
        };
      },

      async sendMessage(roomId, msg) {
        var A = await getFsApi();
        var clean = {
          uid: String(A.uid),
          name: String(msg.name || 'Học sinh').slice(0, 80),
          avatarUrl: String(msg.avatarUrl || '').slice(0, 500),
          text: String(msg.text || '').slice(0, 1200),
          kind: msg.kind === 'system' ? 'system' : 'chat',
          createdAt: Date.now()
        };
        await A.F.addDoc(A.F.collection(A.db, 'studyRooms', roomId, 'messages'), clean);
        return clean;
      },

      subscribeMessages(roomId, cb) {
        var active = true;
        var unsub = null;
        getFsApi().then(function (A) {
          if (!active || !A) return;
          var q = A.F.query(A.F.collection(A.db, 'studyRooms', roomId, 'messages'), A.F.orderBy('createdAt', 'asc'), A.F.limit(150));
          unsub = A.F.onSnapshot(
            q,
            function (snap) {
              if (!active) return;
              var rows = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
              cb(rows);
            },
            function () {}
          );
        }).catch(function () {});
        return function () {
          active = false;
          if (unsub) { try { unsub(); } catch (_) {} }
        };
      },

      async saveStroke(roomId, stroke) {
        var norm = normalizeStroke(stroke);
        if (!norm) return null;
        var A = await getFsApi();
        norm.uid = String(A.uid);
        await A.F.setDoc(A.F.doc(A.db, 'studyRooms', roomId, 'board', norm.id), norm);
        return norm;
      },

      async clearBoard(roomId) {
        var A = await getFsApi();
        var snap = await A.F.getDocs(A.F.query(A.F.collection(A.db, 'studyRooms', roomId, 'board'), A.F.limit(300)));
        for (var i = 0; i < snap.docs.length; i++) {
          var d = snap.docs[i];
          await A.F.deleteDoc(d.ref || A.F.doc(A.db, 'studyRooms', roomId, 'board', d.id)).catch(function () {});
        }
        return true;
      },

      subscribeBoard(roomId, cb) {
        var active = true;
        var unsub = null;
        getFsApi().then(function (A) {
          if (!active || !A) return;
          var q = A.F.query(A.F.collection(A.db, 'studyRooms', roomId, 'board'), A.F.limit(300));
          unsub = A.F.onSnapshot(
            q,
            function (snap) {
              if (!active) return;
              var rows = snap.docs
                .map(function (d) { return Object.assign({ id: d.id }, d.data()); })
                .sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
              cb(rows);
            },
            function () {}
          );
        }).catch(function () {});
        return function () {
          active = false;
          if (unsub) { try { unsub(); } catch (_) {} }
        };
      }
    };
  }

  function createHybridSignalingTransport(opts) {
    opts = opts || {};
    var local = createLocalSignalingTransport(opts);
    var fsTransport = opts.getFsApi ? createFirestoreSignalingTransport(opts.getFsApi) : null;

    async function pick() {
      if (fsTransport && opts.isCloudReady && opts.isCloudReady()) {
        try {
          var A = await opts.getFsApi();
          if (A && A.db && A.uid) return fsTransport;
        } catch (_) {}
      }
      return local;
    }

    return {
      local: local,
      createRoom: function (r) { return pick().then(function (t) { return t.createRoom(r); }); },
      updateRoom: function (id, p) { return pick().then(function (t) { return t.updateRoom(id, p); }); },
      deleteRoom: function (id) { return pick().then(function (t) { return t.deleteRoom(id); }); },
      getRoom: function (id) { return pick().then(function (t) { return t.getRoom(id); }); },
      findRoomByCode: function (c) { return pick().then(function (t) { return t.findRoomByCode(c); }); },
      listRooms: function (u) { return pick().then(function (t) { return t.listRooms(u); }); },
      listParticipants: function (id) { return pick().then(function (t) { return t.listParticipants(id); }); },
      upsertParticipant: function (id, p) { return pick().then(function (t) { return t.upsertParticipant(id, p); }); },
      removeParticipant: function (id, u) { return pick().then(function (t) { return t.removeParticipant(id, u); }); },
      sendSignal: function (id, s) { return pick().then(function (t) { return t.sendSignal(id, s); }); },
      sendMessage: function (id, m) { return pick().then(function (t) { return t.sendMessage(id, m); }); },
      saveStroke: function (id, s) { return pick().then(function (t) { return t.saveStroke(id, s); }); },
      clearBoard: function (id) { return pick().then(function (t) { return t.clearBoard(id); }); },
      subscribeRoom: function (id, cb) {
        if (fsTransport && opts.isCloudReady && opts.isCloudReady()) return fsTransport.subscribeRoom(id, cb);
        return local.subscribeRoom(id, cb);
      },
      subscribeParticipants: function (id, cb) {
        if (fsTransport && opts.isCloudReady && opts.isCloudReady()) return fsTransport.subscribeParticipants(id, cb);
        return local.subscribeParticipants(id, cb);
      },
      subscribeSignals: function (id, uid, cb) {
        if (fsTransport && opts.isCloudReady && opts.isCloudReady()) return fsTransport.subscribeSignals(id, uid, cb);
        return local.subscribeSignals(id, uid, cb);
      },
      subscribeMessages: function (id, cb) {
        if (fsTransport && opts.isCloudReady && opts.isCloudReady()) return fsTransport.subscribeMessages(id, cb);
        return local.subscribeMessages(id, cb);
      },
      subscribeBoard: function (id, cb) {
        if (fsTransport && opts.isCloudReady && opts.isCloudReady()) return fsTransport.subscribeBoard(id, cb);
        return local.subscribeBoard(id, cb);
      }
    };
  }

  // =========================================================================
  // WebRTC Group Call + Computer Screen Share + Whiteboard Session Controller
  // =========================================================================
  function createRoomRtcSession(opts) {
    opts = opts || {};
    var roomId = String(opts.roomId);
    var me = normalizeParticipant(opts.me || {});
    var transport = opts.transport;
    var PeerConn = opts.RTCPeerConnection || (typeof RTCPeerConnection !== 'undefined' ? RTCPeerConnection : null);
    var mediaDevices = opts.mediaDevices || (typeof navigator !== 'undefined' ? navigator.mediaDevices : null);
    var iceServers = opts.iceServers || DEFAULT_ICE_SERVERS;

    var peers = {}; // peerUid -> { pc, audioSender, videoSender, dc, makingOffer, ignoreOffer, pendingCandidates, remoteStream }
    var unsubs = [];
    var heartbeatTimer = null;
    var closed = false;

    var micStream = null;
    var micTrack = null;
    var camStream = null;
    var camTrack = null;
    var screenStream = null;
    var screenVideoTrack = null;
    var screenAudioTrack = null;

    var roomState = null;
    var participantsList = [];
    var messagesList = [];
    var boardStrokes = [];
    var joinedAt = Date.now();

    var callbacks = {
      onRoom: opts.onRoom || function () {},
      onParticipants: opts.onParticipants || function () {},
      onRemoteStream: opts.onRemoteStream || function () {},
      onRemoteLeave: opts.onRemoteLeave || function () {},
      onLocalPreview: opts.onLocalPreview || function () {},
      onStateChange: opts.onStateChange || function () {},
      onMessages: opts.onMessages || function () {},
      onBoard: opts.onBoard || function () {},
      onLiveStroke: opts.onLiveStroke || function () {},
      onError: opts.onError || function () {}
    };

    function getActiveVideoTrack() {
      return screenVideoTrack || camTrack || null;
    }

    function getActiveAudioTrack() {
      return micTrack || screenAudioTrack || null;
    }

    function emitLocalState() {
      me.micOn = !!(micTrack && micTrack.enabled);
      me.camOn = !!(camTrack && camTrack.enabled);
      me.screenSharing = !!screenVideoTrack;
      callbacks.onStateChange(Object.assign({}, me, { joinedAt: joinedAt }));
      var previewStream = null;
      if (typeof MediaStream !== 'undefined') {
        var tracks = [];
        var vt = getActiveVideoTrack();
        if (vt) tracks.push(vt);
        if (tracks.length) previewStream = new MediaStream(tracks);
      }
      callbacks.onLocalPreview(previewStream, {
        isScreen: !!screenVideoTrack,
        camOn: me.camOn,
        micOn: me.micOn
      });
    }

    async function syncPresence() {
      if (closed || !transport) return;
      me.micOn = !!(micTrack && micTrack.enabled);
      me.camOn = !!(camTrack && camTrack.enabled);
      me.screenSharing = !!screenVideoTrack;
      me.lastSeenAt = Date.now();
      me.joinedAt = joinedAt;
      await transport.upsertParticipant(roomId, me).catch(function () {});
    }

    function ensurePeer(peerUid) {
      if (closed || !PeerConn || String(peerUid) === String(me.uid)) return null;
      if (peers[peerUid]) return peers[peerUid];

      var pc = new PeerConn({ iceServers: iceServers });
      var remoteStream = typeof MediaStream !== 'undefined' ? new MediaStream() : { tracks: [], addTrack: function (t) { this.tracks.push(t); } };

      var audioTransceiver = pc.addTransceiver('audio', { direction: 'sendrecv' });
      var videoTransceiver = pc.addTransceiver('video', { direction: 'sendrecv' });

      var curAudio = getActiveAudioTrack();
      var curVideo = getActiveVideoTrack();
      if (curAudio && audioTransceiver.sender && audioTransceiver.sender.replaceTrack) {
        audioTransceiver.sender.replaceTrack(curAudio).catch(function () {});
      }
      if (curVideo && videoTransceiver.sender && videoTransceiver.sender.replaceTrack) {
        videoTransceiver.sender.replaceTrack(curVideo).catch(function () {});
      }

      var entry = {
        uid: peerUid,
        pc: pc,
        audioSender: audioTransceiver.sender,
        videoSender: videoTransceiver.sender,
        dc: null,
        makingOffer: false,
        ignoreOffer: false,
        polite: !shouldInitiateOffer(me.uid, peerUid),
        pendingCandidates: [],
        remoteStream: remoteStream
      };
      peers[peerUid] = entry;

      function attachDataChannel(ch) {
        entry.dc = ch;
        ch.onmessage = function (ev) {
          try {
            var msg = JSON.parse(ev.data);
            if (msg && msg.kind === 'stroke' && msg.stroke) {
              var st = normalizeStroke(msg.stroke);
              if (st) callbacks.onLiveStroke(st);
            } else if (msg && msg.kind === 'clear_board') {
              boardStrokes = [];
              callbacks.onBoard([]);
            }
          } catch (_) {}
        };
      }

      if (shouldInitiateOffer(me.uid, peerUid)) {
        try {
          attachDataChannel(pc.createDataChannel('mt-study-board', { ordered: true }));
        } catch (_) {}
      } else {
        pc.ondatachannel = function (ev) {
          if (ev && ev.channel) attachDataChannel(ev.channel);
        };
      }

      pc.ontrack = function (ev) {
        if (ev.track && remoteStream.addTrack) {
          var existing = remoteStream.getTracks ? remoteStream.getTracks() : [];
          if (!existing.some(function (t) { return t.id === ev.track.id; })) {
            remoteStream.addTrack(ev.track);
          }
        }
        callbacks.onRemoteStream(peerUid, (ev.streams && ev.streams[0] && ev.streams[0].getTracks && ev.streams[0].getTracks().length) ? ev.streams[0] : remoteStream);
      };

      pc.onicecandidate = function (ev) {
        if (ev.candidate && !closed) {
          transport.sendSignal(roomId, {
            fromUid: me.uid,
            toUid: peerUid,
            type: 'ice',
            payload: JSON.stringify(ev.candidate)
          }).catch(function () {});
        }
      };

      pc.onnegotiationneeded = async function () {
        if (closed || !shouldInitiateOffer(me.uid, peerUid) && !pc.remoteDescription) return;
        try {
          entry.makingOffer = true;
          var offer = await pc.createOffer();
          if (pc.signalingState !== 'stable') return;
          await pc.setLocalDescription(offer);
          await transport.sendSignal(roomId, {
            fromUid: me.uid,
            toUid: peerUid,
            type: 'offer',
            payload: JSON.stringify(pc.localDescription)
          });
        } catch (_) {
        } finally {
          entry.makingOffer = false;
        }
      };

      pc.onconnectionstatechange = function () {
        if (pc.connectionState === 'failed' && shouldInitiateOffer(me.uid, peerUid)) {
          try { pc.restartIce && pc.restartIce(); } catch (_) {}
        }
      };

      return entry;
    }

    function destroyPeer(peerUid) {
      var entry = peers[peerUid];
      if (!entry) return;
      delete peers[peerUid];
      try { if (entry.dc) entry.dc.close(); } catch (_) {}
      try { entry.pc.close(); } catch (_) {}
      callbacks.onRemoteLeave(peerUid);
    }

    async function handleSignal(sig) {
      if (closed || !sig || !sig.fromUid || String(sig.fromUid) === String(me.uid)) return;
      var peerUid = String(sig.fromUid);
      var entry = ensurePeer(peerUid);
      if (!entry) return;
      var pc = entry.pc;

      var parsed = null;
      try {
        parsed = typeof sig.payload === 'string' ? JSON.parse(sig.payload) : sig.payload;
      } catch (_) {
        return;
      }

      try {
        if (sig.type === 'offer' || sig.type === 'answer') {
          var offerCollision = sig.type === 'offer' && (entry.makingOffer || pc.signalingState !== 'stable');
          entry.ignoreOffer = !entry.polite && offerCollision;
          if (entry.ignoreOffer) return;

          await pc.setRemoteDescription(parsed);
          while (entry.pendingCandidates.length) {
            var cand = entry.pendingCandidates.shift();
            try { await pc.addIceCandidate(cand); } catch (_) {}
          }

          if (sig.type === 'offer') {
            var answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await transport.sendSignal(roomId, {
              fromUid: me.uid,
              toUid: peerUid,
              type: 'answer',
              payload: JSON.stringify(pc.localDescription)
            });
          }
        } else if (sig.type === 'ice' && parsed) {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            try { await pc.addIceCandidate(parsed); } catch (_) {}
          } else {
            entry.pendingCandidates.push(parsed);
          }
        }
      } catch (_) {}
    }

    async function replaceOutgoingTracks() {
      var aTrack = getActiveAudioTrack();
      var vTrack = getActiveVideoTrack();
      var uids = Object.keys(peers);
      for (var i = 0; i < uids.length; i++) {
        var p = peers[uids[i]];
        if (p.audioSender && p.audioSender.replaceTrack) {
          await p.audioSender.replaceTrack(aTrack).catch(function () {});
        }
        if (p.videoSender && p.videoSender.replaceTrack) {
          await p.videoSender.replaceTrack(vTrack).catch(function () {});
        }
      }
      emitLocalState();
      await syncPresence();
    }

    async function start(initialOpts) {
      initialOpts = initialOpts || {};
      joinedAt = Date.now();

      if (initialOpts.withMic && mediaDevices && mediaDevices.getUserMedia) {
        try {
          micStream = await mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            video: false
          });
          micTrack = micStream.getAudioTracks()[0] || null;
        } catch (err) {
          callbacks.onError(new Error('Chưa bật được Micro (bạn vẫn vào phòng ở chế độ Nghe và có thể bật lại sau).'));
        }
      }

      if (initialOpts.withCam && mediaDevices && mediaDevices.getUserMedia) {
        try {
          camStream = await mediaDevices.getUserMedia({
            audio: false,
            video: { width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 24 } }
          });
          camTrack = camStream.getVideoTracks()[0] || null;
        } catch (err) {
          callbacks.onError(new Error('Không tìm thấy hoặc chưa cấp quyền Camera (bạn vẫn gọi thoại & chia sẻ màn hình bình thường).'));
        }
      }

      emitLocalState();
      await syncPresence();

      unsubs.push(transport.subscribeRoom(roomId, function (r) {
        roomState = r;
        callbacks.onRoom(r);
      }));

      unsubs.push(transport.subscribeSignals(roomId, me.uid, function (sig) {
        handleSignal(sig);
      }));

      unsubs.push(transport.subscribeParticipants(roomId, function (list) {
        participantsList = list;
        callbacks.onParticipants(list);

        var activeIds = {};
        list.forEach(function (p) {
          activeIds[p.uid] = 1;
          if (String(p.uid) !== String(me.uid)) {
            var pe = ensurePeer(p.uid);
            // Trigger initial offer explicitly if deterministic initiator and still pristine
            if (pe && shouldInitiateOffer(me.uid, p.uid) && !pe.pc.localDescription && !pe.makingOffer) {
              pe.makingOffer = true;
              pe.pc.createOffer()
                .then(function (offer) { return pe.pc.setLocalDescription(offer); })
                .then(function () {
                  return transport.sendSignal(roomId, {
                    fromUid: me.uid,
                    toUid: p.uid,
                    type: 'offer',
                    payload: JSON.stringify(pe.pc.localDescription)
                  });
                })
                .catch(function () {})
                .finally(function () { pe.makingOffer = false; });
            }
          }
        });

        Object.keys(peers).forEach(function (existingUid) {
          if (!activeIds[existingUid]) destroyPeer(existingUid);
        });
      }));

      unsubs.push(transport.subscribeMessages(roomId, function (msgs) {
        messagesList = msgs;
        callbacks.onMessages(msgs);
      }));

      unsubs.push(transport.subscribeBoard(roomId, function (strokes) {
        boardStrokes = strokes;
        callbacks.onBoard(strokes);
      }));

      heartbeatTimer = setInterval(function () {
        syncPresence();
      }, HEARTBEAT_MS);

      return true;
    }

    async function toggleMic(forceState) {
      var want = forceState !== undefined ? !!forceState : !(micTrack && micTrack.enabled);
      if (want) {
        if (!micTrack) {
          if (!mediaDevices || !mediaDevices.getUserMedia) {
            throw new Error('Trình duyệt không hỗ trợ truy cập Micro.');
          }
          micStream = await mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            video: false
          });
          micTrack = micStream.getAudioTracks()[0] || null;
        }
        if (micTrack) micTrack.enabled = true;
      } else if (micTrack) {
        micTrack.enabled = false;
      }
      await replaceOutgoingTracks();
      return !!(micTrack && micTrack.enabled);
    }

    async function toggleCamera(forceState) {
      var want = forceState !== undefined ? !!forceState : !(camTrack && camTrack.enabled);
      if (want) {
        if (!camTrack) {
          if (!mediaDevices || !mediaDevices.getUserMedia) {
            throw new Error('Trình duyệt không hỗ trợ truy cập Camera.');
          }
          camStream = await mediaDevices.getUserMedia({
            audio: false,
            video: { width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 24 } }
          });
          camTrack = camStream.getVideoTracks()[0] || null;
        }
        if (camTrack) camTrack.enabled = true;
      } else if (camTrack) {
        camTrack.enabled = false;
        try { camTrack.stop(); } catch (_) {}
        camTrack = null;
        camStream = null;
      }
      await replaceOutgoingTracks();
      return !!(camTrack && camTrack.enabled);
    }

    async function startScreenShare() {
      if (screenVideoTrack) return true;
      if (!mediaDevices || !mediaDevices.getDisplayMedia) {
        throw new Error('Trình duyệt trên thiết bị này không hỗ trợ chia sẻ màn hình (hãy mở trên máy tính để chia sẻ màn hình; bạn vẫn xem được màn hình của người khác bình thường).');
      }
      var stream = await mediaDevices.getDisplayMedia({
        video: {
          cursor: 'always',
          width: { ideal: 1920, max: 1920 },
          height: { ideal: 1080, max: 1080 },
          frameRate: { ideal: 24, max: 30 }
        },
        audio: true
      });
      var vTrack = stream.getVideoTracks()[0];
      if (!vTrack) throw new Error('Không lấy được luồng hình ảnh màn hình.');
      try {
        if ('contentHint' in vTrack) vTrack.contentHint = 'detail'; // Crisper math formulas & text when sharing screen!
      } catch (_) {}

      screenStream = stream;
      screenVideoTrack = vTrack;
      screenAudioTrack = stream.getAudioTracks()[0] || null;

      vTrack.addEventListener('ended', function () {
        stopScreenShare();
      });

      await replaceOutgoingTracks();
      await transport.updateRoom(roomId, { activeScreenUid: me.uid }).catch(function () {});
      return true;
    }

    async function stopScreenShare() {
      if (!screenVideoTrack && !screenStream) return false;
      if (screenStream) {
        screenStream.getTracks().forEach(function (t) {
          try { t.stop(); } catch (_) {}
        });
      }
      screenStream = null;
      screenVideoTrack = null;
      screenAudioTrack = null;

      await replaceOutgoingTracks();
      if (roomState && roomState.activeScreenUid === me.uid) {
        await transport.updateRoom(roomId, { activeScreenUid: '' }).catch(function () {});
      }
      return false;
    }

    async function toggleHandRaise() {
      me.handRaised = !me.handRaised;
      emitLocalState();
      await syncPresence();
      return me.handRaised;
    }

    function broadcastDataChannel(obj) {
      var raw = JSON.stringify(obj);
      Object.keys(peers).forEach(function (uid) {
        var dc = peers[uid].dc;
        if (dc && dc.readyState === 'open') {
          try { dc.send(raw); } catch (_) {}
        }
      });
    }

    async function addBoardStroke(strokeInput) {
      var st = normalizeStroke(Object.assign({}, strokeInput, { uid: me.uid, userName: me.name }));
      if (!st) return null;
      broadcastDataChannel({ kind: 'stroke', stroke: st });
      await transport.saveStroke(roomId, st).catch(function () {});
      return st;
    }

    async function clearBoard() {
      broadcastDataChannel({ kind: 'clear_board' });
      await transport.clearBoard(roomId).catch(function () {});
      return true;
    }

    async function sendChat(text, kind) {
      var clean = String(text || '').trim();
      if (!clean) return null;
      return transport.sendMessage(roomId, {
        uid: me.uid,
        name: me.name,
        avatarUrl: me.avatarUrl,
        text: clean,
        kind: kind || 'chat'
      });
    }

    async function leave(endRoomForAll) {
      if (closed) return;
      closed = true;
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      unsubs.splice(0).forEach(function (fn) {
        try { fn(); } catch (_) {}
      });
      Object.keys(peers).slice().forEach(destroyPeer);

      [micStream, camStream, screenStream].forEach(function (st) {
        if (st && st.getTracks) {
          st.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
        }
      });
      micStream = camStream = screenStream = null;
      micTrack = camTrack = screenVideoTrack = screenAudioTrack = null;

      await transport.removeParticipant(roomId, me.uid).catch(function () {});
      if (endRoomForAll) {
        await transport.updateRoom(roomId, { status: 'ended', activeScreenUid: '', memberCount: 0 }).catch(function () {});
      } else if (roomState && roomState.activeScreenUid === me.uid) {
        await transport.updateRoom(roomId, { activeScreenUid: '' }).catch(function () {});
      }
    }

    return {
      roomId: roomId,
      start: start,
      leave: leave,
      toggleMic: toggleMic,
      toggleCamera: toggleCamera,
      startScreenShare: startScreenShare,
      stopScreenShare: stopScreenShare,
      toggleHandRaise: toggleHandRaise,
      addBoardStroke: addBoardStroke,
      clearBoard: clearBoard,
      sendChat: sendChat,
      isClosed: function () { return closed; },
      getState: function () {
        return {
          room: roomState,
          me: Object.assign({}, me, { joinedAt: joinedAt }),
          participants: participantsList.slice(),
          messages: messagesList.slice(),
          board: boardStrokes.slice()
        };
      },
      setCallbacks: function (nextCbs) {
        Object.assign(callbacks, nextCbs || {});
      }
    };
  }

  return {
    STALE_MEMBER_MS: STALE_MEMBER_MS,
    DEFAULT_ICE_SERVERS: DEFAULT_ICE_SERVERS,
    generateRoomCode: generateRoomCode,
    normalizeRoomCode: normalizeRoomCode,
    normalizePomodoro: normalizePomodoro,
    computePomodoroRemainingSec: computePomodoroRemainingSec,
    createStudyRoomDoc: createStudyRoomDoc,
    normalizeParticipant: normalizeParticipant,
    filterActiveParticipants: filterActiveParticipants,
    canJoinStudyRoom: canJoinStudyRoom,
    shouldInitiateOffer: shouldInitiateOffer,
    normalizeStroke: normalizeStroke,
    createLocalSignalingTransport: createLocalSignalingTransport,
    createFirestoreSignalingTransport: createFirestoreSignalingTransport,
    createHybridSignalingTransport: createHybridSignalingTransport,
    createRoomRtcSession: createRoomRtcSession
  };
});
