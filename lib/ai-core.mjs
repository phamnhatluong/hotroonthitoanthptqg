(function () {
  'use strict';

  // ---- Quản lý AI: admin dán khóa Gemini + cấp mã truy cập (gọi cổng /ai/admin trên Vercel, xác thực bằng ADMIN_TOKEN) ----
  function aiPanel() {
    var base = (window.MTAi ? window.MTAi.url() : 'ai').replace(/\/+$/, '');
    var tok = ''; try { tok = sessionStorage.getItem('mt_admin_token') || ''; } catch (_) {}
    var box = h('div', { class: 'col' }), out = h('div');
    function call(method, path, body) {
      return fetch(base + '/admin/' + path, { method: method, headers: Object.assign({ 'x-admin-token': tok }, body ? { 'content-type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || ('Lỗi ' + r.status)); e.code = j.code; throw e; } return j; }); });
    }
    function draw() {
      App.clear(out);
      if (!tok) return;
      out.appendChild(App.loading(1));
      call('GET', 'status').then(function (s) {
        App.clear(out);
        out.appendChild(h('div', { class: 'alert ' + (s.hasKey ? 'good' : 'warn') }, s.hasKey ? 'Khóa Gemini: đã có (' + s.keyHint + ', nguồn ' + (s.keySource === 'kv' ? 'dán ở đây' : 'biến môi trường') + '), model ' + s.model + '.' : 'Chưa có khóa Gemini: người dùng chưa dùng được AI.'));
        var key = h('input', { type: 'password', placeholder: 'Dán khóa Gemini mới (không hiển thị lại)', autocomplete: 'off' });
        var model = h('input', { type: 'text', value: s.model || '', placeholder: 'gemini-flash-latest' });
        var kmsg = h('div', { class: 'small', role: 'status' });
        var mlist = h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '6px' } });
        var btnModels = h('button', { class: 'btn sm', type: 'button', onclick: function () {
          kmsg.textContent = 'Đang hỏi Google…'; App.clear(mlist);
          call('GET', 'models').then(function (r) { kmsg.textContent = r.models.length ? 'Bấm một tên để chọn, rồi bấm Lưu:' : 'Khóa này chưa dùng được model Gemini nào.';
            r.models.forEach(function (n) { mlist.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { model.value = n; } }, n)); }); }).catch(function (e) { kmsg.textContent = e.message; });
        } }, 'Xem model dùng được');
        out.appendChild(h('div', { class: 'card col', style: { marginTop: '12px' } }, h('h3', null, 'Khóa và model Gemini'),
          h('p', { class: 'small muted' }, 'Khóa được lưu ở máy chủ (Upstash Redis trên Vercel), không gửi xuống người dùng và không hiển thị lại sau khi lưu.'),
          App.field('Khóa Gemini', key), App.field('Model', model), h('div', { class: 'row' }, btnModels), mlist,
          h('div', { class: 'row' }, h('button', { class: 'btn pri', type: 'button', onclick: function () { var b = { model: model.value.trim() }; if (key.value.trim()) b.key = key.value.trim(); call('POST', 'key', b).then(function () { key.value = ''; App.toast('Đã lưu.', 'ok'); draw(); }).catch(function (e) { kmsg.textContent = e.message; }); } }, 'Lưu'),
            s.keySource === 'kv' ? h('button', { class: 'btn bad', type: 'button', onclick: function () { if (confirm('Xóa khóa Gemini khỏi máy chủ? Người dùng sẽ không dùng được AI cho tới khi dán khóa mới.')) call('DELETE', 'key').then(draw).catch(function (e) { kmsg.textContent = e.message; }); } }, 'Xóa khóa') : null), kmsg));
        var label = h('input', { type: 'text', placeholder: 'Tên người được cấp, ví dụ: Lớp 12A – Minh', maxlength: 60 });
        var lim = h('input', { type: 'number', value: 40, min: 1, max: 1000 });
        var cmsg = h('div', { class: 'small', role: 'status' });
        var list = h('div', { class: 'col' });
        if (!s.codes.length) list.appendChild(h('p', { class: 'small muted' }, 'Chưa cấp mã nào. Chưa có mã thì không ai dùng được AI.'));
        s.codes.forEach(function (c) {
          list.appendChild(h('div', { class: 'row sp', style: { borderTop: '1px solid var(--line)', paddingTop: '8px' } },
            h('div', null, h('b', null, c.label), c.disabled ? h('span', { class: 'tag bad', style: { marginLeft: '8px' } }, 'Đã thu hồi') : null, h('div', { class: 'small muted' }, 'Hôm nay: ' + c.usedToday + '/' + c.dailyLimit + ' lượt · tạo ' + new Date(c.created).toLocaleDateString('vi-VN') + ' · id ' + c.id)),
            h('div', { class: 'row' },
              h('button', { class: 'btn sm', type: 'button', onclick: function () { call('PATCH', 'codes/' + c.id, { disabled: !c.disabled }).then(draw).catch(function (e) { App.toast(e.message, 'err'); }); } }, c.disabled ? 'Cấp lại' : 'Thu hồi'),
              h('button', { class: 'btn sm bad', type: 'button', onclick: function () { if (confirm('Xóa hẳn mã của "' + c.label + '"?')) call('DELETE', 'codes/' + c.id).then(draw).catch(function (e) { App.toast(e.message, 'err'); }); } }, 'Xóa'))));
        });
        out.appendChild(h('div', { class: 'card col', style: { marginTop: '12px' } }, h('h3', null, 'Người dùng được phép dùng AI'),
          h('p', { class: 'small muted' }, 'Mỗi người nhận một mã riêng, có hạn mức lượt hỏi mỗi ngày. Mã chỉ hiện MỘT lần khi tạo; gửi cho họ qua kênh riêng.'),
          h('div', { class: 'row' }, label, lim, h('button', { class: 'btn pri', type: 'button', onclick: function () {
            call('POST', 'codes', { label: label.value.trim(), dailyLimit: Number(lim.value) || 40 }).then(function (r) {
              App.modal('Mã truy cập cho ' + r.label, h('div', { class: 'col' }, h('p', null, 'Gửi mã này cho người dùng. Mã sẽ KHÔNG hiện lại.'), h('pre', { style: { fontSize: '1.3em', padding: '12px', background: 'var(--surface2)', borderRadius: '8px', userSelect: 'all' } }, r.code), h('button', { class: 'btn', type: 'button', onclick: function () { try { navigator.clipboard.writeText(r.code); App.toast('Đã chép.', 'ok'); } catch (_) {} } }, 'Chép mã')), [{ label: 'Đã lưu mã' }]); label.value = ''; draw();
            }).catch(function (e) { cmsg.textContent = e.message; });
          } }, 'Tạo mã')), cmsg, list));
      }).catch(function (e) { App.clear(out); out.appendChild(h('div', { class: 'alert bad', role: 'alert' }, e.message + (e.code === 'KV_MISSING' ? ' (Vercel: Project → Storage → Create → Upstash Redis, rồi Redeploy.)' : e.code === 'ADMIN_NOT_CONFIGURED' ? ' (Vercel: Settings → Environment Variables → thêm ADMIN_TOKEN, rồi Redeploy.)' : ''))); });
    }
    var tin = h('input', { type: 'password', placeholder: 'ADMIN_TOKEN (biến môi trường bạn đặt trên Vercel)', autocomplete: 'off', value: tok });
    box.appendChild(h('div', { class: 'card col' }, h('h3', null, 'Quản lý AI (Gemini)'),
      h('p', { class: 'small muted' }, 'Chỉ chủ website có ADMIN_TOKEN mới thay được khóa và cấp mã. Token chỉ giữ trong phiên trình duyệt này (đóng tab là mất).'),
      h('div', { class: 'row' }, tin, h('button', { class: 'btn pri', type: 'button', onclick: function () { tok = tin.value.trim(); try { sessionStorage.setItem('mt_admin_token', tok); } catch (_) {} draw(); } }, 'Mở khóa quản lý AI'))));
    box.appendChild(out); draw(); return box;
  }
  var h = App.h;
  var TABS = [['overview', 'Tổng quan'], ['bank', 'Ngân hàng câu hỏi'], ['reports', 'Báo lỗi'], ['lessons', 'Bài học'], ['templates', 'Mẫu đề'], ['users', 'Người dùng'], ['ai', 'AI & giới hạn'], ['errors', 'Nhật ký lỗi']];

  App.route('/admin', function (p, q) { return renderAdmin(q.tab || 'overview'); }, { auth: true, admin: true });
  App.route('/admin/:tab', function (p) { return renderAdmin(p.tab); }, { auth: true, admin: true });

  function renderAdmin(tab) {
    var root = h('div'); root.appendChild(h('h1', null, 'Quản trị'));
    var EXT = App.extAdmin || [];
    var tabs = h('div', { class: 'tabs', role: 'tablist' }); TABS.concat(EXT.map(function (x) { return [x[0], x[1]]; })).forEach(function (t) { tabs.appendChild(h('button', { role: 'tab', 'aria-selected': String(t[0] === tab), onclick: function () { App.go('#/admin/' + t[0]); } }, t[1])); });
    root.appendChild(tabs); var body = h('div'); root.appendChild(body);
    var map = { overview: ovw, bank: bankTab, reports: reportsTab, lessons: lessonsTab, templates: tplTab, users: usersTab, ai: aiTab, errors: errTab }; EXT.forEach(function (x) { map[x[0]] = x[2]; });
    var fn = map[tab] || ovw;
    body.appendChild(App.loading(2));
    fn().then(function (n) { App.clear(body).appendChild(n); }).catch(function (e) { App.clear(body).appendChild(App.errorBox(e)); });
    return root;
  }

  function ovw() {
    return App.get('/api/admin/overview').then(function (o) {
      var root = h('div');
      root.appendChild(h('div', { class: 'grid g4' }, [['Người dùng', o.users], ['Lượt làm bài', o.attempts], ['Báo lỗi đang mở', o.openReports], ['Lỗi máy chủ 24h', o.errors24h], ['Lượt AI hôm nay', o.aiToday]].map(function (x) { return h('div', { class: 'card' }, h('div', { class: 'muted small' }, x[0]), h('div', { class: 'stat' }, x[1])); })));
      var tb = h('table', { class: 't', style: { marginTop: '14px' } }, h('thead', null, h('tr', null, ['Nguồn', 'Kiểm duyệt', 'Kiểm chứng', 'Số câu'].map(function (x) { return h('th', null, x); }))));
      var b = h('tbody'); o.questions.forEach(function (r) { b.appendChild(h('tr', null, h('td', null, r.origin), h('td', null, r.moderation), h('td', null, r.verification_status), h('td', null, r.n))); }); tb.appendChild(b);
      root.appendChild(h('h3', { style: { marginTop: '14px' } }, 'Ngân hàng câu hỏi')); root.appendChild(h('div', { class: 'tbl-wrap' }, tb));
      root.appendChild(h('div', { class: 'row', style: { marginTop: '14px' } }, h('button', { class: 'btn', onclick: function (e) { App.btnBusy(e.target, function () { return App.post('/api/admin/backup'); }).then(function (r) { App.toast('Đã sao lưu: ' + r.file, 'ok'); }).catch(function (er) { App.toast(er.message, 'err'); }); } }, 'Sao lưu CSDL ngay')));
      return root;
    });
  }

  function bankTab() {
    var root = h('div'); var f = { q: '', moderation: '', origin: '', offset: 0 };
    var qin = h('input', { type: 'text', placeholder: 'Tìm trong đề bài…' }); var mod = h('select', null, [['', 'Mọi trạng thái'], ['approved', 'Đã duyệt'], ['pending', 'Chờ duyệt'], ['flagged', 'Bị báo lỗi'], ['rejected', 'Từ chối']].map(function (x) { return h('option', { value: x[0] }, x[1]); }));
    var org = h('select', null, [['', 'Mọi nguồn'], ['generator', 'Bộ sinh'], ['ai', 'AI'], ['manual', 'Thủ công'], ['import', 'Nhập']].map(function (x) { return h('option', { value: x[0] }, x[1]); }));
    var list = h('div');
    function load() {
      App.clear(list).appendChild(App.loading(1));
      var qs = 'q=' + encodeURIComponent(qin.value) + '&moderation=' + mod.value + '&origin=' + org.value + '&offset=' + f.offset + '&limit=20';
      App.get('/api/admin/bank?' + qs).then(function (r) {
        App.clear(list); list.appendChild(h('p', { class: 'small muted' }, r.total + ' câu'));
        var tb = h('table', { class: 't' }, h('thead', null, h('tr', null, ['ID', 'Đề', 'Bài', 'Mức', 'Loại', 'Nguồn', 'Trạng thái', ''].map(function (x) { return h('th', null, x); })))); var b = h('tbody');
        r.rows.forEach(function (x) { b.appendChild(h('tr', null, h('td', null, x.id), h('td', { style: { maxWidth: '300px' } }, x.stem.slice(0, 80)), h('td', null, x.lesson), h('td', null, x.level), h('td', null, x.type), h('td', null, x.origin), h('td', null, h('span', { class: 'tag ' + (x.moderation === 'approved' ? 'ok' : 'warn') }, x.moderation), ' ', h('span', { class: 'tag ' + (x.verification_status === 'verified' ? 'ok' : 'warn') }, x.verification_status)), h('td', null, h('button', { class: 'btn sm', onclick: function () { detail(x.id); } }, 'Xem')))); });
        tb.appendChild(b); list.appendChild(h('div', { class: 'tbl-wrap' }, tb));
        list.appendChild(h('div', { class: 'row' }, h('button', { class: 'btn sm', disabled: f.offset === 0 || null, onclick: function () { f.offset = Math.max(0, f.offset - 20); load(); } }, '← Trước'), h('button', { class: 'btn sm', disabled: f.offset + 20 >= r.total || null, onclick: function () { f.offset += 20; load(); } }, 'Sau →')));
      }).catch(function (e) { App.clear(list).appendChild(App.errorBox(e)); });
    }
    function detail(id) {
      App.get('/api/admin/bank/' + id).then(function (q) {
        var b = h('div', null, App.md(q.stem), q.options ? h('ol', { type: 'A' }, q.options.map(function (o) { return h('li', null, App.mdInline(o.text)); })) : null, h('p', null, h('b', null, 'Đáp án: '), q.correct !== null && q.correct !== undefined ? 'ABCD'[q.correct] : (q.answerDisplay || (q.statementsFull ? q.statementsFull.map(function (s) { return s.truth ? 'Đ' : 'S'; }).join('') : ''))), h('p', { class: 'small muted' }, 'Nguồn: ' + q.source + ' · Giấy phép: ' + q.license), q.verificationResults.map(function (v) { return h('div', { class: 'small' }, h('span', { class: 'tag ' + (v.status === 'verified' ? 'ok' : 'warn') }, v.status), ' ', v.method, ' — ', v.detail); }), q.solution ? App.solutionView({ solution: q.solution, verification: q.verificationResults[0] }) : null);
        var btns = [{ label: 'Đóng' }, { label: 'Từ chối', cls: 'bad', onclick: function (c) { setMod(id, 'rejected', c); } }, { label: 'Duyệt', cls: 'pri', onclick: function (c) { setMod(id, 'approved', c); } }];
        if (q.origin === 'generator') btns.splice(1, 0, { label: 'Tạo biến thể', onclick: function (c) { App.post('/api/admin/bank/' + id + '/variant').then(function (r) { App.toast('Đã tạo câu #' + r.id, 'ok'); c(); load(); }).catch(function (e) { App.toast(e.message, 'err'); }); } });
        App.modal('Câu #' + id + ' (' + q.origin + ')', b, btns);
      });
    }
    function setMod(id, m, close) { App.api('PATCH', '/api/admin/bank/' + id, { moderation: m }).then(function () { close(); load(); }).catch(function (e) { App.toast(e.message, 'err'); }); }
    [qin, mod, org].forEach(function (e) { e.addEventListener('change', function () { f.offset = 0; load(); }); });
    root.appendChild(h('div', { class: 'row' }, qin, mod, org, h('button', { class: 'btn', onclick: addDialog }, '+ Thêm câu'), h('button', { class: 'btn', onclick: importDialog }, 'Nhập JSON'), h('button', { class: 'btn', onclick: aiDialog }, '✨ AI sinh câu')));
    root.appendChild(list); load();
    function addDialog() {
      var tpl = JSON.stringify({ lesson: 'g10-pt-bac-hai', type: 'mcq', level: 2, stem: 'Nghiệm của phương trình $x^2-5x+6=0$ là', options: ['$x=1;x=6$', '$x=2;x=3$', '$x=-2;x=-3$', '$x=5;x=1$'], correct: 1, solution: [{ title: 'Lời giải', md: '$\\Delta=1$, $x=\\dfrac{5\\pm1}{2}$ nên $x=2$ hoặc $x=3$.' }], source: 'Tự biên soạn', license: 'Tự biên soạn', checks: [{ expr: '2^2-5*2+6', expect: 0 }, { expr: '3^2-5*3+6', expect: 0 }] }, null, 2);
      var ta = h('textarea', { style: { minHeight: '300px', fontFamily: 'monospace' } }); ta.value = tpl;
      App.modal('Thêm câu hỏi (JSON)', h('div', null, h('p', { class: 'small muted' }, 'Loại: mcq | tf | short | essay. "checks" (tùy chọn) là phép thử số học để máy kiểm chứng; không có thì câu ở trạng thái chưa kiểm chứng. Hãy ghi rõ nguồn/giấy phép; không sao chép nguyên đề có bản quyền.'), ta), [{ label: 'Hủy' }, { label: 'Lưu', cls: 'pri', onclick: function (c) { var j; try { j = JSON.parse(ta.value); } catch (e) { App.toast('JSON không hợp lệ', 'err'); return; } App.post('/api/admin/bank', j).then(function (r) { App.toast('Đã thêm câu #' + r.id, 'ok'); c(); load(); }).catch(function (e) { App.toast(e.message, 'err'); }); } }]);
    }
    function importDialog() {
      var ta = h('textarea', { style: { minHeight: '260px', fontFamily: 'monospace' }, placeholder: '{"questions":[ {…}, {…} ]}' });
      App.modal('Nhập hàng loạt (JSON)', h('div', null, h('p', { class: 'small muted' }, 'Định dạng tệp được hỗ trợ: JSON (cùng cấu trúc "Thêm câu"). Các câu nhập sẽ ở trạng thái chờ duyệt.'), ta), [{ label: 'Hủy' }, { label: 'Nhập', cls: 'pri', onclick: function (c) { var j; try { j = JSON.parse(ta.value); } catch (e) { App.toast('JSON không hợp lệ', 'err'); return; } App.post('/api/admin/bank/import', Array.isArray(j) ? { questions: j } : j).then(function (r) { var ok = r.results.filter(function (x) { return x.id; }).length; App.toast(ok + '/' + r.results.length + ' câu đã nhập', ok ? 'ok' : 'err'); c(); load(); }).catch(function (e) { App.toast(e.message, 'err'); }); } }]);
    }
    function aiDialog() {
      var ls = h('input', { type: 'text', placeholder: 'mã bài, vd g10-pt-bac-hai' }); var lv = h('select', null, [1, 2, 3, 4].map(function (x) { return h('option', { value: x }, App.LEVELS[x]); })); var ty = h('select', null, ['mcq', 'tf', 'short'].map(function (x) { return h('option', { value: x }, App.TYPES[x]); })); var n = h('input', { type: 'number', min: 1, max: 5, value: 2 });
      App.modal('AI sinh câu hỏi (chờ duyệt)', h('div', null, h('p', { class: 'small muted' }, 'Câu do AI sinh luôn ở trạng thái "chờ duyệt"; máy chủ tính lại các phép thử số học AI đưa ra để đánh dấu kiểm chứng. Cần kết nối AI thật.'), App.field('Mã bài', ls), App.field('Mức độ', lv), App.field('Loại', ty), App.field('Số câu', n)), [{ label: 'Hủy' }, { label: 'Sinh', cls: 'pri', onclick: function (c) { App.post('/api/admin/bank/ai-generate', { lesson: ls.value, level: Number(lv.value), type: ty.value, n: Number(n.value) }).then(function (r) { App.toast(r.results.filter(function (x) { return x.saved; }).length + ' câu đã lưu (chờ duyệt)', 'ok'); c(); load(); }).catch(function (e) { App.toast(e.message, 'err'); }); } }]);
    }
    return Promise.resolve(root);
  }

  function reportsTab() {
    return App.get('/api/admin/reports').then(function (r) {
      var root = h('div'); if (!r.reports.length) root.appendChild(h('p', { class: 'muted' }, 'Chưa có báo lỗi.'));
      r.reports.forEach(function (x) { root.appendChild(h('div', { class: 'card', style: { marginBottom: '8px' } }, h('div', { class: 'row sp' }, h('span', null, h('span', { class: 'tag ' + (x.status === 'open' ? 'warn' : '') }, x.status), ' ', h('b', null, x.kind), ' · ' + (x.email || 'ẩn danh') + ' · ' + App.dt(x.created_at)), x.question_id ? h('span', { class: 'small' }, 'Câu #' + x.question_id) : null), h('p', null, x.message), x.status === 'open' ? h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: function () { App.api('PATCH', '/api/admin/reports/' + x.id, { status: 'resolved' }).then(App.render); } }, 'Đã xử lý'), h('button', { class: 'btn sm', onclick: function () { App.api('PATCH', '/api/admin/reports/' + x.id, { status: 'dismissed' }).then(App.render); } }, 'Bỏ qua')) : null)); });
      return root;
    });
  }

  function lessonsTab() {
    return App.get('/api/curriculum').then(function (r) {
      var root = h('div'); root.appendChild(h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: newLesson }, '+ Thêm bài học')));
      r.grades.forEach(function (g) { g.chapters.forEach(function (c) { root.appendChild(h('h3', { style: { marginTop: '12px' } }, 'Lớp ' + g.grade + ' · ' + c.name + ' (' + c.code + ')')); c.lessons.forEach(function (l) { root.appendChild(h('div', { class: 'les' }, h('span', null, l.name, ' ', h('span', { class: 'small muted' }, l.code)), h('span', { class: 'row' }, h('span', { class: 'tag' }, l.questions + ' câu'), h('button', { class: 'btn sm', onclick: function () { editLesson(l.code); } }, 'Sửa')))); }); }); });
      function newLesson() {
        var f = { chapter: h('input', { type: 'text', placeholder: 'mã chương, vd c10-ham-pt' }), code: h('input', { type: 'text', placeholder: 'ma-bai-moi' }), name: h('input', { type: 'text' }), obj: h('textarea', { placeholder: 'Mỗi dòng một mục tiêu' }), theory: h('textarea', { placeholder: 'Mỗi dòng một đoạn lý thuyết (hỗ trợ Markdown, $LaTeX$)' }) };
        App.modal('Thêm bài học', h('div', null, App.field('Mã chương', f.chapter), App.field('Mã bài', f.code), App.field('Tên bài', f.name), App.field('Mục tiêu', f.obj), App.field('Lý thuyết', f.theory)), [{ label: 'Hủy' }, { label: 'Lưu', cls: 'pri', onclick: function (c) { App.post('/api/admin/lessons', { chapter: f.chapter.value, code: f.code.value, name: f.name.value, objectives: f.obj.value.split('\n').filter(Boolean), theory: f.theory.value.split('\n').filter(Boolean) }).then(function (x) { App.toast(x.note, 'ok'); c(); App.render(); }).catch(function (e) { App.toast(e.message, 'err'); }); } }]);
      }
      function editLesson(code) {
        App.get('/api/lessons/' + code).then(function (l) {
          var name = h('input', { type: 'text', value: l.name }); var th = h('textarea', { style: { minHeight: '200px' } }); th.value = l.content.theory.join('\n\n');
          App.modal('Sửa bài: ' + code, h('div', null, App.field('Tên', name), App.field('Lý thuyết (các đoạn cách nhau một dòng trống)', th)), [{ label: 'Hủy' }, { label: 'Ẩn bài', cls: 'bad', onclick: function (c) { App.api('PATCH', '/api/admin/lessons/' + code, { published: false }).then(function () { c(); App.render(); }); } }, { label: 'Lưu', cls: 'pri', onclick: function (c) { App.api('PATCH', '/api/admin/lessons/' + code, { name: name.value, theory: th.value.split(/\n\s*\n/).filter(Boolean) }).then(function () { App.toast('Đã lưu', 'ok'); c(); App.render(); }).catch(function (e) { App.toast(e.message, 'err'); }); } }]);
        });
      }
      return root;
    });
  }

  function tplTab() {
    return App.get('/api/templates').then(function (r) {
      var root = h('div'); root.appendChild(h('p', { class: 'muted' }, 'Mẫu cấu trúc đề có thể khác nhau theo từng năm/kỳ thi. Sửa JSON cấu hình hoặc thêm mẫu mới.'));
      r.templates.forEach(function (t) { root.appendChild(h('div', { class: 'card', style: { marginBottom: '8px' } }, h('div', { class: 'row sp' }, h('b', null, t.name + (t.year ? ' (' + t.year + ')' : '')), h('button', { class: 'btn sm', onclick: function () { edit(t); } }, 'Sửa')), h('div', { class: 'small muted' }, t.note))); });
      root.appendChild(h('button', { class: 'btn', onclick: function () { edit({ code: 'mau-moi', name: 'Mẫu mới', year: null, note: '', config: { count: { mcq: 10, tf: 0, short: 0, essay: 0 }, levelMix: { 1: 0.3, 2: 0.3, 3: 0.3, 4: 0.1 }, durationMin: 30, mode: 'practice' } }); } }, '+ Thêm mẫu'));
      function edit(t) {
        var code = h('input', { type: 'text', value: t.code }); var name = h('input', { type: 'text', value: t.name }); var year = h('input', { type: 'number', value: t.year || '' }); var note = h('input', { type: 'text', value: t.note || '' }); var cfg = h('textarea', { style: { minHeight: '220px', fontFamily: 'monospace' } }); cfg.value = JSON.stringify(t.config, null, 2);
        App.modal('Mẫu đề', h('div', null, App.field('Mã', code), App.field('Tên', name), App.field('Năm', year), App.field('Ghi chú', note), App.field('Cấu hình (JSON)', cfg)), [{ label: 'Hủy' }, { label: 'Lưu', cls: 'pri', onclick: function (c) { var j; try { j = JSON.parse(cfg.value); } catch (e) { App.toast('JSON không hợp lệ', 'err'); return; } App.api('PUT', '/api/admin/templates/' + code.value, { name: name.value, year: year.value, note: note.value, config: j }).then(function () { App.toast('Đã lưu', 'ok'); c(); App.render(); }).catch(function (e) { App.toast(e.message, 'err'); }); } }]);
      }
      return root;
    });
  }

  function usersTab() {
    return App.get('/api/admin/users').then(function (r) {
      var tb = h('table', { class: 't' }, h('thead', null, h('tr', null, ['Email', 'Tên', 'Vai trò', 'Trạng thái', ''].map(function (x) { return h('th', null, x); })))); var b = h('tbody');
      r.users.forEach(function (u) { b.appendChild(h('tr', null, h('td', null, u.email), h('td', null, u.name), h('td', null, u.role), h('td', null, u.disabled ? 'Đã khóa' : 'Hoạt động'), h('td', null, u.id === App.state.user.id ? '' : h('span', { class: 'row' }, h('button', { class: 'btn sm', onclick: function () { App.api('PATCH', '/api/admin/users/' + u.id, { role: u.role === 'admin' ? 'student' : 'admin' }).then(App.render).catch(function (e) { App.toast(e.message, 'err'); }); } }, u.role === 'admin' ? 'Hạ xuống học sinh' : 'Cấp quyền admin'), h('button', { class: 'btn sm', onclick: function () { App.api('PATCH', '/api/admin/users/' + u.id, { disabled: !u.disabled }).then(App.render); } }, u.disabled ? 'Mở khóa' : 'Khóa'))))); });
      tb.appendChild(b); return h('div', { class: 'tbl-wrap' }, tb);
    });
  }

  function aiTab() {
    return App.get('/api/status').then(function (s) {
      var root = h('div');
      root.appendChild(aiPanel());
      return root;
    });
  }
  function errTab() { return App.get('/api/admin/errors').then(function (r) { var root = h('div'); if (!r.errors.length) root.appendChild(h('p', { class: 'muted' }, 'Không có lỗi.')); r.errors.forEach(function (e) { root.appendChild(h('details', { class: 'card', style: { marginBottom: '6px' } }, h('summary', null, App.dt(e.at) + ' · ' + e.where_), h('pre', { style: { whiteSpace: 'pre-wrap', fontSize: '.8rem' } }, e.message))); }); return root; }); }
})();
