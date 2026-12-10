/*
 * Chế độ TĨNH (GitHub Pages): toàn bộ "máy chủ" chạy trong trình duyệt (SQLite WASM = sql.js).
 * - Dữ liệu người dùng lưu trong IndexedDB của trình duyệt này (không đồng bộ giữa các thiết bị; có xuất/nhập tệp).
 * - AI: chỉ qua cổng /ai của máy chủ (khóa Gemini do ADMIN dán ở trang Quản trị, người dùng dùng bằng mã truy cập được cấp). Không còn ô nhập khóa ở phía người dùng.
 * Tệp này chỉ được nạp trong bản build tĩnh (scripts/build-pages.js), trước main.js.
 */
(function () {
  'use strict';
  var BUILD = window.MT_BUILD || 'dev';
  var origFetch = window.fetch.bind(window);
  var backendP = null, backend = null, SQLref = null, saveTimer = null;
  var h = App.h;

  // ---------- IndexedDB ----------
  function idb() { return new Promise(function (res, rej) { var r = indexedDB.open('mathtutor', 1); r.onupgradeneeded = function () { r.result.createObjectStore('kv'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function idbOp(mode, fn) { return idb().then(function (db) { return new Promise(function (res, rej) { var tx = db.transaction('kv', mode); var rq = fn(tx.objectStore('kv')); tx.oncomplete = function () { res(rq && rq.result); }; tx.onerror = function () { rej(tx.error); }; }); }); }
  var idbGet = function (k) { return idbOp('readonly', function (s) { return s.get(k); }); };
  var idbSet = function (k, v) { return idbOp('readwrite', function (s) { return s.put(v, k); }); };
  var idbDel = function (k) { return idbOp('readwrite', function (s) { return s.delete(k); }); };

  // ---------- Cấu hình AI (localStorage) ----------
  var ENV = { AI_PROVIDER: 'none', AI_RATE_PER_MINUTE: '20', AI_TIMEOUT_MS: '60000', AI_MAX_OUTPUT_TOKENS: '8192', AI_DAILY_LIMIT_PER_USER: '200', AI_DAILY_LIMIT_GLOBAL: '100000' };
  try { localStorage.removeItem('mt_ai'); } catch (_) { /* xóa khóa cũ (nếu có) mà phiên bản trước từng lưu trong trình duyệt */ }
  var PROXY = null, NEEDS_CODE = false, CODE_OK = false, CODE_LABEL = '', PROBE = '';
  function proxyUrl() {
    var cfg = window.MT_CONFIG || {};
    if (cfg.aiProxyUrl) return cfg.aiProxyUrl;
    if (cfg.apiBaseUrl && /^https?:\/\//i.test(cfg.apiBaseUrl)) {
      return cfg.apiBaseUrl.replace(/\/+$/, '') + '/ai';
    }
    return new URL('ai', document.baseURI).href;
  }
  function getCode() { try { return localStorage.getItem('mt_ai_code') || ''; } catch (_) { return ''; } }
  function applyAi() {
    ENV.AI_API_KEY = ''; ENV.AI_MODEL = ''; ENV.AI_BASE_URL = ''; ENV.AI_REASON = '';
    if (PROXY && (!NEEDS_CODE || CODE_OK)) { ENV.AI_PROVIDER = 'proxy'; ENV.AI_PROXY_URL = PROXY; ENV.AI_ACCESS_CODE = getCode(); return; }
    ENV.AI_PROVIDER = 'none'; ENV.AI_PROXY_URL = ''; ENV.AI_ACCESS_CODE = '';
    ENV.AI_REASON = PROXY && NEEDS_CODE ? 'Gia sư AI chỉ dành cho người được quản trị viên cấp mã truy cập. Hãy nhập mã ở khung bên dưới.' : PROBE || 'Quản trị viên chưa bật AI.';
  }
  // Dò cổng AI (cùng địa chỉ trang: /ai, hoặc MT_CONFIG.aiProxyUrl) và kiểm tra mã đã lưu.
  async function probeAi() {
    PROXY = null; NEEDS_CODE = false; CODE_OK = false; CODE_LABEL = ''; PROBE = '';
    try {
      var code = getCode(); var pr = await origFetch(proxyUrl(), { cache: 'no-store', headers: code ? { 'x-access-code': code } : {} }); var pj = null; if (pr.ok) { try { pj = await pr.json(); } catch (_) { pj = null; } }
      if (!pj || !pj.ok) PROBE = 'Không tìm thấy cổng AI tại ' + proxyUrl() + ' (mã trả về ' + pr.status + '). Trang phải chạy trên Vercel với thư mục api/ và vercel.json (xem DEPLOY.md); máy chủ tĩnh thuần không có cổng này.';
      else if (!pj.ready) PROBE = 'Cổng AI đã chạy nhưng máy chủ chưa có khóa Gemini (hãy đặt biến GEMINI_API_KEY trên Vercel (hoặc dán khóa ở Quản trị → AI), rồi Redeploy).';
      if (pj && pj.ok && pj.ready) { PROXY = proxyUrl(); NEEDS_CODE = !!pj.requireCode; CODE_OK = !pj.requireCode || !!pj.valid; CODE_LABEL = pj.label || ''; }
    } catch (e) { PROBE = 'Không gọi được cổng AI (' + String((e && e.message) || e).slice(0, 60) + '). Kiểm tra mạng, tiện ích chặn quảng cáo hoặc địa chỉ aiProxyUrl trong config.js.'; }
    applyAi(); return { ready: !!PROXY, needsCode: NEEDS_CODE, valid: CODE_OK, label: CODE_LABEL };
  }
  applyAi();
  // Giao diện nhỏ cho trang Gia sư và trang Quản trị.
  window.MTAi = {
    url: proxyUrl,
    state: function () { return { ready: !!PROXY, needsCode: NEEDS_CODE, valid: CODE_OK, label: CODE_LABEL, hasCode: !!getCode() }; },
    recheck: probeAi,
    setCode: async function (c) { c = String(c || '').trim().toUpperCase(); try { localStorage.setItem('mt_ai_code', c); } catch (_) {} var s = await probeAi(); if (!s.valid) { try { localStorage.removeItem('mt_ai_code'); } catch (_) {} applyAi(); } return s; },
    clearCode: function () { try { localStorage.removeItem('mt_ai_code'); } catch (_) {} return probeAi(); }
  };

  // ---------- Khởi tạo backend ----------
  function loadBackend() {
    if (backendP) return backendP;
    backendP = (async function () {
      await probeAi();
      var SQL = await initSqlJs({ locateFile: function (f) { return 'vendor/sqljs/' + f + '?v=' + BUILD; } }); SQLref = SQL;
      var saved = null; try { saved = await idbGet('db'); } catch (e) { console.warn('IndexedDB không dùng được:', e); }
      var bytes;
      if (saved && saved.bytes) bytes = saved.bytes;
      else { var r = await origFetch('seed.db?v=' + BUILD); if (!r.ok) throw new Error('Không tải được seed.db (' + r.status + ')'); bytes = new Uint8Array(await r.arrayBuffer()); }
      backend = MTStatic.create(SQL, bytes, ENV);
      // Phần mở rộng (công thức, đánh giá, lộ trình, giám sát thi, đề chia sẻ): migration lặp an toàn, KHÔNG xóa dữ liệu cũ.
      if (window.MTExt) { try { window.MTExt.install(backend); } catch (e) { console.error('MTExt:', e); } }
      if (window.MTND) { try { window.MTND.install(backend); } catch (e) { console.error('MTND:', e); } }
      if (window.MTCustomMaterials) { try { window.MTCustomMaterials.installBackendRoutes(backend); } catch (e) { console.error('MTCustomMaterials:', e); } }
      if (!(saved && saved.bytes)) save();
      return backend;
    })();
    backendP.catch(function (e) { console.error(e); var m = document.getElementById('main'); if (m) m.textContent = 'Không khởi động được dữ liệu cục bộ: ' + e.message + '. Hãy tải lại trang (Ctrl+F5) hoặc xóa dữ liệu trang web.'; });
    return backendP;
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = null; if (!backend) return; idbSet('db', { bytes: backend.exportDb(), build: BUILD, at: Date.now() }).catch(function (e) { console.warn('Không lưu được:', e); }); }, 150);
  }
  function flush() { if (backend && saveTimer) { clearTimeout(saveTimer); saveTimer = null; try { idbSet('db', { bytes: backend.exportDb(), build: BUILD, at: Date.now() }); } catch (_) {} } }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });

  // ---------- Chặn fetch('/api/...') ----------
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url);
    if (typeof url === 'string' && url.indexOf('/api/') === 0 && !/^\/api\/(?:music|ai|cloud-delete)(?:$|[/?])/.test(url)) {
      var method = ((init && init.method) || 'GET').toUpperCase();
      return loadBackend().then(function (b) {
        var body; try { body = init && init.body ? JSON.parse(init.body) : undefined; } catch (_) { body = undefined; }
        return b.request(method, url, body);
      }).then(function (r) {
        if (method !== 'GET') save();
        return new Response(JSON.stringify(r.json), { status: r.status, headers: { 'Content-Type': 'application/json' } });
      });
    }
    return origFetch(input, init);
  };
  var mainEl = document.getElementById('main'); if (mainEl) mainEl.textContent = 'Đang tải dữ liệu…';

  // ---------- Trang in (/print/exam/ID) ----------
  var BASE = new URL('./', document.baseURI).href;
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href^="/print/"]'); if (!a) return;
    var m = /^\/print\/exam\/(\d+)(\?.*)?$/.exec(a.getAttribute('href')); if (!m) return;
    ev.preventDefault();
    var win = window.open('', '_blank'); if (!win) { App.toast('Trình duyệt chặn cửa sổ mới, hãy cho phép rồi thử lại.', 'err'); return; }
    loadBackend().then(function (b) {
      var q = Object.fromEntries(new URLSearchParams(m[2] || ''));
      var html = b.printHtml(m[1], q).replace(/(href|src)="\/(vendor|js)\//g, '$1="' + BASE + '$2/');
      win.document.open(); win.document.write(html); win.document.close();
    }).catch(function (e) { win.close(); App.toast(e.message, 'err'); });
  });

  // ---------- Trang Cài đặt ----------
  function download(name, bytes) { var u = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' })); var a = h('a', { href: u, download: name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 3000); }
  App.route('/settings', function () {
    var root = h('div'); root.appendChild(h('h1', null, 'Cài đặt (bản chạy trên trình duyệt)'));
    root.appendChild(h('div', { class: 'alert' }, 'Bản này chạy hoàn toàn trên trình duyệt của bạn: không có máy chủ, không có tài khoản. Dữ liệu học (đề, bài làm, tiến độ) lưu trong trình duyệt này, không tự đồng bộ sang thiết bị khác — hãy dùng "Xuất dữ liệu" để sao lưu.'));
    if (window.MTUserPalette) root.appendChild(h('div', { style: { maxWidth: '680px', marginTop: '12px' } }, MTUserPalette.card({ wide: true })));
    var file = h('input', { type: 'file', accept: '.db,application/octet-stream', style: { display: 'none' } });
    file.addEventListener('change', function () {
      var f = file.files[0]; if (!f) return; var rd = new FileReader();
      rd.onload = function () { var bytes = new Uint8Array(rd.result); try { MTStatic.create(SQLref, bytes, {}); } catch (e) { App.toast('Tệp không hợp lệ: ' + e.message, 'err'); return; } idbSet('db', { bytes: bytes, build: BUILD, at: Date.now() }).then(function () { location.reload(); }); };
      rd.readAsArrayBuffer(f);
    });
    root.appendChild(h('div', { class: 'card col', style: { marginTop: '12px' } }, h('h2', null, 'Dữ liệu học'),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn', onclick: function () { loadBackend().then(function (b) { download('mathtutor-du-lieu.db', b.exportDb()); }); } }, 'Xuất dữ liệu (.db)'),
        h('button', { type: 'button', class: 'btn', onclick: function () { file.click(); } }, 'Nhập dữ liệu (.db)'), file,
        h('button', { type: 'button', class: 'btn bad', onclick: function () { if (confirm('Xóa toàn bộ dữ liệu học trong trình duyệt này và tải lại dữ liệu mẫu?')) idbDel('db').then(function () { location.reload(); }); } }, 'Đặt lại dữ liệu')),
      h('p', { class: 'small muted' }, 'Phiên bản dữ liệu mẫu: ' + BUILD + '. Khi có bản cập nhật nội dung, bấm "Đặt lại dữ liệu" để nhận bộ câu hỏi mới (bài làm cũ sẽ mất nếu chưa xuất).')));
    return root;
  });
})();
