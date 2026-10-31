/*
 * MTND — tạo đề theo MA TRẬN (từng câu có chủ đề, mức độ, bộ sinh) + dùng lại bài toán thực tế do AI sinh đã được quản trị duyệt.
 * Gắn vào backend trong trình duyệt bằng MTND.install(backend) (gọi ở static-boot.js, sau MTExt.install).
 * Routes: GET /api/nd/info · POST /api/nd/build
 */
(function (root) {
  'use strict';
  function HttpErr(status, msg) { var e = new Error(msg); e.status = status; return e; }
  var SECTION_ORDER = ['mcq', 'tf', 'short', 'essay'];

  function install(backend) {
    var db = backend.db, orig = backend.request, I = backend.internals;
    if (!I) return backend;
    var G = I.G, bank = I.bank;

    function info() {
      var gens = G.listGenerators().filter(function (g) { return g.grade === 12; });
      var rw = {};
      db.all("SELECT moderation m, type t, COUNT(*) n FROM questions WHERE origin='ai' AND problem_type='thuc-te' GROUP BY 1,2").forEach(function (r) { rw[r.m] = (rw[r.m] || 0) + r.n; });
      return { generators: gens, realWorld: rw };
    }

    function hash32(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

    function build(user, body) {
      var spec = body && body.spec;
      if (!spec || !Array.isArray(spec.sections) || !spec.sections.length) throw HttpErr(400, 'Thiếu ma trận đề.');
      var seed = Number.isFinite(Number(body.seed)) ? Number(body.seed) >>> 0 : Math.floor(Math.random() * 1e9);
      var used = new Set(), items = [], shortfalls = [], rows = {}, levelTotals = { 1: 0, 2: 0, 3: 0, 4: 0 }, typeTotals = {}, scoring = { mcq: 0.25, tf: [0, 0.1, 0.25, 0.5, 1], short: 0.5, essay: 1 };
      var pos = 0, usedIds = {};
      var secs = spec.sections.slice().sort(function (a, b) { return SECTION_ORDER.indexOf(a.type) - SECTION_ORDER.indexOf(b.type); });
      secs.forEach(function (sec) {
        if (SECTION_ORDER.indexOf(sec.type) < 0) throw HttpErr(400, 'Loại phần không hợp lệ: ' + sec.type);
        var each = Number(sec.pointEach); if (!(each > 0 && each <= 10)) each = sec.type === 'mcq' ? 0.25 : sec.type === 'tf' ? 1 : sec.type === 'short' ? 0.5 : 1;
        scoring[sec.type === 'tf' ? 'tf' : sec.type] = sec.type === 'tf' ? [0, 0.1 * each, 0.25 * each, 0.5 * each, each] : each;
        (sec.items || []).slice(0, 40).forEach(function (it) {
          var keys = (it.keys || []).filter(function (k) { return G.BY_KEY.has(k); });
          if (!keys.length) { shortfalls.push({ type: sec.type, missing: 1, reason: 'Câu ' + (it.no || '?') + ': chưa chọn bộ sinh phù hợp' }); return; }
          var level = Math.min(4, Math.max(1, Number(it.level) || 2));
          var h = hash32(seed + ':' + sec.type + ':' + (it.no || pos)), key = keys[h % keys.length];
          var g = G.BY_KEY.get(key), type = sec.type, lv = level;
          if (g.types.indexOf(type) < 0) { var alt = keys.filter(function (k) { return G.BY_KEY.get(k).types.indexOf(type) >= 0; })[0]; if (!alt) { shortfalls.push({ type: type, missing: 1, reason: 'Câu ' + (it.no || '?') + ': bộ sinh không hỗ trợ dạng ' + type }); return; } key = alt; g = G.BY_KEY.get(key); }
          if (g.levels.indexOf(lv) < 0) lv = g.levels.slice().sort(function (a, b) { return Math.abs(a - lv) - Math.abs(b - lv); })[0];
          var id = null, fromAI = false;
          if (it.rw && (type === 'mcq' || type === 'short') && (h % 100) < 70) {
            var cand = db.all("SELECT id,stem FROM questions WHERE origin='ai' AND problem_type='thuc-te' AND type=? AND moderation='approved' ORDER BY id", type).filter(function (r) { return !usedIds[r.id]; });
            if (cand.length) { id = cand[(h >>> 3) % cand.length].id; fromAI = true; }
          }
          if (!id) id = bank.makeQuestion(db, { key: key, type: type, level: lv, seed: (seed + pos * 104729) >>> 0 }, used);
          if (!id) { shortfalls.push({ type: type, missing: 1, reason: 'Câu ' + (it.no || '?') + ': không tạo được câu hỏi' }); return; }
          usedIds[id] = 1;
          var pts = type === 'tf' ? scoring.tf[4] : scoring[type];
          items.push({ id: id, type: type, level: lv, pts: pts });
          var topic = String(it.topic || g.title).slice(0, 140);
          var rowKey = g.lesson + '|' + topic;
          if (!rows[rowKey]) rows[rowKey] = { lesson: g.lesson, name: topic, cells: { 1: 0, 2: 0, 3: 0, 4: 0 }, total: 0 };
          rows[rowKey].cells[lv]++; rows[rowKey].total++; levelTotals[lv]++; typeTotals[type] = (typeTotals[type] || 0) + 1;
          pos++; void fromAI;
        });
      });
      if (!items.length) throw HttpErr(400, 'Không tạo được câu hỏi nào.');
      var matrix = { rows: Object.keys(rows).map(function (k) { return rows[k]; }), levelTotals: levelTotals, typeTotals: typeTotals, shortfalls: shortfalls, relaxed: [], total: items.length };
      var count = { mcq: 0, tf: 0, short: 0, essay: 0 }; items.forEach(function (x) { count[x.type]++; });
      var name = String(body.name || spec.title || 'Đề luyện thi').slice(0, 120);
      var dur = Math.min(240, Math.max(5, Math.round(Number(spec.durationMin) || 90)));
      var cfg = { name: name, purpose: 'midterm', grade: 12, lessons: [], problemTypes: [], count: count, levelMix: { 1: 0.3, 2: 0.4, 3: 0.3, 4: 0 }, durationMin: dur, mode: 'strict', realWorld: false, calculator: true, hints: false, sourcePref: 'generate', seed: seed, scoring: scoring, focusWeak: false, matrixSpec: { id: spec.id || null, title: spec.title || null, spec: spec } };
      var eid = db.tx(function () {
        var r = db.run('INSERT INTO generated_exams (user_id,name,config_json,matrix_json,mode,duration_min,version,parent_exam_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)', user.id, name, JSON.stringify(cfg), JSON.stringify(matrix), 'strict', dur, 1, null, Date.now());
        var id = Number(r.lastInsertRowid);
        items.forEach(function (it, i) { db.run('INSERT INTO generated_exam_items (exam_id,position,question_id,section,points) VALUES (?,?,?,?,?)', id, i + 1, it.id, it.type, it.pts); });
        return id;
      });
      var total = items.reduce(function (s, x) { return s + x.pts; }, 0);
      return { id: eid, matrix: matrix, maxScore: Math.round(total * 100) / 100 };
    }

    backend.request = async function (method, url, body) {
      var u = new URL(url, 'http://x');
      if (u.pathname.indexOf('/api/nd/') === 0) {
        var user = backend.currentUser && backend.currentUser();
        try {
          if (!user) throw HttpErr(401, 'Bạn cần đăng nhập.');
          if (method === 'GET' && u.pathname === '/api/nd/info') return { status: 200, json: info() };
          if (method === 'POST' && u.pathname === '/api/nd/build') return { status: 200, json: build(user, body || {}) };
          return { status: 404, json: { error: 'Không có chức năng này.' } };
        } catch (e) { return { status: e.status || 500, json: { error: e.message } }; }
      }
      var sm = method === 'POST' && /^\/api\/exams\/(\d+)\/similar$/.exec(u.pathname);
      if (sm) { // "Tạo phiên bản khác" của đề theo ma trận → ra lại đúng ma trận đó với số liệu mới
        var cu = backend.currentUser && backend.currentUser();
        var row = cu && db.get('SELECT name,config_json FROM generated_exams WHERE id=? AND user_id=?', Number(sm[1]), cu.id), cfg = null;
        try { cfg = row && JSON.parse(row.config_json); } catch (_) {}
        if (cfg && cfg.matrixSpec && cfg.matrixSpec.spec) { try { return { status: 200, json: build(cu, { spec: cfg.matrixSpec.spec, name: row.name }) }; } catch (e2) { return { status: e2.status || 500, json: { error: e2.message } }; } }
      }
      return orig(method, url, body);
    };
    backend.nd = { info: info, build: build };
    return backend;
  }
  root.MTND = { install: install };
})(typeof window !== 'undefined' ? window : globalThis);
