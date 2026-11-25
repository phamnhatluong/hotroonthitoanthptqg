/*
 * MTEcon — tầng dữ liệu Firestore của hệ sinh thái (ví PP/WM, sổ cái, kho đồ, trang bị, mastery, bảng xếp hạng).
 * Logic thuần (công thức, luật, giá) ở js/mt-eco-core.js. Bố cục dữ liệu:
 *   eco/{uid}                       ví: pp, wm, ppTotal, ppSeason, season, lastTx   (CHỈ đổi kèm một dòng sổ cái — firestore.rules)
 *   eco/{uid}/ledger/{nguồn:khóa}   sổ cái bất biến; id = khóa idempotency ⇒ nhận lặp / mua lặp bị từ chối (tạo trùng id)
 *   eco/{uid}/inventory/{itemId}    vật phẩm sở hữu (vĩnh viễn)
 *   eco/{uid}/mastery/{skill__id}   trạng thái làm chủ từng kỹ năng (không bao giờ hạ từ "mastered")
 *   eco/{uid}/events/{id}           nhật ký học tập bất biến (bài thi / vòng Mastery / ảnh chụp PR theo ngày)
 *   eco/{uid}/seasons/{S}           PP của các mùa đã qua
 *   ecoPublic/{uid}                 hồ sơ công khai: PR, cấp bậc, PP mùa, lượt thi, kỷ lục, đồ đang trang bị (đọc được bởi người đăng nhập)
 * TRUNG THỰC VỀ BẢO MẬT: số tiền/hạn mức/khóa idempotency do Firestore Rules ép ở máy chủ; nhưng việc "học sinh THỰC SỰ làm đúng" vẫn
 * do trình duyệt báo (bài thi chấm ở client) — xem README-ECO.md, mục Giới hạn.
 */
(function () {
  'use strict';
  var E = window.MTEco, M = window.MTEcon = { state: null, listeners: [] };

  function api() { if (!(window.MTCloud && MTCloud.firebaseReady())) return Promise.reject(new Error('Chưa cấu hình Firebase.')); return MTCloud.init().then(function () { return MTCloud.fsApi(); }); }
  M.api = api;
  function now() { return Date.now(); }
  function emit() { M.listeners.slice().forEach(function (f) { try { f(M.state); } catch (_) {} }); }
  M.onChange = function (f) { M.listeners.push(f); return function () { M.listeners = M.listeners.filter(function (x) { return x !== f; }); }; };
  function who() { var u = (window.App && App.state && App.state.user) || {}, p = u.profile || {}; return { uid: u.uid, name: String(u.name || (u.email || '').split('@')[0] || 'Ẩn danh').slice(0, 80), className: String(p.className || '').slice(0, 40), school: String(p.school || '').slice(0, 100) }; }
  function permMsg(e) { if (e && e.code === 'permission-denied') return new Error('Máy chủ từ chối giao dịch (Firestore Rules). Hãy chắc chắn đã Publish firestore.eco.rules mới nhất; hoặc bạn đã nhận phần thưởng này rồi.'); return e instanceof Error ? e : new Error(String(e)); }

  // ---------------------------------------------------------------- tải trạng thái
  var EMPTY = function () { return { pp: 0, wm: 0, ppTotal: 0, ppSeason: 0, season: E.seasonId(now()), lastTx: '', createdAt: now(), updatedAt: now() }; };
  /** Tải (và khởi tạo nếu chưa có) toàn bộ trạng thái của người dùng hiện tại. */
  /** Gắn tên bước vào lỗi để biết chính xác luật nào đang chặn (Firestore không nêu đường dẫn). */
  function step(label, pr) { return pr.catch(function (e) { var m = new Error((e && e.message || 'Lỗi') + ' [bước: ' + label + ']'); m.code = e && e.code; throw m; }); }
  M.step = step;
  M.load = function () {
    return api().then(function (A) {
      var F = A.F, db = A.db, uid = A.uid, wref = F.doc(db, 'eco', uid);
      return step('đọc ví eco/' + uid, F.getDoc(wref)).then(function (s) { if (s.exists()) return s.data(); var w = EMPTY(); return step('tạo ví eco/' + uid, F.setDoc(wref, w)).then(function () { return w; }); }).then(function (wallet) {
        return Promise.all([
          step('đọc eco/…/mastery', F.getDocs(F.collection(db, 'eco', uid, 'mastery'))), step('đọc eco/…/inventory', F.getDocs(F.collection(db, 'eco', uid, 'inventory'))),
          step('đọc ecoPublic/' + uid, F.getDoc(F.doc(db, 'ecoPublic', uid))),
          step('đọc eco/…/events', F.getDocs(F.query(F.collection(db, 'eco', uid, 'events'), F.orderBy('at', 'desc'), F.limit(120))))
        ]).then(function (r) {
          var mastery = {}; r[0].docs.forEach(function (d) { var x = d.data(); if (x && x.skill) mastery[x.skill] = x; });
          var inv = {}; r[1].docs.forEach(function (d) { inv[d.id] = d.data(); });
          var pub = r[2].exists() ? r[2].data() : {};
          var events = r[3].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
          M.state = build(wallet, mastery, inv, pub, events); emit(); return M.state;
        });
      });
    });
  };
  function build(wallet, mastery, inv, pub, events) {
    var pr = E.perfectRate(mastery), rank = E.rankOf(pr), hi = Math.max(Number(pub.hiRank) || 1, rank.n);
    var exams = events.filter(function (e) { return e.k === 'exam' && e.valid; });
    var best10 = exams.reduce(function (m, e) { return Math.max(m, Number(e.score10) || 0); }, Number(pub.best10) || 0);
    return { wallet: wallet, mastery: mastery, inventory: inv, equipped: pub.equipped || {}, pub: pub, events: events, pr: pr, rank: rank, hiRank: hi,
      unlocks: E.unlocksFor(hi), mastered: Object.keys(mastery).filter(function (k) { return mastery[k].state === 'mastered'; }).length, attempts: Math.max(exams.length, Number(pub.attempts) || 0), best10: best10 };
  }
  M.ensure = function () { return M.state ? Promise.resolve(M.state) : M.load(); };

  /** Tính ví mới sau một giao dịch (dpp/dwm có thể âm). Qua mùa: ppSeason về 0 và lưu PP mùa cũ vào eco/{uid}/seasons. Khớp từng trường với firestore.rules. */
  function nextWallet(tx, F, db, uid, w, ts, dpp, dwm, lastTx) {
    var season = E.seasonId(ts), gain = dpp > 0 ? dpp : 0;
    if (w.season && w.season !== season) tx.set(F.doc(db, 'eco', uid, 'seasons', w.season), { season: w.season, pp: w.ppSeason || 0, at: ts });
    return { pp: w.pp + dpp, wm: w.wm + dwm, ppTotal: (w.ppTotal || 0) + gain, ppSeason: (w.season === season ? (w.ppSeason || 0) : 0) + gain, season: season, lastTx: lastTx, updatedAt: ts, createdAt: w.createdAt || ts };
  }

  // ---------------------------------------------------------------- thưởng (giao dịch nguyên tử + idempotency)
  /** Nhận thưởng theo luật. Trả {ok, amount, cur, id} hoặc {dup:true} nếu đã nhận (cùng khóa) / hết hạn mức. Không bao giờ ném lỗi vì nhận trùng. */
  M.award = function (source, opt) {
    opt = opt || {}; var rule = E.EARN[source]; if (!rule) return Promise.reject(new Error('Nguồn thưởng không tồn tại: ' + source));
    var ts = now();
    return api().then(function (A) {
      var F = A.F, db = A.db, uid = A.uid, wref = F.doc(db, 'eco', uid);
      var cands = rule.scope === 'daily' ? E.dailySlots(source).map(function (s) { return E.earnKey(source, ts, { slot: s }); }) : [E.earnKey(source, ts, opt)];
      return F.runTransaction(db, function (tx) {
        return tx.get(wref).then(function (ws) {
          if (!ws.exists()) throw new Error('Ví chưa được khởi tạo.');
          var w = ws.data(); var lrefs = cands.map(function (c) { return F.doc(db, 'eco', uid, 'ledger', c.id); });
          return Promise.all(lrefs.map(function (r) { return tx.get(r); })).then(function (ls) {
            var idx = -1; for (var i = 0; i < ls.length; i++) if (!ls[i].exists()) { idx = i; break; }
            if (idx < 0) return { dup: true };
            var k = cands[idx], dpp = rule.cur === 'pp' ? rule.amount : 0, dwm = rule.cur === 'wm' ? rule.amount : 0;
            var nw = nextWallet(tx, F, db, uid, w, ts, dpp, dwm, k.id);
            tx.set(lrefs[idx], { src: source, key: k.key, dpp: dpp, dwm: dwm, ref: String(opt.ref || '').slice(0, 80), desc: String(opt.desc || rule.label).slice(0, 140), at: ts });
            tx.update(wref, nw);
            return { ok: true, amount: rule.amount, cur: rule.cur, id: k.id, wallet: nw };
          });
        });
      }).then(function (r) { if (r.ok) { M.state && (M.state.wallet = r.wallet); emit(); toastAward(r, rule, opt); publish().catch(function () {}); } return r; });
    }).catch(function (e) { throw permMsg(e); });
  };
  function toastAward(r, rule, opt) { try { if (window.App && App.toast) App.toast('+' + r.amount + ' ' + r.cur.toUpperCase() + ' — ' + (opt.desc || rule.label), 'ok'); } catch (_) {} }

  // ---------------------------------------------------------------- cửa hàng
  /** Mua vật phẩm: một giao dịch duy nhất (ví − giá, + kho đồ, + sổ cái). Tạo trùng id ⇒ không thể trừ tiền hai lần. */
  M.buy = function (itemId) {
    var item = E.ITEM_BY_ID[itemId], ts = now();
    return M.ensure().then(function (S) {
      var inv = {}; Object.keys(S.inventory).forEach(function (k) { inv[k] = 1; });
      var c = E.canBuy(item, S.wallet, S.hiRank, inv); if (!c.ok) throw new Error(c.reason);
      return api().then(function (A) {
        var F = A.F, db = A.db, uid = A.uid, wref = F.doc(db, 'eco', uid), iref = F.doc(db, 'eco', uid, 'inventory', itemId), lid = E.spendKey(itemId), lref = F.doc(db, 'eco', uid, 'ledger', lid);
        return F.runTransaction(db, function (tx) {
          return Promise.all([tx.get(wref), tx.get(iref), tx.get(lref)]).then(function (r) {
            var w = r[0].data(); if (r[1].exists() || r[2].exists()) return { dup: true };
            var cc = E.canBuy(item, w, S.hiRank, {}); if (!cc.ok) throw new Error(cc.reason);
            var nw = nextWallet(tx, F, db, uid, w, ts, -item.price.pp, -item.price.wm, lid);
            tx.set(lref, { src: 'shop', key: itemId, ref: itemId, dpp: -item.price.pp, dwm: -item.price.wm, desc: 'Mua: ' + item.name, at: ts });
            tx.set(iref, { item: itemId, cat: item.cat, at: ts, paidPP: item.price.pp, paidWM: item.price.wm });
            tx.update(wref, nw); return { ok: true, wallet: nw };
          });
        }).then(function (r) { if (r.ok) { S.wallet = r.wallet; S.inventory[itemId] = { item: itemId, at: ts }; emit(); } return r; });
      });
    }).catch(function (e) { throw permMsg(e); });
  };
  /** Mở vật phẩm độc quyền theo cấp bậc (rank 6): khung Hoàn hảo + danh hiệu Huyền thoại. */
  M.grantRankItems = function () {
    return M.ensure().then(function (S) {
      if (S.hiRank < 6) return [];
      return api().then(function (A) {
        var F = A.F, db = A.db, uid = A.uid, got = [];
        return Promise.all(E.ITEMS.filter(function (i) { return i.grant && !S.inventory[i.id]; }).map(function (i) {
          return F.setDoc(F.doc(db, 'eco', uid, 'inventory', i.id), { item: i.id, cat: i.cat, at: now(), granted: true }).then(function () { S.inventory[i.id] = { item: i.id }; got.push(i.id); });
        })).then(function () { if (got.length) emit(); return got; });
      });
    });
  };
  /** Nâng cấp thế giới bằng WM (island_size | build_limit), từng cấp một. Cấp thế giới và ví đổi trong CÙNG một giao dịch. */
  M.upgrade = function (key) {
    var up = E.UPGRADES[key], ts = now(); if (!up) return Promise.reject(new Error('Nâng cấp không tồn tại.'));
    var field = key === 'island_size' ? 'islandLevel' : 'buildLevel';
    return M.ensure().then(function (S) {
      return api().then(function (A) {
        var F = A.F, db = A.db, uid = A.uid, wref = F.doc(db, 'eco', uid), wdoc = F.doc(db, 'worlds', uid);
        return F.runTransaction(db, function (tx) {
          return Promise.all([tx.get(wref), tx.get(wdoc)]).then(function (r) {
            if (!r[1].exists()) throw new Error('Hãy vào đảo của bạn một lần để khởi tạo thế giới.');
            var w = r[0].data(), world = r[1].data(), cur = world[field] || 1, to = cur + 1, lv = up.levels[to - 1];
            if (!lv) throw new Error('Đã đạt cấp tối đa.');
            if (lv.minRank && S.hiRank < lv.minRank) throw new Error('Cần cấp bậc ' + E.RANKS[lv.minRank - 1].name + ' trở lên.');
            if (w.wm < lv.wm) throw new Error('Không đủ WM (cần ' + lv.wm + ').');
            var lid = 'upg:' + key + ':' + to, lref = F.doc(db, 'eco', uid, 'ledger', lid);
            return tx.get(lref).then(function (ls) {
              if (ls.exists()) throw new Error('Nâng cấp này đã được thực hiện.');
              var nw = nextWallet(tx, F, db, uid, w, ts, 0, -lv.wm, lid), nd = {}; nd[field] = to; nd.updatedAt = ts;
              tx.set(lref, { src: 'upg', key: key + ':' + to, ref: key, dpp: 0, dwm: -lv.wm, desc: 'Nâng cấp: ' + up.name + ' → ' + lv.label, at: ts });
              tx.update(wref, nw); tx.update(wdoc, nd); return { ok: true, wallet: nw, level: to };
            });
          });
        }).then(function (r) { if (r.ok) { S.wallet = r.wallet; emit(); } return r; });
      });
    }).catch(function (e) { throw permMsg(e); });
  };
  M.equip = function (slot, itemId) {
    return M.ensure().then(function (S) {
      if (itemId) { var it = E.ITEM_BY_ID[itemId]; if (!it || it.slot !== slot) throw new Error('Vật phẩm không dùng được ở ô này.'); if (!S.inventory[itemId]) throw new Error('Bạn chưa sở hữu vật phẩm này.'); }
      var eq = Object.assign({}, S.equipped); if (itemId) eq[slot] = itemId; else delete eq[slot];
      S.equipped = eq; emit(); return publish();
    });
  };

  // ---------------------------------------------------------------- hồ sơ công khai + bảng xếp hạng
  /** Ghi ecoPublic/{uid} (hoặc chỉ {uid,hidden} nếu người dùng chọn ẩn). hiRank chỉ tăng. */
  function publish() {
    return M.ensure().then(function (S) {
      return api().then(function (A) {
        var F = A.F, db = A.db, me = who(), ts = now(), hidden = !!(S.pub && S.pub.hidden);
        var d = hidden ? { uid: me.uid, hidden: true, updatedAt: ts, equipped: {} } : { uid: me.uid, hidden: false, name: me.name, className: me.className, school: me.school, pr: S.pr, rank: S.rank.n, hiRank: S.hiRank, mastered: S.mastered, ppSeason: S.wallet.season === E.seasonId(ts) ? (S.wallet.ppSeason || 0) : 0, season: E.seasonId(ts), attempts: S.attempts, best10: Math.round(S.best10 * 100) / 100, equipped: S.equipped || {}, updatedAt: ts };
        S.pub = Object.assign({}, S.pub, d);
        return F.setDoc(F.doc(db, 'ecoPublic', me.uid), d);
      });
    });
  }
  M.publish = publish;
  M.setHidden = function (hidden) { return M.ensure().then(function (S) { S.pub = Object.assign({}, S.pub, { hidden: !!hidden }); return publish(); }); };

  var BOARDS = { pr: ['pr', 'Perfect Rate', function (v) { return v.toFixed(1) + '%'; }], pp: ['ppSeason', 'Perfect Points (mùa)', function (v) { return v + ' PP'; }], attempts: ['attempts', 'Lượt thi hợp lệ', function (v) { return v + ' lượt'; }], records: ['best10', 'Kỷ lục điểm thi', function (v) { return v.toFixed(2) + '/10'; }] };
  M.BOARDS = BOARDS;
  /** Lấy bảng xếp hạng. scope: all | class | school | friends. Đồng hạng: xếp theo giá trị, hòa thì theo PR cao hơn, rồi tên (A→Z) — cùng hạng số thứ tự. */
  M.board = function (kind, scope) {
    var b = BOARDS[kind]; if (!b) return Promise.reject(new Error('Bảng không tồn tại.'));
    return M.ensure().then(function (S) {
      return api().then(function (A) {
        var F = A.F, db = A.db, me = who();
        return Promise.all([F.getDocs(F.query(F.collection(db, 'ecoPublic'), F.orderBy(b[0], 'desc'), F.limit(300))), scope === 'friends' ? F.getDocs(F.collection(db, 'eco', A.uid, 'friends')) : Promise.resolve(null)]).then(function (r) {
          var fr = {}; if (r[1]) r[1].docs.forEach(function (d) { fr[d.id] = 1; }); fr[me.uid] = 1;
          var cur = E.seasonId(now());
          var rows = r[0].docs.map(function (d) { return d.data(); }).filter(function (x) {
            if (!x || x.hidden || !x.uid) return false;
            if (kind === 'pr' && !((x.mastered || 0) >= 1 && (x.attempts || 0) >= 1)) return false;           // cần ≥ 1 kỹ năng kiểm chứng + ≥ 1 bài thi hợp lệ
            if (kind === 'pp' && x.season !== cur) return false;                                                // chỉ tính mùa hiện tại
            if (kind === 'attempts' && !(x.attempts > 0)) return false; if (kind === 'records' && !(x.best10 > 0)) return false;
            if (scope === 'class') return me.className && x.className === me.className && x.school === me.school;
            if (scope === 'school') return me.school && x.school === me.school;
            if (scope === 'friends') return !!fr[x.uid];
            return true;
          });
          rows.sort(function (a, c) { return (c[b[0]] || 0) - (a[b[0]] || 0) || (c.pr || 0) - (a.pr || 0) || String(a.name).localeCompare(String(c.name), 'vi'); });
          var pos = 0, prev = null; rows.forEach(function (x, i) { var v = x[b[0]] || 0; if (v !== prev) { pos = i + 1; prev = v; } x._pos = pos; });
          return { rows: rows, me: rows.filter(function (x) { return x.uid === me.uid; })[0] || null, fmt: b[2], label: b[1], field: b[0] };
        });
      });
    });
  };
  M.addFriend = function (uid) { return api().then(function (A) { if (uid === A.uid) throw new Error('Không thể kết bạn với chính mình.'); return A.F.setDoc(A.F.doc(A.db, 'eco', A.uid, 'friends', uid), { at: now() }); }); };
  M.removeFriend = function (uid) { return api().then(function (A) { return A.F.deleteDoc(A.F.doc(A.db, 'eco', A.uid, 'friends', uid)); }); };
  M.history = function (limit) { return api().then(function (A) { return A.F.getDocs(A.F.query(A.F.collection(A.db, 'eco', A.uid, 'ledger'), A.F.orderBy('at', 'desc'), A.F.limit(limit || 400))); }).then(function (s) { return s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); }); };
  M.seasons = function () { return api().then(function (A) { return A.F.getDocs(A.F.collection(A.db, 'eco', A.uid, 'seasons')); }).then(function (s) { return s.docs.map(function (d) { return d.data(); }).sort(function (a, b) { return String(b.season).localeCompare(String(a.season)); }); }); };

  // ---------------------------------------------------------------- Mastery + sự kiện học tập
  function eventDoc(id, data) { return api().then(function (A) { return A.F.getDoc(A.F.doc(A.db, 'eco', A.uid, 'events', id)).then(function (s) { if (s.exists()) return false; return A.F.setDoc(A.F.doc(A.db, 'eco', A.uid, 'events', id), data).then(function () { return true; }); }); }); }
  /** Ghi kết quả một phiên Mastery Challenge cho một kỹ năng. r1/r2 = số câu đúng mỗi vòng (r2 = null nếu không được làm vòng 2). */
  /** Chạy các lệnh thưởng TUẦN TỰ (cùng đụng một ví → tránh tranh chấp giao dịch). fns: mảng hàm trả Promise. */
  function seq(fns) { var out = []; return fns.reduce(function (p, f) { return p.then(function () { return f().catch(function () { return { dup: true }; }).then(function (r) { out.push(r); }); }); }, Promise.resolve()).then(function () { return out; }); }
  M.saveChallenge = function (skill, r1, r2) {
    return M.ensure().then(function (S) {
      var prev = S.mastery[skill] || null, res = E.applyChallenge(prev, r1, r2), ts = now(), key = E.skillKey(skill);
      var rec = { skill: skill, state: res.state, tries: ((prev && prev.tries) || 0) + 1, lastR1: r1, lastR2: r2 === null ? -1 : r2, lastAt: ts, since: (prev && prev.since) || ts };
      if (res.state === 'mastered' && !(prev && prev.masteredAt)) rec.masteredAt = ts; else if (prev && prev.masteredAt) rec.masteredAt = prev.masteredAt;
      return api().then(function (A) {
        var F = A.F, db = A.db;
        return F.setDoc(F.doc(db, 'eco', A.uid, 'mastery', key), rec).then(function () {
          S.mastery[skill] = rec; var pr = E.perfectRate(S.mastery), rk = E.rankOf(pr); S.pr = pr; S.rank = rk; S.hiRank = Math.max(S.hiRank, rk.n); S.unlocks = E.unlocksFor(S.hiRank);
          S.mastered = Object.keys(S.mastery).filter(function (k) { return S.mastery[k].state === 'mastered'; }).length;
          var passed = res.state === 'mastered';
          return eventDoc('mc:' + ts + ':' + key, { k: 'mc', skill: skill, r1: r1, r2: r2 === null ? -1 : r2, passed: passed, at: ts, day: E.dayInt(ts), week: E.weekIdx(ts) }).then(function () {
            var tasks = []; var sk = E.SKILL_BY_ID[skill] || {};
            if (passed) { tasks.push(function () { return M.award('skill', { key: skill, ref: skill, desc: 'Làm chủ: ' + (sk.name || skill) }); }); tasks.push(function () { return M.award('mc_done', { key: skill, ref: skill, desc: 'Hoàn thành Mastery: ' + (sk.name || skill) }); }); }
            tasks.push(function () { return M.award('daily_learning', { desc: 'Daily Learning' }); });
            return seq(tasks);
          }).then(function () { return snapshotPR(S); }).then(function () { return M.afterActivity(); }).then(function () { return M.grantRankItems(); }).then(function () { emit(); return publish(); }).then(function () { return { state: res.state, pr: S.pr, rank: S.rank, changed: res.changed }; });
        });
      });
    });
  };
  function snapshotPR(S) { var ts = now(); return eventDoc('pr:' + E.dayInt(ts), { k: 'pr', pr: S.pr, at: ts, day: E.dayInt(ts), week: E.weekIdx(ts), mastered: S.mastered }).catch(function () {}); }

  /**
   * Gọi sau khi xem kết quả một bài thi. res = { attemptKey, score10, questions, answered, durationSec, flagged, rows:[{skill, correct}] }.
   * Idempotent: cùng attemptKey chỉ xử lý một lần. Trả { valid, weak:[{skill,n,wrong}], awarded:[...] }.
   */
  M.recordExam = function (res) {
    return M.ensure().then(function (S) {
      var valid = E.isValidExam(res), weak = E.weakSkills(res.rows, S.mastery), counts = E.skillCounts(res.rows), ts = now();
      var ids = Object.keys(counts), setHash = ids.length ? E.skillSetHash(ids) : '';
      var ev = { k: 'exam', at: ts, day: E.dayInt(ts), week: E.weekIdx(ts), score10: Math.round((Number(res.score10) || 0) * 100) / 100, questions: res.questions | 0, answered: res.answered | 0, durationSec: res.durationSec | 0, valid: valid, flagged: !!res.flagged, setHash: setHash, weak: weak.slice(0, 12).map(function (w) { return E.skillKey(w.skill); }), skills: ids.slice(0, 40).map(E.skillKey) };
      var prior = S.events.filter(function (e) { return e.k === 'exam' && e.valid; }), best = prior.reduce(function (m, e) { return Math.max(m, e.score10 || 0); }, 0), nPrior = prior.length;
      return eventDoc('exam:' + String(res.attemptKey).replace(/[^A-Za-z0-9_\-]/g, '_').slice(0, 100), ev).then(function (fresh) {
        if (!fresh) return { valid: valid, weak: weak, awarded: [], repeat: true };
        S.events.unshift(Object.assign({ id: 'exam' }, ev)); if (valid) { S.attempts++; S.best10 = Math.max(S.best10, ev.score10); }
        var out = [], tasks = [];
        if (valid) {
          tasks.push(function () { return M.award('exam_first', { key: 'first', desc: 'Bài thi hợp lệ đầu tiên' }); });
          if (ev.score10 >= E.VALID.passScore10) tasks.push(function () { return M.award('exam_pass', { desc: 'Bài thi đạt (' + ev.score10 + '/10)' }); });
          tasks.push(function () { return M.award('daily_learning', { desc: 'Daily Learning' }); });
          if (nPrior >= E.VALID.improveMinPrior && ev.score10 >= best + E.VALID.improveBy) tasks.push(function () { return M.award('improve', { desc: 'Kỷ lục mới ' + ev.score10 + '/10' }); });
          if (ids.length >= 3 && ids.every(function (id) { return E.masteryOf(S.mastery[id]) >= 1; })) tasks.push(function () { return M.award('full_exam', { key: setHash, desc: 'Làm chủ toàn bộ một đề' }); });
        }
        return seq(tasks).then(function (rs) { rs.forEach(function (r) { if (r && r.ok) out.push(r); }); return M.afterActivity(); }).then(function () { return publish().catch(function () {}); }).then(function () { return { valid: valid, weak: weak, awarded: out }; });
      });
    });
  };
  /** Kiểm tra mục tiêu tuần, chuỗi 7 ngày, và "làm chủ toàn bộ đề" cho các bài thi gần đây (sau mỗi hoạt động). */
  M.afterActivity = function () {
    return M.ensure().then(function (S) {
      var ts = now(), wk = E.weekIdx(ts), evs = S.events, tasks = [];
      var masteredWk = evs.filter(function (e) { return e.k === 'mc' && e.passed && e.week === wk; }).length, examsWk = evs.filter(function (e) { return e.k === 'exam' && e.valid && e.week === wk; }).length;
      if (masteredWk >= 2 || examsWk >= 3) tasks.push(function () { return M.award('weekly_goal', { desc: 'Mục tiêu tuần' }); });
      var days = evs.filter(function (e) { return (e.k === 'exam' && e.valid) || e.k === 'mc'; }).map(function (e) { return e.day; });
      if (E.streakLen(days, ts) >= 7) tasks.push(function () { return M.award('streak7', { desc: 'Chuỗi học tập 7 ngày' }); });
      evs.filter(function (e) { return e.k === 'exam' && e.valid && e.setHash && e.skills && e.skills.length >= 3; }).slice(0, 15).forEach(function (e) {
        if (e.skills.every(function (k) { return E.masteryOf(S.mastery[E.skillFromKey(k)]) >= 1; })) tasks.push(function () { return M.award('full_exam', { key: e.setHash, desc: 'Làm chủ toàn bộ một đề' }); });
      });
      return seq(tasks);
    });
  };

  /** Danh sách "kỹ năng yếu" gần nhất (từ các bài thi hợp lệ gần đây) chưa làm chủ. */
  M.weakList = function () {
    return M.ensure().then(function (S) {
      var by = {}; S.events.filter(function (e) { return e.k === 'exam' && e.weak; }).slice(0, 12).forEach(function (e) { e.weak.forEach(function (k) { var id = E.skillFromKey(k); by[id] = (by[id] || 0) + 1; }); });
      return Object.keys(by).filter(function (id) { return E.SKILL_BY_ID[id] && E.masteryOf(S.mastery[id]) < 1; }).sort(function (a, b) { return by[b] - by[a]; }).map(function (id) { return { skill: id, times: by[id] }; });
    });
  };
})();
