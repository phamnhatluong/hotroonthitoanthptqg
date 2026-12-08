/*
 * MTProfile — hồ sơ học sinh: TÊN, LỚP, TRƯỜNG. Tài khoản mới (và tài khoản cũ chưa có) phải điền rồi mới vào được web
 * (cổng nằm trong App.render của js/mt-auth.js). Hồ sơ lưu ở Firestore (userProfiles/{uid}) để quản trị xem được, có bản sao
 * trong localStorage để vào nhanh và dùng được khi chưa bật Firestore. Quản trị viên được miễn bắt buộc.
 */
(function () {
  'use strict';
  var h = App.h, P = window.MTProfile = {};
  var key = function (uid) { return 'mt_profile_' + uid; };
  function readLocal(uid) { try { return JSON.parse(localStorage.getItem(key(uid)) || 'null'); } catch (_) { return null; } }
  function writeLocal(uid, v) { try { localStorage.setItem(key(uid), JSON.stringify(v)); } catch (_) {} }
  function complete(p) { return !!(p && String(p.className || '').trim() && String(p.school || '').trim().length >= 2); }
  function cloudOn() { return !!(window.MTCloud && MTCloud.firebaseReady()); }
  function timeout(p, ms) { return new Promise(function (res, rej) { var t = setTimeout(function () { rej(new Error('Hết thời gian chờ Firestore')); }, ms); p.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); }); }); }
  function payload(u, p) { return { uid: u.uid, name: String(u.name || '').slice(0, 80), email: String(u.email || '').slice(0, 120), className: window.MTNorm ? MTNorm.cls(p.className).slice(0, 40) : String(p.className).slice(0, 40), school: String(p.school).slice(0, 100), createdAt: p.createdAt || Date.now(), lastLoginAt: Date.now() }; }


  // ---- Chuẩn hóa tên lớp/trường (js/mt-norm.js): các cách gõ khác nhau của cùng một lớp/trường được gộp thành một ----
  var knownCache = null, knownAt = 0;
  /** Danh sách tên trường chuẩn đã có trong hệ thống (lấy từ danh bạ công khai), để gợi ý và để khớp cách gõ mới vào tên có sẵn. */
  P.known = function () {
    if (knownCache && Date.now() - knownAt < 60000) return Promise.resolve(knownCache);
    if (!cloudOn() || !window.MTNorm) return Promise.resolve([]);
    return timeout(MTCloud.fsApi(), 4000).then(function (A) { return A.F.getDocs(A.F.query(A.F.collection(A.db, 'publicUsers'), A.F.limit(800))); })
      .then(function (snap) { var raws = snap.docs.map(function (d) { return d.data().school; }).filter(Boolean); knownCache = MTNorm.index(raws).names.map(function (n) { return n.name; }); knownAt = Date.now(); return knownCache; }).catch(function () { return []; });
  };
  /** Hồ sơ cũ gõ lộn xộn (vd "12a1", "thpt nguyen du") được tự sửa về dạng chuẩn ở lần đăng nhập sau. */
  function normalizeStored(u, rec) {
    if (!window.MTNorm || !rec || !complete(rec)) return Promise.resolve();
    return P.known().then(function (known) {
      var nc = MTNorm.cls(rec.className), ns = MTNorm.school(rec.school, known);
      if (nc === rec.className && ns === rec.school) return;
      var fixed = Object.assign({}, rec, { className: nc, school: ns }); writeLocal(u.uid, fixed); if (App.state.user && App.state.user.uid === u.uid) App.state.user.profile = fixed;
      if (cloudOn()) MTCloud.saveProfile(u.uid, payload(u, { className: nc, school: ns, createdAt: rec.createdAt })).catch(function () {});
    });
  }

  /** Gọi sau khi đăng nhập: xác định hồ sơ đã đủ lớp/trường chưa → u.profileOk. */
  P.load = function (u) {
    if (!u || !u.uid) return Promise.resolve();
    var local = readLocal(u.uid), isAdmin = u.role === 'admin';
    var bg = function (remote) { // đồng bộ nền: cập nhật lần đăng nhập gần nhất, đẩy hồ sơ cục bộ nếu Firestore chưa có
      if (!cloudOn()) return; var base = complete(remote) ? remote : local; if (!complete(base)) return;
      MTCloud.saveProfile(u.uid, payload(u, { className: base.className, school: base.school, createdAt: (remote && remote.createdAt) || (local && local.createdAt) })).then(function () { if (local && local.pendingSync) { local.pendingSync = false; writeLocal(u.uid, local); } }).catch(function () {});
    };
    if (complete(local)) { u.profile = local; u.profileOk = true; bg(null); normalizeStored(u, local); MTCloud.getProfile(u.uid).then(function (r) { if (complete(r) && (r.className !== local.className || r.school !== local.school)) { local = Object.assign({}, local, { className: r.className, school: r.school, createdAt: r.createdAt || local.createdAt }); writeLocal(u.uid, local); u.profile = local; } }).catch(function () {}); return Promise.resolve(); }
    if (!cloudOn()) { u.profile = local || {}; u.profileOk = isAdmin; return Promise.resolve(); }
    return timeout(MTCloud.getProfile(u.uid), 5000).then(function (r) {
      if (complete(r)) { writeLocal(u.uid, { className: r.className, school: r.school, createdAt: r.createdAt || Date.now() }); u.profile = r; u.profileOk = true; bg(r); normalizeStored(u, r); }
      else { u.profile = local || {}; u.profileOk = isAdmin; }
    }).catch(function () { u.profile = local || {}; u.profileOk = isAdmin; });
  };

  /** Lưu hồ sơ (tên, lớp, trường). Trả Promise<{synced:boolean}>. */
  P.save = function (u, v) {
    var name = String(v.name || '').trim(), cls = window.MTNorm ? MTNorm.cls(v.className) : String(v.className || '').trim(), sch = String(v.school || '').trim().replace(/\s+/g, ' ');
    if (name.length < 2) return Promise.reject(new Error('Hãy nhập họ tên (ít nhất 2 ký tự).'));
    if (!cls || cls.length > 20) return Promise.reject(new Error('Hãy nhập tên lớp (tối đa 20 ký tự), ví dụ 12A3.'));
    if (sch.length < 3 || sch.length > 80) return Promise.reject(new Error('Hãy nhập tên trường (3–80 ký tự), ví dụ THPT Nguyễn Du.'));
    return P.known().then(function (known) { return window.MTNorm ? MTNorm.school(sch, known) : sch; }).then(function (canonSchool) { return doSave(u, name, cls, canonSchool); });
  };
  function doSave(u, name, cls, sch) {
    var old = readLocal(u.uid), rec = { className: cls, school: sch, createdAt: (old && old.createdAt) || Date.now(), pendingSync: false };
    if (window.MT_CUR) window.MT_CUR.name = name;
    return App.api('PATCH', '/api/me', { name: name }).then(function (x) { App.state.user = x.user; if (cloudOn()) MTCloud.setDisplayName(name).catch(function () {}); }).catch(function () {}).then(function () {
      var cur = App.state.user || u; cur.name = String(name || cur.name || 'Học sinh');
      return (cloudOn() ? MTCloud.saveProfile(u.uid, payload(cur, rec)).then(function () { return true; }).catch(function () { rec.pendingSync = true; return false; }) : Promise.resolve(false));
    }).then(function (synced) {
      writeLocal(u.uid, rec); var cu = App.state.user; if (cu) { cu.profile = rec; cu.profileOk = true; }
      if (synced && window.MTSocial && MTSocial.api && MTSocial.ensurePublic) {
        MTSocial.api().then(function (A) { return MTSocial.ensurePublic(A); }).catch(function () {});
      }
      if (App.renderHeader) App.renderHeader();
      return { synced: synced };
    });
  }

  function fields(u, onDone, labelBtn) {
    var cur = u.profile || {};
    var name = h('input', { type: 'text', value: u.name || '', autocomplete: 'name', maxlength: 80, required: true, id: 'pf-name' });
    var cls = h('input', { type: 'text', value: cur.className || '', placeholder: 'Ví dụ: 12A3', maxlength: 20, required: true, id: 'pf-class', autocomplete: 'off' });
    var sch = h('input', { type: 'text', value: cur.school || '', placeholder: 'Ví dụ: THPT Nguyễn Du', maxlength: 80, required: true, id: 'pf-school', autocomplete: 'organization', list: 'pf-schools' });
    var dl = h('datalist', { id: 'pf-schools' }), hint = h('div', { class: 'small muted', 'aria-live': 'polite' }), known = [];
    function updHint() {
      if (!window.MTNorm || (!cls.value.trim() && !sch.value.trim())) { hint.textContent = ''; return; }
      var c = MTNorm.cls(cls.value), sc = sch.value.trim() ? MTNorm.school(sch.value, known) : '';
      hint.textContent = 'Sẽ được lưu là: ' + [c ? 'Lớp ' + c : '', sc].filter(Boolean).join(' · ') + ' (tự chuẩn hóa để cùng lớp/trường luôn được gộp chung)';
    }
    P.known().then(function (k) { known = k; k.forEach(function (n) { dl.appendChild(h('option', { value: n })); }); updHint(); });
    cls.addEventListener('input', updHint); sch.addEventListener('input', updHint); updHint();
    var msg = h('div', { class: 'small', role: 'alert', 'aria-live': 'polite' });
    var btn = h('button', { class: 'btn pri block', type: 'submit' }, labelBtn);
    var form = h('form', { class: 'col', novalidate: true, 'aria-label': 'Hồ sơ học sinh' }, App.field('Họ và tên', name), App.field('Lớp', cls), App.field('Trường', sch), dl, hint, msg, btn);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); msg.textContent = ''; msg.style.color = '';
      App.btnBusy(btn, function () { return P.save(u, { name: name.value, className: cls.value, school: sch.value }); }).then(function (r) { onDone(r); }).catch(function (er) { msg.style.color = 'var(--bad)'; msg.textContent = er.message; });
    });
    return form;
  }

  // Trang bắt buộc: #/setup
  App.route('/setup', function () {
    var u = App.state.user;
    var form = fields(u, function (r) { App.toast(r.synced ? 'Đã lưu hồ sơ. Chào mừng bạn!' : 'Đã lưu hồ sơ trên máy này (chưa đồng bộ lên hệ thống, sẽ thử lại lần đăng nhập sau).', r.synced ? 'ok' : 'warn'); App.go('#/'); }, 'Hoàn tất và vào web');
    return h('div', { class: 'auth' }, h('div', { class: 'auth-brand', style: { textAlign: 'center', fontWeight: 800, marginBottom: '8px' } }, 'MathTutor'), h('h1', { style: { textAlign: 'center' } }, 'Hoàn tất hồ sơ'), h('p', { class: 'muted', style: { textAlign: 'center' } }, 'Cho thầy cô biết bạn là ai: nhập họ tên, lớp và trường để vào web. Thông tin này chỉ thầy cô quản trị xem được.'), h('div', { class: 'card' }, form),
      h('p', { class: 'center' }, h('button', { class: 'btn sm', type: 'button', onclick: function () { MTAuth.signOut(); } }, 'Đăng xuất')));
  }, { auth: true });

  // Thẻ trong trang Tài khoản
  P.card = function () {
    var u = App.state.user, box = h('div', { class: 'card col' }, h('h2', { style: { margin: 0 } }, 'Hồ sơ học sinh'));
    var p = u.profile || {};
    box.appendChild(h('div', { class: 'small muted' }, p.className ? ('Lớp ' + p.className + ' · ' + p.school) : 'Chưa có lớp/trường.'));
    box.appendChild(fields(u, function (r) { App.toast(r.synced ? 'Đã lưu hồ sơ' : 'Đã lưu trên máy này (chưa đồng bộ được lên hệ thống)', r.synced ? 'ok' : 'warn'); App.render(); }, 'Lưu hồ sơ'));
    return box;
  };
  P.complete = complete;
})();
