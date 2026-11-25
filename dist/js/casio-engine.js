/*
 * Lõi tính toán của trình MÔ PHỎNG máy tính khoa học kiểu Casio fx.
 * KHÔNG phải phần mềm của Casio và không mô phỏng chính xác thao tác phím/firmware của máy thật.
 * Chỉ mô phỏng kết quả tính toán (dùng MathExpr, không eval).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mathexpr.js'));
  else root.CasioEngine = factory(root.MathExpr);
})(typeof self !== 'undefined' ? self : this, function (ME) {
  'use strict';

  function norm(src) {
    return String(src)
      .replace(/×/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/π/g, 'pi')
      .replace(/√\(/g, 'sqrt(').replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁻¹/g, '^(-1)')
      .replace(/×10\^/g, '*10^').replace(/ᴇ/g, '*10^').replace(/ln\(/g, 'ln(').replace(/\bAns\b/g, 'Ans');
  }
  /** Tách phần trong ngoặc cân bằng bắt đầu ngay sau vị trí `open` (chỉ số của '('). */
  function balanced(s, open) {
    let d = 0;
    for (let i = open; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')') { d--; if (d === 0) return i; } }
    throw new Error('Syntax ERROR');
  }
  function splitTop(s) {
    const out = []; let d = 0, cur = '';
    for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur); cur = ''; } else cur += ch; }
    out.push(cur); return out;
  }
  const TEMPL = [['∫(', 'int'], ['d/dx(', 'dx'], ['Σ(', 'sum']];

  function mapTrig(s, angle) {
    if (angle !== 'deg') return s;
    return s.replace(/\ba(sin|cos|tan)\(/g, '(180/pi)*a$1(').replace(/\b(sin|cos|tan)\(/g, '$1d(').replace(/\b(sin|cos|tan)dd\(/g, '$1d(');
  }
  function evalLine(src, o) {
    o = o || {}; const angle = o.angle || 'rad'; const ans = o.ans === undefined ? 0 : o.ans; const xv = o.x === undefined ? 0 : o.x;
    let s = norm(src);
    if (!s.trim()) throw new Error('Syntax ERROR');
    s = s.replace(/\bAns\b/g, '(' + ans + ')');
    // hàm mẫu ∫ d/dx Σ (lặp tới khi hết)
    for (let guard = 0; guard < 20; guard++) {
      let hit = null;
      for (const [tok, kind] of TEMPL) { const i = s.indexOf(tok); if (i >= 0 && (!hit || i < hit.i)) hit = { i, tok, kind }; }
      if (!hit) break;
      const open = hit.i + hit.tok.length - 1; const close = balanced(s, open);
      const args = splitTop(s.slice(open + 1, close)); const f = mapTrig(args[0], angle);
      const num = (t) => evalLine(t, { angle, ans, x: xv });
      let val;
      if (hit.kind === 'int') { if (args.length !== 3) throw new Error('Syntax ERROR'); val = ME.evaluate('integ("' + f + '",' + num(args[1]) + ',' + num(args[2]) + ')'); }
      else if (hit.kind === 'dx') { if (args.length !== 2) throw new Error('Syntax ERROR'); val = ME.evaluate('deriv("' + f + '",' + num(args[1]) + ')'); }
      else {
        if (args.length !== 3) throw new Error('Syntax ERROR');
        const a = Math.round(num(args[1])), b = Math.round(num(args[2])); if (b - a > 100000) throw new Error('Math ERROR');
        const fn = ME.toFunction(f, 'x'); val = 0; for (let k = a; k <= b; k++) { const t = fn(k); if (!Number.isFinite(t)) throw new Error('Math ERROR'); val += t; }
      }
      s = s.slice(0, hit.i) + '(' + val + ')' + s.slice(close + 1);
    }
    s = mapTrig(s, angle);
    s = s.replace(/(\d+(?:\.\d+)?|\([^()]*\))nCr(\d+(?:\.\d+)?|\([^()]*\))/g, 'comb($1,$2)').replace(/(\d+(?:\.\d+)?|\([^()]*\))nPr(\d+(?:\.\d+)?|\([^()]*\))/g, 'perm($1,$2)').replace(/(\d+(?:\.\d+)?|\([^()]*\))!/g, 'fact($1)');
    let v;
    try { v = ME.evaluate(s, { x: xv }); } catch (e) { throw new Error(/chia|zero|domain|miền/i.test(e.message) ? 'Math ERROR' : 'Syntax ERROR'); }
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('Math ERROR');
    return v;
  }

  // ---------- hiển thị ----------
  function fmtDec(v) {
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e10 || a < 1e-9) { const e = Math.floor(Math.log10(a)); const m = +(v / Math.pow(10, e)).toPrecision(10); return m + '×10^' + e; }
    return String(+v.toPrecision(10));
  }
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a; }
  function toFrac(v, maxDen) {
    maxDen = maxDen || 100000;
    if (Number.isInteger(v)) return [v, 1];
    let h1 = 1, h0 = 0, k1 = 0, k0 = 1, x = Math.abs(v);
    for (let i = 0; i < 40; i++) {
      const a = Math.floor(x); const h2 = a * h1 + h0, k2 = a * k1 + k0;
      if (k2 > maxDen) return null;
      h0 = h1; h1 = h2; k0 = k1; k1 = k2;
      if (Math.abs(Math.abs(v) - h1 / k1) <= 1e-12 * Math.max(1, Math.abs(v))) return [v < 0 ? -h1 : h1, k1];
      const f = x - a; if (f < 1e-14) break; x = 1 / f;
    }
    return null;
  }
  /** Trả về {dec, exact} — exact là chuỗi dạng phân số a/b hoặc a√b nếu nhận ra được, ngược lại null. */
  function present(v) {
    const dec = fmtDec(v); let exact = null;
    if (!Number.isInteger(v)) {
      const f = toFrac(v);
      if (f && f[1] !== 1) exact = f[0] + '/' + f[1];
      else if (!f) {
        const sq = toFrac(v * v, 10000);
        if (sq && sq[1] === 1 && sq[0] > 0 && !Number.isInteger(Math.sqrt(sq[0]))) {
          let n = sq[0], out = 1; for (let p = 2; p * p <= n; p++) while (n % (p * p) === 0) { n /= p * p; out *= p; }
          exact = (v < 0 ? '-' : '') + (out > 1 ? out : '') + '√' + n;
        }
      }
    } else if (Math.abs(v) >= 1e10) exact = null;
    return { dec, exact };
  }

  // ---------- ứng dụng ----------
  function stats1(xs, fs) {
    fs = fs || xs.map(() => 1);
    const n = fs.reduce((a, b) => a + b, 0); if (!xs.length || n <= 0) throw new Error('Math ERROR');
    const sx = xs.reduce((a, x, i) => a + x * fs[i], 0); const sx2 = xs.reduce((a, x, i) => a + x * x * fs[i], 0);
    const mean = sx / n; const varP = sx2 / n - mean * mean;
    const arr = []; xs.forEach((x, i) => { for (let k = 0; k < fs[i]; k++) arr.push(x); }); arr.sort((a, b) => a - b);
    const med = (a) => { const m = a.length; return m % 2 ? a[(m - 1) / 2] : (a[m / 2 - 1] + a[m / 2]) / 2; };
    const half = Math.floor(arr.length / 2);
    const lower = arr.slice(0, half), upper = arr.slice(arr.length % 2 ? half + 1 : half);
    return { n, sum: sx, sum2: sx2, mean, sigma: Math.sqrt(Math.max(0, varP)), s: n > 1 ? Math.sqrt(Math.max(0, (sx2 - n * mean * mean) / (n - 1))) : NaN, min: arr[0], max: arr[arr.length - 1], q1: lower.length ? med(lower) : arr[0], med: med(arr), q3: upper.length ? med(upper) : arr[arr.length - 1] };
  }
  function polyRoots(c) { // c = [a,b,c(,d)] cao→thấp, trả về nghiệm thực/phức {re,im}
    if (c.length === 3) {
      const [a, b, k] = c; if (a === 0) throw new Error('Math ERROR');
      const d = b * b - 4 * a * k;
      if (d >= 0) return { delta: d, roots: [{ re: (-b + Math.sqrt(d)) / (2 * a), im: 0 }, { re: (-b - Math.sqrt(d)) / (2 * a), im: 0 }] };
      return { delta: d, roots: [{ re: -b / (2 * a), im: Math.sqrt(-d) / (2 * a) }, { re: -b / (2 * a), im: -Math.sqrt(-d) / (2 * a) }] };
    }
    const [a, b, k, d] = c; if (a === 0) throw new Error('Math ERROR');
    const p = b / a, q = k / a, r = d / a; // x^3+px^2+qx+r
    const A = q - p * p / 3, B = 2 * p ** 3 / 27 - p * q / 3 + r; const sh = -p / 3; const D = (B / 2) ** 2 + (A / 3) ** 3;
    if (D > 1e-14) { const u = Math.cbrt(-B / 2 + Math.sqrt(D)), w = Math.cbrt(-B / 2 - Math.sqrt(D)); const t = u + w; const re = -t / 2 + sh, im = Math.sqrt(3) / 2 * (u - w); return { roots: [{ re: t + sh, im: 0 }, { re, im }, { re, im: -im }] }; }
    if (Math.abs(D) <= 1e-14) { const u = Math.cbrt(-B / 2); return { roots: [{ re: 2 * u + sh, im: 0 }, { re: -u + sh, im: 0 }, { re: -u + sh, im: 0 }] }; }
    const m = 2 * Math.sqrt(-A / 3), th = Math.acos(3 * B / (A * m)) / 3; return { roots: [0, 1, 2].map((j) => ({ re: m * Math.cos(th - 2 * Math.PI * j / 3) + sh, im: 0 })) };
  }
  function solveLinear(M, b) { // Gauss, trả về nghiệm hoặc null (vô nghiệm/vô số)
    const n = b.length; const A = M.map((r, i) => r.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-12) return null; [A[c], A[p]] = [A[p], A[c]];
      for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; }
    }
    return A.map((r, i) => r[n] / r[i]);
  }
  function table(src, a, b, st, o) {
    if (!(st > 0) || a > b) throw new Error('Math ERROR'); const rows = []; let n = 0;
    for (let x = a; x <= b + 1e-12 && n < 45; x += st, n++) { let y = null; try { y = evalLine(src, Object.assign({}, o, { x })); } catch (_) { y = null; } rows.push({ x: +x.toPrecision(12), y }); }
    return rows;
  }
  const dot = (u, v) => u.reduce((s, x, i) => s + x * v[i], 0);
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const len = (u) => Math.sqrt(dot(u, u));
  return { evalLine, present, fmtDec, toFrac, stats1, polyRoots, solveLinear, table, dot, cross, len, norm };
});
