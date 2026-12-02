/*
 * Giao diện hệ sinh thái: Rewards Center (#/rewards, /how-to-earn, /wallet, /shop, /inventory, /history), Mastery Challenge
 * (#/rewards/mastery[/:kỹ-năng]), Rank Arena (#/arena), cách hiển thị đồ trang bị (viền avatar, bảng tên, danh hiệu…) và thẻ
 * "khắc phục" ở trang kết quả bài thi. Dữ liệu: MTEcon (js/mt-econ.js). Luật/số liệu: MTEco (js/mt-eco-core.js).
 */
(function () {
  'use strict';
  var h = App.h, E = window.MTEco, M = window.MTEcon;
  var TABS = [['#/rewards', 'Tổng quan'], ['#/rewards/how-to-earn', 'Cách kiếm điểm'], ['#/rewards/wallet', 'Ví'], ['#/rewards/shop', 'Cửa hàng'], ['#/rewards/inventory', 'Kho đồ'], ['#/rewards/history', 'Lịch sử']];
  var SLOT_LABEL = { frame: 'Viền avatar', nameplate: 'Bảng tên', background: 'Nền hồ sơ', effect: 'Hiệu ứng tên', theme: 'Màu chủ đề', badge: 'Huy hiệu', title: 'Danh hiệu', skin: 'Skin nhân vật', pet: 'Thú cưng', fx: 'Hiệu ứng đặc biệt' };
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function dt(ts) { var d = new Date(ts); function p(x) { return (x < 10 ? '0' : '') + x; } return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function srcLabel(src, key) { var r = E.EARN[src]; if (r) return r.label; if (src === 'shop') return 'Mua vật phẩm'; if (src === 'upg') return 'Nâng cấp thế giới'; return src; }

  // ================================================================ hiển thị đồ trang bị (dùng chung nhiều nơi)
  var UI = window.MTEcoUI = {};
  function item(id) { return E.ITEM_BY_ID[id]; }
  /** Bọc một phần tử avatar bằng viền đã trang bị. */
  UI.framed = function (node, frameId, size) {
    var it = frameId && item(frameId); if (!it || !it.data) return node;
    var d = it.data, wrap = h('span', { class: 'eco-frame' + (d.rainbow ? ' rb' : '') + (d.glow ? ' glow' : ''), title: it.name });
    var pad = Math.max(3, Math.round((size || 40) * 0.09)); wrap.style.padding = pad + 'px';
    if (!d.rainbow) wrap.style.background = 'linear-gradient(135deg,' + d.c1 + ',' + d.c2 + ')';
    if (d.glow && !d.rainbow) wrap.style.boxShadow = '0 0 0 1px ' + d.c1 + '55,0 0 12px ' + d.c2 + 'aa';
    wrap.appendChild(node); if (d.star) wrap.appendChild(h('span', { class: 'eco-star', 'aria-hidden': 'true' }, App.icon('star'))); return wrap;
  };
  /** Tên hiển thị kèm hiệu ứng, huy hiệu, danh hiệu. eq = đối tượng equipped. */
  UI.nameEl = function (name, eq, opt) {
    eq = eq || {}; opt = opt || {}; var span = h('span', { class: 'eco-name' }, String(name || ''));
    var ef = eq.effect && item(eq.effect); if (ef) { if (ef.data.rainbow) span.classList.add('rb'); else { span.style.color = ef.data.color; span.style.textShadow = ef.data.shadow || 'none'; } }
    var out = h('span', { class: 'eco-namewrap' }); var np = eq.nameplate && item(eq.nameplate);
    if (np) { span.style.background = np.data.bg; span.style.color = np.data.fg; span.classList.add('plate'); }
    var bd = eq.badge && item(eq.badge); if (bd) out.appendChild(h('span', { class: 'eco-badge', title: bd.name }, bd.data.emoji));
    out.appendChild(span);
    var tt = eq.title && item(eq.title); if (tt && !opt.noTitle) out.appendChild(h('small', { class: 'eco-title' }, tt.data.text));
    return out;
  };
  UI.preview = function (it, big) {
    var d = it.data || {}, box = h('div', { class: 'eco-prev' + (big ? ' big' : '') });
    if (it.cat === 'frame') { var a = h('span', { class: 'avatar', style: { width: (big ? 84 : 52) + 'px', height: (big ? 84 : 52) + 'px', fontSize: (big ? 32 : 20) + 'px' } }, 'A'); box.appendChild(UI.framed(a, it.id, big ? 84 : 52)); }
    else if (it.cat === 'nameplate') box.appendChild(h('span', { class: 'eco-name plate', style: { background: d.bg, color: d.fg } }, 'Tên của bạn'));
    else if (it.cat === 'background') box.appendChild(h('div', { class: 'eco-bgsw' + (d.grid ? ' grid' : ''), style: { background: d.bg } }));
    else if (it.cat === 'effect') box.appendChild(UI.nameEl('Tên của bạn', { effect: it.id }));
    else if (it.cat === 'theme') box.appendChild(h('span', { class: 'eco-theme', style: { background: d.accent } }, 'Aa'));
    else if (it.cat === 'badge') box.appendChild(h('span', { class: 'eco-emoji' }, d.emoji));
    else if (it.cat === 'title') box.appendChild(h('span', { class: 'tag' }, d.text));
    else if (it.cat === 'pack') { var BL = (window.MTWorldData && MTWorldData.BLOCKS) || {}; var row = h('div', { class: 'eco-blocks' }); (d.blocks || []).forEach(function (b) { var bl = BL[b]; row.appendChild(h('span', { class: 'eco-blk', title: bl ? bl.name : b, style: { background: bl ? 'rgb(' + bl.c.join(',') + ')' : '#888' } })); }); box.appendChild(row); }
    else if (it.cat === 'blueprint') box.appendChild(h('span', { class: 'eco-emoji' }, App.icon(d.bp === 'tower' ? 'cube' : d.bp === 'bridge' ? 'blueprint' : 'home')));
    else if (it.cat === 'skin') { var f = h('span', { class: 'eco-fig' }, h('i', { style: { background: 'rgb(' + d.head.join(',') + ')' } }), h('b', { style: { background: 'rgb(' + d.body.join(',') + ')', borderColor: 'rgb(' + d.accent.join(',') + ')' } })); box.appendChild(f); }
    else if (it.cat === 'pet') box.appendChild(h('span', { class: 'eco-pet', style: { background: 'rgb(' + d.color.join(',') + ')' } }));
    else if (it.cat === 'island') box.appendChild(h('div', { class: 'eco-isl' }, h('i', { style: { background: 'rgb(' + d.grass.join(',') + ')' } }), h('b', { style: { background: 'rgb(' + d.dirt.join(',') + ')' } })));
    else if (it.cat === 'fx') box.appendChild(h('span', { class: 'eco-emoji' }, App.icon('star')));
    else box.appendChild(App.icon('shield'));
    return box;
  };
  // Viền avatar của chính mình ở thanh trên: bọc lại MTAuth.avatarEl
  function wrapAvatar() {
    if (!window.MTAuth || MTAuth._ecoWrapped) return; MTAuth._ecoWrapped = true; var orig = MTAuth.avatarEl;
    MTAuth.avatarEl = function (u, size) { var el = orig(u, size); try { var S = M.state; if (S && S.equipped && S.equipped.frame && u && App.state.user && u.uid === App.state.user.uid) return UI.framed(el, S.equipped.frame, size || 40); } catch (_) {} return el; };
  }
  wrapAvatar(); document.addEventListener('DOMContentLoaded', wrapAvatar);
  var lastFrame = null; M.onChange(function (S) { var f = S && S.equipped && S.equipped.frame || ''; if (f !== lastFrame) { lastFrame = f; try { App.renderHeader && App.renderHeader(); } catch (_) {} } });
  /** Gọi sau khi đăng nhập: nạp ví/đồ trang bị nền (không chặn đăng nhập). */
  UI.boot = function () { if (!(window.MTCloud && MTCloud.firebaseReady()) || !App.state.user) return Promise.resolve(); return M.load().then(function () { return M.grantRankItems(); }).catch(function () {}); };

  // ================================================================ khung trang
  function needLogin() { return App.empty('user', 'Cần đăng nhập', 'Hãy đăng nhập để xem điểm thưởng, cửa hàng và bảng xếp hạng.', h('a', { class: 'btn pri', href: '#/login' }, 'Đăng nhập')); }
  function needFirebase() { return App.empty('alert', 'Hệ thống thưởng chưa sẵn sàng', 'Quản trị viên chưa kích hoạt kết nối đám mây cho Trung tâm thưởng trên máy chủ này.'); }
  function gate(active, build, opt) {
    return function (p, q) {
      opt = opt || {};
      if (!App.state.user) return needLogin();
      if (!(window.MTCloud && MTCloud.firebaseReady())) return needFirebase();
      var root = h('div', { class: 'eco' }), body = h('div'); root.appendChild(body); body.appendChild(App.loading(3));
      M.load().then(function (S) {
        App.clear(body); if (opt.noShell !== true) { body.appendChild(head(S, active, opt.title)); } var holder = h('div', { class: 'eco-body' }); body.appendChild(holder);
        return Promise.resolve(build(S, holder, p, q)).then(function (node) { if (node) holder.appendChild(node); });
      }).catch(function (e) { App.clear(body); body.appendChild(App.errorBox(e, function () { location.reload(); })); });
      return root;
    };
  }
  function ring(pr, color) {
    var R = 52, C = 2 * Math.PI * R, ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 120 120'); svg.setAttribute('class', 'eco-ring'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Perfect Rate ' + pr + '%');
    svg.innerHTML = '<circle cx="60" cy="60" r="' + R + '" fill="none" stroke="var(--surface3)" stroke-width="10"/><circle cx="60" cy="60" r="' + R + '" fill="none" stroke="' + color + '" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + (C * pr / 100).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 60 60)"/><text x="60" y="58" text-anchor="middle" font-size="22" font-weight="800" fill="var(--ink)">' + pr.toFixed(1) + '%</text><text x="60" y="76" text-anchor="middle" font-size="8" fill="var(--muted)">PR</text>';
    return svg;
  }
  function head(S, active, title) {
    var w = S.wallet, nx = E.nextRank(S.pr);
    var top = h('div', { class: 'eco-top card' },
      h('div', { class: 'eco-top-l' }, h('div', null, h('div', { class: 'eco-rank', style: { color: S.rank.color } }, S.rank.name), h('div', { class: 'small muted' }, nx ? 'Còn ' + (Math.round((nx.min - S.pr) * 10) / 10) + '% để lên ' + nx.name : 'Bạn đã ở cấp cao nhất'))),
      h('div', { class: 'eco-coins' }, h('span', { class: 'eco-coin pp', title: 'Perfect Points' }, h('b', null, fmt(w.pp)), ' PP'), h('span', { class: 'eco-coin wm', title: 'World Materials' }, h('b', null, fmt(w.wm)), ' WM')));
    var tabs = h('nav', { class: 'eco-tabs', 'aria-label': 'Trung tâm thưởng' }, TABS.map(function (t) { return h('a', { href: t[0], class: active === t[0] ? 'on' : '', 'aria-current': active === t[0] ? 'page' : null }, t[1]); }));
    return h('div', null, h('div', { class: 'page-head' }, h('div', null, h('h1', { style: { margin: 0 } }, title || 'Trung tâm thưởng'), h('div', { class: 'muted small' }, 'Học → Làm chủ → Nhận thưởng → Mở khóa → Xây dựng'))), top, tabs);
  }

  // ================================================================ trạng thái nhiệm vụ (từ sổ cái + nhật ký học tập)
  function ledgerIndex(rows) { var ids = {}, cnt = {}; rows.forEach(function (r) { ids[r.id] = r; cnt[r.src] = (cnt[r.src] || 0) + 1; }); return { ids: ids, cnt: cnt, rows: rows }; }
  function questState(src, S, L) {
    var r = E.EARN[src], ts = Date.now(), today = E.dayInt(ts), wk = E.weekIdx(ts), ev = S.events, cnt = L.cnt[src] || 0;
    var masteredWk = ev.filter(function (e) { return e.k === 'mc' && e.passed && e.week === wk; }).length, examsWk = ev.filter(function (e) { return e.k === 'exam' && e.valid && e.week === wk; }).length;
    var days = ev.filter(function (e) { return (e.k === 'exam' && e.valid) || e.k === 'mc'; }).map(function (e) { return e.day; }), st = E.streakLen(days, ts);
    var o = { cur: 0, max: 1, text: '', done: false, locked: '' };
    if (r.scope === 'daily') { var got = E.dailySlots(src).filter(function (s) { return L.ids[src + ':' + today + ':' + s]; }).length; o.cur = got; o.max = r.cap || 1; o.done = got >= o.max; o.text = got + '/' + o.max + ' hôm nay'; }
    else if (r.scope === 'weekly') { o.done = !!L.ids[src + ':W' + wk]; o.text = o.done ? 'Đã nhận tuần này' : 'Chưa nhận tuần này'; o.cur = o.done ? 1 : 0;
      if (src === 'weekly_goal') { o.text = o.done ? o.text : masteredWk + '/2 kỹ năng hoặc ' + examsWk + '/3 bài thi'; o.cur = Math.max(masteredWk / 2, examsWk / 3); o.max = 1; }
      if (src === 'streak7') { o.text = o.done ? o.text : 'Chuỗi hiện tại: ' + st + '/7 ngày'; o.cur = st / 7; }
      if (src === 'improve') { var nex = S.events.filter(function (e) { return e.k === 'exam' && e.valid; }).length; if (!o.done && nex < E.VALID.improveMinPrior) { o.locked = 'Cần ≥ ' + E.VALID.improveMinPrior + ' bài thi hợp lệ (đang có ' + nex + ')'; } }
      if (src === 'weekly_community' && S.hiRank < 2) o.locked = 'Cần cấp Nhà khám phá để tham quan thế giới khác';
    } else {
      var total = src === 'skill' || src === 'mc_done' ? E.SKILLS.length : null;
      if (src === 'exam_first') { o.done = !!L.ids['exam_first:first']; o.cur = o.done ? 1 : 0; o.text = o.done ? 'Đã nhận' : 'Chưa có bài thi hợp lệ'; }
      else if (total) { o.max = total; o.cur = cnt; o.done = cnt >= total; o.text = cnt + '/' + total + ' kỹ năng đã nhận'; }
      else { o.cur = cnt; o.max = Math.max(1, cnt); o.text = 'Đã nhận ' + cnt + ' lần'; }
    }
    o.status = o.locked ? 'Locked' : o.done ? (r.scope === 'once' ? 'Claimed' : 'Completed') : 'In Progress';
    return o;
  }
  var STATUS_VI = { 'Locked': 'Bị khóa', 'In Progress': 'Đang thực hiện', 'Completed': 'Hoàn thành', 'Claimed': 'Đã nhận', 'Expired': 'Hết hạn' };
  function questCard(src, st) {
    var r = E.EARN[src]; var pct = Math.max(0, Math.min(100, Math.round((st.cur / (st.max || 1)) * 100)));
    var scope = r.scope === 'once' ? 'Một lần cho mỗi mục' : r.scope === 'daily' ? 'Tối đa ' + (r.cap || 1) + ' lần/ngày' : 'Mỗi tuần một lần';
    return h('div', { class: 'card eco-quest ' + st.status.replace(' ', '').toLowerCase() },
      h('div', { class: 'eco-q-ic' }, App.icon(r.icon || 'flag')),
      h('div', { class: 'eco-q-main' }, h('div', { class: 'row sp' }, h('b', null, r.label), h('span', { class: 'tag ' + (st.status === 'Claimed' || st.status === 'Completed' ? 'ok' : st.status === 'Locked' ? 'bad' : '') }, STATUS_VI[st.status])),
        h('div', { class: 'small muted' }, r.desc), h('div', { class: 'eco-bar', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: { width: pct + '%' } })),
        h('div', { class: 'row sp small' }, h('span', null, st.locked || st.text), h('span', { class: 'eco-reward ' + r.cur }, '+' + r.amount + ' ' + r.cur.toUpperCase())),
        h('div', { class: 'row sp small muted' }, h('span', null, scope), st.status === 'Locked' || st.status === 'Claimed' || st.status === 'Completed' && r.scope !== 'daily' ? null : h('a', { class: 'btn sm', href: r.go }, 'Thực hiện'))));
  }

  // ================================================================ Tổng quan
  App.route('/rewards', gate('#/rewards', function (S, root) {
    return M.history(300).then(function (rows) {
      var L = ledgerIndex(rows), nx = E.nextRank(S.pr), g = h('div', { class: 'eco-grid' });
      var left = h('div', { class: 'card eco-hero' }, ring(S.pr, S.rank.color), h('div', { class: 'col', style: { gap: '6px' } },
        h('div', { class: 'eco-rank', style: { color: S.rank.color } }, S.rank.name), h('div', { class: 'small muted' }, S.mastered + '/' + E.SKILLS.length + ' kỹ năng đã làm chủ · ' + S.attempts + ' bài thi hợp lệ'),
        nx ? h('div', { class: 'small' }, 'Cấp kế tiếp: ', h('b', null, nx.name), ' ở ', nx.min + '%') : h('div', { class: 'small' }, App.icon('trophy'), ' Bạn là Huyền thoại hoàn hảo!'),
        h('div', { class: 'eco-bar' }, h('i', { style: { width: Math.min(100, nx ? (S.pr - E.rankOf(S.pr).min) / (nx.min - E.rankOf(S.pr).min) * 100 : 100) + '%' } })),
        h('div', { class: 'row' }, h('a', { class: 'btn pri', href: '#/rewards/mastery' }, App.icon('target'), 'Làm chủ kỹ năng'), h('a', { class: 'btn', href: '#/rewards/how-to-earn' }, 'Cách kiếm điểm'))));
      var perks = h('div', { class: 'card' }, h('h3', { style: { margin: '0 0 8px' } }, 'Đặc quyền của bạn'), h('ul', { class: 'eco-perks' }, E.RANKS.map(function (r) { var on = S.hiRank >= r.n; return h('li', { class: on ? 'on' : '' }, h('b', { style: { color: r.color } }, r.name, ' ', h('span', { class: 'muted small' }, '(' + r.min + '%)')), h('div', { class: 'small' }, App.icon(on ? 'check' : 'lock'), ' ' + r.perks.join(' · '))); })), h('div', { class: 'small muted' }, 'Cấp bậc đã đạt và vật phẩm đã mua được giữ lâu dài, kể cả khi Perfect Rate thay đổi.'));
      var recent = h('div', { class: 'card' }, h('h3', { style: { margin: '0 0 8px' } }, 'Phần thưởng gần đây'), rows.length ? h('ul', { class: 'eco-list' }, rows.slice(0, 6).map(txRow)) : h('div', { class: 'muted small' }, 'Chưa có giao dịch. Hãy làm một bài thi hợp lệ để nhận PP đầu tiên.'), h('a', { class: 'small', href: '#/rewards/history' }, 'Xem toàn bộ lịch sử ', App.icon('right')));
      var qs = ['daily_learning', 'daily_world', 'daily_building', 'weekly_goal', 'streak7', 'weekly_adventure'].map(function (s) { return questCard(s, questState(s, S, L)); });
      var eqs = Object.keys(S.equipped || {}).map(function (k) { var it = item(S.equipped[k]); return it ? h('span', { class: 'tag' }, (SLOT_LABEL[k] || k) + ': ' + it.name) : null; });
      var equipped = h('div', { class: 'card' }, h('h3', { style: { margin: '0 0 8px' } }, 'Đang sử dụng'), eqs.length ? h('div', { class: 'row' }, eqs) : h('div', { class: 'muted small' }, 'Chưa trang bị gì. Mua ở Cửa hàng rồi trang bị ở Kho đồ.'), h('a', { class: 'small', href: '#/rewards/inventory' }, 'Mở Kho đồ ', App.icon('right')));
      g.appendChild(left); g.appendChild(perks); g.appendChild(recent); g.appendChild(equipped);
      var wrap = h('div'); wrap.appendChild(g); wrap.appendChild(h('h2', null, 'Nhiệm vụ đang thực hiện')); wrap.appendChild(h('div', { class: 'eco-quests' }, qs)); return wrap;
    });
  }, { title: 'Trung tâm thưởng' }), { auth: true });

  function txRow(r) {
    var pp = r.dpp || 0, wm = r.dwm || 0, parts = [];
    if (pp) parts.push((pp > 0 ? '+' : '−') + fmt(Math.abs(pp)) + ' PP'); if (wm) parts.push((wm > 0 ? '+' : '−') + fmt(Math.abs(wm)) + ' WM');
    return h('li', { class: 'eco-tx' }, h('div', null, h('b', null, r.desc || srcLabel(r.src)), h('div', { class: 'small muted' }, dt(r.at) + ' · ' + srcLabel(r.src))), h('span', { class: 'eco-amt ' + ((pp + wm) > 0 ? 'in' : 'out') }, parts.join(' ')));
  }

  // ================================================================ Cách kiếm điểm
  App.route('/rewards/how-to-earn', gate('#/rewards/how-to-earn', function (S, root) {
    return M.history(500).then(function (rows) {
      var L = ledgerIndex(rows), wrap = h('div');
      wrap.appendChild(h('div', { class: 'card eco-explain' },
        h('div', null, h('b', null, 'Perfect Rate (PR)'), h('div', { class: 'small muted' }, 'Mức làm chủ kiến thức: Σ(trọng số × mức làm chủ) / Σ trọng số trên TOÀN BỘ ' + E.SKILLS.length + ' kỹ năng. Chỉ tăng khi qua Mastery Challenge — không thể mua bằng PP hay WM.')),
        h('div', null, h('b', null, 'Perfect Points (PP)'), h('div', { class: 'small muted' }, 'Điểm thưởng từ HỌC TẬP hợp lệ. Dùng mua viền avatar, nền hồ sơ, blueprint, thú cưng… Không mua được lợi thế điểm thi.')),
        h('div', null, h('b', null, 'World Materials (WM)'), h('div', { class: 'small muted' }, 'Tài nguyên từ hoạt động trong MathTutor World. Dùng nâng cấp đảo, kho xây dựng. Ba loại này hoàn toàn độc lập.'))));
      wrap.appendChild(h('div', { class: 'alert' }, 'Bài thi "hợp lệ": ≥ ' + E.VALID.minQuestions + ' câu, làm ≥ ' + Math.round(E.VALID.minDurationSec / 60) + ' phút, trả lời ≥ ' + Math.round(E.VALID.minAnsweredRatio * 100) + '% số câu, không bị đánh dấu gian lận. Mỗi phần thưởng có điều kiện, hạn mức và khóa chống nhận lặp — lặp lại một đề hay một kỹ năng không nhận thêm.'));
      [['pp', 'Kiếm PP (Perfect Points)'], ['wm', 'Kiếm WM (World Materials)']].forEach(function (c) {
        wrap.appendChild(h('h2', null, c[1])); wrap.appendChild(h('div', { class: 'eco-quests' }, Object.keys(E.EARN).filter(function (k) { return E.EARN[k].cur === c[0]; }).map(function (k) { return questCard(k, questState(k, S, L)); })));
      });
      wrap.appendChild(h('div', { class: 'small muted', style: { marginTop: '10px' } }, 'Ngày và tuần tính theo giờ UTC (tuần bắt đầu Thứ Hai 07:00 giờ Việt Nam). Trạng thái "Hết hạn" dành cho nhiệm vụ sự kiện có thời hạn (chưa có sự kiện nào đang mở).'));
      return wrap;
    });
  }, { title: 'Cách kiếm điểm' }), { auth: true });

  // ================================================================ Ví + Lịch sử giao dịch
  function filterRows(rows, f) {
    var now = Date.now(), from = f.range === '7' ? now - 7 * 864e5 : f.range === '30' ? now - 30 * 864e5 : 0;
    return rows.filter(function (r) { if (r.at < from) return false; var net = (r.dpp || 0) + (r.dwm || 0); if (f.type === 'in' && !(net > 0)) return false; if (f.type === 'out' && !(net < 0)) return false; if (f.cur === 'pp' && !r.dpp) return false; if (f.cur === 'wm' && !r.dwm) return false; return true; });
  }
  function ledgerView(S, full) {
    return M.history(500).then(function (rows) {
      var f = { range: 'all', type: 'all', cur: 'all' }, shown = 20, list = h('ul', { class: 'eco-list' }), more = h('button', { class: 'btn', type: 'button' }, 'Xem thêm'), count = h('div', { class: 'small muted' });
      function opt(sel, vals) { return h('select', { onchange: function () { sel(this.value); paint(true); } }, vals.map(function (v) { return h('option', { value: v[0] }, v[1]); })); }
      function paint(reset) { if (reset) shown = 20; var fr = filterRows(rows, f); App.clear(list); fr.slice(0, shown).forEach(function (r) { var li = txRow(r); if (full) li.querySelector('div').appendChild(h('div', { class: 'small muted' }, 'Mã GD: ' + r.id + ' · Trạng thái: Thành công')); list.appendChild(li); }); if (!fr.length) list.appendChild(h('li', { class: 'muted small' }, 'Không có giao dịch phù hợp.')); more.style.display = fr.length > shown ? '' : 'none'; count.textContent = Math.min(shown, fr.length) + '/' + fr.length + ' giao dịch'; }
      more.onclick = function () { shown += 20; paint(); };
      var bar = h('div', { class: 'row eco-filters' }, App.field('Thời gian', opt(function (v) { f.range = v; }, [['all', 'Tất cả'], ['30', '30 ngày'], ['7', '7 ngày']])), App.field('Loại', opt(function (v) { f.type = v; }, [['all', 'Thu + chi'], ['in', 'Cộng điểm'], ['out', 'Tiêu điểm']])), App.field('Tiền tệ', opt(function (v) { f.cur = v; }, [['all', 'PP + WM'], ['pp', 'PP'], ['wm', 'WM']])));
      paint(); var wrap = h('div', { class: 'card' }, bar, list, count, more); return wrap;
    });
  }
  App.route('/rewards/wallet', gate('#/rewards/wallet', function (S) {
    var w = S.wallet, wrap = h('div');
    wrap.appendChild(h('div', { class: 'eco-grid' },
      h('div', { class: 'card eco-bal pp' }, h('div', { class: 'small muted' }, 'Perfect Points'), h('div', { class: 'eco-big' }, fmt(w.pp), ' PP'), h('div', { class: 'small muted' }, 'Tổng đã kiếm: ' + fmt(w.ppTotal || 0) + ' · Mùa này: ' + fmt(w.season === E.seasonId(Date.now()) ? w.ppSeason || 0 : 0))),
      h('div', { class: 'card eco-bal wm' }, h('div', { class: 'small muted' }, 'World Materials'), h('div', { class: 'eco-big' }, fmt(w.wm), ' WM'), h('div', { class: 'small muted' }, 'Dùng để nâng cấp đảo trong MathTutor World'))));
    wrap.appendChild(h('div', { class: 'small muted', style: { margin: '6px 0' } }, 'Số dư chỉ thay đổi qua giao dịch được máy chủ kiểm tra (không sửa trực tiếp từ trình duyệt).'));
    return ledgerView(S, false).then(function (n) { wrap.appendChild(n); return wrap; });
  }, { title: 'Ví' }), { auth: true });

  App.route('/rewards/history', gate('#/rewards/history', function (S) {
    var wrap = h('div'); wrap.appendChild(h('h2', { style: { marginTop: 0 } }, 'Lịch sử giao dịch'));
    return ledgerView(S, true).then(function (n) {
      wrap.appendChild(n);
      var prs = S.events.filter(function (e) { return e.k === 'pr'; }).sort(function (a, b) { return a.at - b.at; });
      wrap.appendChild(h('h2', null, 'Tiến trình Perfect Rate')); wrap.appendChild(prs.length > 1 ? sparkline(prs) : h('div', { class: 'card muted small' }, 'Chưa đủ dữ liệu (ảnh chụp PR được lưu mỗi ngày bạn làm chủ thêm kỹ năng).'));
      wrap.appendChild(h('h2', null, 'Nhật ký học tập'));
      var evs = S.events.filter(function (e) { return e.k === 'exam' || e.k === 'mc'; }).slice(0, 30);
      wrap.appendChild(h('div', { class: 'card' }, evs.length ? h('ul', { class: 'eco-list' }, evs.map(function (e) { var sk = e.skill && E.SKILL_BY_ID[e.skill]; return h('li', { class: 'eco-tx' }, h('div', null, h('b', null, e.k === 'exam' ? 'Bài thi ' + e.score10 + '/10' + (e.valid ? '' : ' (không tính thành tích)') : (e.passed ? 'Làm chủ: ' : 'Mastery: ') + (sk ? sk.name : e.skill)), h('div', { class: 'small muted' }, dt(e.at) + (e.k === 'mc' ? ' · vòng 1: ' + e.r1 + '/5' + (e.r2 >= 0 ? ', vòng 2: ' + e.r2 + '/5' : '') : ''))), h('span', { class: 'tag ' + (e.k === 'mc' && e.passed ? 'ok' : '') }, e.k === 'exam' ? 'Thi' : 'Mastery')); })) : h('div', { class: 'muted small' }, 'Chưa có hoạt động.')));
      return M.seasons().then(function (ss) { wrap.appendChild(h('h2', null, 'Lịch sử mùa giải')); wrap.appendChild(h('div', { class: 'card' }, ss.length ? h('ul', { class: 'eco-list' }, ss.map(function (s) { return h('li', { class: 'eco-tx' }, h('b', null, 'Mùa ' + s.season.slice(1)), h('span', { class: 'eco-amt in' }, fmt(s.pp) + ' PP')); })) : h('div', { class: 'muted small' }, 'Chưa có mùa nào kết thúc. Mỗi mùa kéo dài ' + E.SEASON_DAYS + ' ngày.'))); return wrap; });
    });
  }, { title: 'Lịch sử' }), { auth: true });
  function sparkline(pts) {
    var W = 560, H = 120, ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'eco-spark'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Biểu đồ Perfect Rate theo ngày');
    var xs = pts.map(function (p, i) { return 20 + i * (W - 40) / Math.max(1, pts.length - 1); }), ys = pts.map(function (p) { return H - 16 - (p.pr / 100) * (H - 32); });
    svg.innerHTML = '<polyline fill="none" stroke="var(--accent)" stroke-width="2.5" points="' + xs.map(function (x, i) { return x.toFixed(1) + ',' + ys[i].toFixed(1); }).join(' ') + '"/>' + pts.map(function (p, i) { return '<circle cx="' + xs[i].toFixed(1) + '" cy="' + ys[i].toFixed(1) + '" r="3.5" fill="var(--accent)"><title>' + p.pr + '% — ' + dt(p.at) + '</title></circle>'; }).join('');
    return h('div', { class: 'card' }, svg);
  }

  // ================================================================ Cửa hàng
  App.route('/rewards/shop', gate('#/rewards/shop', function (S, root, p, q) {
    var wrap = h('div'), grp = (q && q.g) || Object.keys(E.GROUP)[0], cat = (q && q.c) || '', owned = S.inventory;
    var groups = h('div', { class: 'eco-tabs sub' }, Object.keys(E.GROUP).map(function (g) { return h('a', { href: '#/rewards/shop?g=' + encodeURIComponent(g), class: g === grp ? 'on' : '' }, g); }));
    var cats = h('div', { class: 'row' }, h('a', { class: 'chip' + (!cat ? ' on' : ''), href: '#/rewards/shop?g=' + encodeURIComponent(grp) }, 'Tất cả'), (E.GROUP[grp] || []).map(function (c) { return h('a', { class: 'chip' + (cat === c ? ' on' : ''), href: '#/rewards/shop?g=' + encodeURIComponent(grp) + '&c=' + c }, E.CAT_LABEL[c]); }));
    var items = E.ITEMS.filter(function (i) { return (E.GROUP[grp] || []).indexOf(i.cat) >= 0 && (!cat || i.cat === cat); });
    var grid = h('div', { class: 'eco-shop' }, items.map(function (it) {
      var c = E.canBuy(it, S.wallet, S.hiRank, owned), has = !!owned[it.id];
      var price = it.grant ? h('span', { class: 'tag' }, 'Độc quyền') : h('span', { class: 'eco-price' }, fmt(it.price.pp) + ' PP' + (it.price.wm ? ' + ' + it.price.wm + ' WM' : ''));
      var btn = has ? h('span', { class: 'tag ok' }, 'Đã sở hữu') : h('button', { class: 'btn pri sm', type: 'button', disabled: c.ok ? null : true, onclick: function () { confirmBuy(it, S); } }, 'Mua');
      return h('div', { class: 'card eco-item' + (has ? ' own' : '') }, UI.preview(it), h('b', null, it.name), h('div', { class: 'small muted' }, it.desc), h('div', { class: 'row sp' }, price, btn),
        !has && !c.ok ? h('div', { class: 'small ' + (it.minRank > S.hiRank ? 'warnt' : 'muted') }, c.reason) : null,
        h('button', { class: 'btn ghost sm', type: 'button', onclick: function () { App.modal(it.name, h('div', { class: 'col', style: { alignItems: 'center' } }, UI.preview(it, true), h('div', { class: 'muted small' }, it.desc), h('div', null, 'Giá: ', h('b', null, it.price.pp + ' PP'), it.minRank > 1 ? ' · Cần cấp ' + E.RANKS[it.minRank - 1].name : '')), [{ label: 'Đóng' }]); } }, App.icon('eye'), 'Xem trước'));
    }));
    wrap.appendChild(h('div', { class: 'small muted', style: { marginBottom: '8px' } }, 'Cửa hàng chỉ bán vật phẩm trang trí và quyền sử dụng trong game — không bán điểm thi hay lợi thế học thuật.'));
    wrap.appendChild(groups); wrap.appendChild(cats); wrap.appendChild(grid); return wrap;
  }, { title: 'Cửa hàng đặc quyền' }), { auth: true });
  function confirmBuy(it, S) {
    var after = S.wallet.pp - it.price.pp;
    App.modal('Xác nhận mua', h('div', { class: 'col', style: { alignItems: 'center' } }, UI.preview(it, true), h('b', null, it.name), h('div', null, 'Giá: ', h('b', null, it.price.pp + ' PP'), it.price.wm ? ' + ' + it.price.wm + ' WM' : ''), h('div', { class: 'small muted' }, 'Số dư sau khi mua: ' + fmt(after) + ' PP')), [{ label: 'Hủy' }, { label: 'Mua ngay', cls: 'pri', onclick: function (close) {
      M.buy(it.id).then(function (r) { close(); if (r.dup) App.toast('Bạn đã sở hữu vật phẩm này.', 'err'); else App.toast('Đã mua ' + it.name + '. Vào Kho đồ để trang bị.', 'ok'); location.hash = '#/rewards/inventory'; }).catch(function (e) { close(); App.toast(e.message, 'err'); });
      return false;
    } }]);
  }

  // ================================================================ Kho đồ + trang bị
  App.route('/rewards/inventory', gate('#/rewards/inventory', function (S, root, p, q) {
    var wrap = h('div'), cat = (q && q.c) || '', ids = Object.keys(S.inventory).filter(function (id) { return item(id); });
    var cats = {}; ids.forEach(function (id) { cats[item(id).cat] = 1; });
    wrap.appendChild(h('div', { class: 'row' }, h('a', { class: 'chip' + (!cat ? ' on' : ''), href: '#/rewards/inventory' }, 'Tất cả (' + ids.length + ')'), Object.keys(cats).map(function (c) { return h('a', { class: 'chip' + (cat === c ? ' on' : ''), href: '#/rewards/inventory?c=' + c }, E.CAT_LABEL[c]); })));
    var list = ids.filter(function (id) { return !cat || item(id).cat === cat; });
    if (!list.length) { wrap.appendChild(App.empty('inbox', 'Kho đồ trống', 'Mua vật phẩm ở Cửa hàng để bắt đầu.', h('a', { class: 'btn pri', href: '#/rewards/shop' }, 'Đến Cửa hàng'))); return wrap; }
    var grid = h('div', { class: 'eco-shop' });
    list.forEach(function (id) {
      var it = item(id), on = it.slot && S.equipped[it.slot] === id, btn = null;
      if (it.slot) btn = h('button', { class: 'btn sm ' + (on ? '' : 'pri'), type: 'button', onclick: function (e) { var b = e.currentTarget; App.btnBusy(b, function () { return M.equip(it.slot, on ? null : id); }).then(function () { App.toast(on ? 'Đã tháo ' + it.name : 'Đã trang bị ' + it.name, 'ok'); App.render(); }).catch(function (er) { App.toast(er.message, 'err'); }); } }, on ? 'Tháo' : 'Trang bị');
      else btn = h('a', { class: 'btn sm', href: '#/world' }, 'Dùng trong World');
      grid.appendChild(h('div', { class: 'card eco-item' + (on ? ' on' : '') }, UI.preview(it), h('b', null, it.name), h('div', { class: 'small muted' }, E.CAT_LABEL[it.cat] + (it.minRank > 1 ? ' · cần cấp ' + E.RANKS[it.minRank - 1].name : '')), h('div', { class: 'row sp' }, on ? h('span', { class: 'tag ok' }, 'Đang dùng') : h('span', { class: 'tag' }, 'Sở hữu'), btn)));
    });
    wrap.appendChild(grid);
    var pub = S.pub || {}; wrap.appendChild(h('label', { class: 'row small', style: { marginTop: '12px' } }, h('input', { type: 'checkbox', checked: pub.hidden ? null : true, onchange: function () { var c = this; M.setHidden(!c.checked).then(function () { App.toast(c.checked ? 'Hồ sơ của bạn hiện trên Rank Arena.' : 'Đã ẩn hồ sơ khỏi Rank Arena.', 'ok'); }).catch(function (e) { App.toast(e.message, 'err'); }); } }), 'Hiện hồ sơ và thành tích của tôi trên Rank Arena (chỉ gồm tên, lớp, trường, PR, PP, đồ trang bị — không có câu sai hay lịch sử học).'));
    return wrap;
  }, { title: 'Kho đồ' }), { auth: true });

  // ================================================================ Mastery Challenge
  var STATE_VI = { mastered: 'Đã làm chủ', r1: 'Qua vòng 1', none: 'Chưa làm chủ' };
  App.route('/rewards/mastery', gate('#/rewards/mastery', function (S, root) {
    return M.weakList().then(function (weak) {
      var wrap = h('div');
      wrap.appendChild(h('div', { class: 'card' }, h('b', null, 'Mastery Challenge'), h('div', { class: 'small muted' }, 'Mỗi kỹ năng có 2 vòng, mỗi vòng 5 câu MỚI (sinh ngẫu nhiên, đáp án được tính bằng máy — không lặp câu cũ). Đạt 5/5 cả hai vòng mới được xác nhận làm chủ. Thất bại thì chỉ luyện lại kỹ năng đó. Làm chủ rồi sẽ được giữ vĩnh viễn.')));
      if (weak.length) { wrap.appendChild(h('h2', null, 'Kỹ năng cần khắc phục (từ các bài thi gần đây)')); wrap.appendChild(h('div', { class: 'eco-skills' }, weak.slice(0, 8).map(function (w) { return skillCard(S, E.SKILL_BY_ID[w.skill], w.times + ' lần sai'); }))); }
      [9, 10, 11, 12].forEach(function (g) {
        var ss = E.SKILLS.filter(function (s) { return s.grade === g; }); wrap.appendChild(h('h2', null, 'Lớp ' + g + ' (' + ss.filter(function (s) { return E.masteryOf(S.mastery[s.id]) >= 1; }).length + '/' + ss.length + ')'));
        wrap.appendChild(h('div', { class: 'eco-skills' }, ss.map(function (s) { return skillCard(S, s); })));
      });
      return wrap;
    });
  }, { title: 'Làm chủ kỹ năng' }), { auth: true });
  function skillCard(S, s, extra) {
    var st = (S.mastery[s.id] && S.mastery[s.id].state) || 'none';
    return h('div', { class: 'card eco-skill ' + st }, h('div', { class: 'row sp' }, h('b', null, s.name), h('span', { class: 'tag ' + (st === 'mastered' ? 'ok' : st === 'r1' ? 'warn' : '') }, STATE_VI[st])), h('div', { class: 'small muted' }, s.lessonName + (extra ? ' · ' + extra : '')),
      st === 'mastered' ? h('div', { class: 'small' }, App.icon('check'), ' Đã xác nhận') : h('a', { class: 'btn sm pri', href: '#/rewards/mastery/' + E.skillKey(s.id) }, st === 'r1' ? 'Thử lại vòng 2' : 'Bắt đầu thử thách'));
  }
  App.route('/rewards/mastery/:key', gate('#/rewards/mastery', function (S, root, p) {
    var skill = E.SKILL_BY_ID[E.skillFromKey(p.key)]; if (!skill) return App.empty('alert', 'Không tìm thấy kỹ năng', '', h('a', { class: 'btn', href: '#/rewards/mastery' }, 'Quay lại'));
    if (E.masteryOf(S.mastery[skill.id]) >= 1) return App.empty('check', 'Bạn đã làm chủ kỹ năng này', skill.name, h('a', { class: 'btn pri', href: '#/rewards/mastery' }, 'Chọn kỹ năng khác'));
    var area = h('div'), used = {}, res = { r1: 0, r2: null };
    // Không lặp câu cũ: nhớ các đề bài đã ra cho kỹ năng này (theo tài khoản, trên thiết bị) và loại khi sinh câu mới.
    var seenKey = 'mt_mc_seen_' + (App.state.user && App.state.user.uid) + '_' + skill.id, seen = {};
    try { (JSON.parse(localStorage.getItem(seenKey) || '[]')).forEach(function (x) { seen[x] = 1; }); } catch (_) {}
    function remember(stem) { seen[hashStem(stem)] = 1; try { localStorage.setItem(seenKey, JSON.stringify(Object.keys(seen).slice(-300))); } catch (_) {} }
    function hashStem(s) { var x = 5381; s = String(s); for (var i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return (x >>> 0).toString(36); }
    var LV = [1, 2, 2, 3, 3];
    function pickLevel(i) { var want = LV[i], lv = skill.levels.slice().sort(function (a, b) { return Math.abs(a - want) - Math.abs(b - want); })[0]; return lv; }
    function fetchQ(i, tries) {
      var type = skill.types[i % skill.types.length];
      return App.get('/api/practice/next?lesson=' + skill.lesson + '&problemType=' + encodeURIComponent(skill.pt) + '&level=' + pickLevel(i) + '&type=' + type).then(function (q) { if ((used[q.stem] || seen[hashStem(q.stem)]) && (tries || 0) < 12) return fetchQ(i, (tries || 0) + 1); used[q.stem] = 1; remember(q.stem); return q; });
    }
    function round(n) {
      var right = 0, i = 0;
      area.className = 'pg-in'; App.clear(area);
      function ask() {
        App.clear(area).appendChild(App.loading(1));
        fetchQ(i + (n - 1) * 5).then(function (qs) {
          App.clear(area); var chk = h('button', { class: 'btn pri lg block', type: 'button', onclick: check }, App.icon('check'), 'Kiểm tra đáp án');
          var blk = App.questionBlock({ question: qs, saved: null }, { hints: false });
          area.appendChild(h('div', { class: 'eco-mc-head' }, h('b', null, 'Vòng ' + n + '/2'), h('span', { class: 'tag' }, 'Câu ' + (i + 1) + '/5'), h('span', { class: 'tag ok' }, 'Đúng: ' + right)));
          function check() {
            var a = blk.getAnswer(); if (!a) { App.toast('Hãy chọn/nhập đáp án trước.', 'err'); return; }
            App.btnBusy(chk, function () { return App.post('/api/practice/answer', { questionId: qs.id, answer: a }); }).then(function (r) {
              if (r.correct) right++; App.clear(area);
              area.appendChild(h('div', { class: 'alert ' + (r.correct ? 'good' : 'bad') }, r.correct ? 'Chính xác!' : 'Chưa đúng — hãy xem lời giải.'));
              var rb = App.questionBlock({ question: qs, saved: { answer: a } }, { readOnly: true, result: { answer: a, correct: r.correct, score: null, reveal: r.reveal } }); area.appendChild(rb.el); var d = rb.el.querySelector('details'); if (d) d.open = !r.correct;
              area.appendChild(h('button', { class: 'btn pri lg block', type: 'button', onclick: function () { i++; if (i < 5) ask(); else endRound(); } }, i < 4 ? 'Câu tiếp theo' : 'Xem kết quả vòng ' + n, App.icon('right')));
            }).catch(function (e) { App.toast(e.message, 'err'); });
          }
          area.appendChild(blk.el); area.appendChild(chk);
        }).catch(function (e) { App.clear(area).appendChild(App.errorBox(e, ask)); });
      }
      function endRound() {
        if (n === 1) { res.r1 = right; if (right >= E.MC.need) { App.clear(area).appendChild(h('div', { class: 'card col', style: { alignItems: 'center', textAlign: 'center' } }, h('h2', { style: { margin: 0 } }, 'Vòng 1: ' + right + '/5 câu đúng'), h('div', null, 'Xuất sắc! Sang vòng 2 với 5 câu mới khác.'), h('button', { class: 'btn pri lg', type: 'button', onclick: function () { round(2); } }, 'Bắt đầu vòng 2'))); return; } finish(); }
        else { res.r2 = right; finish(); }
      }
      function finish() {
        App.clear(area).appendChild(App.loading(1));
        M.saveChallenge(skill.id, res.r1, res.r2).then(function (r) {
          App.clear(area); var win = r.state === 'mastered';
          area.appendChild(h('div', { class: 'card col eco-mc-end ' + (win ? 'win' : '') }, h('h2', { style: { margin: 0 } }, win ? 'Đã làm chủ: ' + skill.name : r.state === 'r1' ? 'Qua vòng 1 — chưa qua vòng 2' : 'Chưa đạt lần này'),
            h('div', null, 'Vòng 1: ' + res.r1 + '/5' + (res.r2 !== null ? ' · Vòng 2: ' + res.r2 + '/5' : '')), h('div', null, 'Perfect Rate: ', h('b', null, r.pr.toFixed(1) + '%'), ' · ', h('b', { style: { color: r.rank.color } }, r.rank.name)),
            win ? h('div', { class: 'small' }, 'Phần thưởng PP đã được ghi vào ví (nếu đây là lần đầu làm chủ kỹ năng này).') : h('div', { class: 'small muted' }, 'Hãy ôn lại bài rồi thử lại — các câu sẽ khác hoàn toàn.'),
            h('div', { class: 'row' }, win ? null : h('a', { class: 'btn', href: '#/lesson/' + skill.lesson }, 'Ôn lại bài học'), h('a', { class: 'btn pri', href: win ? '#/rewards/mastery' : '#/rewards/mastery/' + p.key }, win ? 'Kỹ năng khác' : 'Thử lại'), h('a', { class: 'btn', href: '#/rewards' }, 'Rewards Center'))));
        }).catch(function (e) { App.clear(area).appendChild(App.errorBox(e, finish)); });
      }
      ask();
    }
    var wrap = h('div'); wrap.appendChild(h('div', { class: 'crumbs' }, h('a', { href: '#/rewards/mastery' }, 'Mastery Challenge'), ' › ', skill.name));
    wrap.appendChild(h('div', { class: 'card' }, h('b', null, skill.name), h('div', { class: 'small muted' }, skill.lessonName + ' · 2 vòng × 5 câu mới · cần 5/5 mỗi vòng'), h('button', { class: 'btn pri lg', type: 'button', style: { marginTop: '10px' }, onclick: function () { round(1); } }, 'Bắt đầu vòng 1')));
    wrap.appendChild(area); return wrap;
  }, { title: 'Mastery Challenge', noShell: false }), { auth: true });

  // ================================================================ Kết quả bài thi → khắc phục + thưởng
  /** Thẻ ở trang kết quả: ghi nhận bài thi (idempotent), liệt kê kỹ năng yếu và nút khắc phục. r = kết quả của /api/attempts/:id/result. */
  UI.resultCard = function (r) {
    var box = h('div', { class: 'card eco-result' }, h('div', { class: 'small muted' }, 'Đang ghi nhận thành tích…'));
    try {
      if (!App.state.user || !(window.MTCloud && MTCloud.firebaseReady())) { return null; }
      var a = r.attempt, rows = r.rows || [], max = Number(a.maxScore) || 0, sc = Number(a.score) || 0, u = App.state.user;
      var res = { attemptKey: u.uid + '_' + a.examId + '_' + a.id + '_' + (a.startedAt || 0), score10: max ? sc / max * 10 : 0, questions: rows.length, answered: rows.filter(function (x) { return x.answer !== null && x.answer !== undefined; }).length,
        durationSec: a.submittedAt && a.startedAt ? Math.max(0, Math.round((a.submittedAt - a.startedAt) / 1000)) : 0, flagged: !!(a.cheatFlagged), pending: Number(r.pendingSelfGrade) || 0,
        rows: rows.map(function (x) { return { skill: x.lesson && x.question && x.question.problemType ? E.skillId(x.lesson.code, x.question.problemType) : null, correct: x.correct }; }) };
      if (res.pending > 0) { box.firstChild.textContent = 'Điểm còn chờ chấm tự luận — thành tích sẽ được ghi nhận khi bạn mở lại trang kết quả sau khi có điểm đầy đủ.'; return box; }
      M.recordExam(res).then(function (o) {
        App.clear(box); box.appendChild(h('b', null, 'Thành tích & khắc phục'));
        box.appendChild(h('div', { class: 'small ' + (o.valid ? '' : 'muted') }, o.valid ? 'Bài thi hợp lệ — đã tính vào thành tích.' : 'Bài thi này chưa đủ điều kiện hợp lệ (≥ ' + E.VALID.minQuestions + ' câu, ≥ ' + Math.round(E.VALID.minDurationSec / 60) + ' phút, trả lời ≥ 50%) nên không nhận thưởng.'));
        if (o.awarded && o.awarded.length) box.appendChild(h('div', { class: 'row' }, o.awarded.map(function (x) { return h('span', { class: 'tag ok' }, '+' + x.amount + ' ' + x.cur.toUpperCase() + ' · ' + srcLabel(x.id.split(':')[0])); })));
        if (o.repeat) box.appendChild(h('div', { class: 'small muted' }, 'Bài thi này đã được ghi nhận trước đó.'));
        if (o.weak.length) { box.appendChild(h('div', { style: { marginTop: '8px' } }, h('b', null, 'Kỹ năng cần khắc phục:'))); box.appendChild(h('ul', { class: 'eco-list' }, o.weak.slice(0, 6).map(function (w) { var s = E.SKILL_BY_ID[w.skill]; return h('li', { class: 'eco-tx' }, h('div', null, h('b', null, s.name), h('div', { class: 'small muted' }, w.wrong + '/' + w.n + ' câu sai · ' + s.lessonName)), h('a', { class: 'btn sm pri', href: '#/rewards/mastery/' + E.skillKey(w.skill) }, 'Khắc phục')); }))); }
        else if (o.valid) box.appendChild(h('div', { class: 'small' }, 'Không có kỹ năng nào cần khắc phục thêm.'));
      }).catch(function (e) { App.clear(box); box.appendChild(h('div', { class: 'small muted' }, 'Chưa ghi nhận được thành tích: ' + (e && e.message || 'lỗi'))); });
    } catch (e) { return null; }
    return box;
  };

  // ================================================================ Rank Arena
  var BK = [['pr', 'Perfect Rate'], ['pp', 'Perfect Points'], ['attempts', 'Lượt thi'], ['records', 'Kỷ lục điểm']], SC = [['all', 'Toàn hệ thống'], ['school', 'Trường của tôi'], ['class', 'Lớp của tôi'], ['friends', 'Bạn bè']];
  App.route('/arena', gate('#/arena', function (S, root, p, q) {
    var kind = (q && q.b) || 'pr', scope = (q && q.s) || 'all', wrap = h('div');
    wrap.appendChild(h('div', { class: 'eco-tabs sub' }, BK.map(function (b) { return h('a', { href: '#/arena?b=' + b[0] + '&s=' + scope, class: b[0] === kind ? 'on' : '' }, b[1]); })));
    wrap.appendChild(h('div', { class: 'row' }, SC.map(function (s) { return h('a', { class: 'chip' + (s[0] === scope ? ' on' : ''), href: '#/arena?b=' + kind + '&s=' + s[0] }, s[1]); })));
    var left = Math.ceil(E.SEASON_DAYS - ((Date.now() / 864e5) % E.SEASON_DAYS));
    var rules = { pr: 'Yêu cầu tối thiểu: ≥ 1 kỹ năng đã kiểm chứng và ≥ 1 bài thi hợp lệ.', pp: 'Xếp theo PP KIẾM ĐƯỢC trong mùa này (không phải số dư). Mùa kết thúc sau ' + left + ' ngày.', attempts: 'Số lượt thi hợp lệ.', records: 'Điểm thi hợp lệ cao nhất (thang 10).' };
    wrap.appendChild(h('div', { class: 'small muted', style: { margin: '6px 0' } }, rules[kind] + ' Bằng điểm: người có PR cao hơn đứng trước, rồi theo tên A→Z; cùng giá trị thì cùng hạng.'));
    var box = h('div'); wrap.appendChild(box); box.appendChild(App.loading(3));
    M.board(kind, scope).then(function (b) {
      App.clear(box);
      if (!b.rows.length) { box.appendChild(App.empty('trend', 'Chưa có ai trong bảng này', scope === 'friends' ? 'Hãy kết bạn (nút ngôi sao) từ bảng "Toàn hệ thống" để theo dõi bạn bè.' : 'Hãy là người đầu tiên: làm bài thi hợp lệ và làm chủ một kỹ năng.', h('a', { class: 'btn pri', href: '#/rewards/mastery' }, 'Làm chủ kỹ năng'))); return; }
      var top = b.rows.slice(0, 3), pod = h('div', { class: 'eco-podium' }, top.map(function (x) { return h('a', { class: 'eco-pod p' + x._pos, href: '#/u/' + x.uid }, h('div', { class: 'eco-medal' }, ['🥇', '🥈', '🥉'][x._pos - 1] || '#' + x._pos), rowAva(x, 54), h('b', null, UI.nameEl(x.name, x.equipped, { noTitle: true })), h('div', { class: 'small muted' }, b.fmt(x[b.field] || 0))); }));
      box.appendChild(pod);
      var list = h('ol', { class: 'eco-board', start: 1 }), me = App.state.user.uid;
      b.rows.slice(0, 100).forEach(function (x) { var isMe = x.uid === me; list.appendChild(h('li', { class: 'eco-brow' + (isMe ? ' me' : '') }, h('span', { class: 'eco-pos' }, x._pos), h('a', { class: 'eco-who', href: '#/u/' + x.uid }, rowAva(x, 36), h('span', null, UI.nameEl(x.name, x.equipped), h('div', { class: 'small muted' }, [x.className, x.school, E.RANKS[(x.rank || 1) - 1].name].filter(Boolean).join(' · ')))), h('b', { class: 'eco-val' }, b.fmt(x[b.field] || 0)), isMe ? h('span', { class: 'tag ok' }, 'Bạn') : h('button', { class: 'btn ghost sm', type: 'button', title: 'Thêm vào bạn bè', 'aria-label': 'Kết bạn với ' + x.name, onclick: function (e) { var el = e.currentTarget; M.addFriend(x.uid).then(function () { App.clear(el).appendChild(App.icon('check')); el.disabled = true; App.toast('Đã thêm ' + x.name + ' vào bạn bè.', 'ok'); }).catch(function (er) { App.toast(er.message, 'err'); }); } }, App.icon('star')))); });
      box.appendChild(h('div', { class: 'card' }, list));
      if (b.me && b.me._pos > 100) box.appendChild(h('div', { class: 'card eco-brow me' }, h('span', { class: 'eco-pos' }, b.me._pos), h('b', null, 'Bạn'), h('b', { class: 'eco-val' }, b.fmt(b.me[b.field] || 0))));
      else if (!b.me) box.appendChild(h('div', { class: 'alert' }, (S.pub && S.pub.hidden) ? 'Bạn đang ẩn hồ sơ khỏi Rank Arena (đổi ở Kho đồ).' : 'Bạn chưa có trong bảng này. ' + rules[kind]));
    }).catch(function (e) { App.clear(box).appendChild(App.errorBox(e, function () { location.reload(); })); });
    return wrap;
  }, { title: 'Rank Arena' }), { auth: true });
  function rowAva(x, size) { var a = h('span', { class: 'avatar', style: { width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.4) + 'px' } }, String(x.name || '?').trim().charAt(0).toUpperCase()); return UI.framed(a, x.equipped && x.equipped.frame, size); }

  // Hiện đồ trang bị + thành tích học ở trang cá nhân người khác (#/u/:id): được gọi từ mt-social.js
  UI.profileCard = function (uid) {
    if (!(window.MTCloud && MTCloud.firebaseReady())) return Promise.resolve(null);
    return M.api().then(function (A) { return A.F.getDoc(A.F.doc(A.db, 'ecoPublic', uid)); }).then(function (d) {
      if (!d.exists() || d.data().hidden) return null; var x = d.data(), bg = x.equipped && x.equipped.background && item(x.equipped.background), th = x.equipped && x.equipped.theme && item(x.equipped.theme);
      var card = h('div', { class: 'card eco-pcard', style: bg ? { background: bg.data.bg, color: '#0f172a' } : {} },
        h('div', { class: 'row sp' }, h('div', null, UI.nameEl(x.name, x.equipped), h('div', { class: 'small' }, E.RANKS[(x.rank || 1) - 1].name + ' · PR ' + (x.pr || 0).toFixed(1) + '%')), h('a', { class: 'btn sm', href: '#/arena' }, App.icon('trend'), 'Rank Arena')),
        h('div', { class: 'row small' }, h('span', { class: 'tag' }, (x.mastered || 0) + '/' + E.SKILLS.length + ' kỹ năng'), h('span', { class: 'tag' }, (x.attempts || 0) + ' bài thi hợp lệ'), x.best10 ? h('span', { class: 'tag' }, 'Kỷ lục ' + x.best10 + '/10') : null));
      if (th) card.style.borderColor = th.data.accent; return card;
    }).catch(function () { return null; });
  };
})();
