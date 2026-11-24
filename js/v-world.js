/*
 * MathTutor World — giao diện, lưu/tải thế giới (Firestore, theo chunk), xây dựng, cốt truyện "THE LOST EQUATION", cộng đồng.
 * Routes: #/world (đảo của tôi), #/world/:uid (tham quan), #/worlds (Community Hub).
 * Bộ máy 3D (js/mt-voxel.js) chỉ được tải khi vào các trang này. Luật/số liệu: MTEco; dữ liệu thế giới: MTWorldData; dữ liệu Firestore: MTEcon.
 */
(function () {
  'use strict';
  var h = App.h, E = window.MTEco, M = window.MTEcon, D = window.MTWorldData;
  var MODE_LABEL = { private: 'Riêng tư', friends: 'Chỉ người được mời', public: 'Công khai' };

  function loadEngine() {
    if (window.MTVoxel) return Promise.resolve();
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = 'js/mt-voxel.js?v=e1'; s.onload = res; s.onerror = function () { rej(new Error('Không tải được bộ máy 3D.')); }; document.head.appendChild(s); });
  }
  function webglOk() { try { var c = document.createElement('canvas'); return !!(c.getContext('webgl') || c.getContext('experimental-webgl')); } catch (_) { return false; } }
  function now() { return Date.now(); }
  function key3(x, y, z) { return x + ',' + y + ',' + z; }
  function hashStr(s) { var x = 5381; s = String(s); for (var i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return x >>> 0; }
  function errMsg(e) { return (e && (e.message || e.code)) || 'Lỗi không xác định'; }
  function needLogin() { return App.empty('user', 'Cần đăng nhập', 'MathTutor World lưu đảo của bạn vào tài khoản.', h('a', { class: 'btn pri', href: '#/login' }, 'Đăng nhập')); }
  function needFirebase() { return App.empty('cloud', 'Chưa bật đám mây', 'Cần cấu hình Firebase để lưu thế giới (xem DEPLOY.md).'); }

  // ================================================================ kho dữ liệu thế giới (Firestore)
  function Store(A, owner, S) {
    this.A = A; this.owner = owner; this.S = S; this.uid = A.uid; this.world = null; this.delta = new Map(); this.ver = {}; this.dirty = {}; this.ops = {}; this.placed = 0; this.role = owner === A.uid ? 'owner' : 'visitor'; this.region = null;
  }
  var SP = Store.prototype;
  SP.ref = function () { var F = this.A.F; return F.doc.apply(F, [this.A.db, 'worlds', this.owner].concat([].slice.call(arguments))); };
  SP.coll = function (name) { var F = this.A.F; return F.collection(this.A.db, 'worlds', this.owner, name); };
  SP.loadWorld = function () {
    var self = this, F = this.A.F;
    return M.step('đọc worlds/' + this.owner, F.getDoc(this.ref())).then(function (d) {
      if (!d.exists()) {
        if (self.role !== 'owner') throw new Error('Thế giới này không tồn tại.');
        var w = { uid: self.uid, ownerName: (App.state.user && (App.state.user.displayName || App.state.user.name)) || 'Người chơi', name: 'Đảo của tôi', desc: '', mode: 'private', islandLevel: 1, buildLevel: 1, blocks: 0, theme: 'meadow', createdAt: now(), updatedAt: now(), ver: 1 };
        return M.step('tạo worlds/' + self.owner, F.setDoc(self.ref(), w)).then(function () { self.world = w; });
      }
      self.world = d.data();
    }).then(function () {
      if (self.role === 'owner') return;
      return F.getDoc(self.ref('collab', self.uid)).then(function (c) { if (c.exists() && c.data().role === 'builder') { self.role = 'builder'; self.region = c.data(); } else if (c.exists()) self.role = 'guest'; }).catch(function () {});
    }).then(function () { return M.step('đọc worlds/…/chunks', F.getDocs(self.coll('chunks'))); }).then(function (snap) {
      self.delta = new Map(); self.ver = {}; self.placed = 0;
      snap.docs.forEach(function (cd) { var x = cd.data(); self.ver[cd.id] = x.v || 1; D.decodeChunk(x.d).forEach(function (e) { self.delta.set(key3(e[0], e[1], e[2]), e[3]); if (e[3]) self.placed++; }); });
      return self;
    });
  };
  SP.cap = function () { var lv = (this.world && this.world.buildLevel) || 1; return E.UPGRADES.build_limit.levels[lv - 1].cap; };
  SP.canEditAt = function (x, z) {
    if (this.role === 'owner') return true; if (this.role !== 'builder' || !this.region) return false; var c = D.chunkOf(x, z), r = this.region;
    return c[0] >= r.cx0 && c[0] <= r.cx1 && c[1] >= r.cz0 && c[1] <= r.cz1;
  };
  /** Ghi một ô: trả về khối trước đó trong delta (để hoàn tác). name = tên khối hoặc 0 (phá). */
  SP.setCell = function (eng, x, y, z, name) {
    var k = key3(x, y, z), base = eng.baseName(x, y, z) || 0, had = this.delta.has(k), prev = had ? this.delta.get(k) : base;
    if (had && this.delta.get(k)) this.placed--;
    if ((name || 0) === base) this.delta.delete(k); else { this.delta.set(k, name || 0); if (name) this.placed++; }
    eng.setBlock(x, y, z, name || null);
    var cid = D.chunkId.apply(null, D.chunkOf(x, z)); this.dirty[cid] = 1; (this.ops[cid] = this.ops[cid] || new Map()).set(k, name || 0);
    return prev;
  };
  SP.chunkEntries = function (cx, cz) { var out = []; this.delta.forEach(function (v, k) { var p = k.split(',').map(Number); if (Math.floor(p[0] / D.CH) === cx && Math.floor(p[2] / D.CH) === cz) out.push([p[0], p[1], p[2], v]); }); return out; };
  SP.saveChunk = function (cid, retry) {
    var self = this, F = this.A.F, p = cid.split('_').map(Number), enc = D.encodeChunk(this.chunkEntries(p[0], p[1])), v = (this.ver[cid] || 0) + 1;
    return F.setDoc(this.ref('chunks', cid), { cx: p[0], cz: p[1], d: enc.d, n: enc.n, v: v, at: now(), by: this.uid }).then(function () { self.ver[cid] = v; }, function (e) {
      if (retry) throw e;
      // xung đột phiên bản (người khác vừa ghi): tải bản mới, áp lại các thay đổi của mình rồi ghi lại một lần
      return F.getDoc(self.ref('chunks', cid)).then(function (d) {
        if (d.exists()) { self.ver[cid] = d.data().v || 1; var mine = self.ops[cid] || new Map(), keep = new Map(); D.decodeChunk(d.data().d).forEach(function (en) { keep.set(key3(en[0], en[1], en[2]), en[3]); });
          // bỏ các mục cũ trong chunk khỏi delta rồi dựng lại = bản máy chủ + thay đổi của mình
          self.delta.forEach(function (val, k) { var q = k.split(',').map(Number); if (Math.floor(q[0] / D.CH) === p[0] && Math.floor(q[2] / D.CH) === p[1]) self.delta.delete(k); });
          keep.forEach(function (val, k) { self.delta.set(k, val); }); mine.forEach(function (val, k) { self.delta.set(k, val); }); self.conflict = true; }
        return self.saveChunk(cid, true);
      });
    });
  };
  SP.flush = function () {
    var self = this, ids = Object.keys(this.dirty); if (!ids.length) return Promise.resolve(0);
    var F = this.A.F; this.dirty = {}; var snapshot = ids.slice(), opsBackup = {}; snapshot.forEach(function (id) { opsBackup[id] = self.ops[id]; });
    return Promise.all(ids.map(function (id) { return self.saveChunk(id).then(function () { delete self.ops[id]; return true; }); })).then(function () {
      if (self.role !== 'owner') return ids.length;
      var placed = 0; self.delta.forEach(function (v) { if (v) placed++; }); self.placed = placed;
      return F.updateDoc(self.ref(), { blocks: Math.min(16000, placed), updatedAt: now() }).then(function () { return ids.length; });
    }).catch(function (e) { ids.forEach(function (id) { self.dirty[id] = 1; }); throw e; });
  };
  SP.backupSlots = function () { return this.S.inventory.priv_slots ? 5 : 3; };
  SP.listBackups = function () { var F = this.A.F, self = this; return F.getDocs(this.coll('versions')).then(function (s) { var o = {}; s.docs.forEach(function (d) { o[d.id] = d.data(); }); return o; }); };
  SP.saveBackup = function (slot, name) {
    var self = this, chunks = {}; for (var cx = 0; cx < D.NCH; cx++) for (var cz = 0; cz < D.NCH; cz++) { var enc = D.encodeChunk(this.chunkEntries(cx, cz)); if (enc.n) chunks[cx + '_' + cz] = enc.d; }
    return this.flush().then(function () { return self.A.F.setDoc(self.ref('versions', String(slot)), { at: now(), name: String(name || 'Bản sao lưu').slice(0, 40), chunks: chunks }); });
  };

  // ================================================================ trang thế giới
  function worldPage(ownerUid, root) {
    var S, store, eng, A, stage, hud = {}, hot = [], sel = 0, tool = 'place', undo = [], redo = [], bp = { id: null, rot: 0 }, fillA = null, storyP = { done: {}, frags: {}, explored: {} }, saveTimer = 0, saving = false, alive = true, stories = null;
    var spawnDone = false, busyUI = false, rankFlags = null;
    var isOwn = ownerUid === App.state.user.uid;
    root.appendChild(App.loading(3));
    Promise.all([M.load(), M.api(), loadEngine()]).then(function (r) {
      S = r[0]; A = r[1]; store = new Store(A, ownerUid, S); return store.loadWorld();
    }).then(function () { init(); }).catch(function (e) {
      App.clear(root);
      var msg = errMsg(e), denied = /permission|insufficient|denied/i.test(msg);
      root.appendChild(App.errorBox(new Error(denied ? 'Bạn không có quyền xem thế giới này (đang ở chế độ riêng tư hoặc bạn đã bị chặn).' : msg), function () { App.render(); }));
      root.appendChild(h('a', { class: 'btn', href: '#/worlds' }, 'Về Community Hub'));
    });

    function unl() { return E.unlocksFor(S.hiRank); }
    function editable() { return store.role === 'owner' || store.role === 'builder'; }

    function init() {
      App.clear(root); rankFlags = unl();
      if (!webglOk()) { root.appendChild(App.empty('cube', 'Thiết bị chưa hỗ trợ WebGL', 'Hãy mở bằng trình duyệt có WebGL (Chrome, Edge, Firefox, Safari mới).')); return; }
      var w = store.world;
      stage = h('div', { class: 'wd-stage' }); var canvas = h('canvas', { class: 'wd-canvas', tabindex: '0', 'aria-label': 'Thế giới 3D' }); stage.appendChild(canvas);
      var title = h('div', { class: 'wd-head' }, h('div', null, h('h2', { style: { margin: 0 } }, w.name || 'Đảo'), h('div', { class: 'small muted' }, (isOwn ? 'Đảo của bạn' : 'Đảo của ' + (w.ownerName || 'người chơi')) + ' · ' + MODE_LABEL[w.mode] + (store.role === 'builder' ? ' · bạn là cộng tác viên' : (!isOwn ? ' · chế độ tham quan' : '')))),
        h('div', { class: 'row' }, h('a', { class: 'btn sm', href: '#/worlds' }, App.icon('globe'), 'Community Hub'), !isOwn ? h('a', { class: 'btn sm', href: '#/world' }, 'Về đảo của tôi') : null));
      root.appendChild(title); root.appendChild(stage);
      eng = MTVoxel.create(canvas);
      var delta = new Map(store.delta);
      eng.build(w.islandLevel || 1, w.theme || 'meadow', delta, themeColors(w.theme)); eng.flush();
      var C = D.CENTER; eng.spawn(C + 0.5, C + 0.5);
      applySkin(); applyProgressVisuals0();
      buildHud(); wire();
      if (isOwn) loadStory().then(function () { refreshStoryEntities(); renderQuests(); });
      else recordVisit();
      eng.start();
      App.onLeave(function () { alive = false; clearTimeout(saveTimer); if (eng) eng.destroy(); if (store && Object.keys(store.dirty).length) store.flush().catch(function () {}); window.removeEventListener('beforeunload', bu); });
      window.addEventListener('beforeunload', bu);
      window.__mtWorld = { eng: eng, store: store };   // phục vụ kiểm thử
    }
    function bu(e) { if (store && Object.keys(store.dirty).length) { try { store.flush(); } catch (_) {} e.preventDefault(); e.returnValue = ''; } }
    function themeColors(t) { var it = t === 'snow' ? E.ITEM_BY_ID.island_snow : t === 'desert' ? E.ITEM_BY_ID.island_desert : null; return it ? it.data : null; }
    function applySkin() {
      var eq = S.equipped || {}, sk = eq.skin && E.ITEM_BY_ID[eq.skin], pt = eq.pet && E.ITEM_BY_ID[eq.pet], fx = eq.fx && E.ITEM_BY_ID[eq.fx], p = eng.player;
      if (sk) p.skin = sk.data; p.pet = pt ? pt.data : null; p.fx = fx ? fx.data.color : null;
    }
    function applyProgressVisuals0() { markersFor(); }

    // ---------------------------------------------------------------- HUD
    function usable() { return D.unlockedBlocks(S.inventory); }
    function blockSwatch(k, size) { var b = D.BLOCKS[k]; return h('span', { class: 'wd-sw', style: { width: (size || 28) + 'px', height: (size || 28) + 'px', background: 'rgb(' + b.c.join(',') + ')', opacity: b.a || 1 } }); }
    function buildHud() {
      var u = usable(); hot = ['plank', 'stone', 'brick', 'glass', 'grass', 'log', 'leaves', 'sand', 'wool_blue'].map(function (k) { return u.indexOf(k) >= 0 ? k : null; }); var fill = u.filter(function (k) { return hot.indexOf(k) < 0; }); hot = hot.map(function (k) { return k || fill.shift() || u[0]; });
      hud.status = h('div', { class: 'wd-status' }); hud.msg = h('div', { class: 'wd-msg', role: 'status' }); hud.prompt = h('button', { class: 'btn pri wd-prompt', type: 'button', style: { display: 'none' } }); hud.tags = h('div', { class: 'wd-tags' });
      hud.hot = h('div', { class: 'wd-hot', role: 'toolbar', 'aria-label': 'Thanh khối' });
      var top = h('div', { class: 'wd-top' });
      function tb(label, ic, fn, cls) { return h('button', { class: 'btn sm wd-b ' + (cls || ''), type: 'button', title: label, 'aria-label': label, onclick: fn }, App.icon(ic), h('span', { class: 'wd-bl' }, label)); }
      hud.btnMode = tb('Đặt', 'hammer', function () { setTool(tool === 'place' ? 'break' : 'place'); }); hud.btnSave = tb('Lưu', 'check', function () { saveNow(true); });
      if (editable()) { top.appendChild(hud.btnMode); top.appendChild(tb('Hoàn tác', 'back', doUndo)); top.appendChild(tb('Làm lại', 'forward', doRedo)); top.appendChild(tb('Kho khối', 'cube', openInventory)); top.appendChild(hud.btnSave); if (unl().advancedTools) top.appendChild(tb('Lấp đầy', 'blueprint', function () { setTool(tool === 'fill' ? 'place' : 'fill'); })); }
      top.appendChild(tb('Ảnh', 'image', shot)); top.appendChild(tb('Điều khiển', 'help', showHelp));
      if (isOwn) { top.appendChild(tb('Nhiệm vụ', 'flag', function () { hud.quest.classList.toggle('open'); })); top.appendChild(tb('Cài đặt', 'gear', openSettings)); } else top.appendChild(tb('Cộng đồng', 'user', openSocial));
      hud.quest = h('div', { class: 'wd-quest' });
      stage.appendChild(top); stage.appendChild(hud.status); stage.appendChild(hud.tags); stage.appendChild(hud.msg); stage.appendChild(hud.prompt); stage.appendChild(hud.quest);
      if (editable()) { stage.appendChild(hud.hot); renderHot(); }
      // điều khiển cảm ứng
      var joy = h('div', { class: 'wd-joy', 'aria-hidden': 'true' }, h('div', { class: 'wd-knob' })), knob = joy.firstChild, jid = null;
      function jm(e) { var r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2), l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } eng.joy.x = dx; eng.joy.y = dy; knob.style.transform = 'translate(' + dx * 30 + 'px,' + dy * 30 + 'px)'; }
      joy.addEventListener('pointerdown', function (e) { jid = e.pointerId; joy.setPointerCapture(e.pointerId); jm(e); }); joy.addEventListener('pointermove', function (e) { if (e.pointerId === jid) jm(e); });
      function jend(e) { if (e.pointerId !== jid) return; jid = null; eng.joy.x = eng.joy.y = 0; knob.style.transform = ''; } joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);
      var jump = h('button', { class: 'btn pri wd-jump', type: 'button', 'aria-label': 'Nhảy', onclick: function () { eng.jump(); } }, '⤒');
      stage.appendChild(joy); stage.appendChild(jump); updateStatus();
    }
    function renderHot() {
      App.clear(hud.hot); hot.forEach(function (k, i) { hud.hot.appendChild(h('button', { class: 'wd-slot' + (tool !== 'break' && !bp.id && i === sel ? ' on' : ''), type: 'button', title: D.BLOCKS[k].name + ' (' + (i + 1) + ')', 'aria-label': D.BLOCKS[k].name, onclick: function () { sel = i; bp.id = null; if (tool === 'break') setTool('place'); renderHot(); } }, blockSwatch(k, 30), h('i', null, i + 1))); });
      var bps = Object.keys(D.BLUEPRINTS).filter(function (k) { return S.inventory[D.BLUEPRINTS[k].item]; });
      bps.forEach(function (k) { hud.hot.appendChild(h('button', { class: 'wd-slot bp' + (bp.id === k ? ' on' : ''), type: 'button', title: 'Blueprint: ' + D.BLUEPRINTS[k].name + ' (R xoay)', onclick: function () { bp.id = bp.id === k ? null : k; setTool('place'); renderHot(); } }, App.icon('blueprint'), h('i', null, D.BLUEPRINTS[k].name))); });
    }
    function setTool(t) { tool = t; fillA = null; if (hud.btnMode) { hud.btnMode.lastChild.textContent = t === 'break' ? 'Phá' : t === 'fill' ? 'Lấp đầy' : 'Đặt'; } toast(t === 'break' ? 'Chế độ PHÁ khối' : t === 'fill' ? 'Chế độ LẤP ĐẦY: chạm 2 điểm để chọn hộp' : 'Chế độ ĐẶT khối'); renderHot && hud.hot && renderHot(); }
    var msgT = 0; function toast(t) { hud.msg.textContent = t; hud.msg.classList.add('on'); clearTimeout(msgT); msgT = setTimeout(function () { hud.msg.classList.remove('on'); }, 2600); }
    function updateStatus() {
      var w = store.world, lim = store.cap(), t = store.placed + ' / ' + lim + ' khối';
      hud.status.textContent = (editable() ? t + ' · ' : '') + 'Đảo cấp ' + (w.islandLevel || 1) + (isOwn ? ' · WM ' + S.wallet.wm : '') + (Object.keys(store.dirty).length ? ' · chưa lưu' : (editable() ? ' · đã lưu' : ''));
    }

    // ---------------------------------------------------------------- thao tác xây
    function pushUndo(ops) { if (!ops.length) return; undo.push(ops); if (undo.length > 200) undo.shift(); redo.length = 0; }
    function applyOps(ops, back) { ops.forEach(function (o) { store.setCell(eng, o.x, o.y, o.z, back ? o.from : o.to); }); scheduleSave(); updateStatus(); }
    function doUndo() { var o = undo.pop(); if (!o) { toast('Không có gì để hoàn tác.'); return; } applyOps(o.slice().reverse(), true); redo.push(o); }
    function doRedo() { var o = redo.pop(); if (!o) { toast('Không có gì để làm lại.'); return; } applyOps(o, false); undo.push(o); }
    function isSpecial(name) { return !!(name && D.SPECIAL[name]); }
    function canPlaceAt(x, y, z, name) {
      if (x < 0 || z < 0 || y < 0 || x >= D.W || z >= D.W || y >= D.H) return 'Ngoài giới hạn thế giới.';
      if (!store.canEditAt(x, z)) return 'Bạn không có quyền xây ở khu vực này.';
      if (name && eng.get(x, y, z)) return 'Ô này đã có khối.';
      if (name && eng.intersectsPlayer(x, y, z)) return 'Có người đứng ở đó.';
      return null;
    }
    function place(x, y, z, name, ops) {
      var er = canPlaceAt(x, y, z, name); if (er) return er; if (store.placed + (ops ? ops.filter(function (o) { return o.to; }).length : 0) >= store.cap()) return 'Đã đạt giới hạn ' + store.cap() + ' khối (nâng cấp trong Cài đặt bằng WM).';
      var prev = store.setCell(eng, x, y, z, name); ops.push({ x: x, y: y, z: z, from: prev, to: name }); return null;
    }
    function breakAt(x, y, z, ops) {
      var nm = eng.getName(x, y, z); if (!nm) return 'Không có khối.'; if (isSpecial(nm)) return 'Khối cổ này không phá được.'; if (!store.canEditAt(x, z)) return 'Bạn không có quyền xây ở khu vực này.';
      if (y === 0) return 'Không phá được đáy thế giới.';
      var prev = store.setCell(eng, x, y, z, 0); ops.push({ x: x, y: y, z: z, from: prev, to: 0 }); return null;
    }
    function doBlueprint(px, py, pz) {
      var def = D.BLUEPRINTS[bp.id]; if (!def) return; var cells = def.build(), u = usable(), miss = {}, ops = [], r = bp.rot;
      cells.forEach(function (c) { if (u.indexOf(c[3]) < 0) miss[D.BLOCKS[c[3]].pack || c[3]] = 1; });
      if (Object.keys(miss).length) { var names = Object.keys(miss).map(function (m) { var it = E.ITEM_BY_ID[m]; return it ? it.name : m; }); toast('Thiếu vật liệu: ' + names.join(', ') + ' (mua ở Cửa hàng).'); return; }
      var err = null; cells.forEach(function (c) { if (err) return; var dx = c[0], dz = c[2]; for (var i = 0; i < r; i++) { var t = dx; dx = -dz; dz = t; } err = place(px + dx, py + c[1], pz + dz, c[3], ops); });
      if (err && !ops.length) { toast(err); return; } if (err) { toast('Đã đặt một phần: ' + err); }
      pushUndo(ops); scheduleSave(); updateStatus(); countBuild(ops);
    }
    function onTap(p, forceBreak) {
      if (!editable() || hud.overlay) return; var hit = eng.pick(p.x, p.y, 28); if (!hit) return; var ops = [], er;
      var place_ = (p.button === 2) || (tool === 'place' && !forceBreak), brk = forceBreak || (tool === 'break' && p.button !== 2) || (tool === 'place' && false);
      if (p.button === 0 && tool === 'break') brk = true;
      if (tool === 'fill' && p.button !== 2) {
        var pos = [hit.hit[0] + hit.face[0], hit.hit[1] + hit.face[1], hit.hit[2] + hit.face[2]];
        if (!fillA) { fillA = pos; toast('Điểm 1 đã chọn. Chạm điểm thứ 2.'); return; }
        var a = fillA, b = pos; fillA = null; var x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), z0 = Math.min(a[2], b[2]), z1 = Math.max(a[2], b[2]);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 600) { toast('Hộp quá lớn (tối đa 600 khối).'); return; }
        var nm = hot[sel], skipped = 0; for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) for (var z = z0; z <= z1; z++) { er = place(x, y, z, nm, ops); if (er && /giới hạn/.test(er)) { toast(er); x = x1 + 1; y = y1 + 1; break; } if (er) skipped++; }
        pushUndo(ops); scheduleSave(); updateStatus(); countBuild(ops); toast('Đã lấp ' + ops.length + ' khối' + (skipped ? ' (bỏ qua ' + skipped + ' ô)' : '') + '.'); return;
      }
      if (bp.id && p.button !== 2 && !brk) { doBlueprint(hit.hit[0] + hit.face[0], hit.hit[1] + hit.face[1], hit.hit[2] + hit.face[2]); return; }
      if (brk) { er = breakAt(hit.hit[0], hit.hit[1], hit.hit[2], ops); } else if (place_) { er = place(hit.hit[0] + hit.face[0], hit.hit[1] + hit.face[1], hit.hit[2] + hit.face[2], hot[sel], ops); }
      if (er) toast(er); else { pushUndo(ops); scheduleSave(); updateStatus(); countBuild(ops); }
    }

    // ---------------------------------------------------------------- lưu
    function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(function () { saveNow(false); }, 5000); updateStatus(); }
    function saveNow(manual) {
      if (!editable() || saving) return Promise.resolve(); clearTimeout(saveTimer); saving = true; if (hud.btnSave) hud.btnSave.disabled = true;
      return store.flush().then(function (n) { if (manual) toast(n ? 'Đã lưu ' + n + ' vùng.' : 'Không có thay đổi cần lưu.'); if (store.conflict) { store.conflict = false; eng.build(store.world.islandLevel || 1, store.world.theme || 'meadow', new Map(store.delta), themeColors(store.world.theme)); toast('Có người vừa chỉnh sửa cùng vùng — đã hợp nhất.'); } return storySave(); })
        .catch(function (e) { toast('Lưu lỗi: ' + errMsg(e) + ' — sẽ thử lại.'); scheduleSave(); }).then(function () { saving = false; if (hud.btnSave) hud.btnSave.disabled = false; updateStatus(); });
    }
    function shot() { eng.screenshot().then(function (b) { var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'mathtutor-world.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000); }); }
    function showHelp() {
      App.modal('Điều khiển', h('div', { class: 'small', style: { lineHeight: 1.7 } }, h('div', null, h('b', null, 'Máy tính: '), 'W A S D di chuyển · Space nhảy · Shift chạy · kéo chuột xoay camera · lăn chuột zoom · click trái = hành động theo chế độ, click phải = đặt khối · 1–9 chọn khối · Z hoàn tác · Y làm lại · R xoay blueprint · B đổi Đặt/Phá · E nói chuyện.'),
        h('div', null, h('b', null, 'Điện thoại: '), 'cần trượt bên trái để đi · nút ⤒ để nhảy · kéo ngón tay để xoay · chạm để đặt/phá theo nút chế độ.')), [{ label: 'Đóng', cls: 'pri' }]);
    }
    function openInventory() {
      var u = usable(), all = Object.keys(D.BLOCKS), box = h('div', { class: 'wd-inv' });
      all.forEach(function (k) { var b = D.BLOCKS[k], owned = u.indexOf(k) >= 0; box.appendChild(h('button', { type: 'button', class: 'wd-inv-i' + (owned ? '' : ' lock'), disabled: owned ? null : 'disabled', title: owned ? 'Gán vào ô ' + (sel + 1) : 'Cần ' + (E.ITEM_BY_ID[b.pack] ? E.ITEM_BY_ID[b.pack].name : b.pack), onclick: function () { hot[sel] = k; bp.id = null; setTool('place'); renderHot(); var m = document.querySelector('.modal-bg'); if (m) m.remove(); } }, blockSwatch(k, 34), h('span', null, b.name), owned ? null : h('i', null, 'Khóa'))); });
      App.modal('Kho khối (' + u.length + '/' + all.length + ')', h('div', null, h('div', { class: 'small muted' }, 'Chọn khối để gán vào ô ' + (sel + 1) + '. Khối bị khóa nằm trong các gói ở Cửa hàng.'), box), [{ label: 'Cửa hàng', href: '#/rewards/shop' }, { label: 'Đóng', cls: 'pri' }]);
    }

    // ---------------------------------------------------------------- điều khiển / vòng lặp
    function wire() {
      eng.on('tap', function (p) { onTap(p); });
      eng.on('hover', function (p) { if (!editable()) return; var hit = eng.pick(p.x, p.y, 28); if (!hit) { eng.cursor = null; return; } if (tool === 'break') { eng.cursor = hit.hit; eng.cursorColor = [255, 80, 80]; } else { eng.cursor = [hit.hit[0] + hit.face[0], hit.hit[1] + hit.face[1], hit.hit[2] + hit.face[2]]; eng.cursorColor = [255, 255, 255]; } });
      eng.on('key', function (k) {
        if (hud.overlay) return; if (k >= '1' && k <= '9') { sel = +k - 1; bp.id = null; if (tool === 'break') setTool('place'); if (hud.hot) renderHot(); } else if (k === 'z') doUndo(); else if (k === 'y') doRedo(); else if (k === 'r') { bp.rot = (bp.rot + 1) % 4; toast('Xoay blueprint ' + bp.rot * 90 + '°'); } else if (k === 'b') setTool(tool === 'break' ? 'place' : 'break'); else if (k === 'e') interact();
      });
      eng.on('fell', function () { var C = D.CENTER; eng.spawn(C + 0.5, C + 0.5); toast('Bạn rơi xuống biển — đã đưa về điểm xuất phát.'); });
      var tick = 0; eng.on('frame', function (dt) {
        tick += dt; updateTags(); if (tick < 0.25) return; tick = 0; checkProximity();
      });
      canvas_prompt();
      // mobile: chạm giữ để phá? dùng nút chế độ.
    }
    function canvas_prompt() { hud.prompt.addEventListener('click', interact); }
    function updateTags() {
      var p = eng.player; var want = [];
      eng.entities.forEach(function (e) { if (e.kind !== 'npc') return; var s = eng.project(e.x, e.y + 2.2, e.z); if (s && s.d < 30) want.push({ id: e.id, name: e.label, s: s }); });
      var have = hud.tags.children; if (have.length !== want.length) { App.clear(hud.tags); want.forEach(function () { hud.tags.appendChild(h('span', { class: 'wd-tag' })); }); }
      want.forEach(function (w, i) { var el = hud.tags.children[i]; if (el.textContent !== w.name) el.textContent = w.name; el.style.transform = 'translate(' + (w.s.x | 0) + 'px,' + (w.s.y | 0) + 'px) translate(-50%,-100%)'; });
    }

    // ---------------------------------------------------------------- khách: cộng đồng
    var vkey = 'mt_world_week_' + (App.state.user ? App.state.user.uid : '');
    function recordVisit() {
      var F = A.F; if (store.role === 'owner') return;
      F.setDoc(store.ref('visits', A.uid), { uid: A.uid, name: String((App.state.user.displayName || App.state.user.name || 'Người chơi')).slice(0, 40), at: now(), count: 1 }).catch(function () {});
      // Weekly Community: 3 thế giới công khai khác nhau trong tuần (đếm ở trình duyệt; thưởng ghi 1 lần/tuần trong sổ cái)
      if (store.world.mode !== 'public') return; var wk = E.weekIdx(now()), st = {}; try { st = JSON.parse(localStorage.getItem(vkey) || '{}'); } catch (_) {} if (st.w !== wk) st = { w: wk, v: [] };
      if (st.v.indexOf(ownerUid) < 0) st.v.push(ownerUid); try { localStorage.setItem(vkey, JSON.stringify(st)); } catch (_) {}
      if (st.v.length >= 3) M.award('weekly_community', { ref: 'visits:' + st.v.join(','), desc: 'Tham quan 3 thế giới công khai' }).then(function (r) { if (r && r.ok) toast('+' + r.amount + ' WM · Weekly Community'); }).catch(function () {});
    }
    function openSocial() {
      var F = A.F, body = h('div', { class: 'col' }), likes = 0, mine = false, rev = null;
      body.appendChild(App.loading(1));
      Promise.all([F.getDocs(store.coll('likes')), F.getDocs(store.coll('reviews'))]).then(function (r) {
        likes = r[0].size; mine = r[0].docs.some(function (d) { return d.id === A.uid; }); var rs = r[1].docs.map(function (d) { return d.data(); }), my = rs.filter(function (x) { return x.uid === A.uid; })[0];
        var avg = function (k) { return rs.length ? (rs.reduce(function (s, x) { return s + x[k]; }, 0) / rs.length).toFixed(1) : '—'; };
        App.clear(body);
        var likeBtn = h('button', { class: 'btn' + (mine ? ' pri' : ''), type: 'button' }, App.icon('star'), (mine ? 'Đã thích' : 'Thích') + ' (' + likes + ')');
        likeBtn.onclick = function () { App.btnBusy(likeBtn, function () { return mine ? F.deleteDoc(store.ref('likes', A.uid)) : F.setDoc(store.ref('likes', A.uid), { uid: A.uid, at: now() }); }).then(function () { mine = !mine; likes += mine ? 1 : -1; likeBtn.lastChild.textContent = (mine ? 'Đã thích' : 'Thích') + ' (' + likes + ')'; likeBtn.classList.toggle('pri', mine); }).catch(function (e) { App.toast(errMsg(e), 'err'); }); };
        body.appendChild(likeBtn);
        body.appendChild(h('div', { class: 'small' }, rs.length + ' đánh giá · Thiết kế ' + avg('design') + ' · Sáng tạo ' + avg('creativity') + ' · Toán học ' + avg('math')));
        var sel3 = {}; ['design', 'creativity', 'math'].forEach(function (k) { sel3[k] = h('select', { class: 'inp' }, [1, 2, 3, 4, 5].map(function (n) { return h('option', { value: n, selected: (my ? my[k] : 5) === n ? 'selected' : null }, n + ' ★'); })); });
        var rb = h('button', { class: 'btn', type: 'button' }, my ? 'Cập nhật đánh giá' : 'Gửi đánh giá');
        rb.onclick = function () { App.btnBusy(rb, function () { return F.setDoc(store.ref('reviews', A.uid), { uid: A.uid, name: String(App.state.user.displayName || 'Người chơi').slice(0, 40), design: +sel3.design.value, creativity: +sel3.creativity.value, math: +sel3.math.value, at: now() }); }).then(function () { App.toast('Đã gửi đánh giá.'); }).catch(function (e) { App.toast(errMsg(e), 'err'); }); };
        body.appendChild(h('div', { class: 'row' }, h('label', null, 'Thiết kế ', sel3.design), h('label', null, 'Sáng tạo ', sel3.creativity), h('label', null, 'Toán học ', sel3.math), rb));
        var reason = h('select', { class: 'inp' }, ['Nội dung không phù hợp', 'Quấy rối', 'Spam', 'Khác'].map(function (t) { return h('option', null, t); })), note = h('input', { class: 'inp', placeholder: 'Ghi chú (tùy chọn)', maxlength: 300 }), rp = h('button', { class: 'btn', type: 'button' }, 'Báo cáo thế giới');
        rp.onclick = function () { App.btnBusy(rp, function () { return F.addDoc(F.collection(A.db, 'worldReports'), { worldUid: ownerUid, reporter: A.uid, reason: reason.value, note: note.value.slice(0, 300), at: now() }); }).then(function () { App.toast('Đã gửi báo cáo cho quản trị viên.'); }).catch(function (e) { App.toast(errMsg(e), 'err'); }); };
        body.appendChild(h('div', { class: 'row' }, reason, note, rp));
        body.appendChild(h('div', { class: 'small muted' }, 'Tham quan không nhận PP. Không có trò chuyện tự do trong thế giới (chưa có hệ thống kiểm duyệt).'));
      }).catch(function (e) { App.clear(body).appendChild(App.errorBox(e)); });
      App.modal('Cộng đồng — ' + (store.world.name || ''), body, [{ label: 'Đóng', cls: 'pri' }]);
    }

    // ---------------------------------------------------------------- Cài đặt (chủ đảo)
    function openSettings() {
      var w = store.world, F = A.F, body = h('div', { class: 'col wd-set' });
      var nm = h('input', { class: 'inp', value: w.name || '', maxlength: 40 }), ds = h('input', { class: 'inp', value: w.desc || '', maxlength: 200, placeholder: 'Mô tả ngắn' });
      var modes = [['private', true], ['public', unl().publish], ['friends', unl().collab]], md = h('select', { class: 'inp' }, modes.map(function (m) { return h('option', { value: m[0], selected: w.mode === m[0] ? 'selected' : null, disabled: m[1] ? null : 'disabled' }, MODE_LABEL[m[0]] + (m[1] ? '' : ' (chưa mở khóa)')); }));
      var themes = [['meadow', 'Đồng cỏ', true], ['snow', 'Đảo Tuyết', !!S.inventory.island_snow], ['desert', 'Đảo Sa mạc', !!S.inventory.island_desert]], th = h('select', { class: 'inp' }, themes.map(function (t) { return h('option', { value: t[0], selected: (w.theme || 'meadow') === t[0] ? 'selected' : null, disabled: t[2] ? null : 'disabled' }, t[1] + (t[2] ? '' : ' (mua ở Cửa hàng)')); }));
      var sv = h('button', { class: 'btn pri', type: 'button' }, 'Lưu cài đặt');
      sv.onclick = function () {
        App.btnBusy(sv, function () { return store.flush().then(function () { return F.updateDoc(store.ref(), { name: nm.value.trim().slice(0, 40) || 'Đảo của tôi', desc: ds.value.trim().slice(0, 200), mode: md.value, theme: th.value, updatedAt: now() }); }); }).then(function () {
          Object.assign(store.world, { name: nm.value.trim() || 'Đảo của tôi', desc: ds.value.trim(), mode: md.value, theme: th.value }); eng.build(w.islandLevel || 1, w.theme, new Map(store.delta), themeColors(w.theme)); App.toast('Đã lưu cài đặt.'); }).catch(function (e) { App.toast(errMsg(e), 'err'); });
      };
      body.appendChild(h('label', null, 'Tên đảo', nm)); body.appendChild(h('label', null, 'Mô tả', ds)); body.appendChild(h('label', null, 'Quyền truy cập (mặc định Riêng tư)', md)); body.appendChild(h('label', null, 'Chủ đề đảo', th)); body.appendChild(sv);
      // nâng cấp bằng WM
      var up = h('div', { class: 'card col' }, h('b', null, 'Nâng cấp bằng WM (số dư: ' + S.wallet.wm + ')'));
      ['island_size', 'build_limit'].forEach(function (key) {
        var u = E.UPGRADES[key], field = key === 'island_size' ? 'islandLevel' : 'buildLevel', cur = w[field] || 1, nx = u.levels[cur], row = h('div', { class: 'row sp' }, h('div', null, h('b', null, u.name), h('div', { class: 'small muted' }, 'Hiện tại: ' + u.levels[cur - 1].label)));
        if (!nx) row.appendChild(h('span', { class: 'tag ok' }, 'Tối đa')); else { var b = h('button', { class: 'btn sm', type: 'button' }, '→ ' + nx.label + ' · ' + nx.wm + ' WM' + (nx.minRank ? ' · cần ' + E.RANKS[nx.minRank - 1].name : '')); b.onclick = function () {
          App.btnBusy(b, function () { return store.flush().then(function () { return M.upgrade(key); }); }).then(function (r) { w[field] = r.level; if (field === 'islandLevel') eng.build(r.level, w.theme || 'meadow', new Map(store.delta), themeColors(w.theme)); App.toast('Đã nâng cấp: ' + nx.label); updateStatus(); var m = document.querySelector('.modal-bg'); if (m) m.remove(); }).catch(function (e) { App.toast(errMsg(e), 'err'); }); }; row.appendChild(b); }
        up.appendChild(row);
      });
      body.appendChild(up);
      // sao lưu
      var bk = h('div', { class: 'card col' }, h('b', null, 'Sao lưu (' + store.backupSlots() + ' ô)')), bl = h('div', { class: 'col' }); bk.appendChild(bl);
      function drawBackups() { App.clear(bl).appendChild(App.loading(1)); store.listBackups().then(function (v) {
        App.clear(bl); for (var i = 1; i <= store.backupSlots(); i++) (function (slot) { var d = v[slot], sb = h('button', { class: 'btn sm', type: 'button' }, d ? 'Ghi đè' : 'Sao lưu'), rb = d ? h('button', { class: 'btn sm', type: 'button' }, 'Khôi phục') : null;
          sb.onclick = function () { App.btnBusy(sb, function () { return store.saveBackup(slot, 'Bản ' + slot + ' · ' + new Date().toLocaleString('vi-VN')); }).then(function () { App.toast('Đã sao lưu vào ô ' + slot); drawBackups(); }).catch(function (e) { App.toast(errMsg(e), 'err'); }); };
          if (rb) rb.onclick = function () { if (!confirm('Khôi phục sẽ thay thế đảo hiện tại bằng bản sao lưu. Tiếp tục?')) return; App.btnBusy(rb, function () { return restoreBackup(d); }).then(function () { App.toast('Đã khôi phục.'); var m = document.querySelector('.modal-bg'); if (m) m.remove(); }).catch(function (e) { App.toast(errMsg(e), 'err'); }); };
          bl.appendChild(h('div', { class: 'row sp' }, h('span', { class: 'small' }, 'Ô ' + slot + ': ' + (d ? d.name : 'trống')), h('span', { class: 'row' }, sb, rb))); })(i);
      }).catch(function (e) { App.clear(bl).appendChild(h('div', { class: 'small muted' }, errMsg(e))); }); }
      drawBackups(); body.appendChild(bk);
      // người xem & cộng tác
      if (unl().collab || w.mode !== 'private') body.appendChild(visitorsCard());
      App.modal('Cài đặt thế giới', body, [{ label: 'Đóng', cls: 'pri' }]);
    }
    function restoreBackup(d) {
      var next = new Map(); Object.keys(d.chunks || {}).forEach(function (cid) { D.decodeChunk(d.chunks[cid]).forEach(function (e) { next.set(key3(e[0], e[1], e[2]), e[3]); }); });
      store.delta = next; var n = 0; next.forEach(function (v) { if (v) n++; }); store.placed = n; if (n > store.cap()) { throw new Error('Bản sao lưu có ' + n + ' khối, vượt giới hạn hiện tại ' + store.cap() + '.'); }
      for (var cx = 0; cx < D.NCH; cx++) for (var cz = 0; cz < D.NCH; cz++) store.dirty[cx + '_' + cz] = 1; store.ops = {};
      eng.build(store.world.islandLevel || 1, store.world.theme || 'meadow', new Map(store.delta), themeColors(store.world.theme)); undo.length = redo.length = 0; return store.flush();
    }
    function visitorsCard() {
      var F = A.F, card = h('div', { class: 'card col' }, h('b', null, 'Khách tham quan & cộng tác')), list = h('div', { class: 'col' }); card.appendChild(list); list.appendChild(App.loading(1));
      Promise.all([F.getDocs(store.coll('visits')), F.getDocs(store.coll('collab')), F.getDocs(store.coll('blocked'))]).then(function (r) {
        App.clear(list); var collab = {}, blocked = {}; r[1].docs.forEach(function (d) { collab[d.id] = d.data(); }); r[2].docs.forEach(function (d) { blocked[d.id] = 1; });
        var vs = r[0].docs.map(function (d) { return d.data(); }).sort(function (a, b) { return b.at - a.at; }).slice(0, 20);
        if (!vs.length) list.appendChild(h('div', { class: 'small muted' }, 'Chưa có khách.'));
        vs.forEach(function (v) {
          var row = h('div', { class: 'row sp' }, h('span', { class: 'small' }, v.name + ' · ' + new Date(v.at).toLocaleDateString('vi-VN') + (collab[v.uid] ? ' · ' + (collab[v.uid].role === 'builder' ? 'cộng tác viên' : 'được mời') : '') + (blocked[v.uid] ? ' · đã chặn' : '')));
          var act = h('span', { class: 'row' }), bb = h('button', { class: 'btn sm', type: 'button' }, blocked[v.uid] ? 'Bỏ chặn' : 'Chặn'); bb.onclick = function () { App.btnBusy(bb, function () { return blocked[v.uid] ? F.deleteDoc(store.ref('blocked', v.uid)) : F.setDoc(store.ref('blocked', v.uid), { at: now() }); }).then(function () { blocked[v.uid] = !blocked[v.uid]; bb.textContent = blocked[v.uid] ? 'Bỏ chặn' : 'Chặn'; }).catch(function (e) { App.toast(errMsg(e), 'err'); }); }; act.appendChild(bb);
          if (unl().collab) { var cb = h('button', { class: 'btn sm', type: 'button' }, collab[v.uid] ? 'Gỡ cộng tác' : 'Mời xây (nửa đảo trái)'); cb.onclick = function () { App.btnBusy(cb, function () { return collab[v.uid] ? F.deleteDoc(store.ref('collab', v.uid)) : F.setDoc(store.ref('collab', v.uid), { uid: v.uid, name: v.name, role: 'builder', cx0: 0, cz0: 0, cx1: 1, cz1: 3, at: now() }); }).then(function () { collab[v.uid] = collab[v.uid] ? null : { role: 'builder' }; cb.textContent = collab[v.uid] ? 'Gỡ cộng tác' : 'Mời xây (nửa đảo trái)'; }).catch(function (e) { App.toast(errMsg(e), 'err'); }); }; act.appendChild(cb); }
          row.appendChild(act); list.appendChild(row);
        });
        if (!unl().collab) list.appendChild(h('div', { class: 'small muted' }, 'Mời cộng tác cần cấp ' + E.RANKS[3].name + '.'));
      }).catch(function (e) { App.clear(list).appendChild(h('div', { class: 'small muted' }, errMsg(e))); });
      return card;
    }

    // ---------------------------------------------------------------- cốt truyện THE LOST EQUATION
    var STORY = D.STORY;
    var EXPLORE = [{ id: 'shore_e', name: 'Bờ đông', x: D.CENTER + 14, z: D.CENTER, r: 3 }, { id: 'shore_w', name: 'Bờ tây', x: D.CENTER - 14, z: D.CENTER, r: 3 }, { id: 'shore_n', name: 'Bờ bắc', x: D.CENTER, z: D.CENTER - 13, r: 3 }, { id: 'shore_s', name: 'Bờ nam', x: D.CENTER, z: D.CENTER + 13, r: 3 }, { id: 'garden', name: 'Vườn của Luna', x: D.CENTER - 9, z: D.CENTER - 1, r: 3 }, { id: 'works', name: 'Công trường Bran', x: D.CENTER + 9, z: D.CENTER - 3, r: 3 }];
    function sref() { return A.F.doc(A.db, 'eco', A.uid, 'story', 'progress'); }
    function loadStory() {
      return A.F.getDoc(sref()).then(function (d) { if (d.exists()) { var x = d.data(); storyP = { done: x.done || {}, frags: x.frags || {}, explored: x.explored || {}, dayKey: x.dayKey, dayPlaced: x.dayPlaced || 0, attempts: x.attempts || 0 }; } }).catch(function () {});
    }
    var storyDirty = false;
    function storySave() { if (!storyDirty || !isOwn) return Promise.resolve(); storyDirty = false; return A.F.setDoc(sref(), storyP).catch(function (e) { storyDirty = true; }); }
    function statusOf(ch, idx) {
      if (storyP.done[ch.id]) return 'claimed'; if (idx > 0 && !storyP.done[STORY.chapters[idx - 1].id]) return 'locked'; return 'progress';
    }
    function chapterAvail(npcId) { for (var i = 0; i < STORY.chapters.length; i++) { var c = STORY.chapters[i]; if (c.npc === npcId && statusOf(c, i) === 'progress') return c; } return null; }
    function sideAvail(npcId) { return STORY.side.filter(function (s) { return s.npc === npcId && !storyP.done[s.id]; })[0] || null; }
    function placedIn(zone) { var n = 0; store.delta.forEach(function (v, k) { if (!v) return; var p = k.split(','); if (D.inZone(zone, +p[0], +p[2])) n++; }); return n; }
    function chapterReady(c) {
      var out = []; if (c.build) { var z = c.build.restore ? STORY.bridgeZone : STORY.zone, n = placedIn(z); if (n < c.build.need) out.push('Đặt thêm ' + (c.build.need - n) + ' khối trong khu vực đánh dấu (' + n + '/' + c.build.need + ').'); }
      if (c.needFrags && D.fragCount(storyP) < c.needFrags) out.push('Cần nhặt ' + c.needFrags + ' mảnh phương trình (đang có ' + D.fragCount(storyP) + ').'); return out;
    }
    function refreshStoryEntities() {
      eng.entities = eng.entities.filter(function (e) { return e.kind === 'pet'; });
      Object.keys(D.NPCS).forEach(function (id) { var n = D.NPCS[id], y = eng.groundAt(n.pos[0] + 0.5, n.pos[1] + 0.5); eng.entities.push({ kind: 'npc', id: id, label: n.name, x: n.pos[0] + 0.5, z: n.pos[1] + 0.5, y: y, color: n.color, accent: n.accent, mark: !!(chapterAvail(id) || sideAvail(id)) }); });
      D.FRAGS.forEach(function (f, i) { if (storyP.frags[i]) return; eng.entities.push({ kind: 'frag', id: i, x: f[0] + 0.5, z: f[1] + 0.5, y: eng.groundAt(f[0] + 0.5, f[1] + 0.5) }); });
      markersFor(); renderQuests(); drawStoryBlocks();
    }
    function markersFor() {
      eng.markers.length = 0; if (!isOwn) return; var cur = D.nextChapter(storyP);
      if (cur && cur.build) { var z = cur.build.restore ? STORY.bridgeZone : STORY.zone; var gy = eng.groundAt(z.x0 + z.w / 2, z.z0 + z.d / 2); eng.markers.push({ x0: z.x0, z0: z.z0, w: z.w, d: z.d, y: gy + 0.05, color: [255, 214, 60] }); }
    }
    function drawStoryBlocks() { // hàng phiến chữ/mảnh phương trình (chỉ để nhìn, suy ra từ tiến độ, không lưu vào delta)
      var C = D.CENTER, z = C - 6, i; for (i = 0; i < 5; i++) { var y = eng.groundAt(C - 2 + i, z); var cur = eng.getName(C - 2 + i, y, z); if (cur === 'rune' || cur === 'shard' || cur === 'gate') eng.setBlock(C - 2 + i, y, z, null); }
      if (!isOwn) return; for (i = 0; i < 5; i++) { var yy = eng.groundAt(C - 2 + i, z); if (storyP.frags[i]) eng.setBlock(C - 2 + i, yy, z, 'shard'); else if (STORY.chapters[i] && storyP.done[STORY.chapters[i].id]) eng.setBlock(C - 2 + i, yy, z, 'rune'); }
    }
    function checkProximity() {
      if (!isOwn || !stories_ready()) { return; } var p = eng.player, near = null, best = 3.4;
      eng.entities.forEach(function (e) { if (e.kind === 'npc') { var d = Math.hypot(e.x - p.x, e.z - p.z); if (d < best) { best = d; near = e; } } });
      if (near) { hud.prompt.style.display = ''; hud.prompt.textContent = 'Nói chuyện với ' + near.label + ' (E)'; hud.prompt.__npc = near.id; } else { hud.prompt.style.display = 'none'; hud.prompt.__npc = null; }
      eng.entities.forEach(function (e) { if (e.kind === 'frag' && !e.taken && Math.hypot(e.x - p.x, e.z - p.z) < 1.4 && Math.abs(e.y - p.y) < 2.5) { e.taken = true; collectFrag(e.id); } });
      EXPLORE.forEach(function (x) { if (!storyP.explored[x.id] && Math.hypot(x.x - p.x, x.z - p.z) < x.r) { storyP.explored[x.id] = now(); storyDirty = true; reward('explore', { key: x.id, desc: 'Khám phá: ' + x.name }); reward('daily_world', { desc: 'Daily World' }); storySave(); } });
    }
    function stories_ready() { return !!storyP; }
    function reward(src, o) { return M.award(src, o).then(function (r) { if (r && r.ok) { toast('+' + r.amount + ' ' + r.cur.toUpperCase() + ' · ' + E.EARN[src].label); S = M.state || S; updateStatus(); } return r; }).catch(function (e) { toast('Chưa nhận được thưởng: ' + errMsg(e)); }); }
    function collectFrag(i) {
      storyP.frags[i] = now(); storyDirty = true; eng.entities = eng.entities.filter(function (e) { return !(e.kind === 'frag' && e.id === i); }); toast('Nhặt được mảnh phương trình ' + (i + 1) + '/5!');
      reward('hidden', { key: 'frag' + i, desc: 'Mảnh phương trình ' + (i + 1) }); reward('daily_world', { desc: 'Daily World' }); storySave(); refreshStoryEntities();
    }
    var dayCounted = 0;
    function countBuild(ops) {
      if (!isOwn) return; var placedNow = ops.filter(function (o) { return o.to; }).length; if (!placedNow) return; var dk = E.dayInt(now());
      if (storyP.dayKey !== dk) { storyP.dayKey = dk; storyP.dayPlaced = 0; } storyP.dayPlaced += placedNow; storyDirty = true;
      if (storyP.dayPlaced >= 20 && !storyP.dayPaid) { storyP.dayPaid = dk; reward('daily_building', { desc: 'Đặt 20 khối hôm nay' }); }
      if (storyP.dayPaid && storyP.dayPaid !== dk) storyP.dayPaid = 0; refreshStoryEntities();
    }
    function interact() {
      var id = hud.prompt.__npc; if (!id || hud.overlay) return; var n = D.NPCS[id], c = chapterAvail(id), sd = !c && sideAvail(id), q = c || sd;
      var body = h('div', { class: 'col' }); var lines = q ? (c ? c.lines : ['Mình có một câu đố nhỏ cho bạn, đúng ' + sd.need + ' câu liên tiếp nhé!']) : ['Cảm ơn bạn đã giúp hòn đảo. Hãy tiếp tục khám phá và xây dựng nhé!'];
      body.appendChild(h('div', { class: 'wd-dlg' }, h('b', null, n.name), h('div', { class: 'small muted' }, n.role), lines.map(function (l) { return h('p', null, l); })));
      var btns = [{ label: 'Đóng' }];
      if (q) { var need = c ? c.need : sd.need, miss = c ? chapterReady(c) : [];
        if (miss.length) body.appendChild(h('div', { class: 'alert' }, miss.map(function (m) { return h('div', null, '• ' + m); })));
        else btns.unshift({ label: 'Bắt đầu thử thách (' + need + ' câu)', cls: 'pri', keep: true, fn: function () { var m = document.querySelector('.modal-bg'); if (m) m.remove(); startQuiz(q, !!c); } }); }
      App.modal(q ? (c ? c.title : 'Nhiệm vụ phụ: ' + sd.title) : n.name, body, btns.map(function (b) { return { label: b.label, cls: b.cls, onclick: b.fn }; }));
    }
    function startQuiz(q, main) {
      var mastered = {}; Object.keys(S.mastery || {}).forEach(function (k) { if (S.mastery[k].state === 'mastered') mastered[k] = 1; });
      storyP.attempts = (storyP.attempts || 0) + 1; var skill = D.pickSkill(E.SKILLS, q.grade, mastered, hashStr(q.id) + storyP.attempts), need = q.need, streak = 0, i = 0, used = {};
      var ov = h('div', { class: 'wd-overlay' }), card = h('div', { class: 'wd-card' }); ov.appendChild(card); stage.appendChild(ov); hud.overlay = ov; eng.frozen = true;
      function close() { ov.remove(); hud.overlay = null; eng.frozen = false; }
      function fetchQ(tries) {
        var type = skill.types[i % skill.types.length], lv = skill.levels[Math.min(skill.levels.length - 1, Math.floor(streak / 2))];
        return App.get('/api/practice/next?lesson=' + skill.lesson + '&problemType=' + encodeURIComponent(skill.pt) + '&level=' + lv + '&type=' + type).then(function (qs) { if (used[qs.stem] && (tries || 0) < 10) return fetchQ((tries || 0) + 1); used[qs.stem] = 1; return qs; });
      }
      function ask() {
        App.clear(card).appendChild(App.loading(1)); fetchQ().then(function (qs) {
          App.clear(card); var blk = App.questionBlock({ question: qs, saved: null }, { hints: false }), chk = h('button', { class: 'btn pri lg block', type: 'button' }, 'Kiểm tra');
          card.appendChild(h('div', { class: 'row sp' }, h('b', null, (main ? q.title : q.title) + ' · ' + skill.name), h('button', { class: 'btn sm', type: 'button', onclick: close }, 'Thoát')));
          card.appendChild(h('div', { class: 'small muted' }, 'Chuỗi đúng: ' + streak + '/' + need + ' — trả lời sai sẽ đặt lại chuỗi, câu hỏi mới mỗi lần.')); card.appendChild(blk.el); card.appendChild(chk);
          chk.onclick = function () { var a = blk.getAnswer(); if (!a) { App.toast('Hãy chọn/nhập đáp án.', 'err'); return; }
            App.btnBusy(chk, function () { return App.post('/api/practice/answer', { questionId: qs.id, answer: a }); }).then(function (r) {
              App.clear(card); if (r.correct) streak++; else streak = 0; i++;
              card.appendChild(h('div', { class: 'alert ' + (r.correct ? 'good' : 'bad') }, r.correct ? 'Chính xác!' : 'Chưa đúng — chuỗi đặt lại về 0.'));
              var rb = App.questionBlock({ question: qs, saved: { answer: a } }, { readOnly: true, result: { answer: a, correct: r.correct, score: null, reveal: r.reveal } }); card.appendChild(rb.el); var dd = rb.el.querySelector('details'); if (dd) dd.open = !r.correct;
              card.appendChild(h('button', { class: 'btn pri lg block', type: 'button', onclick: function () { if (streak >= need) win(); else ask(); } }, streak >= need ? 'Hoàn thành thử thách' : 'Câu tiếp theo →'));
            }).catch(function (e) { App.toast(errMsg(e), 'err'); }); };
        }).catch(function (e) { App.clear(card).appendChild(App.errorBox(e, ask)); });
      }
      function win() {
        storyP.done[q.id] = now(); storyDirty = true; close(); var ts = now(), wk = E.weekIdx(ts), cnt = Object.keys(storyP.done).filter(function (k) { return E.weekIdx(storyP.done[k]) === wk; }).length;
        toast(main ? (q.done || 'Hoàn thành!') : 'Nhiệm vụ phụ hoàn thành!');
        var ps = [reward(main ? 'quest_main' : 'quest_side', { key: q.id, ref: q.id, desc: (main ? 'Nhiệm vụ chính: ' : 'Nhiệm vụ phụ: ') + q.title })];
        if (main && q.build && q.build.restore) ps.push(reward('restore', { key: 'bridge', desc: 'Khôi phục Cây cầu vỡ' }));
        if (cnt >= 2) ps.push(reward('weekly_adventure', { desc: 'Hoàn thành 2 nhiệm vụ trong tuần' }));
        Promise.all(ps).then(function () { return storySave(); }).then(function () { refreshStoryEntities(); if (main && q.id === 'c5') App.modal('🎉 ' + STORY.title, h('div', null, 'Phương trình cổ đã được khôi phục! Hòn đảo ổn định trở lại. Cảm ơn bạn đã giải những bài toán thật để cứu nó.'), [{ label: 'Tuyệt vời', cls: 'pri' }]); });
      }
      ask();
    }
    function renderQuests() {
      if (!hud.quest) return; var box = App.clear(hud.quest); box.appendChild(h('div', { class: 'row sp' }, h('b', null, STORY.title), h('button', { class: 'btn sm', type: 'button', onclick: function () { hud.quest.classList.remove('open'); } }, '×')));
      var lab = { locked: 'Chưa mở', progress: 'Đang làm', claimed: 'Đã nhận thưởng', completed: 'Hoàn thành', expired: 'Hết hạn' };
      STORY.chapters.forEach(function (c, i) { var st = statusOf(c, i); box.appendChild(h('div', { class: 'wd-q ' + st }, h('div', null, h('b', null, c.title)), h('div', { class: 'small muted' }, D.NPCS[c.npc].name + ' · ' + c.need + ' câu liên tiếp' + (c.build ? ' · xây ' + c.build.need + ' khối' : '') + (c.needFrags ? ' · ' + c.needFrags + ' mảnh' : '')), h('span', { class: 'tag' + (st === 'claimed' ? ' ok' : '') }, lab[st]))); });
      box.appendChild(h('div', { class: 'small', style: { marginTop: '6px' } }, h('b', null, 'Nhiệm vụ phụ')));
      STORY.side.forEach(function (s) { var st = storyP.done[s.id] ? 'claimed' : 'progress'; box.appendChild(h('div', { class: 'wd-q ' + st }, h('div', null, s.title), h('div', { class: 'small muted' }, D.NPCS[s.npc].name + ' · ' + s.need + ' câu'), h('span', { class: 'tag' + (st === 'claimed' ? ' ok' : '') }, lab[st]))); });
      box.appendChild(h('div', { class: 'small muted' }, 'Mảnh phương trình: ' + D.fragCount(storyP) + '/5 · Nhiệm vụ ngày/tuần xem ở Trung tâm thưởng.'));
    }
  }

  // ================================================================ routes
  function gateRoute(build, title) {
    return function (p) {
      if (!App.state.user) return needLogin(); if (!(window.MTCloud && MTCloud.firebaseReady())) return needFirebase();
      var root = h('div', { class: 'wd' }); build(root, p); return root;
    };
  }
  App.route('/world', gateRoute(function (root) { worldPage(App.state.user.uid, root); }), { title: 'MathTutor World', auth: true });
  App.route('/world/:uid', gateRoute(function (root, p) { worldPage(p.uid, root); }), { title: 'Tham quan thế giới', auth: true });
  App.route('/worlds', gateRoute(function (root) {
    root.appendChild(h('div', { class: 'row sp' }, h('h2', { style: { margin: 0 } }, 'Community Hub'), h('a', { class: 'btn pri', href: '#/world' }, App.icon('cube'), 'Đảo của tôi')));
    root.appendChild(h('div', { class: 'small muted', style: { margin: '6px 0 10px' } }, 'Các thế giới được chủ đảo đặt ở chế độ Công khai (cần cấp Nhà kiến tạo). Tham quan không nhận PP. Không có trò chuyện tự do.'));
    var list = h('div', { class: 'wd-grid' }), q = h('input', { class: 'inp', placeholder: 'Tìm theo tên đảo/chủ đảo…', 'aria-label': 'Tìm thế giới' }); root.appendChild(q); root.appendChild(list); list.appendChild(App.loading(3));
    var rows = [];
    function draw() { App.clear(list); var t = q.value.trim().toLowerCase(), f = rows.filter(function (w) { return !t || (w.name + ' ' + w.ownerName).toLowerCase().indexOf(t) >= 0; });
      if (!f.length) { list.appendChild(App.empty('globe', rows.length ? 'Không có kết quả' : 'Chưa có thế giới công khai', 'Hãy là người đầu tiên: đạt cấp Nhà kiến tạo, xây đảo và đặt chế độ Công khai trong Cài đặt.')); return; }
      f.forEach(function (w) { list.appendChild(h('a', { class: 'card wd-w', href: '#/world/' + w.uid }, h('b', null, w.name), h('div', { class: 'small muted' }, 'của ' + w.ownerName), h('div', { class: 'small' }, (w.blocks || 0) + ' khối · đảo cấp ' + (w.islandLevel || 1)), h('div', { class: 'small muted' }, 'Cập nhật ' + new Date(w.updatedAt || 0).toLocaleDateString('vi-VN')))); }); }
    q.addEventListener('input', draw);
    M.api().then(function (A) { return A.F.getDocs(A.F.query(A.F.collection(A.db, 'worlds'), A.F.where('mode', '==', 'public'), A.F.limit(60))).then(function (s) { rows = s.docs.map(function (d) { return Object.assign({ uid: d.id }, d.data()); }).sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); }); draw(); }); })
      .catch(function (e) { App.clear(list).appendChild(App.errorBox(e, function () { App.render(); })); });
  }), { title: 'Community Hub', auth: true });
})();
