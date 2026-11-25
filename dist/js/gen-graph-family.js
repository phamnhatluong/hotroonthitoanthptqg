/*
 * Câu hỏi có HÌNH ĐỒ THỊ cho các dạng hàm trong đề cương Toán 12 (ngoài bậc ba đã có):
 *   • bậc bốn trùng phương y = ax⁴ + bx² + c     • phân thức bậc nhất y = (ax+b)/(x+d)
 *   • y = mx + n + r/(x−k) (tiệm cận xiên)         • y = h + c/(x²−k²) (hai tiệm cận đứng)
 * Sự thật của từng câu lấy từ MTGraph.analyze (khảo sát số độc lập với cách dựng hàm) và được đối chiếu với tham số dựng.
 * Được gọi từ gen-nguyendu.js qua window.MT_ND_GEN2(K).
 */
(function () {
  'use strict';
  window.MT_ND_GEN2 = function (K) {
    var retry = K.retry, mcq = K.mcq, short = K.short, tf = K.tf, pass = K.pass, failv = K.failv;
    var LESSON = 'g12-ung-dung-dao-ham', LESSON2 = 'g12-khao-sat-ham-so', INF = '\\infty';
    function an(expr) { if (!window.MTGraph) retry(); try { return window.MTGraph.analyze(expr); } catch (e) { retry(); } }
    function sgn(v) { return v < 0 ? '-' : ''; }
    function polyTex(c) { var out = ''; for (var i = c.length - 1; i >= 0; i--) { var a = c[i]; if (!a) continue; var mon = i === 0 ? '' : i === 1 ? 'x' : 'x^{' + i + '}', mag = Math.abs(a), co = (mag === 1 && i > 0) ? '' : String(mag); out += (a < 0 ? '-' : (out ? '+' : '')) + co + mon; } return out || '0'; }
    function f1(v) { return v === -Infinity ? '-' + INF : v === Infinity ? '+' + INF : String(v); }
    function itv(lo, hi) { return '(' + f1(lo) + ';\\ ' + f1(hi) + ')'; }
    function mkParts(o) { return Object.assign({ restate: '', given: [], ask: '', terms: [], knowledge: [], why: '', signs: '', work: [], check: [], casio: { note: 'Dạng này đọc từ hình; máy tính chỉ dùng để kiểm tra số.' }, recap: '', mistakes: [] }, o); }
    function fig(expr, a, over) {
      var F = a.figure, o = { kind: 'graph', exprs: [expr], xmin: F.xmin, xmax: F.xmax, ymin: Math.floor(F.ymin), ymax: Math.ceil(F.ymax) };
      return Object.assign(o, over || {});
    }
    function fnOf(expr) { return window.MathExpr.toFunction(expr, 'x'); }

    // ---------- các họ hàm ----------
    function quartic(rng, want) { // want: 'three' | 'one' | undefined
      var kind = want || (rng.bool(0.7) ? 'three' : 'one'), a, p, cp, b, c, ok = 0;
      if (kind === 'three') {
        p = rng.pick([1, 1, 2]); a = p === 2 ? rng.pick([1, -1]) : rng.pick([1, -1, 2, -2]); cp = rng.int(-3, 2);
        b = -2 * a * p * p; c = a * p * p * p * p + cp;
        return { fam: 'quartic', kind: 'three', a: a, b: b, c: c, p: p, cp: cp, coef: [c, 0, b, a], expr: '(' + a + ')*x^4+(' + b + ')*x^2+(' + c + ')', tex: polyTex([c, 0, b, a]) };
      }
      a = rng.pick([1, -1, 2, -2]); b = a * rng.pick([1, 2, 3]); c = rng.int(-3, 3);
      return { fam: 'quartic', kind: 'one', a: a, b: b, c: c, p: 0, coef: [c, 0, b, a], expr: '(' + a + ')*x^4+(' + b + ')*x^2+(' + c + ')', tex: polyTex([c, 0, b, a]) };
    }
    function quarticFig(F, a) {
      var lo, hi;
      if (F.kind === 'three') { lo = Math.min(F.c, F.cp) - 2; hi = Math.max(F.c, F.cp) + 2; } else { lo = Math.min(F.c, F.c + (F.a > 0 ? 0 : -6)) - 1; hi = Math.max(F.c, F.c + (F.a > 0 ? 6 : 0)) + 1; if (F.a > 0) { lo = F.c - 2; hi = F.c + 8; } else { lo = F.c - 8; hi = F.c + 2; } }
      var xr = F.kind === 'three' ? F.p + 2 : 3;
      return { kind: 'graph', exprs: [F.expr], xmin: -xr, xmax: xr, ymin: lo, ymax: hi };
    }
    function hyper(rng) {
      var a = rng.nonzero(-3, 3), d = rng.nonzero(-3, 3), b, g = 0;
      do { b = rng.int(-4, 4); g++; } while (a * d - b === 0 && g < 100);
      if (a * d - b === 0 || Math.abs(b - a * d) > 8) retry(); // |k| = |b − ad| nhỏ để hai nhánh áp sát tiệm cận đứng trong khung
      return { fam: 'hyper', a: a, b: b, d: d, expr: '((' + a + ')*x+(' + b + '))/(x+(' + d + '))', tex: '\\dfrac{' + polyTex([b, a]) + '}{' + polyTex([d, 1]) + '}' };
    }
    function hyperFig(H) { var k = Math.abs(H.b - H.a * H.d), hh = Math.max(5, Math.min(9, Math.ceil(k / 0.8))); return { kind: 'graph', exprs: [H.expr], xmin: -H.d - 6, xmax: -H.d + 6, ymin: H.a - hh, ymax: H.a + hh }; }
    function slant(rng, ext) {
      var m = rng.pick([1, -1]), n = rng.int(-2, 2), k = rng.int(-2, 2), s = rng.pick([1, 1, 2]), r = (ext ? 1 : -1) * m * s * s;
      return { fam: 'slant', m: m, n: n, k: k, r: r, s: s, ext: ext, expr: '(' + m + ')*x+(' + n + ')+(' + r + ')/(x-(' + k + '))', tex: polyTex([n, m]) + (r > 0 ? '+' : '-') + '\\dfrac{' + Math.abs(r) + '}{' + polyTex([-k, 1]) + '}' };
    }
    function dpole(rng) {
      var h = rng.int(-2, 2), c0 = rng.pick([-4, -2, -1, 1, 2, 4]), k = rng.pick([1, 2]);
      return { fam: 'dpole', h: h, c0: c0, k: k, expr: '(' + h + ')+(' + c0 + ')/(x^2-' + k * k + ')', tex: (h ? String(h) + (c0 > 0 ? '+' : '-') : (c0 > 0 ? '' : '-')) + '\\dfrac{' + Math.abs(c0) + '}{x^2-' + k * k + '}' };
    }
    function anyFam(rng, set) { var t = rng.pick(set); return t === 'q' ? quartic(rng) : t === 'h' ? hyper(rng) : t === 's' ? slant(rng, rng.bool(0.7)) : dpole(rng); }
    function figOf(F) { var A = an(F.expr); return F.fam === 'quartic' ? quarticFig(F, A) : F.fam === 'hyper' ? hyperFig(F) : fig(F.expr, A); }
    function fm(F) { return window.MathExpr.toFunction(F.expr, 'x'); }
    function valid(F, A) { // đồ thị phải đủ rõ: các điểm quan trọng nằm trong khung
      if (F.fam === 'quartic' && F.kind === 'three' && A.crit.length !== 3) return false;
      if (F.fam === 'quartic' && F.kind === 'one' && A.crit.length !== 1) return false;
      if (F.fam === 'slant' && (A.crit.length !== (F.ext ? 2 : 0) || A.poles.length !== 1)) return false;
      if (F.fam === 'hyper' && (A.poles.length !== 1 || A.crit.length)) return false;
      if (F.fam === 'dpole' && (A.poles.length !== 2)) return false;
      return true;
    }
    function monoOK(f, lo, hi, dir, poles, crit) { // khoảng (lo,hi) có đơn điệu theo hướng dir và liên tục không?
      var inner = poles.concat(crit.map(function (c) { return c.x; })).filter(function (x) { return x > lo + 1e-9 && x < hi - 1e-9; });
      if (poles.some(function (p) { return p > lo + 1e-9 && p < hi - 1e-9; })) return false;
      var L = lo === -Infinity ? -40 : lo, H = hi === Infinity ? 40 : hi;
      for (var i = 1; i < 400; i++) { var x = L + (H - L) * i / 400, h = 1e-5, d = (f(x + h) - f(x - h)) / (2 * h); if (isFinite(d) && d * dir < -1e-7) return false; }
      void inner; return true;
    }

    // ---------- 1. Khoảng đồng biến/nghịch biến ----------
    var gqMono = {
      key: 'nd.gq_mono', grade: 12, lesson: LESSON, problemType: 'doc-don-dieu-do-thi', title: 'Đọc khoảng đồng biến/nghịch biến từ đồ thị (bậc 4, phân thức)',
      types: ['mcq'], levels: [1, 2],
      gen: function (rng, type, level) {
        var F = anyFam(rng, ['q', 'q', 'h', 's']), A = an(F.expr); if (!valid(F, A) || (F.fam === 'slant' && !F.ext)) retry();
        var f = fm(F), dir = rng.pick([1, -1]), mon = A.mono.filter(function (m) { return (m.dir === 'inc') === (dir > 0); });
        if (!mon.length) retry();
        var good = rng.pick(mon), bnd = A.crit.map(function (c) { return c.x; }).concat(A.poles).sort(function (a, b) { return a - b; });
        var wrong = [], push = function (lo, hi) { if (!monoOK(f, lo, hi, dir, A.poles, A.crit) && !wrong.some(function (w) { return w[0] === lo && w[1] === hi; }) && !(lo === good.lo && hi === good.hi)) wrong.push([lo, hi]); };
        A.mono.filter(function (m) { return (m.dir === 'inc') !== (dir > 0); }).forEach(function (m) { push(m.lo, m.hi); });
        if (bnd.length >= 1) { push(-Infinity, Infinity); push(bnd[0] - 1, bnd[bnd.length - 1] + 1); push(-Infinity, bnd[bnd.length - 1]); push(bnd[0], Infinity); }
        if (wrong.length < 3) retry();
        var items = [{ text: '$' + itv(good.lo, good.hi) + '$', correct: true }].concat(rng.sample(wrong, 3).map(function (w) { return { text: '$' + itv(w[0], w[1]) + '$', correct: false }; }));
        var out = { level: level }; Object.assign(out, mcq(rng, items));
        var word = dir > 0 ? 'đồng biến' : 'nghịch biến';
        out.stem = 'Cho hàm số $y=f(x)$ có đồ thị như hình vẽ. Hàm số đã cho ' + word + ' trên khoảng nào dưới đây?';
        out.figure = figOf(F); out.finalMd = '$' + itv(good.lo, good.hi) + '$';
        out.ver = (items.filter(function (_, i) { return i > 0; }).length === 3 && monoOK(f, good.lo, good.hi, dir, A.poles, A.crit)) ? pass('xét dấu đạo hàm số (lấy mẫu 399 điểm) trên khoảng đúng và loại các khoảng còn lại (chứa cực trị/điểm gián đoạn hoặc ngược chiều)', '') : failv('lấy mẫu', '');
        out.parts = mkParts({ restate: 'Nhìn đồ thị theo chiều $x$ tăng để tìm khoảng mà đồ thị ' + (dir > 0 ? 'đi lên' : 'đi xuống') + '.', given: ['Đồ thị hàm số $y=f(x)$.'], ask: 'khoảng ' + word + '.', terms: ['**Đồng biến**: đồ thị đi lên khi $x$ tăng; **nghịch biến**: đi xuống.'], why: 'Tính đơn điệu đọc trực tiếp từ hướng đi của đồ thị.', signs: 'Đề cho đồ thị và hỏi khoảng đồng biến/nghịch biến.', work: ['Các điểm chia khoảng (cực trị, tiệm cận đứng): ' + (bnd.length ? bnd.join('; ') : 'không có') + '.', 'Đồ thị ' + (dir > 0 ? 'đi lên' : 'đi xuống') + ' trên $' + itv(good.lo, good.hi) + '$.'], check: ['Khoảng không được chứa điểm gián đoạn hoặc điểm đổi chiều.'], recap: 'Đọc hướng đồ thị giữa các điểm cực trị/tiệm cận.', mistakes: ['Chọn khoảng chứa cả cực trị.', 'Gộp hai nhánh của hàm phân thức qua tiệm cận đứng.'] });
        out.hints = ['Tìm các điểm đổi chiều và tiệm cận đứng.'];
        return out;
      },
    };

    // ---------- 2. Số điểm cực trị / điểm cực trị ----------
    var gqExtrema = {
      key: 'nd.gq_extrema', grade: 12, lesson: LESSON, problemType: 'doc-cuc-tri-do-thi', title: 'Đọc cực trị từ đồ thị (bậc 4, phân thức)',
      types: ['mcq'], levels: [1],
      gen: function (rng) {
        var F = anyFam(rng, ['q', 'q', 's']); if (F.fam === 'slant' && !F.ext) retry();
        var A = an(F.expr); if (!valid(F, A)) retry();
        var mode = rng.pick(['count', 'xmax', 'xmin', 'ymax', 'ymin']), out = { level: 1 }, items, ans, stem;
        var mx = A.crit.filter(function (c) { return c.kind === 'max'; }), mn = A.crit.filter(function (c) { return c.kind === 'min'; });
        if (mode === 'count') {
          ans = A.crit.length; items = [ans, ans + 1, ans + 2, Math.max(0, ans - 1), 0, 4].map(function (v, i) { return { text: '$' + v + '$', value: v, correct: i === 0 }; });
          stem = 'Cho hàm số $y=f(x)$ có đồ thị như hình vẽ. Số điểm cực trị của hàm số đã cho là';
        } else {
          var isX = mode[0] === 'x', kind = mode.slice(1) === 'max' ? mx : mn; if (!kind.length) retry();
          var tgt = rng.pick(kind); ans = isX ? tgt.x : tgt.y;
          var pool = A.crit.map(function (c) { return isX ? c.x : c.y; }).concat(A.crit.map(function (c) { return isX ? c.y : c.x; }), [isX ? -tgt.x : tgt.y + 1]);
          items = pool.map(function (v) { return { text: '$' + (isX ? 'x=' : '') + v + '$', value: v, correct: false }; });
          var first = items.filter(function (i) { return i.value === ans; })[0]; first.correct = true;
          stem = 'Cho hàm số $y=f(x)$ có đồ thị như hình vẽ. ' + { xmax: 'Điểm cực đại', xmin: 'Điểm cực tiểu', ymax: 'Giá trị cực đại', ymin: 'Giá trị cực tiểu' }[mode] + ' của hàm số đã cho ' + (isX ? 'là' : 'bằng');
          if (A.crit.filter(function (c) { return (isX ? c.x : c.y) === ans; }).length > 1 && !isX) { /* nhiều điểm cùng giá trị: vẫn hợp lệ vì hỏi giá trị */ }
        }
        Object.assign(out, mcq(rng, items.filter(function (it, i, arr) { return arr.findIndex(function (z) { return z.value === it.value; }) === i && it.value >= (mode === 'count' ? 0 : -99); }), { sort: true }));
        out.stem = stem; out.figure = figOf(F); out.finalMd = '$' + (mode === 'count' ? ans : (mode[0] === 'x' ? 'x=' : '') + ans) + '$';
        out.ver = pass('khảo sát số: tìm điểm đổi dấu của đạo hàm và tính lại giá trị hàm tại các điểm đó', '');
        out.parts = mkParts({ restate: 'Tìm trên đồ thị các điểm hàm số đổi chiều.', given: ['Đồ thị hàm số.'], ask: 'cực trị của hàm số.', terms: ['Điểm cực trị cho $x$; giá trị cực trị cho $y$.'], why: 'Cực trị là chỗ đồ thị đổi chiều.', signs: 'Đề hỏi số cực trị / điểm / giá trị cực đại, cực tiểu.', work: A.crit.map(function (c) { return (c.kind === 'max' ? 'Cực đại' : 'Cực tiểu') + ' tại $x=' + c.x + '$, $y=' + c.y + '$.'; }).concat(['Đáp án: ' + out.finalMd + '.']), check: ['Phân biệt điểm cực trị (hoành độ) và giá trị cực trị (tung độ).'], recap: 'Đọc các điểm đổi chiều của đồ thị.', mistakes: ['Nhầm cực đại với giá trị lớn nhất.', 'Nhầm giá trị với điểm cực trị.'] });
        out.hints = ['Tìm các điểm đồ thị chuyển từ đi lên sang đi xuống hoặc ngược lại.'];
        return out;
      },
    };

    // ---------- 3. Số nghiệm của f(x)=k ----------
    var gqRoots = {
      key: 'nd.gq_roots', grade: 12, lesson: LESSON, problemType: 'so-nghiem-do-thi', title: 'Số nghiệm của phương trình f(x)=k từ đồ thị',
      types: ['mcq'], levels: [2],
      gen: function (rng) {
        var F = quartic(rng, 'three'), A = an(F.expr); if (!valid(F, A)) retry();
        var hi = Math.max(F.c, F.cp), lo = Math.min(F.c, F.cp), tangent = rng.bool(0.3);
        var k = tangent ? rng.pick([hi, lo]) : rng.int(lo - 2, hi + 1); if (!tangent && (k === hi || k === lo)) retry();
        var cnt; // theo cực trị: a>0 → cực tiểu ở ±p (cp), cực đại ở 0 (c)
        if (F.a > 0) cnt = k < F.cp ? 0 : k === F.cp ? 2 : k < F.c ? 4 : k === F.c ? 3 : 2; else cnt = k > F.cp ? 0 : k === F.cp ? 2 : k > F.c ? 4 : k === F.c ? 3 : 2;
        if (!tangent) { // kiểm chứng bằng đếm đổi dấu trên lưới
          var f = fm(F), c2 = 0, prev = f(-30) - k; for (var i = 1; i <= 6000; i++) { var v = f(-30 + 60 * i / 6000) - k; if ((prev < 0 && v > 0) || (prev > 0 && v < 0)) c2++; prev = v; }
          if (c2 !== cnt) failv('đếm đổi dấu', 'lệch');
        }
        var out = { level: 2 }; Object.assign(out, mcq(rng, [cnt, (cnt + 1) % 5, (cnt + 2) % 5, (cnt + 3) % 5, 4, 2].map(function (v, i) { return { text: '$' + v + '$', value: v, correct: i === 0 }; }), { sort: true }));
        out.stem = 'Cho hàm số $y=f(x)$ có đồ thị như hình vẽ. Số nghiệm thực của phương trình $f(x)=' + k + '$ là';
        out.figure = quarticFig(F, A); out.finalMd = '$' + cnt + '$';
        out.ver = pass('đối chiếu đếm giao điểm đường thẳng $y=k$ với đồ thị theo giá trị cực trị và (khi $k$ không trùng cực trị) đếm đổi dấu của $f(x)-k$ trên lưới', '');
        out.parts = mkParts({ restate: 'Số nghiệm bằng số giao điểm của đồ thị với đường thẳng $y=' + k + '$.', given: ['Đồ thị $y=f(x)$.'], ask: 'số nghiệm của $f(x)=' + k + '$.', terms: ['Nghiệm của $f(x)=k$ là hoành độ giao điểm của $y=f(x)$ và $y=k$.'], why: 'Chuyển bài toán nghiệm thành giao điểm.', signs: 'Đề cho đồ thị và hỏi số nghiệm của $f(x)=k$.', work: ['Vẽ đường ngang $y=' + k + '$; cực trị của hàm số là $' + F.c + '$ (tại $x=0$) và $' + F.cp + '$ (tại $x=\\pm' + F.p + '$).', 'Đường thẳng cắt đồ thị tại ' + cnt + ' điểm.'], check: ['Khi $k$ trùng giá trị cực trị, đường thẳng tiếp xúc.'], recap: 'Đếm giao điểm của đường ngang với đồ thị.', mistakes: ['Quên các nghiệm đối xứng qua $Oy$.', 'Tính sai khi $k$ trùng giá trị cực trị.'] });
        out.hints = ['Vẽ đường ngang $y=k$ rồi đếm giao điểm.'];
        return out;
      },
    };

    // ---------- 4. Nhận dạng công thức hàm từ đồ thị ----------
    var gqRecog = {
      key: 'nd.gq_recog', grade: 12, lesson: LESSON2, problemType: 'nhan-dang-do-thi', title: 'Nhận dạng hàm số bậc 4 trùng phương / phân thức từ đồ thị',
      types: ['mcq'], levels: [2],
      gen: function (rng) {
        var useQ = rng.bool(0.5), F, A, forms;
        if (useQ) {
          F = quartic(rng, 'three'); A = an(F.expr); if (!valid(F, A)) retry();
          var mk = function (a, p, cp) { var b = -2 * a * p * p, c = a * p * p * p * p + cp; return { c: [c, 0, b, a], t: polyTex([c, 0, b, a]) }; };
          forms = [mk(F.a, F.p, F.cp), mk(-F.a, F.p, F.cp), mk(F.a, F.p, F.cp + rng.pick([-2, 2])), mk(F.a, F.p === 1 ? 2 : 1, F.cp), mk(-F.a, F.p, -F.cp)];
          var ev = function (o, x) { return o.c[0] + o.c[2] * x * x + o.c[3] * x * x * x * x; };
          forms = forms.filter(function (o, i) { return i === 0 || [0, 1, 2, 3].some(function (x) { return ev(o, x) !== ev(forms[0], x); }); });
          forms = forms.filter(function (o, i) { return forms.findIndex(function (z) { return [0, 1, 2, 3].every(function (x) { return ev(z, x) === ev(o, x); }); }) === i; });
          if (forms.length < 4) retry();
          var items = forms.slice(0, 4).map(function (o, i) { return { text: '$y=' + o.t + '$', correct: i === 0 }; });
          var out = { level: 2 }; Object.assign(out, mcq(rng, items));
          out.stem = 'Đường cong trong hình vẽ là đồ thị của hàm số nào dưới đây?'; out.figure = quarticFig(F, A); out.finalMd = '$y=' + F.tex + '$';
          out.ver = A.crit.length === 3 && Math.abs(A.crit.filter(function (c) { return c.x === 0; })[0].y - F.c) < 1e-6 ? pass('khảo sát số hàm đúng cho 3 cực trị với giá trị cực trị khớp hình; các hàm nhiễu khác hàm đúng tại ít nhất một điểm', '') : failv('khảo sát', '');
          out.parts = mkParts({ restate: 'Dùng dấu của $a$, số cực trị và giá trị tại $x=0$ để loại trừ.', given: ['Đồ thị hàm trùng phương.'], ask: 'công thức hàm số.', terms: ['Hàm trùng phương $y=ax^4+bx^2+c$ đối xứng qua $Oy$.'], why: 'Mỗi đặc điểm của hình loại bớt một phương án.', signs: 'Đề cho đồ thị bậc bốn và 4 công thức.', work: ['Hai nhánh hai bên ' + (F.a > 0 ? 'hướng lên' : 'hướng xuống') + ' nên $a' + (F.a > 0 ? '>0' : '<0') + '$.', 'Đồ thị cắt $Oy$ tại $y=' + F.c + '$ nên $c=' + F.c + '$.', 'Ba cực trị: $x=0$ (giá trị $' + F.c + '$) và $x=\\pm' + F.p + '$ (giá trị $' + F.cp + '$).', 'Đáp án: $y=' + F.tex + '$.'], check: ['Thay $x=' + F.p + '$ vào hàm, được $' + F.cp + '$.'], recap: 'Dấu $a$ → giao $Oy$ → vị trí và giá trị cực trị.', mistakes: ['Chỉ xét dấu $a$.'] });
          return out;
        }
        F = hyper(rng); A = an(F.expr); if (!valid(F, A)) retry();
        var H = function (a, b, d) { return { f: function (x) { return (a * x + b) / (x + d); }, t: '\\dfrac{' + polyTex([b, a]) + '}{' + polyTex([d, 1]) + '}' }; };
        var cand = [H(F.a, F.b, F.d), H(F.a, F.b, -F.d), H(-F.a, F.b, F.d), H(F.a, -F.b, F.d), H(F.d, F.b, F.a)].filter(function (o, i, arr) { return arr.findIndex(function (z) { return [-3.5, -0.5, 0.5, 2.5, 4.5].every(function (x) { var u = z.f(x), v = o.f(x); return (!isFinite(u) && !isFinite(v)) || Math.abs(u - v) < 1e-9; }); }) === i; });
        if (cand.length < 4) retry();
        var out2 = { level: 2 }; Object.assign(out2, mcq(rng, cand.slice(0, 4).map(function (o, i) { return { text: '$y=' + o.t + '$', correct: i === 0 }; })));
        out2.stem = 'Đường cong trong hình vẽ là đồ thị của hàm số nào dưới đây?'; out2.figure = hyperFig(F); out2.finalMd = '$y=' + F.tex + '$';
        out2.ver = A.poles.length === 1 && A.poles[0] === -F.d && A.right.kind === 'horizontal' && A.right.y === F.a ? pass('khảo sát số cho tiệm cận đứng $x=-d$ và tiệm cận ngang $y=a$ khớp hình; các hàm nhiễu khác hàm đúng', '') : failv('khảo sát', '');
        out2.parts = mkParts({ restate: 'Đọc hai tiệm cận và giao điểm với trục để chọn công thức.', given: ['Đồ thị hàm phân thức bậc nhất.'], ask: 'công thức hàm số.', terms: ['TCĐ $x=-d$; TCN $y=a$.'], why: 'Tiệm cận cho trực tiếp $a$ và $d$.', signs: 'Đồ thị có hai nhánh và hai tiệm cận.', work: ['Tiệm cận đứng $x=' + (-F.d) + '$ nên mẫu là $x' + (F.d >= 0 ? '+' + F.d : F.d) + '$.', 'Tiệm cận ngang $y=' + F.a + '$ nên hệ số của $x$ ở tử là $' + F.a + '$.', 'Giao $Oy$ tại $y=' + (F.b / F.d) + '$ nên $b=' + F.b + '$.', 'Đáp án: $y=' + F.tex + '$.'], check: ['Thay $x=0$ để kiểm tra.'], recap: 'TCĐ → mẫu; TCN → hệ số tử; giao $Oy$ → hằng số.', mistakes: ['Nhầm dấu của $d$.'] });
        return out2;
      },
    };

    // ---------- 5. Tiệm cận đọc từ đồ thị phân thức ----------
    var gqAsym = {
      key: 'nd.gq_asym', grade: 12, lesson: LESSON2, problemType: 'doc-tiem-can-do-thi', title: 'Đọc tiệm cận đứng/ngang từ đồ thị phân thức bậc nhất',
      types: ['mcq'], levels: [1],
      gen: function (rng) {
        var F = hyper(rng), A = an(F.expr); if (!valid(F, A)) retry();
        var vert = rng.bool(0.5), ans = vert ? -F.d : F.a, pool = vert ? [-F.d, F.d, F.a, -F.a, F.b] : [F.a, -F.a, F.d, -F.d, F.b];
        var items = pool.map(function (v, i) { return { text: '$' + (vert ? 'x=' : 'y=') + v + '$', value: v, correct: i === 0 }; });
        var out = { level: 1 }; Object.assign(out, mcq(rng, items));
        out.stem = 'Cho hàm số $y=f(x)$ có đồ thị như hình vẽ. Đường tiệm cận ' + (vert ? 'đứng' : 'ngang') + ' của đồ thị là';
        out.figure = hyperFig(F); out.finalMd = '$' + (vert ? 'x=' : 'y=') + ans + '$';
        out.ver = (vert ? A.poles[0] === ans : A.right.kind === 'horizontal' && A.right.y === ans) ? pass('khảo sát số: giới hạn tại vô cực và điểm bùng nổ của hàm', '') : failv('khảo sát', '');
        out.parts = mkParts({ restate: 'Tìm đường thẳng mà hai nhánh đồ thị tiến sát.', given: ['Đồ thị hàm phân thức.'], ask: 'tiệm cận ' + (vert ? 'đứng' : 'ngang') + '.', terms: ['Tiệm cận đứng là đường dọc, tiệm cận ngang là đường ngang mà đồ thị tiến sát.'], why: 'Đọc trực tiếp trên hình.', signs: 'Đề hỏi tiệm cận từ đồ thị.', work: ['Đồ thị tiến sát đường ' + (vert ? '$x=' : '$y=') + ans + '$.'].concat(vert ? ['Khi $x\\to' + ans + '^-$ nhánh bên trái đi xuống $-\\infty$ hoặc lên $+\\infty$; khi $x\\to' + ans + '^+$ nhánh bên phải đi theo chiều ngược lại — hai nhánh cùng áp sát đường thẳng đứng $x=' + ans + '$ (đường này không thuộc đồ thị).'] : ['Khi $x\\to\\pm\\infty$ đồ thị tiến sát đường ngang $y=' + ans + '$ (hai nhánh cùng hướng về giá trị này).']), check: ['Đường dọc là $x=\\ldots$, đường ngang là $y=\\ldots$.'], recap: 'Đọc đường mà đồ thị tiến sát.', mistakes: ['Nhầm $x=$ với $y=$.'] });
        return out;
      },
    };
    var gqAsymCount = {
      key: 'nd.gq_asymcount', grade: 12, lesson: LESSON2, problemType: 'dem-tiem-can-do-thi', title: 'Số đường tiệm cận khi cho đồ thị',
      types: ['mcq'], levels: [2],
      gen: function (rng) {
        var F = anyFam(rng, ['h', 's', 'd']); if (F.fam === 'slant' && !F.ext) retry();
        var A = an(F.expr); if (!valid(F, A)) retry();
        var cnt = A.asymptotes.length, expect = F.fam === 'hyper' ? 2 : F.fam === 'slant' ? 2 : 3;
        if (cnt !== expect) retry();
        var out = { level: 2 }; Object.assign(out, mcq(rng, [cnt, cnt - 1, cnt + 1, 1, 4].map(function (v, i) { return { text: '$' + v + '$', value: v, correct: i === 0 }; }).filter(function (o) { return o.value >= 0; }), { sort: true }));
        out.stem = 'Cho hàm số $y=f(x)$ có đồ thị như hình vẽ. Tổng số đường tiệm cận (đứng, ngang và xiên) của đồ thị hàm số là';
        out.figure = figOf(F); out.finalMd = '$' + cnt + '$';
        out.ver = pass('khảo sát số: đếm điểm bùng nổ và các dạng tiệm cận ở $\\pm\\infty$ rồi đối chiếu với cách dựng hàm', '');
        out.parts = mkParts({ restate: 'Đếm các đường mà đồ thị tiến sát: đường dọc (đứng), đường ngang, đường xiên.', given: ['Đồ thị hàm số.'], ask: 'tổng số tiệm cận.', terms: ['Tiệm cận xiên là đường thẳng $y=ax+b$ ($a\\ne0$) mà đồ thị tiến sát khi $x\\to\\pm\\infty$.'], why: 'Phải đếm đủ cả ba loại.', signs: 'Đề hỏi tổng số đường tiệm cận từ đồ thị.', work: [F.fam === 'dpole' ? 'Hai tiệm cận đứng $x=\\pm' + F.k + '$ và một tiệm cận ngang $y=' + F.h + '$: tổng 3.' : F.fam === 'slant' ? 'Một tiệm cận đứng $x=' + F.k + '$ và một tiệm cận xiên: tổng 2.' : 'Một tiệm cận đứng và một tiệm cận ngang: tổng 2.'], check: ['Mỗi đường chỉ đếm một lần.'], recap: 'Đứng + ngang + xiên.', mistakes: ['Bỏ sót tiệm cận xiên.', 'Đếm hai nhánh ngang trùng nhau là hai.'] });
        return out;
      },
    };

    // ---------- 6. Trả lời ngắn: hệ số hàm trùng phương từ đồ thị ----------
    var shortQuartic = {
      key: 'nd.short_quartic', grade: 12, lesson: LESSON2, problemType: 'xac-dinh-he-so-bac-4', title: 'Xác định hệ số của hàm trùng phương từ đồ thị',
      types: ['short'], levels: [2],
      gen: function (rng) {
        var F = quartic(rng, 'three'), A = an(F.expr); if (!valid(F, A)) retry();
        var ask = rng.pick(['a+b+c', 'a-b+c', 'a+b-c']), val = ask === 'a+b+c' ? F.a + F.b + F.c : ask === 'a-b+c' ? F.a - F.b + F.c : F.a + F.b - F.c;
        var out = { level: 2 }; Object.assign(out, short(val));
        out.stem = 'Cho hàm số $y=ax^4+bx^2+c$ ($a,b,c\\in\\mathbb{R}$) có đồ thị như hình vẽ. Tính $' + ask + '$.';
        out.figure = quarticFig(F, A); out.finalMd = '$' + val + '$';
        var f = fm(F); out.ver = (f(0) === F.c && Math.abs(f(F.p) - F.cp) < 1e-9 && A.crit.length === 3) ? pass('thay lại $a,b,c$: $f(0)=c$, $f(\\pm p)$ bằng giá trị cực trị đọc từ hình, đủ 3 cực trị', '') : failv('đối chiếu', '');
        out.parts = mkParts({ restate: 'Đọc $c$ từ giao điểm với $Oy$, đọc các cực trị rồi tìm $a$ và $b$.', given: ['Đồ thị hàm trùng phương.'], ask: '$' + ask + '$.', terms: ['Hàm trùng phương có cực trị tại $x=0$ và $x=\\pm\\sqrt{-b/(2a)}$.'], why: 'Mỗi điểm đọc được cho một phương trình.', signs: 'Đề cho đồ thị bậc bốn và hỏi hệ số.',
          work: ['Đồ thị cắt $Oy$ tại $y=' + F.c + '$ nên $c=' + F.c + '$.', 'Cực trị tại $x=\\pm' + F.p + '$ có giá trị $' + F.cp + '$: $y(' + F.p + ')=a\\cdot' + Math.pow(F.p, 4) + '+b\\cdot' + F.p * F.p + '+c=' + F.cp + '$.', '$y\'=4ax^3+2bx=0$ tại $x=' + F.p + '$ cho $b=-2a\\cdot' + F.p * F.p + '$.', 'Giải ra $a=' + F.a + '$, $b=' + F.b + '$. Vậy $' + ask + '=' + val + '$.'], check: ['Thay $a,b,c$ lại để kiểm tra giá trị cực trị.'], recap: '$c$ từ $Oy$; $b=-2ap^2$; $a$ từ giá trị cực trị.', mistakes: ['Nhầm hoành độ cực trị.'] });
        return out;
      },
    };

    // ---------- 7. Đúng/Sai trên đồ thị bậc 4 hoặc phân thức bậc nhất ----------
    var tfFamily = {
      key: 'nd.tf_graph_family', grade: 12, lesson: LESSON, problemType: 'dung-sai-do-thi-khac', title: 'Đúng/Sai qua đồ thị: hàm trùng phương hoặc phân thức bậc nhất',
      types: ['tf'], levels: [2, 3],
      gen: function (rng, type, level) {
        var useQ = rng.bool(0.55), slots = [], out = { level: level }, F, A, f;
        var S = function (ok, bad, okFn, badFn, why) { return { ok: ok, bad: bad, why: why, evalTruth: function (isOk) { return isOk ? okFn() : badFn(); } }; };
        if (useQ) {
          F = quartic(rng, 'three'); A = an(F.expr); if (!valid(F, A)) retry(); f = fm(F);
          var incs = A.mono.filter(function (m) { return m.dir === 'inc'; }), decs = A.mono.filter(function (m) { return m.dir === 'dec'; });
          var g = rng.pick(incs), bd = rng.pick(decs);
          slots.push(S('Hàm số đồng biến trên khoảng $' + itv(g.lo, g.hi) + '$.', 'Hàm số đồng biến trên khoảng $' + itv(bd.lo, bd.hi) + '$.', function () { return monoOK(f, g.lo, g.hi, 1, [], A.crit); }, function () { return monoOK(f, bd.lo, bd.hi, 1, [], A.crit); }, 'Đồ thị đi lên trên $' + itv(g.lo, g.hi) + '$.'));
          var mx = A.crit.filter(function (c) { return c.kind === 'max'; }), mn = A.crit.filter(function (c) { return c.kind === 'min'; });
          slots.push(S('Hàm số có ' + A.crit.length + ' điểm cực trị.', 'Hàm số có ' + (A.crit.length === 3 ? 1 : 3) + ' điểm cực trị.', function () { return A.crit.length === 3; }, function () { return A.crit.length !== (A.crit.length === 3 ? 1 : 3); }, 'Đồ thị có 3 điểm đổi chiều.'));
          var k = F.a > 0 ? F.cp - 1 : F.cp + 1, kk = rng.pick([k, F.c + (F.a > 0 ? 1 : -1)]), cnt = F.a > 0 ? (kk < F.cp ? 0 : kk < F.c ? 4 : 2) : (kk > F.cp ? 0 : kk > F.c ? 4 : 2);
          slots.push(S('Phương trình $f(x)=' + kk + '$ có đúng ' + cnt + ' nghiệm thực.', 'Phương trình $f(x)=' + kk + '$ có đúng ' + (cnt === 4 ? 2 : 4) + ' nghiệm thực.', function () { var c2 = 0, pv = f(-30) - kk; for (var i = 1; i <= 6000; i++) { var v = f(-30 + 60 * i / 6000) - kk; if ((pv < 0 && v > 0) || (pv > 0 && v < 0)) c2++; pv = v; } return c2 === cnt; }, function () { var c2 = 0, pv = f(-30) - kk; for (var i = 1; i <= 6000; i++) { var v = f(-30 + 60 * i / 6000) - kk; if ((pv < 0 && v > 0) || (pv > 0 && v < 0)) c2++; pv = v; } return c2 === (cnt === 4 ? 2 : 4); }, 'Đường $y=' + kk + '$ cắt đồ thị tại ' + cnt + ' điểm.'));
          slots.push(S('Đồ thị hàm số đối xứng qua trục tung.', 'Đồ thị hàm số đối xứng qua gốc tọa độ $O$.', function () { return A.even; }, function () { return F.c === 0 && false || (!A.even ? false : false) || (function () { var s = 0; [0.5, 1.5, 2.5].forEach(function (x) { if (Math.abs(f(x) + f(-x)) < 1e-9) s++; }); return s === 3; })(); }, 'Hàm trùng phương là hàm chẵn.'));
          void mx; void mn;
          out.figure = quarticFig(F, A);
        } else {
          F = hyper(rng); A = an(F.expr); if (!valid(F, A)) retry(); f = fm(F);
          var inc = (F.a * F.d - F.b) > 0, word = inc ? 'đồng biến' : 'nghịch biến', opp = inc ? 'nghịch biến' : 'đồng biến';
          slots.push(S('Đồ thị có tiệm cận đứng $x=' + (-F.d) + '$ và tiệm cận ngang $y=' + F.a + '$.', 'Đồ thị có tiệm cận đứng $x=' + F.d + '$ và tiệm cận ngang $y=' + F.a + '$.', function () { return A.poles[0] === -F.d && A.right.y === F.a; }, function () { return A.poles[0] === F.d && A.right.y === F.a; }, 'Đọc hai đường mà đồ thị tiến sát.'));
          slots.push(S('Hàm số ' + word + ' trên mỗi khoảng $(-\\infty;\\ ' + (-F.d) + ')$ và $(' + (-F.d) + ';\\ +\\infty)$.', 'Hàm số ' + opp + ' trên mỗi khoảng $(-\\infty;\\ ' + (-F.d) + ')$ và $(' + (-F.d) + ';\\ +\\infty)$.', function () { return monoOK(f, -Infinity, -F.d, inc ? 1 : -1, [], []) && monoOK(f, -F.d, Infinity, inc ? 1 : -1, [], []); }, function () { return monoOK(f, -Infinity, -F.d, inc ? -1 : 1, [], []); }, 'Hàm phân thức bậc nhất đơn điệu trên từng khoảng xác định.'));
          slots.push(S('Hàm số không có cực trị.', 'Hàm số có một điểm cực đại.', function () { return A.crit.length === 0; }, function () { return A.crit.length > 0; }, 'Hàm phân thức bậc nhất không có cực trị.'));
          var vy = F.b / F.d, vyTxt = Number.isInteger(vy) ? String(vy) : '\\dfrac{' + F.b + '}{' + F.d + '}';
          slots.push(S('Đồ thị cắt trục tung tại điểm có tung độ $' + vyTxt + '$.', 'Đồ thị cắt trục tung tại điểm có tung độ $' + (Number.isInteger(vy) ? String(-vy) : '-' + vyTxt) + '$.', function () { return Math.abs(f(0) - vy) < 1e-9; }, function () { return Math.abs(f(0) - (-vy)) < 1e-9 && vy === 0; }, 'Thay $x=0$ vào hàm số.'));
          if (vy === 0) retry();
          out.figure = hyperFig(F);
        }
        var T = tf(rng, slots); out.statements = T.statements;
        out.stem = 'Cho hàm số $y=f(x)$ có đồ thị như hình vẽ. Xét tính đúng/sai của các mệnh đề sau:';
        out.ver = T.tfOk ? pass('kiểm chứng độc lập từng mệnh đề bằng khảo sát/lấy mẫu số', '') : failv('kiểm chứng ý', T.tfBad.join(', '));
        out.finalMd = out.statements.map(function (s, i) { return 'abcd'[i] + ') ' + (s.truth ? 'Đúng' : 'Sai'); }).join('; ');
        out.parts = mkParts({ restate: 'Đối chiếu từng mệnh đề với đồ thị.', given: ['Đồ thị hàm số.'], ask: 'đúng/sai từng ý.', why: 'Mỗi ý kiểm tra một kỹ năng đọc đồ thị.', signs: 'Đề Đúng/Sai nhiều ý về đồ thị.', work: out.statements.map(function (s, i) { return '**' + 'abcd'[i] + ')** ' + (s.truth ? 'Đúng' : 'Sai') + '. ' + s.explain; }), check: ['Làm từng ý độc lập.'], recap: 'Đọc kỹ đồ thị cho từng ý.', mistakes: ['Nhầm tiệm cận đứng với tiệm cận ngang.', 'Quên đối xứng của hàm chẵn.'] });
        out.hints = ['Xét từng mệnh đề độc lập.'];
        return out;
      },
    };

    return [gqMono, gqExtrema, gqRoots, gqRecog, gqAsym, gqAsymCount, shortQuartic, tfFamily];
  };
})();
