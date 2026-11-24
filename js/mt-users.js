/*
 * Tab quản trị "Học sinh": danh sách người dùng (tên, email, lớp, trường), số lần thi, điểm, và số lần vi phạm.
 * Dữ liệu lấy từ Firestore: userProfiles (hồ sơ) + examScores (mỗi lượt thi). Bấm vào một dòng để xem từng lần thi.
 * "Vi phạm" = số cảnh báo giám sát trong lúc thi (thoát toàn màn hình, rời tab, tải lại trang) và dấu hiệu từ camera; đây là DẤU HIỆU
 * để giáo viên xem lại, không phải kết luận gian lận.
 */
(function () {
  'use strict';
  var h = App.h;
  var csv = function (v) { v = String(v == null ? '' : v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  var fmt = function (ms) { return ms ? new Date(ms).toLocaleString('vi-VN') : '–'; };
  var num = function (v) { return String(v).replace('.', ','); };

  function tab() {
    return MTCloud.init().then(function () { return Promise.all([MTCloud.listProfiles(3000).catch(function (e) { return { err: e }; }), MTCloud.listScores(5000).catch(function (e) { return { err: e }; })]); }).then(function (res) {
      var profs = res[0], scores = res[1];
      if (profs && profs.err && scores && scores.err) throw profs.err;
      var perr = profs && profs.err ? profs.err.message : null, serr = scores && scores.err ? scores.err.message : null;
      profs = Array.isArray(profs) ? profs : []; scores = Array.isArray(scores) ? scores : [];
      var users = {};
      profs.forEach(function (p) { users[p.uid || p.id] = { uid: p.uid || p.id, name: p.name, email: p.email, className: p.className, school: p.school, createdAt: p.createdAt, lastLoginAt: p.lastLoginAt, attempts: [] }; });
      scores.forEach(function (x) { var u = users[x.uid] || (users[x.uid] = { uid: x.uid, name: x.name, email: x.email, className: x.className, school: x.school, attempts: [] }); if (!u.className && x.className) u.className = x.className; if (!u.school && x.school) u.school = x.school; u.attempts.push(x); });
      // Gộp các cách gõ khác nhau của cùng một lớp/trường (mt-norm.js) để lọc và thống kê đúng
      if (window.MTNorm) {
        var rawSchools = []; Object.keys(users).forEach(function (k) { var u = users[k]; if (u.school) rawSchools.push(u.school); u.attempts.forEach(function (x) { if (x.school) rawSchools.push(x.school); }); });
        var sidx = MTNorm.index(rawSchools);
        Object.keys(users).forEach(function (k) { var u = users[k]; u.school = u.school ? sidx.canon(u.school) : u.school; u.className = u.className ? MTNorm.cls(u.className) : u.className; u.attempts.forEach(function (x) { if (x.school) x.school = sidx.canon(x.school); if (x.className) x.className = MTNorm.cls(x.className); }); });
      }
      var list = Object.keys(users).map(function (k) {
        var u = users[k], a = u.attempts; u.n = a.length; u.best = a.length ? Math.max.apply(null, a.map(function (x) { return x.score10; })) : null; u.avg = a.length ? a.reduce(function (s, x) { return s + x.score10; }, 0) / a.length : null;
        u.warn = a.reduce(function (s, x) { return s + (x.cheatWarnings || 0); }, 0); u.cam = a.reduce(function (s, x) { return s + (x.cheatCamera || 0); }, 0); u.copy = a.reduce(function (s, x) { return s + (x.cheatCopy || 0); }, 0);
        u.last = a.reduce(function (m, x) { return Math.max(m, x.submittedAt || 0); }, 0); a.sort(function (p, q) { return (q.submittedAt || 0) - (p.submittedAt || 0); }); return u;
      });
      var root = h('div', { class: 'col', style: { gap: '12px' } });
      if (perr) root.appendChild(MTScores.errorBox('Không đọc được hồ sơ (lớp/trường): ', { message: perr }));
      if (serr) root.appendChild(MTScores.errorBox('Không đọc được điểm thi: ', { message: serr }));
      var q = h('input', { type: 'search', placeholder: 'Tìm theo tên, email, lớp, trường…', 'aria-label': 'Tìm học sinh' });
      var schools = list.map(function (u) { return u.school || ''; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).sort();
      var fs = h('select', { 'aria-label': 'Lọc theo trường' }, h('option', { value: '' }, 'Tất cả trường'), schools.map(function (s) { return h('option', { value: s }, s); }));
      var fc = h('select', { 'aria-label': 'Lọc theo lớp' }, h('option', { value: '' }, 'Tất cả lớp'));
      var sort = h('select', { 'aria-label': 'Sắp xếp' }, [['name', 'Sắp theo tên'], ['avg', 'Điểm TB cao → thấp'], ['warn', 'Nhiều vi phạm nhất'], ['n', 'Thi nhiều nhất'], ['last', 'Thi gần nhất']].map(function (o) { return h('option', { value: o[0] }, o[1]); }));
      var stat = h('div', { class: 'grid g4' }), tbody = h('tbody'), cur = list, open = {};
      function fillClasses() { var sch = fs.value; var cl = list.filter(function (u) { return !sch || u.school === sch; }).map(function (u) { return u.className || ''; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).sort(); var keep = fc.value; App.clear(fc); fc.appendChild(h('option', { value: '' }, 'Tất cả lớp')); cl.forEach(function (c) { fc.appendChild(h('option', { value: c }, c)); }); fc.value = cl.indexOf(keep) >= 0 ? keep : ''; }
      function detail(u) {
        if (!u.attempts.length) return h('div', { class: 'muted small' }, 'Chưa có lượt thi nào được gửi về.');
        return h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['Đề', 'Điểm', 'Câu đạt tối đa', 'Chế độ', 'Vi phạm', 'Thời gian', 'Nộp lúc'].map(function (t) { return h('th', null, t); }))),
          h('tbody', null, u.attempts.map(function (x) { return h('tr', null, h('td', null, x.examName), h('td', null, h('b', null, num(x.score10)), ' / 10', h('div', { class: 'small muted' }, num(x.score) + '/' + x.maxScore + ' đ')), h('td', null, x.fullMark + '/' + x.questions), h('td', null, x.mode === 'strict' ? 'Thi nghiêm túc' : x.mode === 'practice' ? 'Luyện tập' : x.mode || ''), h('td', null, MTScores.cheatBadge(x)), h('td', null, Math.floor((x.durationSec || 0) / 60) + ' phút'), h('td', { class: 'small' }, fmt(x.submittedAt))); }))));
      }
      function draw() {
        var kw = q.value.trim().toLowerCase();
        cur = list.filter(function (u) { return (!fs.value || u.school === fs.value) && (!fc.value || u.className === fc.value) && (!kw || [u.name, u.email, u.className, u.school].join(' ').toLowerCase().indexOf(kw) >= 0); });
        var k = sort.value; cur.sort(function (a, b) { return k === 'avg' ? (b.avg || -1) - (a.avg || -1) : k === 'warn' ? (b.warn + b.cam) - (a.warn + a.cam) : k === 'n' ? b.n - a.n : k === 'last' ? b.last - a.last : String(a.name || '').localeCompare(String(b.name || ''), 'vi'); });
        var totalAtt = cur.reduce(function (s, u) { return s + u.n; }, 0), flagged = cur.filter(function (u) { return u.warn > 0; }).length, noProf = cur.filter(function (u) { return !u.className || !u.school; }).length;
        App.clear(stat); [['Người dùng', cur.length], ['Lượt thi', totalAtt], ['Người có cảnh báo vi phạm', flagged], ['Chưa có lớp/trường', noProf]].forEach(function (x) { stat.appendChild(h('div', { class: 'card' }, h('div', { class: 'muted small' }, x[0]), h('div', { class: 'stat' }, String(x[1])))); });
        App.clear(tbody);
        cur.slice(0, 400).forEach(function (u) {
          var toggle = function () { open[u.uid] = !open[u.uid]; draw(); };
          var expBtn = h('button', { class: 'linkbtn', type: 'button', 'aria-expanded': open[u.uid] ? 'true' : 'false', style: { fontWeight: 700, textDecoration: 'none', color: 'var(--ink)', textAlign: 'left' }, onclick: function (e) { e.stopPropagation(); toggle(); } }, (open[u.uid] ? '▾ ' : '▸ ') + (u.name || '(chưa có tên)'));
          var row = h('tr', { class: 'clickable', style: { cursor: 'pointer' } },
            h('td', null, expBtn, h('div', { class: 'small muted' }, u.email || '')), h('td', null, u.school || h('span', { class: 'muted' }, '—')), h('td', null, u.className || h('span', { class: 'muted' }, '—')),
            h('td', null, u.n), h('td', null, u.avg === null ? '–' : num(Math.round(u.avg * 100) / 100)), h('td', null, u.best === null ? '–' : num(u.best)),
            h('td', null, u.warn || u.cam || u.copy ? h('span', null, h('span', { class: 'tag ' + (u.warn > 3 ? 'bad' : 'warn'), style: { marginRight: '4px' } }, u.warn + ' cảnh báo'), u.cam ? h('span', { class: 'tag' }, u.cam + ' camera') : null) : h('span', { class: 'small muted' }, 'Không có')),
            h('td', { class: 'small' }, fmt(u.last || u.lastLoginAt)));
          row.addEventListener('click', toggle);
          tbody.appendChild(row);
          if (open[u.uid]) tbody.appendChild(h('tr', null, h('td', { colspan: 8, style: { background: 'var(--surface2)' } }, h('div', { class: 'small muted', style: { marginBottom: '6px' } }, 'Tham gia: ' + fmt(u.createdAt) + ' · Đăng nhập gần nhất: ' + fmt(u.lastLoginAt)), detail(u))));
        });
        if (!cur.length) tbody.appendChild(h('tr', null, h('td', { colspan: 8, class: 'muted' }, 'Không có người dùng phù hợp.')));
      }
      var exp = h('button', { class: 'btn', type: 'button', onclick: function () {
        var head = ['Tên', 'Email', 'Trường', 'Lớp', 'Số lần thi', 'Điểm TB (thang 10)', 'Điểm cao nhất', 'Cảnh báo vi phạm', 'Dấu hiệu camera', 'Sao chép', 'Tham gia', 'Đăng nhập gần nhất'];
        var lines = [head.join(',')].concat(cur.map(function (u) { return [u.name, u.email, u.school, u.className, u.n, u.avg === null ? '' : Math.round(u.avg * 100) / 100, u.best === null ? '' : u.best, u.warn, u.cam, u.copy, u.createdAt ? new Date(u.createdAt).toISOString() : '', u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : ''].map(csv).join(','); }));
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })); a.download = 'hoc-sinh.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      } }, 'Tải CSV');
      q.addEventListener('input', draw); fs.addEventListener('change', function () { fillClasses(); draw(); }); fc.addEventListener('change', draw); sort.addEventListener('change', draw);
      root.appendChild(h('p', { class: 'muted', style: { margin: 0 } }, 'Bấm vào một dòng để xem từng lần thi. "Cảnh báo vi phạm" là số lần thoát toàn màn hình, rời tab hoặc tải lại trang khi thi; "camera" là dấu hiệu liếc/cúi/quay ra sau. Đây chỉ là dấu hiệu để thầy cô xem lại, không phải kết luận gian lận.'));
      root.appendChild(stat); root.appendChild(h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } }, q, fs, fc, sort, exp));
      root.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['Học sinh', 'Trường', 'Lớp', 'Lượt thi', 'Điểm TB', 'Cao nhất', 'Vi phạm', 'Gần nhất'].map(function (t) { return h('th', null, t); }))), tbody)));
      fillClasses(); draw();
      return root;
    }).catch(function (e) { return MTScores.errorBox('Không đọc được danh sách học sinh: ', e); });
  }
  App.extAdmin = (App.extAdmin || []).filter(function (x) { return x[0] !== 'students'; }).concat([['students', 'Học sinh (lớp, trường, vi phạm)', tab]]);
})();
