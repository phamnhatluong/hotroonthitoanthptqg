/*
 * MTAuth — cổng đăng nhập bắt buộc + quyền quản trị + ảnh đại diện.
 *  - Danh tính do Firebase Authentication (MTCloud) cấp. Chưa đăng nhập → chỉ thấy màn hình đăng nhập/đăng ký.
 *  - Quản trị viên = email nằm trong MT_CLOUD.adminEmails (cloud-config.js) VÀ đã xác minh email. Tài khoản khác không thấy mục Quản trị
 *    và backend trong trình duyệt trả 403 cho các API quản trị.
 *  LƯU Ý TRUNG THỰC: đây là website tĩnh — dữ liệu và "máy chủ" chạy trong trình duyệt, nên người rành kỹ thuật vẫn có thể can thiệp vào
 *  trình duyệt CỦA CHÍNH HỌ. Việc ẩn/chặn ở đây ngăn người dùng thường, chưa phải bảo mật cấp máy chủ (xem README-ND.md).
 */
(function () {
  'use strict';
  var h = App.h;
  var A = window.MTAuth = { error: null, started: false };
  var lower = function (s) { return String(s || '').trim().toLowerCase(); };

  function adminList() { var c = (window.MTCloud && MTCloud.cfg && MTCloud.cfg()) || window.MT_CLOUD || {}; return (c.adminEmails || []).map(lower).filter(Boolean); }
  A.isAdminEmail = function (e) { return adminList().indexOf(lower(e)) >= 0; };
  function roleFor(fu) { return fu && fu.emailVerified && A.isAdminEmail(fu.email) ? 'admin' : 'student'; }

  // ---------------- Ảnh đại diện ----------------
  var PRESETS = [['f', '#DBEAFE'], ['∑', '#D1FAE5'], ['π', '#FEF3C7'], ['∫', '#E0E7FF'], ['Δ', '#FCE7F3'], ['∞', '#CCFBF1'], ['√', '#F3E8FF'], ['θ', '#FEE2E2'], ['λ', '#CFFAFE'], ['α', '#E5E7EB'], ['β', '#FEF9C3'], ['Ω', '#FFEDD5']];
  var avKey = function (uid) { return 'mt_avatar_' + uid; };
  A.getAvatar = function (uid) { try { return JSON.parse(localStorage.getItem(avKey(uid)) || 'null'); } catch (_) { return null; } };
  function putLocal(uid, v) { try { if (v) localStorage.setItem(avKey(uid), JSON.stringify(v)); else localStorage.removeItem(avKey(uid)); } catch (_) {} }
  A.avatarEl = function (u, size) {
    var av = u && u.uid ? A.getAvatar(u.uid) : null, el;
    if (av && av.t === 'img') { el = h('span', { class: 'avatar has-img' }, h('img', { src: av.d, alt: '' })); }
    else if (av && av.t === 'emo') { el = h('span', { class: 'avatar', style: { background: av.c, fontSize: '1.05rem' } }, av.e); }
    else el = h('span', { class: 'avatar' }, ((u && (u.name || u.email)) || '?').trim().charAt(0).toUpperCase());
    if (size) { el.style.width = size + 'px'; el.style.height = size + 'px'; if (!(av && av.t === 'emo')) el.style.fontSize = Math.round(size * 0.4) + 'px'; }
    return el;
  };
  function resizeToJpeg(file, side) {
    return new Promise(function (res, rej) {
      if (!/^image\//.test(file.type)) return rej(new Error('Hãy chọn một tệp ảnh.'));
      if (file.size > 8 * 1024 * 1024) return rej(new Error('Ảnh quá lớn (tối đa 8 MB).'));
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var s = Math.min(img.width, img.height), sx = (img.width - s) / 2, sy = (img.height - s) / 2, c = document.createElement('canvas'); c.width = c.height = side;
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, side, side); x.drawImage(img, sx, sy, s, s, 0, 0, side, side); URL.revokeObjectURL(url);
        var q = 0.85, d = c.toDataURL('image/jpeg', q); while (d.length > 150000 && q > 0.4) { q -= 0.1; d = c.toDataURL('image/jpeg', q); } res(d);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Không đọc được ảnh này.')); };
      img.src = url;
    });
  }
  function setAvatar(v) {
    var u = App.state.user; if (!u || !u.uid) return Promise.resolve();
    putLocal(u.uid, v); if (window.App && App.renderHeader) App.renderHeader();
    if (!(window.MTCloud && MTCloud.firebaseReady())) return Promise.resolve();
    // đồng bộ: ảnh lên Cloudinary, URL lưu ở publicUsers/<uid>.avatarUrl (không cần Firebase Storage; không bắt buộc, lỗi thì chỉ còn ảnh trên máy này)
    var setMine = function (url) { if (window.MTSocial && MTSocial.mine) MTSocial.mine.avatarUrl = url || ''; };
    if (v && v.t === 'img') { var pr = u.profile || {}; return MTCloud.saveAvatar(v.d, { name: u.name, className: window.MTNorm ? MTNorm.cls(pr.className) : pr.className, school: window.MTNorm ? MTNorm.schoolLocal(pr.school) : pr.school }).then(setMine).catch(function () {}); }
    return MTCloud.deleteAvatar().then(function () { setMine(''); }).catch(function () {});
  }
  A.avatarCard = function () {
    var u = App.state.user, box = h('div', { class: 'card col' }), prev = h('div', { class: 'av-prev' });
    var paint = function () { App.clear(prev).appendChild(A.avatarEl(App.state.user, 84)); };
    var file = h('input', { type: 'file', accept: 'image/*', hidden: true });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0]; if (!f) return;
      resizeToJpeg(f, 192).then(function (d) { return setAvatar({ t: 'img', d: d }); }).then(function () { paint(); App.toast('Đã cập nhật ảnh đại diện', 'ok'); }).catch(function (e) { App.toast(e.message, 'err'); });
      file.value = '';
    });
    var openBgEditor = function (afterSave) {
      if (window.MTSocial && typeof MTSocial.openProfileBgModal === 'function') {
        MTSocial.openProfileBgModal({
          uid: u && u.uid,
          name: (u && u.name) || 'Trang cá nhân',
          onSaved: function (cfgObj) { if (afterSave) afterSave(cfgObj); }
        });
      } else if (window.MTUserPalette && typeof MTUserPalette.openModal === 'function') {
        MTUserPalette.openModal('bg');
      }
    };

    var bgThumbWrap = h('div', { class: 'av-bg-thumb-wrap' });
    var bgThumb = h('div', { class: 'av-bg-thumb' });
    bgThumbWrap.appendChild(bgThumb);
    var bgSummary = h('div', { class: 'small muted' }, 'Đang kiểm tra nền trang cá nhân…');

    function motionTitle(id) {
      var list = (window.MTUserPalette && MTUserPalette.BG_MOTIONS) || [
        { id: 'none', label: 'Tĩnh' }, { id: 'kenburns', label: 'Zoom điện ảnh' },
        { id: 'drift', label: 'Trôi nhẹ' }, { id: 'breathe', label: 'Hơi thở êm' },
        { id: 'wave', label: 'Sóng nghiêng' }, { id: 'aurora', label: 'Ánh sáng trôi' }
      ];
      for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].label;
      return 'Tĩnh';
    }

    function paintBgPreview(cfgObj) {
      if (!cfgObj && window.MTSocial && MTSocial.readLocalProfileBg && u && u.uid) {
        cfgObj = MTSocial.readLocalProfileBg(u.uid);
      }
      bgThumb.style.backgroundImage = '';
      bgThumb.style.backgroundColor = '';
      bgThumb.removeAttribute('data-bg-motion');
      if (!cfgObj || (cfgObj.mode !== 'color' && cfgObj.mode !== 'image')) {
        bgSummary.textContent = 'Chưa đặt nền công khai — bấm để chọn màu Lazi, ảnh/GIF & chuyển động.';
        return;
      }
      if (cfgObj.mode === 'image' && cfgObj.imageUrl) {
        bgThumb.style.backgroundImage = 'url("' + String(cfgObj.imageUrl).replace(/"/g, '\\"') + '")';
      } else if (cfgObj.mode === 'color' && cfgObj.color) {
        bgThumb.style.backgroundColor = cfgObj.color;
      }
      if (cfgObj.motion && cfgObj.motion !== 'none') {
        bgThumb.setAttribute('data-bg-motion', cfgObj.motion);
      }
      bgSummary.textContent = (cfgObj.mode === 'image' ? 'Ảnh/GIF công khai' : ('Màu ' + (cfgObj.color || '#DC2626')))
        + ' · Chuyển động: ' + motionTitle(cfgObj.motion || 'none');
    }

    var grid = h('div', { class: 'av-grid' });
    PRESETS.forEach(function (p) { grid.appendChild(h('button', { type: 'button', class: 'av-opt', style: { background: p[1] }, 'aria-label': 'Chọn biểu tượng ' + p[0], onclick: function () { setAvatar({ t: 'emo', e: p[0], c: p[1] }).then(function () { paint(); App.toast('Đã đổi ảnh đại diện', 'ok'); }); } }, p[0])); });
    box.appendChild(h('h2', { style: { margin: 0 } }, 'Ảnh đại diện & Nền trang cá nhân'));
    box.appendChild(h('div', { class: 'row', style: { alignItems: 'center', gap: '16px', flexWrap: 'wrap' } }, prev, h('div', { class: 'col', style: { gap: '8px' } },
      h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } },
        h('button', { class: 'btn pri', type: 'button', onclick: function () { file.click(); } }, 'Tải ảnh lên'),
        h('button', { class: 'btn', type: 'button', onclick: function () { openBgEditor(paintBgPreview); } }, 'Đổi nền & chuyển động'),
        h('button', { class: 'btn', type: 'button', onclick: function () { setAvatar(null).then(function () { paint(); App.toast('Đã xóa ảnh đại diện', 'ok'); }); } }, 'Dùng chữ cái tên')),
      h('div', { class: 'small muted' }, 'Ảnh được cắt vuông, thu nhỏ 192×192 và lưu trên thiết bị này' + (window.MTCloud && MTCloud.firebaseReady() ? ' (đồng bộ lên tài khoản nếu Storage cho phép).' : '.')))));
    box.appendChild(h('div', { class: 'small muted' }, 'Hoặc chọn một biểu tượng:')); box.appendChild(grid);
    box.appendChild(h('div', { class: 'av-bg-sep' },
      h('div', { class: 'row sp', style: { gap: '8px', flexWrap: 'wrap' } },
        h('b', null, 'Nền & Chuyển động trang cá nhân (mọi người vào trang bạn đều thấy)'),
        h('a', { class: 'small', href: '#/u/me' }, 'Xem trang cá nhân →')
      ),
      h('div', { class: 'av-bg-mini-row' },
        bgThumbWrap,
        h('div', { class: 'col', style: { flex: '1', minWidth: '180px', gap: '4px' } }, bgSummary),
        h('button', { class: 'btn sm pri', type: 'button', onclick: function () { openBgEditor(paintBgPreview); } }, 'Tùy chỉnh nền & chuyển động')
      )
    ));
    box.appendChild(file); paint(); paintBgPreview(null);
    if (u && u.uid && window.MTCloud && MTCloud.loadProfileBg && MTCloud.firebaseReady()) {
      MTCloud.loadProfileBg(u.uid).then(function (remoteBg) {
        if (remoteBg && box.isConnected) paintBgPreview(remoteBg);
      }).catch(function () {});
    }
    return box;
  };

  // Giữ uid/emailVerified khi nơi khác gán App.state.user = (bản ghi từ backend, không có các trường Firebase)
  (function () {
    var cur = App.state.user || null;
    Object.defineProperty(App.state, 'user', { configurable: true, enumerable: true, get: function () { return cur; }, set: function (v) {
      if (v && cur && cur.uid && !v.uid && (lower(v.email) === lower(cur.email) || (cur.isAnonymous && /@anon\.local$/.test(lower(v.email))) || !cur.email)) {
        v = Object.assign({}, v, { uid: cur.uid, isAnonymous: cur.isAnonymous, emailVerified: cur.emailVerified, profile: cur.profile, profileOk: cur.profileOk });
      }
      cur = v;
    } });
  })();

  // ---------------- Trạng thái đăng nhập ----------------
  var firstResolve = null, waiters = [];
  function apply(fu) {
    if (!fu) {
      window.MT_CUR = null;
      App.state.user = null;
      if (window.MTUserPalette) MTUserPalette.syncActiveUser('guest');
      if (window.MTFirebaseProgress && MTFirebaseProgress.service) MTFirebaseProgress.service.resetSession();
      return Promise.resolve();
    }
    var role = roleFor(fu), name = fu.displayName || (fu.isAnonymous ? 'Khách Khám Phá' : (fu.email || '').split('@')[0]);
    window.MT_CUR = { uid: fu.uid, email: fu.email || ('guest_' + fu.uid.slice(0, 6) + '@anon.local'), name: name, role: role, emailVerified: !!fu.emailVerified, isAnonymous: !!fu.isAnonymous };
    return App.get('/api/me').then(function (r) {
      var dn = fu.displayName && fu.displayName.trim();
      if (dn && r.user && r.user.name !== dn && (r.user.name === (fu.email || '').split('@')[0] || r.user.name === 'Bạn')) return App.api('PATCH', '/api/me', { name: dn }).then(function (x) { return { user: x.user }; }).catch(function () { return r; });
      return r;
    }).then(function (r) {
      var u = Object.assign({}, r.user || {}, { uid: fu.uid, email: fu.email || '', isAnonymous: !!fu.isAnonymous, emailVerified: !!fu.emailVerified, role: role, name: (r.user && r.user.name && !fu.isAnonymous) ? r.user.name : name });
      App.state.user = u;
      if (window.MTUserPalette) MTUserPalette.syncActiveUser(fu.uid);
      if (!fu.isAnonymous && !A.getAvatar(fu.uid) && window.MTCloud && MTCloud.firebaseReady()) MTCloud.loadAvatar().then(function (d) { if (d) { putLocal(fu.uid, { t: 'img', d: d }); if (App.renderHeader) App.renderHeader(); } }).catch(function () {});
    }).then(function () {
      if (fu.isAnonymous) {
        App.state.user.profile = App.state.user.profile || { className: '', school: '' };
        App.state.user.profileOk = true;
        return null;
      }
      return window.MTProfile ? MTProfile.load(App.state.user) : null;
    }).then(function () {
      if (window.MTFirebaseProgress && MTFirebaseProgress.service) {
        return MTFirebaseProgress.service.ensureLoaded(fu.uid, App.state.user && App.state.user.name).then(function (doc) {
          if (window.MTUserPalette) MTUserPalette.syncFromProgressDoc(fu.uid, doc);
        }).catch(function () {});
      }
    }).catch(function (e) { A.error = e.message; });
  }
  A.start = function () {
    if (A.started) return A.promise; A.started = true;
    A.promise = new Promise(function (resolve) {
      firstResolve = resolve;
      if (!(window.MTCloud && MTCloud.firebaseReady())) { A.error = 'Chưa cấu hình đăng nhập (Firebase). Hãy điền khóa trong cloud-config.js — xem README-CLOUD.md.'; return resolve(); }
      MTCloud.init().catch(function (e) { A.error = 'Không kết nối được dịch vụ đăng nhập: ' + e.message + '. Kiểm tra mạng rồi tải lại trang.'; resolve(); });
      MTCloud.onAuth(function (fu, ready) {
        if (!ready) return;
        apply(fu).then(function () {
          if (window.MTEcoUI) { try { MTEcoUI.boot(); } catch (_) {} }
          var r = firstResolve; firstResolve = null; waiters.splice(0).forEach(function (w) { w(); });
          if (r) r(); else if (App.render) { if (App.renderHeader) App.renderHeader(); App.render(); }
        });
      });
    });
    return A.promise;
  };
  function afterAuth() { return new Promise(function (res) { var t = setTimeout(res, 6000); waiters.push(function () { clearTimeout(t); res(); }); }); }
  A.signIn = function (email, pw) { var w = afterAuth(); return MTCloud.signIn(email, pw).then(function () { return w; }); };
  A.signUp = function (name, email, pw) {
    var cleanName = String(name || '').trim();
    var w = afterAuth();
    return MTCloud.signUp(email, pw, cleanName).then(function () {
      MTCloud.sendVerification().catch(function () {});
      return w;
    }).then(function () {
      if (cleanName && App.state.user && App.state.user.name !== cleanName) {
        if (window.MT_CUR) window.MT_CUR.name = cleanName;
        return App.api('PATCH', '/api/me', { name: cleanName }).then(function (r) {
          if (r && r.user) App.state.user = r.user;
        }).catch(function () {});
      }
    });
  };
  A.google = function () { var w = afterAuth(); return MTCloud.signInGoogle().then(function () { return w; }); };
  A.guest = function () { var w = afterAuth(); return MTCloud.signInAnonymous().then(function () { return w; }); };
  A.linkEmail = function (name, email, pw) { return MTCloud.linkWithEmail(email, pw, name).then(function () { return apply(MTCloud.state.user); }); };
  A.linkGoogle = function () { return MTCloud.linkWithGoogle().then(function () { return apply(MTCloud.state.user); }); };
  A.reset = function (email) { return MTCloud.resetPassword(email); };
  A.signOut = function () { return MTCloud.signOut().then(function () { window.MT_CUR = null; App.state.user = null; if (window.MTUserPalette) MTUserPalette.syncActiveUser('guest'); if (App.renderHeader) App.renderHeader(); App.go('#/'); }); };

  // ---------------- Chế độ khách xem giao diện; màn hình gate chỉ dùng cho login/register/forgot/setup ----------------
  var AUTH_ONLY = /^\/(login|register|forgot)$/;
  var render0 = App.render;
  App.render = function () {
    var path = (location.hash || '#/').slice(1).split('?')[0] || '/';
    if (!App.state.user) {
      if (AUTH_ONLY.test(path)) {
        document.body.classList.add('gate');
      } else {
        document.body.classList.remove('gate');
      }
    } else {
      document.body.classList.remove('gate');
      // Chưa có lớp/trường → chỉ được vào trang hoàn tất hồ sơ
      if (App.state.user.profileOk === false) { document.body.classList.add('gate'); if (path !== '/setup') { location.replace('#/setup'); return; } }
      else if (path === '/setup') { location.replace('#/'); return; }
      if (AUTH_ONLY.test(path)) { location.replace('#/'); return; } // đã đăng nhập mà đang ở trang đăng nhập/đăng ký → về Trang chủ
    }
    return render0.apply(this, arguments);
  };

  // ---------------- Thanh nhắc xác minh email (chỉ với email nằm trong danh sách quản trị) ----------------
  function syncBanner() {
    var old = document.getElementById('vbar'); if (old) old.remove();
    var u = App.state.user; if (!u || !A.isAdminEmail(u.email) || u.emailVerified) return;
    var bar = h('div', { id: 'vbar', class: 'vbar', role: 'status' }, h('span', null, 'Email quản trị chưa được xác minh nên mục Quản trị đang bị khóa.'),
      h('button', { class: 'btn sm', type: 'button', onclick: function () { MTCloud.sendVerification().then(function () { App.toast('Đã gửi email xác minh. Mở email, bấm liên kết rồi bấm "Tôi đã xác minh".', 'ok'); }).catch(function (e) { App.toast(e.message, 'err'); }); } }, 'Gửi email xác minh'),
      h('button', { class: 'btn sm pri', type: 'button', onclick: function () { MTCloud.reloadUser().then(function () { return apply(MTCloud.state.user); }).then(function () { App.renderHeader && App.renderHeader(); App.render(); }); } }, 'Tôi đã xác minh'));
    document.body.insertBefore(bar, document.body.firstChild);
  }
  var rh = App.renderHeader;
  if (rh) App.renderHeader = function () { var r = rh.apply(this, arguments); try { syncBanner(); } catch (_) {} return r; };
})();
