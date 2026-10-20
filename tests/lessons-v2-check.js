// Kiểm tra cấu trúc dữ liệu bài học v2 + KaTeX render được mọi biểu thức (không kiểm chứng đáp án: việc đó do tools/build_lessons_v2.py làm lúc sinh).
const path = require('path'); const root = path.join(__dirname, '..'); global.window = global;
require(path.join(root, 'js/data-lessons-v2.js')); const katex = require(path.join(root, 'vendor/katex/katex.min.js'));
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const texes = s => (String(s).match(/\$\$?([^$]+)\$\$?/g) || []).map(x => x.replace(/^\$+|\$+$/g, ''));
const walk = (o, f) => { if (typeof o === 'string') f(o); else if (o && typeof o === 'object') Object.values(o).forEach(v => walk(v, f)); };
for (const [code, l] of Object.entries(window.MT_LESSONS_V2)) {
  for (const k of ['prereq', 'intro', 'symbols', 'types', 'examples', 'mistakes', 'practice', 'selfcheck']) ok(l[k] && Object.keys(l[k]).length, code + ' thiếu ' + k);
  ok(Object.keys(l.practice).length === 3, code + ' phải đủ 3 tầng');
  l.examples.forEach((e, i) => { ok(e.steps.length >= 2 && e.steps.every(s => s.do && s.why), code + ' ví dụ ' + i + ' thiếu lý do bước'); ok(e.check && e.ans, code + ' ví dụ ' + i + ' thiếu kiểm tra/đáp án'); });
  Object.values(l.practice).flat().forEach((x, i) => ok(x.q && x.ans && x.sol, code + ' bài tập ' + i + ' thiếu đáp án/lời giải'));
  let n = 0; walk(l, s => texes(s).forEach(t => { n++; try { katex.renderToString(t, { throwOnError: true, strict: 'ignore' }); pass++; } catch (e) { fail++; console.log('FAIL KaTeX', code, t, e.message); } }));
  console.log(code, 'biểu thức TeX:', n);
}
console.log('TỔNG', pass, 'PASS', fail, 'FAIL'); process.exit(fail ? 1 : 0);
