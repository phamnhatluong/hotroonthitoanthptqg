/*
 * Diễn đàn + Trò chuyện (Firestore) — dùng MTSocial (js/mt-social.js) cho ảnh, avatar, thông báo.
 *   #/forum, #/forum/post/:id — bảng tin: đăng bài (kèm ảnh), thích, sửa/xóa, bình luận có trả lời + thích + ảnh, báo cáo, ghim (quản trị)
 *   #/chat                    — "Phòng chung" + tin nhắn riêng 1-1, gửi ảnh, thời gian thực, chấm xanh tin chưa đọc
 *   Quản trị → "Diễn đàn & chat": xử lý báo cáo, cấm/gỡ cấm, xem bài mới.
 * Tin nhắn riêng chỉ hai người trong cuộc đọc được (quản trị viên KHÔNG đọc được). Nội dung hiển thị qua MDRender nên không chèn được HTML.
 */
(function () {
  'use strict';
  var h = App.h, S = window.MTSocial;
  var CATS = [['hoi-bai', 'Hỏi bài'], ['thao-luan', 'Thảo luận'], ['tai-lieu', 'Chia sẻ tài liệu'], ['thong-bao', 'Thông báo']];
  function catName(k) { var c = CATS.filter(function (x) { return x[0] === k; })[0]; return c ? c[1] : k; }
  function tid(a, b) { return [a, b].sort().join('_'); }
  var fe = S.fe, fail = S.fail, docs = S.docs, who = S.who, ago = S.ago, api = S.api, cleanup = S.cleanup, sub = S.sub;
  function banNote() { return h('div', { class: 'alert warn', role: 'status' }, 'Tài khoản của bạn đang bị cấm đăng bài và nhắn tin. Bạn vẫn đọc được nội dung. Hãy liên hệ thầy cô nếu có nhầm lẫn.'); }
  function shell(title, extra) { return h('div', { class: 'page-head' }, h('div', null, h('h1', { style: { margin: 0 } }, title)), extra || null); }
  function report(A, kind, target) {
    var reason = h('select', { 'aria-label': 'Lý do' }, ['Nội dung không phù hợp', 'Quấy rối / xúc phạm', 'Spam / quảng cáo', 'Gian lận thi cử', 'Khác'].map(function (x) { return h('option', { value: x }, x); }));
    var note = h('textarea', { rows: 3, maxlength: 300, placeholder: 'Mô tả thêm (không bắt buộc)', 'aria-label': 'Ghi chú' });
    App.modal('Báo cáo nội dung', h('div', { class: 'col' }, App.field('Lý do', reason), App.field('Ghi chú', note)), [{ label: 'Hủy' }, { label: 'Gửi báo cáo', cls: 'pri', onclick: function (close) {
      if (S.wait('report', 15000)) { App.toast('Bạn vừa báo cáo, hãy chờ chút.', 'err'); return; }
      var m = S.me();
      A.F.addDoc(A.F.collection(A.db, 'forumReports'), { kind: kind, targetPath: target.path, postId: target.postId || '', targetUid: target.uid || '', preview: String(target.preview || '').slice(0, 200), reason: reason.value + (note.value ? ': ' + note.value.slice(0, 300) : ''), reporterUid: m.uid, reporterName: m.name, createdAt: Date.now() })
        .then(function () { close(); App.toast('Đã gửi báo cáo cho quản trị viên.', 'ok'); }).catch(function (e) { App.toast(fe(e).message, 'err'); });
    } }]);
  }

  // ---------------- thích / bỏ thích ----------------
  function likeBtn(A, ref, item, notif) {
    var M = S.me(), liked = function () { return (item.likes || []).indexOf(M.uid) >= 0; };
    var b = h('button', { class: 'btn sm like-btn', type: 'button', 'aria-pressed': 'false' });
    function paint() { var on = liked(); b.className = 'btn sm like-btn' + (on ? ' on' : ''); b.setAttribute('aria-pressed', on ? 'true' : 'false'); App.clear(b); b.appendChild(App.icon('thumbup')); b.appendChild(document.createTextNode((on ? 'Đã thích' : 'Thích') + ((item.likes || []).length ? ' · ' + item.likes.length : ''))); }
    b.addEventListener('click', function (e) {
      e.stopPropagation(); if (S.wait('like', 300)) return; var adding = !liked(); item.likes = item.likes || [];
      if (adding) item.likes = item.likes.concat([M.uid]); else item.likes = item.likes.filter(function (x) { return x !== M.uid; }); paint();
      A.F.updateDoc(ref, { likes: adding ? A.F.arrayUnion(M.uid) : A.F.arrayRemove(M.uid) }).then(function () { if (adding && notif) notif(); }).catch(function (er) { item.likes = adding ? item.likes.filter(function (x) { return x !== M.uid; }) : item.likes.concat([M.uid]); paint(); App.toast(fe(er).message, 'err'); });
    });
    paint(); return b;
  }

  // thẻ bài viết dùng ở bảng tin và trang cá nhân
  S.postCard = function (A, p, onChange) {
    var snippet = String(p.body || '').replace(/\s+/g, ' ').slice(0, 220);
    var ref = A.F.doc(A.db, 'forumPosts', p.id);
    var card = h('div', { class: 'card forum-card lift', role: 'article' },
      h('div', { class: 'row', style: { gap: '10px', alignItems: 'center' } }, S.ava(p, 40), h('div', { style: { minWidth: 0 } }, h('div', null, S.nameLink(p)), h('div', { class: 'small muted' }, ago(p.createdAt) + (p.editedAt ? ' · đã sửa' : ''))), h('span', { style: { marginLeft: 'auto', display: 'flex', gap: '6px' } }, p.pinned ? h('span', { class: 'tag warn' }, App.icon('pin'), 'Ghim') : null, h('span', { class: 'tag' }, catName(p.category)))),
      h('div', { class: 'forum-title' }, p.title), h('div', { class: 'muted forum-snippet' }, snippet + (p.body && p.body.length > 220 ? '…' : '')),
      S.isUrl(p.imageUrl) ? S.imgEl(p.imageUrl, 'post-img') : null,
      h('div', { class: 'row small', style: { gap: '8px', flexWrap: 'wrap', alignItems: 'center' } }, likeBtn(A, ref, p, function () { S.notify(A, p.uid, 'like', { postId: p.id, postTitle: p.title }); }), h('span', { class: 'muted row-ic' }, App.icon('chat'), (p.commentCount || 0) + ' bình luận')));
    card.addEventListener('click', function (e) { if (e.target.closest('button,a,img')) return; App.go('#/forum/post/' + p.id); });
    return card;
  };

  // ================= DIỄN ĐÀN =================
  App.route('/forum', function () {
    cleanup(); var root = h('div'), listBox = h('div', { class: 'col', style: { gap: '12px' } }), M = S.me();
    var state = { cat: '', q: '', posts: [] };
    return api().then(function (A) {
      return S.ensurePublic(A).then(function () {
        M = S.me();
        var composer = h('div', { class: 'card col', style: { display: 'none', gap: '10px' } });
        var openBox = h('button', { class: 'card compose-open', type: 'button', onclick: function () { composer.style.display = composer.style.display === 'none' ? 'flex' : 'none'; if (composer.style.display === 'flex') title.focus(); } }, S.ava(M, 40), h('span', { class: 'muted' }, 'Bạn đang nghĩ gì, ' + M.name.split(' ').slice(-1)[0] + '?'));
        root.appendChild(shell('Diễn đàn', h('a', { class: 'btn sm', href: '#/u/me' }, 'Trang cá nhân')));
        root.appendChild(h('p', { class: 'muted', style: { margin: '0 0 10px' } }, 'Hỏi bài, thảo luận, chia sẻ tài liệu. Hỗ trợ ', h('b', null, '**in đậm**'), ' và công thức ', h('code', null, '$x^2+1$'), '. Hãy lịch sự và trung thực — vi phạm sẽ bị gỡ bài hoặc cấm đăng.'));
        var cat = h('select', { 'aria-label': 'Chuyên mục' }, CATS.filter(function (c) { return c[0] !== 'thong-bao' || M.admin; }).map(function (c) { return h('option', { value: c[0] }, c[1]); }));
        var title = h('input', { type: 'text', maxlength: 150, placeholder: 'Tiêu đề (ví dụ: Cách tìm GTLN của hàm trên đoạn?)', 'aria-label': 'Tiêu đề' });
        var body = h('textarea', { rows: 5, maxlength: 5000, placeholder: 'Nội dung bài viết…', 'aria-label': 'Nội dung' });
        var img = { blob: null }, prev = h('div'), msg = h('div', { class: 'small', role: 'alert' });
        var pick = h('button', { class: 'btn sm', type: 'button', onclick: function () { S.pickImage({ max: 1280, maxBytes: 700 * 1024 }).then(function (b) { img.blob = b; App.clear(prev); var u = URL.createObjectURL(b); prev.appendChild(h('div', { class: 'row', style: { gap: '8px', alignItems: 'center' } }, h('img', { src: u, alt: 'Ảnh xem trước', style: { maxHeight: '120px', borderRadius: '10px' } }), h('button', { class: 'btn sm', type: 'button', onclick: function () { img.blob = null; App.clear(prev); } }, 'Bỏ ảnh'))); }).catch(function (e) { if (e.message !== 'cancel') msg.textContent = e.message; }); } }, App.icon('image'), 'Thêm ảnh');
        var send = h('button', { class: 'btn pri', type: 'button', onclick: function () {
          msg.textContent = ''; var t = title.value.trim(), b = body.value.trim();
          if (t.length < 3) { msg.textContent = 'Tiêu đề quá ngắn.'; return; } if (b.length < 5) { msg.textContent = 'Nội dung quá ngắn.'; return; }
          var w = S.wait('post', 20000); if (w) { msg.textContent = 'Bạn đăng nhanh quá, chờ ' + w + ' giây.'; return; }
          App.btnBusy(send, function () {
            var up = img.blob ? S.upload(A, 'social', img.blob, 'p-' + Date.now() + '.jpg') : Promise.resolve('');
            return up.then(function (url) { var d = { uid: M.uid, name: M.name, className: M.className, avatar: M.avatar || '', title: t.slice(0, 150), body: b.slice(0, 5000), imageUrl: url, category: cat.value, createdAt: Date.now(), commentCount: 0, pinned: false, likes: [] }; return A.F.addDoc(A.F.collection(A.db, 'forumPosts'), d); });
          }).then(function () { title.value = ''; body.value = ''; img.blob = null; App.clear(prev); composer.style.display = 'none'; App.toast('Đã đăng bài', 'ok'); load(); }).catch(function (e) { msg.textContent = fe(e).message; });
        } }, 'Đăng bài');
        composer.appendChild(h('div', { class: 'grid g2' }, App.field('Chuyên mục', cat), App.field('Tiêu đề', title))); composer.appendChild(App.field('Nội dung', body)); composer.appendChild(prev); composer.appendChild(msg); composer.appendChild(h('div', { class: 'row', style: { gap: '8px' } }, pick, send));
        S.isBanned(A).then(function (b) { if (b) { openBox.disabled = true; root.insertBefore(banNote(), openBox); } });
        root.appendChild(openBox); root.appendChild(composer);
        var chips = h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } }), tools = h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap', alignItems: 'center' } });
        function drawChips() { App.clear(chips); [['', 'Tất cả']].concat(CATS).forEach(function (c) { chips.appendChild(h('button', { type: 'button', class: 'btn sm' + (state.cat === c[0] ? ' pri' : ''), onclick: function () { state.cat = c[0]; drawChips(); draw(); } }, c[1])); }); }
        var q = h('input', { type: 'search', placeholder: 'Tìm bài viết…', 'aria-label': 'Tìm bài viết', style: { maxWidth: '260px' } }); q.addEventListener('input', function () { state.q = q.value.trim().toLowerCase(); draw(); });
        tools.appendChild(chips); tools.appendChild(q); tools.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { load(); } }, 'Làm mới'));
        root.appendChild(h('div', { style: { height: '8px' } })); root.appendChild(tools); root.appendChild(h('div', { style: { height: '10px' } })); root.appendChild(listBox); drawChips();
        function draw() {
          App.clear(listBox);
          var ps = state.posts.filter(function (p) { return (!state.cat || p.category === state.cat) && (!state.q || (p.title + ' ' + p.body + ' ' + p.name).toLowerCase().indexOf(state.q) >= 0); });
          ps.sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.createdAt - a.createdAt; });
          if (!ps.length) { listBox.appendChild(App.empty('file', 'Chưa có bài viết', 'Hãy là người đăng bài đầu tiên.')); return; }
          ps.forEach(function (p) { listBox.appendChild(S.postCard(A, p, load)); });
        }
        function load() { App.clear(listBox).appendChild(App.loading(3)); return A.F.getDocs(A.F.query(A.F.collection(A.db, 'forumPosts'), A.F.orderBy('createdAt', 'desc'), A.F.limit(150))).then(function (s) { state.posts = docs(s); draw(); }).catch(function (e) { App.clear(listBox).appendChild(fail(e)); }); }
        load(); return root;
      });
    }).catch(function (e) { return fail(e); });
  }, { auth: true });

  App.route('/forum/post/:id', function (p) {
    cleanup(); var root = h('div');
    return api().then(function (A) {
      return S.ensurePublic(A).then(function () {
        var M = S.me(), pref = A.F.doc(A.db, 'forumPosts', p.id);
        return A.F.getDoc(pref).then(function (d) {
          if (!d.exists()) return App.empty('file', 'Bài viết không tồn tại', 'Có thể bài đã bị xóa.', h('a', { class: 'btn', href: '#/forum' }, 'Về diễn đàn'));
          var post = Object.assign({ id: d.id }, d.data()); post.likes = post.likes || [];
          root.appendChild(h('a', { class: 'small back-link', href: '#/forum' }, App.icon('left'), 'Diễn đàn'));
          var actions = h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap', alignItems: 'center' } });
          actions.appendChild(likeBtn(A, pref, post, function () { S.notify(A, post.uid, 'like', { postId: post.id, postTitle: post.title }); }));
          if (post.uid !== M.uid) actions.appendChild(h('a', { class: 'btn sm', href: '#/chat?dm=' + post.uid }, App.icon('mail'), 'Nhắn riêng'));
          actions.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { report(A, 'post', { path: 'forumPosts/' + post.id, postId: post.id, uid: post.uid, preview: post.title }); } }, App.icon('flag'), 'Báo cáo'));
          if (post.uid === M.uid) actions.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { editPost(A, pref, post); } }, App.icon('pen'), 'Sửa'));
          if (post.uid === M.uid || M.admin) actions.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () {
            App.modal('Xóa bài viết?', h('p', null, 'Bài và các bình luận sẽ không còn hiển thị. Không thể hoàn tác.'), [{ label: 'Hủy' }, { label: 'Xóa', cls: 'pri', onclick: function (close) { A.F.deleteDoc(pref).then(function () { close(); App.toast('Đã xóa bài', 'ok'); App.go('#/forum'); }).catch(function (e) { App.toast(fe(e).message, 'err'); }); } }]);
          } }, 'Xóa'));
          if (M.admin) actions.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { A.F.setDoc(pref, { pinned: !post.pinned }, { merge: true }).then(function () { App.toast(post.pinned ? 'Đã bỏ ghim' : 'Đã ghim bài', 'ok'); App.render(); }).catch(function (e) { App.toast(fe(e).message, 'err'); }); } }, post.pinned ? 'Bỏ ghim' : 'Ghim'));
          root.appendChild(h('div', { class: 'card col', style: { gap: '10px', marginTop: '8px' } },
            h('div', { class: 'row', style: { gap: '10px', alignItems: 'center' } }, S.ava(post, 44), h('div', null, h('div', null, S.nameLink(post)), h('div', { class: 'small muted' }, App.dt(post.createdAt) + (post.editedAt ? ' · đã sửa' : ''))), h('span', { style: { marginLeft: 'auto', display: 'flex', gap: '6px' } }, post.pinned ? h('span', { class: 'tag warn' }, App.icon('pin'), 'Ghim') : null, h('span', { class: 'tag' }, catName(post.category)))),
            h('h1', { style: { margin: 0, fontSize: '1.5rem' } }, post.title), App.md(post.body, 'forum-body'), S.isUrl(post.imageUrl) ? S.imgEl(post.imageUrl, 'post-img big') : null, actions));
          // ---- bình luận (có trả lời, thích, ảnh)
          var list = h('div', { class: 'col', style: { gap: '10px' } }), cnt = h('h2', { style: { margin: '18px 0 8px' } }, 'Bình luận');
          var replyTo = null, replyBar = h('div', { class: 'small', style: { display: 'none' } });
          root.appendChild(cnt); root.appendChild(list);
          var box = h('textarea', { rows: 3, maxlength: 2000, placeholder: 'Viết bình luận… (hỗ trợ công thức $x^2$)', 'aria-label': 'Bình luận' });
          function commentNode(c, isReply) {
            c.likes = c.likes || []; var cref = A.F.doc(A.db, 'forumPosts', post.id, 'comments', c.id);
            return h('div', { class: 'card forum-comment' + (isReply ? ' reply' : '') },
              h('div', { class: 'row', style: { gap: '10px', alignItems: 'flex-start' } }, S.ava(c, isReply ? 30 : 36), h('div', { style: { minWidth: 0, flex: 1 } },
                h('div', { class: 'row small muted', style: { gap: '10px', flexWrap: 'wrap', alignItems: 'center' } }, h('b', null, S.nameLink(c)), h('span', null, ago(c.createdAt))),
                c.body ? App.md(c.body) : null, S.isUrl(c.imageUrl) ? S.imgEl(c.imageUrl, 'post-img') : null,
                h('div', { class: 'row small', style: { gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginTop: '4px' } }, likeBtn(A, cref, c, function () { S.notify(A, c.uid, 'like-comment', { postId: post.id, postTitle: post.title, preview: c.body, key: c.id }); }),
                  h('button', { class: 'linkbtn', type: 'button', onclick: function () { replyTo = { id: c.parentId || c.id, name: c.name }; replyBar.style.display = 'block'; App.clear(replyBar); replyBar.appendChild(document.createTextNode('Đang trả lời ' + (c.name || '') + ' ')); replyBar.appendChild(h('button', { class: 'linkbtn', type: 'button', onclick: function () { replyTo = null; replyBar.style.display = 'none'; } }, '(hủy)')); box.focus(); } }, 'Trả lời'),
                  c.uid !== M.uid ? h('a', { class: 'icon-link', href: '#/chat?dm=' + c.uid, title: 'Nhắn riêng', 'aria-label': 'Nhắn riêng cho ' + (c.name || 'người này') }, App.icon('mail')) : null,
                  h('button', { class: 'linkbtn', type: 'button', onclick: function () { report(A, 'comment', { path: 'forumPosts/' + post.id + '/comments/' + c.id, postId: post.id, uid: c.uid, preview: c.body }); } }, 'Báo cáo'),
                  (c.uid === M.uid || M.admin) ? h('button', { class: 'linkbtn', type: 'button', onclick: function () { A.F.deleteDoc(cref).catch(function (e) { App.toast(fe(e).message, 'err'); }); } }, 'Xóa') : null))));
          }
          sub(A.F.onSnapshot(A.F.query(A.F.collection(A.db, 'forumPosts', post.id, 'comments'), A.F.orderBy('createdAt', 'asc'), A.F.limit(400)), function (snap) {
            var cs = docs(snap); cnt.textContent = 'Bình luận (' + cs.length + ')'; App.clear(list);
            if (!cs.length) list.appendChild(h('div', { class: 'muted' }, 'Chưa có bình luận nào.'));
            var tops = cs.filter(function (c) { return !c.parentId; }), ids = {}; cs.forEach(function (c) { ids[c.id] = 1; });
            tops = tops.concat(cs.filter(function (c) { return c.parentId && !ids[c.parentId]; })); // trả lời mồ côi (bình luận gốc đã bị xóa) vẫn hiển thị
            tops.forEach(function (c) { var wrap = h('div', { class: 'col', style: { gap: '6px' } }, commentNode(c, false)); cs.filter(function (r) { return r.parentId === c.id; }).forEach(function (r) { wrap.appendChild(commentNode(r, true)); }); list.appendChild(wrap); });
          }, function (e) { App.clear(list).appendChild(fail(e)); }));
          var msg = h('div', { class: 'small', role: 'alert' }), cimg = { blob: null }, cprev = h('div');
          var pickC = h('button', { class: 'btn sm', type: 'button', onclick: function () { S.pickImage({ max: 1024, maxBytes: 500 * 1024 }).then(function (b) { cimg.blob = b; App.clear(cprev); cprev.appendChild(h('div', { class: 'row', style: { gap: '8px', alignItems: 'center' } }, h('img', { src: URL.createObjectURL(b), alt: 'Ảnh xem trước', style: { maxHeight: '90px', borderRadius: '8px' } }), h('button', { class: 'btn sm', type: 'button', onclick: function () { cimg.blob = null; App.clear(cprev); } }, 'Bỏ ảnh'))); }).catch(function (e) { if (e.message !== 'cancel') msg.textContent = e.message; }); } }, App.icon('image'), 'Ảnh');
          var send = h('button', { class: 'btn pri', type: 'button', onclick: function () {
            msg.textContent = ''; var t = box.value.trim(); if (!t && !cimg.blob) return; var w = S.wait('comment', 4000); if (w) { msg.textContent = 'Chờ ' + w + ' giây rồi gửi tiếp.'; return; }
            var parent = replyTo;
            App.btnBusy(send, function () {
              var up = cimg.blob ? S.upload(A, 'social', cimg.blob, 'c-' + Date.now() + '.jpg') : Promise.resolve('');
              return up.then(function (url) {
                var cd = { uid: M.uid, name: M.name, className: M.className, avatar: M.avatar || '', body: t.slice(0, 2000), imageUrl: url, parentId: parent ? parent.id : '', likes: [], createdAt: Date.now() };
                return A.F.addDoc(A.F.collection(A.db, 'forumPosts', post.id, 'comments'), cd).then(function () {
                  A.F.updateDoc(pref, { commentCount: A.F.increment(1), lastCommentAt: Date.now() }).catch(function () {});
                  if (parent) return A.F.getDoc(A.F.doc(A.db, 'forumPosts', post.id, 'comments', parent.id)).then(function (pd) { var pu = pd.exists() ? pd.data().uid : ''; if (pu) S.notify(A, pu, 'reply', { postId: post.id, postTitle: post.title, preview: t }); if (post.uid !== pu) S.notify(A, post.uid, 'comment', { postId: post.id, postTitle: post.title, preview: t }); }).catch(function () {});
                  S.notify(A, post.uid, 'comment', { postId: post.id, postTitle: post.title, preview: t });
                });
              });
            }).then(function () { box.value = ''; cimg.blob = null; App.clear(cprev); replyTo = null; replyBar.style.display = 'none'; }).catch(function (e) { msg.textContent = fe(e).message; });
          } }, 'Gửi bình luận');
          var form = h('div', { class: 'card col', style: { gap: '8px', marginTop: '10px' } }, replyBar, box, cprev, msg, h('div', { class: 'row', style: { gap: '8px' } }, pickC, send)); root.appendChild(form);
          S.isBanned(A).then(function (b) { if (b) { form.insertBefore(banNote(), replyBar); send.disabled = true; box.disabled = true; pickC.disabled = true; } });
          return root;
        });
      });
    }).catch(function (e) { return fail(e); });
  }, { auth: true });

  function editPost(A, pref, post) {
    var title = h('input', { type: 'text', maxlength: 150, value: post.title, 'aria-label': 'Tiêu đề' }), body = h('textarea', { rows: 8, maxlength: 5000, 'aria-label': 'Nội dung' }); body.value = post.body;
    var state = { url: post.imageUrl || '', blob: null }, prev = h('div'), msg = h('div', { class: 'small', role: 'alert' });
    function drawPrev() { App.clear(prev); var src = state.blob ? URL.createObjectURL(state.blob) : state.url; if (src) prev.appendChild(h('div', { class: 'row', style: { gap: '8px', alignItems: 'center' } }, h('img', { src: src, alt: 'Ảnh bài viết', style: { maxHeight: '110px', borderRadius: '8px' } }), h('button', { class: 'btn sm', type: 'button', onclick: function () { state.url = ''; state.blob = null; drawPrev(); } }, 'Bỏ ảnh'))); }
    drawPrev();
    var pick = h('button', { class: 'btn sm', type: 'button', onclick: function () { S.pickImage({ max: 1280, maxBytes: 700 * 1024 }).then(function (b) { state.blob = b; drawPrev(); }).catch(function (e) { if (e.message !== 'cancel') msg.textContent = e.message; }); } }, App.icon('image'), 'Đổi ảnh');
    App.modal('Sửa bài viết', h('div', { class: 'col' }, App.field('Tiêu đề', title), App.field('Nội dung', body), prev, pick, msg), [{ label: 'Hủy' }, { label: 'Lưu', cls: 'pri', onclick: function (close) {
      var t = title.value.trim(), b = body.value.trim(); if (t.length < 3 || b.length < 5) { msg.textContent = 'Tiêu đề hoặc nội dung quá ngắn.'; return; }
      var up = state.blob ? S.upload(A, 'social', state.blob, 'p-' + Date.now() + '.jpg') : Promise.resolve(state.url);
      up.then(function (url) { return A.F.updateDoc(pref, { title: t, body: b, imageUrl: url, editedAt: Date.now() }); }).then(function () { close(); App.toast('Đã sửa bài', 'ok'); App.render(); }).catch(function (e) { msg.textContent = fe(e).message; });
    } }]);
  }

  // ================= TRÒ CHUYỆN =================
  var W = { threads: [], on: false, unsub: null, listeners: [], badge: 0 };
  function unreadOf(t, uid) { return t.lastAt && t.lastFrom !== uid && t.lastAt > ((t.reads && t.reads[uid]) || 0); }
  function startWatch() {
    var u = App.state.user; if (W.on || !u || !u.uid || u.profileOk === false || !window.MTCloud || !MTCloud.firebaseReady()) return;
    W.on = true; W.uid = u.uid; W.fails = 0;
    api().then(function (A) {
      W.unsub = A.F.onSnapshot(A.F.query(A.F.collection(A.db, 'dmThreads'), A.F.where('members', 'array-contains', A.uid)), function (snap) {
        W.threads = docs(snap).sort(function (a, b) { return (b.lastAt || 0) - (a.lastAt || 0); });
        W.badge = W.threads.filter(function (t) { return unreadOf(t, A.uid); }).length; S.dmBadge = W.badge; W.listeners.forEach(function (f) { try { f(); } catch (_) {} });
      }, function () { W.on = false; if (W.unsub) { W.unsub(); W.unsub = null; } W.fails = (W.fails || 0) + 1; });
    }).catch(function () { W.on = false; });
  }
  function stopWatch() { if (W.unsub) W.unsub(); W.unsub = null; W.on = false; W.threads = []; W.badge = 0; S.dmBadge = 0; }
  setInterval(function () {
    var u = App.state.user;
    if (W.on && (!u || !u.uid || W.uid !== u.uid)) stopWatch();
    if (u && u.uid) { if (!W.on && (W.fails || 0) < 3) startWatch(); }
    var more = document.querySelector('#bnav button'); if (more) { var mb = more.querySelector('.nav-badge'); if (W.badge > 0) { if (!mb) { mb = document.createElement('span'); mb.className = 'nav-badge'; more.appendChild(mb); } mb.textContent = W.badge > 9 ? '9+' : String(W.badge); } else if (mb) mb.remove(); }
    document.querySelectorAll('a[href="#/chat"]').forEach(function (a) { var b = a.querySelector('.nav-badge'); if (W.badge > 0) { if (!b) { b = document.createElement('span'); b.className = 'nav-badge'; a.appendChild(b); } b.textContent = W.badge > 9 ? '9+' : String(W.badge); } else if (b) b.remove(); });
  }, 1500);

  App.route('/chat', function (p, q) {
    cleanup(); var M = S.me();
    return api().then(function (A) {
      return S.ensurePublic(A).then(function () {
        M = S.me(); startWatch();
        var wrap = h('div', { class: 'chat-wrap' }), side = h('div', { class: 'chat-side card' }), main = h('div', { class: 'chat-main card' });
        var cur = { kind: null, other: null }, unMsg = null, banned = false;
        wrap.appendChild(side); wrap.appendChild(main);
        var sideList = h('div', { class: 'chat-list' });
        side.appendChild(h('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' } }, h('h2', { style: { margin: 0, fontSize: '1.1rem' } }, 'Trò chuyện'), h('button', { class: 'btn sm pri', type: 'button', onclick: newDm }, App.icon('plus'), 'Tin nhắn mới'))); side.appendChild(sideList);
        var head = h('div', { class: 'chat-head' }), msgs = h('div', { class: 'chat-msgs', role: 'log', 'aria-live': 'polite' }), inputRow = h('div', { class: 'chat-input' });
        var ta = h('textarea', { rows: 1, maxlength: 1000, placeholder: 'Nhập tin nhắn… (Enter để gửi, Shift+Enter xuống dòng)', 'aria-label': 'Tin nhắn' });
        var imgBtn = h('button', { class: 'btn', type: 'button', 'aria-label': 'Gửi ảnh', title: 'Gửi ảnh', onclick: sendImage }, App.icon('image')), sendBtn = h('button', { class: 'btn pri', type: 'button', onclick: send }, 'Gửi');
        inputRow.appendChild(imgBtn); inputRow.appendChild(ta); inputRow.appendChild(sendBtn); main.appendChild(head); main.appendChild(msgs); main.appendChild(inputRow);
        ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
        S.isBanned(A).then(function (b) { banned = b; if (b) { ta.disabled = true; sendBtn.disabled = true; imgBtn.disabled = true; ta.placeholder = 'Tài khoản đang bị cấm nhắn tin.'; } });

        function drawSide() {
          App.clear(sideList);
          sideList.appendChild(h('button', { class: 'chat-item' + (cur.kind === 'room' ? ' on' : ''), type: 'button', onclick: function () { openRoom(); } }, h('span', { class: 'chat-ava' }, '#'), h('span', { class: 'chat-it' }, h('b', null, 'Phòng chung'), h('span', { class: 'small muted' }, 'Tất cả mọi người'))));
          sideList.appendChild(h('div', { class: 'chat-sec' }, 'Tin nhắn riêng'));
          if (!W.threads.length) sideList.appendChild(h('div', { class: 'small muted', style: { padding: '8px' } }, 'Chưa có cuộc trò chuyện. Bấm "Tin nhắn mới" hoặc nút thư cạnh tên người khác.'));
          W.threads.forEach(function (t) {
            var oid = t.members.filter(function (x) { return x !== M.uid; })[0], nm = (t.names && t.names[oid]) || 'Người dùng', un = unreadOf(t, M.uid);
            sideList.appendChild(h('button', { class: 'chat-item' + (cur.kind === 'dm' && cur.other && cur.other.uid === oid ? ' on' : ''), type: 'button', onclick: function () { openDm({ uid: oid, name: nm }); } },
              S.ava({ name: nm }, 36), h('span', { class: 'chat-it' }, h('b', null, nm), h('span', { class: 'small muted chat-last' }, (t.lastFrom === M.uid ? 'Bạn: ' : '') + (t.lastText || ''))), h('span', { class: 'chat-meta small muted' }, t.lastAt ? ago(t.lastAt) : '', un ? h('i', { class: 'dot' }) : null)));
          });
        }
        W.listeners.push(function () { drawSide(); if (cur.kind === 'dm' && cur.other && !cur.listening) tryListenDm(); }); sub(function () { W.listeners.length = 0; });
        drawSide();
        function paint(list, room) {
          var near = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80 || !msgs.firstChild; App.clear(msgs);
          if (!list.length) msgs.appendChild(h('div', { class: 'muted', style: { textAlign: 'center', padding: '24px' } }, room ? 'Chưa có tin nhắn. Hãy chào mọi người!' : 'Chưa có tin nhắn. Hãy gửi lời chào.'));
          var lastDay = ''; list.forEach(function (m) {
            var d = new Date(m.createdAt).toLocaleDateString('vi-VN'); if (d !== lastDay) { lastDay = d; msgs.appendChild(h('div', { class: 'msg-day small muted' }, d)); }
            msgs.appendChild(S.bubble(m, { room: room, onDelete: function (x) { (x.ref ? A.F.deleteDoc(x.ref) : Promise.resolve()).catch(function (e) { App.toast(fe(e).message, 'err'); }); }, onReport: room ? function (x) { report(A, 'chat', { path: 'chatGeneral/' + x.id, uid: x.uid, preview: x.text || '[ảnh]' }); } : null }));
          });
          if (near) msgs.scrollTop = msgs.scrollHeight;
        }
        function resetConv() { if (unMsg) { unMsg(); unMsg = null; } cur.listening = false; }
        function showMain() { wrap.classList.add('show-main'); }
        function backBtn() { return h('button', { class: 'btn sm chat-back', type: 'button', 'aria-label': 'Quay lại danh sách trò chuyện', onclick: function () { wrap.classList.remove('show-main'); } }, App.icon('left')); }
        function openRoom() {
          resetConv(); cur = { kind: 'room', other: null }; showMain(); history.replaceState(null, '', '#/chat'); drawSide();
          App.clear(head).appendChild(h('div', { class: 'row sp', style: { alignItems: 'center', gap: '8px', flexWrap: 'wrap', width: '100%' } },
            h('div', { class: 'row', style: { alignItems: 'center', gap: '8px' } }, backBtn(), h('div', null, h('b', null, 'Phòng chung'), h('div', { class: 'small muted' }, 'Mọi người đều thấy tin nhắn ở đây — hãy lịch sự.'))),
            h('a', { class: 'btn sm pri', href: '#/rooms' }, App.icon('video'), 'Phòng gọi học nhóm')
          ));
          ta.placeholder = banned ? 'Tài khoản đang bị cấm nhắn tin.' : 'Nhắn cho mọi người…';
          unMsg = A.F.onSnapshot(A.F.query(A.F.collection(A.db, 'chatGeneral'), A.F.orderBy('createdAt', 'desc'), A.F.limit(100)), function (snap) { paint(docs(snap).reverse(), true); }, function (e) { App.clear(msgs).appendChild(fail(e)); });
          cur.listening = true; ta.focus();
        }
        function tryListenDm() {
          var oid = cur.other.uid, id = tid(M.uid, oid); if (!W.threads.some(function (t) { return t.id === id; })) return; cur.listening = true;
          unMsg = A.F.onSnapshot(A.F.query(A.F.collection(A.db, 'dmThreads', id, 'messages'), A.F.orderBy('createdAt', 'asc'), A.F.limit(300)), function (snap) {
            paint(docs(snap), false);
            var t = W.threads.filter(function (x) { return x.id === id; })[0]; if (t && unreadOf(t, M.uid) && document.visibilityState !== 'hidden') { var rd = {}; rd[M.uid] = Date.now(); A.F.setDoc(A.F.doc(A.db, 'dmThreads', id), { reads: rd }, { merge: true }).catch(function () {}); }
          }, function (e) { cur.listening = false; App.clear(msgs).appendChild(fail(e)); });
        }
        function dmHeader() {
          var o = cur.other;
          var callBtn = window.MTStudyRoomsUI ? h('button', {
            type: 'button',
            class: 'btn sm pri',
            onclick: function () {
              App.btnBusy(callBtn, function () {
                return window.MTStudyRoomsUI.createQuickStudyRoom({
                  title: 'Gọi học nhóm: ' + M.name + ' & ' + (o.name || 'Bạn học'),
                  visibility: 'private',
                  maxMembers: 4
                }).then(function (rm) {
                  var inviteUrl = window.MTStudyRoomsUI.buildRoomInviteUrl(rm);
                  return post('Mời bạn vào Phòng gọi & Chia sẻ màn hình (mã ' + rm.code + '): ' + inviteUrl).then(function () {
                    App.go('#/room/' + encodeURIComponent(rm.id) + '?code=' + encodeURIComponent(rm.code));
                  });
                });
              }).catch(function (e) { App.toast(fe(e).message, 'err'); });
            }
          }, App.icon('video'), 'Gọi & Share màn hình') : null;
          App.clear(head).appendChild(h('div', { class: 'row sp', style: { alignItems: 'center', gap: '8px', flexWrap: 'wrap', width: '100%' } },
            h('div', { class: 'row', style: { alignItems: 'center', gap: '8px' } }, backBtn(), S.ava(o, 34), h('div', null, h('b', null, h('a', { href: '#/u/' + o.uid }, o.name || 'Người dùng')), h('div', { class: 'small muted' }, (o.className ? 'Lớp ' + o.className + ' · ' : '') + 'Tin nhắn riêng — chỉ hai bạn đọc được'))),
            callBtn
          ));
        }
        function openDm(other) {
          resetConv(); cur = { kind: 'dm', other: other }; showMain(); history.replaceState(null, '', '#/chat?dm=' + other.uid); drawSide(); dmHeader();
          ta.placeholder = banned ? 'Tài khoản đang bị cấm nhắn tin.' : 'Nhắn cho ' + (other.name || 'bạn ấy') + '…'; App.clear(msgs).appendChild(h('div', { class: 'muted', style: { textAlign: 'center', padding: '24px' } }, 'Chưa có tin nhắn. Hãy gửi lời chào.'));
          if (!other.name) S.users(A).then(function (us) { var u = us.filter(function (x) { return x.uid === other.uid; })[0]; if (u) { other.name = u.name; other.className = u.className; other.avatarUrl = u.avatarUrl; dmHeader(); } });
          tryListenDm(); ta.focus();
        }
        function post(text, imageUrl) {
          var now = Date.now();
          if (cur.kind === 'room') { var d = { uid: M.uid, name: M.name, className: M.className, avatar: M.avatar || '', text: text || '', createdAt: now }; if (imageUrl) d.imageUrl = imageUrl; return A.F.addDoc(A.F.collection(A.db, 'chatGeneral'), d); }
          var oid = cur.other.uid, id = tid(M.uid, oid), names = {}; names[M.uid] = M.name; names[oid] = cur.other.name || 'Người dùng'; var reads = {}; reads[M.uid] = now;
          return A.F.setDoc(A.F.doc(A.db, 'dmThreads', id), { members: [M.uid, oid].sort(), names: names, lastText: (text || 'Đã gửi một ảnh').slice(0, 120), lastAt: now, lastFrom: M.uid, reads: reads }, { merge: true })
            .then(function () { var md = { uid: M.uid, text: text || '', createdAt: now }; if (imageUrl) md.imageUrl = imageUrl; return A.F.addDoc(A.F.collection(A.db, 'dmThreads', id, 'messages'), md); }).then(function () { if (!cur.listening) tryListenDm(); });
        }
        function send() { var t = ta.value.trim(); if (!t || banned || !cur.kind) return; if (S.wait('msg', 800)) return; ta.value = ''; post(t.slice(0, cur.kind === 'room' ? 500 : 1000)).catch(function (e) { App.toast(fe(e).message, 'err'); ta.value = t; }); }
        function sendImage() { if (banned || !cur.kind) return; S.pickImage({ max: 1024, maxBytes: 500 * 1024 }).then(function (b) { return S.upload(A, 'chat', b).then(function (url) { return post('', url); }); }).catch(function (e) { if (e.message !== 'cancel') App.toast(fe(e).message, 'err'); }); }
        function newDm() {
          var box = h('div', { class: 'col', style: { gap: '8px' } }), s = h('input', { type: 'search', placeholder: 'Tìm theo tên hoặc lớp…', 'aria-label': 'Tìm người dùng' }), list = h('div', { class: 'col chat-pick', style: { gap: '4px', maxHeight: '300px', overflowY: 'auto' } });
          box.appendChild(s); box.appendChild(list); var all = [];
          function draw() { var kw = s.value.trim().toLowerCase(); App.clear(list); var shown = all.filter(function (u) { return u.uid !== M.uid && (!kw || (u.name + ' ' + u.className + ' ' + u.school).toLowerCase().indexOf(kw) >= 0); }).slice(0, 60);
            if (!shown.length) list.appendChild(h('div', { class: 'muted small' }, 'Không tìm thấy ai. (Chỉ hiện người đã mở Diễn đàn/Trò chuyện.)'));
            shown.forEach(function (u) { list.appendChild(h('button', { class: 'chat-item', type: 'button', onclick: function () { closeModal(); openDm({ uid: u.uid, name: u.name, className: u.className, avatarUrl: u.avatarUrl }); } }, S.ava(u, 36), h('span', { class: 'chat-it' }, h('b', null, u.name), h('span', { class: 'small muted' }, [u.className ? 'Lớp ' + u.className : '', u.school || ''].filter(Boolean).join(' · '))))); }); }
          s.addEventListener('input', draw);
          App.modal('Tin nhắn mới', box, [{ label: 'Đóng', onclick: function (c) { c(); } }]);
          function closeModal() { var b = Array.prototype.slice.call(document.querySelectorAll('[role=dialog] button')).filter(function (x) { return x.textContent === 'Đóng'; })[0]; if (b) b.click(); }
          S.users(A).then(function (us) { all = us; draw(); }).catch(function (e) { App.clear(list).appendChild(fail(e)); });
        }
        if (q && q.dm) { if (q.dm === M.uid) openRoom(); else openDm({ uid: q.dm, name: null }); } else { openRoom(); wrap.classList.remove('show-main'); }
        return h('div', null, shell('Trò chuyện'), wrap);
      });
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
          search.addEventListener('input', function () { var kw = search.value.trim().toLowerCase(); App.clear(res); if (kw.length < 2) return; S.users(A).then(function (us) { us.filter(function (u) { return (u.name + ' ' + u.className).toLowerCase().indexOf(kw) >= 0; }).slice(0, 8).forEach(function (u) { res.appendChild(h('div', { class: 'row', style: { gap: '8px', alignItems: 'center' } }, h('span', null, u.name + (u.className ? ' · ' + u.className : '')), h('button', { class: 'btn sm', type: 'button', onclick: function () { banUser(u.uid, u.name, 'Quản trị cấm').then(function () { App.toast('Đã cấm ' + u.name, 'ok'); loadBans(); }).catch(function (e) { App.toast(fe(e).message, 'err'); }); } }, 'Cấm'))); }); }); });
          banBox.appendChild(search); banBox.appendChild(res);
          if (!bs.length) banBox.appendChild(h('div', { class: 'muted' }, 'Chưa cấm ai.'));
          bs.forEach(function (b) { banBox.appendChild(h('div', { class: 'row', style: { gap: '8px', alignItems: 'center', flexWrap: 'wrap' } }, h('b', null, b.name || b.uid), h('span', { class: 'small muted' }, b.reason || ''), h('button', { class: 'btn sm', type: 'button', onclick: function () { A.F.deleteDoc(A.F.doc(A.db, 'bans', b.uid)).then(function () { App.toast('Đã gỡ cấm', 'ok'); loadBans(); }); } }, 'Gỡ cấm'))); });
        }).catch(function (e) { banBox.appendChild(fail(e)); });
      }
      function loadPosts() {
        return A.F.getDocs(A.F.query(A.F.collection(A.db, 'forumPosts'), A.F.orderBy('createdAt', 'desc'), A.F.limit(30))).then(function (s) {
          var ps = docs(s); if (!ps.length) postBox.appendChild(h('div', { class: 'muted' }, 'Chưa có bài viết.'));
          ps.forEach(function (p) { postBox.appendChild(h('div', { class: 'row', style: { gap: '8px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' } }, h('a', { href: '#/forum/post/' + p.id }, (p.pinned ? '[Ghim] ' : '') + p.title), h('span', { class: 'small muted' }, who(p) + ' · ' + ago(p.createdAt) + ' · ' + (p.likes || []).length + ' thích · ' + (p.commentCount || 0) + ' bình luận'))); });
        }).catch(function (e) { postBox.appendChild(fail(e)); });
      }
      loadRep(); loadBans(); loadPosts(); return root;
    }).catch(function (e) { return fail(e); });
  }
  App.extAdmin = (App.extAdmin || []).filter(function (x) { return x[0] !== 'forum'; }).concat([['forum', 'Diễn đàn & chat', adminTab]]);
  window.MTForum = { cleanup: cleanup };
})();
