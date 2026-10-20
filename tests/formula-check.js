// Đối chiếu SỐ cho các công thức trong kho (độc lập với văn bản công thức). Chạy: node tests/formula-check.js
// Chỉ công thức có `num` và vượt qua mới được đặt verification_status='numeric_checked'. Không thay cho rà soát của giáo viên.
const fs = require('fs'), path = require('path');
const { F } = require('../js/data-formulas.js');
const rnd = (a, b) => a + Math.random() * (b - a);
const ri = (a, b) => Math.floor(rnd(a, b + 1));
const close = (x, y, e = 1e-7) => Math.abs(x - y) <= e * Math.max(1, Math.abs(x), Math.abs(y));
const fact = (n) => (n <= 1 ? 1 : n * fact(n - 1));
const C = (n, k) => fact(n) / (fact(k) * fact(n - k));
const deriv = (f, x, h = 1e-5) => (f(x + h) - f(x - h)) / (2 * h);
const integ = (f, a, b, n = 2000) => { const h = (b - a) / n; let s = f(a) + f(b); for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2); return s * h / 3; };
const T = {
  'sq-sum': () => { const a = rnd(-9, 9), b = rnd(-9, 9); return close((a + b) ** 2, a * a + 2 * a * b + b * b); },
  'sq-diff': () => { const a = rnd(-9, 9), b = rnd(-9, 9); return close((a - b) ** 2, a * a - 2 * a * b + b * b); },
  'diff-sq': () => { const a = rnd(-9, 9), b = rnd(-9, 9); return close(a * a - b * b, (a - b) * (a + b)); },
  'cube-sum': () => { const a = rnd(-9, 9), b = rnd(-9, 9); return close(a ** 3 + b ** 3, (a + b) * (a * a - a * b + b * b)); },
  'cube-diff': () => { const a = rnd(-9, 9), b = rnd(-9, 9); return close(a ** 3 - b ** 3, (a - b) * (a * a + a * b + b * b)); },
  linear: () => { const a = rnd(1, 9) * (Math.random() < .5 ? -1 : 1), b = rnd(-9, 9); return close(a * (-b / a) + b, 0); },
  'sqrt-abs': () => { const a = rnd(-9, 9); return close(Math.sqrt(a * a), Math.abs(a)); },
  rationalize: () => { const a = ri(2, 50), b = ri(0, 50); if (a === b) return true; return close(1 / (Math.sqrt(a) + Math.sqrt(b)), (Math.sqrt(a) - Math.sqrt(b)) / (a - b)); },
  'frac-add': () => { const a = ri(-9, 9), b = ri(1, 9), c = ri(-9, 9), d = ri(1, 9); return close(a / b + c / d, (a * d + b * c) / (b * d)); },
  'delta-roots': () => { const a = rnd(1, 5) * (Math.random() < .5 ? -1 : 1), x1 = rnd(-5, 5), x2 = rnd(-5, 5); const b = -a * (x1 + x2), c = a * x1 * x2; const D = b * b - 4 * a * c; if (D < 0) return D > -1e-9; const r1 = (-b + Math.sqrt(D)) / (2 * a), r2 = (-b - Math.sqrt(D)) / (2 * a); return close(a * r1 * r1 + b * r1 + c, 0, 1e-6) && close(a * r2 * r2 + b * r2 + c, 0, 1e-6); },
  'delta-prime': () => { const a = rnd(1, 5), bp = rnd(-5, 5), c = rnd(-5, 5); const b = 2 * bp; const Dp = bp * bp - a * c; if (Dp < 0) return true; const r = (-bp + Math.sqrt(Dp)) / a; return close(a * r * r + b * r + c, 0, 1e-6) && close(b * b - 4 * a * c, 4 * Dp); },
  viete: () => { const x1 = rnd(-5, 5), x2 = rnd(-5, 5), a = rnd(1, 4); const b = -a * (x1 + x2), c = a * x1 * x2; return close(-b / a, x1 + x2) && close(c / a, x1 * x2) && close(x1 * x1 + x2 * x2, (b / a) ** 2 - 2 * c / a); },
  vertex: () => { const a = rnd(1, 5), b = rnd(-9, 9), c = rnd(-9, 9); const xi = -b / (2 * a), yi = -(b * b - 4 * a * c) / (4 * a); const f = (x) => a * x * x + b * x + c; return close(f(xi), yi) && f(xi + .3) >= yi - 1e-9 && f(xi - .3) >= yi - 1e-9; },
  cramer: () => { const a1 = rnd(-5, 5), b1 = rnd(-5, 5), a2 = rnd(-5, 5), b2 = rnd(-5, 5), x = rnd(-5, 5), y = rnd(-5, 5); const c1 = a1 * x + b1 * y, c2 = a2 * x + b2 * y; const D = a1 * b2 - a2 * b1; if (Math.abs(D) < 1e-3) return true; return close((c1 * b2 - c2 * b1) / D, x, 1e-6) && close((a1 * c2 - a2 * c1) / D, y, 1e-6); },
  'vec-len': () => { const xa = rnd(-9, 9), ya = rnd(-9, 9), xb = rnd(-9, 9), yb = rnd(-9, 9); return close(Math.hypot(xb - xa, yb - ya), Math.sqrt((xb - xa) ** 2 + (yb - ya) ** 2)) && close(Math.hypot(3, 4), 5); },
  dot: () => { const t = rnd(0, 6.28), u = rnd(0, 6.28), r = rnd(1, 5), s = rnd(1, 5); const a = [r * Math.cos(t), r * Math.sin(t)], b = [s * Math.cos(u), s * Math.sin(u)]; return close((a[0] * b[0] + a[1] * b[1]) / (r * s), Math.cos(t - u), 1e-9); },
  'dist-line': () => { const a = rnd(-5, 5), b = rnd(-5, 5), x0 = rnd(-5, 5), y0 = rnd(-5, 5), x1 = rnd(-5, 5); if (Math.abs(b) < .1) return true; const c = -a * x1 - b * 0; /* đường thẳng qua (x1,0) */ const y1 = (-a * x1 - c) / b; const d = Math.abs(a * x0 + b * y0 + c) / Math.hypot(a, b); const n = Math.hypot(a, b); const t = (a * x0 + b * y0 + c) / (n * n); const px = x0 - a * t, py = y0 - b * t; return close(d, Math.hypot(x0 - px, y0 - py), 1e-6) && close(a * px + b * py + c, 0, 1e-6) && isFinite(y1); },
  comb: () => { const n = ri(1, 12), k = ri(0, n); let A = 1; for (let i = 0; i < k; i++) A *= (n - i); return close(fact(n) / fact(n - k), A) && close(C(n, k), A / fact(k)) && C(n, k) === C(n, n - k) && fact(0) === 1; },
  binom: () => { const n = ri(1, 8), a = rnd(-3, 3), b = rnd(-3, 3); let s = 0; for (let k = 0; k <= n; k++) s += C(n, k) * a ** (n - k) * b ** k; return close((a + b) ** n, s, 1e-6); },
  variance: () => { const n = ri(2, 10); const x = Array.from({ length: n }, () => rnd(-9, 9)); const m = x.reduce((s, v) => s + v, 0) / n; const v1 = x.reduce((s, v) => s + (v - m) ** 2, 0) / n; const v2 = x.reduce((s, v) => s + v * v, 0) / n - m * m; return close(v1, v2, 1e-6); },
  cosine: () => { const b = rnd(1, 9), c = rnd(1, 9), A = rnd(.1, 3.0); const a = Math.sqrt(b * b + c * c - 2 * b * c * Math.cos(A)); const P = { x: 0, y: 0 }, Q = { x: c, y: 0 }, R = { x: b * Math.cos(A), y: b * Math.sin(A) }; return close(Math.hypot(Q.x - R.x, Q.y - R.y), a, 1e-9); },
  heron: () => { const a = rnd(3, 6), b = rnd(3, 6), C0 = rnd(.5, 2.5); const c = Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(C0)); const p = (a + b + c) / 2; return close(.5 * a * b * Math.sin(C0), Math.sqrt(p * (p - a) * (p - b) * (p - c)), 1e-7); },
  'pyth-trig': () => { const t = rnd(-6, 6); return close(Math.sin(t) ** 2 + Math.cos(t) ** 2, 1) && (Math.abs(Math.cos(t)) < 1e-3 || close(1 + Math.tan(t) ** 2, 1 / Math.cos(t) ** 2, 1e-6)); },
  'trig-add': () => { const a = rnd(-3, 3), b = rnd(-3, 3); return close(Math.sin(a + b), Math.sin(a) * Math.cos(b) + Math.cos(a) * Math.sin(b), 1e-9) && close(Math.cos(a - b), Math.cos(a) * Math.cos(b) + Math.sin(a) * Math.sin(b), 1e-9) && close(Math.cos(2 * a), 1 - 2 * Math.sin(a) ** 2, 1e-9) && close(Math.cos(2 * a), 2 * Math.cos(a) ** 2 - 1, 1e-9); },
  ap: () => { const u1 = rnd(-5, 5), d = rnd(-3, 3), n = ri(1, 30); let s = 0; for (let i = 0; i < n; i++) s += u1 + i * d; return close(s, n * (2 * u1 + (n - 1) * d) / 2, 1e-9); },
  gp: () => { const u1 = rnd(-5, 5), q = rnd(-2, 2), n = ri(1, 15); if (Math.abs(q - 1) < 1e-3) return true; let s = 0; for (let i = 0; i < n; i++) s += u1 * q ** i; let ok = close(s, u1 * (1 - q ** n) / (1 - q), 1e-8); const q2 = rnd(-.9, .9); let s2 = 0; for (let i = 0; i < 400; i++) s2 += u1 * q2 ** i; return ok && close(s2, u1 / (1 - q2), 1e-6); },
  'deriv-basic': () => { const x = rnd(.5, 3), n = ri(1, 6); return close(deriv((t) => t ** n, x), n * x ** (n - 1), 1e-4) && close(deriv(Math.sin, x), Math.cos(x), 1e-6) && close(deriv(Math.cos, x), -Math.sin(x), 1e-6) && close(deriv(Math.exp, x), Math.exp(x), 1e-6) && close(deriv(Math.log, x), 1 / x, 1e-6); },
  'deriv-rules': () => { const x = rnd(.5, 3); const u = (t) => t * t + 1, v = (t) => Math.sin(t) + 2; const up = (t) => 2 * t, vp = Math.cos; return close(deriv((t) => u(t) * v(t), x), up(x) * v(x) + u(x) * vp(x), 1e-6) && close(deriv((t) => u(t) / v(t), x), (up(x) * v(x) - u(x) * vp(x)) / v(x) ** 2, 1e-6) && close(deriv((t) => Math.sin(u(t)), x), Math.cos(u(x)) * up(x), 1e-6); },
  tangent: () => { const x0 = rnd(-2, 2), f = (t) => t ** 3 - 2 * t, fp = (t) => 3 * t * t - 2; const k = deriv(f, x0); const y = (t) => fp(x0) * (t - x0) + f(x0); return close(k, fp(x0), 1e-6) && close(y(x0), f(x0)) && Math.abs(f(x0 + 1e-3) - y(x0 + 1e-3)) < 1e-5; },
  log: () => { const a = rnd(1.1, 9), b = rnd(.1, 20), c = rnd(.1, 20), k = rnd(-3, 3), L = (z) => Math.log(z) / Math.log(a); return close(L(b * c), L(b) + L(c), 1e-9) && close(L(b / c), L(b) - L(c), 1e-9) && close(L(b ** k), k * L(b), 1e-9) && close(Math.log10(b) / Math.log10(a), L(b), 1e-9); },
  compound: () => { const P = rnd(10, 1000), r = rnd(.01, .2), n = ri(1, 20); let A = P; for (let i = 0; i < n; i++) A *= 1 + r; return close(A, P * (1 + r) ** n, 1e-9); },
  prob: () => { let n = 0, e = 0, a = 0, b = 0, ab = 0, u = 0; for (let i = 1; i <= 36; i++) { n++; const A = i % 2 === 0, B = i % 3 === 0; if (A) a++; if (B) b++; if (A && B) ab++; if (A || B) u++; if (!A) e++; } return close(u / n, a / n + b / n - ab / n) && close(e / n, 1 - a / n); },
  antideriv: () => { const x = rnd(.5, 3), n = ri(0, 5); const F0 = (t) => t ** (n + 1) / (n + 1); return close(deriv(F0, x), x ** n, 1e-4) && close(deriv((t) => Math.log(Math.abs(t)), -x), 1 / -x, 1e-5); },
  integral: () => { const a = rnd(-2, 0), b = rnd(.5, 3), n = ri(1, 4); return close(integ((t) => t ** n, a, b), (b ** (n + 1) - a ** (n + 1)) / (n + 1), 1e-7); },
  volume: () => { const h = rnd(1, 5), r = rnd(1, 4); return close(Math.PI * integ((x) => (r * x / h) ** 2, 0, h), Math.PI * r * r * h / 3, 1e-7) && close(Math.PI * integ((x) => x ** 4, 0, 1), Math.PI / 5, 1e-8); },
  cross: () => { const a = [rnd(-5, 5), rnd(-5, 5), rnd(-5, 5)], b = [rnd(-5, 5), rnd(-5, 5), rnd(-5, 5)]; const c = [a[1] * b[2] - b[1] * a[2], a[2] * b[0] - b[2] * a[0], a[0] * b[1] - b[0] * a[1]]; const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; const na = Math.sqrt(dot(a, a)), nb = Math.sqrt(dot(b, b)); const sin2 = 1 - (dot(a, b) / (na * nb)) ** 2; return close(dot(c, a), 0, 1e-8) && close(dot(c, b), 0, 1e-8) && close(dot(c, c), na * na * nb * nb * sin2, 1e-8); },
  'dist-plane': () => { const n = [rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)], D = rnd(-5, 5), M = [rnd(-5, 5), rnd(-5, 5), rnd(-5, 5)]; const nn = n[0] ** 2 + n[1] ** 2 + n[2] ** 2; const t = (n[0] * M[0] + n[1] * M[1] + n[2] * M[2] + D) / nn; const H = [M[0] - n[0] * t, M[1] - n[1] * t, M[2] - n[2] * t]; return close(n[0] * H[0] + n[1] * H[1] + n[2] * H[2] + D, 0, 1e-8) && close(Math.abs(n[0] * M[0] + n[1] * M[1] + n[2] * M[2] + D) / Math.sqrt(nn), Math.hypot(M[0] - H[0], M[1] - H[1], M[2] - H[2]), 1e-8); },
  radian: () => { const d = rnd(0, 360); const r = d * Math.PI / 180; const R = rnd(1, 9), a = rnd(.1, 6); return close(r * 180 / Math.PI, d, 1e-9) && close(Math.sin(150 * Math.PI / 180), .5, 1e-9) && close(R * a, 2 * Math.PI * R * (a / (2 * Math.PI)), 1e-9); },
  'sum-prod': () => { const a = rnd(-3, 3), b = rnd(-3, 3); return close(Math.cos(a) + Math.cos(b), 2 * Math.cos((a + b) / 2) * Math.cos((a - b) / 2), 1e-9) && close(Math.sin(a) - Math.sin(b), 2 * Math.cos((a + b) / 2) * Math.sin((a - b) / 2), 1e-9) && close(Math.sin(a) * Math.cos(b), (Math.sin(a + b) + Math.sin(a - b)) / 2, 1e-9); },
  pascal: () => { const n = ri(2, 14), k = ri(1, n - 1); let s = 0; for (let i = 0; i <= n; i++) s += C(n, i); return close(C(n, k), C(n - 1, k - 1) + C(n - 1, k)) && close(s, 2 ** n); },
  expect: () => { const n = ri(2, 6); let p = Array.from({ length: n }, () => rnd(.1, 1)); const t = p.reduce((a, b) => a + b, 0); p = p.map((v) => v / t); const x = Array.from({ length: n }, () => rnd(-5, 5)); const E = x.reduce((s, v, i) => s + v * p[i], 0); const v1 = x.reduce((s, v, i) => s + v * v * p[i], 0) - E * E; const v2 = x.reduce((s, v, i) => s + p[i] * (v - E) ** 2, 0); return close(v1, v2, 1e-9) && close(.0 + [0, 1, 2].reduce((s, v, i) => s + v * [.2, .5, .3][i], 0), 1.1, 1e-12); },
  'solid-vol': () => { const r = rnd(1, 4), h = rnd(1, 5); return close(Math.PI * integ((x) => (r * x / h) ** 2, 0, h), Math.PI * r * r * h / 3, 1e-7) && close(integ((x) => Math.PI * (r * r - x * x), -r, r), 4 / 3 * Math.PI * r ** 3, 1e-7) && close(Math.PI * 9 * 4 / 3, 12 * Math.PI); },
  'by-parts': () => { const a = rnd(0, 1), b = rnd(1.1, 3); const f = (x) => x * Math.exp(x); const val = (t) => (t - 1) * Math.exp(t); return close(integ(f, a, b), val(b) - val(a), 1e-7) && close(integ(f, 0, 1), 1, 1e-8) && close(integ((x) => x * Math.sin(x), 0, Math.PI), Math.PI, 1e-7); },
  bayes: () => { const pB = rnd(.05, .95), a1 = rnd(.05, .95), a2 = rnd(.05, .95); const pA = pB * a1 + (1 - pB) * a2; let N = 0, A = 0, AB = 0; const M = 1e5; for (let i = 0; i < M; i++) { const b = Math.random() < pB; const a = Math.random() < (b ? a1 : a2); N++; if (a) { A++; if (b) AB++; } } return close(pB * a1 / pA, AB / A, 0.03) && close(0.4 * 0.5 + 0.6 * 0.2, 0.32);
  }
};
let pass = 0, fail = 0; const out = {};
for (const f of F) {
  if (!f.num) { out[f.id] = 'review_required'; continue; }
  const t = T[f.num]; if (!t) { console.log('THIẾU phép thử', f.num, f.id); fail++; out[f.id] = 'review_required'; continue; }
  let ok = true; const runs = f.num === 'bayes' ? 5 : 300; for (let i = 0; i < runs && ok; i++) ok = t();
  out[f.id] = ok ? 'numeric_checked' : 'review_required'; ok ? pass++ : (fail++, console.log('FAIL', f.id, f.num));
}
// kiểm tra cấu trúc/ID
const ids = new Set(F.map((f) => f.id)); let struct = 0;
const req = ['id', 'title', 'grade', 'topic', 'latex', 'conditions', 'vars', 'usage', 'explain', 'example', 'mistakes', 'related', 'alt', 'check', 'src'];
for (const f of F) { for (const k of req) if (f[k] === undefined || f[k] === '') { console.log('Thiếu trường', f.id, k); struct++; } for (const r of f.related) if (!ids.has(r)) { console.log('related không tồn tại', f.id, r); struct++; } for (const r of f.prereq || []) if (!ids.has(r)) { console.log('prereq không tồn tại', f.id, r); struct++; } }
if (ids.size !== F.length) { console.log('ID trùng'); struct++; }
// Sinh tệp trạng thái nạp vào trình duyệt/backend: chỉ ghi "numeric_checked" cho công thức đã qua phép thử số; KHÔNG BAO GIỜ tự ghi teacher_reviewed.
fs.writeFileSync(path.join(__dirname, '..', 'js', 'data-formula-status.js'), '/* Tệp SINH TỰ ĐỘNG bởi tests/formula-check.js — đừng sửa tay. */\n(function (r) { r.MT_FORMULA_STATUS = ' + JSON.stringify(out) + '; })(typeof window !== "undefined" ? window : globalThis);\n');
fs.writeFileSync(path.join(__dirname, 'formula-check-result.json'), JSON.stringify({ at: new Date().toISOString(), pass, fail, struct, total: F.length, status: out }, null, 1));
console.log(`công thức: ${F.length} | phép thử số đạt: ${pass} | lỗi: ${fail} | lỗi cấu trúc: ${struct}`);
process.exit(fail || struct ? 1 : 0);
