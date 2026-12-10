/*
 * MTSocial — phần "mạng xã hội" dùng chung cho diễn đàn/trò chuyện (tham khảo ý tưởng chức năng của dự án Koobekaf, viết lại cho web này):
 *   • tiện ích Firestore (api, me, users), ảnh (chọn → thu nhỏ → tải lên Cloudinary), avatar, bong bóng chat, xem ảnh phóng to
 *   • Thông báo (chuông ở thanh trên): bình luận, trả lời, lượt thích — lưu ở notifications/<uid>/items
 *   • Trang cá nhân #/u/:uid (ảnh đại diện, ảnh bìa, giới thiệu, tab Bài viết / Giới thiệu / Ảnh)
 *   • Hộp chat nổi (góc phải dưới) vào Phòng chung ở mọi trang
 * Khác với bản gốc: đăng nhập thật bằng Firebase Auth, nội dung hiển thị qua MDRender (không chèn HTML), ảnh thu nhỏ rồi lưu ở Cloudinary của CHÍNH web này.
 */
(function () {
  'use strict';
  var h = App.h, S = window.MTSocial = { mine: {}, dmBadge: 0 };
  var subs = [];
  S.sub = function (fn) { subs.push(fn); };
  S.cleanup = function () { subs.splice(0).forEach(function (f) { try { f(); } catch (_) {} }); };
  window.addEventListener('hashchange', function () { if (!/^#\/(chat|forum|u\/)/.test(location.hash)) S.cleanup(); });

  // ---------------- tiện ích ----------------
  S.api = function () { if (!(window.MTCloud && MTCloud.firebaseReady())) return Promise.reject(new Error('Chưa cấu hình Firebase.')); return MTCloud.init().then(function () { return MTCloud.fsApi(); }); };
  S.fe = function (e) { if (e && e.code === 'permission-denied') return new Error('Firestore từ chối. Hãy chắc chắn quy tắc mới (firestore.rules) đã được Publish và tài khoản không bị cấm.'); return e instanceof Error ? e : new Error(String(e)); };
  S.docs = function (snap) { return snap.docs.map(function (d) { return Object.assign({ id: d.id, ref: d.ref }, d.data()); }); };
  S.fail = function (e) { return h('div', { class: 'alert bad', role: 'alert' }, S.fe(e).message); };
  S.me = function () { var u = App.state.user, p = u.profile || {}; return { uid: u.uid, name: String(u.name || (u.email || '').split('@')[0] || 'Ẩn danh').slice(0, 80), className: String(p.className || '').slice(0, 40), school: String(p.school || '').slice(0, 100), admin: u.role === 'admin', avatar: S.mine.avatarUrl || '' }; };
  function two(n) { return (n < 10 ? '0' : '') + n; }
  S.hm = function (ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); };
  S.ago = function (ms) { if (!ms) return ''; var s = Math.floor((Date.now() - ms) / 1000); if (s < 60) return 'vừa xong'; if (s < 3600) return Math.floor(s / 60) + ' phút trước'; if (s < 86400) return Math.floor(s / 3600) + ' giờ trước'; if (s < 604800) return Math.floor(s / 86400) + ' ngày trước'; return new Date(ms).toLocaleDateString('vi-VN'); };
  S.who = function (x) { return (x.name || 'Ẩn danh') + (x.className ? ' · ' + x.className : ''); };
  var last = {}; S.wait = function (key, ms) { var n = Date.now(); if (n - (last[key] || 0) < ms) return Math.ceil((ms - (n - last[key])) / 1000); last[key] = n; return 0; };
  S.isUrl = function (u) { return typeof u === 'string' && /^https:\/\//.test(u); };

  var pubSig = null, usersCache = null, usersAt = 0;
  S.ensurePublic = function (A) {
    var m = S.me(), sig = [m.name, m.className, m.school].join('|'); if (pubSig === sig) return Promise.resolve();
    var ref = A.F.doc(A.db, 'publicUsers', m.uid);
    return A.F.getDoc(ref).then(function (d) { S.mine = d.exists() ? d.data() : {}; }).catch(function () {}).then(function () {
      return A.F.setDoc(ref, { uid: m.uid, name: m.name, className: window.MTNorm ? MTNorm.cls(m.className) : m.className, school: window.MTNorm ? MTNorm.schoolLocal(m.school) : m.school, updatedAt: Date.now() }, { merge: true }).then(function () { pubSig = sig; }).catch(function () {});
    });
  };
  S.users = function (A) { if (usersCache && Date.now() - usersAt < 60000) return Promise.resolve(usersCache); return A.F.getDocs(A.F.query(A.F.collection(A.db, 'publicUsers'), A.F.limit(800))).then(function (s) { usersCache = S.docs(s); usersAt = Date.now(); return usersCache; }); };
  S.isBanned = function (A) { return A.F.getDoc(A.F.doc(A.db, 'bans', S.me().uid)).then(function (d) { return d.exists(); }).catch(function () { return false; }); };

  // ---------------- ảnh đại diện (chữ cái hoặc ảnh) ----------------
  S.ava = function (u, size) {
    size = size || 36; var url = u && (u.avatarUrl || u.avatar), name = (u && u.name) || '?', c = 0; for (var i = 0; i < name.length; i++) c = (c * 31 + name.charCodeAt(i)) % 360;
    var el = h('span', { class: 'sa', style: { width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.42) + 'px', background: 'hsl(' + c + ',55%,45%)' } }, name.charAt(0).toUpperCase());
    if (S.isUrl(url)) { var im = h('img', { src: url, alt: '', loading: 'lazy' }); im.addEventListener('error', function () { im.remove(); }); el.appendChild(im); }
    return el;
  };
  S.nameLink = function (x) { return h('a', { class: 'sname', href: '#/u/' + x.uid }, S.who(x)); };

  // ---------------- chọn / thu nhỏ / tải ảnh ----------------
  S.resize = function (file, o) {
    o = o || {}; var max = o.max || 1280, maxBytes = o.maxBytes || 600 * 1024;
    return new Promise(function (res, rej) {
      if (!/^image\//.test(file.type)) return rej(new Error('Hãy chọn một tệp ảnh.'));
      if (o.preserveGif && /^image\/gif$/i.test(file.type)) {
        if (file.size > 3.5 * 1024 * 1024) return rej(new Error('Ảnh GIF quá lớn (tối đa 3.5 MB).'));
        return res(file);
      }
      if (file.size > 12 * 1024 * 1024) return rej(new Error('Ảnh quá lớn (tối đa 12 MB).'));
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var sx = 0, sy = 0, sw = img.width, sh = img.height, ow, oh;
        if (o.ratio) { var r = o.ratio; if (sw / sh > r) { var nw = sh * r; sx = (sw - nw) / 2; sw = nw; } else { var nh = sw / r; sy = (sh - nh) / 2; sh = nh; } }
        var sc = Math.min(1, max / Math.max(sw, sh)); ow = Math.round(sw * sc); oh = Math.round(sh * sc);
        var c = document.createElement('canvas'); c.width = ow; c.height = oh; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, ow, oh); x.drawImage(img, sx, sy, sw, sh, 0, 0, ow, oh); URL.revokeObjectURL(url);
        var q = o.q || 0.85; (function enc() { c.toBlob(function (b) { if (!b) return rej(new Error('Không xử lý được ảnh.')); if (b.size > maxBytes && q > 0.45) { q -= 0.1; return enc(); } res(b); }, 'image/jpeg', q); })();
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Không đọc được ảnh này.')); };
      img.src = url;
    });
  };
  /** Mở hộp chọn ảnh (phải gọi trực tiếp trong sự kiện bấm). */
  S.pickImage = function (o) { return new Promise(function (res, rej) { var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = function () { var f = i.files && i.files[0]; if (!f) return rej(new Error('cancel')); S.resize(f, o).then(res, rej); }; i.click(); }); };
  S.upload = function (A, folder, blob, fixed) {
    var m = S.me();
    var isGif = blob && blob.type === 'image/gif';
    var name = fixed || ((Date.now() + '-' + Math.random().toString(36).slice(2, 7)) + (isGif ? '.gif' : '.jpg'));
    if (isGif && /\.jpg$/i.test(name)) name = name.replace(/\.jpg$/i, '.gif');
    return MTCloud.uploadImage(folder + '/' + m.uid + '/' + name, blob);
  };
  S.lightbox = function (url) {
    if (!S.isUrl(url) && !/^data:image\//.test(url)) return;
    var prev = document.activeElement;
    var closeBtn = h('button', { class: 'btn sm lightbox-x', type: 'button', 'aria-label': 'Đóng' }, App.icon('x'));
    var ov = h('div', { class: 'lightbox', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Xem ảnh', tabindex: -1 }, h('img', { src: url, alt: 'Ảnh phóng to' }), closeBtn);
    var close = function () { ov.remove(); document.removeEventListener('keydown', onk); if (prev && prev.focus) try { prev.focus({ preventScroll: true }); } catch (_) {} };
    var onk = function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'Tab') { e.preventDefault(); closeBtn.focus(); } };
    ov.addEventListener('click', close); document.addEventListener('keydown', onk); document.body.appendChild(ov); closeBtn.focus({ preventScroll: true });
  };
  S.imgEl = function (url, cls) { if (!S.isUrl(url) && !/^data:image\//.test(url)) return null; return h('img', { class: cls || 'post-img', src: url, alt: 'Ảnh đính kèm', loading: 'lazy', onclick: function (e) { e.stopPropagation(); S.lightbox(url); } }); };

  // bong bóng chat dùng chung (phòng chung, tin nhắn riêng, hộp chat nổi)
  S.bubble = function (m, o) {
    o = o || {}; var mine = m.uid === S.me().uid;
    var body = h('div', { class: 'msg-bubble' }); if (m.text) body.appendChild(App.mdInline(m.text)); if (m.imageUrl) body.appendChild(S.imgEl(m.imageUrl, 'msg-img'));
    var del = (mine || S.me().admin) && o.onDelete ? h('button', { class: 'linkbtn', type: 'button', onclick: function () { o.onDelete(m); } }, 'Xóa') : null;
    var rep = (!mine && o.onReport) ? h('button', { class: 'linkbtn', type: 'button', onclick: function () { o.onReport(m); } }, 'Báo cáo') : null;
    var el = h('div', { class: 'msg ' + (mine ? 'me' : 'other') }, (!mine && o.room) ? h('div', { class: 'msg-name small' }, S.nameLink(m)) : null, body, h('div', { class: 'msg-meta small muted' }, S.hm(m.createdAt), ' ', del, ' ', rep));
    if (!mine && o.room) { var row = h('div', { class: 'msg-row' }, S.ava(m, 28), el); return row; }
    return el;
  };

  // ---------------- thông báo ----------------
  S.notify = function (A, toUid, type, d) {
    if (!toUid || toUid === A.uid) return Promise.resolve(); var m = S.me();
    var payload = { type: type, fromUid: m.uid, fromName: m.name, postId: d.postId || '', postTitle: String(d.postTitle || '').slice(0, 160), preview: String(d.preview || '').slice(0, 200), createdAt: Date.now(), read: false };
    if (type === 'like' || type === 'like-comment') return A.F.setDoc(A.F.doc(A.db, 'notifications', toUid, 'items', type + '_' + m.uid + '_' + (d.key || d.postId)), payload).catch(function () {});
    return A.F.addDoc(A.F.collection(A.db, 'notifications', toUid, 'items'), payload).catch(function () {});
  };
  var N = { on: false, unsub: null, items: [], panel: null };
  function ntext(n) { var a = h('b', null, n.fromName || 'Ai đó'); var t = { comment: ' đã bình luận bài viết ', reply: ' đã trả lời bình luận của bạn trong bài ', like: ' đã thích bài viết ', 'like-comment': ' đã thích bình luận của bạn trong bài ' }[n.type] || ' đã tương tác với '; return h('span', null, a, t, h('i', null, '“' + (n.postTitle || '') + '”')); }
  function drawPanel() {
    if (!N.panel) return; App.clear(N.panel);
    var unread = N.items.filter(function (n) { return !n.read; });
    N.panel.appendChild(h('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderBottom: '1px solid var(--line)' } }, h('b', null, 'Thông báo'), unread.length ? h('button', { class: 'linkbtn', type: 'button', onclick: function () { unread.forEach(function (n) { n.ref && A0.F.updateDoc(n.ref, { read: true }).catch(function () {}); }); } }, 'Đánh dấu đã đọc tất cả') : null));
    if (!N.items.length) N.panel.appendChild(h('div', { class: 'muted', style: { padding: '18px', textAlign: 'center' } }, 'Chưa có thông báo.'));
    N.items.slice(0, 30).forEach(function (n) {
      N.panel.appendChild(h('button', { class: 'notif-item' + (n.read ? '' : ' unread'), type: 'button', onclick: function () { if (!n.read && n.ref) A0.F.updateDoc(n.ref, { read: true }).catch(function () {}); closePanel(); App.go('#/forum/post/' + n.postId); } },
        h('div', null, ntext(n)), n.preview ? h('div', { class: 'small muted' }, '“' + n.preview + '”') : null, h('div', { class: 'small muted' }, S.ago(n.createdAt))));
    });
  }
  var A0 = null, notifCleanup = null;
  function closePanel(refocus) {
    if (notifCleanup) { notifCleanup(); notifCleanup = null; }
    if (N.panel) { var trig = N.trigger; N.panel.remove(); N.panel = null; N.trigger = null; if (refocus && trig && trig.focus) try { trig.focus({ preventScroll: true }); } catch (_) {} }
  }
  function togglePanel(btn) {
    if (N.panel) return closePanel(true);
    N.trigger = btn;
    N.panel = h('div', { class: 'notif-panel card', role: 'dialog', 'aria-label': 'Thông báo', tabindex: -1 });
    document.body.appendChild(N.panel); drawPanel();
    var first = N.panel.querySelector('button'); (first || N.panel).focus({ preventScroll: true });
    var off = function (e) { if (N.panel && !N.panel.contains(e.target) && !btn.contains(e.target)) closePanel(false); };
    var onKey = function (e) { if (e.key === 'Escape') { e.preventDefault(); closePanel(true); } };
    notifCleanup = function () { document.removeEventListener('click', off, true); document.removeEventListener('keydown', onKey); };
    setTimeout(function () { document.addEventListener('click', off, true); document.addEventListener('keydown', onKey); }, 0);
  }
  function startNotif() {
    var u = App.state.user; if (N.on || !u || !u.uid || u.profileOk === false) return; N.on = true; N.uid = u.uid; N.fails = 0;
    S.api().then(function (A) {
      A0 = A; N.unsub = A.F.onSnapshot(A.F.query(A.F.collection(A.db, 'notifications', A.uid, 'items'), A.F.orderBy('createdAt', 'desc'), A.F.limit(40)), function (snap) { N.items = S.docs(snap); drawPanel(); }, function () { N.on = false; N.fails = (N.fails || 0) + 1; if (N.unsub) { N.unsub(); N.unsub = null; } });
    }).catch(function () { N.on = false; N.fails = (N.fails || 0) + 1; });
  }
  function stopNotif() { if (N.unsub) N.unsub(); N.unsub = null; N.on = false; N.items = []; closePanel(); }
  function bellIcon() { var ic = App.icon('alert'), sv = ic.querySelector('svg'); if (sv) sv.innerHTML = '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>'; return ic; }
  function ensureBell() {
    var hdr = document.getElementById('hdr'); if (!hdr || document.body.classList.contains('gate')) return;
    var cnt = N.items.filter(function (n) { return !n.read; }).length, bell = document.getElementById('mt-bell');
    if (!bell) { var first = hdr.querySelector('.hbtn'); if (!first) return; bell = h('button', { class: 'hbtn', id: 'mt-bell', type: 'button', 'aria-label': 'Thông báo', 'data-tip': 'Thông báo', onclick: function () { togglePanel(bell); } }, bellIcon()); first.parentNode.insertBefore(bell, first); }
    var b = bell.querySelector('.nav-badge'); if (cnt) { if (!b) { b = h('span', { class: 'nav-badge bell-badge' }); bell.appendChild(b); } b.textContent = cnt > 9 ? '9+' : String(cnt); } else if (b) b.remove();
  }

  // ---------------- hộp chat nổi ----------------
  var F = { open: false, unsub: null, box: null, fab: null, onKey: null };
  function ensureFab() {
    var u = App.state.user, inExam = document.body.classList.contains('focus') || /^#\/attempt\//.test(location.hash);
    var show = u && u.uid && u.profileOk !== false && !document.body.classList.contains('gate') && !inExam && !/^#\/(chat|room\/|world)/.test(location.hash);
    if (!show) { if (F.fab) { F.fab.style.display = 'none'; } if (F.box) closeMini(); return; }
    if (!F.fab) { F.fab = h('button', { id: 'mt-fab', class: 'fab', type: 'button', 'aria-label': 'Mở hộp chat nhanh', 'data-tip': 'Chat nhanh', onclick: function () { F.open ? closeMini(true) : openMini(); } }, App.icon('chat')); document.body.appendChild(F.fab); }
    F.fab.style.display = ''; var b = F.fab.querySelector('.nav-badge'); if (S.dmBadge > 0) { if (!b) { b = h('span', { class: 'nav-badge' }); F.fab.appendChild(b); } b.textContent = S.dmBadge > 9 ? '9+' : String(S.dmBadge); } else if (b) b.remove();
  }
  function closeMini(refocus) {
    F.open = false;
    if (F.onKey) { document.removeEventListener('keydown', F.onKey); F.onKey = null; }
    if (F.unsub) { F.unsub(); F.unsub = null; }
    if (F.box) { F.box.remove(); F.box = null; }
    if (refocus && F.fab && F.fab.focus) try { F.fab.focus({ preventScroll: true }); } catch (_) {}
  }
  function openMini() {
    F.open = true; var A; var list = h('div', { class: 'chat-msgs mini-msgs', role: 'log', 'aria-live': 'polite' }), ta = h('textarea', { rows: 1, maxlength: 500, placeholder: 'Nhắn cho mọi người…', 'aria-label': 'Tin nhắn nhanh' });
    var img = h('button', { class: 'btn sm', type: 'button', 'aria-label': 'Gửi ảnh', title: 'Gửi ảnh' }, App.icon('image')), send = h('button', { class: 'btn sm pri', type: 'button' }, 'Gửi');
    F.box = h('div', { class: 'mini-chat card', role: 'dialog', 'aria-label': 'Chat nhanh' }, h('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderBottom: '1px solid var(--line)' } }, h('b', null, '# Phòng chung'), h('span', { class: 'row', style: { gap: '8px' } }, h('a', { class: 'small', href: '#/chat', onclick: function () { closeMini(false); } }, 'Mở rộng'), h('button', { class: 'hbtn', type: 'button', style: { width: '32px', height: '32px' }, 'aria-label': 'Đóng', onclick: function () { closeMini(true); } }, App.icon('x')))), list, h('div', { class: 'chat-input' }, img, ta, send));
    document.body.appendChild(F.box);
    F.onKey = function (e) { if (e.key === 'Escape') { e.preventDefault(); closeMini(true); } };
    document.addEventListener('keydown', F.onKey);
    ta.focus({ preventScroll: true });
    function put(text, imageUrl) { var m = S.me(); var d = { uid: m.uid, name: m.name, className: m.className, avatar: m.avatar || '', text: text || '', createdAt: Date.now() }; if (imageUrl) d.imageUrl = imageUrl; return A.F.addDoc(A.F.collection(A.db, 'chatGeneral'), d); }
    function go() { var t = ta.value.trim(); if (!t || S.wait('msg', 800)) return; ta.value = ''; put(t.slice(0, 500)).catch(function (e) { App.toast(S.fe(e).message, 'err'); ta.value = t; }); }
    send.addEventListener('click', go); ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } });
    img.addEventListener('click', function () { S.pickImage({ max: 1024, maxBytes: 500 * 1024 }).then(function (b) { return S.upload(A, 'chat', b).then(function (url) { return put('', url); }); }).catch(function (e) { if (e.message !== 'cancel') App.toast(S.fe(e).message, 'err'); }); });
    S.api().then(function (a) {
      A = a; if (!F.open) return;
      F.unsub = A.F.onSnapshot(A.F.query(A.F.collection(A.db, 'chatGeneral'), A.F.orderBy('createdAt', 'desc'), A.F.limit(40)), function (snap) {
        var near = list.scrollHeight - list.scrollTop - list.clientHeight < 80 || !list.firstChild; App.clear(list);
        S.docs(snap).reverse().forEach(function (m) { list.appendChild(S.bubble(m, { room: true, onDelete: function (x) { A.F.deleteDoc(x.ref || A.F.doc(A.db, 'chatGeneral', x.id)).catch(function () {}); } })); });
        if (near) list.scrollTop = list.scrollHeight;
      }, function (e) { App.clear(list).appendChild(S.fail(e)); });
    }).catch(function (e) { App.clear(list).appendChild(S.fail(e)); });
  }

  // ---------------- đồng bộ theo sự kiện (không polling 1.2s liên tục) ----------------
  function syncSocialChrome() {
    var u = App.state.user;
    if (N.on && (!u || !u.uid || N.uid !== u.uid)) { stopNotif(); var ob = document.getElementById('mt-bell'); if (ob) ob.remove(); S.mine = {}; }
    if (u && u.uid) { if (!N.on && (N.fails || 0) < 3) startNotif(); ensureBell(); }
    ensureFab();
  }
  if (App.onHeaderRender) App.onHeaderRender(syncSocialChrome);
  window.addEventListener('hashchange', syncSocialChrome);
  setInterval(syncSocialChrome, 10000);

  // ---------------- trang cá nhân ----------------
  function profileBgKey(uid) { return 'mt_profile_bg_' + uid; }
  function normalizeBgObj(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.mode !== 'color' && raw.mode !== 'image') return null;
    var motions = (window.MTUserPalette && MTUserPalette.BG_MOTIONS)
      ? MTUserPalette.BG_MOTIONS.map(function (m) { return m.id; })
      : ['none', 'kenburns', 'drift', 'breathe', 'wave', 'aurora'];
    var motion = motions.indexOf(raw.motion) >= 0 ? raw.motion : 'none';
    return Object.assign({}, raw, { motion: motion });
  }
  function readProfileBg(uid, userDoc, isOwn) {
    var docBg = userDoc && normalizeBgObj(userDoc.profileBg);
    if (docBg) return docBg;
    if (!isOwn) return null;
    try {
      return normalizeBgObj(JSON.parse(localStorage.getItem(profileBgKey(uid)) || 'null'));
    } catch (_) { return null; }
  }
  function writeLocalProfileBg(uid, obj) {
    try {
      if (obj) localStorage.setItem(profileBgKey(uid), JSON.stringify(obj));
      else localStorage.removeItem(profileBgKey(uid));
    } catch (_) {}
  }
  function motionLabelFor(id) {
    var list = (window.MTUserPalette && MTUserPalette.BG_MOTIONS) || [
      { id: 'none', label: 'Tĩnh' }, { id: 'kenburns', label: 'Zoom điện ảnh' },
      { id: 'drift', label: 'Trôi nhẹ' }, { id: 'breathe', label: 'Hơi thở êm' },
      { id: 'wave', label: 'Sóng nghiêng' }, { id: 'aurora', label: 'Ánh sáng trôi' }
    ];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i].label;
    }
    return 'Tĩnh';
  }

  S.readLocalProfileBg = function (uid) {
    return readProfileBg(uid || S.me().uid, null, true);
  };

  S.openProfileBgModal = function (opts) {
    opts = opts || {};
    var M = S.me();
    var uid = opts.uid || M.uid;
    var displayName = opts.name || (opts.userDoc && opts.userDoc.name) || M.name || 'Trang cá nhân';
    var curBg = readProfileBg(uid, opts.userDoc, true) || { mode: 'color', color: '#DC2626', opacity: 0.92, blur: 1, scrim: 0.16, imageUrl: '', motion: 'none' };
    var mode = curBg.mode === 'image' ? 'image' : 'color';
    var pickedColor = curBg.color || '#DC2626';
    var pickedImg = curBg.imageUrl || '';
    var opacityVal = Number.isFinite(Number(curBg.opacity)) ? Number(curBg.opacity) : 0.92;
    var blurVal = Number.isFinite(Number(curBg.blur)) ? Number(curBg.blur) : 1;
    var motionVal = curBg.motion || 'none';
    var applyGlobal = false;

    var prev = h('div', { class: 'up-bg-preview', style: { minHeight: '104px' } });
    var prevImg = h('div', { class: 'up-bg-preview-img' });
    var prevCard = h('div', { class: 'up-bg-preview-card' }, h('b', null, displayName), h('small', null, 'Nền & chuyển động công khai khi mọi người vào trang cá nhân của bạn.'));
    prev.appendChild(prevImg); prev.appendChild(prevCard);

    var colorWrap = h('div', { class: 'up-bg-color-box col' });
    var clrPick = h('input', { type: 'color', value: pickedColor, 'aria-label': 'Chọn màu nền trang cá nhân' });
    var clrHex = h('input', { type: 'text', maxlength: 7, value: pickedColor, 'aria-label': 'Mã màu HEX' });
    var swRow = h('div', { class: 'up-bg-swatches' });
    var swList = (window.MTUserPalette && MTUserPalette.LAZI_BG_SWATCHES) || ['#DC2626', '#E11D48', '#1D4ED8', '#0F766E', '#059669', '#7C3AED', '#EA580C', '#0F172A'];
    var motionBtns = [];
    var btnCol, btnImg, imgWrap, blurWrap;

    function paintModalPreview() {
      prevImg.style.backgroundImage = (mode === 'image' && pickedImg) ? ('url("' + pickedImg.replace(/"/g, '\\"') + '")') : '';
      prevImg.style.backgroundColor = mode === 'color' ? pickedColor : '';
      prevImg.style.filter = mode === 'image' ? ('blur(' + blurVal + 'px)') : 'none';
      if (motionVal && motionVal !== 'none') prevImg.setAttribute('data-bg-motion', motionVal);
      else prevImg.removeAttribute('data-bg-motion');
      prevCard.style.opacity = String(opacityVal);
      colorWrap.hidden = mode !== 'color';
      imgWrap.hidden = mode !== 'image';
      blurWrap.hidden = mode !== 'image';
      btnCol.setAttribute('aria-pressed', String(mode === 'color'));
      btnImg.setAttribute('aria-pressed', String(mode === 'image'));
      motionBtns.forEach(function (mb) { mb.setAttribute('aria-pressed', String(mb.dataset.motion === motionVal)); });
    }

    clrPick.addEventListener('input', function () { pickedColor = clrPick.value.toUpperCase(); clrHex.value = pickedColor; paintModalPreview(); });
    clrHex.addEventListener('change', function () { if (/^#?[0-9a-f]{6}$/i.test(clrHex.value.trim())) { pickedColor = '#' + clrHex.value.trim().replace(/^#/, '').toUpperCase(); clrPick.value = pickedColor; paintModalPreview(); } });
    swList.forEach(function (hx) {
      swRow.appendChild(h('button', { type: 'button', class: 'up-bg-swatch', style: { background: hx }, 'aria-label': 'Chọn màu ' + hx, onclick: function () { pickedColor = hx; clrPick.value = hx; clrHex.value = hx; paintModalPreview(); } }));
    });
    colorWrap.appendChild(h('div', { class: 'up-bg-color-row row' }, clrPick, clrHex));
    colorWrap.appendChild(swRow);

    imgWrap = h('div', { class: 'col', style: { gap: '8px' } });
    var imgStatus = h('div', { class: 'small muted' }, pickedImg ? 'Đã có ảnh nền trang cá nhân.' : 'Chưa chọn ảnh (hỗ trợ JPG, PNG, WebP và ảnh GIF động).');
    var upBtn = h('button', { type: 'button', class: 'btn sm pri', onclick: function () {
      S.pickImage({ max: 1600, maxBytes: 520 * 1024, preserveGif: true }).then(function (blob) {
        imgStatus.textContent = 'Đang tải ảnh lên…';
        if (window.MTCloud && MTCloud.cloudinaryReady && MTCloud.cloudinaryReady()) {
          return (opts.api ? Promise.resolve(opts.api) : S.api().catch(function () { return null; })).then(function (A) {
            return S.upload(A, 'social', blob, 'profile-bg-' + Date.now() + (blob && blob.type === 'image/gif' ? '.gif' : '.jpg'));
          });
        }
        return new Promise(function (resolve) {
          var rd = new FileReader();
          rd.onload = function () { resolve(String(rd.result || '')); };
          rd.readAsDataURL(blob);
        });
      }).then(function (url) {
        pickedImg = url;
        mode = 'image';
        imgStatus.textContent = S.isUrl(url) ? 'Đã tải ảnh nền lên đám mây — mọi người đều thấy!' : 'Đã nạp ảnh nền trên máy (bật Cloudinary để người khác cũng thấy).';
        paintModalPreview();
      }).catch(function (e) {
        if (e && e.message !== 'cancel') {
          imgStatus.textContent = (e && e.message) || 'Không tải được ảnh.';
          App.toast(imgStatus.textContent, 'err');
        }
      });
    } }, App.icon('upload'), 'Chọn ảnh / GIF từ máy');
    imgWrap.appendChild(h('div', { class: 'row', style: { gap: '8px' } }, upBtn));
    imgWrap.appendChild(imgStatus);

    var motionList = (window.MTUserPalette && MTUserPalette.BG_MOTIONS) || [
      { id: 'none', label: 'Tĩnh' }, { id: 'kenburns', label: 'Zoom điện ảnh' },
      { id: 'drift', label: 'Trôi nhẹ' }, { id: 'breathe', label: 'Hơi thở êm' },
      { id: 'wave', label: 'Sóng nghiêng' }, { id: 'aurora', label: 'Ánh sáng trôi' }
    ];
    var motionRow = h('div', { class: 'up-opt-pills' });
    motionList.forEach(function (mItem) {
      var mb = h('button', { type: 'button', class: 'up-opt-pill', onclick: function () { motionVal = mItem.id; paintModalPreview(); } }, mItem.label);
      mb.dataset.motion = mItem.id;
      motionBtns.push(mb);
      motionRow.appendChild(mb);
    });

    var opLbl = h('strong', null, Math.round(opacityVal * 100) + '%');
    var opInp = h('input', { type: 'range', min: '25', max: '100', value: String(Math.round(opacityVal * 100)) });
    opInp.addEventListener('input', function () { opacityVal = Number(opInp.value) / 100; opLbl.textContent = Math.round(opacityVal * 100) + '%'; paintModalPreview(); });

    var blurLbl = h('strong', null, Math.round(blurVal) + 'px');
    var blurInp = h('input', { type: 'range', min: '0', max: '20', value: String(Math.round(blurVal)) });
    blurInp.addEventListener('input', function () { blurVal = Math.round(Number(blurInp.value)); blurLbl.textContent = blurVal + 'px'; paintModalPreview(); });
    blurWrap = h('div', { class: 'up-slider-row' }, h('div', { class: 'up-slider-head' }, h('span', null, 'Độ làm mờ ảnh (Blur)'), blurLbl), blurInp);

    var globChk = h('input', { type: 'checkbox' });
    globChk.addEventListener('change', function () { applyGlobal = globChk.checked; });

    btnCol = h('button', { type: 'button', class: 'up-opt-pill', onclick: function () { mode = 'color'; paintModalPreview(); } }, 'Màu nền (kiểu Lazi)');
    btnImg = h('button', { type: 'button', class: 'up-opt-pill', onclick: function () { mode = 'image'; paintModalPreview(); } }, 'Ảnh / GIF tải lên');

    var modalBody = h('div', { class: 'col', style: { gap: '10px' } },
      h('div', { class: 'up-opt-pills' }, btnCol, btnImg),
      prev,
      colorWrap,
      imgWrap,
      h('div', { class: 'col', style: { gap: '5px' } }, h('div', { class: 'up-sec-title' }, 'Chuyển động ảnh nền'), motionRow),
      h('div', { class: 'up-slider-row' }, h('div', { class: 'up-slider-head' }, h('span', null, 'Độ mờ khung trang'), opLbl), opInp),
      blurWrap,
      h('label', { class: 'row small', style: { gap: '8px', cursor: 'pointer' } }, globChk, 'Áp dụng luôn nền & chuyển động này cho toàn bộ trang web')
    );
    paintModalPreview();

    function persistPublicProfileBg(cfgObj) {
      var cloudPatch = (cfgObj && cfgObj.mode === 'image' && !S.isUrl(cfgObj.imageUrl)) ? null : cfgObj;
      if (cloudPatch === null && cfgObj && cfgObj.mode === 'image') {
        return Promise.resolve({ ok: false, localOnly: true });
      }
      if (window.MTCloud && MTCloud.saveProfileBg && MTCloud.firebaseReady && MTCloud.firebaseReady()) {
        return MTCloud.saveProfileBg(cloudPatch, { name: M.name, className: M.className, school: M.school })
          .then(function () { return { ok: true }; })
          .catch(function (err) { return { ok: false, err: err }; });
      }
      if (opts.api) {
        var A = opts.api;
        return A.F.setDoc(A.F.doc(A.db, 'publicUsers', uid), { uid: uid, name: M.name, className: M.className, school: M.school, profileBg: cloudPatch, updatedAt: Date.now() }, { merge: true })
          .then(function () { return { ok: true }; })
          .catch(function (err) { return { ok: false, err: err }; });
      }
      return Promise.resolve({ ok: false, localOnly: true });
    }

    App.modal('Nền & Chuyển động trang cá nhân', modalBody, [
      { label: 'Xóa nền', onclick: function (close) {
        writeLocalProfileBg(uid, null);
        if (S.mine) S.mine.profileBg = null;
        if (window.MTUserPalette && MTUserPalette.setProfileBackdrop && /^#\/u\//.test(location.hash)) {
          MTUserPalette.setProfileBackdrop(null);
        }
        persistPublicProfileBg(null).then(function () {
          close();
          if (opts.onSaved) opts.onSaved(null);
          else if (/^#\/u\//.test(location.hash)) App.render();
          App.toast('Đã gỡ nền trang cá nhân', 'ok');
        });
      } },
      { label: 'Hủy' },
      { label: 'Lưu nền', cls: 'pri', onclick: function (close) {
        if (mode === 'image' && !pickedImg) { App.toast('Hãy chọn ảnh trước khi lưu.', 'err'); return; }
        var cfgObj = mode === 'color'
          ? { mode: 'color', color: pickedColor, opacity: opacityVal, blur: 0, scrim: 0, motion: motionVal }
          : { mode: 'image', imageUrl: pickedImg, opacity: opacityVal, blur: blurVal, scrim: 0.16, motion: motionVal };
        writeLocalProfileBg(uid, cfgObj);
        if (S.mine) S.mine.profileBg = cfgObj;
        if (applyGlobal && window.MTUserPalette) {
          if (mode === 'color') MTUserPalette.setPalette({ bgMode: 'color', bgColor: pickedColor, bgOpacity: opacityVal, bgMotion: motionVal });
          else {
            if (/^data:image\//i.test(pickedImg)) MTUserPalette.setBackgroundImage(pickedImg);
            MTUserPalette.setPalette({ bgMode: 'image', bgOpacity: opacityVal, bgBlur: blurVal, bgMotion: motionVal });
          }
        }
        if (window.MTUserPalette && MTUserPalette.setProfileBackdrop && /^#\/u\//.test(location.hash)) {
          MTUserPalette.setProfileBackdrop(cfgObj);
        }
        persistPublicProfileBg(cfgObj).then(function (syncRes) {
          close();
          if (opts.onSaved) opts.onSaved(cfgObj);
          else if (/^#\/u\//.test(location.hash)) App.render();
          if (syncRes && syncRes.ok) {
            App.toast('Đã lưu nền & chuyển động trang cá nhân công khai!', 'ok');
          } else if (syncRes && syncRes.err && syncRes.err.code === 'permission-denied') {
            App.toast('Đã lưu trên máy này. Để người khác thấy nền khi vào trang của bạn, hãy Publish lại firestore.rules mới.', 'warn');
          } else {
            App.toast('Đã lưu nền trang cá nhân!', 'ok');
          }
        });
      } }
    ]);
  };

  App.route('/u/:id', function (p) {
    S.cleanup(); var M = S.me(), uid = p.id === 'me' ? M.uid : p.id, own = uid === M.uid;
    return S.api().then(function (A) {
      return S.ensurePublic(A).then(function () { return A.F.getDoc(A.F.doc(A.db, 'publicUsers', uid)); }).then(function (d) {
        var u = d.exists() ? d.data() : null;
        if (!u) return App.empty('user', 'Chưa có hồ sơ', 'Người này chưa mở Diễn đàn/Trò chuyện nên chưa có trang cá nhân.', h('a', { class: 'btn', href: '#/forum' }, 'Về diễn đàn'));

        var savedProfBg = readProfileBg(uid, u, own);
        if (window.MTUserPalette && MTUserPalette.setProfileBackdrop) {
          if (savedProfBg) MTUserPalette.setProfileBackdrop(savedProfBg);
          else MTUserPalette.setProfileBackdrop(null);
          var clearBackdrop = function () {
            if (window.MTUserPalette && MTUserPalette.setProfileBackdrop) MTUserPalette.setProfileBackdrop(null);
          };
          App.onLeave(clearBackdrop);
          S.sub(clearBackdrop);
        }

        var root = h('div', { class: 'profile' });
        var cover = h('div', { class: 'p-cover', style: S.isUrl(u.coverUrl) ? { backgroundImage: 'url("' + u.coverUrl + '")' } : {} });
        var avaEl = S.ava(u, 112);
        var avaBox = h('div', { class: 'p-ava' }, avaEl);
        var actions = h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } });
        var bioEl = h('p', { class: 'p-bio' }, u.bio || (own ? 'Hãy thêm vài dòng giới thiệu về bạn.' : ''));
        function save(patch) { return A.F.setDoc(A.F.doc(A.db, 'publicUsers', uid), Object.assign({ uid: uid, name: M.name, className: M.className, school: M.school, updatedAt: Date.now() }, patch), { merge: true }).then(function () { Object.assign(S.mine, patch); App.render(); }); }
        function openProfileBgModal() {
          S.openProfileBgModal({ uid: uid, userDoc: u, name: u.name, api: A });
        }

        var avaNode = avaBox;
        if (own) {
          var avaBtn = h('button', { class: 'btn sm', type: 'button', onclick: function () { S.pickImage({ max: 320, ratio: 1, maxBytes: 150 * 1024 }).then(function (b) { return S.upload(A, 'social', b, 'avatar-' + Date.now() + '.jpg'); }).then(function (url) { return save({ avatarUrl: url }); }).then(function () { App.toast('Đã đổi ảnh đại diện', 'ok'); }).catch(function (e) { if (e.message !== 'cancel') App.toast(S.fe(e).message, 'err'); }); } }, App.icon('user'), 'Ảnh đại diện');
          var bgBtn = h('button', { class: 'btn sm pri', type: 'button', onclick: openProfileBgModal }, App.icon('palette'), 'Đổi ảnh nền');
          avaNode = h('div', { class: 'p-ava-wrap' }, avaBox, h('div', { class: 'p-ava-quick' }, avaBtn, bgBtn));
          actions.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { S.pickImage({ max: 1200, ratio: 3, maxBytes: 400 * 1024 }).then(function (b) { return S.upload(A, 'social', b, 'cover-' + Date.now() + '.jpg'); }).then(function (url) { return save({ coverUrl: url }); }).then(function () { App.toast('Đã đổi ảnh bìa', 'ok'); }).catch(function (e) { if (e.message !== 'cancel') App.toast(S.fe(e).message, 'err'); }); } }, App.icon('image'), 'Ảnh bìa'));
          actions.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () {
            var ta = h('textarea', { rows: 4, maxlength: 500, 'aria-label': 'Giới thiệu' }); ta.value = u.bio || '';
            App.modal('Giới thiệu bản thân', h('div', { class: 'col' }, ta, h('div', { class: 'small muted' }, 'Tối đa 500 ký tự. Mọi người đã đăng nhập đều xem được.')), [{ label: 'Hủy' }, { label: 'Lưu', cls: 'pri', onclick: function (close) { save({ bio: ta.value.trim().slice(0, 500) }).then(close).catch(function (e) { App.toast(S.fe(e).message, 'err'); }); } }]);
          } }, App.icon('file'), 'Giới thiệu'));
        } else {
          actions.appendChild(h('a', { class: 'btn sm pri', href: '#/chat?dm=' + uid }, App.icon('chat'), 'Nhắn tin'));
        }

        root.appendChild(cover);
        if (!own && savedProfBg) {
          var bgShowing = true;
          var motionTag = savedProfBg.motion && savedProfBg.motion !== 'none'
            ? h('span', { class: 'tag ok' }, motionLabelFor(savedProfBg.motion))
            : null;
          var toggleBgBtn = h('button', { class: 'btn sm', type: 'button', onclick: function () {
            bgShowing = !bgShowing;
            if (window.MTUserPalette && MTUserPalette.setProfileBackdrop) {
              MTUserPalette.setProfileBackdrop(bgShowing ? savedProfBg : null);
            }
            toggleBgBtn.textContent = bgShowing ? 'Ẩn nền này' : 'Hiện nền này';
          } }, 'Ẩn nền này');
          root.appendChild(h('div', { class: 'p-bg-banner' },
            h('div', { class: 'p-bg-banner-meta' }, App.icon('palette'), h('span', null, 'Đang hiển thị nền trang cá nhân của ', h('b', null, u.name || 'người dùng')), motionTag),
            toggleBgBtn
          ));
        }
        root.appendChild(h('div', { class: 'p-head' }, avaNode, h('div', { class: 'p-info' }, h('h1', { style: { margin: 0 } }, u.name), h('div', { class: 'muted' }, [u.className ? 'Lớp ' + u.className : '', u.school || ''].filter(Boolean).join(' · ')), bioEl), actions));
        // các tab
        var tabs = h('div', { class: 'p-tabs', role: 'tablist' }), body = h('div', { class: 'p-body' }), posts = null, cur = 'posts';
        var TABS = [['posts', 'Bài viết'], ['about', 'Giới thiệu'], ['photos', 'Ảnh']];
        function drawTabs() { App.clear(tabs); TABS.forEach(function (t) { tabs.appendChild(h('button', { type: 'button', role: 'tab', 'aria-selected': cur === t[0] ? 'true' : 'false', class: 'p-tab' + (cur === t[0] ? ' on' : ''), onclick: function () { cur = t[0]; drawTabs(); draw(); } }, t[1])); }); }
        function draw() {
          App.clear(body); if (!posts) { body.appendChild(App.loading(2)); return; }
          if (cur === 'posts') { if (!posts.length) body.appendChild(App.empty('file', 'Chưa có bài viết', own ? 'Hãy đăng bài đầu tiên ở Diễn đàn.' : '')); posts.forEach(function (x) { body.appendChild(S.postCard(A, x, function () { load(); })); }); }
          else if (cur === 'photos') { var ph = posts.filter(function (x) { return S.isUrl(x.imageUrl); }); if (!ph.length) body.appendChild(App.empty('file', 'Chưa có ảnh', '')); var g = h('div', { class: 'p-photos' }); ph.forEach(function (x) { g.appendChild(h('a', { href: '#/forum/post/' + x.id, 'aria-label': x.title }, h('img', { src: x.imageUrl, alt: x.title, loading: 'lazy' }))); }); body.appendChild(g); }
          else { body.appendChild(h('div', { class: 'card col' }, h('h2', { style: { margin: 0 } }, 'Giới thiệu'), h('div', null, u.bio || 'Chưa có giới thiệu.'), h('div', { class: 'small muted' }, 'Lớp: ' + (u.className || '—') + ' · Trường: ' + (u.school || '—')), h('div', { class: 'small muted' }, posts.length + ' bài viết · ' + posts.filter(function (x) { return S.isUrl(x.imageUrl); }).length + ' ảnh'))); }
        }
        function load() { return A.F.getDocs(A.F.query(A.F.collection(A.db, 'forumPosts'), A.F.where('uid', '==', uid))).then(function (s) { posts = S.docs(s).sort(function (a, b) { return b.createdAt - a.createdAt; }); draw(); }).catch(function (e) { App.clear(body).appendChild(S.fail(e)); }); }
        if (window.MTEcoUI) MTEcoUI.profileCard(uid).then(function (c) { if (c) root.insertBefore(c, tabs); }).catch(function () {});
        root.appendChild(tabs); root.appendChild(body); drawTabs(); draw(); load(); return root;
      });
    }).catch(function (e) { return S.fail(e); });
  }, { auth: true });
})();
