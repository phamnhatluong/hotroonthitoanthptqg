/* Giao diện tài khoản đám mây (Firebase Auth) và danh sách báo cáo đã lưu (Firebase Storage + ảnh Cloudinary). Logic ở js/cloud-account.js. */
(function () {
  'use strict';
  var h = App.h, C = window.MTCloud;
  var LABEL = { 'quay ra sau': 'Quay ra sau / không thấy mặt', 'liếc sang nhìn bài': 'Quay/liếc sang bên', 'cúi xuống': 'Cúi thấp khỏi bàn' };

  /** Khung đăng nhập/đăng ký/đăng xuất. Tự cập nhật khi trạng thái đăng nhập đổi. */
  function bar() {
    var root = h('div', { class: 'card col', style: { gap: '8px' } }), msg = h('div', { class: 'small', role: 'status' }), unsub = null, mode = 'in';
    function say(t, bad) { msg.textContent = t || ''; msg.className = 'small' + (bad ? ' err' : ' muted'); if (bad) msg.style.color = 'var(--bad)'; else msg.style.color = ''; }
    function render(user, ready) {
      if (root.isConnected) root.__seen = true; else if (root.__seen) { if (unsub) unsub(); return; }
      App.clear(root);
      root.appendChild(h('b', null, 'Tài khoản đám mây (lưu báo cáo & ảnh theo tài khoản)'));
      if (!C.firebaseReady()) { root.appendChild(h('div', { class: 'small muted' }, 'Chưa cấu hình Firebase nên chức năng lưu theo tài khoản đang tắt. Công cụ vẫn dùng bình thường nhưng kết quả không được lưu. Người quản trị xem README-CLOUD.md để thay key.')); return; }
      if (!ready) { root.appendChild(h('div', { class: 'small muted' }, 'Đang kiểm tra đăng nhập…')); return; }
      if (user) {
        mode = 'in';   // đăng nhập xong thì lần sau hiện lại form "Đăng nhập"
        root.appendChild(h('div', { class: 'row sp', style: { gap: '8px' } }, h('span', null, 'Đã đăng nhập: ', h('b', null, user.displayName || user.email), user.displayName ? h('span', { class: 'muted small' }, ' (' + user.email + ')') : null),
          h('button', { class: 'btn sm', type: 'button', onclick: function (ev) { App.btnBusy(ev.currentTarget, function () { return window.MTAuth ? MTAuth.signOut() : C.signOut(); }).catch(function (e) { say(e.message, true); }); } }, 'Đăng xuất')));
        root.appendChild(h('div', { class: 'small muted' }, C.cloudinaryReady() ? 'Báo cáo lưu ở Firebase Storage, ảnh minh chứng ở Cloudinary — đều nằm trong khu vực riêng của tài khoản này.' : 'Cloudinary chưa cấu hình: báo cáo lưu được nhưng không tải ảnh lên được.'));
        root.appendChild(msg); return;
      }
      var email = h('input', { type: 'email', autocomplete: 'username', placeholder: 'email@vidu.com', 'aria-label': 'Email' }), pw = h('input', { type: 'password', autocomplete: mode === 'up' ? 'new-password' : 'current-password', placeholder: 'Mật khẩu (≥ 6 ký tự)', 'aria-label': 'Mật khẩu' }), nm = h('input', { type: 'text', autocomplete: 'name', placeholder: 'Tên hiển thị (tùy chọn)', 'aria-label': 'Tên hiển thị' });
      function run(btn, fn) { say(''); App.btnBusy(btn, fn).catch(function (e) { say(e.message, true); }); }
      var go = h('button', { class: 'btn pri', type: 'button', onclick: function (ev) { var b = ev.currentTarget; if (!email.value.trim() || !pw.value) { say('Nhập email và mật khẩu.', true); return; } run(b, function () { return mode === 'up' ? C.signUp(email.value.trim(), pw.value, nm.value.trim()) : C.signIn(email.value.trim(), pw.value); }); } }, mode === 'up' ? 'Tạo tài khoản' : 'Đăng nhập');
      var sw = h('button', { class: 'btn sm', type: 'button', onclick: function () { mode = mode === 'up' ? 'in' : 'up'; render(user, ready); } }, mode === 'up' ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có? Tạo tài khoản');
      var row = h('div', { class: 'row' }, go, sw);
      if ((C.cfg().enableGoogleLogin) !== false) row.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function (ev) { run(ev.currentTarget, function () { return C.signInGoogle(); }); } }, 'Đăng nhập bằng Google'));
      row.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function (ev) { if (!email.value.trim()) { say('Nhập email trước để nhận thư đặt lại mật khẩu.', true); return; } run(ev.currentTarget, function () { return C.resetPassword(email.value.trim()).then(function () { say('Đã gửi thư đặt lại mật khẩu (nếu email có tài khoản).'); }); }); } }, 'Quên mật khẩu'));
      root.appendChild(h('div', { class: 'small muted' }, 'Đăng nhập để lưu báo cáo và ảnh minh chứng vào tài khoản của bạn (không bắt buộc để dùng công cụ).'));
      root.appendChild(email); root.appendChild(pw); if (mode === 'up') root.appendChild(nm); root.appendChild(row); root.appendChild(msg);
    }
    render(C.state.user, C.state.ready);
    if (C.firebaseReady()) { unsub = C.onAuth(render); C.init().catch(function (e) { App.clear(root); root.appendChild(h('b', null, 'Tài khoản đám mây')); root.appendChild(h('div', { class: 'small', style: { color: 'var(--bad)' } }, 'Không tải được Firebase (' + C.errMsg(e) + '). Kiểm tra mạng hoặc cấu hình trong cloud-config.js.')); }); }
    return root;
  }

  function when(ms) { try { return new Date(ms).toLocaleString('vi-VN'); } catch (_) { return String(ms); } }

  /** Tab "Đã lưu của tôi". */
  function historyPanel() {
    var root = h('div', { class: 'col' }), list = h('div', { class: 'col' }), detail = h('div', { class: 'col' }), unsub = null, loaded = false;
    function showReport(rep) {
      App.clear(detail);
      var imgs = rep.events.filter(function (e) { return e.img; }).length;
      detail.appendChild(h('div', { class: 'card col', style: { gap: '8px' } }, h('b', null, (rep.kind === 'video' ? 'Video: ' : 'Camera: ') + (rep.source || '—')), h('div', { class: 'small muted' }, 'Lưu lúc ' + (rep.createdAt ? when(rep.createdAt) : '—') + ' · ' + rep.total_alerts + ' mốc · ' + imgs + ' ảnh'),
        rep.events.length ? h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, h('th', null, 'Mốc'), h('th', null, 'Dấu hiệu'), h('th', null, 'Ảnh'))),
          h('tbody', null, rep.events.map(function (e) {
            var im = e.img ? h('a', { href: e.img.url, target: '_blank', rel: 'noopener noreferrer' }, h('img', { src: C.thumbUrl(e.img.url, 240), alt: 'Ảnh tại ' + e.timecode, loading: 'lazy', referrerpolicy: 'no-referrer', style: { width: '120px', borderRadius: '8px', display: 'block' } })) : h('span', { class: 'muted small' }, '—');
            return h('tr', null, h('td', null, e.timecode), h('td', null, e.reasons.map(function (r) { return LABEL[r] || r; }).join(', ')), h('td', null, im));
          })))) : h('div', { class: 'muted small' }, 'Báo cáo này không có mốc nào.')));
    }
    function refresh() {
      App.clear(list); list.appendChild(h('div', { class: 'small muted' }, 'Đang tải danh sách…'));
      C.listReports().then(function (items) {
        App.clear(list);
        if (!items.length) { list.appendChild(h('div', { class: 'card' }, 'Chưa có báo cáo nào được lưu. Dùng nút "Lưu báo cáo vào tài khoản" ở tab Camera hoặc Video.')); return; }
        items.forEach(function (it) {
          var row = h('div', { class: 'card row sp', style: { gap: '8px', padding: '10px 12px' } }, h('div', null, h('b', null, when(it.at)), h('div', { class: 'small muted' }, it.kind === 'video' ? 'Video quay sẵn' : 'Camera trực tiếp')),
            h('div', { class: 'row' },
              h('button', { class: 'btn sm', type: 'button', onclick: function (ev) { App.btnBusy(ev.currentTarget, function () { return C.getReport(it.name).then(showReport); }).catch(function (e) { App.toast(e.message, 'err'); }); } }, 'Xem'),
              h('button', { class: 'btn sm', type: 'button', onclick: function (ev) { del(it, ev.currentTarget); } }, 'Xóa')));
          list.appendChild(row);
        });
      }).catch(function (e) { App.clear(list); list.appendChild(h('div', { class: 'alert bad' }, 'Không tải được danh sách: ' + e.message)); });
    }
    function del(it, btn) {
      if (!window.confirm('Xóa báo cáo này và các ảnh minh chứng của nó? Không thể khôi phục.')) return;
      App.btnBusy(btn, function () {
        return C.deleteReport(it.name).catch(function (e) {
          if (!window.confirm('Không xóa được ảnh trên Cloudinary (' + e.message + ').\nChỉ xóa báo cáo và để ảnh lại trên Cloudinary?\n(Ảnh còn lại có thể xóa thủ công theo tag uid_… trong Cloudinary.)')) throw Object.assign(new Error('Đã hủy xóa.'), { cancelled: true });
          return C.deleteReport(it.name, { keepImages: true });
        });
      }).then(function () { App.toast('Đã xóa.', 'ok'); App.clear(detail); refresh(); }).catch(function (e) { if (!e.cancelled) App.toast(e.message, 'err'); });
    }
    function render(user, ready) {
      if (root.isConnected) root.__seen = true; else if (root.__seen) { if (unsub) unsub(); return; }
      if (!C.firebaseReady()) { App.clear(list); list.appendChild(h('div', { class: 'card' }, 'Chưa cấu hình Firebase (xem README-CLOUD.md).')); return; }
      if (!ready) return;
      if (!user) { loaded = false; App.clear(list); App.clear(detail); list.appendChild(h('div', { class: 'card' }, 'Đăng nhập ở khung "Tài khoản đám mây" phía trên để xem các báo cáo đã lưu.')); return; }
      if (!loaded) { loaded = true; refresh(); }
    }
    root.appendChild(list); root.appendChild(detail);
    if (C.firebaseReady()) { unsub = C.onAuth(render); C.init().catch(function () {}); }
    render(C.state.user, C.state.ready);
    return root;
  }

  window.MTCloudUI = { bar: bar, historyPanel: historyPanel, accountCard: bar };
})();
