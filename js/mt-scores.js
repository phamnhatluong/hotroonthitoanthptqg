/*
 * MTScores — gửi điểm + tên sau mỗi bài thi lên Firestore (bộ sưu tập "examScores") và tab "Điểm người dùng" cho quản trị.
 *  • Mỗi lần xem trang kết quả, điểm được ghi (idempotent: cùng một lượt làm bài luôn là cùng một tài liệu, nên khi AI chấm xong
 *    tự luận và điểm đổi thì tài liệu được cập nhật, không bị trùng).
 *  • Quản trị xem ở Quản trị → "Điểm người dùng": lọc, xếp hạng, xuất CSV.
 *  LƯU Ý: điểm được tính trong trình duyệt của học sinh nên về nguyên tắc có thể bị người rành kỹ thuật làm giả; Firestore Rules chỉ
 *  chặn được dữ liệu sai dạng/vượt thang. Muốn chống gian lận hoàn toàn cần máy chủ chấm bài (xem README-ND.md).
 */
(function () {
  'use strict';
  var h = App.h;
  var sent = {};

  function docFor(r, ig) {
    var u = App.state.user, a = r.attempt, rows = r.rows || [], pf = u.profile || {}; ig = ig || { warnings: 0, camera: 0, copy: 0, byType: {} };
    var full = rows.filter(function (x) { return x.points && typeof x.score === 'number' && x.score >= x.points - 1e-9; }).length;
    var max = Number(a.maxScore) || 0, sc = Number(a.score) || 0;
    var id = u.uid + '_' + a.examId + '_' + a.id + '_' + (a.startedAt || 0);
    return { id: id, data: {
      uid: u.uid, name: String(u.name || '').slice(0, 80), email: String(u.email || '').slice(0, 120),
      examId: a.examId, examName: String((r.exam && r.exam.name) || 'Đề thi').slice(0, 160), attemptId: a.id,
      score: Math.round(sc * 100) / 100, maxScore: Math.round(max * 100) / 100, score10: Math.round((max ? sc / max * 10 : 0) * 100) / 100,
      percent: max ? Math.round(sc / max * 1000) / 10 : 0, questions: rows.length, fullMark: full, mode: String(a.mode || ''),
      startedAt: a.startedAt || 0, submittedAt: a.submittedAt || Date.now(), durationSec: a.submittedAt && a.startedAt ? Math.max(0, Math.round((a.submittedAt - a.startedAt) / 1000)) : 0,
      pendingEssays: Number(r.pendingSelfGrade) || 0,
      className: String(pf.className || '').slice(0, 40), school: String(pf.school || '').slice(0, 100),
      cheatWarnings: ig.warnings || 0, cheatCamera: ig.camera || 0, cheatCopy: ig.copy || 0, cheatDetail: ig.byType || {},
    } };
  }

  /** Gửi điểm; trả về Promise<'ok'|'skip'>. */
  function push(r) {
    if (!r || !r.attempt || r.attempt.status === 'in_progress') return Promise.resolve('skip');
    if (!(window.MTCloud && MTCloud.firebaseReady()) || !App.state.user || !App.state.user.uid) return Promise.reject(new Error('Chưa đăng nhập Firebase nên chưa gửi điểm.'));
    return App.get('/api/nd/integrity?attemptId=' + r.attempt.id).catch(function () { return null; }).then(function (ig) {
      var d = docFor(r, ig), sig = JSON.stringify([d.data.score, d.data.pendingEssays, d.data.name, d.data.className, d.data.school, d.data.cheatWarnings, d.data.cheatCamera]);
      if (sent[d.id] === sig) return 'ok';
      return MTCloud.saveScore(d.id, d.data).then(function () { sent[d.id] = sig; return 'ok'; });
    });
  }

  /** Dòng trạng thái đặt ở trang kết quả. */
  function note(r) {
    var el = h('div', { class: 'small muted', role: 'status', 'aria-live': 'polite', style: { margin: '6px 0' } }, 'Đang gửi điểm về hệ thống…');
    var run = function () {
      el.className = 'small muted'; el.textContent = 'Đang gửi điểm về hệ thống…';
      push(r).then(function (x) { if (x === 'ok') { el.className = 'small'; el.textContent = '✔ Điểm và tên của bạn đã được gửi về hệ thống' + (r.pendingSelfGrade ? ' (câu tự luận chưa chấm sẽ được cập nhật khi có điểm).' : '.'); } else el.textContent = ''; })
        .catch(function (e) { el.className = 'small'; el.style.color = 'var(--bad)'; el.textContent = ''; el.appendChild(document.createTextNode('Chưa gửi được điểm: ' + e.message + ' ')); el.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: run }, 'Gửi lại')); });
    };
    run(); return el;
  }

  // ---------------- tab quản trị ----------------
  function csvCell(v) { v = String(v == null ? '' : v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function adminTab() {
    return MTCloud.init().then(function () { return MTCloud.listScores(2000); }).then(function (rows) {
      var root = h('div', { class: 'col', style: { gap: '12px' } }), body = h('div', { class: 'col', style: { gap: '12px' } });
      var q = h('input', { type: 'search', placeholder: 'Tìm theo tên hoặc email…', 'aria-label': 'Tìm người dùng' }), ex = h('select', { 'aria-label': 'Lọc theo đề' }, h('option', { value: '' }, 'Tất cả đề'));
      var names = rows.map(function (x) { return x.examName; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(); names.forEach(function (n) { ex.appendChild(h('option', { value: n }, n)); });
      var tbody = h('tbody'), stat = h('div', { class: 'grid g4' }), rank = h('div');
      var cur = rows;
      function fmtDate(ms) { return ms ? new Date(ms).toLocaleString('vi-VN') : ''; }
      function draw() {
        var kw = q.value.trim().toLowerCase();
        cur = rows.filter(function (x) { return (!ex.value || x.examName === ex.value) && (!kw || (String(x.name).toLowerCase() + ' ' + String(x.email).toLowerCase()).indexOf(kw) >= 0); });
        var people = {}; cur.forEach(function (x) { var p = people[x.uid] || (people[x.uid] = { uid: x.uid, name: x.name, email: x.email, n: 0, best: 0, sum: 0 }); p.n++; p.sum += x.score10; p.best = Math.max(p.best, x.score10); });
        var plist = Object.keys(people).map(function (k) { return people[k]; }), avg = cur.length ? cur.reduce(function (s, x) { return s + x.score10; }, 0) / cur.length : 0;
        App.clear(stat); [['Lượt làm bài', cur.length], ['Số người', plist.length], ['Điểm TB (thang 10)', avg.toFixed(2).replace('.', ',')], ['Cao nhất', cur.length ? Math.max.apply(null, cur.map(function (x) { return x.score10; })).toString().replace('.', ',') : '–']].forEach(function (x) { stat.appendChild(h('div', { class: 'card' }, h('div', { class: 'muted small' }, x[0]), h('div', { class: 'stat' }, String(x[1])))); });
        App.clear(tbody); cur.slice(0, 500).forEach(function (x) {
          var del = h('button', { class: 'btn sm', type: 'button', 'aria-label': 'Xóa bản ghi', onclick: function () { App.modal('Xóa bản ghi điểm?', h('p', null, x.name + ' – ' + x.examName + ' (' + x.score10 + '/10). Thao tác này không hoàn tác.'), [{ label: 'Hủy' }, { label: 'Xóa', cls: 'pri', onclick: function (c) { c(); MTCloud.deleteScore(x.id).then(function () { rows = rows.filter(function (y) { return y.id !== x.id; }); draw(); App.toast('Đã xóa', 'ok'); }).catch(function (e) { App.toast(e.message, 'err'); }); } }]); } }, 'Xóa');
          tbody.appendChild(h('tr', null, h('td', null, h('b', null, x.name || '(chưa đặt tên)'), h('div', { class: 'small muted' }, x.email), h('div', { class: 'small muted' }, [x.className ? 'Lớp ' + x.className : '', x.school || ''].filter(Boolean).join(' · '))), h('td', null, x.examName), h('td', { style: { whiteSpace: 'nowrap' } }, h('b', null, String(x.score10).replace('.', ',')), ' / 10', h('div', { class: 'small muted' }, String(x.score).replace('.', ',') + '/' + x.maxScore + ' đ' + (x.pendingEssays ? ' · còn ' + x.pendingEssays + ' câu chưa chấm' : ''))), h('td', null, x.fullMark + '/' + x.questions), h('td', null, MTScores.cheatBadge(x)), h('td', null, Math.floor(x.durationSec / 60) + ' phút'), h('td', { class: 'small' }, fmtDate(x.submittedAt)), h('td', null, del)));
        });
        if (!cur.length) tbody.appendChild(h('tr', null, h('td', { colspan: 8, class: 'muted' }, 'Chưa có bản ghi nào.')));
        App.clear(rank); plist.sort(function (a, b) { return b.best - a.best || b.sum / b.n - a.sum / a.n; });
        rank.appendChild(h('h3', { style: { margin: '6px 0' } }, 'Xếp hạng theo điểm cao nhất'));
        rank.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['#', 'Học sinh', 'Số lượt', 'Điểm cao nhất', 'Điểm TB'].map(function (t) { return h('th', null, t); }))), h('tbody', null, plist.slice(0, 50).map(function (p, i) { return h('tr', null, h('td', null, i + 1), h('td', null, h('b', null, p.name), h('div', { class: 'small muted' }, p.email)), h('td', null, p.n), h('td', null, String(p.best).replace('.', ',')), h('td', null, (p.sum / p.n).toFixed(2).replace('.', ','))); })))));
      }
      q.addEventListener('input', draw); ex.addEventListener('change', draw);
      var csv = h('button', { class: 'btn', type: 'button', onclick: function () {
        var head = ['Tên', 'Email', 'Lớp', 'Trường', 'Đề', 'Điểm (thang 10)', 'Điểm', 'Điểm tối đa', 'Số câu', 'Câu đạt điểm tối đa', 'Chế độ', 'Cảnh báo vi phạm', 'Dấu hiệu camera', 'Thời gian (phút)', 'Nộp lúc'];
        var lines = [head.join(',')].concat(cur.map(function (x) { return [x.name, x.email, x.className, x.school, x.examName, x.score10, x.score, x.maxScore, x.questions, x.fullMark, x.mode, x.cheatWarnings || 0, x.cheatCamera || 0, Math.round(x.durationSec / 60), new Date(x.submittedAt).toISOString()].map(csvCell).join(','); }));
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })); a.download = 'diem-thi.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      } }, 'Tải CSV');
      var refresh = h('button', { class: 'btn', type: 'button', onclick: function () { App.go('#/admin/scores'); App.render(); } }, 'Làm mới');
      root.appendChild(h('p', { class: 'muted', style: { margin: 0 } }, 'Điểm được học sinh gửi về Firestore sau mỗi bài thi (tối đa 2000 lượt gần nhất).'));
      root.appendChild(stat); root.appendChild(h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } }, q, ex, csv, refresh));
      body.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['Học sinh', 'Đề', 'Điểm', 'Câu đạt tối đa', 'Vi phạm', 'Thời gian', 'Nộp lúc', ''].map(function (t) { return h('th', null, t); }))), tbody)));
      body.appendChild(rank); root.appendChild(body); draw();
      return root;
    }).catch(function (e) { return h('div', { class: 'alert bad', role: 'alert' }, 'Không đọc được điểm: ' + e.message); });
  }
  App.extAdmin = (App.extAdmin || []).filter(function (x) { return x[0] !== 'scores'; }).concat([['scores', 'Điểm người dùng', adminTab]]);
  var LBL = { fullscreen_exit: 'Thoát toàn màn hình', tab_hidden: 'Rời tab / đổi cửa sổ', reload: 'Tải lại trang', copy_attempt: 'Cố sao chép', pose_glance: 'Liếc sang bên (camera)', pose_bow: 'Cúi thấp (camera)', pose_turn_back: 'Quay ra sau (camera)' };
  function cheatText(x) { var d = x.cheatDetail || {}; return Object.keys(d).map(function (k) { return (LBL[k] || k) + ' ×' + d[k]; }).join('; '); }
  function cheatBadge(x) {
    var w = x.cheatWarnings || 0, c = x.cheatCamera || 0, k = x.cheatCopy || 0;
    if (!w && !c && !k) return h('span', { class: 'small muted' }, 'Không có');
    var tip = cheatText(x);
    return h('span', { title: tip }, h('span', { class: 'tag ' + (w > 3 ? 'bad' : w ? 'warn' : '') , style: { marginRight: '4px' } }, w + ' cảnh báo'), c ? h('span', { class: 'tag', style: { marginRight: '4px' } }, c + ' camera') : null, k ? h('span', { class: 'tag' }, k + ' sao chép') : null, h('div', { class: 'small muted' }, tip));
  }
  window.MTScores = { push: push, note: note, cheatBadge: cheatBadge, cheatText: cheatText, label: LBL };
})();
