(function () {
  'use strict';
  var h = App.h;

  App.verifyBadge = function (v) {
    if (!v) return h('span', { class: 'tag warn' }, 'Chưa có kết quả kiểm chứng');
    var ok = v.status === 'verified';
    return h('span', { class: 'tag ' + (ok ? 'ok' : 'warn'), title: v.method || '' }, ok ? App.icon('check') : v.status === 'failed' ? App.icon('x') : null, ok ? 'Đã kiểm chứng tự động' : v.status === 'failed' ? 'Kiểm chứng không đạt' : 'Chưa kiểm chứng được');
  };

  /** Hiển thị lời giải 7 bước (+ khối Casio nếu có). */
  App.solutionView = function (reveal, opts) {
    opts = opts || {};
    var box = h('div', { class: 'steps' });
    if (!reveal || !reveal.solution) return h('div', { class: 'muted' }, 'Chưa có lời giải.');
    var head = h('div', { class: 'row sp' }, h('div', { class: 'row' }, App.verifyBadge(reveal.verification), reveal.verification && reveal.verification.method ? h('span', { class: 'small muted' }, 'Cách kiểm chứng: ', App.mdInline(reveal.verification.method)) : null),
      h('button', { class: 'btn sm', type: 'button', onclick: function () { var ds = box.querySelectorAll('details'); if (!ds.length) return; var open = !ds[0].open; ds.forEach(function (d) { d.open = open; }); } }, 'Mở/đóng tất cả'));
    box.appendChild(head);
    reveal.solution.forEach(function (s) {
      var d = h('details', { open: s.no === 4 }, h('summary', null, h('span', { class: 'n' }, s.no), h('span', null, s.title)), h('div', { class: 'body' }, App.md(s.md)));
      if (s.casioGuide) d.querySelector('.body').appendChild(h('p', null, h('a', { class: 'btn sm', href: '#/casio?code=' + encodeURIComponent(s.casioGuide) }, 'Xem hướng dẫn Casio (chưa thử trên máy thật)')));
      box.appendChild(d);
    });
    if (reveal.finalMd) box.appendChild(h('div', { class: 'final', role: 'note' }, h('b', null, 'Kết luận – đáp án: '), App.mdInline(reveal.finalMd)));
    return box;
  };

  /**
   * item: {position, points, question, saved}
   * opts: {readOnly, onChange(answer), onFlag(flag), hints, result:{answer,correct,score,reveal}, onAsk(question), onReport(question)}
   */
  App.questionBlock = function (item, opts) {
    opts = opts || {}; var q = item.question; var res = opts.result || null;
    var ans = (item.saved && item.saved.answer) || (res && res.answer) || null;
    var flagged = !!(item.saved && item.saved.flagged);
    var el = h('section', { class: 'qwrap card', id: 'q' + (item.position || q.id), 'aria-label': 'Câu ' + (item.position || '') });
    var flagBtn = null;
    function changed() { if (opts.onChange) opts.onChange(ans); }
    var head = h('div', { class: 'qhead' }, item.position ? h('b', null, 'Câu ' + item.position) : null, h('span', { class: 'tag' }, App.TYPES[q.type]), h('span', { class: 'tag acc' }, App.LEVELS[q.level]), item.points ? h('span', { class: 'tag' }, item.points + ' đ') : null);
    if (opts.onFlag && !opts.readOnly) { flagBtn = h('button', { class: 'btn sm', type: 'button', 'aria-pressed': String(flagged), onclick: function () { flagged = !flagged; flagBtn.setAttribute('aria-pressed', String(flagged)); App.clear(flagBtn).appendChild(App.icon('flag')); flagBtn.appendChild(document.createTextNode(flagged ? ' Đã đánh dấu' : ' Đánh dấu xem lại')); flagBtn.classList.toggle('warn', flagged); opts.onFlag(flagged); } }, App.icon('flag'), flagged ? ' Đã đánh dấu' : ' Đánh dấu xem lại'); if (flagged) flagBtn.classList.add('warn'); flagBtn.style.marginLeft = 'auto'; head.appendChild(flagBtn); }
    el.appendChild(head);
    el.appendChild(App.md(q.stem, 'qstem'));
    var fig = App.figure(q.figure); if (fig) el.appendChild(fig);
    var area = h('div'); el.appendChild(area);
    var rv = res && res.reveal;

    if (q.type === 'mcq') {
      var btns = [];
      q.options.forEach(function (o, i) {
        var b = h('button', { class: 'opt', type: 'button', 'aria-pressed': String(!!ans && ans.choice === i), disabled: opts.readOnly || null, onclick: function () {
          ans = { choice: i }; btns.forEach(function (x, j) { x.setAttribute('aria-pressed', String(j === i)); }); changed();
        } }, h('span', { class: 'L' }, 'ABCD'[i]), h('span', null, App.mdInline(o.text)));
        if (rv) { if (rv.correct === i) b.classList.add('right'); else if (ans && ans.choice === i) b.classList.add('wrong'); }
        btns.push(b); area.appendChild(b);
      });
    } else if (q.type === 'tf') {
      var vals = (ans && ans.values) ? ans.values.slice() : [null, null, null, null];
      ans = { values: vals };
      q.statements.forEach(function (st, i) {
        var segs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Ý ' + 'abcd'[i] });
        var bT = h('button', { type: 'button', 'aria-pressed': String(vals[i] === true), disabled: opts.readOnly || null, onclick: function () { vals[i] = true; bT.setAttribute('aria-pressed', 'true'); bF.setAttribute('aria-pressed', 'false'); changed(); } }, 'Đúng');
        var bF = h('button', { type: 'button', 'aria-pressed': String(vals[i] === false), disabled: opts.readOnly || null, onclick: function () { vals[i] = false; bF.setAttribute('aria-pressed', 'true'); bT.setAttribute('aria-pressed', 'false'); changed(); } }, 'Sai');
        segs.appendChild(bT); segs.appendChild(bF);
        var row = h('div', { class: 'tfrow' }, h('div', null, h('b', null, 'abcd'[i] + ') '), App.mdInline(st.text)), segs);
        area.appendChild(row);
        if (rv && rv.statements) {
          var t = rv.statements[i]; var ok = vals[i] === t.truth;
          area.appendChild(h('div', { class: 'small ' + (ok ? '' : 'muted'), style: { paddingBottom: '6px' } }, h('span', { class: 'tag ' + (ok ? 'ok' : 'bad') }, (ok ? 'Đúng: ' : 'Chưa đúng: ') + 'ý này ' + (t.truth ? 'ĐÚNG' : 'SAI')), ' ', App.mdInline(t.explain || '')));
        }
      });
    } else {
      var inp = q.type === 'essay' ? h('textarea', { 'aria-label': 'Bài làm', placeholder: 'Viết bài làm của bạn…' }) : h('input', { type: 'text', inputmode: 'text', enterkeyhint: 'done', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Đáp số', placeholder: 'Nhập đáp số (số thập phân dùng , hoặc .; phân số dạng a/b)' });
      inp.value = (ans && ans.text) || ''; if (opts.readOnly) inp.disabled = true;
      var timer = null;
      inp.addEventListener('input', function () { ans = { text: inp.value }; clearTimeout(timer); timer = setTimeout(changed, 500); });
      inp.addEventListener('blur', function () { if (ans) changed(); });
      area.appendChild(inp);
      if (rv && q.type === 'short') area.appendChild(h('p', null, res.correct ? h('span', { class: 'tag ok' }, 'Đúng') : h('span', { class: 'tag bad' }, 'Chưa đúng'), ' Đáp án: ', h('b', null, rv.answerDisplay || rv.answer)));
    }
    if (opts.hints && q.hints && q.hints.length) {
      var hbox = h('div', { class: 'col hintbox' }); var shown = 0;
      var hb = h('button', { class: 'btn sm', type: 'button', onclick: function () { if (shown < q.hints.length) { hbox.appendChild(h('div', { class: 'alert warn' }, h('b', null, 'Gợi ý ' + (shown + 1) + ': '), App.mdInline(q.hints[shown]))); shown++; if (shown >= q.hints.length) hb.disabled = true; } } }, App.icon('bulb'), 'Xem gợi ý');
      el.appendChild(h('div', null, hb, hbox));
    }
    if (res) {
      var sc = res.score;
      el.appendChild(h('div', { class: 'row', style: { marginTop: '8px' } }, res.correct === null ? h('span', { class: 'tag warn' }, 'Tự chấm') : h('span', { class: 'tag ' + (res.correct ? 'ok' : 'bad') }, res.correct ? 'Đúng' : (sc > 0 ? 'Đúng một phần' : 'Sai')), sc !== null && sc !== undefined ? h('span', { class: 'tag' }, (Math.round(sc * 100) / 100) + '/' + item.points + ' điểm') : null));
      if (rv) {
        var det = h('details', { class: 'acc-d', style: { marginTop: '12px' } }, h('summary', null, 'Xem lời giải chi tiết'), h('div', { class: 'body' }, App.solutionView(rv))); el.appendChild(det);
      }
    }
    var acts = h('div', { class: 'row', style: { marginTop: '8px' } });
    if (opts.onAsk) acts.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { opts.onAsk(q); } }, App.icon('chat'), 'Hỏi gia sư về câu này'));
    if (opts.onReport) acts.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { App.reportDialog(q.id); } }, App.icon('alert'), 'Báo lỗi câu hỏi'));
    if (acts.childNodes.length) el.appendChild(acts);
    return { el: el, getAnswer: function () { return ans; }, isFlagged: function () { return flagged; } };
  };

  App.reportDialog = function (qid) {
    var kind = h('select', null, h('option', { value: 'question' }, 'Đề bài/đáp án sai'), h('option', { value: 'solution' }, 'Lời giải sai hoặc khó hiểu'), h('option', { value: 'casio' }, 'Hướng dẫn Casio sai'), h('option', { value: 'other' }, 'Khác'));
    var msg = h('textarea', { placeholder: 'Mô tả ngắn lỗi bạn thấy…' });
    App.modal('Báo lỗi câu hỏi', h('div', null, App.field('Loại lỗi', kind), App.field('Mô tả', msg)), [
      { label: 'Hủy' },
      { label: 'Gửi', cls: 'pri', onclick: function (close) { App.post('/api/reports', { questionId: qid, kind: kind.value, message: msg.value }).then(function () { App.toast('Đã gửi báo lỗi. Cảm ơn bạn!', 'ok'); close(); }).catch(function (e) { App.toast(e.message, 'err'); }); } },
    ]);
  };
})();
