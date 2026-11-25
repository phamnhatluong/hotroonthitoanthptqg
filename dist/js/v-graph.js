/* Công cụ "Vẽ & khảo sát đồ thị" (#/graph): nhập y = f(x) → vẽ đồ thị có cực trị, tiệm cận, giao trục, tâm đối xứng + bảng biến thiên. */
(function () {
  'use strict';
  var h = App.h, MG = window.MTGraph;
  var PRESETS = [
    ['Bậc ba', 'x^3-3x^2+2'], ['Bậc ba (tâm đối xứng)', '-2x^3+3x^2+1'], ['Bậc bốn trùng phương', 'x^4-2x^2-3'], ['(ax+b)/(cx+d)', '(2x+1)/(x-1)'],
    ['(ax²+bx+c)/(dx+e)', '(x^2-3x+3)/(x-2)'], ['Phân thức có cực trị', '(-x^2+2x+2)/(x-3)'], ['Hai tiệm cận đứng', '(x+1)/(x^2-4)'],
  ];
  var interval = function (lo, hi) { return '(' + MG.str(lo) + '; ' + MG.str(hi) + ')'; };

  function results(r) {
    var box = h('div', { class: 'col', style: { gap: '12px' } });
    box.appendChild(h('div', { class: 'card' }, App.figure(r.figure), h('div', { class: 'small muted', style: { marginTop: '6px' } }, 'Chấm đỏ: cực trị, giao trục, tâm đối xứng I · Nét đứt: tiệm cận.')));
    var items = [];
    var dom = r.poles.length ? 'ℝ \\ {' + r.poles.map(MG.str).join('; ') + '}' : 'ℝ';
    items.push(['Tập xác định', dom]);
    var mono = r.mono.filter(function (m, i, a) { return true; }).map(function (m) { return (m.dir === 'inc' ? 'Đồng biến' : 'Nghịch biến') + ' trên ' + interval(m.lo, m.hi); });
    items.push(['Đơn điệu', mono.length ? mono.join(' · ') : 'Không xác định được']);
    items.push(['Cực trị', r.crit.length ? r.crit.map(function (c) { return (c.kind === 'max' ? 'Cực đại' : 'Cực tiểu') + ' tại x = ' + MG.str(c.x) + ', y = ' + MG.str(c.y); }).join(' · ') : 'Hàm số không có cực trị']);
    var as = [];
    var addA = function (t) { if (as.indexOf(t) < 0) as.push(t); };
    r.poleInfo.forEach(function (p) { addA('TCĐ: x = ' + MG.str(p.x) + ' (lim x→' + MG.str(p.x) + '⁻ y = ' + MG.str(p.left) + '; lim x→' + MG.str(p.x) + '⁺ y = ' + MG.str(p.right) + ')'); });
    var sameH = r.left.kind === 'horizontal' && r.right.kind === 'horizontal' && r.left.y === r.right.y;
    if (sameH) addA('TCN: y = ' + MG.str(r.left.y) + ' (lim x→±∞ y = ' + MG.str(r.left.y) + ')');
    (sameH ? [[r.left, '−∞', true], [r.right, '+∞', true]] : [[r.left, '−∞'], [r.right, '+∞']]).forEach(function (pair) {
      var b = pair[0], side = pair[1];
      if (b.kind === 'horizontal' && !pair[2]) addA('TCN: y = ' + MG.str(b.y) + ' (lim x→' + side + ' y = ' + MG.str(b.y) + ')');
      if (b.kind === 'slant') addA('TCX: y = ' + (b.m === 1 ? '' : b.m === -1 ? '−' : MG.str(b.m)) + 'x' + (b.n === 0 ? '' : (b.n < 0 ? ' − ' : ' + ') + MG.str(Math.abs(b.n))));
    });
    items.push(['Tiệm cận', as.length ? h('div', null, as.map(function (t) { return h('div', { style: { marginBottom: '3px' } }, t); })) : 'Không có tiệm cận']);
    items.push(['Giao với trục', 'Oy: ' + (r.yint === null ? 'không cắt' : '(0; ' + MG.str(r.yint) + ')') + ' · Ox: ' + (r.roots.length ? r.roots.map(function (x) { return '(' + MG.str(x) + '; 0)'; }).join(', ') : 'không cắt')]);
    items.push(['Đối xứng', (r.center ? 'Tâm đối xứng I(' + MG.str(r.center.x) + '; ' + MG.str(r.center.y) + ')' : r.even ? 'Hàm số chẵn: đồ thị đối xứng qua trục Oy' : 'Không phát hiện tâm/trục đối xứng')]);
    var tb = h('table', { class: 't' }, h('tbody', null, items.map(function (it) { return h('tr', null, h('th', { style: { textAlign: 'left', whiteSpace: 'nowrap', verticalAlign: 'top' } }, it[0]), h('td', null, it[1])); })));
    box.appendChild(h('div', { class: 'card' }, h('h2', { style: { marginTop: 0 } }, 'Kết quả khảo sát'), h('div', { class: 'tbl-wrap' }, tb)));
    if (r.bbt) box.appendChild(h('div', { class: 'card' }, h('h2', { style: { marginTop: 0 } }, 'Bảng biến thiên'), App.figure(r.bbt)));
    box.appendChild(h('div', { class: 'small muted' }, 'Kết quả được tính bằng số (làm tròn về số đẹp khi sai số rất nhỏ). Hãy đối chiếu bằng đạo hàm khi làm bài tự luận.'));
    return box;
  }

  App.route('/graph', function (p, q) {
    var root = h('div'), out = h('div', { 'aria-live': 'polite' });
    var inp = h('input', { type: 'text', value: (q && q.f) || 'x^3-3x^2+2', 'aria-label': 'Hàm số y = f(x)', autocomplete: 'off', spellcheck: 'false', style: { fontFamily: 'ui-monospace, monospace', fontSize: '1.05rem' } });
    function draw() {
      App.clear(out);
      try { out.appendChild(results(MG.analyze(inp.value))); } catch (e) { out.appendChild(h('div', { class: 'alert bad', role: 'alert' }, e.message)); }
    }
    var go = h('button', { class: 'btn pri lg', type: 'button', onclick: draw }, 'Vẽ & khảo sát');
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') draw(); });
    var pres = h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } });
    PRESETS.forEach(function (x) { pres.appendChild(h('button', { class: 'btn sm', type: 'button', onclick: function () { inp.value = x[1]; draw(); } }, x[0])); });
    root.appendChild(h('div', { class: 'page-head' }, h('div', null, h('h1', { style: { margin: 0 } }, 'Vẽ & khảo sát đồ thị'), h('p', { class: 'muted', style: { margin: '4px 0 0' } }, 'Nhập hàm số trong đề cương: bậc ba, bậc bốn trùng phương, (ax+b)/(cx+d), (ax²+bx+c)/(dx+e)…'))));
    root.appendChild(h('div', { class: 'card col', style: { gap: '10px' } },
      h('label', { class: 'small', style: { fontWeight: 700 } }, 'y = f(x)', inp), h('div', { class: 'small muted' }, 'Gõ: x^3 - 3x + 1 · (2x+1)/(x-1) · (x^2-3x+3)/(x-2). Dùng ^ cho lũy thừa, / cho phân số.'), pres, h('div', null, go)));
    root.appendChild(h('div', { style: { marginTop: '14px' } }, out));
    draw();
    return root;
  }, { auth: true });
})();
