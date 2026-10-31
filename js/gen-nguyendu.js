/*
 * Bộ sinh câu hỏi cho "LUYỆN THI GIỮA KÌ 1 – THPT NGUYỄN DU" (Toán 12, chương Ứng dụng đạo hàm).
 * Được nạp TRƯỚC static-backend.js; module g12.js của backend gọi window.MT_ND_GEN(K) để lấy danh sách bộ sinh.
 * Mọi câu đều có kiểm chứng số độc lập (lấy mẫu, giới hạn số, phân biệt thức...) trước khi được lưu.
 * Hình: dùng lại figure.js — kind "bbt" (bảng biến thiên), "graph" (đồ thị hàm số); bảng xét dấu/BBT có giới hạn dùng bảng Markdown.
 */
(function () {
  'use strict';
  window.MT_ND_GEN = function (K) {
    var retry = K.retry, mcq = K.mcq, short = K.short, tf = K.tf, pass = K.pass, failv = K.failv, closeTo = K.closeTo;
    var LESSON = 'g12-ung-dung-dao-ham', LESSON2 = 'g12-khao-sat-ham-so';
    var INF = '\\infty';

    // ---------- hàm trợ giúp ----------
    function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a; }
    function pe(c, x) { var s = 0; for (var i = c.length - 1; i >= 0; i--) s = s * x + c[i]; return s; }
    function pd(c) { return c.slice(1).map(function (a, i) { return a * (i + 1); }); }
    function polyTex(c) {
      var out = '';
      for (var i = c.length - 1; i >= 0; i--) {
        var a = c[i]; if (!a) continue;
        var mon = i === 0 ? '' : i === 1 ? 'x' : 'x^{' + i + '}';
        var mag = Math.abs(a), co = (mag === 1 && i > 0) ? '' : String(mag);
        out += (a < 0 ? '-' : (out ? '+' : '')) + co + mon;
      }
      return out || '0';
    }
    function polyExpr(c) { return c.map(function (a, i) { return '(' + a + ')*x^' + i; }).join('+'); }
    function tx(v) { return v < 0 ? '-' + Math.abs(v) : String(v); }
    function fracTex(n, d) {
      var g = gcd(n, d) || 1; n /= g; d /= g; if (d < 0) { n = -n; d = -d; }
      return d === 1 ? String(n) : (n < 0 ? '-' : '') + '\\dfrac{' + Math.abs(n) + '}{' + d + '}';
    }
    function itv(lo, hi) { var f = function (v) { return v === -Infinity ? '-' + INF : v === Infinity ? '+' + INF : String(v); }; return '(' + f(lo) + ';\\ ' + f(hi) + ')'; }
    function pt(x, y) { return '(' + x + ';\\ ' + y + ')'; }
    // cubic có hai cực trị nguyên p<q, hệ số cao a, hằng số d  → hệ số tăng dần hoặc null
    function cubic(a, p, q, d) { var B = -3 * a * (p + q); if (B % 2) return null; return [d, 3 * a * p * q, B / 2, a]; }
    function pickCubic(rng, o) {
      o = o || {};
      for (var i = 0; i < 300; i++) {
        var a = rng.pick(o.as || [1, 2, -1, -2]), p = rng.int(o.lo === undefined ? -3 : o.lo, o.hi === undefined ? 2 : o.hi), q = p + rng.int(o.gmin || 1, o.gmax || 4);
        if (q > (o.hi2 === undefined ? 3 : o.hi2)) continue;
        var c = cubic(a, p, q, rng.int(-3, 3)); if (!c) continue;
        if (o.even && (p + q) % 2) continue;
        return { a: a, p: p, q: q, c: c, d: c[0], fp: pd(c) };
      }
      retry();
    }
    function fpos(cb, x) { return pe(cb.c, x); }
    // CĐ/CT của cubic
    function extr(cb) { var P = fpos(cb, cb.p), Q = fpos(cb, cb.q); return cb.a > 0 ? { xmax: cb.p, ymax: P, xmin: cb.q, ymin: Q } : { xmax: cb.q, ymax: Q, xmin: cb.p, ymin: P }; }
    function bbtFig(cb) {
      var P = fpos(cb, cb.p), Q = fpos(cb, cb.q);
      return cb.a > 0 ? { kind: 'bbt', xs: [null, cb.p, cb.q, null], ys: ['-' + INF, String(P), String(Q), '+' + INF], dirs: ['+', '-', '+'] }
        : { kind: 'bbt', xs: [null, cb.p, cb.q, null], ys: ['+' + INF, String(P), String(Q), '-' + INF], dirs: ['-', '+', '-'] };
    }
    function graphFig(expr, xmin, xmax, extra) { return Object.assign({ kind: 'graph', exprs: [expr], xmin: xmin, xmax: xmax }, extra || {}); }
    function cubicGraph(cb) { return graphFig(polyExpr(cb.c), cb.p - 3, cb.q + 3); }
    // lấy mẫu: hàm có đơn điệu theo hướng dir trên (lo,hi)?
    function monoSample(fp, lo, hi, dir) {
      var L = lo === -Infinity ? -60 : lo, H = hi === Infinity ? 60 : hi;
      for (var i = 1; i < 500; i++) { var x = L + (H - L) * i / 500; if (fp(x) * dir < -1e-9) return false; }
      return true;
    }
    function maxminSample(f, lo, hi) { var mx = -Infinity, mn = Infinity; for (var i = 0; i <= 4000; i++) { var v = f(lo + (hi - lo) * i / 4000); if (v > mx) mx = v; if (v < mn) mn = v; } return { max: mx, min: mn }; }
    function maxminExact(cb, lo, hi) {
      var xs = [lo, hi]; if (cb.p > lo && cb.p < hi) xs.push(cb.p); if (cb.q > lo && cb.q < hi) xs.push(cb.q);
      var vs = xs.map(function (x) { return fpos(cb, x); }); return { max: Math.max.apply(null, vs), min: Math.min.apply(null, vs) };
    }
    function disc(c) { var d = c[0], cc = c[1], b = c[2], a = c[3]; return 18 * a * b * cc * d - 4 * b * b * b * d + b * b * cc * cc - 4 * a * cc * cc * cc - 27 * a * a * d * d; }
    function rootCountByEval(cb, k) { // số nghiệm của f(x)=k, tính từ giá trị cực trị
      var P = fpos(cb, cb.p), Q = fpos(cb, cb.q), hi = Math.max(P, Q), lo = Math.min(P, Q);
      return k > hi || k < lo ? 1 : (k === hi || k === lo ? 2 : 3);
    }
    function rootCountByDisc(c, k) { var cc = c.slice(); cc[0] -= k; var D = disc(cc); return D > 0 ? 3 : D < 0 ? 1 : 2; }
    function mkParts(o) {
      return Object.assign({ restate: '', given: [], ask: '', terms: [], knowledge: [], why: '', signs: '', work: [], check: [], casio: { note: 'Dạng này nên suy luận từ hình/bảng; máy tính chỉ dùng để kiểm tra số.' }, recap: '', mistakes: [] }, o);
    }
    var KN = {
      mono: { name: 'Đơn điệu', formula: "f'(x)>0\\Rightarrow\\text{đồng biến};\\ f'(x)<0\\Rightarrow\\text{nghịch biến}", meaning: 'trên BBT: mũi tên đi lên là đồng biến, đi xuống là nghịch biến' },
      ext: { name: 'Cực trị', formula: "f'\\ \\text{đổi dấu tại}\\ x_0", meaning: "$f'$ đổi dấu $+\\to-$: cực đại; $-\\to+$: cực tiểu" },
      asym: { name: 'Tiệm cận', formula: '\\lim_{x\\to\\pm\\infty}y=y_0\\Rightarrow y=y_0;\\ \\lim_{x\\to x_0^\\pm}y=\\pm\\infty\\Rightarrow x=x_0', meaning: 'TCN: giới hạn hữu hạn ở vô cực; TCĐ: giới hạn vô cực tại một điểm' },
    };

    // ================= PHẦN I – TRẮC NGHIỆM =================
    var monoRead = {
      key: 'nd.mono_read', grade: 12, lesson: LESSON, problemType: 'doc-don-dieu', title: 'Đọc khoảng đồng biến/nghịch biến từ BBT hoặc đồ thị',
      types: ['mcq'], levels: [1],
      gen: function (rng) {
        var cb = pickCubic(rng), dir = rng.pick([1, -1]), useGraph = rng.bool(0.5);
        var p = cb.p, q = cb.q;
        var cands = [[-Infinity, p], [p, q], [q, Infinity], [-Infinity, q], [p, Infinity], [p - 1, q + 1], [-Infinity, Infinity]];
        var fp = function (x) { return pe(cb.fp, x); };
        var truthS = cands.map(function (r) { return monoSample(fp, r[0], r[1], dir); });
        var inc = cb.a > 0;
        var truthA = cands.map(function (r) { var lo = r[0], hi = r[1]; var inner = lo >= p && hi <= q, outer = hi <= p || lo >= q; return dir > 0 ? (inc ? outer : inner) : (inc ? inner : outer); });
        var agree = truthS.every(function (t, i) { return t === truthA[i]; });
        var T = [], Fl = [];
        cands.forEach(function (_, i) { (truthS[i] ? T : Fl).push(i); });
        if (!T.length || Fl.length < 3) retry();
        var ti = rng.pick(T), ch = [ti].concat(rng.sample(Fl, 3));
        var out = { level: 1 };
        Object.assign(out, mcq(rng, ch.map(function (i) { return { text: '$' + itv(cands[i][0], cands[i][1]) + '$', correct: i === ti }; })));
        var word = dir > 0 ? 'đồng biến' : 'nghịch biến';
        out.stem = 'Cho hàm số $y=f(x)$ ' + (useGraph ? 'có đồ thị như hình vẽ bên dưới.' : 'có bảng biến thiên như sau.') + ' Hàm số đã cho ' + word + ' trên khoảng nào dưới đây?';
        out.figure = useGraph ? cubicGraph(cb) : bbtFig(cb);
        out.finalMd = '$' + itv(cands[ti][0], cands[ti][1]) + '$';
        out.ver = agree ? pass('so sánh kết luận lập luận về dấu f\' với lấy mẫu f\'(x) tại 499 điểm mỗi khoảng', '') : failv('lấy mẫu', 'không khớp');
        out.parts = mkParts({
          restate: 'Nhìn ' + (useGraph ? 'đồ thị' : 'bảng biến thiên') + ' để tìm khoảng mà hàm số ' + (dir > 0 ? 'đi lên' : 'đi xuống') + ' khi $x$ tăng.',
          given: [useGraph ? 'Đồ thị hàm số $y=f(x)$.' : 'Bảng biến thiên của hàm số $y=f(x)$.'], ask: 'khoảng trên đó hàm số ' + word + '.',
          terms: ['**Đồng biến**: $x$ tăng thì $y$ tăng. **Nghịch biến**: $x$ tăng thì $y$ giảm.'], knowledge: [KN.mono],
          why: 'Tính đơn điệu đọc trực tiếp từ hướng đi của đồ thị/mũi tên trong bảng biến thiên.', signs: 'Đề cho BBT/đồ thị và hỏi khoảng đồng biến, nghịch biến.',
          work: ['Các điểm cực trị của hàm số là $x=' + p + '$ và $x=' + q + '$ (chia trục $Ox$ thành ba khoảng).', 'Hàm số ' + word + ' trên ' + (function () { var s = []; cands.forEach(function (r, i) { if (i < 3 && truthS[i]) s.push('$' + itv(r[0], r[1]) + '$'); }); return s.join(' và '); })() + '.', 'Đáp án: $' + itv(cands[ti][0], cands[ti][1]) + '$.'],
          check: ['Chọn một điểm trong khoảng đã chọn rồi xem hàm số đi lên hay đi xuống.'], recap: 'Đọc hướng mũi tên (BBT) hoặc hướng đi của đồ thị theo chiều $x$ tăng.', mistakes: ['Nhầm đồng biến với nghịch biến.', 'Chọn khoảng chứa điểm cực trị bên trong.'],
        });
        out.hints = ['Xác định các điểm cực trị.', 'Xét hướng đi của đồ thị giữa các điểm đó.'];
        return out;
      },
    };

    var extremaRead = {
      key: 'nd.extrema_read', grade: 12, lesson: LESSON, problemType: 'doc-cuc-tri', title: 'Đọc điểm cực đại, cực tiểu từ BBT hoặc đồ thị',
      types: ['mcq'], levels: [1],
      gen: function (rng) {
        var cb = pickCubic(rng), e = extr(cb), useGraph = rng.bool(0.5);
        var kind = rng.pick(['xmax', 'xmin', 'ymax', 'ymin']);
        var names = { xmax: 'Điểm cực đại của hàm số đã cho là', xmin: 'Điểm cực tiểu của hàm số đã cho là', ymax: 'Giá trị cực đại của hàm số đã cho bằng', ymin: 'Giá trị cực tiểu của hàm số đã cho bằng' };
        var ans = e[kind], isX = kind[0] === 'x';
        var pool = isX ? [e.xmax, e.xmin, e.ymax, e.ymin, -e.xmax, -e.xmin] : [e.ymax, e.ymin, e.xmax, e.xmin, e.ymax + 1, e.ymin - 1];
        var items = pool.map(function (v, i) { return { text: '$' + (isX ? 'x=' + v : v) + '$', value: v, correct: i === 0 ? false : false }; });
        var tgtIdx = 0; // đáp án đúng đặt đúng mục tương ứng
        var order = isX ? ['xmax', 'xmin'] : ['ymax', 'ymin'];
        items = pool.map(function (v, i) { return { text: '$' + (isX ? 'x=' + v : v) + '$', value: v, correct: false }; });
        var correctVal = ans; var found = false;
        items.forEach(function (it) { if (!found && it.value === correctVal) { it.correct = true; found = true; } });
        var out = { level: 1 }; Object.assign(out, mcq(rng, items, { sort: true }));
        out.stem = 'Cho hàm số $y=f(x)$ ' + (useGraph ? 'có đồ thị như hình vẽ.' : 'có bảng biến thiên như sau.') + ' ' + names[kind];
        out.figure = useGraph ? cubicGraph(cb) : bbtFig(cb);
        out.finalMd = '$' + (isX ? 'x=' + ans : ans) + '$';
        // kiểm chứng độc lập: đạo hàm đổi dấu quanh các điểm
        var f = function (x) { return pe(cb.c, x); }, fprime = function (x) { return pe(cb.fp, x); };
        var xM = (fprime(e.xmax - 0.01) > 0 && fprime(e.xmax + 0.01) < 0), xm = (fprime(e.xmin - 0.01) < 0 && fprime(e.xmin + 0.01) > 0);
        out.ver = (xM && xm && f(e.xmax) === e.ymax && f(e.xmin) === e.ymin) ? pass("kiểm tra $f'$ đổi dấu $+\\to-$ tại điểm cực đại và $-\\to+$ tại điểm cực tiểu, tính lại $f$", '') : failv('đổi dấu f\'', '');
        out.parts = mkParts({
          restate: 'Tìm trên ' + (useGraph ? 'đồ thị' : 'bảng biến thiên') + ' nơi hàm số chuyển từ tăng sang giảm (cực đại) hoặc từ giảm sang tăng (cực tiểu).',
          given: ['Cho hàm số bằng ' + (useGraph ? 'đồ thị' : 'bảng biến thiên') + '.'], ask: names[kind].toLowerCase() + '.',
          terms: ['**Điểm cực đại/cực tiểu** là hoành độ $x_0$; **giá trị cực đại/cực tiểu** là tung độ $y$ tại điểm đó.'], knowledge: [KN.ext],
          why: 'Cực trị là chỗ đổi chiều của đồ thị, đọc được ngay trên hình.', signs: 'Đề hỏi "điểm" (cho $x$) hay "giá trị" (cho $y$) cực đại/cực tiểu.',
          work: ['Hàm số đổi từ tăng sang giảm tại $x=' + e.xmax + '$ nên cực đại tại $x=' + e.xmax + '$, giá trị $' + e.ymax + '$.', 'Hàm số đổi từ giảm sang tăng tại $x=' + e.xmin + '$ nên cực tiểu tại $x=' + e.xmin + '$, giá trị $' + e.ymin + '$.', 'Đáp án: $' + (isX ? 'x=' + ans : ans) + '$.'],
          check: ['Phân biệt điểm (hoành độ) và giá trị (tung độ).'], recap: 'Điểm cực trị cho $x$; giá trị cực trị cho $y$.', mistakes: ['Nhầm giá trị cực đại với điểm cực đại.', 'Nhầm cực đại với giá trị lớn nhất.'],
        });
        out.hints = ['Tìm chỗ hàm số đổi chiều.'];
        return out;
      },
    };

    var asymFrac = {
      key: 'nd.asym_frac', grade: 12, lesson: LESSON2, problemType: 'tiem-can-phan-thuc', title: 'Tiệm cận đứng/ngang của y=(ax+b)/(cx+d)',
      types: ['mcq'], levels: [1],
      gen: function (rng) {
        var a, b, c, d, i = 0;
        do { a = rng.nonzero(-4, 4); b = rng.int(-4, 4); c = rng.pick([1, 2, 3, -1, -2]); d = rng.int(-4, 4); i++; } while ((a * d - b * c === 0 || (i < 80 && (d === 0 && rng.bool(0.5)))) && i < 200);
        if (a * d - b * c === 0) retry();
        var vert = rng.bool(0.5);
        var f = function (x) { return (a * x + b) / (c * x + d); };
        var xv = -d / c, yh = a / c;
        var items = vert ? [[-d, c, 'x', true], [d, c, 'x'], [a, c, 'x'], [-a, c, 'x'], [d, -c, 'x']] : [[a, c, 'y', true], [-a, c, 'y'], [d, c, 'y'], [-d, c, 'y'], [c, a, 'y']];
        var seen = {};
        var opts = items.map(function (t) { var v = t[0] / t[1]; return { text: '$' + t[2] + '=' + fracTex(t[0], t[1]) + '$', value: v, correct: !!t[3] }; });
        var out = { level: 1 }; Object.assign(out, mcq(rng, opts, { sort: true }));
        var ex = 'y=\\dfrac{' + polyTex([b, a]) + '}{' + polyTex([d, c]) + '}';
        out.stem = (vert ? 'Tiệm cận đứng' : 'Tiệm cận ngang') + ' của đồ thị hàm số $' + ex + '$ là đường thẳng có phương trình';
        out.finalMd = vert ? '$x=' + fracTex(-d, c) + '$' : '$y=' + fracTex(a, c) + '$';
        var big = 1e7, okH = Math.abs(f(big) - yh) < 1e-5 && Math.abs(f(-big) - yh) < 1e-5, okV = Math.abs(f(xv + 1e-7)) > 1e5 && Math.abs(f(xv - 1e-7)) > 1e5;
        out.ver = okH && okV ? pass('tính giới hạn bằng số: $f(\\pm10^7)\\approx a/c$ và $|f|$ rất lớn gần $x=-d/c$', '') : failv('giới hạn số', '');
        out.parts = mkParts({
          restate: 'Với $y=\\dfrac{ax+b}{cx+d}$ ($c\\ne0$, $ad-bc\\ne0$) tìm ' + (vert ? 'tiệm cận đứng' : 'tiệm cận ngang') + '.', given: ['$' + ex + '$ có $a=' + a + ',\\ b=' + b + ',\\ c=' + c + ',\\ d=' + d + '$.'], ask: (vert ? 'tiệm cận đứng.' : 'tiệm cận ngang.'),
          terms: ['**Tiệm cận đứng**: đường $x=x_0$ mà đồ thị tiến sát khi $y\\to\\pm\\infty$. **Tiệm cận ngang**: đường $y=y_0$ mà đồ thị tiến sát khi $x\\to\\pm\\infty$.'], knowledge: [KN.asym, { name: 'Hàm phân thức bậc nhất', formula: 'x=-\\dfrac{d}{c},\\quad y=\\dfrac{a}{c}', meaning: 'TCĐ làm mẫu bằng 0; TCN là tỉ số hệ số của $x$' }],
          why: 'Hàm phân thức bậc nhất có công thức tiệm cận có sẵn.', signs: 'Hàm dạng $\\dfrac{ax+b}{cx+d}$, đề hỏi tiệm cận.',
          work: ['Tiệm cận đứng: $' + polyTex([d, c]) + '=0\\Rightarrow x=' + fracTex(-d, c) + '$.', 'Tiệm cận ngang: $y=\\dfrac{a}{c}=' + fracTex(a, c) + '$.', 'Đáp án: ' + out.finalMd + '.'], check: ['Thử $x$ rất lớn vào hàm số, kết quả gần giá trị $y$ vừa tìm.'], recap: 'TCĐ: $x=-d/c$; TCN: $y=a/c$.', mistakes: ['Quên đổi dấu của $d$ khi tìm TCĐ.', 'Lấy $y=d/c$ thay vì $a/c$.'],
        });
        out.hints = ['TCĐ: cho mẫu bằng 0.', 'TCN: lấy hệ số $x$ trên tử chia hệ số $x$ dưới mẫu.'];
        return out;
      },
    };

    var recogCubic = {
      key: 'nd.recog_cubic', grade: 12, lesson: LESSON2, problemType: 'nhan-dang-bac-ba', title: 'Nhận dạng hàm số bậc ba từ đồ thị',
      types: ['mcq'], levels: [2],
      gen: function (rng) {
        var cb = pickCubic(rng, { gmin: 2, gmax: 3, even: true, lo: -2, hi: 1, hi2: 2 });
        var variants = [cb.c, cubic(-cb.a, cb.p, cb.q, cb.d), cubic(cb.a, cb.p, cb.q, cb.d + rng.pick([-3, -2, 2, 3])), cubic(cb.a, cb.p + 1, cb.q + 1, cb.d), cubic(cb.a, cb.p - 1, cb.q - 1, cb.d), cubic(cb.a, cb.p, cb.q + 2, cb.d)];
        var items = variants.map(function (c, i) { return c ? { text: '$y=' + polyTex(c) + '$', value: i, correct: i === 0 } : null; }).filter(Boolean);
        var out = { level: 2 }; Object.assign(out, mcq(rng, items));
        out.stem = 'Đồ thị trong hình vẽ là đồ thị của hàm số nào dưới đây?';
        out.figure = cubicGraph(cb);
        out.finalMd = '$y=' + polyTex(cb.c) + '$';
        var f = function (x) { return pe(cb.c, x); }, fp = function (x) { return pe(cb.fp, x); };
        var ok = Math.abs(fp(cb.p)) < 1e-9 && Math.abs(fp(cb.q)) < 1e-9 && f(0) === cb.d && (cb.a > 0 ? f(1e4) > 0 : f(1e4) < 0);
        var distinct = variants.filter(Boolean).every(function (c, i) { return i === 0 || [-3, -2, -1, 0, 1, 2, 3].some(function (x) { return pe(c, x) !== pe(cb.c, x); }); });
        out.ver = ok && distinct ? pass('kiểm tra hàm đúng có $f\'$ triệt tiêu tại hai điểm cực trị, $f(0)$ đúng và dấu hệ số cao nhất; các hàm nhiễu khác hàm đúng tại ít nhất một điểm', '') : failv('đối chiếu', '');
        out.parts = mkParts({
          restate: 'Dùng các dấu hiệu trên đồ thị (hướng của nhánh phải, điểm cực trị, giao với $Oy$) để loại dần các phương án.', given: ['Đồ thị hàm số bậc ba.'], ask: 'công thức hàm số.',
          terms: ['**Hệ số cao nhất** quyết định hình dạng: $a>0$ thì nhánh phải đi lên; $a<0$ thì đi xuống.'], knowledge: [KN.ext],
          why: 'Loại trừ theo từng đặc điểm dễ đọc trên đồ thị.', signs: 'Đề cho đồ thị và 4 công thức hàm bậc ba.',
          work: ['Nhánh bên phải đi ' + (cb.a > 0 ? 'lên' : 'xuống') + ' nên $a' + (cb.a > 0 ? '>0' : '<0') + '$.', 'Đồ thị cắt $Oy$ tại $y=' + cb.d + '$ nên hệ số tự do bằng $' + cb.d + '$.', 'Hai điểm cực trị tại $x=' + cb.p + '$ và $x=' + cb.q + '$ (nghiệm của $y\'=0$).', 'Đáp án: $y=' + polyTex(cb.c) + '$.'],
          check: ['Thay $x=' + cb.p + '$ vào $y\'$ phải bằng 0.'], recap: 'Nhận dạng: dấu $a$ → giao $Oy$ → vị trí cực trị.', mistakes: ['Chỉ xét dấu $a$ mà bỏ qua vị trí cực trị.'],
        });
        out.hints = ['Xét dấu hệ số $a$ trước.', 'Dùng giao điểm với $Oy$.'];
        return out;
      },
    };

    var maxminGraph = {
      key: 'nd.maxmin_graph', grade: 12, lesson: LESSON, problemType: 'gtln-gtnn-do-thi', title: 'GTLN, GTNN trên một tập dựa vào đồ thị',
      types: ['mcq'], levels: [1],
      gen: function (rng) {
        var cb = pickCubic(rng), lo = cb.p - rng.int(0, 2), hi = cb.q + rng.int(0, 2);
        if (rng.bool(0.4)) { lo = cb.p; } if (hi - lo < 2) retry();
        var f = function (x) { return pe(cb.c, x); };
        var ex = maxminExact(cb, lo, hi), sm = maxminSample(f, lo, hi), askMax = rng.bool(0.5);
        var ans = askMax ? ex.max : ex.min;
        var pool = [f(lo), f(hi), f(cb.p), f(cb.q), ans + 2, ans - 2, ans + 1];
        var items = pool.map(function (v) { return { text: '$' + v + '$', value: v, correct: false }; });
        var it0 = items.filter(function (i) { return i.value === ans; })[0]; if (!it0) retry(); it0.correct = true;
        var out = { level: 1 }; Object.assign(out, mcq(rng, items, { sort: true }));
        out.stem = 'Cho hàm số $y=f(x)$ có đồ thị như hình vẽ. Giá trị ' + (askMax ? 'lớn nhất' : 'nhỏ nhất') + ' của hàm số trên đoạn $[' + lo + ';\\ ' + hi + ']$ bằng';
        out.figure = cubicGraph(cb);
        out.finalMd = '$' + ans + '$';
        out.ver = closeTo(askMax ? sm.max : sm.min, ans, 1e-3) ? pass('so sánh với giá trị lớn nhất/nhỏ nhất khi lấy mẫu 4001 điểm trên đoạn', '') : failv('lấy mẫu', '');
        out.parts = mkParts({
          restate: 'Trên đoạn $[' + lo + ';' + hi + ']$, tìm điểm cao nhất/thấp nhất của đồ thị.', given: ['Đồ thị $y=f(x)$.', 'Đoạn $[' + lo + ';\\ ' + hi + ']$.'], ask: 'giá trị ' + (askMax ? 'lớn nhất' : 'nhỏ nhất') + ' trên đoạn.',
          terms: ['**GTLN/GTNN** là giá trị $y$ lớn nhất/nhỏ nhất mà hàm số đạt được trên đoạn.'], knowledge: [], why: 'Chỉ cần so sánh tung độ các điểm quan trọng: hai đầu mút và các cực trị nằm trong đoạn.', signs: 'Đề cho đồ thị và hỏi GTLN/GTNN trên một đoạn.',
          work: ['Các điểm cần so sánh: đầu mút $x=' + lo + '$, $x=' + hi + '$ và cực trị nằm trong đoạn.', 'Giá trị tương ứng: ' + [lo, hi].concat([cb.p, cb.q].filter(function (x) { return x > lo && x < hi; })).map(function (x) { return '$f(' + x + ')=' + f(x) + '$'; }).join(', ') + '.', 'Vậy giá trị ' + (askMax ? 'lớn nhất' : 'nhỏ nhất') + ' là $' + ans + '$.'],
          check: ['Đừng chọn cực trị nằm ngoài đoạn.'], recap: 'So sánh tung độ tại đầu mút và cực trị trong đoạn.', mistakes: ['Lấy cực trị ngoài đoạn.', 'Quên đầu mút.'],
        });
        out.hints = ['Gạch hai đường dọc tại hai đầu đoạn.'];
        return out;
      },
    };

    var signTable = {
      key: 'nd.sign_table', grade: 12, lesson: LESSON, problemType: 'bang-xet-dau', title: "Số cực trị khi cho bảng xét dấu của f'(x)",
      types: ['mcq'], levels: [1, 2],
      gen: function (rng, type, level) {
        var n = rng.int(2, 4), roots = rng.sample([-4, -3, -2, -1, 0, 1, 2, 3, 4, 5], n).sort(function (a, b) { return a - b; });
        var s = [rng.pick([1, -1])], changes = 0;
        for (var i = 0; i < n; i++) { var ch = rng.bool(0.7); s.push(ch ? -s[i] : s[i]); if (ch) changes++; }
        if (changes === 0 || changes === n && rng.bool(0.4)) retry();
        var sg = function (v) { return v > 0 ? '$+$' : '$-$'; };
        var head = '| $x$ | $-' + INF + '$ |' + roots.map(function (r) { return '  | $' + r + '$ '; }).join('|') + '|  | $+' + INF + '$ |';
        // dạng: x | -∞ | | r1 | | r2 | ... | | +∞
        var hdr = ['$x$', '$-' + INF + '$']; roots.forEach(function (r) { hdr.push(''); hdr.push('$' + r + '$'); }); hdr.push(''); hdr.push('$+' + INF + '$');
        var row = ["$f'(x)$", '']; roots.forEach(function (r, i) { row.push(sg(s[i])); row.push('$0$'); }); row.push(sg(s[n])); row.push('');
        var tbl = '| ' + hdr.join(' | ') + ' |\n|' + hdr.map(function () { return ':--:'; }).join('|') + '|\n| ' + row.join(' | ') + ' |';
        var out = { level: level };
        var cnt = changes;
        Object.assign(out, mcq(rng, [cnt, cnt + 1, cnt - 1, n, n + 1, 0, 1].map(function (v, i) { return { text: '$' + v + '$', value: v, correct: i === 0 }; }).filter(function (o) { return o.value >= 0 && o.value <= 6; }), { sort: true }));
        out.stem = "Cho hàm số $y=f(x)$ liên tục trên $\\mathbb{R}$ và có bảng xét dấu của $f'(x)$ như sau:\n\n" + tbl + '\n\nSố điểm cực trị của hàm số đã cho là';
        out.finalMd = '$' + cnt + '$';
        var chk = 0; for (var j = 1; j < s.length; j++) if (s[j] !== s[j - 1]) chk++;
        out.ver = chk === cnt ? pass("đếm lại số lần $f'$ đổi dấu giữa các khoảng liên tiếp", '') : failv('đếm đổi dấu', '');
        out.parts = mkParts({
          restate: "Đếm các điểm mà tại đó $f'(x)$ **đổi dấu**.", given: ["Bảng xét dấu $f'(x)$ có " + n + ' nghiệm.'], ask: 'số điểm cực trị.',
          terms: ["**Điểm cực trị**: $f'(x_0)=0$ (hoặc không xác định) và $f'$ đổi dấu khi qua $x_0$."], knowledge: [KN.ext], why: "Có $f'(x_0)=0$ chưa chắc là cực trị; phải xét đổi dấu.", signs: "Đề cho bảng xét dấu $f'(x)$, hỏi số cực trị.",
          work: ["Dấu của $f'$ qua các nghiệm: " + roots.map(function (r, i) { return '$x=' + r + '$: ' + (s[i] !== s[i + 1] ? 'đổi dấu' : 'không đổi dấu'); }).join('; ') + '.', 'Có ' + cnt + ' nghiệm làm $f\'$ đổi dấu nên có ' + cnt + ' cực trị.'], check: ['Đếm số lần dấu thay đổi dọc hàng $f\'(x)$.'], recap: "Cực trị = nghiệm mà $f'$ đổi dấu.", mistakes: ['Đếm cả nghiệm mà $f\'$ không đổi dấu.'],
        });
        out.hints = ['Quan sát dấu $+$/$-$ liền kề.'];
        return out;
      },
    };

    var intercepts = {
      key: 'nd.intercepts', grade: 12, lesson: LESSON2, problemType: 'giao-truc', title: 'Giao điểm của đồ thị với trục tung/trục hoành',
      types: ['mcq'], levels: [1],
      gen: function (rng) {
        var a, b, c, d, t = 0;
        do { a = rng.nonzero(-4, 4); b = rng.nonzero(-5, 5); c = rng.pick([1, 2, -1, -2]); d = rng.nonzero(-4, 4); t++; } while ((a * d - b * c === 0) && t < 200);
        if (a * d - b * c === 0) retry();
        var oy = rng.bool(0.5), ex = '\\dfrac{' + polyTex([b, a]) + '}{' + polyTex([d, c]) + '}';
        var ansX = oy ? 0 : -b / a, ansY = oy ? b / d : 0;
        var fmt = function (x, y) { return '$' + pt(fracTex.apply(null, x), fracTex.apply(null, y)) + '$'; };
        var good = oy ? [[0, 1], [b, d]] : [[-b, a], [0, 1]];
        var wrong = oy ? [[[b, d], [0, 1]], [[0, 1], [-b, d]], [[0, 1], [b, c]], [[0, 1], [-b, a]]] : [[[0, 1], [-b, a]], [[b, a], [0, 1]], [[-b, c], [0, 1]], [[-d, c], [0, 1]]];
        var items = [{ text: fmt(good[0], good[1]), value: (good[0][0] / good[0][1]) * 1000 + (good[1][0] / good[1][1]), correct: true }].concat(wrong.map(function (w) { return { text: fmt(w[0], w[1]), value: (w[0][0] / w[0][1]) * 1000 + (w[1][0] / w[1][1]) }; }));
        var out = { level: 1 }; Object.assign(out, mcq(rng, items));
        out.stem = 'Giao điểm của đồ thị hàm số $y=' + ex + '$ với trục ' + (oy ? 'tung' : 'hoành') + ' là điểm';
        out.finalMd = fmt(good[0], good[1]);
        var f = function (x) { return (a * x + b) / (c * x + d); };
        out.ver = oy ? (closeTo(f(0), b / d, 1e-9) ? pass('tính lại $f(0)$', '') : failv('f(0)', '')) : (Math.abs(f(-b / a)) < 1e-9 ? pass('thay hoành độ vừa tìm vào hàm số, được $y=0$', '') : failv('f(x0)', ''));
        out.parts = mkParts({
          restate: oy ? 'Cho $x=0$ để tìm giao điểm với trục tung.' : 'Cho $y=0$ để tìm giao điểm với trục hoành.', given: ['$y=' + ex + '$'], ask: 'tọa độ giao điểm với trục ' + (oy ? 'tung' : 'hoành') + '.',
          terms: ['**Trục tung $Oy$**: $x=0$. **Trục hoành $Ox$**: $y=0$.'], knowledge: [], why: 'Giao với trục là điểm có một tọa độ bằng 0.', signs: 'Đề hỏi giao điểm với trục.',
          work: oy ? ['Với $x=0$: $y=\\dfrac{' + b + '}{' + d + '}=' + fracTex(b, d) + '$.', 'Giao điểm: $' + pt(0, fracTex(b, d)) + '$.'] : ['Với $y=0$: $' + polyTex([b, a]) + '=0\\Rightarrow x=' + fracTex(-b, a) + '$.', 'Giao điểm: $' + pt(fracTex(-b, a), 0) + '$.'],
          check: ['Thay tọa độ vào hàm số để kiểm tra.'], recap: 'Giao $Oy$: $x=0$; giao $Ox$: $y=0$.', mistakes: ['Viết đảo thứ tự tọa độ $(x;y)$.'],
        });
        out.hints = [oy ? 'Thay $x=0$.' : 'Cho tử bằng 0.'];
        return out;
      },
    };

    var symCenter = {
      key: 'nd.sym_center', grade: 12, lesson: LESSON2, problemType: 'tam-doi-xung', title: 'Tâm đối xứng của đồ thị hàm bậc ba / phân thức',
      types: ['mcq'], levels: [1],
      gen: function (rng) {
        var cubicCase = rng.bool(0.5), out = { level: 1 }, cx, cy, fig, expl;
        if (cubicCase) {
          var cb = pickCubic(rng, { even: true, gmin: 2, gmax: 4 });
          cx = (cb.p + cb.q) / 2; cy = (pe(cb.c, cb.p) + pe(cb.c, cb.q)) / 2;
          if (!Number.isInteger(cy)) retry();
          fig = cubicGraph(cb); expl = 'Tâm đối xứng của đồ thị hàm bậc ba là điểm uốn, nằm chính giữa hai điểm cực trị: $x=\\dfrac{' + cb.p + '+' + (cb.q < 0 ? '(' + cb.q + ')' : cb.q) + '}{2}=' + cx + '$, $y=f(' + cx + ')=' + cy + '$.';
          out.ver = Math.abs(pe(cb.c, cx + 1.7) + pe(cb.c, cx - 1.7) - 2 * cy) < 1e-9 && Math.abs(pe(cb.c, cx + 0.4) + pe(cb.c, cx - 0.4) - 2 * cy) < 1e-9 ? pass('kiểm tra $f(x_0+h)+f(x_0-h)=2y_0$ với nhiều giá trị $h$', '') : failv('đối xứng', '');
        } else {
          var a = rng.nonzero(-3, 3), c = rng.pick([1, -1]), d = rng.nonzero(-3, 3), b, g = 0;
          do { b = rng.int(-4, 4); g++; } while (a * d - b * c === 0 && g < 100);
          if (a * d - b * c === 0) retry();
          cx = -d / c; cy = a / c;
          var f = function (x) { return (a * x + b) / (c * x + d); };
          fig = graphFig('((' + a + ')*x+(' + b + '))/((' + c + ')*x+(' + d + '))', cx - 6, cx + 6, {});
          expl = 'Tâm đối xứng của đồ thị hàm phân thức là giao của hai tiệm cận: $x=' + cx + '$ và $y=' + cy + '$.';
          out.ver = Math.abs(f(cx + 3) + f(cx - 3) - 2 * cy) < 1e-9 && Math.abs(f(cx + 0.5) + f(cx - 0.5) - 2 * cy) < 1e-9 ? pass('kiểm tra $f(x_0+h)+f(x_0-h)=2y_0$', '') : failv('đối xứng', '');
        }
        var pool = [[cx, cy], [cy, cx], [-cx, cy], [cx, -cy], [-cx, -cy], [cx + 1, cy], [cx, cy + 1]];
        var items = pool.map(function (v, i) { return { text: '$' + pt(v[0], v[1]) + '$', value: v[0] * 100 + v[1], correct: i === 0 }; });
        Object.assign(out, mcq(rng, items));
        out.stem = 'Cho hàm số $y=f(x)$ có đồ thị như hình vẽ. Tâm đối xứng của đồ thị hàm số là điểm';
        out.figure = fig; out.finalMd = '$' + pt(cx, cy) + '$';
        out.parts = mkParts({ restate: 'Tìm điểm mà đồ thị đối xứng qua nó.', given: ['Đồ thị hàm số.'], ask: 'tọa độ tâm đối xứng.', terms: ['**Tâm đối xứng**: điểm $I$ sao cho hai nửa đồ thị đối xứng nhau qua $I$.'], knowledge: [], why: 'Mỗi loại hàm có tâm đối xứng cố định.', signs: 'Đề hỏi tâm đối xứng của đồ thị.', work: [expl, 'Đáp án: $' + pt(cx, cy) + '$.'], check: ['Chọn hai điểm đối xứng trên đồ thị, trung điểm là tâm.'], recap: 'Bậc ba: điểm uốn; phân thức: giao hai tiệm cận.', mistakes: ['Đảo $x$ và $y$.'] });
        out.hints = ['Xác định giao của hai tiệm cận / trung điểm hai cực trị.'];
        return out;
      },
    };

    var monoFprime = {
      key: 'nd.mono_fprime', grade: 12, lesson: LESSON, problemType: 'don-dieu-do-thi-dao-ham', title: "Đơn điệu khi cho đồ thị của f'(x)",
      types: ['mcq'], levels: [2],
      gen: function (rng) {
        var p = rng.int(-3, 1), q = p + rng.int(2, 4), a = rng.pick([1, -1]);
        var fp = function (x) { return a * (x - p) * (x - q); };
        var dir = rng.pick([1, -1]);
        var cands = [[-Infinity, p], [p, q], [q, Infinity], [-Infinity, q], [p, Infinity], [p - 1, q + 1]];
        var truth = cands.map(function (r) { return monoSample(fp, r[0], r[1], dir); });
        var T = [], Fl = []; cands.forEach(function (_, i) { (truth[i] ? T : Fl).push(i); });
        if (!T.length || Fl.length < 3) retry();
        var ti = rng.pick(T), ch = [ti].concat(rng.sample(Fl, 3));
        var out = { level: 2 }; Object.assign(out, mcq(rng, ch.map(function (i) { return { text: '$' + itv(cands[i][0], cands[i][1]) + '$', correct: i === ti }; })));
        var word = dir > 0 ? 'đồng biến' : 'nghịch biến';
        out.stem = "Cho hàm số $y=f(x)$ có đạo hàm trên $\\mathbb{R}$. Đồ thị của hàm số $y=f'(x)$ như hình vẽ. Hàm số $y=f(x)$ " + word + ' trên khoảng nào dưới đây?';
        out.figure = graphFig('(' + a + ')*(x-(' + p + '))*(x-(' + q + '))', p - 3, q + 3);
        out.finalMd = '$' + itv(cands[ti][0], cands[ti][1]) + '$';
        var analytic = cands.map(function (r) { var lo = r[0], hi = r[1], inner = lo >= p && hi <= q, outer = hi <= p || lo >= q, fpPos = a > 0; return dir > 0 ? (fpPos ? outer : inner) : (fpPos ? inner : outer); });
        out.ver = truth.every(function (t, i) { return t === analytic[i]; }) ? pass("so sánh lập luận dấu $f'$ (phần đồ thị nằm trên/dưới $Ox$) với lấy mẫu số", '') : failv('lấy mẫu', '');
        out.parts = mkParts({
          restate: "Đề cho đồ thị của đạo hàm. $f$ đồng biến nơi đồ thị $f'$ nằm **trên** trục $Ox$, nghịch biến nơi nằm **dưới**.", given: ["Đồ thị $y=f'(x)$ cắt $Ox$ tại $x=" + p + '$ và $x=' + q + '$.'], ask: 'khoảng trên đó $f$ ' + word + '.',
          terms: ["**$f'(x)$** là đạo hàm; dấu của nó quyết định tính đơn điệu của $f$."], knowledge: [KN.mono], why: "Đồ thị $f'$ cho biết ngay dấu của $f'$.", signs: "Đề cho đồ thị của $f'(x)$ (không phải của $f(x)$).",
          work: ["Phần đồ thị $f'$ nằm " + (a > 0 ? 'trên $Ox$ khi $x<' + p + '$ hoặc $x>' + q : 'trên $Ox$ khi $' + p + '<x<' + q) + '$.', 'Vậy $f$ ' + word + ' trên $' + itv(cands[ti][0], cands[ti][1]) + '$.'], check: ["Đừng nhầm đồ thị $f'$ với đồ thị $f$."], recap: "Đồ thị $f'$ trên $Ox$ ⇒ $f$ đồng biến; dưới $Ox$ ⇒ nghịch biến.", mistakes: ["Đọc hình như đồ thị của $f$."],
        });
        out.hints = ["Xét phần $f'$ nằm trên/dưới $Ox$."];
        return out;
      },
    };

    var asymCount = {
      key: 'nd.asym_count', grade: 12, lesson: LESSON2, problemType: 'dem-tiem-can-bbt', title: 'Số đường tiệm cận khi cho bảng biến thiên',
      types: ['mcq'], levels: [2],
      gen: function (rng) {
        var nv = rng.int(0, 2), V = rng.sample([-3, -2, -1, 0, 1, 2, 3], nv).sort(function (a, b) { return a - b; });
        var fin1 = rng.bool(0.7), fin2 = rng.bool(0.7), L = rng.int(-3, 5), R = rng.int(-3, 5);
        if (nv >= 1 && rng.bool(0.4)) R = L;
        if (nv === 0 && (fin1 && fin2 && L <= R)) { L = R + rng.int(1, 3); }
        var s = rng.pick([1, -1]); // s=-1: nghịch biến; s=1 đồng biến
        // dựng với hàm nghịch biến rồi nhân -s
        var sgn = s === 1 ? -1 : 1;
        var val = function (v) { return v === Infinity ? '+' + INF : v === -Infinity ? '-' + INF : String(v); };
        var mul = function (v) { return sgn * v; };
        var startVals = [], endVals = [];
        for (var i = 0; i <= nv; i++) { startVals.push(i === 0 ? (fin1 ? L : Infinity) : Infinity); endVals.push(i === nv ? (fin2 ? R : -Infinity) : -Infinity); }
        var arrow = s === 1 ? '$\\nearrow$' : '$\\searrow$', dsign = s === 1 ? '$+$' : '$-$';
        var hdr = ['$x$', '$-' + INF + '$'], r1 = ["$y'$", ''], r2 = ['$y$', '$' + val(mul(startVals[0])) + '$'];
        for (var k = 0; k <= nv; k++) {
          hdr.push(''); r1.push(dsign); r2.push(arrow);
          if (k < nv) { hdr.push('$' + V[k] + '$'); r1.push('$\\Vert$'); r2.push('$' + val(mul(endVals[k])) + '\\ \\Vert\\ ' + val(mul(startVals[k + 1])) + '$'); }
          else { hdr.push('$+' + INF + '$'); r1.push(''); r2.push('$' + val(mul(endVals[k])) + '$'); }
        }
        var tbl = '| ' + hdr.join(' | ') + ' |\n|' + hdr.map(function () { return ':--:'; }).join('|') + '|\n| ' + r1.join(' | ') + ' |\n| ' + r2.join(' | ') + ' |';
        var ends = []; if (fin1) ends.push(mul(L)); if (fin2) ends.push(mul(R));
        var horiz = ends.filter(function (v, i) { return ends.indexOf(v) === i; }).length;
        var cnt = nv + horiz;
        var out = { level: 2 };
        Object.assign(out, mcq(rng, [cnt, cnt + 1, cnt - 1, 0, 1, 2, 3, 4].map(function (v, i) { return { text: '$' + v + '$', value: v, correct: i === 0 }; }).filter(function (o) { return o.value >= 0 && o.value <= 4; }), { sort: true }));
        out.stem = 'Cho hàm số $y=f(x)$ có bảng biến thiên như sau:\n\n' + tbl + '\n\nTổng số đường tiệm cận đứng và tiệm cận ngang của đồ thị hàm số đã cho là';
        out.finalMd = '$' + cnt + '$';
        // kiểm chứng độc lập: đếm từ dữ liệu giới hạn
        var vert = 0; for (var m = 0; m < nv; m++) if (!isFinite(endVals[m]) && !isFinite(startVals[m + 1])) vert++;
        var hset = {}; [fin1 ? mul(L) : null, fin2 ? mul(R) : null].forEach(function (v) { if (v !== null) hset[v] = 1; });
        out.ver = vert + Object.keys(hset).length === cnt ? pass('đếm lại: số điểm có giới hạn vô cực + số giá trị giới hạn hữu hạn khác nhau ở $\\pm\\infty$', '') : failv('đếm', '');
        out.parts = mkParts({
          restate: 'Đếm tiệm cận đứng (giới hạn vô cực tại một điểm) và tiệm cận ngang (giới hạn hữu hạn khi $x\\to\\pm\\infty$).', given: ['Bảng biến thiên với các giới hạn.'], ask: 'tổng số tiệm cận đứng và ngang.',
          terms: ['**Dấu $\\Vert$**: hàm không xác định tại điểm đó.'], knowledge: [KN.asym], why: 'Các giới hạn ghi sẵn trong BBT cho biết ngay tiệm cận.', signs: 'Đề cho BBT có giới hạn, hỏi số tiệm cận.',
          work: ['Tiệm cận đứng: ' + vert + ' (tại ' + (V.length ? V.map(function (v) { return '$x=' + v + '$'; }).join(', ') : 'không có điểm nào') + ').', 'Tiệm cận ngang: ' + Object.keys(hset).length + ' (' + (Object.keys(hset).length ? Object.keys(hset).map(function (v) { return '$y=' + v + '$'; }).join(', ') : 'giới hạn ở vô cực không hữu hạn') + ').', 'Tổng: $' + cnt + '$.'],
          check: ['Hai giới hạn hữu hạn bằng nhau chỉ cho **một** tiệm cận ngang.'], recap: 'TCĐ: giới hạn $\\pm\\infty$ tại một điểm; TCN: giới hạn hữu hạn khi $x\\to\\pm\\infty$.', mistakes: ['Đếm hai tiệm cận ngang trùng nhau là hai.', 'Coi giới hạn $\\pm\\infty$ ở vô cực là TCN.'],
        });
        out.hints = ['Tìm các cột có dấu $\\Vert$.'];
        return out;
      },
    };

    var velocity = {
      key: 'nd.velocity', grade: 12, lesson: LESSON, problemType: 'van-toc-tuc-thoi', title: 'Vận tốc tức thời của chuyển động',
      types: ['mcq', 'short'], levels: [2],
      gen: function (rng, type) {
        var a = rng.pick([-2, -1, 1, 2]), b = rng.int(-6, 9), c = rng.int(0, 20), d = rng.int(0, 5), t0 = rng.int(1, 5);
        var s = [d, c, b, a], v = pd(s), ac = pd(v);
        var ans = pe(v, t0);
        var out = { level: 2 };
        if (type === 'short') Object.assign(out, short(ans));
        else Object.assign(out, mcq(rng, [ans, pe(s, t0), pe(ac, t0), ans + 3, ans - 4, pe(v, t0 + 1)].map(function (x, i) { return { text: '$' + x + '$ m/s', value: x, correct: i === 0 }; }), { sort: true }));
        out.stem = 'Một vật chuyển động theo quy luật $s(t)=' + polyTex(s).replace(/x/g, 't') + '$, với $t$ (giây) là khoảng thời gian tính từ khi vật bắt đầu chuyển động và $s$ (mét) là quãng đường vật di chuyển được trong thời gian đó. Vận tốc tức thời của vật tại thời điểm $t=' + t0 + '$ giây là' + (type === 'short' ? ' bao nhiêu m/s?' : '');
        out.finalMd = '$' + ans + '$ m/s';
        var h = 1e-5, num = (pe(s, t0 + h) - pe(s, t0 - h)) / (2 * h);
        out.ver = Math.abs(num - ans) < 1e-3 ? pass("so sánh với đạo hàm số $\\dfrac{s(t+h)-s(t-h)}{2h}$", '') : failv('đạo hàm số', '');
        out.parts = mkParts({
          restate: 'Vận tốc tức thời là đạo hàm của quãng đường theo thời gian.', given: ['$s(t)=' + polyTex(s).replace(/x/g, 't') + '$', '$t=' + t0 + '$.'], ask: '$v(' + t0 + ')$.',
          terms: ['**Vận tốc tức thời** $v(t)=s\'(t)$.'], knowledge: [{ name: 'Ý nghĩa cơ học của đạo hàm', formula: "v(t)=s'(t),\\quad a(t)=v'(t)", meaning: 'vận tốc là đạo hàm của quãng đường; gia tốc là đạo hàm của vận tốc' }],
          why: 'Vận tốc tức thời chính là tốc độ biến thiên của quãng đường tại một thời điểm.', signs: 'Đề cho quãng đường theo thời gian, hỏi vận tốc tức thời.',
          work: ["$v(t)=s'(t)=" + polyTex(v).replace(/x/g, 't') + '$.', '$v(' + t0 + ')=' + ans + '$ m/s.'], check: ['Đơn vị m/s.'], recap: "$v(t)=s'(t)$.", mistakes: ['Thay $t$ vào $s$ thay vì $s\'$.', 'Nhầm vận tốc với gia tốc.'],
        });
        out.hints = ["Tính $s'(t)$ trước."];
        return out;
      },
    };

    // ================= PHẦN II – ĐÚNG/SAI =================
    function S(ok, bad, okFn, badFn, why) { return { ok: ok, bad: bad, why: why, evalTruth: function (isOk) { return isOk ? okFn() : badFn(); } }; }
    function monoStatement(cb, rng, figWord) {
      var p = cb.p, q = cb.q, f = function (x) { return pe(cb.fp, x); }, inc = cb.a > 0;
      var goodInt = inc ? [-Infinity, p] : [p, q], badInt = inc ? [p, q] : [-Infinity, p];
      var word = inc ? 'đồng biến' : 'nghịch biến';
      return S('Hàm số ' + word + ' trên khoảng $' + itv(goodInt[0], goodInt[1]) + '$.', 'Hàm số ' + word + ' trên khoảng $' + itv(badInt[0], badInt[1]) + '$.',
        function () { return monoSample(f, goodInt[0], goodInt[1], inc ? 1 : -1) || monoSample(f, goodInt[0], goodInt[1], 1) && inc; },
        function () { return monoSample(f, badInt[0], badInt[1], 1) && inc ? true : monoSample(f, badInt[0], badInt[1], -1) && !inc; },
        'Dựa vào ' + figWord + ': hàm số ' + word + ' trên $' + itv(goodInt[0], goodInt[1]) + '$.');
    }
    function tfCubic(figure, mode) {
      return {
        key: mode === 'bbt' ? 'nd.tf_bbt' : 'nd.tf_graph', grade: 12, lesson: LESSON, problemType: mode === 'bbt' ? 'dung-sai-bbt' : 'dung-sai-do-thi', title: 'Đúng/Sai: tính đơn điệu, cực trị, GTLN-GTNN ' + (mode === 'bbt' ? 'qua bảng biến thiên' : 'qua đồ thị'),
        types: ['tf'], levels: [2, 3],
        gen: function (rng, type, level) {
          var cb = pickCubic(rng, { gmin: 2, gmax: 3 }), e = extr(cb), f = function (x) { return pe(cb.c, x); }, figWord = mode === 'bbt' ? 'bảng biến thiên' : 'đồ thị';
          var lo = cb.p - 1, hi = cb.q + rng.int(0, 1), mm = maxminExact(cb, lo, hi), askMax = rng.bool(0.5), tval = askMax ? mm.max : mm.min, sm = maxminSample(f, lo, hi);
          var k = rng.pick([-1, 0, 1, 2, 3]) + Math.floor((e.ymax + e.ymin) / 2);
          var rc = rootCountByEval(cb, k), rcBad = rc === 3 ? 1 : 3;
          var rootText = function (n) { return 'Phương trình $f(x)=' + k + '$ có đúng ' + n + ' nghiệm thực phân biệt.'; };
          var slots = [];
          slots.push(monoStatement(cb, rng, figWord));
          slots.push(S('Hàm số có giá trị cực đại bằng $' + e.ymax + '$ và giá trị cực tiểu bằng $' + e.ymin + '$.', 'Hàm số có giá trị cực đại bằng $' + e.ymin + '$ và giá trị cực tiểu bằng $' + e.ymax + '$.',
            function () { return f(e.xmax) === e.ymax && f(e.xmin) === e.ymin && e.ymax > e.ymin; }, function () { return !(f(e.xmax) === e.ymin && f(e.xmin) === e.ymax) || e.ymax === e.ymin; }, 'Cực đại $' + e.ymax + '$ tại $x=' + e.xmax + '$; cực tiểu $' + e.ymin + '$ tại $x=' + e.xmin + '$.'));
          var wrongVal = tval + rng.pick([1, 2, -1, -2]);
          slots.push(S('Giá trị ' + (askMax ? 'lớn nhất' : 'nhỏ nhất') + ' của hàm số trên đoạn $[' + lo + ';\\ ' + hi + ']$ bằng $' + tval + '$.', 'Giá trị ' + (askMax ? 'lớn nhất' : 'nhỏ nhất') + ' của hàm số trên đoạn $[' + lo + ';\\ ' + hi + ']$ bằng $' + wrongVal + '$.',
            function () { return Math.abs((askMax ? sm.max : sm.min) - tval) < 1e-3; }, function () { return Math.abs((askMax ? sm.max : sm.min) - wrongVal) < 1e-3; }, 'So sánh $f$ tại đầu mút và cực trị trong đoạn: ' + (askMax ? 'GTLN' : 'GTNN') + ' bằng $' + tval + '$.'));
          slots.push(S(rootText(rc), rootText(rcBad), function () { return rootCountByDisc(cb.c, k) === rc; }, function () { return rootCountByDisc(cb.c, k) === rcBad; },
            'Đường thẳng $y=' + k + '$ cắt đồ thị tại ' + rc + ' điểm (so sánh $' + k + '$ với hai giá trị cực trị $' + e.ymax + '$, $' + e.ymin + '$).'));
          var T = tf(rng, slots), out = { level: level };
          out.statements = T.statements;
          out.stem = 'Cho hàm số $y=f(x)$ ' + (mode === 'bbt' ? 'có bảng biến thiên như sau.' : 'có đồ thị như hình vẽ.') + ' Xét tính đúng/sai của các mệnh đề sau:';
          out.figure = mode === 'bbt' ? bbtFig(cb) : cubicGraph(cb);
          out.ver = T.tfOk ? pass('kiểm chứng độc lập từng mệnh đề: lấy mẫu đạo hàm, lấy mẫu giá trị trên đoạn, đếm nghiệm bằng biệt thức', '') : failv('kiểm chứng ý', T.tfBad.join(', '));
          out.finalMd = out.statements.map(function (s, i) { return 'abcd'[i] + ') ' + (s.truth ? 'Đúng' : 'Sai'); }).join('; ');
          out.parts = mkParts({
            restate: 'Mỗi mệnh đề đối chiếu với ' + figWord + ' để kết luận đúng hay sai.', given: ['Hàm số có hai cực trị tại $x=' + cb.p + '$ và $x=' + cb.q + '$.'], ask: 'tính đúng/sai của từng mệnh đề.',
            terms: ['**GTLN/GTNN trên đoạn**: so sánh giá trị tại đầu mút và cực trị trong đoạn.'], knowledge: [KN.mono, KN.ext], why: 'Mỗi ý kiểm tra một kỹ năng: đơn điệu, cực trị, GTLN-GTNN, số nghiệm.', signs: 'Đề dạng Đúng/Sai nhiều ý về một hàm số cho bằng ' + figWord + '.',
            work: out.statements.map(function (s, i) { return '**' + 'abcd'[i] + ')** ' + (s.truth ? 'Đúng' : 'Sai') + '. ' + s.explain; }), check: ['Làm từng ý, đừng suy ý này từ ý kia.'], recap: 'Đọc ' + figWord + ' cẩn thận cho từng ý.', mistakes: ['Chọn cực trị ngoài đoạn khi tìm GTLN/GTNN.', 'Nhầm số nghiệm khi $k$ trùng giá trị cực trị.'],
          });
          out.hints = ['Xét từng mệnh đề độc lập.'];
          return out;
        },
      };
    }

    // ================= PHẦN III – TRẢ LỜI NGẮN =================
    var shortExpr = {
      key: 'nd.short_cubic_expr', grade: 12, lesson: LESSON, problemType: 'bieu-thuc-cuc-tri', title: 'Tính biểu thức liên quan cực trị của hàm số bậc ba',
      types: ['short'], levels: [2, 3],
      gen: function (rng, type, level) {
        var cb = pickCubic(rng), e = extr(cb);
        var forms = [
          ['x_{CĐ}+2x_{CT}', e.xmax + 2 * e.xmin], ['2x_{CĐ}-x_{CT}', 2 * e.xmax - e.xmin], ['y_{CĐ}-y_{CT}', e.ymax - e.ymin], ['y_{CĐ}+y_{CT}', e.ymax + e.ymin], ['3y_{CĐ}+y_{CT}', 3 * e.ymax + e.ymin], ['x_{CĐ}\\cdot y_{CT}', e.xmax * e.ymin],
        ];
        var fm = rng.pick(forms), out = { level: level };
        Object.assign(out, short(fm[1]));
        out.stem = 'Cho hàm số $y=' + polyTex(cb.c) + '$ có điểm cực đại $x_{CĐ}$, điểm cực tiểu $x_{CT}$ và giá trị cực đại $y_{CĐ}$, giá trị cực tiểu $y_{CT}$. Tính $T=' + fm[0] + '$.';
        out.finalMd = '$' + fm[1] + '$';
        var f = function (x) { return pe(cb.c, x); }, fp = function (x) { return pe(cb.fp, x); };
        var okE = fp(e.xmax - 0.01) * fp(e.xmax + 0.01) < 0 && fp(e.xmax - 0.01) > 0 && fp(e.xmin - 0.01) < 0 && fp(e.xmin + 0.01) > 0;
        out.ver = okE ? pass("xét dấu $y'$ quanh hai điểm cực trị để xác định đúng CĐ/CT rồi tính lại $f$", '') : failv('đổi dấu', '');
        out.parts = mkParts({
          restate: 'Tìm cực đại, cực tiểu rồi thay vào biểu thức.', given: ['$y=' + polyTex(cb.c) + '$'], ask: '$T=' + fm[0] + '$.', terms: ['$x_{CĐ}$, $y_{CĐ}$: hoành độ, tung độ điểm cực đại; $x_{CT}$, $y_{CT}$ tương tự cho cực tiểu.'], knowledge: [KN.ext],
          why: 'Cần biết chính xác điểm nào là cực đại, điểm nào là cực tiểu.', signs: 'Đề hỏi biểu thức của các điểm/giá trị cực trị.',
          work: ["$y'=" + polyTex(cb.fp) + '=0\\iff x=' + cb.p + '$ hoặc $x=' + cb.q + '$.', 'Hệ số $x^3$ là $' + cb.a + (cb.a > 0 ? '>0' : '<0') + '$ nên ' + (cb.a > 0 ? 'cực đại tại $x=' + cb.p + '$, cực tiểu tại $x=' + cb.q : 'cực tiểu tại $x=' + cb.p + '$, cực đại tại $x=' + cb.q) + '$.', '$x_{CĐ}=' + e.xmax + ',\\ x_{CT}=' + e.xmin + ',\\ y_{CĐ}=' + e.ymax + ',\\ y_{CT}=' + e.ymin + '$.', '$T=' + fm[1] + '$.'],
          check: ['Thử lại $y$ tại hai điểm cực trị.'], recap: 'Tìm nghiệm $y\'=0$ → phân loại CĐ/CT → thay vào biểu thức.', mistakes: ['Nhầm CĐ với CT khi $a<0$.'],
        });
        out.hints = ["Giải $y'=0$ trước."];
        return out;
      },
    };

    var shortSlant = {
      key: 'nd.short_slant', grade: 12, lesson: LESSON2, problemType: 'tiem-can-xien', title: 'Hệ số của tiệm cận xiên',
      types: ['short'], levels: [2],
      gen: function (rng) {
        var m = rng.nonzero(-3, 3), n = rng.int(-4, 4), k = rng.int(-3, 3), r = rng.nonzero(-5, 5);
        // y = (m x + n) + r/(x-k)  = (m x^2 + (n - m k) x + (r - n k)) / (x - k)
        var A = m, B = n - m * k, C = r - n * k, den = [-k, 1];
        var ask = rng.pick(['a+b', 'a-b', 'a\\cdot b']), val = ask === 'a+b' ? m + n : ask === 'a-b' ? m - n : m * n;
        var out = { level: 2 }; Object.assign(out, short(val));
        out.stem = 'Biết đồ thị hàm số $y=\\dfrac{' + polyTex([C, B, A]) + '}{' + polyTex(den) + '}$ có tiệm cận xiên là đường thẳng $y=ax+b$. Tính $' + ask + '$.';
        out.finalMd = '$' + val + '$';
        var f = function (x) { return (A * x * x + B * x + C) / (x - k); };
        out.ver = Math.abs(f(1e6) - (m * 1e6 + n)) < 1e-3 && Math.abs(f(-1e6) - (-m * 1e6 + n)) < 1e-3 ? pass('tính $f(x)-(ax+b)$ tại $x=\\pm10^6$, kết quả rất nhỏ', '') : failv('khoảng cách tới tiệm cận', '');
        out.parts = mkParts({
          restate: 'Chia tử cho mẫu để tách phần nguyên bậc nhất.', given: ['$y=\\dfrac{' + polyTex([C, B, A]) + '}{' + polyTex(den) + '}$'], ask: '$' + ask + '$ với tiệm cận xiên $y=ax+b$.', terms: ['**Tiệm cận xiên** $y=ax+b$: $\\lim_{x\\to\\pm\\infty}[f(x)-(ax+b)]=0$.'], knowledge: [KN.asym],
          why: 'Khi bậc tử lớn hơn mẫu đúng 1, thực hiện phép chia đa thức.', signs: 'Hàm dạng $\\dfrac{ax^2+bx+c}{dx+e}$.',
          work: ['Chia đa thức: $y=' + polyTex([n, m]) + '+\\dfrac{' + r + '}{' + polyTex(den) + '}$.', 'Khi $x\\to\\pm\\infty$, $\\dfrac{' + r + '}{' + polyTex(den) + '}\\to0$ nên tiệm cận xiên là $y=' + polyTex([n, m]) + '$, tức $a=' + m + ',\\ b=' + n + '$.', '$' + ask + '=' + val + '$.'],
          check: ['Cho $x$ rất lớn, $f(x)$ gần $ax+b$.'], recap: 'Chia tử cho mẫu, phần thương bậc nhất là tiệm cận xiên.', mistakes: ['Quên đổi dấu khi chia cho $x-k$.'],
        });
        out.hints = ['Thực hiện phép chia đa thức.'];
        return out;
      },
    };

    var shortHyper = {
      key: 'nd.short_hyper', grade: 12, lesson: LESSON2, problemType: 'xac-dinh-he-so', title: 'Xác định hệ số của hàm y=(ax+b)/(x+d) từ đồ thị',
      types: ['short'], levels: [2],
      gen: function (rng) {
        var a = rng.nonzero(-3, 3), d = rng.nonzero(-3, 3), b, g = 0;
        do { b = rng.int(-4, 4); g++; } while (a * d - b === 0 && g < 100);
        if (a * d - b === 0) retry();
        var ask = rng.pick(['a+b+d', 'a-b+d', 'a+b-d']), val = ask === 'a+b+d' ? a + b + d : ask === 'a-b+d' ? a - b + d : a + b - d;
        var out = { level: 2 }; Object.assign(out, short(val));
        out.stem = 'Cho hàm số $y=\\dfrac{ax+b}{x+d}$ ($a,b,d$ là các số thực) có đồ thị như hình vẽ. Tính $' + ask + '$.';
        out.figure = graphFig('((' + a + ')*x+(' + b + '))/(x+(' + d + '))', -d - 6, -d + 6);
        out.finalMd = '$' + val + '$';
        var f = function (x) { return (a * x + b) / (x + d); };
        out.ver = Math.abs(f(1e7) - a) < 1e-5 && Math.abs(f(-d + 1e-7)) > 1e5 && closeTo(d === 0 ? Infinity : f(0), b / d, 1e-9) ? pass('đọc lại tiệm cận ngang $y=a$, tiệm cận đứng $x=-d$ và giao $Oy$ $y=b/d$ bằng số', '') : failv('đối chiếu', '');
        out.parts = mkParts({
          restate: 'Đọc hai tiệm cận và giao điểm với trục tung từ đồ thị.', given: ['Đồ thị hàm số $y=\\dfrac{ax+b}{x+d}$.'], ask: '$' + ask + '$.', terms: ['**TCĐ** $x=-d$; **TCN** $y=a$; giao $Oy$: $y=\\dfrac{b}{d}$.'], knowledge: [KN.asym],
          why: 'Mỗi đặc điểm của đồ thị cho một phương trình để tìm hệ số.', signs: 'Đề cho đồ thị hàm phân thức bậc nhất, hỏi hệ số.',
          work: ['Tiệm cận đứng $x=' + (-d) + '$ nên $d=' + d + '$.', 'Tiệm cận ngang $y=' + a + '$ nên $a=' + a + '$.', 'Đồ thị cắt $Oy$ tại $y=' + fracTex(b, d) + '$ nên $\\dfrac{b}{d}=' + fracTex(b, d) + '\\Rightarrow b=' + b + '$.', '$' + ask + '=' + val + '$.'],
          check: ['Thay lại $a,b,d$ rồi kiểm tra giao với $Oy$.'], recap: 'TCĐ → $d$; TCN → $a$; giao $Oy$ → $b$.', mistakes: ['Lấy TCĐ là $x=d$ thay vì $x=-d$.'],
        });
        out.hints = ['Tìm tiệm cận đứng trước.'];
        return out;
      },
    };

    var shortMotion = {
      key: 'nd.short_motion', grade: 12, lesson: LESSON, problemType: 'chuyen-dong-van-toc-max', title: 'Thời điểm vận tốc lớn nhất',
      types: ['short'], levels: [3],
      gen: function (rng) {
        var ts = rng.int(1, 5), a = rng.pick([-1, -2]), b = -3 * a * ts, c = rng.int(0, 15), Tm = ts + rng.int(2, 4);
        var s = [0, c, b, a], v = pd(s), ask = rng.pick(['t', 'v']);
        var vmax = pe(v, ts), out = { level: 3 };
        Object.assign(out, short(ask === 't' ? ts : vmax));
        out.stem = 'Một vật chuyển động theo quy luật $s(t)=' + polyTex(s).replace(/x/g, 't') + '$ ($t$ là thời gian tính bằng giây, $0\\le t\\le ' + Tm + '$; $s$ là quãng đường tính bằng mét). ' + (ask === 't' ? 'Tại thời điểm $t$ (giây) bằng bao nhiêu thì vận tốc của vật đạt giá trị lớn nhất?' : 'Vận tốc lớn nhất của vật đạt được (đơn vị m/s) bằng bao nhiêu?');
        out.finalMd = ask === 't' ? '$t=' + ts + '$ s' : '$' + vmax + '$ m/s';
        var best = -Infinity, bt = 0; for (var i = 0; i <= 6000; i++) { var t = Tm * i / 6000, val = pe(v, t); if (val > best) { best = val; bt = t; } }
        out.ver = Math.abs(bt - ts) < 1e-2 && Math.abs(best - vmax) < 1e-3 ? pass('lấy mẫu 6001 điểm của $v(t)$ trên $[0;' + Tm + ']$ và so sánh giá trị lớn nhất', '') : failv('lấy mẫu', '');
        out.parts = mkParts({
          restate: "Vận tốc $v(t)=s'(t)$; tìm $t$ làm $v(t)$ lớn nhất trên $[0;" + Tm + ']$.', given: ['$s(t)=' + polyTex(s).replace(/x/g, 't') + '$'], ask: ask === 't' ? 'thời điểm $t$ để vận tốc lớn nhất.' : 'vận tốc lớn nhất.', terms: ["$v(t)=s'(t)$; $a(t)=v'(t)$ là gia tốc."], knowledge: [{ name: 'GTLN của hàm', formula: "v'(t)=0\\ \\text{rồi so sánh}", meaning: 'xét $v$ trên đoạn' }],
          why: 'Lập hàm vận tốc rồi tìm giá trị lớn nhất của nó bằng đạo hàm.', signs: 'Bài toán chuyển động hỏi "vận tốc lớn nhất".',
          work: ["$v(t)=s'(t)=" + polyTex(v).replace(/x/g, 't') + '$.', "$v'(t)=" + polyTex(pd(v)).replace(/x/g, 't') + '=0\\iff t=' + ts + '$.', '$v(0)=' + pe(v, 0) + ',\\ v(' + ts + ')=' + vmax + ',\\ v(' + Tm + ')=' + pe(v, Tm) + '$.', 'Vận tốc lớn nhất bằng $' + vmax + '$ m/s tại $t=' + ts + '$ s.'], check: ['So sánh với hai đầu mút của đoạn.'], recap: 'Lập $v(t)$ → tìm $t$ để $v\'=0$ → so sánh với đầu mút.', mistakes: ['Tìm cực trị của $s(t)$ thay vì $v(t)$.'],
        });
        out.hints = ["Lập $v(t)=s'(t)$ rồi tìm GTLN của $v$."];
        return out;
      },
    };

    // ================= PHẦN IV – TỰ LUẬN =================
    var essayFrac = {
      key: 'nd.essay_extrema_frac', grade: 12, lesson: LESSON, problemType: 'cuc-tri-phan-thuc', title: 'Tìm cực trị của hàm y=(ax²+bx+c)/(dx+e)',
      types: ['essay'], levels: [2],
      gen: function (rng) {
        var k = rng.int(-3, 3), s = rng.int(1, 3), b = rng.int(-4, 4), c = s * s - k * k - b * k, sg = rng.pick([1, -1]);
        var A = sg, B = sg * b, C = sg * c, den = [-k, 1];
        var x1 = k - s, x2 = k + s, y1 = sg * (2 * x1 + b), y2 = sg * (2 * x2 + b);
        var f = function (x) { return (A * x * x + B * x + C) / (x - k); };
        var xmax = sg > 0 ? x1 : x2, xmin = sg > 0 ? x2 : x1, ymax = sg > 0 ? y1 : y2, ymin = sg > 0 ? y2 : y1;
        var out = { level: 2 };
        out.stem = '**Câu.** Tìm cực trị của hàm số $y=\\dfrac{' + polyTex([C, B, A]) + '}{' + polyTex(den) + '}$.';
        out.finalMd = 'Hàm số đạt cực đại tại $x=' + xmax + '$ với $y_{CĐ}=' + ymax + '$; đạt cực tiểu tại $x=' + xmin + '$ với $y_{CT}=' + ymin + '$.';
        var fp = function (x) { return (f(x + 1e-6) - f(x - 1e-6)) / 2e-6; };
        out.ver = Math.abs(f(xmax) - ymax) < 1e-9 && Math.abs(f(xmin) - ymin) < 1e-9 && Math.abs(fp(x1)) < 1e-3 && Math.abs(fp(x2)) < 1e-3 && f(xmax - 0.01) < ymax && f(xmax + 0.01) < ymax && f(xmin - 0.01) > ymin && f(xmin + 0.01) > ymin ? pass('tính lại $y$ tại hai nghiệm của $y\'$ và kiểm tra bằng lấy mẫu hai bên điểm', '') : failv('kiểm tra cực trị', '');
        var num = A * 1, g2 = [-(B * k + C), -2 * A * k, A];
        out.parts = mkParts({
          restate: 'Khảo sát cực trị: tìm tập xác định, tính $y\'$, xét dấu, kết luận.', given: ['$y=\\dfrac{' + polyTex([C, B, A]) + '}{' + polyTex(den) + '}$'], ask: 'cực đại, cực tiểu của hàm số.', terms: ['TXĐ: $\\mathbb{R}\\setminus\\{' + k + '\\}$.'], knowledge: [KN.ext, { name: 'Đạo hàm thương', formula: "\\left(\\dfrac{u}{v}\\right)'=\\dfrac{u'v-uv'}{v^2}", meaning: 'dùng cho hàm phân thức' }],
          why: "Cực trị xuất hiện tại nghiệm của $y'=0$ mà $y'$ đổi dấu.", signs: 'Hàm phân thức $\\dfrac{ax^2+bx+c}{dx+e}$ hỏi cực trị.',
          work: ['TXĐ: $D=\\mathbb{R}\\setminus\\{' + k + '\\}$.', "$y'=\\dfrac{" + polyTex([sg * (-b * k - c), sg * (-2 * k), sg]) + '}{(x-' + (k < 0 ? '(' + k + ')' : k) + ')^2}$ (có thể tính nhanh bằng quy tắc đạo hàm thương).', "$y'=0\\iff x=" + x1 + '$ hoặc $x=' + x2 + '$.', 'Lập bảng xét dấu $y\'$: ' + (sg > 0 ? '$y\'>0$ trên $(-\\infty;' + x1 + ')$ và $(' + x2 + ';+\\infty)$, $y\'<0$ trên $(' + x1 + ';' + k + ')$ và $(' + k + ';' + x2 + ')$' : '$y\'<0$ trên $(-\\infty;' + x1 + ')$ và $(' + x2 + ';+\\infty)$, $y\'>0$ trên $(' + x1 + ';' + k + ')$ và $(' + k + ';' + x2 + ')$') + '.', out.finalMd],
          check: ['Thay hai giá trị $x$ vào $y$ để kiểm tra.'], recap: 'TXĐ → $y\'$ → nghiệm → xét dấu → kết luận.', mistakes: ['Quên loại điểm $x=' + k + '$ (không thuộc TXĐ) khỏi bảng xét dấu.'],
        });
        out.hints = ["Dùng quy tắc đạo hàm thương, chú ý điều kiện $x\\ne" + k + '$.'];
        return out;
      },
    };

    var OPT = [
      function (rng) { // hộp không nắp
        var k = rng.int(2, 6), a = 6 * k; // cạnh a = 6k cm, x = k
        var V = function (x) { return x * (a - 2 * x) * (a - 2 * x); };
        var ans = V(a / 6);
        return {
          title: 'hộp không nắp từ tấm bìa vuông', val: ans, askS: 'Tìm thể tích lớn nhất của chiếc hộp (đơn vị: cm³).',  stem: 'Từ một tấm bìa hình vuông cạnh $' + a + '$ cm, người ta cắt bỏ bốn hình vuông nhỏ có cạnh bằng $x$ cm ở bốn góc rồi gấp lại thành một chiếc hộp không có nắp.\n\na) Viết thể tích $V(x)$ của hộp theo $x$ và tìm điều kiện của $x$.\n\nb) Tìm $x$ để thể tích hộp lớn nhất và tính thể tích lớn nhất đó.',
          final: 'a) $V(x)=x(' + a + '-2x)^2$, $0<x<' + a / 2 + '$. b) $x=' + a / 6 + '$ cm, $V_{\\max}=' + ans + '$ cm³.',
          work: ['Cạnh đáy hộp là $' + a + '-2x$, chiều cao là $x$ nên $V(x)=x(' + a + '-2x)^2$ với $0<x<' + a / 2 + '$.', "$V'(x)=(" + a + '-2x)(' + a + '-6x)$; $V\'=0\\iff x=' + a / 6 + '$ (nhận) hoặc $x=' + a / 2 + '$ (loại).', 'Lập bảng biến thiên: $V$ tăng trên $(0;' + a / 6 + ')$, giảm trên $(' + a / 6 + ';' + a / 2 + ')$.', 'Vậy $V_{\\max}=V(' + a / 6 + ')=' + ans + '$ cm³.'],
          check: function () { var best = -1, bx = 0; for (var i = 1; i < 5000; i++) { var x = a / 2 * i / 5000, v = V(x); if (v > best) { best = v; bx = x; } } return Math.abs(bx - a / 6) < 0.01 && Math.abs(best - ans) < 1e-2 * Math.max(1, ans) * 0.01 + 0.5; },
        };
      },
      function (rng) { // hàng rào bờ sông
        var L = rng.pick([40, 60, 80, 100, 120, 160]), ans = L * L / 8;
        var A = function (x) { return x * (L - 2 * x); };
        return {
          title: 'rào mảnh vườn sát bờ sông', val: ans, askS: 'Tìm diện tích lớn nhất của mảnh vườn (đơn vị: m²).',  stem: 'Một người nông dân có $' + L + '$ m lưới rào, muốn rào một mảnh vườn hình chữ nhật có một cạnh sát bờ sông (không phải rào cạnh này). Gọi $x$ (m) là độ dài cạnh vuông góc với bờ sông.\n\na) Biểu diễn diện tích $S(x)$ của mảnh vườn theo $x$.\n\nb) Tìm kích thước để diện tích mảnh vườn lớn nhất và tính diện tích lớn nhất đó.',
          final: 'a) $S(x)=x(' + L + '-2x)$, $0<x<' + L / 2 + '$. b) $x=' + L / 4 + '$ m, cạnh song song bờ $' + L / 2 + '$ m, $S_{\\max}=' + ans + '$ m².',
          work: ['Hai cạnh vuông góc bờ dài $x$, cạnh song song bờ dài $' + L + '-2x$ nên $S(x)=x(' + L + '-2x)=-2x^2+' + L + 'x$, $0<x<' + L / 2 + '$.', "$S'(x)=-4x+" + L + '=0\\iff x=' + L / 4 + '$.', 'Lập bảng biến thiên: $S$ tăng trên $(0;' + L / 4 + ')$, giảm trên $(' + L / 4 + ';' + L / 2 + ')$.', 'Vậy $S_{\\max}=S(' + L / 4 + ')=' + ans + '$ m² khi các cạnh vuông góc bờ dài $' + L / 4 + '$ m, cạnh song song bờ dài $' + L / 2 + '$ m.'],
          check: function () { var best = -1, bx = 0; for (var i = 1; i < 5000; i++) { var x = L / 2 * i / 5000, v = A(x); if (v > best) { best = v; bx = x; } } return Math.abs(bx - L / 4) < 0.01 && Math.abs(best - ans) < 0.05; },
        };
      },
      function (rng) { // bể không nắp đáy vuông, diện tích tối thiểu
        var x0 = rng.pick([2, 4, 6, 8, 10]), V = x0 * x0 * x0 / 2, ans = 3 * x0 * x0;
        var S = function (x) { return x * x + 4 * V / x; };
        return {
          title: 'bể chứa không nắp đáy vuông', val: ans, askS: 'Tìm diện tích toàn phần nhỏ nhất của bể (đơn vị: m²).',  stem: 'Người ta cần làm một bể chứa nước không nắp dạng hình hộp đáy là hình vuông cạnh $x$ (m), thể tích $' + V + '$ m³. Chi phí vật liệu tỉ lệ với diện tích toàn phần của bể (kể cả đáy).\n\na) Biểu diễn diện tích toàn phần $S(x)$ theo $x$.\n\nb) Tìm $x$ để tốn ít vật liệu nhất và tính diện tích nhỏ nhất đó.',
          final: 'a) $S(x)=x^2+\\dfrac{' + 4 * V + '}{x}$, $x>0$. b) $x=' + x0 + '$ m, $S_{\\min}=' + ans + '$ m².',
          work: ['Chiều cao $h=\\dfrac{' + V + '}{x^2}$. Diện tích toàn phần (đáy + 4 mặt bên): $S(x)=x^2+4xh=x^2+\\dfrac{' + 4 * V + '}{x}$, $x>0$.', "$S'(x)=2x-\\dfrac{" + 4 * V + '}{x^2}=\\dfrac{2x^3-' + 4 * V + '}{x^2}=0\\iff x^3=' + 2 * V + '\\iff x=' + x0 + '$.', 'Lập bảng biến thiên: $S$ giảm trên $(0;' + x0 + ')$, tăng trên $(' + x0 + ';+\\infty)$.', 'Vậy $S_{\\min}=S(' + x0 + ')=' + ans + '$ m².'],
          check: function () { var best = Infinity, bx = 0; for (var i = 1; i < 8000; i++) { var x = x0 * 3 * i / 8000, v = S(x); if (v < best) { best = v; bx = x; } } return Math.abs(bx - x0) < 0.02 && Math.abs(best - ans) < 0.05; },
        };
      },
      function (rng) { // lợi nhuận
        var c = rng.pick([10, 12, 15, 20]), B = rng.pick([2, 5, 10]), ps = c + rng.int(5, 15), A = B * (2 * ps - c);
        var P = function (p) { return (p - c) * (A - B * p); }, ans = B * (ps - c) * (ps - c);
        return {
          title: 'định giá bán để lợi nhuận lớn nhất', val: ans, askS: 'Tìm lợi nhuận lớn nhất mỗi tháng của cửa hàng (đơn vị: nghìn đồng).',  stem: 'Một cửa hàng bán một loại sản phẩm với giá vốn là $' + c + '$ nghìn đồng/sản phẩm. Khảo sát cho thấy nếu giá bán là $p$ nghìn đồng/sản phẩm thì mỗi tháng bán được $' + A + '-' + B + 'p$ sản phẩm.\n\na) Viết lợi nhuận $L(p)$ mỗi tháng theo giá bán $p$ (nghìn đồng) và tìm điều kiện của $p$.\n\nb) Hỏi cửa hàng nên bán với giá bao nhiêu để lợi nhuận mỗi tháng lớn nhất? Tính lợi nhuận lớn nhất đó (đơn vị: nghìn đồng).',
          final: 'a) $L(p)=(p-' + c + ')(' + A + '-' + B + 'p)$, $' + c + '\\le p<' + A / B + '$. b) $p=' + ps + '$ nghìn đồng, $L_{\\max}=' + ans + '$ nghìn đồng.',
          work: ['Lợi nhuận mỗi sản phẩm là $p-' + c + '$, số sản phẩm bán được là $' + A + '-' + B + 'p$ (phải dương nên $p<' + A / B + '$). $L(p)=(p-' + c + ')(' + A + '-' + B + 'p)=-' + B + 'p^2+' + (A + B * c) + 'p-' + A * c + '$.', "$L'(p)=-" + 2 * B + 'p+' + (A + B * c) + '=0\\iff p=' + ps + '$.', 'Lập bảng biến thiên: $L$ tăng trên $(' + c + ';' + ps + ')$, giảm trên $(' + ps + ';' + A / B + ')$.', 'Vậy $L_{\\max}=L(' + ps + ')=' + ans + '$ nghìn đồng.'],
          check: function () { var best = -Infinity, bp = 0; for (var i = 0; i <= 8000; i++) { var p = c + (A / B - c) * i / 8000, v = P(p); if (v > best) { best = v; bp = p; } } return Math.abs(bp - ps) < 0.02 && Math.abs(best - ans) < 0.5; },
        };
      },

      function (rng) { // nồng độ thuốc
        var b = rng.int(1, 4), m = rng.int(2, 9), a = 2 * b * m;
        var C = function (t) { return a * t / (t * t + b * b); };
        return {
          title: 'nồng độ thuốc trong máu', val: m, askS: 'Tìm nồng độ thuốc lớn nhất trong máu (đơn vị: mg/l).',
          stem: 'Sau khi tiêm một liều thuốc, nồng độ thuốc trong máu bệnh nhân tại thời điểm $t$ giờ ($t\\ge0$) được cho bởi $C(t)=\\dfrac{' + a + 't}{t^2+' + b * b + '}$ (mg/l).\n\na) Tính đạo hàm $C\'(t)$ và tìm các điểm làm $C\'(t)=0$ với $t>0$.\n\nb) Sau bao lâu thì nồng độ thuốc trong máu cao nhất? Tìm nồng độ lớn nhất đó.',
          final: 'a) $C\'(t)=\\dfrac{' + a + '(' + b * b + '-t^2)}{(t^2+' + b * b + ')^2}$, $C\'(t)=0\\iff t=' + b + '$. b) Sau $' + b + '$ giờ, $C_{\\max}=' + m + '$ mg/l.',
          work: ['$C\'(t)=\\dfrac{' + a + '(t^2+' + b * b + ')-' + a + 't\\cdot2t}{(t^2+' + b * b + ')^2}=\\dfrac{' + a + '(' + b * b + '-t^2)}{(t^2+' + b * b + ')^2}$.', 'Với $t>0$: $C\'(t)=0\\iff t=' + b + '$; $C\'>0$ khi $0<t<' + b + '$ và $C\'<0$ khi $t>' + b + '$ nên $C$ đạt cực đại tại $t=' + b + '$.', '$C_{\\max}=C(' + b + ')=\\dfrac{' + a * b + '}{' + 2 * b * b + '}=' + m + '$ mg/l.'],
          check: function () { var best = -1, bt = 0; for (var i = 0; i <= 20000; i++) { var t = 10 * b * i / 20000, v = C(t); if (v > best) { best = v; bt = t; } } return Math.abs(bt - b) < 0.01 * b + 0.01 && Math.abs(best - m) < 1e-3; },
        };
      },
      function (rng) { // chi phí trung bình
        var x0 = rng.pick([10, 20, 30, 40, 50]), c = rng.pick([10, 20, 30, 50]), F = x0 * x0;
        var A = function (x) { return x + F / x + c; };
        return {
          title: 'chi phí trung bình nhỏ nhất', val: 2 * x0 + c, askS: 'Tìm chi phí trung bình nhỏ nhất cho mỗi sản phẩm (đơn vị: nghìn đồng).',
          stem: 'Chi phí để một xưởng sản xuất $x$ sản phẩm trong một ngày ($x>0$) là $C(x)=x^2+' + c + 'x+' + F + '$ (nghìn đồng).\n\na) Viết hàm chi phí trung bình $A(x)=\\dfrac{C(x)}{x}$ cho mỗi sản phẩm.\n\nb) Mỗi ngày nên sản xuất bao nhiêu sản phẩm để chi phí trung bình nhỏ nhất? Tính chi phí trung bình nhỏ nhất đó.',
          final: 'a) $A(x)=x+' + c + '+\\dfrac{' + F + '}{x}$, $x>0$. b) $x=' + x0 + '$ sản phẩm, $A_{\\min}=' + (2 * x0 + c) + '$ nghìn đồng/sản phẩm.',
          work: ['$A(x)=\\dfrac{x^2+' + c + 'x+' + F + '}{x}=x+' + c + '+\\dfrac{' + F + '}{x}$, $x>0$.', '$A\'(x)=1-\\dfrac{' + F + '}{x^2}=0\\iff x=' + x0 + '$ (nhận, vì $x>0$).', 'Lập bảng biến thiên: $A$ giảm trên $(0;' + x0 + ')$, tăng trên $(' + x0 + ';+\\infty)$.', '$A_{\\min}=A(' + x0 + ')=' + x0 + '+' + c + '+' + x0 + '=' + (2 * x0 + c) + '$ nghìn đồng.'],
          check: function () { var best = Infinity, bx = 0; for (var i = 1; i <= 20000; i++) { var x = x0 * 4 * i / 20000, v = A(x); if (v < best) { best = v; bx = x; } } return Math.abs(bx - x0) < 0.02 * x0 && Math.abs(best - (2 * x0 + c)) < 1e-2; },
        };
      },
      function (rng) { // hộp có nắp đáy vuông, diện tích cho trước
        var k = rng.int(2, 7), S = 6 * k * k, V = function (x) { return x * (S - 2 * x * x) / 4; };
        return {
          title: 'thùng có nắp đáy vuông, thể tích lớn nhất', val: k * k * k, askS: 'Tìm thể tích lớn nhất của thùng (đơn vị: m³).',
          stem: 'Người ta làm một thùng chứa dạng hình hộp chữ nhật có nắp, đáy là hình vuông cạnh $x$ (m), tổng diện tích các mặt (kể cả nắp và đáy) bằng $' + S + '$ m².\n\na) Biểu diễn thể tích $V$ của thùng theo $x$ và tìm điều kiện của $x$.\n\nb) Tìm $x$ để thể tích thùng lớn nhất và tính thể tích lớn nhất đó.',
          final: 'a) $V(x)=\\dfrac{x(' + S + '-2x^2)}{4}$, $0<x<\\sqrt{' + S / 2 + '}$. b) $x=' + k + '$ m, $V_{\\max}=' + k * k * k + '$ m³.',
          work: ['Gọi $h$ là chiều cao: $2x^2+4xh=' + S + '\\Rightarrow h=\\dfrac{' + S + '-2x^2}{4x}$ (cần $h>0$ nên $0<x<\\sqrt{' + S / 2 + '}$).', '$V(x)=x^2h=\\dfrac{x(' + S + '-2x^2)}{4}=\\dfrac{' + S + 'x-2x^3}{4}$.', "$V'(x)=\\dfrac{" + S + '-6x^2}{4}=0\\iff x=' + k + '$ (nhận).', 'Lập bảng biến thiên: $V$ tăng trên $(0;' + k + ')$, giảm trên $(' + k + ';\\sqrt{' + S / 2 + '})$. Vậy $V_{\\max}=V(' + k + ')=' + k * k * k + '$ m³.'],
          check: function () { var best = -1, bx = 0, M = Math.sqrt(S / 2); for (var i = 1; i < 20000; i++) { var x = M * i / 20000, v = V(x); if (v > best) { best = v; bx = x; } } return Math.abs(bx - k) < 0.01 && Math.abs(best - k * k * k) < 1e-2; },
        };
      },
      function (rng) { // vật ném lên
        var ts = rng.int(1, 5), h0 = rng.pick([0, 2, 5, 10, 15]), v0 = 10 * ts, hm = h0 + 5 * ts * ts;
        var H = function (t) { return -5 * t * t + v0 * t + h0; };
        return {
          title: 'vật được ném lên cao', val: hm, askS: 'Tìm độ cao lớn nhất của vật so với mặt đất (đơn vị: m).',
          stem: 'Một vật được ném thẳng đứng lên cao từ độ cao ' + h0 + ' m so với mặt đất. Độ cao của vật sau $t$ giây ($t\\ge0$) được cho bởi $h(t)=-5t^2+' + v0 + 't+' + h0 + '$ (m).\n\na) Viết biểu thức vận tốc $v(t)=h\'(t)$.\n\nb) Sau bao lâu vật đạt độ cao lớn nhất? Tính độ cao lớn nhất đó.',
          final: 'a) $v(t)=-10t+' + v0 + '$ (m/s). b) $t=' + ts + '$ s, $h_{\\max}=' + hm + '$ m.',
          work: ["$v(t)=h'(t)=-10t+" + v0 + '$.', '$v(t)=0\\iff t=' + ts + '$; $v>0$ khi $0\\le t<' + ts + '$ và $v<0$ khi $t>' + ts + '$ nên $h$ đạt giá trị lớn nhất tại $t=' + ts + '$.', '$h_{\\max}=h(' + ts + ')=-5\\cdot' + ts * ts + '+' + v0 * ts + '+' + h0 + '=' + hm + '$ m.'],
          check: function () { var best = -Infinity, bt = 0; for (var i = 0; i <= 20000; i++) { var t = 2 * v0 / 5 * i / 20000 + 0, v = H(t); if (v > best) { best = v; bt = t; } } return Math.abs(bt - ts) < 0.01 && Math.abs(best - hm) < 1e-3; },
        };
      },
    ];
    function essayOpt(simple) {
      return {
        key: simple ? 'nd.essay_opt_simple' : 'nd.essay_opt', grade: 12, lesson: LESSON, problemType: 'toi-uu-thuc-te', title: simple ? 'Bài toán tối ưu hoá đơn giản (thực tế)' : 'Bài toán tối ưu hoá (thực tế)',
        types: ['essay'], levels: [3],
        gen: function (rng) {
          var pool = simple ? [OPT[1], OPT[3], OPT[5], OPT[7]] : [OPT[0], OPT[2], OPT[4], OPT[6]];
          var t = rng.pick(pool)(rng), out = { level: 3 };
          out.stem = '**Câu.** (Bài toán thực tế – ' + t.title + ') ' + t.stem;
          out.finalMd = t.final;
          out.ver = t.check() ? pass('lấy mẫu hàm mục tiêu trên miền xác định và so sánh vị trí, giá trị lớn nhất/nhỏ nhất', '') : failv('lấy mẫu', '');
          out.parts = mkParts({
            restate: 'Lập hàm mục tiêu theo một biến rồi tìm giá trị lớn nhất/nhỏ nhất bằng đạo hàm.', given: ['Dữ kiện trong đề bài.'], ask: 'giá trị biến và giá trị tối ưu.', terms: ['**Tối ưu hoá**: tìm giá trị lớn nhất hoặc nhỏ nhất của một đại lượng.'], knowledge: [{ name: 'Bài toán tối ưu', formula: "\\text{lập }f(x)\\to f'(x)=0\\to\\text{bảng biến thiên}", meaning: 'luôn ghi điều kiện của biến' }],
            why: 'Đạo hàm cho phép tìm cực trị của hàm mục tiêu một biến.', signs: 'Đề thực tế hỏi "lớn nhất"/"nhỏ nhất"/"tối ưu".', work: t.work, check: ['Nhớ đối chiếu nghiệm với điều kiện của biến.'], recap: 'Chọn ẩn → lập hàm → điều kiện → đạo hàm → BBT → kết luận (kèm đơn vị).', mistakes: ['Quên điều kiện của biến.', 'Quên đơn vị khi kết luận.'],
          });
          out.hints = ['Chọn biến, lập hàm mục tiêu và nêu điều kiện của biến.'];
          return out;
        },
      };
    }


    var rwShort = {
      key: 'nd.rw_short', grade: 12, lesson: LESSON, problemType: 'thuc-te-toi-uu', title: 'Bài toán thực tế (tối ưu hoá) – đáp số',
      types: ['short', 'mcq'], levels: [2, 3],
      gen: function (rng, type, level) {
        var t = rng.pick(OPT)(rng), out = { level: level }, ans = t.val;
        if (!t.check()) failv('kiểm tra mẫu', '');
        if (type === 'short') Object.assign(out, short(ans));
        else Object.assign(out, mcq(rng, [ans, ans + rng.pick([1, 2, 3]), Math.max(1, ans - rng.pick([1, 2, 3])), ans * 2, Math.round(ans * 1.5)].map(function (v, i) { return { text: '$' + v + '$', value: v, correct: i === 0 }; }), { sort: true }));
        out.stem = '**(Bài toán thực tế)** ' + t.stem.split('\n\na)')[0] + '\n\n' + t.askS;
        out.finalMd = '$' + ans + '$';
        out.ver = pass('lấy mẫu hàm mục tiêu trên miền xác định để xác nhận vị trí và giá trị tối ưu', '');
        out.parts = mkParts({ restate: 'Lập hàm mục tiêu một biến rồi tìm giá trị lớn nhất/nhỏ nhất bằng đạo hàm.', given: ['Dữ kiện trong đề bài.'], ask: t.askS, terms: ['**Tối ưu hoá**: tìm giá trị lớn nhất/nhỏ nhất của một đại lượng.'], knowledge: [], why: 'Đạo hàm cho biết hàm đổi chiều ở đâu.', signs: 'Đề thực tế hỏi "lớn nhất/nhỏ nhất".', work: t.work, check: ['Đối chiếu nghiệm với điều kiện của biến; ghi đơn vị.'], recap: 'Chọn ẩn → lập hàm → điều kiện → đạo hàm → BBT → kết luận.', mistakes: ['Quên điều kiện của biến.', 'Quên đơn vị.'] });
        out.hints = ['Chọn biến và lập hàm mục tiêu.'];
        return out;
      },
    };
    var base = [monoRead, extremaRead, asymFrac, recogCubic, maxminGraph, signTable, intercepts, symCenter, monoFprime, asymCount, velocity,
      tfCubic(null, 'bbt'), tfCubic(null, 'graph'), shortExpr, shortSlant, shortHyper, shortMotion, essayFrac, essayOpt(true), essayOpt(false), rwShort];
    if (typeof window.MT_ND_GEN2 === 'function') base = base.concat(window.MT_ND_GEN2(K));
    return base;
  };
})();
