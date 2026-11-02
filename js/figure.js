(function () {
  'use strict';
  var h = App.h; var NS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs) { var e = document.createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); }); return e; }
  function niceStep(range, n) { var raw = range / n, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
  function fmt(v) { return String(Math.round(v * 100) / 100).replace('.', ','); }

  function graph(fig) {
    var fns = fig.exprs.map(function (e) { return MathExpr.toFunction(e, 'x'); });
    var W = 440, H = 300, L = 34, R = 10, T = 10, B = 24, N = 360, xmin = fig.xmin, xmax = fig.xmax;
    var all = [];
    var pts = fns.map(function (f) { var a = []; for (var i = 0; i <= N; i++) { var x = xmin + (xmax - xmin) * i / N, y; try { y = f(x); } catch (_) { y = NaN; } a.push([x, y]); if (isFinite(y)) all.push(y); } return a; });
    if (!all.length) return h('div', { class: 'muted' }, '(Không vẽ được đồ thị)');
    all.sort(function (a, b) { return a - b; });
    var lo = all[Math.floor(all.length * 0.02)], hi = all[Math.floor(all.length * 0.98)];
    if (lo === hi) { lo -= 1; hi += 1; }
    var pad = (hi - lo) * 0.1; var ymin = lo - pad, ymax = hi + pad;
    // Phát hiện tiệm cận đứng (hai mẫu liền kề trái dấu, đều rất lớn) để chọn khung nhìn mà hai nhánh áp sát đường dọc
    var poles = [], rng0 = hi - lo;
    pts[0].forEach(function (p, i, a) { var q = a[i + 1]; if (!q) return; var u = p[1], v = q[1]; if (isFinite(u) && isFinite(v) && u * v < 0 && Math.min(Math.abs(u), Math.abs(v)) > rng0 * 0.3 && Math.abs(u - v) > rng0 * 0.6) poles.push((p[0] + q[0]) / 2); });
    if (poles.length && !(typeof fig.ymin === 'number')) {
      var mid = all[Math.floor(all.length / 2)], dev = 0;
      poles.forEach(function (pp) { [-0.8, 0.8].forEach(function (dx) { var v; try { v = fns[0](pp + dx); } catch (_) { v = NaN; } if (isFinite(v)) dev = Math.max(dev, Math.abs(v - mid)); }); });
      var Hh = Math.max(4, Math.min(9, dev * 1.05)); ymin = Math.floor(mid - Hh); ymax = Math.ceil(mid + Hh);
    }
    if (typeof fig.ymin === 'number' && typeof fig.ymax === 'number' && fig.ymax > fig.ymin) { ymin = fig.ymin; ymax = fig.ymax; }
    // Lấy mẫu mịn thêm quanh mỗi chỗ đồ thị thoát khỏi khung hoặc gián đoạn, để nhánh áp sát tiệm cận trông thẳng đứng
    pts = pts.map(function (a, k) {
      var out = [], f = fns[k], R0 = ymax - ymin;
      for (var i = 0; i < a.length; i++) {
        out.push(a[i]); var b = a[i + 1]; if (!b) break;
        var bad = function (y) { return !isFinite(y) || y < ymin - R0 * 0.2 || y > ymax + R0 * 0.2; };
        if ((bad(a[i][1]) !== bad(b[1])) || (isFinite(a[i][1]) && isFinite(b[1]) && Math.abs(a[i][1] - b[1]) > R0 * 0.35)) {
          for (var j = 1; j < 160; j++) { var xx = a[i][0] + (b[0] - a[i][0]) * j / 160, yy; try { yy = f(xx); } catch (_) { yy = NaN; } out.push([xx, yy]); }
        }
      }
      return out;
    });
    var X = function (x) { return L + (x - xmin) / (xmax - xmin) * (W - L - R); }, Y = function (y) { return T + (ymax - y) / (ymax - ymin) * (H - T - B); };
    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Đồ thị hàm số' });
    var sx = niceStep(xmax - xmin, 8), sy = niceStep(ymax - ymin, 6);
    for (var gx = Math.ceil(xmin / sx) * sx; gx <= xmax; gx += sx) { svg.appendChild(s('line', { x1: X(gx), x2: X(gx), y1: T, y2: H - B, style: 'stroke:var(--line);stroke-width:1' })); var t = s('text', { x: X(gx), y: H - 8, 'text-anchor': 'middle', style: 'fill:var(--muted);font-size:10px' }); t.textContent = fmt(gx); svg.appendChild(t); }
    for (var gy = Math.ceil(ymin / sy) * sy; gy <= ymax; gy += sy) { svg.appendChild(s('line', { x1: L, x2: W - R, y1: Y(gy), y2: Y(gy), style: 'stroke:var(--line);stroke-width:1' })); var t2 = s('text', { x: L - 4, y: Y(gy) + 3, 'text-anchor': 'end', style: 'fill:var(--muted);font-size:10px' }); t2.textContent = fmt(gy); svg.appendChild(t2); }
    if (xmin <= 0 && xmax >= 0) svg.appendChild(s('line', { x1: X(0), x2: X(0), y1: T, y2: H - B, style: 'stroke:var(--ink);stroke-width:1.5' }));
    if (ymin <= 0 && ymax >= 0) svg.appendChild(s('line', { x1: L, x2: W - R, y1: Y(0), y2: Y(0), style: 'stroke:var(--ink);stroke-width:1.5' }));
    var colors = ['var(--accent)', 'var(--warn)'];
    pts.forEach(function (a, k) {
      var d = '', pen = false;
      var prev = null; a.forEach(function (p) { if (!isFinite(p[1]) || p[1] < ymin - (ymax - ymin) || p[1] > ymax + (ymax - ymin)) { pen = false; prev = null; return; } if (prev !== null && Math.abs(p[1] - prev) > (ymax - ymin) * 0.7) pen = false; d += (pen ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1); pen = true; prev = p[1]; });
      svg.appendChild(s('path', { d: d, fill: 'none', style: 'stroke:' + colors[k % 2] + ';stroke-width:2.2' }));
    });
    // Tiệm cận (nét đứt): {x:a} đứng, {y:b} ngang, {m:.., n:..} xiên y=mx+n
    (fig.asymptotes || []).forEach(function (a) {
      var st = 'stroke:var(--warn);stroke-width:1.4;stroke-dasharray:5 4;fill:none';
      var lab = function (txt, x, y, anchor) { if (fig.asymLabels === false) return; var t = s('text', { x: x, y: y, 'text-anchor': anchor || 'start', style: 'fill:var(--warn);font-size:10.5px;font-weight:700;paint-order:stroke;stroke:var(--surface);stroke-width:3px' }); t.textContent = txt; svg.appendChild(t); };
      var mn = function (v) { return String(Math.round(v * 100) / 100).replace('-', '−').replace('.', ','); };
      if (typeof a.x === 'number' && a.x >= xmin && a.x <= xmax) { svg.appendChild(s('line', { x1: X(a.x), x2: X(a.x), y1: T, y2: H - B, style: st })); lab(a.label || 'x = ' + mn(a.x), Math.min(X(a.x) + 5, W - R - 52), T + 12); }
      else if (typeof a.y === 'number' && a.y >= ymin && a.y <= ymax) { svg.appendChild(s('line', { x1: L, x2: W - R, y1: Y(a.y), y2: Y(a.y), style: st })); lab(a.label || 'y = ' + mn(a.y), W - R - 3, Y(a.y) - 4, 'end'); }
      else if (typeof a.m === 'number') { var ya = a.m * xmin + a.n, yb = a.m * xmax + a.n; svg.appendChild(s('line', { x1: X(xmin), y1: Math.max(T, Math.min(H - B, Y(ya))), x2: X(xmax), y2: Math.max(T, Math.min(H - B, Y(yb))), style: st })); lab(a.label || 'y = ' + (a.m === 1 ? '' : a.m === -1 ? '−' : mn(a.m)) + 'x' + (a.n === 0 ? '' : (a.n < 0 ? ' − ' : ' + ') + mn(Math.abs(a.n))), W - R - 3, Math.max(T + 22, Math.min(H - B - 6, Y(yb) + (a.m > 0 ? 16 : -6))), 'end'); }
    });
    // Điểm đánh dấu có nhãn (cực trị, giao trục, tâm đối xứng…)
    (fig.points || []).forEach(function (p) {
      if (p.x < xmin || p.x > xmax || p.y < ymin || p.y > ymax) return;
      svg.appendChild(s('circle', { cx: X(p.x), cy: Y(p.y), r: 4, style: 'fill:var(--bad);stroke:var(--surface);stroke-width:1.5' }));
      if (p.label) { var lb = s('text', { x: Math.min(W - R - 2, X(p.x) + 6), y: Math.max(T + 10, Y(p.y) - 7), style: 'fill:var(--ink);font-size:10.5px;font-weight:600;paint-order:stroke;stroke:var(--surface);stroke-width:3px' }); lb.textContent = p.label; svg.appendChild(lb); }
    });
    return h('div', { class: 'fig' }, svg);
  }

  function num(v) { return String(Math.round(v * 10000) / 10000).replace('.', ','); }
  function bbt(fig) {
    var n = fig.xs.length;
    var t = h('table', { class: 'bbt' });
    var xr = h('tr', null, h('th', null, App.tex('x')));
    var dr = h('tr', null, h('th', null, App.tex("y'")));
    var yr = h('tr', null, h('th', null, App.tex('y')));
    for (var i = 0; i < n; i++) {
      var inf = fig.xs[i] === null; var label = inf ? (i === 0 ? '-\\infty' : '+\\infty') : num(fig.xs[i]);
      xr.appendChild(h('td', null, App.tex(label)));
      dr.appendChild(h('td', null, (i === 0 || i === n - 1) ? '' : '0'));
      yr.appendChild(h('td', null, App.tex(fig.ys[i])));
      if (i < n - 1) {
        xr.appendChild(h('td', null, ''));
        dr.appendChild(h('td', null, fig.dirs[i] === '+' ? '+' : '−'));
        yr.appendChild(h('td', { 'aria-label': fig.dirs[i] === '+' ? 'đồng biến' : 'nghịch biến' }, fig.dirs[i] === '+' ? '↗' : '↘'));
      }
    }
    t.appendChild(xr); t.appendChild(dr); t.appendChild(yr);
    return h('div', { class: 'fig', style: { overflowX: 'auto' } }, t);
  }

  // ================= Hình học: Oxy và Oxyz =================
  function T(x, y, txt, extra) { var t = s('text', Object.assign({ x: x, y: y, style: 'fill:var(--ink);font:600 13px system-ui,sans-serif;paint-order:stroke;stroke:var(--surface);stroke-width:4px;stroke-linejoin:round' }, extra || {})); t.textContent = txt; return t; }
  function arrow(svg, x1, y1, x2, y2, color, width) {
    var dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, hs = 9;
    svg.appendChild(s('line', { x1: x1, y1: y1, x2: x2 - ux * hs * .6, y2: y2 - uy * hs * .6, style: 'stroke:' + color + ';stroke-width:' + (width || 2) + ';stroke-linecap:round' }));
    svg.appendChild(s('path', { d: 'M' + x2 + ' ' + y2 + 'L' + (x2 - ux * hs - uy * hs * .45) + ' ' + (y2 - uy * hs + ux * hs * .45) + 'L' + (x2 - ux * hs + uy * hs * .45) + ' ' + (y2 - uy * hs - ux * hs * .45) + 'Z', style: 'fill:' + color }));
  }
  function shorten(x1, y1, x2, y2, d) { var L = Math.hypot(x2 - x1, y2 - y1) || 1; return L < d * 3 ? [x2, y2] : [x2 - (x2 - x1) / L * d, y2 - (y2 - y1) / L * d]; }
  function describe(fig) { return 'Hình minh họa: ' + (fig.points || []).map(function (p) { return p.n + '(' + [p.x, p.y, p.z].filter(function (v) { return v !== undefined; }).join('; ') + ')'; }).join(', '); }
  var COL = ['var(--accent)', 'var(--warn)', 'var(--good)'];

  function geo2d(fig) {
    var W = 440, H = 320, M = 34; var pts = fig.points || []; var vs = fig.vectors || [];
    var xs = [0], ys = [0];
    pts.forEach(function (p) { xs.push(p.x); ys.push(p.y); });
    vs.forEach(function (v) { xs.push(v.from[0], v.to[0]); ys.push(v.from[1], v.to[1]); });
    var xmin = Math.min.apply(null, xs) - 1, xmax = Math.max.apply(null, xs) + 1, ymin = Math.min.apply(null, ys) - 1, ymax = Math.max.apply(null, ys) + 1;
    // giữ tỉ lệ 1:1 để hình không méo
    var u = Math.min((W - 2 * M) / (xmax - xmin), (H - 2 * M) / (ymax - ymin));
    var cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2;
    var X = function (x) { return W / 2 + (x - cx) * u; }, Y = function (y) { return H / 2 - (y - cy) * u; };
    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': describe(fig) });
    var step = u >= 28 ? 1 : u >= 14 ? 2 : 5;
    var x0 = Math.ceil((cx - W / 2 / u) / step) * step, x1 = Math.floor((cx + W / 2 / u) / step) * step;
    var y0 = Math.ceil((cy - H / 2 / u) / step) * step, y1 = Math.floor((cy + H / 2 / u) / step) * step;
    for (var gx = x0; gx <= x1; gx += step) { svg.appendChild(s('line', { x1: X(gx), x2: X(gx), y1: 4, y2: H - 4, style: 'stroke:var(--line);stroke-width:1' })); if (gx !== 0) svg.appendChild(T(X(gx), Y(0) + 15, String(gx), { 'text-anchor': 'middle', style: 'fill:var(--muted);font:11px system-ui,sans-serif' })); }
    for (var gy = y0; gy <= y1; gy += step) { svg.appendChild(s('line', { x1: 4, x2: W - 4, y1: Y(gy), y2: Y(gy), style: 'stroke:var(--line);stroke-width:1' })); if (gy !== 0) svg.appendChild(T(X(0) - 6, Y(gy) + 4, String(gy), { 'text-anchor': 'end', style: 'fill:var(--muted);font:11px system-ui,sans-serif' })); }
    arrow(svg, 4, Y(0), W - 4, Y(0), 'var(--ink)', 1.5); arrow(svg, X(0), H - 4, X(0), 4, 'var(--ink)', 1.5);
    svg.appendChild(T(W - 14, Y(0) - 8, 'x', { style: 'fill:var(--ink);font:italic 600 14px Georgia,serif' })); svg.appendChild(T(X(0) + 10, 16, 'y', { style: 'fill:var(--ink);font:italic 600 14px Georgia,serif' })); svg.appendChild(T(X(0) - 12, Y(0) + 15, 'O', { 'text-anchor': 'end' }));
    (fig.segs || []).forEach(function (sg) { var a = pts[sg[0]], b = pts[sg[1]]; if (a && b) svg.appendChild(s('line', { x1: X(a.x), y1: Y(a.y), x2: X(b.x), y2: Y(b.y), style: 'stroke:var(--ink);stroke-width:1.8;stroke-linecap:round' })); });
    vs.forEach(function (v, i) {
      var c = COL[i % COL.length]; var sh = shorten(X(v.from[0]), Y(v.from[1]), X(v.to[0]), Y(v.to[1]), 6); arrow(svg, X(v.from[0]), Y(v.from[1]), sh[0], sh[1], c, 2.4);
      if (v.label) svg.appendChild(T((X(v.from[0]) + X(v.to[0])) / 2 + 8, (Y(v.from[1]) + Y(v.to[1])) / 2 - 8, v.label, { style: 'fill:' + c + ';font:italic 700 14px Georgia,serif;paint-order:stroke;stroke:var(--surface);stroke-width:4px' }));
    });
    pts.forEach(function (p) {
      svg.appendChild(s('circle', { cx: X(p.x), cy: Y(p.y), r: 4.2, style: 'fill:var(--accent);stroke:var(--surface);stroke-width:1.5' }));
      svg.appendChild(T(X(p.x) + 8, Y(p.y) - 8, p.n + '(' + p.x + '; ' + p.y + ')'));
    });
    return h('div', { class: 'fig' }, svg);
  }

  function geo3d(fig) {
    var W = 440, H = 340; var pts = fig.points || []; var vs = fig.vectors || [];
    // phép chiếu xiên: trục x hướng xuống-trái, y sang phải, z lên
    var k = 0.5, P = function (x, y, z) { return [y - k * x * 0.92, z - k * x * 0.62]; };
    var ex = [0], ey = [0], ez = [0];
    pts.forEach(function (p) { ex.push(p.x); ey.push(p.y); ez.push(p.z); });
    vs.forEach(function (v) { ex.push(v.from[0], v.to[0]); ey.push(v.from[1], v.to[1]); ez.push(v.from[2], v.to[2]); });
    var ext = function (a) { return [Math.min.apply(null, a) - 1, Math.max.apply(null, a) + 1]; };
    var rx = ext(ex), ry = ext(ey), rz = ext(ez);
    var samples = [P(0, 0, 0), P(rx[1], 0, 0), P(0, ry[1], 0), P(0, 0, rz[1])];
    pts.forEach(function (p) { samples.push(P(p.x, p.y, p.z), P(p.x, 0, 0), P(p.x, p.y, 0)); });
    vs.forEach(function (v) { samples.push(P(v.from[0], v.from[1], v.from[2]), P(v.to[0], v.to[1], v.to[2])); });
    var px = samples.map(function (c) { return c[0]; }), py = samples.map(function (c) { return c[1]; });
    var minx = Math.min.apply(null, px), maxx = Math.max.apply(null, px), miny = Math.min.apply(null, py), maxy = Math.max.apply(null, py), M = 34; if (maxx - minx < 1) maxx = minx + 1; if (maxy - miny < 1) maxy = miny + 1;
    var u = Math.min((W - 2 * M) / (maxx - minx), (H - 2 * M) / (maxy - miny));
    var X = function (a) { return W / 2 + (a - (minx + maxx) / 2) * u; }, Y = function (b) { return H / 2 - (b - (miny + maxy) / 2) * u; };
    var Q = function (x, y, z) { var p = P(x, y, z); return [X(p[0]), Y(p[1])]; };
    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': describe(fig) });
    var o = Q(0, 0, 0);
    // trục tọa độ
    [['x', Q(rx[1], 0, 0)], ['y', Q(0, ry[1], 0)], ['z', Q(0, 0, rz[1])]].forEach(function (a) {
      arrow(svg, o[0], o[1], a[1][0], a[1][1], 'var(--ink)', 1.6);
      svg.appendChild(T(a[1][0] + (a[0] === 'y' ? 8 : a[0] === 'x' ? -14 : 8), a[1][1] + (a[0] === 'z' ? 4 : a[0] === 'x' ? 14 : 4), a[0], { style: 'fill:var(--ink);font:italic 600 14px Georgia,serif' }));
    });
    svg.appendChild(T(o[0] - 12, o[1] + 14, 'O', { 'text-anchor': 'end' }));
    // đường chiếu đứt nét giúp đọc tọa độ
    pts.forEach(function (p) {
      var a = Q(p.x, 0, 0), b = Q(p.x, p.y, 0), c = Q(p.x, p.y, p.z), st = 'stroke:var(--muted);stroke-width:1;stroke-dasharray:4 3;opacity:.8';
      svg.appendChild(s('polyline', { points: [o, a, b, c].map(function (q) { return q.join(','); }).join(' '), fill: 'none', style: st }));
    });
    if (fig.poly && fig.poly.length >= 3) svg.appendChild(s('polygon', { points: fig.poly.map(function (i) { var p = pts[i]; return Q(p.x, p.y, p.z).join(','); }).join(' '), style: 'fill:var(--accent-soft);fill-opacity:.65;stroke:var(--accent);stroke-width:1.8;stroke-linejoin:round' }));
    (fig.segs || []).forEach(function (sg) { var a = pts[sg[0]], b = pts[sg[1]]; if (a && b) { var qa = Q(a.x, a.y, a.z), qb = Q(b.x, b.y, b.z); svg.appendChild(s('line', { x1: qa[0], y1: qa[1], x2: qb[0], y2: qb[1], style: 'stroke:var(--ink);stroke-width:1.8;stroke-linecap:round' })); } });
    vs.forEach(function (v, i) {
      var c = COL[i % COL.length], a = Q(v.from[0], v.from[1], v.from[2]), b = Q(v.to[0], v.to[1], v.to[2]), sh = shorten(a[0], a[1], b[0], b[1], 6); arrow(svg, a[0], a[1], sh[0], sh[1], c, 2.4);
      if (v.label) svg.appendChild(T((a[0] + b[0]) / 2 + 8, (a[1] + b[1]) / 2 - 8, v.label, { style: 'fill:' + c + ';font:italic 700 14px Georgia,serif;paint-order:stroke;stroke:var(--surface);stroke-width:4px' }));
    });
    pts.forEach(function (p) {
      var q = Q(p.x, p.y, p.z);
      svg.appendChild(s('circle', { cx: q[0], cy: q[1], r: 4.2, style: 'fill:var(--accent);stroke:var(--surface);stroke-width:1.5' }));
      svg.appendChild(T(q[0] + 8, q[1] - 8, p.n));
    });
    var cap = h('div', { class: 'small muted', style: { marginTop: '6px' } }, 'Hình minh họa phối cảnh (phép chiếu xiên); nét đứt giúp đọc tọa độ.');
    return h('div', null, h('div', { class: 'fig' }, svg), cap);
  }

  App.figure = function (fig) { if (!fig) return null; try { return fig.kind === 'bbt' ? bbt(fig) : fig.kind === 'geo2d' ? geo2d(fig) : fig.kind === 'geo3d' ? geo3d(fig) : graph(fig); } catch (e) { return h('div', { class: 'muted' }, '(Không hiển thị được hình)'); } };
})();