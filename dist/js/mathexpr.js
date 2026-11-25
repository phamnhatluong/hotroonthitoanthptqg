/*
 * MathExpr — bộ đánh giá biểu thức toán an toàn (không dùng eval).
 * Dùng chung cho máy chủ (kiểm chứng đáp án) và trình duyệt (vẽ đồ thị, máy tính kiểm chứng).
 *
 * Cú pháp: + - * / ^ ( ) , số thực (dấu chấm), nhân ngầm (2x, 3(x+1)),
 * hằng: pi, e; biến: do người gọi truyền vào (mặc định x).
 * Hàm: sqrt cbrt abs sin cos tan asin acos atan sind cosd tand ln log(x[,cơ số]) exp
 *      floor ceil round sign min max fact comb perm pow
 *      deriv("f(x)", x0)  — đạo hàm số (sai phân 5 điểm)
 *      integ("f(x)", a, b) — tích phân xác định số (Gauss–Legendre ghép)
 * Lượng giác dùng radian trừ các hàm có hậu tố d (độ).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MathExpr = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  class MathExprError extends Error {}

  const MAX_LEN = 600;
  const cache = new Map();

  function fail(msg) {
    throw new MathExprError(msg);
  }

  function tokenize(src) {
    const s = String(src)
      .replace(/[−–]/g, '-')
      .replace(/[×·]/g, '*')
      .replace(/÷/g, '/')
      .replace(/π/g, 'pi')
      .replace(/√/g, 'sqrt');
    const toks = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      let m;
      const rest = s.slice(i);
      if ((m = /^\d+\.?\d*(?:[eE][+-]?\d+)?/.exec(rest)) || (m = /^\.\d+(?:[eE][+-]?\d+)?/.exec(rest))) {
        toks.push({ t: 'num', v: parseFloat(m[0]) });
        i += m[0].length;
      } else if ((m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest))) {
        toks.push({ t: 'id', v: m[0] });
        i += m[0].length;
      } else if (ch === '"' || ch === "'") {
        const end = s.indexOf(ch, i + 1);
        if (end < 0) fail('Chuỗi chưa đóng dấu nháy');
        toks.push({ t: 'str', v: s.slice(i + 1, end) });
        i = end + 1;
      } else if ('+-*/^(),!'.includes(ch)) {
        toks.push({ t: ch });
        i++;
      } else {
        fail(`Ký tự không hợp lệ: "${ch}"`);
      }
    }
    return toks;
  }

  function factorial(n) {
    if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }
  function combN(n, k) {
    if (!Number.isInteger(n) || !Number.isInteger(k) || k < 0 || k > n) return 0;
    k = Math.min(k, n - k);
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return Math.round(r);
  }
  function permN(n, k) {
    if (!Number.isInteger(n) || !Number.isInteger(k) || k < 0 || k > n) return 0;
    let r = 1;
    for (let i = 0; i < k; i++) r *= n - i;
    return r;
  }

  const D2R = Math.PI / 180;
  const FUNCS = {
    sqrt: (x) => Math.sqrt(x),
    cbrt: (x) => Math.cbrt(x),
    abs: (x) => Math.abs(x),
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    asin: Math.asin,
    acos: Math.acos,
    atan: Math.atan,
    sind: (x) => Math.sin(x * D2R),
    cosd: (x) => Math.cos(x * D2R),
    tand: (x) => Math.tan(x * D2R),
    ln: Math.log,
    log: (x, b) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)),
    exp: Math.exp,
    floor: Math.floor,
    ceil: Math.ceil,
    round: Math.round,
    sign: Math.sign,
    min: Math.min,
    max: Math.max,
    fact: factorial,
    comb: combN,
    perm: permN,
    pow: Math.pow,
  };
  const CONSTS = { pi: Math.PI, e: Math.E };

  function parse(src) {
    if (typeof src !== 'string') fail('Biểu thức phải là chuỗi');
    if (src.length > MAX_LEN) fail('Biểu thức quá dài');
    const toks = tokenize(src);
    let p = 0;
    const peek = () => toks[p];
    const eat = (t) => {
      if (toks[p] && toks[p].t === t) return toks[p++];
      return null;
    };
    const need = (t) => {
      const k = eat(t);
      if (!k) fail(`Thiếu "${t}" trong biểu thức`);
      return k;
    };
    const startsPrimary = (tk) => tk && (tk.t === 'num' || tk.t === 'id' || tk.t === '(');

    function expr() {
      let l = term();
      for (;;) {
        if (eat('+')) {
          const a = l,
            b = term();
          l = (v) => a(v) + b(v);
        } else if (eat('-')) {
          const a = l,
            b = term();
          l = (v) => a(v) - b(v);
        } else return l;
      }
    }
    function term() {
      let l = unary();
      for (;;) {
        if (eat('*')) {
          const a = l,
            b = unary();
          l = (v) => a(v) * b(v);
        } else if (eat('/')) {
          const a = l,
            b = unary();
          l = (v) => a(v) / b(v);
        } else if (startsPrimary(peek())) {
          const a = l,
            b = unary(); // nhân ngầm
          l = (v) => a(v) * b(v);
        } else return l;
      }
    }
    function unary() {
      if (eat('-')) {
        const a = unary();
        return (v) => -a(v);
      }
      if (eat('+')) return unary();
      return power();
    }
    function power() {
      let base = postfix();
      if (eat('^')) {
        const ex = unary(); // cho phép 2^-3, kết hợp phải
        const a = base;
        base = (v) => Math.pow(a(v), ex(v));
      }
      return base;
    }
    function postfix() {
      let a = primary();
      while (eat('!')) {
        const b = a;
        a = (v) => factorial(b(v));
      }
      return a;
    }
    function primary() {
      const tk = peek();
      if (!tk) fail('Biểu thức chưa hoàn chỉnh');
      if (tk.t === 'num') {
        p++;
        const val = tk.v;
        return () => val;
      }
      if (tk.t === '(') {
        p++;
        const e = expr();
        need(')');
        return e;
      }
      if (tk.t === 'id') {
        p++;
        const name = tk.v;
        const lname = name.toLowerCase();
        if ((name === 'deriv' || name === 'integ') && peek() && peek().t === '(') {
          return special(name);
        }
        if (Object.prototype.hasOwnProperty.call(FUNCS, lname) && peek() && peek().t === '(') {
          need('(');
          const args = [];
          if (!eat(')')) {
            do args.push(expr());
            while (eat(','));
            need(')');
          }
          const fn = FUNCS[lname];
          return (v) => fn(...args.map((a) => a(v)));
        }
        if (Object.prototype.hasOwnProperty.call(CONSTS, name) && !(name === 'e' && false)) {
          const c = CONSTS[name];
          return (v) => (v && Object.prototype.hasOwnProperty.call(v, name) ? v[name] : c);
        }
        return (v) => {
          if (v && Object.prototype.hasOwnProperty.call(v, name)) return v[name];
          fail(`Biến chưa có giá trị: ${name}`);
        };
      }
      fail('Biểu thức không hợp lệ');
    }
    function special(name) {
      need('(');
      const s = eat('str');
      if (!s) fail(`${name} cần biểu thức trong dấu nháy, ví dụ ${name}("x^2", 1)`);
      const inner = compile(s.v);
      const args = [];
      while (eat(',')) args.push(expr());
      need(')');
      if (name === 'deriv') {
        if (args.length !== 1) fail('deriv("f(x)", x0) cần đúng 1 điểm x0');
        return (v) => numDeriv((x) => inner.eval(Object.assign({}, v, { x })), args[0](v));
      }
      if (args.length !== 2) fail('integ("f(x)", a, b) cần cận a và b');
      return (v) => numInteg((x) => inner.eval(Object.assign({}, v, { x })), args[0](v), args[1](v));
    }

    const fn = expr();
    if (p < toks.length) fail('Biểu thức có phần thừa không hiểu được');
    return fn;
  }

  /** Đạo hàm số bằng sai phân trung tâm 5 điểm */
  function numDeriv(f, x0) {
    const h = 1e-3 * Math.max(1, Math.abs(x0));
    return (-f(x0 + 2 * h) + 8 * f(x0 + h) - 8 * f(x0 - h) + f(x0 - 2 * h)) / (12 * h);
  }

  // Gauss–Legendre 5 điểm
  const GL_X = [0, -0.5384693101056831, 0.5384693101056831, -0.906179845938664, 0.906179845938664];
  const GL_W = [0.5688888888888889, 0.47862867049936647, 0.47862867049936647, 0.23692688505618908, 0.23692688505618908];
  /** Tích phân xác định số: ghép Gauss–Legendre 5 điểm trên 400 đoạn */
  function numInteg(f, a, b, parts = 400) {
    if (a === b) return 0;
    const h = (b - a) / parts;
    let sum = 0;
    for (let i = 0; i < parts; i++) {
      const lo = a + i * h;
      const mid = lo + h / 2;
      let s = 0;
      for (let k = 0; k < 5; k++) s += GL_W[k] * f(mid + (h / 2) * GL_X[k]);
      sum += (s * h) / 2;
    }
    return sum;
  }

  function compile(src) {
    let fn = cache.get(src);
    if (!fn) {
      fn = parse(src);
      if (cache.size > 2000) cache.clear();
      cache.set(src, fn);
    }
    return {
      src,
      eval: (vars) => fn(vars || {}),
    };
  }

  function evaluate(src, vars) {
    return compile(src).eval(vars);
  }

  /** Trả về hàm một biến để vẽ đồ thị: f(x) hoặc NaN nếu lỗi */
  function toFunction(src, name = 'x') {
    const c = compile(src);
    return (x) => {
      try {
        return c.eval({ [name]: x });
      } catch (e) {
        return NaN;
      }
    };
  }

  return { evaluate, compile, toFunction, numDeriv, numInteg, MathExprError, FUNCS: Object.keys(FUNCS) };
});
