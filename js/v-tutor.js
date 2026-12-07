(function () {
  'use strict';
  var h = App.h;
  var QUICK = [['hint', 'Gợi ý từng bước'], ['concept', 'Giải thích khái niệm'], ['ocr', 'Đọc đề từ ảnh'], ['zero', 'Mất gốc: từ con số 0'], ['standard', 'Lời giải chuẩn'], ['quick', 'Giải nhanh'], ['multi', 'Nhiều phương pháp'], ['error', 'Phân tích lỗi sai'], ['verify', 'Kiểm tra đáp án'], ['similar', 'Tự luyện (câu tương tự)'], ['casio', 'Hướng dẫn bấm Casio'], ['explain_step', 'Giải thích bước này']];

  function badge(meta) {
    if (!meta) return null; var out = h('div', { class: 'row', style: { marginTop: '6px' } });
    if (meta.mock) out.appendChild(h('span', { class: 'tag warn' }, 'MOCK – không phải AI thật'));
    var v = meta.verification;
    if (v) out.appendChild(h('span', { class: 'tag ' + (v.status === 'verified' ? 'ok' : v.status === 'failed' ? 'bad' : 'warn'), title: v.detail }, App.icon(v.status === 'verified' ? 'check' : v.status === 'failed' ? 'x' : 'alert'), v.status === 'verified' ? 'Máy đã tự kiểm tra ' + v.passed + '/' + v.total + ' phép thử số học' : v.status === 'failed' ? 'Có phép thử không đạt – đừng tin kết quả này' : 'Chưa kiểm chứng được – hãy đối chiếu với lời giải/đáp án'));
    return out;
  }

  App.route('/tutor', function (p, q) {
    var st = App.state.status; var ai = st && st.ai;
    var u = App.state.user; var qid = q.q ? Number(q.q) : null;
    var tasks = [u ? App.get('/api/conversations').catch(function () { return { conversations: [] }; }) : Promise.resolve({ conversations: [] })];
    if (qid && u) tasks.push(App.get('/api/tutor/solution/' + qid).catch(function (e) { return { error: e.message }; }));
    return Promise.all(tasks).then(function (rr) {
      var convs = rr[0].conversations; var ctxQ = rr[1];
      var root = h('div');
      if (!u && App.authNoticeBanner) root.appendChild(App.authNoticeBanner('Bạn đang xem giao diện Gia sư AI. Đăng nhập hoặc đăng ký để hỏi bài, gửi ảnh đề bài và lưu lịch sử trò chuyện.', '/tutor'));
      root.appendChild(h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Gia sư AI'), h('p', { class: 'muted' }, 'Giải từng bước từ con số 0, hướng dẫn Casio, kiểm tra bài làm.'))));
      var state = { conversationId: null, history: [], images: [], busy: false };
      if (!ai || !ai.ready) {
        var ms = window.MTAi && window.MTAi.state ? window.MTAi.state() : null;
        root.appendChild(h('div', { class: 'alert warn' }, h('b', null, 'Gia sư AI chưa dùng được. '), (ai && ai.reason) || '', ' Trong lúc đó, bạn vẫn xem được lời giải đã kiểm chứng của từng câu sau khi làm bài.'));
        if (ms && ms.ready && ms.needsCode) {
          var codeIn = h('input', { type: 'text', placeholder: 'MT-XXXX-XXXX-XXXX', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Mã truy cập AI', maxlength: 30 });
          var codeMsg = h('div', { class: 'small', role: 'status' });
          root.appendChild(h('div', { class: 'card col', style: { marginTop: '12px' } }, h('h3', null, 'Nhập mã truy cập AI'), h('p', { class: 'small muted' }, 'Mã do quản trị viên cấp riêng cho bạn. Mã chỉ lưu trong trình duyệt này.'),
            h('div', { class: 'row' }, codeIn, h('button', { class: 'btn pri', type: 'button', onclick: function () {
              var v = codeIn.value.trim(); if (!v) { codeMsg.textContent = 'Hãy nhập mã.'; return; } codeMsg.textContent = 'Đang kiểm tra…';
              window.MTAi.setCode(v).then(function (s) { if (s.valid) { App.toast('Đã kích hoạt AI' + (s.label ? ' cho ' + s.label : '') + '.', 'ok'); setTimeout(function () { location.reload(); }, 400); } else codeMsg.textContent = 'Mã không đúng hoặc đã bị thu hồi.'; });
            } }, 'Kích hoạt')), codeMsg));
        }
      } else if (window.MTAi && window.MTAi.state().needsCode && window.MTAi.state().hasCode) {
        root.appendChild(h('div', { class: 'small muted' }, 'AI đang dùng mã truy cập của bạn' + (window.MTAi.state().label ? ' (' + window.MTAi.state().label + ')' : '') + '. ', h('button', { class: 'btn sm', type: 'button', onclick: function () { window.MTAi.clearCode().then(function () { location.reload(); }); } }, 'Đăng xuất mã')));
      }
      else if (ai.mock) root.appendChild(h('div', { class: 'alert warn' }, 'Đang dùng chế độ MOCK để kiểm thử: câu trả lời KHÔNG phải do AI thật tạo ra.'));
            var side = h('div', { class: 'card col', style: { alignSelf: 'start' } });
      if (qid) {
        side.appendChild(h('h3', null, 'Câu đang hỏi'));
        if (ctxQ && ctxQ.error) side.appendChild(h('div', { class: 'alert warn' }, ctxQ.error));
        else if (ctxQ) { side.appendChild(App.md(ctxQ.question)); side.appendChild(h('details', { class: 'acc-d' }, h('summary', null, 'Xem lời giải có sẵn (không cần AI)'), h('div', { class: 'body' }, App.solutionView({ solution: ctxQ.solution, verification: ctxQ.verification, finalMd: ctxQ.finalMd })))); }
      }
      if (q.lesson) {
        var lesLink = h('a', { href: '#/lesson/' + q.lesson }, q.lesson);
        side.appendChild(h('div', { class: 'small' }, 'Bài học: ', lesLink));
        App.get('/api/lessons/' + encodeURIComponent(q.lesson)).then(function (l) { if (l && l.name && lesLink.isConnected) lesLink.textContent = l.name; }).catch(function () {});
      }
      var model = h('select', null, h('option', { value: 'fx580vnx', selected: (u && u.calculatorModel) !== 'fx880btg' || null }, 'Casio fx-580VN X'), h('option', { value: 'fx880btg', selected: (u && u.calculatorModel) === 'fx880btg' || null }, 'Casio fx-880BTG'));
      side.appendChild(App.field('Máy tính Casio của bạn', model));
      if (u && !u.saveAiHistory) side.appendChild(h('p', { class: 'small muted' }, 'Bạn đã tắt lưu lịch sử: cuộc trò chuyện chỉ nằm trên trang này.'));
      var chat = h('div', { class: 'chat', role: 'log', 'aria-live': 'polite', 'aria-label': 'Cuộc trò chuyện', tabindex: '0' });
      function addMsg(role, text, meta) { var m = h('div', { class: 'msg ' + (role === 'user' ? 'u' : 'a') }, App.md(text)); if (role !== 'user') { var b = badge(meta); if (b) m.appendChild(b); } chat.appendChild(m); chat.scrollTop = chat.scrollHeight; return m; }
      function typing() { var m = h('div', { class: 'msg a', role: 'status', 'aria-label': 'Gia sư đang suy nghĩ' }, h('span', { class: 'dots' }, h('i'), h('i'), h('i'))); chat.appendChild(m); chat.scrollTop = chat.scrollHeight; return m; }
      if (!qid && !q.lesson) addMsg('assistant', 'Chào bạn! Mình là gia sư Toán. Hãy gõ đề bài (hoặc đính kèm ảnh đề) rồi bấm **"Giải từ con số 0"**. Bạn không cần biết trước gì cả.');
      var ta = h('textarea', { placeholder: 'Nhập đề bài hoặc câu hỏi…', 'aria-label': 'Câu hỏi cho gia sư', maxlength: 4000, rows: 1, enterkeyhint: 'send' });
      function grow() { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 180) + 'px'; }
      ta.addEventListener('input', grow);
      var imgInfo = h('div', { class: 'small muted' });
      var file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, 'aria-label': 'Chọn ảnh đề bài' });
      file.addEventListener('change', function () {
        var f = file.files[0]; state.images = []; imgInfo.textContent = ''; if (!f) return;
        if (f.size > 2.5 * 1024 * 1024) { App.toast('Ảnh quá lớn (tối đa 2,5MB).', 'err'); file.value = ''; return; }
        var rd = new FileReader(); rd.onload = function () { var s = String(rd.result); state.images = [{ mime: f.type, base64: s.slice(s.indexOf(',') + 1) }]; imgInfo.textContent = 'Đã đính kèm: ' + f.name; }; rd.readAsDataURL(f);
      });
      var buttons = [];
      function send(action) {
        if (App.requireAuth && !App.requireAuth('Đăng nhập hoặc đăng ký tài khoản để trò chuyện với Gia sư AI.', '/tutor')) return;
        if (state.busy) return; var text = ta.value.trim();
        if (action === 'ocr' && !state.images.length) { App.toast('Hãy đính kèm ảnh đề trước.', 'err'); return; }
        if (!qid && !text && !state.images.length && action !== 'free') { App.toast('Hãy nhập đề bài hoặc câu hỏi trước.', 'err'); return; }
        if (!text && !qid && !state.images.length) { App.toast('Hãy nhập nội dung.', 'err'); return; }
        state.busy = true; buttons.forEach(function (b) { b.disabled = true; });
        var label = text || (QUICK.filter(function (x) { return x[0] === action; })[0] || [0, ''])[1]; addMsg('user', label + (state.images.length ? '\n\n*(kèm ảnh)*' : ''));
        var wait = typing();
        var body = { text: text, action: action, questionId: qid, lessonCode: q.lesson || null, conversationId: state.conversationId, calculatorModel: model.value, images: state.images, history: state.history };
        App.post('/api/tutor/ask', body).then(function (r) {
          wait.remove(); addMsg('assistant', r.answer, r.meta); state.conversationId = r.conversationId; state.history.push({ role: 'user', content: label }, { role: 'assistant', content: r.answer });
          ta.value = ''; grow(); state.images = []; file.value = ''; imgInfo.textContent = '';
        }).catch(function (e) { wait.remove(); var box = h('div', { class: 'alert bad', role: 'alert', style: { alignSelf: 'stretch' } }, h('b', null, e.status === 0 ? 'Mất kết nối. ' : 'Gia sư chưa trả lời được. '), e.message, h('div', { style: { marginTop: '10px' } }, h('button', { class: 'btn sm', type: 'button', onclick: function () { box.remove(); send(action); } }, App.icon('refresh'), 'Thử lại'))); chat.appendChild(box); chat.scrollTop = chat.scrollHeight; }).then(function () { state.busy = false; buttons.forEach(function (b) { b.disabled = false; }); });
      }
      var PRIMARY_KEYS = ['hint', 'zero', 'error', 'casio'];
      var quick = h('div', { class: 'quick' });
      QUICK.filter(function (x) { return PRIMARY_KEYS.indexOf(x[0]) >= 0; }).forEach(function (x) {
        var b = h('button', { class: 'btn', type: 'button', onclick: function () { send(x[0]); } }, x[1]);
        buttons.push(b); quick.appendChild(b);
      });
      var moreSel = h('select', { 'aria-label': 'Thêm cách hỏi', style: { width: 'auto', minHeight: '40px', padding: '6px 32px 6px 12px', borderRadius: '999px', fontSize: '.85rem', flex: 'none' }, onchange: function () { var v = moreSel.value; moreSel.value = ''; if (v) send(v); } },
        h('option', { value: '' }, 'Thêm cách hỏi…'),
        QUICK.filter(function (x) { return PRIMARY_KEYS.indexOf(x[0]) < 0; }).map(function (x) { return h('option', { value: x[0] }, x[1]); }));
      buttons.push(moreSel); quick.appendChild(moreSel);
      var sendBtn = h('button', { class: 'btn pri send', type: 'button', 'aria-label': 'Gửi', onclick: function () { send('free'); } }, App.icon('send')); buttons.push(sendBtn);
      ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send('free'); } });
      var attach = h('button', { class: 'btn att', type: 'button', title: 'Đính kèm ảnh đề (tối đa 2,5 MB)', 'aria-label': 'Đính kèm ảnh đề', onclick: function () { if (App.requireAuth && !App.requireAuth('Đăng nhập hoặc đăng ký để gửi ảnh đề bài cho Gia sư AI.', '/tutor')) return; file.click(); } }, App.icon('clip'));
      var main = h('div', { class: 'card chatcard' }, chat, quick,
        h('div', { class: 'composer' }, file, h('div', { class: 'box' }, attach, ta, sendBtn),
          h('div', { class: 'row sp' }, h('span', { class: 'note' }, 'Ctrl+Enter để gửi · AI chỉ mang tính tham khảo, luôn đối chiếu với lời giải đã kiểm chứng.'), imgInfo)));
      var hist = h('div', { class: 'col' }, h('h3', null, 'Lịch sử'));
      if (!convs.length) hist.appendChild(h('div', { class: 'small muted' }, 'Chưa có.'));
      convs.slice(0, 10).forEach(function (c) { hist.appendChild(h('button', { class: 'btn sm', type: 'button', style: { justifyContent: 'flex-start', textAlign: 'left' }, onclick: function () {
        App.get('/api/conversations/' + c.id).then(function (r) { App.clear(chat); state.conversationId = c.id; state.history = []; r.messages.forEach(function (m) { addMsg(m.role, m.content, m.meta); }); });
      } }, c.title)); });
      if (convs.length) hist.appendChild(h('button', { class: 'btn sm bad', onclick: function () { App.modal('Xóa toàn bộ lịch sử?', h('p', null, 'Không thể khôi phục.'), [{ label: 'Hủy' }, { label: 'Xóa', cls: 'bad', onclick: function (c) { App.api('DELETE', '/api/me/history').then(function () { c(); App.render(); }); } }]); } }, 'Xóa lịch sử'));
      side.appendChild(hist);
      var two = h('div', { class: 'exam-layout tutor-l' }, main, side); root.appendChild(two);
      if (q.action && qid && ai && ai.ready) setTimeout(function () { send(q.action); }, 100);
      return root;
    });
  });
})();
