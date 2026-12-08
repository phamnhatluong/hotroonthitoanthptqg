(function () {
  'use strict';
  var h = App.h;
  var QUICK = [['hint', 'Gợi ý từng bước'], ['concept', 'Giải thích khái niệm'], ['trap_matrix', 'Ma trận bẫy & ôn chương'], ['ocr', 'Đọc đề từ ảnh'], ['zero', 'Mất gốc: từ con số 0'], ['standard', 'Lời giải chuẩn'], ['quick', 'Giải nhanh'], ['multi', 'Nhiều phương pháp'], ['error', 'Phân tích lỗi sai'], ['verify', 'Kiểm tra đáp án'], ['similar', 'Tự luyện (câu tương tự)'], ['casio', 'Hướng dẫn bấm Casio'], ['explain_step', 'Giải thích bước này']];

  function fmtNum(n) {
    return String(Math.round((Number(n) || 0) * 100) / 100).replace('.', ',');
  }

  function compressStandalonePhoto(file) {
    if (App.compressPhotoFile) return App.compressPhotoFile(file, 1400, 0.82);
    return new Promise(function (resolve, reject) {
      var rd = new FileReader();
      rd.onload = function () {
        var s = String(rd.result || '');
        var idx = s.indexOf(',');
        resolve({ mime: file.type || 'image/jpeg', base64: idx >= 0 ? s.slice(idx + 1) : s, dataUrl: s });
      };
      rd.onerror = function () { reject(new Error('Không đọc được ảnh.')); };
      rd.readAsDataURL(file);
    });
  }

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
      if (!u && App.authNoticeBanner) root.appendChild(App.authNoticeBanner('Bạn đang xem giao diện Gia sư AI & Chấm tự luận. Đăng nhập hoặc đăng ký để hỏi bài, gửi ảnh đề bài và chấm bài tự luận từng câu.', '/tutor'));
      root.appendChild(h('div', { class: 'page-head' },
        h('div', null,
          h('h1', null, 'Gia sư AI & Chấm tự luận'),
          h('p', { class: 'muted' }, 'Giải từng bước chuẩn EduSkills-VN, phân tích ma trận bẫy, hoặc chụp ảnh bài tự luận theo từng câu để AI chấm điểm ngay.')
        )
      ));

      var activeMode = (q.tab === 'essay-grade' || q.mode === 'essay') ? 'essay-grade' : 'chat';
      var chatWrap = h('div', { hidden: activeMode !== 'chat' });
      var essayWrap = h('div', { hidden: activeMode !== 'essay-grade' });

      var modeSeg = App.seg([
        ['chat', 'Gia sư AI (EduSkills-VN)'],
        ['essay-grade', 'Chấm tự luận từng câu (Chụp ảnh)']
      ], activeMode, function (m) {
        activeMode = m;
        chatWrap.hidden = m !== 'chat';
        essayWrap.hidden = m !== 'essay-grade';
      }, 'Chọn chế độ Gia sư AI');
      root.appendChild(h('div', { style: { marginBottom: '14px' } }, modeSeg));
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
      var PRIMARY_KEYS = ['hint', 'zero', 'error', 'trap_matrix', 'casio'];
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
      var two = h('div', { class: 'exam-layout tutor-l' }, main, side);
      chatWrap.appendChild(two);
      root.appendChild(chatWrap);
      root.appendChild(essayWrap);

      // =====================================================================
      // CHẾ ĐỘ 2: CHẤM TỰ LUẬN THEO TỪNG CÂU (CHỤP ẢNH BÀI LÀM VIẾT TAY)
      // =====================================================================
      var essayItems = [{ no: 1, maxPoints: 1.0, stem: '', promptImages: [], answerText: '', studentImages: [], result: null, busy: false, error: '' }];
      var essaySummaryEl = h('div', { class: 'card row sp', style: { marginBottom: '12px', gap: '10px', flexWrap: 'wrap' } });
      var essayListEl = h('div', { class: 'col', style: { gap: '14px' } });
      essayWrap.appendChild(essaySummaryEl);
      essayWrap.appendChild(essayListEl);

      function gradeOneEssayItem(item) {
        if (App.requireAuth && !App.requireAuth('Đăng nhập hoặc đăng ký để sử dụng Gia sư AI chấm ảnh tự luận.', '/tutor?tab=essay-grade')) return Promise.resolve();
        if (!item.studentImages.length && item.answerText.trim().length < 2) {
          App.toast('Câu ' + item.no + ': Hãy chụp hoặc chọn ít nhất 1 ảnh bài làm trước khi chấm.', 'err');
          return Promise.resolve();
        }
        item.busy = true;
        item.error = '';
        renderEssayStudio();
        return App.post('/api/nd/ai-grade-standalone', {
          questionNo: item.no,
          maxPoints: item.maxPoints,
          stem: item.stem,
          promptImages: item.promptImages.map(function (im) { return { mime: im.mime, base64: im.base64 }; }),
          answerText: item.answerText,
          studentImages: item.studentImages.map(function (im) { return { mime: im.mime, base64: im.base64 }; })
        }).then(function (res) {
          item.busy = false;
          item.result = res;
          renderEssayStudio();
          App.toast('Đã chấm xong Câu ' + item.no + ': ' + fmtNum(res.score) + '/' + fmtNum(res.maxPoints) + ' điểm!', 'ok');
        }).catch(function (err) {
          item.busy = false;
          item.error = (err && err.message) || 'Không chấm được câu này.';
          renderEssayStudio();
          App.toast(item.error, 'err');
        });
      }

      function renderEssayStudio() {
        App.clear(essaySummaryEl);
        App.clear(essayListEl);

        var totalMax = essayItems.reduce(function (s, it) { return s + (Number(it.maxPoints) || 1); }, 0);
        var gradedItems = essayItems.filter(function (it) { return !!it.result; });
        var totalScore = gradedItems.reduce(function (s, it) { return s + (Number(it.result.score) || 0); }, 0);
        var readyCount = essayItems.filter(function (it) { return it.studentImages.length > 0 || it.answerText.trim().length >= 2; }).length;

        essaySummaryEl.appendChild(h('div', { class: 'col', style: { gap: '2px' } },
          h('b', null, 'Chấm tự luận từng câu bằng ảnh chụp (' + gradedItems.length + '/' + essayItems.length + ' câu đã chấm)'),
          h('span', { class: 'small muted' }, 'Tổng điểm hiện tại: ' + fmtNum(totalScore) + ' / ' + fmtNum(totalMax) + ' điểm · Chỉ cần chụp ảnh bài viết tay cho từng câu (hỗ trợ tối đa 2 trang/câu).')
        ));
        essaySummaryEl.appendChild(h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } },
          h('button', {
            type: 'button',
            class: 'btn sm',
            onclick: function () {
              essayItems.push({ no: essayItems.length + 1, maxPoints: 1.0, stem: '', promptImages: [], answerText: '', studentImages: [], result: null, busy: false, error: '' });
              renderEssayStudio();
            }
          }, App.icon('plus'), 'Thêm câu tự luận'),
          h('button', {
            type: 'button',
            class: 'btn sm pri',
            disabled: readyCount === 0 || null,
            onclick: function () {
              var queue = essayItems.filter(function (it) { return it.studentImages.length > 0 || it.answerText.trim().length >= 2; });
              var ch = Promise.resolve();
              queue.forEach(function (it) { ch = ch.then(function () { return gradeOneEssayItem(it); }); });
            }
          }, App.icon('sparkles'), 'Chấm tất cả câu đã có ảnh (' + readyCount + ')')
        ));

        var isCoarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

        essayItems.forEach(function (item, idx) {
          item.no = idx + 1;
          var card = h('section', { class: 'card col', style: { gap: '12px' } });

          var ptsSel = h('select', {
            'aria-label': 'Điểm tối đa Câu ' + item.no,
            style: { width: 'auto', minHeight: '36px' },
            onchange: function () { item.maxPoints = Number(ptsSel.value) || 1.0; renderEssayStudio(); }
          }, [0.5, 0.75, 1.0, 1.5, 2.0, 2.5, 3.0].map(function (v) {
            return h('option', { value: v, selected: Math.abs(item.maxPoints - v) < 0.01 || null }, 'Thang ' + fmtNum(v) + ' điểm');
          }));

          card.appendChild(h('div', { class: 'row sp', style: { gap: '8px', flexWrap: 'wrap' } },
            h('div', { class: 'row', style: { gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
              h('h3', { style: { margin: 0 } }, 'Câu ' + item.no),
              ptsSel,
              item.result ? h('span', { class: 'tag ' + (item.result.fraction >= 0.5 ? 'ok' : 'warn') }, fmtNum(item.result.score) + ' / ' + fmtNum(item.result.maxPoints) + 'đ (' + Math.round(item.result.fraction * 100) + '%)') : null
            ),
            essayItems.length > 1 ? h('button', {
              type: 'button',
              class: 'btn sm',
              onclick: function () {
                essayItems.splice(idx, 1);
                renderEssayStudio();
              }
            }, App.icon('x'), 'Xóa câu') : null
          ));

          // Ảnh & văn bản đề bài (tùy chọn)
          var promptTa = h('textarea', {
            rows: 2,
            value: item.stem,
            placeholder: 'Dán/nhập đề bài Câu ' + item.no + ' (hoặc chụp ảnh đề bài bên cạnh nếu không muốn gõ)…',
            oninput: function () { item.stem = promptTa.value; }
          });
          var promptCamInp = h('input', { type: 'file', accept: 'image/*', capture: 'environment', style: { display: 'none' } });
          var promptFileInp = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
          function handlePromptFiles(fl) {
            var arr = Array.prototype.slice.call(fl || []).slice(0, 1);
            if (!arr.length) return;
            compressStandalonePhoto(arr[0]).then(function (p) {
              item.promptImages = [p];
              renderEssayStudio();
            }).catch(function (e) { App.toast(e.message, 'err'); });
          }
          promptCamInp.addEventListener('change', function () { handlePromptFiles(promptCamInp.files); promptCamInp.value = ''; });
          promptFileInp.addEventListener('change', function () { handlePromptFiles(promptFileInp.files); promptFileInp.value = ''; });

          var promptThumbBox = h('div', { class: 'essay-thumbs', hidden: item.promptImages.length === 0 });
          item.promptImages.forEach(function (im, pi) {
            var src = im.dataUrl || ('data:' + (im.mime || 'image/jpeg') + ';base64,' + im.base64);
            promptThumbBox.appendChild(h('div', { class: 'essay-thumb-card' },
              h('img', { src: src, alt: 'Đề câu ' + item.no, onclick: function () { App.openImageZoomModal && App.openImageZoomModal(src, 'Ảnh đề Câu ' + item.no); } }),
              h('div', { class: 'essay-thumb-bar' },
                h('span', null, 'Đề #' + (pi + 1)),
                h('button', { type: 'button', class: 'essay-thumb-rm', onclick: function () { item.promptImages.splice(pi, 1); renderEssayStudio(); } }, App.icon('x'))
              )
            ));
          });

          card.appendChild(h('div', { class: 'col', style: { gap: '6px' } },
            h('div', { class: 'row sp', style: { gap: '8px', flexWrap: 'wrap' } },
              h('span', { class: 'small muted', style: { fontWeight: 600 } }, 'Đề bài câu ' + item.no + ' (gõ chữ hoặc chụp ảnh đề)'),
              h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } },
                h('button', { type: 'button', class: 'btn sm', onclick: function () { promptFileInp.click(); } }, App.icon('image'), 'Ảnh đề bài'),
                promptCamInp, promptFileInp
              )
            ),
            promptTa,
            promptThumbBox
          ));

          // Ảnh bài làm tự luận viết tay (trọng tâm)
          var stuCamInp = h('input', { type: 'file', accept: 'image/*', capture: 'environment', style: { display: 'none' } });
          var stuGalInp = h('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' } });
          function handleStuFiles(fl) {
            var arr = Array.prototype.slice.call(fl || []).slice(0, 2);
            if (!arr.length) return;
            Promise.all(arr.map(compressStandalonePhoto)).then(function (list) {
              list.forEach(function (p) {
                if (item.studentImages.length >= 2) item.studentImages[1] = p;
                else item.studentImages.push(p);
              });
              renderEssayStudio();
              App.toast('Đã gắn ảnh bài làm Câu ' + item.no + '!', 'ok');
            }).catch(function (e) { App.toast(e.message, 'err'); });
          }
          stuCamInp.addEventListener('change', function () { handleStuFiles(stuCamInp.files); stuCamInp.value = ''; });
          stuGalInp.addEventListener('change', function () { handleStuFiles(stuGalInp.files); stuGalInp.value = ''; });

          var stuThumbs = h('div', { class: 'essay-thumbs', hidden: item.studentImages.length === 0 });
          item.studentImages.forEach(function (im, si) {
            var src = im.dataUrl || ('data:' + (im.mime || 'image/jpeg') + ';base64,' + im.base64);
            stuThumbs.appendChild(h('div', { class: 'essay-thumb-card' },
              h('img', { src: src, alt: 'Bài làm Câu ' + item.no + ' trang ' + (si + 1), onclick: function () { App.openImageZoomModal && App.openImageZoomModal(src, 'Bài làm Câu ' + item.no + ' · Trang ' + (si + 1)); } }),
              h('div', { class: 'essay-thumb-bar' },
                h('span', null, 'Trang ' + (si + 1)),
                h('button', { type: 'button', class: 'essay-thumb-rm', onclick: function () { item.studentImages.splice(si, 1); renderEssayStudio(); } }, App.icon('x'))
              )
            ));
          });

          var noteTa = h('textarea', {
            rows: 2,
            value: item.answerText,
            placeholder: 'Ghi chú bổ sung nếu cần (không bắt buộc khi đã chụp ảnh vở)…',
            oninput: function () { item.answerText = noteTa.value; }
          });

          card.appendChild(h('div', { class: 'essay-photo-box' },
            h('div', { class: 'row sp', style: { gap: '8px', flexWrap: 'wrap' } },
              h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } },
                h('button', {
                  type: 'button',
                  class: 'btn sm pri',
                  onclick: function () {
                    if (isCoarse || !App.openCameraCaptureModal) stuCamInp.click();
                    else App.openCameraCaptureModal(function (p) {
                      if (item.studentImages.length >= 2) item.studentImages[1] = p;
                      else item.studentImages.push(p);
                      renderEssayStudio();
                      App.toast('Đã chụp ảnh bài làm Câu ' + item.no + '!', 'ok');
                    }, stuCamInp);
                  }
                }, App.icon('camera'), 'Chụp ảnh bài làm Câu ' + item.no),
                h('button', { type: 'button', class: 'btn sm', onclick: function () { stuGalInp.click(); } }, App.icon('image'), 'Chọn ảnh từ máy (tối đa 2 trang)'),
                stuCamInp, stuGalInp
              ),
              h('span', { class: 'small muted' }, 'Hoặc dán ảnh Ctrl+V thẳng vào thẻ câu này')
            ),
            stuThumbs
          ));
          card.appendChild(noteTa);

          card.addEventListener('paste', function (ev) {
            var items = ev.clipboardData && ev.clipboardData.items;
            if (!items) return;
            var imgFiles = [];
            for (var pi = 0; pi < items.length; pi++) {
              if (items[pi].type && items[pi].type.indexOf('image/') === 0) {
                var blob = items[pi].getAsFile();
                if (blob) imgFiles.push(blob);
              }
            }
            if (imgFiles.length) {
              ev.preventDefault();
              handleStuFiles(imgFiles);
            }
          });

          card.appendChild(h('div', { class: 'row sp', style: { gap: '8px', flexWrap: 'wrap' } },
            h('button', {
              type: 'button',
              class: 'btn pri',
              disabled: item.busy || null,
              onclick: function () { gradeOneEssayItem(item); }
            }, App.icon('sparkles'), item.busy ? ('Đang chấm Câu ' + item.no + '…') : ('Chấm Câu ' + item.no + ' bằng AI'))
          ));

          if (item.error) {
            card.appendChild(h('div', { class: 'alert bad', role: 'alert' }, item.error));
          }

          if (item.result) {
            var g = item.result;
            card.appendChild(h('div', { class: 'alert ' + (g.fraction >= 0.5 ? 'good' : 'warn'), 'aria-live': 'polite' },
              h('div', { class: 'row sp', style: { gap: '8px', flexWrap: 'wrap' } },
                h('b', null, 'Kết quả AI chấm Câu ' + item.no + ': ' + fmtNum(g.score) + ' / ' + fmtNum(g.maxPoints) + ' điểm (' + Math.round(g.fraction * 100) + '%)'),
                h('span', { class: 'small muted' }, g.model || 'gemini')
              ),
              g.transcribed ? h('div', { class: 'essay-ai-read' }, h('b', null, 'Đọc từ ảnh bài làm: '), App.mdInline(g.transcribed)) : null,
              (Array.isArray(g.stepBreakdown) && g.stepBreakdown.length) ? h('ul', { class: 'small', style: { margin: '6px 0 0 0', listStyle: 'none', paddingLeft: 0 } }, g.stepBreakdown.map(function (st) {
                var bt = st.status === 'ok' ? 'Đạt' : st.status === 'partial' ? 'Thiếu ý' : 'Sai';
                var bc = st.status === 'ok' ? 'ok' : st.status === 'partial' ? 'warn' : 'bad';
                return h('li', { style: { marginBottom: '4px' } }, h('span', { class: 'tag ' + bc, style: { marginRight: '6px' } }, bt), h('b', null, (st.step || 'Bước') + ': '), App.mdInline(st.note || ''));
              })) : null,
              g.comment ? h('div', { style: { marginTop: '6px' } }, App.mdInline(g.comment)) : null,
              (g.errors && g.errors.length) ? h('ul', { class: 'small', style: { margin: '6px 0 0 18px' } }, g.errors.map(function (er) { return h('li', null, App.mdInline(er)); })) : null,
              g.nextTip ? h('div', { class: 'small', style: { marginTop: '6px', paddingTop: '6px', borderTop: '1px dashed var(--line)' } }, h('b', null, 'Mẹo EduSkills-VN: '), App.mdInline(g.nextTip)) : null,
              h('div', { class: 'row', style: { gap: '8px', marginTop: '8px', flexWrap: 'wrap' } },
                h('button', {
                  type: 'button',
                  class: 'btn sm',
                  onclick: function () {
                    activeMode = 'chat';
                    modeSeg.querySelectorAll('button').forEach(function (b, bi) { b.setAttribute('aria-pressed', String(bi === 0)); });
                    chatWrap.hidden = false;
                    essayWrap.hidden = true;
                    ta.value = 'Giảng lại giúp em Câu ' + item.no + ':\n' + (item.stem || g.transcribed || '(Xem bài làm vừa chấm)') + '\nNhận xét lỗi vừa rồi: ' + (g.comment || '');
                    grow();
                    ta.focus();
                  }
                }, App.icon('bulb'), 'Hỏi Gia sư giảng lại câu này')
              )
            ));
          }

          essayListEl.appendChild(card);
        });
      }
      renderEssayStudio();

      if (q.action && qid && ai && ai.ready) setTimeout(function () { send(q.action); }, 100);
      return root;
    });
  });
})();
