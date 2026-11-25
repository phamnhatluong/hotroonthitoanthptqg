/* Trang "Mô phỏng Casio": máy tính khoa học mô phỏng (không phải phần mềm của Casio). */
(function () {
  'use strict';
  var h = App.h, E = window.CasioEngine;

  var MODELS = {
    fx580vnx: { name: 'fx-580VN X (mô phỏng)', apps: ['Calculate', 'Complex', 'Base-N', 'Matrix', 'Vector', 'Statistics', 'Distribution', 'Table', 'Equation/Func', 'Inequality', 'Verify', 'Ratio'] },
    fx880btg: { name: 'fx-880BTG (mô phỏng)', apps: ['Calculate', 'Statistics', 'Distribution', 'Spreadsheet', 'Table', 'Equation', 'Inequality', 'Complex', 'Base-N', 'Matrix', 'Vector', 'Ratio', 'Math Box'] },
  };
  var IMPL = { 'Calculate': 'calc', 'Statistics': 'stats', 'Equation/Func': 'eq', 'Equation': 'eq', 'Table': 'table', 'Vector': 'vec' };
  var CASES = { calc: 'Calculate', stats: 'Statistics', eq: 'Equation', table: 'Table', vec: 'Vector' };

  function numList(s) { return String(s).split(/[\s,;]+/).filter(Boolean).map(function (t) { var v = E.evalLine(t); return v; }); }
  function pn(v) { var p = E.present(v); return p.exact || p.dec; }
  function frac(txt) { var m = /^(-?)(\d+)\/(\d+)$/.exec(txt); if (!m) return document.createTextNode(txt); return h('span', null, m[1], h('span', { class: 'sfrac' }, h('span', null, m[2]), h('span', null, m[3]))); }
  function cplx(r) { var re = +r.re.toPrecision(10), im = +r.im.toPrecision(10); if (!im) return E.fmtDec(re === 0 ? 0 : re); return (re ? E.fmtDec(re) + (im > 0 ? ' + ' : ' − ') : (im < 0 ? '−' : '')) + E.fmtDec(Math.abs(im)) + 'i'; }

  App.route('/casio-sim', function (p, q) {
    var S = { model: MODELS[q.model] ? q.model : ((App.state.user && App.state.user.calculatorModel) || 'fx580vnx'), app: q.app && CASES[q.app] ? q.app : 'calc', shift: false, angle: 'deg', toks: [], pos: 0, ans: 0, fresh: false, exact: true, last: null, err: null };
    if (!MODELS[S.model]) S.model = 'fx580vnx';
    var root = h('div');
    root.appendChild(h('h1', null, 'Mô phỏng máy tính Casio fx'));
    root.appendChild(h('div', { class: 'alert warn' }, h('b', null, 'Đây là mô phỏng gần đúng, không phải phần mềm của Casio. '), 'Chỉ mô phỏng KẾT QUẢ tính toán và bố cục phím tương tự; không tái hiện chính xác thao tác phím, màn hình hay giới hạn của máy thật. Vì vậy không thể dùng để xác minh chuỗi phím trong các hướng dẫn Casio (các hướng dẫn đó vẫn ở trạng thái "chưa thử trên máy thật"). ', h('a', { href: '#/casio' }, 'Xem hướng dẫn Casio')));
    var top = h('div', { class: 'row', style: { margin: '12px 0' } });
    var sel = h('select', { 'aria-label': 'Chọn máy', style: { maxWidth: '260px' } }, Object.keys(MODELS).map(function (k) { return h('option', { value: k, selected: k === S.model || null }, MODELS[k].name); }));
    top.appendChild(sel); root.appendChild(top);
    var body = h('div', { class: 'sim', tabindex: 0, 'aria-label': 'Máy tính mô phỏng (có thể gõ bằng bàn phím)' }); root.appendChild(body);

    function curExpr() { return S.toks.join(''); }
    function insert(t, isOp) {
      if (S.fresh) { if (isOp) { S.toks = ['Ans']; } else S.toks = []; S.pos = S.toks.length; S.fresh = false; }
      S.toks.splice(S.pos, 0, t); S.pos++; S.err = null;
    }
    function equals() {
      var ex = curExpr(); if (!ex) return;
      try { var v = E.evalLine(ex, { angle: S.angle, ans: S.ans }); S.ans = v; S.last = { expr: ex, v: v }; S.err = null; S.fresh = true; }
      catch (e) { S.err = e.message; S.last = { expr: ex, v: null }; }
    }
    function press(k) {
      var s = S.shift; S.shift = false;
      if (k.act) { k.act(s); return draw(); }
      var t = s && k.s ? k.s : k.t; if (t === undefined) return draw();
      insert(t, !!k.op); draw();
    }
    var ACTS = {
      shift: function () { S.shift = !S.shift; S.shiftKeep = true; },
      drg: function () { S.angle = S.angle === 'deg' ? 'rad' : 'deg'; },
      left: function () { S.pos = Math.max(0, S.pos - 1); S.fresh = false; },
      right: function () { S.pos = Math.min(S.toks.length, S.pos + 1); },
      menu: function () { S.app = 'menu'; },
      ac: function () { S.toks = []; S.pos = 0; S.err = null; S.last = null; S.fresh = false; },
      del: function () { if (S.fresh) { S.toks = []; S.pos = 0; S.fresh = false; return; } if (S.pos > 0) { S.toks.splice(S.pos - 1, 1); S.pos--; } S.err = null; },
      eq: function () { equals(); },
    };
    function K(label, t, o) { return Object.assign({ label: label, t: t }, o || {}); }
    var KEYS = [
      [{ label: 'SHIFT', cls: 'fn', act: function (s) { ACTS.shift(); S.shift = !s; } }, { label: 'DRG', cls: 'fn', act: ACTS.drg }, { label: '◀', cls: 'fn', act: ACTS.left }, { label: '▶', cls: 'fn', act: ACTS.right }, { label: 'MENU', cls: 'fn', act: ACTS.menu }],
      [K('sin', 'sin(', { s: 'asin(', sl: 'sin⁻¹', cls: 'fn' }), K('cos', 'cos(', { s: 'acos(', sl: 'cos⁻¹', cls: 'fn' }), K('tan', 'tan(', { s: 'atan(', sl: 'tan⁻¹', cls: 'fn' }), K('ln', 'ln(', { s: 'exp(', sl: 'eˣ', cls: 'fn' }), K('log', 'log(', { s: '10^(', sl: '10ˣ', cls: 'fn' })],
      [K('x²', '²', { s: '√(', sl: '√', cls: 'fn', op: 1 }), K('xʸ', '^', { s: '³', sl: 'x³', cls: 'fn', op: 1 }), K('(', '('), K(')', ')'), K('nCr', 'nCr', { s: 'nPr', sl: 'nPr', cls: 'fn' })],
      [K('Σ', 'Σ(', { cls: 'fn' }), K('∫', '∫(', { cls: 'fn' }), K('d/dx', 'd/dx(', { cls: 'fn' }), K('x', 'x', { s: '!', sl: 'x!', cls: 'fn' }), K('π', 'π', { s: 'ᴇ', sl: '×10ˣ', cls: 'fn' })],
      [K('7', '7'), K('8', '8'), K('9', '9'), { label: 'DEL', cls: 'op', act: ACTS.del }, { label: 'AC', cls: 'op', act: ACTS.ac }],
      [K('4', '4'), K('5', '5'), K('6', '6'), K('×', '×', { cls: 'op', op: 1 }), K('÷', '÷', { cls: 'op', op: 1 })],
      [K('1', '1'), K('2', '2'), K('3', '3'), K('+', '+', { cls: 'op', op: 1 }), K('−', '−', { cls: 'op', op: 1 })],
      [K('0', '0'), K('.', '.'), K('×10ˣ', 'ᴇ', { cls: 'fn' }), K('Ans', 'Ans', { cls: 'fn', op: 1 }), { label: '=', cls: 'eqk', act: ACTS.eq }],
    ];

    function lcdCalc() {
      var lcd = h('div', { class: 'lcd', 'aria-live': 'polite' });
      lcd.appendChild(h('div', { class: 'lcd-st' }, h('span', null, S.shift ? 'S' : ''), h('span', null, S.angle === 'deg' ? 'D' : 'R'), h('span', { class: 'grow' }), h('span', null, S.exact ? 'MathIO' : 'LineIO')));
      var line = h('div', { class: 'lcd-in' });
      var pre = S.toks.slice(0, S.pos).join(''), post = S.toks.slice(S.pos).join('');
      if (S.fresh && S.last) line.appendChild(document.createTextNode(S.last.expr)); else { line.appendChild(document.createTextNode(pre)); line.appendChild(h('span', { class: 'caret' }, '')); line.appendChild(document.createTextNode(post)); }
      lcd.appendChild(line);
      var res = h('div', { class: 'lcd-out' });
      if (S.err) res.appendChild(h('b', null, S.err)); else if (S.last && S.last.v !== null && S.fresh) { var pr = E.present(S.last.v); if (S.exact && pr.exact) res.appendChild(frac(pr.exact)); else res.appendChild(document.createTextNode(pr.dec)); }
      lcd.appendChild(res);
      return lcd;
    }
    function keypad() {
      var kp = h('div', { class: 'keys' });
      KEYS.forEach(function (row) { row.forEach(function (k) {
        var b = h('button', { type: 'button', class: 'key ' + (k.cls || ''), onclick: function () { press(k); } }, k.sl ? h('small', null, k.sl) : null, k.label);
        kp.appendChild(b);
      }); });
      return kp;
    }
    function menuScreen() {
      var m = h('div', { class: 'simapp' }, h('h3', null, 'MENU – ' + MODELS[S.model].name));
      var g = h('div', { class: 'simgrid' });
      MODELS[S.model].apps.forEach(function (a, i) {
        var id = IMPL[a];
        g.appendChild(h('button', { type: 'button', class: 'btn' + (id ? '' : ' dis'), disabled: id ? null : true, title: id ? '' : 'Chưa mô phỏng', onclick: function () { S.app = id; draw(); } }, '123456789ABCDEFG'.charAt(i) + ' ' + a));
      });
      m.appendChild(g); m.appendChild(h('p', { class: 'small muted' }, 'Các ứng dụng mờ chưa được mô phỏng. Tên ứng dụng lấy từ tài liệu hướng dẫn của Casio.'));
      return m;
    }
    function backBar(title) { return h('div', { class: 'row sp' }, h('b', null, title), h('button', { type: 'button', class: 'btn sm', onclick: function () { S.app = 'menu'; draw(); } }, '◀ MENU')); }
    function out(lines) { return h('div', { class: 'simres', 'aria-live': 'polite' }, lines.map(function (l) { return h('div', null, l); })); }
    function safe(fn, box) { try { fn(); } catch (e) { App.clear(box).appendChild(h('div', { class: 'alert bad' }, e.message === 'Syntax ERROR' || e.message === 'Math ERROR' ? e.message : 'Math ERROR')); } }

    function eqScreen() {
      var a = h('div', { class: 'simapp' }, backBar('Equation – ' + (S.model === 'fx880btg' ? 'Equation' : 'Equation/Func')));
      var type = h('select', null, [['sim2', 'Hệ phương trình 2 ẩn'], ['sim3', 'Hệ phương trình 3 ẩn'], ['p2', 'Đa thức bậc 2'], ['p3', 'Đa thức bậc 3']].map(function (o) { return h('option', { value: o[0] }, o[1]); }));
      var grid = h('div', { class: 'simin' }); var res = h('div');
      function build() {
        App.clear(grid); var t = type.value; var cols = t === 'sim2' ? [3, 2] : t === 'sim3' ? [4, 3] : [t === 'p2' ? 3 : 4, 1];
        var names = t.indexOf('sim') === 0 ? ['a', 'b', 'c', 'd'] : ['a', 'b', 'c', 'd']; S.eqIn = [];
        for (var r = 0; r < cols[1]; r++) { var rowEl = h('div', { class: 'row' }); for (var c = 0; c < cols[0]; c++) { var inp = h('input', { type: 'text', placeholder: t.indexOf('sim') === 0 ? (c === cols[0] - 1 ? 'hằng số' : 'x' + (c + 1)) : names[c], 'aria-label': 'hệ số', style: { width: '90px' } }); S.eqIn.push(inp); rowEl.appendChild(inp); } grid.appendChild(rowEl); }
        App.clear(res);
      }
      type.addEventListener('change', build); build();
      var go = h('button', { type: 'button', class: 'btn pri', onclick: function () {
        safe(function () {
          var t = type.value; var v = S.eqIn.map(function (i) { return E.evalLine(i.value || '0', { angle: S.angle }); });
          if (t.indexOf('sim') === 0) { var n = t === 'sim2' ? 2 : 3; var M = [], b = []; for (var r = 0; r < n; r++) { M.push(v.slice(r * (n + 1), r * (n + 1) + n)); b.push(v[r * (n + 1) + n]); }
            var sol = E.solveLinear(M, b); App.clear(res).appendChild(sol ? out(sol.map(function (x, i) { return ['x', 'y', 'z'][i] + ' = ' + pn(+x.toPrecision(12)); })) : h('div', { class: 'alert bad' }, 'Hệ vô nghiệm hoặc vô số nghiệm (Math ERROR).')); }
          else { var r = E.polyRoots(v); var ls = r.roots.map(function (z, i) { return 'x' + (i + 1) + ' = ' + (z.im ? cplx(z) : pn(+z.re.toPrecision(12))); }); if (r.delta !== undefined) ls.unshift('Δ = ' + pn(r.delta)); App.clear(res).appendChild(out(ls)); }
        }, res);
      } }, 'Giải (=)');
      a.appendChild(h('div', { class: 'col' }, type, grid, go, res)); return a;
    }
    function tableScreen() {
      var a = h('div', { class: 'simapp' }, backBar('Table'));
      var f = h('input', { type: 'text', value: 'x^2-4x+3', 'aria-label': 'f(x)' }), s = h('input', { type: 'text', value: '0' }), e = h('input', { type: 'text', value: '5' }), st = h('input', { type: 'text', value: '1' }); var res = h('div', { class: 'tbl-wrap' });
      var go = h('button', { type: 'button', class: 'btn pri', onclick: function () { safe(function () {
        var rows = E.table(f.value, E.evalLine(s.value), E.evalLine(e.value), E.evalLine(st.value), { angle: S.angle });
        var t = h('table', null, h('tr', null, h('th', null, 'x'), h('th', null, 'f(x)')), rows.map(function (r) { return h('tr', null, h('td', null, E.fmtDec(r.x)), h('td', null, r.y === null ? 'ERROR' : pn(r.y))); }));
        App.clear(res).appendChild(t); if (rows.length >= 45) res.appendChild(h('p', { class: 'small muted' }, 'Tối đa 45 dòng (giống giới hạn bảng của máy).'));
      }, res); } }, 'Lập bảng');
      a.appendChild(h('div', { class: 'col' }, App.field('f(x) =', f), h('div', { class: 'row' }, App.field('Start', s), App.field('End', e), App.field('Step', st)), go, res)); return a;
    }
    function statsScreen() {
      var a = h('div', { class: 'simapp' }, backBar('Statistics – 1-Variable'));
      var xs = h('textarea', { rows: 2, placeholder: 'Các giá trị x, cách nhau bằng dấu cách/phẩy', 'aria-label': 'x' }); xs.value = '5 7 7 8 10 12'; var fs = h('textarea', { rows: 1, placeholder: 'Tần số (tùy chọn, cùng số phần tử)', 'aria-label': 'tần số' }); var res = h('div');
      var go = h('button', { type: 'button', class: 'btn pri', onclick: function () { safe(function () {
        var x = numList(xs.value); var f = fs.value.trim() ? numList(fs.value) : null; if (f && f.length !== x.length) throw new Error('Syntax ERROR');
        var r = E.stats1(x, f); App.clear(res).appendChild(out(['n = ' + pn(r.n), 'x̄ = ' + pn(r.mean), 'Σx = ' + pn(r.sum), 'Σx² = ' + pn(r.sum2), 'σx (tổng thể) = ' + pn(r.sigma), 'sx (mẫu) = ' + (isNaN(r.s) ? '—' : pn(r.s)), 'min = ' + pn(r.min), 'Q1 = ' + pn(r.q1), 'Med = ' + pn(r.med), 'Q3 = ' + pn(r.q3), 'max = ' + pn(r.max)]));
      }, res); } }, 'Tính');
      a.appendChild(h('div', { class: 'col' }, App.field('x', xs), App.field('Tần số', fs), go, res, h('p', { class: 'small muted' }, 'Tứ phân vị tính theo cách chia đôi mẫu (loại trung vị khi n lẻ); có thể khác cách của sách/máy thật.'))); return a;
    }
    function vecScreen() {
      var a = h('div', { class: 'simapp' }, backBar('Vector'));
      var dim = h('select', null, h('option', { value: '2' }, '2 chiều'), h('option', { value: '3', selected: true }, '3 chiều')); var A = h('input', { type: 'text', value: '1, 2, 3', 'aria-label': 'Vectơ A' }), B = h('input', { type: 'text', value: '4, -1, 2', 'aria-label': 'Vectơ B' }); var res = h('div');
      var go = h('button', { type: 'button', class: 'btn pri', onclick: function () { safe(function () {
        var n = +dim.value; var u = numList(A.value), v = numList(B.value); if (u.length !== n || v.length !== n) throw new Error('Syntax ERROR');
        var vs = function (x) { return '(' + x.map(function (t) { return pn(+t.toPrecision(12)); }).join(', ') + ')'; };
        var L = ['A + B = ' + vs(u.map(function (x, i) { return x + v[i]; })), 'A − B = ' + vs(u.map(function (x, i) { return x - v[i]; })), 'A · B = ' + pn(E.dot(u, v)), '|A| = ' + pn(E.len(u)), '|B| = ' + pn(E.len(v))];
        if (n === 3) L.push('A × B = ' + vs(E.cross(u, v)));
        var c = E.dot(u, v) / (E.len(u) * E.len(v)); if (isFinite(c)) L.push('Góc(A,B) = ' + E.fmtDec(Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI) + '°');
        App.clear(res).appendChild(out(L));
      }, res); } }, 'Tính');
      a.appendChild(h('div', { class: 'col' }, dim, App.field('Vectơ A', A), App.field('Vectơ B', B), go, res)); return a;
    }

    function draw() {
      App.clear(body);
      var hd = h('div', { class: 'sim-hd' }, h('span', null, 'CASIO-STYLE'), h('b', null, MODELS[S.model].name)); body.appendChild(hd);
      if (S.app === 'calc') {
        body.appendChild(lcdCalc());
        body.appendChild(h('div', { class: 'row', style: { margin: '6px 0' } }, h('button', { type: 'button', class: 'btn sm', onclick: function () { S.exact = !S.exact; draw(); } }, 'S⇔D: ' + (S.exact ? 'dạng phân số/căn' : 'số thập phân')), h('span', { class: 'small muted' }, 'Có thể gõ bằng bàn phím: số, + - * / ^ ( ), Enter, Backspace, ←/→.')));
        body.appendChild(keypad());
      } else if (S.app === 'menu') body.appendChild(menuScreen());
      else body.appendChild({ eq: eqScreen, table: tableScreen, stats: statsScreen, vec: vecScreen }[S.app]());
      if (S.app === 'calc' && (!document.activeElement || document.activeElement === document.body)) body.focus({ preventScroll: true }); // giữ bàn phím hoạt động sau khi bấm phím ảo
      var sh = body.querySelector('.key.fn'); if (sh && S.shift) sh.classList.add('on');
    }
    body.addEventListener('keydown', function (ev) {
      if (S.app !== 'calc' || ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA' || ev.target.tagName === 'SELECT' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var k = ev.key, done = true;
      if (/^[0-9.]$/.test(k)) insert(k); else if (k === '+') insert('+', true); else if (k === '-') insert('−', true); else if (k === '*') insert('×', true); else if (k === '/') insert('÷', true); else if (k === '^') insert('^', true); else if (k === '(' || k === ')') insert(k); else if (k === 'x' || k === 'X') insert('x');
      else if (k === 'Enter' || k === '=') equals(); else if (k === 'Backspace') ACTS.del(); else if (k === 'Escape') ACTS.ac(); else if (k === 'ArrowLeft') ACTS.left(); else if (k === 'ArrowRight') ACTS.right(); else done = false;
      if (done) { ev.preventDefault(); draw(); }
    });
    sel.addEventListener('change', function () { S.model = sel.value; draw(); if (App.state.user) App.api('PATCH', '/api/me', { calculatorModel: sel.value }).then(function (x) { App.state.user = x.user; }).catch(function () {}); });
    draw();
    return root;
  });
})();
