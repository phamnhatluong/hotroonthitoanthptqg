/*
 * Diễn đàn + Trò chuyện (Firestore):
 *   #/forum, #/forum/post/:id   — đăng bài, bình luận (hỗ trợ **đậm** và công thức $x^2$), báo cáo, quản trị ghim/xóa
 *   #/chat                      — "Phòng chung" cho cả website + "Tin nhắn riêng" 1-1, thời gian thực, chấm xanh tin chưa đọc
 *   Quản trị → "Diễn đàn & chat": xử lý báo cáo, cấm/gỡ cấm người dùng, xóa bài.
 * Bộ sưu tập: forumPosts (+comments), chatGeneral, dmThreads (+messages), publicUsers, bans, forumReports — xem firestore.rules.
 * Quyền riêng tư: tin nhắn riêng chỉ hai người trong cuộc đọc được (quản trị viên KHÔNG đọc được). Nội dung hiển thị qua MDRender nên không chèn được HTML.
 */
(function () {
  'use strict';
  var h = App.h;
  var CATS = [['hoi-bai', 'Hỏi bài'], ['thao-luan', 'Thảo luận'], ['tai-lieu', 'Chia sẻ tài liệu'], ['thong-bao', 'Thông báo']];
  var last = { post: 0, comment: 0, msg: 0, report: 0 };
  var subs = [];
  function sub(fn) { subs.push(fn); }
  function cleanup() { subs.splice(0).forEach(function (f) { try { f(); } catch (_) {} }); }
  window.addEventListener('hashchange', function () { if (!/^#\/(chat|forum)/.test(location.hash)) cleanup(); });

  // ---------------- tiện ích ----------------
  function api() { if (!(window.MTCloud && MTCloud.firebaseReady())) return Promise.reject(new Error('Chưa cấu hình Firebase.')); return MTCloud.init().then(function () { return MTCloud.fsApi(); }); }
  function fe(e) { if (e && e.code === 'permission-denied') return new Error('Firestore từ chối. Hãy chắc chắn quy tắc mới (firestore.rules) đã được Publish và tài khoản không bị cấm.'); return e instanceof Error ? e : new Error(String(e)); }
  function me() { var u = App.state.user, p = u.profile || {}; return { uid: u.uid, name: String(u.name || (u.email || '').split('@')[0] || 'Ẩn danh').slice(0, 80), className: String(p.className || '').slice(0, 40), school: String(p.school || '').slice(0, 100), admin: u.role === 'admin' }; }
  function who(x) { return (x.name || 'Ẩn danh') + (x.className ? ' · ' + x.className : ''); }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function ago(ms) { if (!ms) return ''; var s = Math.floor((Date.now() - ms) / 1000); if (s < 60) return 'vừa xong'; if (s < 3600) return Math.floor(s / 60) + ' phút trước'; if (s < 86400) return Math.floor(s / 3600) + ' giờ trước'; if (s < 604800) return Math.floor(s / 86400) + ' ngày trước'; return new Date(ms).toLocaleDateString('vi-VN'); }
  function catName(k) { var c = CATS.filter(function (x) { return x[0] === k; })[0]; return c ? c[1] : k; }
  function tid(a, b) { return [a, b].sort().join('_'); }
  function docs(snap) { return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); }
  function wait(key, ms) { var n = Date.now(); if (n - last[key] < ms) return Math.ceil((ms - (n - last[key])) / 1000); last[key] = n; return 0; }
  function fail(e) { return h('div', { class: 'alert bad', role: 'alert' }, (fe(e)).message); }

  var pubSig = null, pubCache = null, pubAt = 0;
  function ensurePublic(A) {
    var m = me(), sig = [m.name, m.className, m.school].join('|'); if (pubSig === sig) return Promise.resolve();
    return A.F.setDoc(A.F.doc(A.db, 'publicUsers', m.uid), { uid: m.uid, name: m.name, className: m.className, school: m.school, updatedAt: Date.now() }, { merge: true }).then(function () { pubSig = sig; }).catch(function () {});
  }
  function users(A) {
    if (pubCache && Date.now() - pubAt < 60000) return Promise.resolve(pubCache);
    return A.F.getDocs(A.F.query(A.F.collection(A.db, 'publicUsers'), A.F.limit(800))).then(function (s) { pubCache = docs(s); pubAt = Date.now(); return pubCache; });
  }
  function isBanned(A) { return A.F.getDoc(A.F.doc(A.db, 'bans', me().uid)).then(function (d) { return d.exists(); }).catch(function () { return false; }); }
  function banNote() { return h('div', { class: 'alert warn', role: 'status' }, 'Tài khoản của bạn đang bị cấm đăng bài và nhắn tin. Bạn vẫn đọc được nội dung. Hãy liên hệ thầy cô nếu có nhầm lẫn.'); }
  function shell(title, extra) { return h('div', { class: 'page-head' }, h('div', null, h('h1', { style: { margin: 0 } }, title)), extra || null); }
  function report(A, kind, target) {
    var reason = h('select', { 'aria-label': 'Lý do' }, ['Nội dung không phù hợp', 'Quấy rối / xúc phạm', 'Spam / quảng cáo', 'Gian lận thi cử', 'Khác'].map(function (x) { return h('option', { value: x }, x); }));
    var note = h('textarea', { rows: 3, maxlength: 300, placeholder: 'Mô tả thêm (không bắt buộc)', 'aria-label': 'Ghi chú' });
    App.modal('Báo cáo nội dung', h('div', { class: 'col' }, App.field('Lý do', reason), App.field('Ghi chú', note)), [{ label: 'Hủy' }, { label: 'Gửi báo cáo', cls: 'pri', onclick: function (close) {
      if (wait('report', 15000)) { App.toast('Bạn vừa báo cáo, hãy chờ chút.', 'err'); return; }
      var m = me();
      A.F.addDoc(A.F.collection(A.db, 'forumReports'), { kind: kind, targetPath: target.path, postId: target.postId || '', targetUid: target.uid || '', preview: String(target.preview || '').slice(0, 200), reason: reason.value + (note.value ? ': ' + note.value.slice(0, 300) : ''), reporterUid: m.uid, reporterName: m.name, createdAt: Date.now() })
        .then(function () { close(); App.toast('Đã gửi báo cáo cho quản trị viên.', 'ok'); }).catch(function (e) { App.toast(fe(e).message, 'err'); });
    } }]);
  }

  // ================= DIỄN ĐÀN =================
  App.route('/forum', function () {
    cleanup(); var root = h('div'), listBox = h('div', { class: 'col', style: { gap: '10px' } }), M = me();
    var state = { cat: '', q: '', posts: [] };
    return api().then(function (A) {
      ensurePublic(A);
      var composer = h('div', { class: 'card col', style: { display: 'none', gap: '10px' } });
      var tools = h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap', alignItems: 'center' } });
      var newBtn = h('button', { class: 'btn pri', type: 'button', onclick: function () { composer.style.display = composer.style.display === 'none' ? 'flex' : 'none'; } }, '＋ Viết bài mới');
      root.appendChild(shell('Diễn đàn', newBtn));
      root.appendChild(h('p', { class: 'muted', style: { margin: '0 0 10px' } }, 'Hỏi bài, thảo luận, chia sẻ tài liệu. Bài viết hỗ trợ ', h('b', null, '**in đậm**'), ' và công thức như ', h('code', null, '$x^2+1$'), '. Hãy lịch sự và trung thực — vi phạm sẽ bị gỡ bài hoặc cấm đăng.'));
      // soạn bài
      var cat = h('select', { 'aria-label': 'Chuyên mục' }, CATS.filter(function (c) { return c[0] !== 'thong-bao' || M.admin; }).map(function (c) { return h('option', { value: c[0] }, c[1]); }));
      var title = h('input', { type: 'text', maxlength: 150, placeholder: 'Tiêu đề (ví dụ: Cách tìm GTLN của hàm trên đoạn?)', 'aria-label': 'Tiêu đề' });
      var body = h('textarea', { rows: 6, maxlength: 5000, placeholder: 'Nội dung bài viết…', 'aria-label': 'Nội dung' });
      var msg = h('div', { class: 'small', role: 'alert' });
      var send = h('button', { class: 'btn pri', type: 'button', onclick: function () {
        msg.textContent = ''; var t = title.value.trim(), b = body.value.trim();
        if (t.length < 3) { msg.textContent = 'Tiêu đề quá ngắn.'; return; } if (b.length < 5) { msg.textContent = 'Nội dung quá ngắn.'; return; }
        var w = wait('post', 20000); if (w) { msg.textContent = 'Bạn đăng nhanh quá, chờ ' + w + ' giây.'; return; }
        App.btnBusy(send, function () { return A.F.addDoc(A.F.collection(A.db, 'forumPosts'), { uid: M.uid, name: M.name, className: M.className, title: t.slice(0, 150), body: b.slice(0, 5000), category: cat.value, createdAt: Date.now(), commentCount: 0, pinned: false }); })
          .then(function () { title.value = ''; body.value = ''; composer.style.display = 'none'; App.toast('Đã đăng bài', 'ok'); load(); }).catch(function (e) { msg.textContent = fe(e).message; });
      } }, 'Đăng bài');
      composer.appendChild(h('div', { class: 'grid g2' }, App.field('Chuyên mục', cat), App.field('Tiêu đề', title))); composer.appendChild(App.field('Nội dung', body)); composer.appendChild(msg); composer.appendChild(h('div', null, send));
      isBanned(A).then(function (b) { if (b) { newBtn.disabled = true; root.insertBefore(banNote(), composer); } });
      root.appendChild(composer);
      // bộ lọc
      var chips = h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } });
      function drawChips() { App.clear(chips); [['', 'Tất cả']].concat(CATS).forEach(function (c) { chips.appendChild(h('button', { type: 'button', class: 'btn sm' + (state.cat === c[0] ? ' pri' : ''), onclick: function () { state.cat = c[0]; drawChips(); draw(); } }, c[1])); }); }
      var q = h('input', { type: 'search', placeholder: 'Tìm bài viết…', 'aria-label': 'Tìm bài viết', style: { maxWidth: '260px' } }); q.addEventListener('input', function () { state.q = q.value.trim().toLowerCase(); draw(); });
      var refresh = h('button', { class: 'btn sm', type: 'button', onclick: function () { load(); } }, 'Làm mới');
      tools.appendChild(chips); tools.appendChild(q); tools.appendChild(refresh); root.appendChild(tools); root.appendChild(h('div', { style: { height: '10px' } })); root.appendChild(listBox);
      drawChips();
      function draw() {
        App.clear(listBox);
        var ps = state.posts.filter(function (p) { return (!state.cat || p.category === state.cat) && (!state.q || (p.title + ' ' + p.body + ' ' + p.name).toLowerCase().indexOf(state.q) >= 0); });
        ps.sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.createdAt - a.createdAt; });
        if (!ps.length) { listBox.appendChild(App.empty('file', 'Chưa có bài viết', 'Hãy là người đăng bài đầu tiên.')); return; }
        ps.forEach(function (p) {
          var snippet = String(p.body || '').replace(/\s+/g, ' ').slice(0, 160);
          listBox.appendChild(h('a', { class: 'card forum-card lift', href: '#/forum/post/' + p.id },
            h('div', { class: 'row', style: { gap: '8px', alignItems: 'center', flexWrap: 'wrap' } }, p.pinned ? h('span', { class: 'tag warn' }, '📌 Ghim') : null, h('span', { class: 'tag' }, catName(p.category))),
            h('div', { class: 'forum-title' }, p.title), h('div', { class: 'muted small' }, snippet + (p.body && p.body.length > 160 ? '…' : '')),
            h('div', { class: 'row small muted', style: { gap: '12px', flexWrap: 'wrap' } }, h('span', null, who(p)), h('span', null, ago(p.createdAt)), h('span', null, '💬 ' + (p.commentCount || 0)))));
        });
      }
      function load() { App.clear(listBox).appendChild(App.loading(3)); return A.F.getDocs(A.F.query(A.F.collection(A.db, 'forumPosts'), A.F.orderBy('createdAt', 'desc'), A.F.limit(150))).then(function (s) { state.posts = docs(s); draw(); }).catch(function (e) { App.clear(listBox).appendChild(fail(e)); }); }
      load(); return root;
    }).catch(function (e) { return fail(e); });
  }, { auth: true });

  App.route('/forum/post/:id', function (p) {
    cleanup(); var M = me(), root = h('div');
    return api().then(function (A) {
      var pref = A.F.doc(A.db, 'forumPosts', p.id);
      return A.F.getDoc(pref).then(function (d) {
        if (!d.exists()) return App.empty('file', 'Bài viết không tồn tại', 'Có thể bài đã bị xóa.', h('a', { class: 'btn', href: '#/forum' }, 'Về diễn đàn'));
        var post = Object.assign({ id: d.id }, d.data());
        root.appendChild(h('a', { class: 'small', href: '#/forum' }, '← Diễn đàn'));
        var actions = h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } });
        if (post.uid !== M.uid) actions.appendChild(h('a', { class: 'btn sm', href: '#/chat?dm=' + post.uid }, '✉ Nhắn riêng'));
        actions.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { report(A, 'post', { path: 'forumPosts/' + post.id, postId: post.id, uid: post.uid, preview: post.title }); } }, '⚑ Báo cáo'));
        if (post.uid === M.uid || M.admin) actions.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () {
          App.modal('Xóa bài viết?', h('p', null, 'Bài và các bình luận sẽ không còn hiển thị. Không thể hoàn tác.'), [{ label: 'Hủy' }, { label: 'Xóa', cls: 'pri', onclick: function (close) { A.F.deleteDoc(pref).then(function () { close(); App.toast('Đã xóa bài', 'ok'); App.go('#/forum'); }).catch(function (e) { App.toast(fe(e).message, 'err'); }); } }]);
        } }, 'Xóa'));
        if (M.admin) actions.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { A.F.setDoc(pref, { pinned: !post.pinned }, { merge: true }).then(function () { App.toast(post.pinned ? 'Đã bỏ ghim' : 'Đã ghim bài', 'ok'); App.render(); }).catch(function (e) { App.toast(fe(e).message, 'err'); }); } }, post.pinned ? 'Bỏ ghim' : 'Ghim'));
        root.appendChild(h('div', { class: 'card col', style: { gap: '10px', marginTop: '8px' } }, h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } }, post.pinned ? h('span', { class: 'tag warn' }, '📌 Ghim') : null, h('span', { class: 'tag' }, catName(post.category))),
          h('h1', { style: { margin: 0, fontSize: '1.5rem' } }, post.title), h('div', { class: 'muted small' }, who(post) + ' · ' + App.dt(post.createdAt)), App.md(post.body, 'forum-body'), actions));
        // bình luận
        var list = h('div', { class: 'col', style: { gap: '8px' } }), cnt = h('h2', { style: { margin: '18px 0 8px' } }, 'Bình luận');
        root.appendChild(cnt); root.appendChild(list);
        var un = A.F.onSnapshot(A.F.query(A.F.collection(A.db, 'forumPosts', post.id, 'comments'), A.F.orderBy('createdAt', 'asc'), A.F.limit(300)), function (snap) {
          var cs = docs(snap); cnt.textContent = 'Bình luận (' + cs.length + ')'; App.clear(list);
          if (!cs.length) list.appendChild(h('div', { class: 'muted' }, 'Chưa có bình luận nào.'));
          cs.forEach(function (c) {
            var row = h('div', { class: 'card forum-comment' }, h('div', { class: 'row small muted', style: { gap: '10px', flexWrap: 'wrap', alignItems: 'center' } }, h('b', null, who(c)), h('span', null, ago(c.createdAt)),
              c.uid !== M.uid ? h('a', { href: '#/chat?dm=' + c.uid }, '✉') : null,
              h('button', { class: 'linkbtn', type: 'button', onclick: function () { report(A, 'comment', { path: 'forumPosts/' + post.id + '/comments/' + c.id, postId: post.id, uid: c.uid, preview: c.body }); } }, 'Báo cáo'),
              (c.uid === M.uid || M.admin) ? h('button', { class: 'linkbtn', type: 'button', onclick: function () { A.F.deleteDoc(A.F.doc(A.db, 'forumPosts', post.id, 'comments', c.id)).catch(function (e) { App.toast(fe(e).message, 'err'); }); } }, 'Xóa') : null), App.md(c.body));
            list.appendChild(row);
          });
        }, function (e) { App.clear(list).appendChild(fail(e)); });
        sub(un);
        var box = h('textarea', { rows: 3, maxlength: 2000, placeholder: 'Viết bình luận… (hỗ trợ công thức $x^2$)', 'aria-label': 'Bình luận' }), msg = h('div', { class: 'small', role: 'alert' });
        var send = h('button', { class: 'btn pri', type: 'button', onclick: function () {
          msg.textContent = ''; var t = box.value.trim(); if (t.length < 1) return; var w = wait('comment', 4000); if (w) { msg.textContent = 'Chờ ' + w + ' giây rồi gửi tiếp.'; return; }
          App.btnBusy(send, function () {
            return A.F.addDoc(A.F.collection(A.db, 'forumPosts', post.id, 'comments'), { uid: M.uid, name: M.name, className: M.className, body: t.slice(0, 2000), createdAt: Date.now() })
              .then(function () { return A.F.updateDoc(pref, { commentCount: A.F.increment(1), lastCommentAt: Date.now() }).catch(function () {}); });
          }).then(function () { box.value = ''; }).catch(function (e) { msg.textContent = fe(e).message; });
        } }, 'Gửi bình luận');
        var form = h('div', { class: 'card col', style: { gap: '8px', marginTop: '10px' } }, box, msg, h('div', null, send)); root.appendChild(form);
        isBanned(A).then(function (b) { if (b) { form.insertBefore(banNote(), box); send.disabled = true; box.disabled = true; } });
        return root;
      });
    }).catch(function (e) { return fail(e); });
  }, { auth: true });

  // ================= TRÒ CHUYỆN =================
  var W = { threads: [], on: false, unsub: null, listeners: [], badge: 0 };
  function unreadOf(t, uid) { return t.lastAt && t.lastFrom !== uid && t.lastAt > ((t.reads && t.reads[uid]) || 0); }
  function startWatch() {
    var u = App.state.user; if (W.on || !u || !u.uid || u.profileOk === false || !window.MTCloud || !MTCloud.firebaseReady()) return;
    W.on = true;
    api().then(function (A) {
      W.unsub = A.F.onSnapshot(A.F.query(A.F.collection(A.db, 'dmThreads'), A.F.where('members', 'array-contains', A.uid)), function (snap) {
        W.threads = docs(snap).sort(function (a, b) { return (b.lastAt || 0) - (a.lastAt || 0); });
        W.badge = W.threads.filter(function (t) { return unreadOf(t, A.uid); }).length; W.listeners.forEach(function (f) { try { f(); } catch (_) {} });
      }, function () { W.on = false; if (W.unsub) { W.unsub(); W.unsub = null; } W.fails = (W.fails || 0) + 1; });
    }).catch(function () { W.on = false; });
  }
  function stopWatch() { if (W.unsub) W.unsub(); W.unsub = null; W.on = false; W.threads = []; W.badge = 0; }
  setInterval(function () {
    var u = App.state.user;
    if (u && u.uid) { if (!W.on && (W.fails || 0) < 3) startWatch(); } else if (W.on) stopWatch();
    document.querySelectorAll('a[href="#/chat"]').forEach(function (a) { var b = a.querySelector('.nav-badge'); if (W.badge > 0) { if (!b) { b = document.createElement('span'); b.className = 'nav-badge'; a.appendChild(b); } b.textContent = W.badge > 9 ? '9+' : String(W.badge); } else if (b) b.remove(); });
  }, 1500);

  App.route('/chat', function (p, q) {
    cleanup(); var M = me();
    return api().then(function (A) {
      ensurePublic(A); startWatch();
      var wrap = h('div', { class: 'chat-wrap' }), side = h('div', { class: 'chat-side card' }), main = h('div', { class: 'chat-main card' });
      var cur = { kind: null, other: null }, unMsg = null, banned = false;
      wrap.appendChild(side); wrap.appendChild(main);
      var sideTop = h('div', { class: 'chat-side-top' }), sideList = h('div', { class: 'chat-list' });
      side.appendChild(h('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' } }, h('h2', { style: { margin: 0, fontSize: '1.1rem' } }, 'Trò chuyện'),
        h('button', { class: 'btn sm pri', type: 'button', onclick: newDm }, '＋ Tin nhắn mới'))); side.appendChild(sideList);
      var head = h('div', { class: 'chat-head' }), msgs = h('div', { class: 'chat-msgs', role: 'log', 'aria-live': 'polite' }), inputRow = h('div', { class: 'chat-input' });
      var ta = h('textarea', { rows: 1, maxlength: 1000, placeholder: 'Nhập tin nhắn… (Enter để gửi, Shift+Enter xuống dòng)', 'aria-label': 'Tin nhắn' });
      var sendBtn = h('button', { class: 'btn pri', type: 'button', onclick: send }, 'Gửi');
      inputRow.appendChild(ta); inputRow.appendChild(sendBtn); main.appendChild(head); main.appendChild(msgs); main.appendChild(inputRow);
      ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
      isBanned(A).then(function (b) { banned = b; if (b) { ta.disabled = true; sendBtn.disabled = true; ta.placeholder = 'Tài khoản đang bị cấm nhắn tin.'; } });

      function drawSide() {
        App.clear(sideList);
        var room = h('button', { class: 'chat-item' + (cur.kind === 'room' ? ' on' : ''), type: 'button', onclick: function () { openRoom(); } }, h('span', { class: 'chat-ava' }, '#'), h('span', { class: 'chat-it' }, h('b', null, 'Phòng chung'), h('span', { class: 'small muted' }, 'Tất cả mọi người')));
        sideList.appendChild(room); sideList.appendChild(h('div', { class: 'chat-sec' }, 'Tin nhắn riêng'));
        if (!W.threads.length) sideList.appendChild(h('div', { class: 'small muted', style: { padding: '8px' } }, 'Chưa có cuộc trò chuyện. Bấm "Tin nhắn mới" hoặc "✉" cạnh tên người khác.'));
        W.threads.forEach(function (t) {
          var oid = t.members.filter(function (x) { return x !== M.uid; })[0], nm = (t.names && t.names[oid]) || 'Người dùng', un = unreadOf(t, M.uid);
          sideList.appendChild(h('button', { class: 'chat-item' + (cur.kind === 'dm' && cur.other && cur.other.uid === oid ? ' on' : ''), type: 'button', onclick: function () { openDm({ uid: oid, name: nm }); } },
            h('span', { class: 'chat-ava' }, nm.charAt(0).toUpperCase()), h('span', { class: 'chat-it' }, h('b', null, nm), h('span', { class: 'small muted chat-last' }, (t.lastFrom === M.uid ? 'Bạn: ' : '') + (t.lastText || ''))), h('span', { class: 'chat-meta small muted' }, t.lastAt ? ago(t.lastAt) : '', un ? h('i', { class: 'dot' }) : null)));
        });
      }
      W.listeners.push(function () { drawSide(); if (cur.kind === 'dm' && cur.other && !cur.listening) tryListenDm(); }); sub(function () { W.listeners.length = 0; });
      drawSide();

      function bubble(m, room) {
        var mine = m.uid === M.uid;
        var del = (mine || M.admin) ? h('button', { class: 'linkbtn', type: 'button', title: 'Xóa tin nhắn', onclick: function () { m.ref && A.F.deleteDoc(m.ref).catch(function (e) { App.toast(fe(e).message, 'err'); }); } }, 'Xóa') : null;
        var rep = (!mine && room) ? h('button', { class: 'linkbtn', type: 'button', onclick: function () { report(A, 'chat', { path: 'chatGeneral/' + m.id, uid: m.uid, preview: m.text }); } }, 'Báo cáo') : null;
        return h('div', { class: 'msg ' + (mine ? 'me' : 'other') },
          (!mine && room) ? h('div', { class: 'msg-name small' }, h('a', { href: '#/chat?dm=' + m.uid }, who(m))) : null,
          h('div', { class: 'msg-bubble' }, App.mdInline(m.text)), h('div', { class: 'msg-meta small muted' }, hm(m.createdAt), ' ', del, ' ', rep));
      }
      function paint(list, room) {
        var nearBottom = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80 || !msgs.firstChild; App.clear(msgs);
        if (!list.length) msgs.appendChild(h('div', { class: 'muted', style: { textAlign: 'center', padding: '24px' } }, room ? 'Chưa có tin nhắn. Hãy chào mọi người!' : 'Chưa có tin nhắn. Hãy gửi lời chào.'));
        var lastDay = ''; list.forEach(function (m) { var d = new Date(m.createdAt).toLocaleDateString('vi-VN'); if (d !== lastDay) { lastDay = d; msgs.appendChild(h('div', { class: 'msg-day small muted' }, d)); } msgs.appendChild(bubble(m, room)); });
        if (nearBottom) msgs.scrollTop = msgs.scrollHeight;
      }
      function resetConv() { if (unMsg) { unMsg(); unMsg = null; } cur.listening = false; }
      function showMain() { wrap.classList.add('show-main'); }
      function openRoom() {
        resetConv(); cur = { kind: 'room', other: null }; showMain(); history.replaceState(null, '', '#/chat'); drawSide();
        App.clear(head).appendChild(h('div', { class: 'row', style: { alignItems: 'center', gap: '8px' } }, h('button', { class: 'btn sm chat-back', type: 'button', onclick: function () { wrap.classList.remove('show-main'); } }, '←'), h('div', null, h('b', null, 'Phòng chung'), h('div', { class: 'small muted' }, 'Mọi người đều thấy tin nhắn ở đây — hãy lịch sự.'))));
        ta.placeholder = banned ? 'Tài khoản đang bị cấm nhắn tin.' : 'Nhắn cho mọi người…';
        unMsg = A.F.onSnapshot(A.F.query(A.F.collection(A.db, 'chatGeneral'), A.F.orderBy('createdAt', 'desc'), A.F.limit(100)), function (snap) {
          var l = snap.docs.map(function (d) { return Object.assign({ id: d.id, ref: d.ref || A.F.doc(A.db, 'chatGeneral', d.id) }, d.data()); }).reverse(); paint(l, true);
        }, function (e) { App.clear(msgs).appendChild(fail(e)); });
        cur.listening = true; ta.focus();
      }
      function tryListenDm() {
        var oid = cur.other.uid, id = tid(M.uid, oid); if (!W.threads.some(function (t) { return t.id === id; })) return;
        cur.listening = true;
        unMsg = A.F.onSnapshot(A.F.query(A.F.collection(A.db, 'dmThreads', id, 'messages'), A.F.orderBy('createdAt', 'asc'), A.F.limit(300)), function (snap) {
          var l = snap.docs.map(function (d) { return Object.assign({ id: d.id, ref: d.ref || A.F.doc(A.db, 'dmThreads', id, 'messages', d.id) }, d.data()); }); paint(l, false);
          var t = W.threads.filter(function (x) { return x.id === id; })[0]; if (t && unreadOf(t, M.uid) && document.visibilityState !== 'hidden') { A.F.setDoc(A.F.doc(A.db, 'dmThreads', id), { reads: (function () { var o = {}; o[M.uid] = Date.now(); return o; })() }, { merge: true }).catch(function () {}); }
        }, function (e) { cur.listening = false; App.clear(msgs).appendChild(fail(e)); });
      }
      function openDm(other) {
        resetConv(); cur = { kind: 'dm', other: other }; showMain(); history.replaceState(null, '', '#/chat?dm=' + other.uid); drawSide();
        App.clear(head).appendChild(h('div', { class: 'row', style: { alignItems: 'center', gap: '8px' } }, h('button', { class: 'btn sm chat-back', type: 'button', onclick: function () { wrap.classList.remove('show-main'); } }, '←'), h('div', null, h('b', null, other.name || 'Người dùng'), h('div', { class: 'small muted' }, (other.className ? 'Lớp ' + other.className + ' · ' : '') + 'Tin nhắn riêng — chỉ hai bạn đọc được'))));
        ta.placeholder = banned ? 'Tài khoản đang bị cấm nhắn tin.' : 'Nhắn cho ' + (other.name || 'bạn ấy') + '…'; App.clear(msgs).appendChild(h('div', { class: 'muted', style: { textAlign: 'center', padding: '24px' } }, 'Chưa có tin nhắn. Hãy gửi lời chào.'));
        // nếu chưa biết tên (mở từ liên kết), tra trong danh bạ
        if (!other.name) users(A).then(function (us) { var u = us.filter(function (x) { return x.uid === other.uid; })[0]; if (u) { other.name = u.name; other.className = u.className; openDmHeader(); } });
        tryListenDm(); ta.focus();
      }
      function openDmHeader() { if (cur.kind === 'dm') { var o = cur.other; App.clear(head).appendChild(h('div', { class: 'row', style: { alignItems: 'center', gap: '8px' } }, h('button', { class: 'btn sm chat-back', type: 'button', onclick: function () { wrap.classList.remove('show-main'); } }, '←'), h('div', null, h('b', null, o.name || 'Người dùng'), h('div', { class: 'small muted' }, (o.className ? 'Lớp ' + o.className + ' · ' : '') + 'Tin nhắn riêng — chỉ hai bạn đọc được')))); } }
      function send() {
        var t = ta.value.trim(); if (!t || banned || !cur.kind) return; var w = wait('msg', 800); if (w) return; ta.value = '';
        var now = Date.now();
        if (cur.kind === 'room') {
          A.F.addDoc(A.F.collection(A.db, 'chatGeneral'), { uid: M.uid, name: M.name, className: M.className, text: t.slice(0, 500), createdAt: now }).catch(function (e) { App.toast(fe(e).message, 'err'); ta.value = t; });
        } else {
          var oid = cur.other.uid, id = tid(M.uid, oid), names = {}; names[M.uid] = M.name; names[oid] = cur.other.name || 'Người dùng'; var reads = {}; reads[M.uid] = now;
          A.F.setDoc(A.F.doc(A.db, 'dmThreads', id), { members: [M.uid, oid].sort(), names: names, lastText: t.slice(0, 120), lastAt: now, lastFrom: M.uid, reads: reads }, { merge: true })
            .then(function () { return A.F.addDoc(A.F.collection(A.db, 'dmThreads', id, 'messages'), { uid: M.uid, text: t.slice(0, 1000), createdAt: now }); })
            .then(function () { if (!cur.listening) tryListenDm(); }).catch(function (e) { App.toast(fe(e).message, 'err'); ta.value = t; });
        }
      }
      function newDm() {
        var box = h('div', { class: 'col', style: { gap: '8px' } }), s = h('input', { type: 'search', placeholder: 'Tìm theo tên hoặc lớp…', 'aria-label': 'Tìm người dùng' }), list = h('div', { class: 'col chat-pick', style: { gap: '4px', maxHeight: '300px', overflowY: 'auto' } });
        box.appendChild(s); box.appendChild(list); var all = [];
        function draw() { var kw = s.value.trim().toLowerCase(); App.clear(list); var shown = all.filter(function (u) { return u.uid !== M.uid && (!kw || (u.name + ' ' + u.className + ' ' + u.school).toLowerCase().indexOf(kw) >= 0); }).slice(0, 60);
          if (!shown.length) list.appendChild(h('div', { class: 'muted small' }, 'Không tìm thấy ai. (Chỉ hiện người đã mở Diễn đàn/Trò chuyện.)'));
          shown.forEach(function (u) { list.appendChild(h('button', { class: 'chat-item', type: 'button', onclick: function () { document.querySelectorAll('.modal-close,[data-close]').forEach(function () {}); closeModal && closeModal(); openDm({ uid: u.uid, name: u.name, className: u.className }); } }, h('span', { class: 'chat-ava' }, (u.name || '?').charAt(0).toUpperCase()), h('span', { class: 'chat-it' }, h('b', null, u.name), h('span', { class: 'small muted' }, [u.className ? 'Lớp ' + u.className : '', u.school || ''].filter(Boolean).join(' · '))))); }); }
        var closeModal = null; s.addEventListener('input', draw);
        App.modal('Tin nhắn mới', box, [{ label: 'Đóng', onclick: function (c) { c(); } }]);
        // lấy hàm đóng: modal mới nhất có nút "Đóng"
        closeModal = function () { var b = Array.prototype.slice.call(document.querySelectorAll('[role=dialog] button')).filter(function (x) { return x.textContent === 'Đóng'; })[0]; if (b) b.click(); };
        users(A).then(function (us) { all = us; draw(); }).catch(function (e) { App.clear(list).appendChild(fail(e)); });
      }
      if (q && q.dm) { if (q.dm === M.uid) openRoom(); else openDm({ uid: q.dm, name: null }); } else { openRoom(); wrap.classList.remove('show-main'); }
      return h('div', null, shell('Trò chuyện'), wrap);
    }).catch(function (e) { return fail(e); });
  }, { auth: true });

  // ================= QUẢN TRỊ: Diễn đàn & chat =================
  function adminTab() {
    return api().then(function (A) {
      var root = h('div', { class: 'col', style: { gap: '14px' } });
      root.appendChild(h('p', { class: 'muted', style: { margin: 0 } }, 'Xử lý báo cáo, xóa nội dung vi phạm, cấm/gỡ cấm người dùng đăng bài và nhắn tin. Tin nhắn riêng được bảo mật: quản trị viên không đọc được.'));
      var repBox = h('div', { class: 'card col' }, h('h2', { style: { margin: 0 } }, 'Báo cáo chờ xử lý')), banBox = h('div', { class: 'card col' }, h('h2', { style: { margin: 0 } }, 'Người bị cấm')), postBox = h('div', { class: 'card col' }, h('h2', { style: { margin: 0 } }, 'Bài viết mới nhất'));
      root.appendChild(repBox); root.appendChild(banBox); root.appendChild(postBox);
      function banUser(uid, name, reason) { return A.F.setDoc(A.F.doc(A.db, 'bans', uid), { uid: uid, name: name || '', reason: reason || '', by: A.uid, createdAt: Date.now() }); }
      function loadRep() {
        return A.F.getDocs(A.F.query(A.F.collection(A.db, 'forumReports'), A.F.orderBy('createdAt', 'desc'), A.F.limit(100))).then(function (s) {
          var rs = docs(s); Array.prototype.slice.call(repBox.children, 1).forEach(function (n) { n.remove(); });
          if (!rs.length) repBox.appendChild(h('div', { class: 'muted' }, 'Không có báo cáo nào.'));
          rs.forEach(function (r) {
            var open = r.postId ? h('a', { class: 'btn sm', href: '#/forum/post/' + r.postId }, 'Mở bài') : null;
            var del = h('button', { class: 'btn sm', type: 'button', onclick: function () { A.F.deleteDoc(A.F.doc.apply(A.F, [A.db].concat(r.targetPath.split('/')))).then(function () { return A.F.deleteDoc(A.F.doc(A.db, 'forumReports', r.id)); }).then(function () { App.toast('Đã xóa nội dung và đóng báo cáo', 'ok'); loadRep(); }).catch(function (e) { App.toast(fe(e).message, 'err'); }); } }, 'Xóa nội dung');
            var ban = h('button', { class: 'btn sm', type: 'button', onclick: function () { banUser(r.targetUid, '', 'Báo cáo: ' + r.reason).then(function () { App.toast('Đã cấm người dùng', 'ok'); loadBans(); }).catch(function (e) { App.toast(fe(e).message, 'err'); }); } }, 'Cấm người đăng');
            var ign = h('button', { class: 'btn sm', type: 'button', onclick: function () { A.F.deleteDoc(A.F.doc(A.db, 'forumReports', r.id)).then(loadRep); } }, 'Bỏ qua');
            repBox.appendChild(h('div', { class: 'forum-comment card' }, h('div', { class: 'small muted' }, App.dt(r.createdAt) + ' · ' + (r.kind === 'post' ? 'Bài viết' : r.kind === 'comment' ? 'Bình luận' : 'Tin nhắn phòng chung') + ' · báo bởi ' + r.reporterName), h('div', null, h('b', null, 'Lý do: '), r.reason), h('div', { class: 'muted' }, '“' + r.preview + '”'), h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap', marginTop: '6px' } }, open, del, ban, ign)));
          });
        }).catch(function (e) { repBox.appendChild(fail(e)); });
      }
      function loadBans() {
        return A.F.getDocs(A.F.query(A.F.collection(A.db, 'bans'), A.F.limit(200))).then(function (s) {
          var bs = docs(s); Array.prototype.slice.call(banBox.children, 1).forEach(function (n) { n.remove(); });
          var search = h('input', { type: 'search', placeholder: 'Cấm người dùng: gõ tên/lớp để tìm…', 'aria-label': 'Tìm người để cấm' }), res = h('div', { class: 'col', style: { gap: '4px' } });
          search.addEventListener('input', function () { var kw = search.value.trim().toLowerCase(); App.clear(res); if (kw.length < 2) return; users(A).then(function (us) { us.filter(function (u) { return (u.name + ' ' + u.className).toLowerCase().indexOf(kw) >= 0; }).slice(0, 8).forEach(function (u) { res.appendChild(h('div', { class: 'row', style: { gap: '8px', alignItems: 'center' } }, h('span', null, u.name + (u.className ? ' · ' + u.className : '')), h('button', { class: 'btn sm', type: 'button', onclick: function () { banUser(u.uid, u.name, 'Quản trị cấm').then(function () { App.toast('Đã cấm ' + u.name, 'ok'); loadBans(); }).catch(function (e) { App.toast(fe(e).message, 'err'); }); } }, 'Cấm'))); }); }); });
          banBox.appendChild(search); banBox.appendChild(res);
          if (!bs.length) banBox.appendChild(h('div', { class: 'muted' }, 'Chưa cấm ai.'));
          bs.forEach(function (b) { banBox.appendChild(h('div', { class: 'row', style: { gap: '8px', alignItems: 'center', flexWrap: 'wrap' } }, h('b', null, b.name || b.uid), h('span', { class: 'small muted' }, b.reason || ''), h('button', { class: 'btn sm', type: 'button', onclick: function () { A.F.deleteDoc(A.F.doc(A.db, 'bans', b.uid)).then(function () { App.toast('Đã gỡ cấm', 'ok'); loadBans(); }); } }, 'Gỡ cấm'))); });
        }).catch(function (e) { banBox.appendChild(fail(e)); });
      }
      function loadPosts() {
        return A.F.getDocs(A.F.query(A.F.collection(A.db, 'forumPosts'), A.F.orderBy('createdAt', 'desc'), A.F.limit(30))).then(function (s) {
          var ps = docs(s); if (!ps.length) postBox.appendChild(h('div', { class: 'muted' }, 'Chưa có bài viết.'));
          ps.forEach(function (p) { postBox.appendChild(h('div', { class: 'row', style: { gap: '8px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' } }, h('a', { href: '#/forum/post/' + p.id }, (p.pinned ? '📌 ' : '') + p.title), h('span', { class: 'small muted' }, who(p) + ' · ' + ago(p.createdAt) + ' · 💬 ' + (p.commentCount || 0)))); });
        }).catch(function (e) { postBox.appendChild(fail(e)); });
      }
      loadRep(); loadBans(); loadPosts(); return root;
    }).catch(function (e) { return fail(e); });
  }
  App.extAdmin = (App.extAdmin || []).filter(function (x) { return x[0] !== 'forum'; }).concat([['forum', 'Diễn đàn & chat', adminTab]]);
  window.MTForum = { cleanup: cleanup };
})();
