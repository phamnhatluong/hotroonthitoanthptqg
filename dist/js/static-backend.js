var MTStatic = (function () {
'use strict';
var process = { env: {} };
var defs = {
"src/static/entry.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Điểm vào của bản tĩnh: dựng "máy chủ" trong trình duyệt trên sql.js. Được gom thành public/js/static-backend.js. */
const { wrap } = require('./db');
const { createApp } = require('../app');
const bank = require('../services/bank');
const G = require('../generators');

function create(SQL, bytes, env) {
  env = env || {}; env.STATIC = '1';
  const db = wrap(SQL, bytes);
  if (!db.get('SELECT id FROM users LIMIT 1')) {
    db.run("INSERT INTO users (email,name,password_hash,role,created_at) VALUES (?,?,?,'admin',?)", 'local@mathtutor.local', 'Bạn', 'static', Date.now());
  }
  const app = createApp(db, env);
  /** Người dùng hiện tại = tài khoản Firebase đang đăng nhập (window.MT_CUR do js/mt-auth.js đặt). Vai trò admin chỉ khi email nằm trong danh sách quản trị đã xác minh. */
  const user = () => {
    const cur = (typeof window !== 'undefined' && window.MT_CUR) || null;
    if (!cur || !cur.email) return null;
    const email = String(cur.email).toLowerCase(); const role = cur.role === 'admin' ? 'admin' : 'student';
    let u = db.get('SELECT * FROM users WHERE email=?', email);
    if (!u) {
      const legacy = db.get("SELECT * FROM users WHERE email='local@mathtutor.local'");
      if (legacy && db.get('SELECT COUNT(*) n FROM users').n === 1) { db.run('UPDATE users SET email=?, name=?, password_hash=?, role=? WHERE id=?', email, cur.name || email, 'firebase', role, legacy.id); }
      else db.run("INSERT INTO users (email,name,password_hash,role,created_at) VALUES (?,?,?,?,?)", email, cur.name || email, 'firebase', role, Date.now());
      u = db.get('SELECT * FROM users WHERE email=?', email);
    } else if (u.role !== role) {
      db.run('UPDATE users SET role=? WHERE id=?', role, u.id); u = db.get('SELECT * FROM users WHERE id=?', u.id);
    }
    return u;
  };
  async function request(method, url, body) {
    const u = new URL(url, 'http://x');
    if (u.pathname === '/api/auth/login' || u.pathname === '/api/auth/register') return { status: 410, json: { error: 'Đăng nhập do Firebase xử lý.' } };
    if (u.pathname === '/api/auth/logout') return { status: 200, json: { ok: true } };
    if (u.pathname.startsWith('/api/auth/')) return { status: 404, json: { error: 'Bản tĩnh không dùng đặt lại mật khẩu cục bộ.' } };
    const cu = user();
    return app.dispatch({ method, pathname: u.pathname, query: Object.fromEntries(u.searchParams), body: body || {}, user: cu });
  }
  return { request, printHtml: (id, query) => app.printHtml(user(), id, query || {}), exportDb: () => db.export(), db, currentUser: user, internals: { bank, G, env, ai: require('../ai/provider'), E: require('../services/exam') } };
}
module.exports = { create };

}, {"./db":"src/static/db.js","../app":"src/app.js","../services/bank":"src/services/bank.js","../generators":"src/generators/index.js","../ai/provider":"src/ai/provider.js","../services/exam":"src/services/exam.js"}],
"src/static/db.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Bộ điều hợp CSDL cho trình duyệt (sql.js) với cùng giao diện như src/db.js: get/all/run/exec/tx. */
function wrap(SQL, bytes) {
  const db = bytes ? new SQL.Database(bytes) : new SQL.Database();
  db.run('PRAGMA foreign_keys = ON;');
  const norm = (p) => p.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
  function query(sql, params) {
    const st = db.prepare(sql);
    try { st.bind(norm(params)); const rows = []; while (st.step()) rows.push(st.getAsObject()); return rows; } finally { st.free(); }
  }
  return {
    raw: db, file: ':browser:',
    get: (sql, ...p) => query(sql, p)[0],
    all: (sql, ...p) => query(sql, p),
    run(sql, ...p) {
      db.run(sql, norm(p));
      const changes = db.getRowsModified();
      const id = db.exec('SELECT last_insert_rowid()')[0].values[0][0];
      return { lastInsertRowid: id, changes };
    },
    exec: (sql) => { db.exec(sql); },
    tx(fn) {
      db.exec('BEGIN');
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch (_) { /* bỏ qua */ } throw e; }
    },
    // db.export() của sql.js đóng/mở lại CSDL nên PRAGMA bị reset: bật lại khóa ngoại.
    export() { const b = db.export(); db.run('PRAGMA foreign_keys = ON;'); return b; },
    close: () => db.close(),
  };
}
module.exports = { wrap };

}, {}],
"src/app.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Máy chủ HTTP + API. Không dùng thư viện ngoài. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const auth = require('./lib/auth');
const mailer = require('./lib/mailer');
const bank = require('./services/bank');
const E = require('./services/exam');
const NL = require('./services/nl');
const PR = require('./services/progress');
const T = require('./ai/tutor');
const AIP = require('./ai/provider');
const AIT = require('./ai/tasks');
const V = require('./ai/verify');
const CAS = require('./data/casio');
const G = require('./generators');
const printPage = require('./services/print');
const { P } = bank;

const PUBLIC = path.join(__dirname, '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };

class HttpError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }
const bad = (m) => new HttpError(400, m);

function createApp(db, env = process.env) {
  const limiter = new auth.RateLimiter();
  const mc = mailer.config(env);
  const routes = [];
  const secureCookie = env.COOKIE_SECURE === '1';
  const add = (method, pattern, access, handler) => {
    const keys = []; const re = new RegExp('^' + pattern.replace(/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    routes.push({ method, re, keys, access, handler });
  };
  const logErr = (where, e) => { try { db.run('INSERT INTO error_logs (at,where_,message) VALUES (?,?,?)', Date.now(), where, String(e && e.stack || e).slice(0, 2000)); } catch (_) { /* bỏ qua */ } };
  const num = (v, name) => { const n = Number(v); if (!Number.isInteger(n) || n <= 0) throw bad('Tham số ' + name + ' không hợp lệ'); return n; };
  const str = (v, name, max = 200, min = 1) => { if (typeof v !== 'string' || v.trim().length < min || v.length > max) throw bad(`Trường ${name} không hợp lệ`); return v.trim(); };
  const sanitizeUser = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role, grade: u.grade, calculatorModel: u.calculator_model, saveAiHistory: !!u.save_ai_history });

  // ---------- Hệ thống ----------
  add('GET', '/api/status', null, () => ({
    ok: true, version: '1.0.0', ai: AIP.status(env),
    features: [
      { name: 'Học theo chương/bài, luyện theo dạng', status: 'ok' },
      { name: 'Tạo đề theo ma trận, làm bài, chấm tự động, lời giải 7 bước', status: 'ok', note: 'Câu hỏi do bộ sinh tham số hóa; mỗi câu được kiểm chứng độc lập trước khi lưu.' },
      { name: 'Gia sư AI (hỏi đáp tự do)', status: AIP.status(env).ready ? 'ok' : 'needs-config', note: AIP.status(env).ready ? (AIP.status(env).mock ? 'Đang dùng MOCK (không phải AI thật).' : 'Đã kết nối.') : AIP.status(env).reason },
      { name: 'Nhập đề bằng ảnh', status: 'untested', note: 'Mã hỗ trợ gửi ảnh tới nhà cung cấp AI nhưng chưa được thử với khóa thật.' },
      { name: 'Hướng dẫn Casio', status: 'draft', note: 'Chưa thử trên máy thật; chỉ đối chiếu tên chế độ với tài liệu hãng.' },
      ...(env.STATIC === '1' ? [] : [{ name: 'Gửi email đặt lại mật khẩu', status: mc.ready ? 'ok' : 'needs-config', note: mc.ready ? 'Đã cấu hình.' : 'Chưa cấu hình MAIL_PROVIDER: liên kết đặt lại được ghi ra nhật ký máy chủ.' }]),
      { name: 'Phát hiện gian lận thi cử (camera/video, nhận diện tư thế trên trình duyệt)', status: 'untested', note: 'Luật đã đối chiếu với bản Python gốc; bộ nhận diện MediaPipe thật chưa chạy thử với camera/video thật. Chỉ là dấu hiệu nghi vấn.' },
      { name: 'Câu hỏi thực tế (lọc tự động)', status: 'not-implemented', note: 'Bộ sinh chưa gắn nhãn.' },
    ],
  }));

  // ---------- Xác thực ----------
  add('POST', '/api/auth/register', null, (ctx) => {
    if (!limiter.hit('reg:' + ctx.ip, 10, 3600000)) throw new HttpError(429, 'Quá nhiều lần đăng ký, thử lại sau.');
    const b = ctx.body; const email = str(b.email, 'email', 200);
    if (!auth.validEmail(email)) throw bad('Email không hợp lệ');
    if (!auth.validPassword(b.password)) throw bad('Mật khẩu cần ≥ 8 ký tự, gồm chữ và số');
    const name = str(b.name, 'tên', 80);
    if (db.get('SELECT 1 FROM users WHERE email=?', email)) throw new HttpError(409, 'Email đã được đăng ký');
    const r = db.run("INSERT INTO users (email,name,password_hash,role,created_at) VALUES (?,?,?,'student',?)", email.toLowerCase(), name, auth.hashPassword(b.password), Date.now());
    const token = auth.createSession(db, Number(r.lastInsertRowid));
    ctx.setSession(token);
    return { user: sanitizeUser(db.get('SELECT * FROM users WHERE id=?', Number(r.lastInsertRowid))) };
  });
  add('POST', '/api/auth/login', null, (ctx) => {
    const email = String(ctx.body.email || '').toLowerCase().slice(0, 200);
    if (!limiter.hit('login-ip:' + ctx.ip, 30, 600000) || !limiter.hit('login:' + email, 10, 600000)) throw new HttpError(429, 'Thử đăng nhập quá nhiều lần, hãy đợi vài phút.');
    const u = db.get('SELECT * FROM users WHERE email=?', email);
    const ok = u && !u.disabled && (!u.locked_until || u.locked_until < Date.now()) && auth.verifyPassword(String(ctx.body.password || ''), u.password_hash);
    if (!ok) { if (u) db.run('UPDATE users SET failed_logins=failed_logins+1, locked_until=CASE WHEN failed_logins+1>=10 THEN ? ELSE locked_until END WHERE id=?', Date.now() + 15 * 60000, u.id); throw new HttpError(401, 'Email hoặc mật khẩu không đúng'); }
    db.run('UPDATE users SET failed_logins=0, locked_until=NULL WHERE id=?', u.id);
    ctx.setSession(auth.createSession(db, u.id));
    return { user: sanitizeUser(u) };
  });
  add('POST', '/api/auth/logout', null, (ctx) => { auth.destroySession(db, ctx.token); ctx.clearSession(); return { ok: true }; });
  add('POST', '/api/auth/forgot', null, (ctx) => {
    if (!limiter.hit('forgot:' + ctx.ip, 5, 3600000)) throw new HttpError(429, 'Quá nhiều yêu cầu.');
    const u = db.get('SELECT id FROM users WHERE email=?', String(ctx.body.email || '').toLowerCase());
    if (u) {
      const tok = auth.createResetToken(db, u.id);
      // Không bao giờ trả token về trình duyệt. Có MAIL_PROVIDER thì gửi email (không chờ, để không lộ email có tồn tại hay không qua thời gian phản hồi);
      // chưa cấu hình thì ghi liên kết ra nhật ký máy chủ (dùng cho phát triển).
      const link = `${mc.publicUrl || ''}/#/reset?token=${tok}`;
      if (mc.ready) {
        mailer.send({ to: String(ctx.body.email).toLowerCase(), subject: 'Đặt lại mật khẩu MathTutor', text: `Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu.\n\nMở liên kết sau trong 30 phút:\n${link}\n\nNếu không phải bạn, hãy bỏ qua email này.` }, env);
      } else console.log(`[reset-password] Liên kết đặt lại (hết hạn sau 30 phút): ${link}`);
    }
    return { ok: true, message: mc.ready ? 'Nếu email tồn tại, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu.' : 'Nếu email tồn tại, hướng dẫn đặt lại mật khẩu đã được tạo. (Máy chủ chưa cấu hình gửi email: quản trị viên lấy liên kết trong nhật ký máy chủ.)' };
  });
  add('POST', '/api/auth/reset', null, (ctx) => {
    if (!limiter.hit('reset:' + ctx.ip, 10, 3600000)) throw new HttpError(429, 'Quá nhiều yêu cầu.');
    if (!auth.validPassword(ctx.body.password)) throw bad('Mật khẩu cần ≥ 8 ký tự, gồm chữ và số');
    const uid = auth.consumeResetToken(db, String(ctx.body.token || ''));
    if (!uid) throw bad('Liên kết không hợp lệ hoặc đã hết hạn');
    db.run('UPDATE users SET password_hash=?, failed_logins=0, locked_until=NULL WHERE id=?', auth.hashPassword(ctx.body.password), uid);
    db.run('DELETE FROM sessions WHERE user_id=?', uid);
    return { ok: true };
  });
  add('GET', '/api/me', null, (ctx) => ({ user: ctx.user ? sanitizeUser(ctx.user) : null }));
  add('PATCH', '/api/me', 'user', (ctx) => {
    const b = ctx.body; const u = ctx.user;
    const name = b.name !== undefined ? str(b.name, 'tên', 80) : u.name;
    const grade = b.grade === undefined ? u.grade : (b.grade === null ? null : [9, 10, 11, 12].includes(Number(b.grade)) ? Number(b.grade) : (() => { throw bad('Lớp không hợp lệ'); })());
    const cm = b.calculatorModel === undefined ? u.calculator_model : (CAS.MODELS.some((m) => m.code === b.calculatorModel) ? b.calculatorModel : (() => { throw bad('Model máy tính không hỗ trợ'); })());
    const sh = b.saveAiHistory === undefined ? u.save_ai_history : (b.saveAiHistory ? 1 : 0);
    db.run('UPDATE users SET name=?, grade=?, calculator_model=?, save_ai_history=? WHERE id=?', name, grade, cm, sh, u.id);
    return { user: sanitizeUser(db.get('SELECT * FROM users WHERE id=?', u.id)) };
  });
  add('POST', '/api/me/password', 'user', (ctx) => {
    const u = db.get('SELECT * FROM users WHERE id=?', ctx.user.id);
    if (!auth.verifyPassword(String(ctx.body.current || ''), u.password_hash)) throw new HttpError(403, 'Mật khẩu hiện tại không đúng');
    if (!auth.validPassword(ctx.body.password)) throw bad('Mật khẩu mới cần ≥ 8 ký tự, gồm chữ và số');
    db.run('UPDATE users SET password_hash=? WHERE id=?', auth.hashPassword(ctx.body.password), u.id);
    db.run('DELETE FROM sessions WHERE user_id=? AND token_hash<>?', u.id, auth.sha(ctx.token));
    return { ok: true };
  });
  add('DELETE', '/api/me/history', 'user', (ctx) => { db.run('DELETE FROM ai_conversations WHERE user_id=?', ctx.user.id); return { ok: true }; });

  // ---------- Chương trình ----------
  add('GET', '/api/curriculum', null, (ctx) => ({ curricula: db.all('SELECT code,name,publisher,description FROM curricula WHERE active=1'), grades: PR.lessonTree(db, ctx.user && ctx.user.id) }));
  add('GET', '/api/lessons/:code', null, (ctx) => { const l = PR.lessonDetail(db, ctx.user && ctx.user.id, ctx.params.code); if (!l) throw new HttpError(404, 'Không tìm thấy bài học'); return l; });
  add('POST', '/api/lessons/:code/progress', 'user', (ctx) => {
    const l = bank.lessonByCode(db, ctx.params.code); if (!l) throw new HttpError(404, 'Không tìm thấy bài học');
    const st = ctx.body.status === 'done' ? 'done' : 'started';
    db.run('INSERT INTO learning_progress (user_id,lesson_id,status,last_at) VALUES (?,?,?,?) ON CONFLICT(user_id,lesson_id) DO UPDATE SET status=excluded.status,last_at=excluded.last_at', ctx.user.id, l.id, st, Date.now());
    return { ok: true };
  });
  add('GET', '/api/lessons/:code/examples', null, (ctx) => {
    const code = ctx.params.code; const gens = G.GENERATORS.filter((g) => g.lesson === code);
    if (!gens.length) return { examples: [] };
    const out = [];
    for (const level of [1, 2, 3]) {
      const c = gens.filter((g) => G.supports(g, 'mcq', level) || G.supports(g, 'short', level));
      if (!c.length) continue;
      const g = c[(level + new Date().getDate()) % c.length]; const type = G.supports(g, 'mcq', level) ? 'mcq' : 'short';
      const id = bank.makeQuestion(db, { key: g.key, type, level, seed: 500 + level * 17 + gens.indexOf(g) }, null);
      out.push(bank.getQuestion(db, id, { forStudent: false }));
    }
    return { examples: out.map((q) => ({ id: q.id, level: q.level, type: q.type, stem: q.stem, options: q.options, figure: q.figure, correct: q.correct, answerDisplay: q.answerDisplay, solution: q.solution, verification: q.verificationResults && q.verificationResults[0] })) };
  });
  add('GET', '/api/search', null, (ctx) => {
    const q = String(ctx.query.q || '').trim().toLowerCase().slice(0, 80);
    if (q.length < 2) return { results: [] };
    const res = [];
    for (const l of db.all('SELECT l.code,l.name,l.content_json,c.name chapter FROM lessons l JOIN chapters c ON c.id=l.chapter_id WHERE l.published=1')) {
      const c = P(l.content_json) || {}; const hay = [l.name, l.chapter, ...(c.formulas || []).map((f) => f.meaning), ...(c.terms || []).map((t) => t.t + ' ' + t.d), ...(c.theory || [])].join(' ').toLowerCase();
      if (hay.includes(q)) res.push({ kind: 'lesson', code: l.code, title: l.name, sub: l.chapter, hit: l.name.toLowerCase().includes(q) ? 2 : 1 });
      for (const f of (c.formulas || [])) if (f.meaning.toLowerCase().includes(q)) res.push({ kind: 'formula', code: l.code, title: f.meaning, tex: f.tex, sub: l.name, hit: 1 });
    }
    for (const p of db.all("SELECT p.code,p.name,l.code lcode FROM problem_types p JOIN topics t ON t.id=p.topic_id JOIN lessons l ON l.id=t.lesson_id WHERE lower(p.name) LIKE ?", '%' + q.replace(/[%_]/g, '') + '%')) res.push({ kind: 'type', code: p.lcode, title: p.name, sub: 'Dạng bài', problemType: p.code, hit: 1 });
    for (const g of CAS.guides) if ((g.title + ' ' + g.applicable).toLowerCase().includes(q)) res.push({ kind: 'casio', code: g.code, title: g.title, sub: 'Hướng dẫn Casio (chưa thử trên máy thật)', hit: 1 });
    res.sort((a, b) => b.hit - a.hit);
    return { results: res.slice(0, 30) };
  });

  // ---------- Luyện tập ----------
  add('GET', '/api/practice/next', 'user', (ctx) => PR.practiceNext(db, ctx.query));
  add('POST', '/api/practice/answer', 'user', (ctx) => PR.practiceAnswer(db, ctx.user.id, ctx.body));

  // ---------- Casio ----------
  add('GET', '/api/casio', null, (ctx) => ({ models: CAS.MODELS, guides: db.all('SELECT data_json FROM calculator_guides').map((r) => P(r.data_json)).filter((g) => !ctx.query.model || g.models[ctx.query.model]).map((g) => ({ ...g, models: ctx.query.model ? { [ctx.query.model]: g.models[ctx.query.model] } : g.models })), disclaimer: 'Máy tính chỉ hỗ trợ kiểm tra; không thay cho việc hiểu bài. Chưa có hướng dẫn nào được thử trên máy thật.' }));

  // ---------- Đề thi ----------
  add('GET', '/api/templates', null, () => ({ templates: db.all('SELECT code,name,year,purpose,config_json,note FROM exam_templates').map((t) => ({ ...t, config: P(t.config_json), config_json: undefined })) }));
  add('POST', '/api/exams/parse', 'user', async (ctx) => {
    const text = str(ctx.body.text, 'yêu cầu', 1000, 5);
    const lessons = db.all('SELECT code,name FROM lessons WHERE published=1'); const known = new Set(lessons.map((l) => l.code));
    let r = NL.parseRequest(text, known);
    const st = AIP.status(env);
    if (st.ready && limiter.hit('ai:' + ctx.user.id, AIP.config(env).perMinute, 60000)) {
      try {
        const a = await AIT.parseRequestWithAI(db, text, lessons, env);
        const cfg = E.normalizeConfig(db, { ...a.raw, levelMix: a.raw.levelMix });
        r = { config: cfg, notes: ['Cấu hình do AI phân tích — hãy kiểm tra lại trước khi tạo' + (a.mock ? ' (MOCK, không phải AI thật)' : '') + '.'], unmatched: r.unmatched, explainWrong: !!a.raw.explainWrong, method: a.mock ? 'mock' : 'ai' };
      } catch (e) { r.notes.unshift('AI không phân tích được (' + (e.message || 'lỗi') + '); dùng phân tích theo từ khóa.'); }
    } else r.notes.unshift(st.ready ? 'Phân tích theo từ khóa.' : 'AI chưa kết nối nên phân tích theo từ khóa; hãy kiểm tra kỹ cấu hình.');
    r.requireConfirm = true;
    return r;
  });
  add('POST', '/api/exams/preview', 'user', (ctx) => E.previewMatrix(db, ctx.body.config));
  add('POST', '/api/exams', 'user', (ctx) => {
    if (!limiter.hit('mk:' + ctx.user.id, 30, 3600000)) throw new HttpError(429, 'Bạn tạo đề quá nhiều, hãy thử lại sau.');
    const r = E.buildExam(db, ctx.user.id, ctx.body.config);
    return { id: r.id, matrix: r.matrix };
  });
  add('GET', '/api/exams', 'user', (ctx) => ({ exams: db.all('SELECT * FROM generated_exams WHERE user_id=? ORDER BY created_at DESC LIMIT 50', ctx.user.id).map((e) => ({ ...E.examSummary(db, e), attempts: db.all("SELECT id,status,score,max_score,submitted_at FROM exam_attempts WHERE exam_id=? ORDER BY id DESC LIMIT 3", e.id) })) }));
  add('GET', '/api/exams/:id', 'user', (ctx) => E.examSummary(db, E.ownExam(db, ctx.user.id, num(ctx.params.id, 'id'))));
  add('PATCH', '/api/exams/:id', 'user', (ctx) => { const e = E.ownExam(db, ctx.user.id, num(ctx.params.id, 'id')); db.run('UPDATE generated_exams SET name=? WHERE id=?', str(ctx.body.name, 'tên', 120), e.id); return { ok: true }; });
  add('DELETE', '/api/exams/:id', 'user', (ctx) => { const e = E.ownExam(db, ctx.user.id, num(ctx.params.id, 'id')); db.run('DELETE FROM generated_exams WHERE id=?', e.id); return { ok: true }; });
  add('POST', '/api/exams/:id/similar', 'user', (ctx) => {
    if (!limiter.hit('mk:' + ctx.user.id, 30, 3600000)) throw new HttpError(429, 'Bạn tạo đề quá nhiều, hãy thử lại sau.');
    const r = E.similarExam(db, ctx.user.id, num(ctx.params.id, 'id'), !!ctx.body.weak); return { id: r.id, matrix: r.matrix };
  });
  add('POST', '/api/exams/:id/attempts', 'user', (ctx) => E.startAttempt(db, ctx.user.id, num(ctx.params.id, 'id'), ctx.body.mode));

  add('GET', '/api/attempts/:id', 'user', (ctx) => E.attemptView(db, ctx.user.id, num(ctx.params.id, 'id')));
  add('PUT', '/api/attempts/:id/answer', 'user', (ctx) => E.saveAnswer(db, ctx.user.id, num(ctx.params.id, 'id'), ctx.body));
  add('POST', '/api/attempts/:id/submit', 'user', (ctx) => E.submitAttempt(db, ctx.user.id, num(ctx.params.id, 'id')));
  add('GET', '/api/attempts/:id/result', 'user', (ctx) => E.resultView(db, ctx.user.id, num(ctx.params.id, 'id')));
  add('POST', '/api/attempts/:id/self-grade', 'user', (ctx) => E.selfGrade(db, ctx.user.id, num(ctx.params.id, 'id'), num(ctx.body.questionId, 'questionId'), ctx.body.fraction));
  add('POST', '/api/attempts/:id/redo-wrong', 'user', (ctx) => E.redoWrong(db, ctx.user.id, num(ctx.params.id, 'id')));

  // ---------- Gia sư ----------
  add('GET', '/api/tutor/solution/:qid', 'user', (ctx) => {
    const qid = num(ctx.params.qid, 'qid');
    const allowed = ctx.user.role === 'admin' || db.get("SELECT 1 FROM exam_attempts a JOIN generated_exam_items i ON i.exam_id=a.exam_id WHERE a.user_id=? AND a.status<>'in_progress' AND i.question_id=?", ctx.user.id, qid) || db.get('SELECT 1 FROM practice_log WHERE user_id=? AND question_id=?', ctx.user.id, qid);
    if (!allowed) throw new HttpError(403, 'Bạn cần làm/nộp câu này trước khi xem lời giải.');
    const s = T.storedSolution(db, qid); if (!s) throw new HttpError(404, 'Không có lời giải'); return s;
  });
  add('POST', '/api/tutor/ask', 'user', async (ctx) => {
    const b = ctx.body;
    if (b.questionId) {
      const qid = num(b.questionId, 'questionId');
      const ok = ctx.user.role === 'admin' || db.get('SELECT 1 FROM practice_log WHERE user_id=? AND question_id=?', ctx.user.id, qid) || db.get("SELECT 1 FROM exam_attempts a JOIN generated_exam_items i ON i.exam_id=a.exam_id WHERE a.user_id=? AND i.question_id=? AND a.status<>'in_progress'", ctx.user.id, qid);
      if (!ok) throw new HttpError(403, 'Hãy nộp bài/làm câu này trước khi hỏi gia sư về lời giải.');
    }
    return T.ask(db, ctx.user, b, limiter, env);
  });
  add('GET', '/api/conversations', 'user', (ctx) => ({ conversations: db.all('SELECT id,title,created_at FROM ai_conversations WHERE user_id=? ORDER BY id DESC LIMIT 50', ctx.user.id) }));
  add('GET', '/api/conversations/:id', 'user', (ctx) => {
    const c = db.get('SELECT * FROM ai_conversations WHERE id=? AND user_id=?', num(ctx.params.id, 'id'), ctx.user.id); if (!c) throw new HttpError(404, 'Không tìm thấy');
    return { conversation: c, messages: db.all('SELECT role,content,meta_json,created_at FROM ai_messages WHERE conversation_id=? ORDER BY id', c.id).map((m) => ({ ...m, meta: P(m.meta_json), meta_json: undefined })) };
  });
  add('DELETE', '/api/conversations/:id', 'user', (ctx) => { db.run('DELETE FROM ai_conversations WHERE id=? AND user_id=?', num(ctx.params.id, 'id'), ctx.user.id); return { ok: true }; });

  // ---------- Tiến độ ----------
  add('GET', '/api/dashboard', 'user', (ctx) => PR.dashboard(db, ctx.user.id));
  add('POST', '/api/plan', 'user', (ctx) => PR.makePlan(db, ctx.user.id));
  add('GET', '/api/plan', 'user', (ctx) => { const r = db.get('SELECT plan_json FROM study_plans WHERE user_id=? ORDER BY id DESC LIMIT 1', ctx.user.id); return { plan: r ? P(r.plan_json) : null }; });

  // ---------- Báo lỗi ----------
  add('POST', '/api/reports', 'user', (ctx) => {
    if (!limiter.hit('rep:' + ctx.user.id, 20, 3600000)) throw new HttpError(429, 'Báo lỗi quá nhiều.');
    const kind = ['question', 'solution', 'casio', 'other'].includes(ctx.body.kind) ? ctx.body.kind : 'question';
    const qid = ctx.body.questionId ? num(ctx.body.questionId, 'questionId') : null;
    if (qid && !db.get('SELECT 1 FROM questions WHERE id=?', qid)) throw bad('Câu hỏi không tồn tại');
    db.run('INSERT INTO reports (user_id,question_id,kind,message,created_at) VALUES (?,?,?,?,?)', ctx.user.id, qid, kind, str(ctx.body.message, 'nội dung', 1000, 3), Date.now());
    if (qid) db.run("UPDATE questions SET moderation='flagged' WHERE id=? AND moderation='approved' AND (SELECT COUNT(*) FROM reports WHERE question_id=? AND status='open')>=3", qid, qid);
    return { ok: true };
  });

  // ---------- Quản trị ----------
  const cleanManual = (b, user) => {
    const type = b.type; if (!['mcq', 'tf', 'short', 'essay'].includes(type)) throw bad('Loại câu không hợp lệ');
    const lesson = bank.lessonByCode(db, String(b.lesson || '')); if (!lesson) throw bad('Bài học không tồn tại');
    const level = Number(b.level); if (![1, 2, 3, 4].includes(level)) throw bad('Mức độ 1–4');
    const v = V.validateAIQuestion({ ...b, type: type === 'essay' ? 'short' : type, answer: type === 'essay' ? '0' : b.answer, solution: b.solution || [{ title: 'Lời giải', md: String(b.solutionMd || '') }].filter((x) => x.md) });
    if (type !== 'essay' && !v.ok) throw bad(v.errors.join('; '));
    if (type === 'essay' && (!b.stem || String(b.stem).length < 10)) throw bad('Thiếu đề bài');
    return { lesson, level, type, q: v.question };
  };
  const insertQuestion = (origin, c, b, user, moderation) => {
    const h = bank.hash(c.q.stem + (c.q.options ? c.q.options.map((o) => o.text).join('|') : ''));
    if (db.get('SELECT 1 FROM questions WHERE origin=? AND stem_hash=? AND gen_key IS NULL', origin, h)) throw new HttpError(409, 'Câu hỏi trùng đã tồn tại');
    const chk = Array.isArray(b.checks) ? V.runChecks(b.checks) : { status: 'unverifiable', detail: 'Nhập thủ công, chưa kiểm chứng tự động.' };
    const topic = db.get('SELECT id FROM topics WHERE lesson_id=? LIMIT 1', c.lesson.id);
    return db.tx(() => {
      const r = db.run(`INSERT INTO questions (origin,lesson_id,topic_id,problem_type,level,type,stem,stem_hash,answer,answer_display,tolerance,correct_index,statements_json,final_md,source,license,moderation,verification_status,created_by,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, origin, c.lesson.id, topic ? topic.id : null, b.problemType || null, c.level, c.type, c.q.stem, h, c.type === 'essay' ? null : (c.q.answer || null), c.q.answerDisplay || null, c.q.tolerance || null, c.q.correct === undefined ? null : c.q.correct, c.q.statements ? JSON.stringify(c.q.statements) : null, c.q.finalMd, String(b.source || 'Nhập thủ công').slice(0, 200), String(b.license || 'Chưa xác định').slice(0, 200), moderation, chk.status === 'verified' ? 'verified' : (chk.status === 'failed' ? 'failed' : 'unverified'), user.id, Date.now());
      const id = Number(r.lastInsertRowid);
      if (c.q.options) c.q.options.forEach((o, i) => db.run('INSERT INTO answer_options (question_id,idx,text,is_correct) VALUES (?,?,?,?)', id, i, o.text, i === c.q.correct ? 1 : 0));
      db.run('INSERT INTO solutions (question_id,steps_json,kind) VALUES (?,?,?)', id, JSON.stringify(c.q.solutionSteps.length ? c.q.solutionSteps : [{ no: 1, title: 'Lời giải', md: '(chưa có)' }]), origin);
      db.run('INSERT INTO verification_results (question_id,method,status,detail,created_at) VALUES (?,?,?,?,?)', id, 'Nhập tay/phép thử số học', chk.status, chk.detail, Date.now());
      return id;
    });
  };
  add('GET', '/api/admin/bank', 'admin', (ctx) => bank.listBank(db, ctx.query));
  add('GET', '/api/admin/bank/:id', 'admin', (ctx) => { const q = bank.getQuestion(db, num(ctx.params.id, 'id'), { forStudent: false }); if (!q) throw new HttpError(404, 'Không tìm thấy'); return q; });
  add('POST', '/api/admin/bank', 'admin', (ctx) => ({ id: insertQuestion('manual', cleanManual(ctx.body, ctx.user), ctx.body, ctx.user, 'approved') }));
  add('POST', '/api/admin/bank/import', 'admin', (ctx) => {
    const arr = ctx.body.questions; if (!Array.isArray(arr) || !arr.length || arr.length > 200) throw bad('Cần mảng questions (1–200 câu)');
    const res = arr.map((b, i) => { try { return { index: i, id: insertQuestion('import', cleanManual(b, ctx.user), b, ctx.user, 'pending') }; } catch (e) { return { index: i, error: e.message }; } });
    return { results: res, note: 'Câu nhập vào ở trạng thái "chờ duyệt".' };
  });
  add('PATCH', '/api/admin/bank/:id', 'admin', (ctx) => {
    const id = num(ctx.params.id, 'id'); const q = db.get('SELECT * FROM questions WHERE id=?', id); if (!q) throw new HttpError(404, 'Không tìm thấy');
    const b = ctx.body;
    if (b.moderation !== undefined) { if (!['approved', 'pending', 'rejected', 'flagged'].includes(b.moderation)) throw bad('Trạng thái không hợp lệ'); if (b.moderation === 'approved' && q.verification_status === 'failed') throw bad('Không thể duyệt câu có kiểm chứng không đạt'); db.run('UPDATE questions SET moderation=? WHERE id=?', b.moderation, id); }
    if (b.stem !== undefined) { db.run('UPDATE questions SET stem=?, stem_hash=?, verification_status=? WHERE id=?', str(b.stem, 'stem', 3000, 10), bank.hash(b.stem), q.origin === 'generator' ? 'unverified' : q.verification_status, id); }
    if (b.level !== undefined && [1, 2, 3, 4].includes(Number(b.level))) db.run('UPDATE questions SET level=? WHERE id=?', Number(b.level), id);
    if (b.license !== undefined) db.run('UPDATE questions SET license=?, source=COALESCE(?,source) WHERE id=?', String(b.license).slice(0, 200), b.source ? String(b.source).slice(0, 200) : null, id);
    return { ok: true };
  });
  add('DELETE', '/api/admin/bank/:id', 'admin', (ctx) => {
    const id = num(ctx.params.id, 'id');
    if (db.get('SELECT 1 FROM generated_exam_items WHERE question_id=?', id)) { db.run("UPDATE questions SET moderation='rejected' WHERE id=?", id); return { ok: true, note: 'Câu đang được dùng trong đề nên chỉ chuyển sang "từ chối".' }; }
    db.run('DELETE FROM questions WHERE id=?', id); return { ok: true };
  });
  add('POST', '/api/admin/bank/:id/variant', 'admin', (ctx) => {
    const q = db.get('SELECT * FROM questions WHERE id=?', num(ctx.params.id, 'id')); if (!q) throw new HttpError(404, 'Không tìm thấy');
    if (q.origin !== 'generator') throw bad('Chỉ tạo biến thể cho câu do bộ sinh tạo (câu nhập tay/AI không có công thức sinh).');
    const id = bank.makeQuestion(db, { key: q.gen_key, type: q.type, level: q.level, seed: Math.floor(Math.random() * 2 ** 31) }, new Set([bank.hash(q.stem)]));
    if (!id) throw new HttpError(422, 'Không tạo được biến thể khác biệt'); return { id };
  });
  add('POST', '/api/admin/bank/ai-generate', 'admin', async (ctx) => {
    const st = AIP.status(env); if (!st.ready) throw new AIP.AIUnavailable('AI chưa được kết nối: ' + st.reason);
    if (!limiter.hit('aigen:' + ctx.user.id, 5, 60000)) throw new HttpError(429, 'Thao tác quá nhanh.');
    return AIT.generateQuestionsWithAI(db, ctx.user, { lessonCode: String(ctx.body.lesson || ''), level: Number(ctx.body.level) || 2, type: ['mcq', 'tf', 'short'].includes(ctx.body.type) ? ctx.body.type : 'mcq', n: ctx.body.n, extra: String(ctx.body.extra || '').slice(0, 800), realWorld: !!ctx.body.realWorld }, env);
  });
  add('GET', '/api/admin/reports', 'admin', () => ({ reports: db.all('SELECT r.*, u.email FROM reports r LEFT JOIN users u ON u.id=r.user_id ORDER BY (r.status=\'open\') DESC, r.id DESC LIMIT 100') }));
  add('PATCH', '/api/admin/reports/:id', 'admin', (ctx) => { if (!['open', 'resolved', 'dismissed'].includes(ctx.body.status)) throw bad('Trạng thái không hợp lệ'); db.run('UPDATE reports SET status=? WHERE id=?', ctx.body.status, num(ctx.params.id, 'id')); return { ok: true }; });
  add('GET', '/api/admin/errors', 'admin', () => ({ errors: db.all('SELECT * FROM error_logs ORDER BY id DESC LIMIT 100') }));
  add('GET', '/api/admin/overview', 'admin', () => ({
    users: db.get('SELECT COUNT(*) n FROM users').n, questions: db.all('SELECT origin, moderation, verification_status, COUNT(*) n FROM questions GROUP BY 1,2,3'),
    attempts: db.get('SELECT COUNT(*) n FROM exam_attempts').n, openReports: db.get("SELECT COUNT(*) n FROM reports WHERE status='open'").n, errors24h: db.get('SELECT COUNT(*) n FROM error_logs WHERE at>?', Date.now() - 86400000).n,
    ai: AIP.status(env), aiToday: db.get('SELECT COALESCE(SUM(calls),0) n FROM ai_usage WHERE day=?', new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10)).n,
  }));
  add('GET', '/api/admin/users', 'admin', () => ({ users: db.all('SELECT id,email,name,role,disabled,created_at FROM users ORDER BY id DESC LIMIT 200') }));
  add('PATCH', '/api/admin/users/:id', 'admin', (ctx) => {
    const id = num(ctx.params.id, 'id'); if (id === ctx.user.id) throw bad('Không thể tự sửa quyền của chính mình');
    if (ctx.body.role !== undefined && !['student', 'admin'].includes(ctx.body.role)) throw bad('Vai trò không hợp lệ');
    if (ctx.body.role !== undefined) db.run('UPDATE users SET role=? WHERE id=?', ctx.body.role, id);
    if (ctx.body.disabled !== undefined) { db.run('UPDATE users SET disabled=? WHERE id=?', ctx.body.disabled ? 1 : 0, id); if (ctx.body.disabled) db.run('DELETE FROM sessions WHERE user_id=?', id); }
    return { ok: true };
  });
  add('POST', '/api/admin/lessons', 'admin', (ctx) => {
    const b = ctx.body; const ch = db.get('SELECT id FROM chapters WHERE code=?', String(b.chapter || '')); if (!ch) throw bad('Chương không tồn tại');
    const code = str(b.code, 'mã', 80); if (!/^[a-z0-9-]+$/.test(code)) throw bad('Mã chỉ gồm a-z, 0-9, gạch ngang');
    if (db.get('SELECT 1 FROM lessons WHERE code=?', code)) throw new HttpError(409, 'Mã đã tồn tại');
    const content = { objectives: [].concat(b.objectives || []).map(String), theory: [].concat(b.theory || []).map(String), terms: b.terms || [], formulas: b.formulas || [], summary: [].concat(b.summary || []).map(String), mistakes: [].concat(b.mistakes || []).map(String) };
    const r = db.run('INSERT INTO lessons (chapter_id,code,name,position,content_json) VALUES (?,?,?,?,?)', ch.id, code, str(b.name, 'tên', 200), Number(b.position) || 99, JSON.stringify(content));
    for (const pc of [].concat(b.prereqs || [])) { const p = bank.lessonByCode(db, pc); if (p) db.run('INSERT OR IGNORE INTO lesson_prereqs (lesson_id,prereq_id) VALUES (?,?)', Number(r.lastInsertRowid), p.id); }
    return { ok: true, note: 'Bài mới chưa có bộ sinh câu hỏi; hãy thêm câu vào ngân hàng thủ công.' };
  });
  add('PATCH', '/api/admin/lessons/:code', 'admin', (ctx) => {
    const l = bank.lessonByCode(db, ctx.params.code); if (!l) throw new HttpError(404, 'Không tìm thấy');
    const cur = P(l.content_json) || {}; const b = ctx.body;
    for (const k of ['objectives', 'theory', 'terms', 'formulas', 'summary', 'mistakes']) if (b[k] !== undefined) cur[k] = b[k];
    db.run('UPDATE lessons SET name=?, content_json=?, published=? WHERE id=?', b.name !== undefined ? str(b.name, 'tên', 200) : l.name, JSON.stringify(cur), b.published === undefined ? l.published : (b.published ? 1 : 0), l.id);
    return { ok: true };
  });
  add('PUT', '/api/admin/templates/:code', 'admin', (ctx) => {
    const code = ctx.params.code; if (!/^[a-z0-9-]+$/.test(code)) throw bad('Mã không hợp lệ');
    const cfg = E.normalizeConfig(db, ctx.body.config);
    db.run('INSERT INTO exam_templates (code,name,year,purpose,config_json,note) VALUES (?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET name=excluded.name, year=excluded.year, purpose=excluded.purpose, config_json=excluded.config_json, note=excluded.note', code, str(ctx.body.name, 'tên', 200), ctx.body.year ? Number(ctx.body.year) : null, cfg.purpose, JSON.stringify(cfg), String(ctx.body.note || '').slice(0, 500));
    return { ok: true };
  });
  add('POST', '/api/admin/backup', 'admin', () => {
    if (db.file === ':memory:') throw bad('CSDL đang chạy trong bộ nhớ, không thể sao lưu.');
    const dir = path.join(path.dirname(db.file), 'backups'); fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
    db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
    return { ok: true, file: path.basename(f), note: 'Sao lưu nằm trong thư mục data/backups của máy chủ. Khôi phục: dừng máy chủ và chép đè file .db vào data/mathtutor.db.' };
  });

  // ---------- Trang in ----------
  const pages = new Map(); // trang HTML, không phải JSON
  pages.set('print', (ctx, id) => {
    const e = E.ownExam(db, ctx.user.id, num(id, 'id'));
    const submitted = db.get("SELECT 1 FROM exam_attempts WHERE exam_id=? AND user_id=? AND status<>'in_progress'", e.id, ctx.user.id);
    return printPage.render(db, e, !!(ctx.query.solutions === '1' && submitted));
  });

  // ---------- Xử lý yêu cầu ----------
  const securityHeaders = {
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  };
  const parseCookies = (h) => Object.fromEntries(String(h || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
  const readBody = (req, limit) => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, 'Dữ liệu gửi lên quá lớn')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { if (!chunks.length) return resolve({}); try { const j = JSON.parse(Buffer.concat(chunks).toString('utf8')); resolve(j && typeof j === 'object' && !Array.isArray(j) ? j : {}); } catch (_) { reject(new HttpError(400, 'JSON không hợp lệ')); } });
    req.on('error', reject);
  });
  const send = (res, status, body, headers = {}) => { const data = typeof body === 'string' ? body : JSON.stringify(body); res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...securityHeaders, ...headers }); res.end(data); };

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    const ip = req.socket.remoteAddress || '';
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies.mt_sid || null;
    const user = auth.userFromToken(db, token);
    const setCookies = [];
    const ctx = {
      ip, token, user, query: Object.fromEntries(url.searchParams), params: {}, body: {},
      setSession: (t) => setCookies.push(`mt_sid=${encodeURIComponent(t)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${14 * 86400}${secureCookie ? '; Secure' : ''}`),
      clearSession: () => setCookies.push('mt_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'),
    };
    try {
      if (url.pathname.startsWith('/print/') && req.method === 'GET') {
        if (!user) { res.writeHead(302, { Location: '/#/login' }); return res.end(); }
        const m = /^\/print\/exam\/(\d+)$/.exec(url.pathname); if (!m) throw new HttpError(404, 'Không tìm thấy');
        const html = pages.get('print')(ctx, m[1]);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...securityHeaders }); return res.end(html);
      }
      if (url.pathname.startsWith('/api/')) {
        const route = routes.find((r) => r.method === req.method && r.re.test(url.pathname));
        if (!route) throw new HttpError(404, 'Không tìm thấy');
        if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'fetch') throw new HttpError(403, 'Yêu cầu không hợp lệ');
        if (route.access && !user) throw new HttpError(401, 'Bạn cần đăng nhập', 'AUTH');
        if (route.access === 'admin' && user.role !== 'admin') throw new HttpError(403, 'Không đủ quyền');
        if (!limiter.hit('api:' + ip, 600, 60000)) throw new HttpError(429, 'Quá nhiều yêu cầu');
        const m = route.re.exec(url.pathname); route.keys.forEach((k, i) => { ctx.params[k] = decodeURIComponent(m[i + 1]); });
        if (req.method !== 'GET' && req.method !== 'DELETE') ctx.body = await readBody(req, url.pathname === '/api/tutor/ask' ? 8 * 1024 * 1024 : 400 * 1024);
        const out = await route.handler(ctx);
        return send(res, 200, out === undefined ? { ok: true } : out, setCookies.length ? { 'Set-Cookie': setCookies } : {});
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Phương thức không được hỗ trợ');
      let rel = decodeURIComponent(url.pathname);
      if (rel === '/') rel = '/index.html';
      const file = path.normalize(path.join(PUBLIC, rel));
      if (!file.startsWith(PUBLIC + path.sep)) throw new HttpError(404, 'Không tìm thấy');
      let st; try { st = fs.statSync(file); } catch (_) { st = null; }
      if (!st || !st.isFile()) {
        if (path.extname(rel)) throw new HttpError(404, 'Không tìm thấy');
        const idx = fs.readFileSync(path.join(PUBLIC, 'index.html'));
        res.writeHead(200, { 'Content-Type': MIME['.html'], ...securityHeaders }); return res.end(idx);
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': rel.startsWith('/vendor/') ? 'public, max-age=86400' : 'no-cache', ...securityHeaders });
      return fs.createReadStream(file).pipe(res);
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) logErr(req.method + ' ' + url.pathname, e);
      const msg = status >= 500 && !(e instanceof AIP.AIUnavailable) ? 'Lỗi máy chủ. Vui lòng thử lại sau.' : e.message;
      if (url.pathname.startsWith('/api/')) return send(res, status, { error: msg, code: e.code || undefined }, setCookies.length ? { 'Set-Cookie': setCookies } : {});
      res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', ...securityHeaders }); return res.end(msg);
    }
  }
  /**
   * Gọi API trực tiếp, không qua HTTP (dùng cho bản tĩnh chạy trong trình duyệt – GitHub Pages).
   * @returns {Promise<{status:number, json:any}>}
   */
  async function dispatch({ method = 'GET', pathname, query = {}, body = {}, user = null, ip = 'local' }) {
    const ctx = { ip, token: null, user, query, params: {}, body, setSession() {}, clearSession() {} };
    try {
      const route = routes.find((r) => r.method === method && r.re.test(pathname));
      if (!route) throw new HttpError(404, 'Không tìm thấy');
      if (route.access && !user) throw new HttpError(401, 'Bạn cần đăng nhập', 'AUTH');
      if (route.access === 'admin' && user.role !== 'admin') throw new HttpError(403, 'Không đủ quyền');
      const m = route.re.exec(pathname); route.keys.forEach((k, i) => { ctx.params[k] = decodeURIComponent(m[i + 1]); });
      const out = await route.handler(ctx);
      return { status: 200, json: out === undefined ? { ok: true } : out };
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) logErr(method + ' ' + pathname, e);
      const msg = status >= 500 && !(e instanceof AIP.AIUnavailable) ? 'Lỗi: ' + (e && e.message || 'không rõ') : e.message;
      return { status, json: { error: msg, code: e.code || undefined } };
    }
  }
  /** Trang HTML để in (bản tĩnh). */
  function printHtml(user, id, query = {}) { return pages.get('print')({ user, query }, id); }

  const server = http.createServer((req, res) => { handle(req, res).catch((e) => { logErr('fatal', e); try { send(res, 500, { error: 'Lỗi máy chủ' }); } catch (_) { /* đã đóng */ } }); });
  server.requestTimeout = 60000;
  return { server, limiter, dispatch, printHtml };
}
module.exports = { createApp };

}, {"node:http":"src/static/stub.js","node:fs":"src/static/stub.js","node:path":"src/static/stub.js","node:crypto":"src/static/crypto.js","./lib/auth":"src/static/auth.js","./lib/mailer":"src/lib/mailer.js","./services/bank":"src/services/bank.js","./services/exam":"src/services/exam.js","./services/nl":"src/services/nl.js","./services/progress":"src/services/progress.js","./ai/tutor":"src/ai/tutor.js","./ai/provider":"src/ai/provider.js","./ai/tasks":"src/ai/tasks.js","./ai/verify":"src/ai/verify.js","./data/casio":"src/data/casio.js","./generators":"src/generators/index.js","./services/print":"src/services/print.js"}],
"src/static/stub.js": [function (module, exports, require, __dirname, __filename) {
module.exports = { createServer: () => ({ listen() {}, close() {} }), existsSync: () => false, readFileSync: () => '', statSync: () => null, mkdirSync() {}, join: (...a) => a.join('/'), normalize: (p) => p, extname: () => '', basename: (p) => p, dirname: () => '', sep: '/', createReadStream: () => null };

}, {}],
"src/static/crypto.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Thay thế node:crypto trong trình duyệt: chỉ cần createHash('sha1'|'sha256') đồng bộ và randomBytes. */
function rotl(n, b) { return (n << b) | (n >>> (32 - b)); }
function utf8(str) { return new TextEncoder().encode(str); }
function hex(words) { return words.map((w) => (w >>> 0).toString(16).padStart(8, '0')).join(''); }
function sha1(bytes) {
  const l = bytes.length; const padLen = ((l + 8) >> 6 << 6) + 64; const buf = new Uint8Array(padLen); buf.set(bytes); buf[l] = 0x80;
  const dv = new DataView(buf.buffer); dv.setUint32(padLen - 4, (l * 8) >>> 0); dv.setUint32(padLen - 8, Math.floor(l / 0x20000000));
  let h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0; const w = new Array(80);
  for (let o = 0; o < padLen; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 80; i++) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i++) {
      let f, k;
      if (i < 20) { f = (b & c) | (~b & d); k = 0x5A827999; } else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; } else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; } else { f = b ^ c ^ d; k = 0xCA62C1D6; }
      const t = (rotl(a, 5) + f + e + k + w[i]) >>> 0; e = d; d = c; c = rotl(b, 30) >>> 0; b = a; a = t;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }
  return hex([h0, h1, h2, h3, h4]);
}
function createHash(alg) {
  if (alg !== 'sha1') throw new Error('Bản tĩnh chỉ hỗ trợ sha1');
  let data = '';
  return { update(s) { data += s; return this; }, digest() { return sha1(utf8(data)); } };
}
function randomBytes(n) { const a = new Uint8Array(n); (globalThis.crypto || {}).getRandomValues ? globalThis.crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.random() * 256; }); return a; }
module.exports = { createHash, randomBytes, _sha1: sha1 };

}, {}],
"src/static/auth.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Thay thế src/lib/auth.js trong bản tĩnh (GitHub Pages): một người dùng cục bộ, không có mật khẩu/phiên thật. */
const real = {
  validPassword(p) { return typeof p === 'string' && p.length >= 8 && p.length <= 200 && /[A-Za-z]/.test(p) && /\d/.test(p); },
  validEmail(e) { return typeof e === 'string' && e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e); },
};
class RateLimiter {
  constructor() { this.m = new Map(); }
  hit(key, limit, windowMs) {
    const t = Date.now(); const a = (this.m.get(key) || []).filter((x) => t - x < windowMs);
    if (a.length >= limit) { this.m.set(key, a); return false; }
    a.push(t); this.m.set(key, a); return true;
  }
}
module.exports = {
  hashPassword: () => 'static', verifyPassword: () => true,
  createSession: () => 'static', destroySession: () => {},
  userFromToken: (db) => db.get('SELECT id,email,name,role,grade,calculator_model,save_ai_history,disabled FROM users ORDER BY id LIMIT 1') || null,
  createResetToken: () => 'static', consumeResetToken: () => null,
  RateLimiter, validPassword: real.validPassword, validEmail: real.validEmail, sha: (t) => String(t),
};

}, {}],
"src/lib/mailer.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/**
 * Gửi email qua HTTP (không cần thư viện). Cấu hình bằng biến môi trường:
 *   MAIL_PROVIDER = none | resend | webhook
 *   MAIL_FROM     = "MathTutor <no-reply@ten-mien-cua-ban>"   (domain đã xác minh ở nhà cung cấp)
 *   MAIL_API_KEY  = khóa API (resend)
 *   MAIL_WEBHOOK_URL = URL nhận POST JSON {from,to,subject,text} (webhook; dùng được với Brevo/n8n/Zapier/Make...)
 *   MAIL_WEBHOOK_TOKEN = (tùy chọn) gửi kèm header Authorization: Bearer ...
 *   PUBLIC_URL    = địa chỉ công khai của site, ví dụ https://toan.example.com (để tạo liên kết trong email)
 * Chưa thử với dịch vụ thật; đã thử bằng máy chủ giả trong test.
 */
function config(env = process.env) {
  const provider = (env.MAIL_PROVIDER || 'none').toLowerCase();
  const ready = (provider === 'resend' && !!env.MAIL_API_KEY && !!env.MAIL_FROM) || (provider === 'webhook' && !!env.MAIL_WEBHOOK_URL);
  return { provider, ready, from: env.MAIL_FROM || '', publicUrl: (env.PUBLIC_URL || '').replace(/\/+$/, '') };
}

async function send({ to, subject, text }, env = process.env) {
  const c = config(env);
  if (!c.ready) return { sent: false, reason: 'Chưa cấu hình MAIL_PROVIDER.' };
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 15000);
  try {
    let r;
    if (c.provider === 'resend') {
      r = await fetch('https://api.resend.com/emails', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.MAIL_API_KEY }, body: JSON.stringify({ from: c.from, to: [to], subject, text }) });
    } else {
      const headers = { 'content-type': 'application/json' };
      if (env.MAIL_WEBHOOK_TOKEN) headers.authorization = 'Bearer ' + env.MAIL_WEBHOOK_TOKEN;
      r = await fetch(env.MAIL_WEBHOOK_URL, { method: 'POST', signal: ac.signal, headers, body: JSON.stringify({ from: c.from, to, subject, text }) });
    }
    if (!r.ok) { console.error(`[mail] HTTP ${r.status}: ${(await r.text()).slice(0, 300).replace(/\s+/g, ' ')}`); return { sent: false, reason: 'HTTP ' + r.status }; }
    return { sent: true };
  } catch (e) { console.error('[mail] lỗi:', e && e.message); return { sent: false, reason: 'Không gửi được email.' }; } finally { clearTimeout(t); }
}
module.exports = { send, config };

}, {}],
"src/services/bank.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Ngân hàng câu hỏi: lưu/đọc câu hỏi, lời giải, kết quả kiểm chứng. */
const crypto = require('node:crypto');
const G = require('../generators');

const now = () => Date.now();
const hash = (s) => crypto.createHash('sha1').update(String(s).replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 16);
const J = (v) => (v === undefined || v === null ? null : JSON.stringify(v));
const P = (s) => { try { return s ? JSON.parse(s) : null; } catch (_) { return null; } };

function lessonByCode(db, code) { return db.get('SELECT * FROM lessons WHERE code = ?', code); }

/** Lưu một câu hỏi chuẩn hóa (từ generate()) vào ngân hàng. Trả về id (tái sử dụng nếu đã có). */
function storeGenerated(db, q) {
  const key = q.options ? q.stem + '|' + q.options.map((o) => o.text).join('|') : q.stem;
  const h = hash(key);
  const found = db.get('SELECT id FROM questions WHERE origin=? AND gen_key=? AND type=? AND level=? AND stem_hash=?', 'generator', q.key, q.type, q.level, h);
  if (found) return found.id;
  const lesson = lessonByCode(db, q.lesson);
  const topic = lesson ? db.get('SELECT t.id FROM topics t JOIN problem_types p ON p.topic_id=t.id WHERE t.lesson_id=? AND p.code=?', lesson.id, q.problemType) : null;
  return db.tx(() => {
    const r = db.run(
      `INSERT INTO questions (origin,gen_key,seed,lesson_id,topic_id,problem_type,level,type,stem,stem_hash,figure_json,answer,answer_display,tolerance,correct_index,statements_json,hints_json,final_md,source,license,moderation,verification_status,created_at)
       VALUES ('generator',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'approved','verified',?)`,
      q.key, q.seed, lesson ? lesson.id : null, topic ? topic.id : null, q.problemType, q.level, q.type, q.stem, h,
      J(q.figure), q.answer, q.answerDisplay, q.tolerance, q.correct, J(q.statements), J(q.hints), q.finalMd,
      'Bộ sinh tham số hóa của hệ thống', 'Nội dung do hệ thống tạo', now());
    const id = Number(r.lastInsertRowid);
    if (q.options) q.options.forEach((o, i) => db.run('INSERT INTO answer_options (question_id,idx,text,is_correct) VALUES (?,?,?,?)', id, i, o.text, i === q.correct ? 1 : 0));
    db.run('INSERT INTO solutions (question_id,steps_json,kind) VALUES (?,?,?)', id, JSON.stringify(q.solution), 'generator');
    db.run('INSERT INTO verification_results (question_id,method,status,detail,created_at) VALUES (?,?,?,?,?)', id, q.verification.method, 'verified', q.verification.detail || '', now());
    return id;
  });
}

/** Đọc câu hỏi. opts.forStudent: ẩn đáp án/lời giải. */
function getQuestion(db, id, { forStudent = false, withSolution = true } = {}) {
  const r = db.get('SELECT q.*, l.code AS lesson_code, l.name AS lesson_name FROM questions q LEFT JOIN lessons l ON l.id=q.lesson_id WHERE q.id=?', id);
  if (!r) return null;
  const options = db.all('SELECT idx,text,is_correct FROM answer_options WHERE question_id=? ORDER BY idx', id);
  const out = {
    id: r.id, origin: r.origin, lesson: r.lesson_code, lessonName: r.lesson_name, problemType: r.problem_type,
    level: r.level, type: r.type, stem: r.stem, figure: P(r.figure_json),
    options: options.length ? options.map((o) => ({ text: o.text })) : null,
    statements: (P(r.statements_json) || null) && P(r.statements_json).map((s) => ({ text: s.text })),
    moderation: r.moderation, verification: { status: r.verification_status },
    hints: P(r.hints_json) || [],
  };
  if (!forStudent) {
    out.correct = r.correct_index; out.answer = r.answer; out.answerDisplay = r.answer_display; out.tolerance = r.tolerance;
    out.statementsFull = P(r.statements_json);
    out.finalMd = r.final_md;
    const sol = db.get('SELECT steps_json FROM solutions WHERE question_id=?', id);
    if (withSolution && sol) out.solution = P(sol.steps_json);
    out.verificationResults = db.all('SELECT method,status,detail,created_at FROM verification_results WHERE question_id=? ORDER BY id DESC LIMIT 5', id);
    out.source = r.source; out.license = r.license; out.genKey = r.gen_key;
  }
  return out;
}

/** Đáp án + lời giải để hiển thị SAU khi nộp bài / xem lời giải. */
function getReveal(db, id) {
  const q = getQuestion(db, id, { forStudent: false });
  if (!q) return null;
  return {
    id: q.id, correct: q.correct, answer: q.answer, answerDisplay: q.answerDisplay,
    statements: q.statementsFull, finalMd: q.finalMd, solution: q.solution || null,
    verification: q.verificationResults && q.verificationResults[0] ? q.verificationResults[0] : null,
  };
}

/** Sinh mới & lưu vào ngân hàng; bỏ qua stem trùng với `usedHashes`. */
function makeQuestion(db, { key, type, level, seed }, usedStems) {
  for (let i = 0; i < 40; i++) {
    const q = G.generate({ key, type, level, seed: (seed + i * 7919) >>> 0 });
    const sig = hash(q.stem + (q.options ? q.options.map((o) => o.text).join('|') : ''));
    if (usedStems && usedStems.has(sig)) continue;
    const id = storeGenerated(db, q);
    if (usedStems) usedStems.add(sig);
    return id;
  }
  return null;
}

function listBank(db, f = {}) {
  const w = ['1=1']; const p = [];
  if (f.lesson) { w.push('l.code = ?'); p.push(f.lesson); }
  if (f.grade) { w.push('g.number = ?'); p.push(Number(f.grade)); }
  if (f.level) { w.push('q.level = ?'); p.push(Number(f.level)); }
  if (f.type) { w.push('q.type = ?'); p.push(f.type); }
  if (f.problemType) { w.push('q.problem_type = ?'); p.push(f.problemType); }
  if (f.moderation) { w.push('q.moderation = ?'); p.push(f.moderation); }
  if (f.origin) { w.push('q.origin = ?'); p.push(f.origin); }
  if (f.q) { w.push('q.stem LIKE ?'); p.push('%' + String(f.q).replace(/[%_]/g, '') + '%'); }
  const lim = Math.min(Number(f.limit) || 30, 100); const off = Math.max(Number(f.offset) || 0, 0);
  const base = `FROM questions q LEFT JOIN lessons l ON l.id=q.lesson_id LEFT JOIN chapters c ON c.id=l.chapter_id LEFT JOIN semesters s ON s.id=c.semester_id LEFT JOIN grades g ON g.id=s.grade_id WHERE ${w.join(' AND ')}`;
  const total = db.get(`SELECT COUNT(*) n ${base}`, ...p).n;
  const rows = db.all(`SELECT q.id,q.origin,q.type,q.level,q.problem_type,q.moderation,q.verification_status,q.stem,l.code lesson ${base} ORDER BY q.id DESC LIMIT ? OFFSET ?`, ...p, lim, off);
  return { total, rows };
}

module.exports = { hash, storeGenerated, getQuestion, getReveal, makeQuestion, listBank, lessonByCode, P, J };

}, {"node:crypto":"src/static/crypto.js","../generators":"src/generators/index.js"}],
"src/generators/index.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/**
 * Đăng ký các bộ sinh câu hỏi và hàm generate() chuẩn hóa đầu ra.
 * Mỗi câu sinh ra đều mang theo kết quả kiểm chứng (verification) do chính bộ sinh tính độc lập.
 */
const core = require('../math/core');
const K = require('./kit');

const GENERATORS = [...require('./g09'), ...require('./g10'), ...require('./g11'), ...require('./g12')];
const BY_KEY = new Map(GENERATORS.map((g) => [g.key, g]));

function listGenerators() {
  return GENERATORS.map((g) => ({
    key: g.key,
    grade: g.grade,
    lesson: g.lesson,
    problemType: g.problemType,
    title: g.title,
    types: g.types,
    levels: g.levels,
  }));
}

function supports(g, type, level) {
  if (!g.types.includes(type)) return false;
  if (!g.levels.includes(level)) return false;
  if (g.combos && g.combos[level] && !g.combos[level].includes(type)) return false;
  return true;
}

function validateRaw(raw, type) {
  if (!raw || typeof raw.stem !== 'string' || !raw.stem.trim()) throw new Error('Thiếu đề bài');
  if (type === 'mcq') {
    if (!Array.isArray(raw.options) || raw.options.length !== 4) throw new Error('Cần đúng 4 phương án');
    const texts = new Set(raw.options.map((o) => o.text));
    if (texts.size !== 4) throw new Error('Phương án trùng nhau');
    if (!Number.isInteger(raw.correct) || raw.correct < 0 || raw.correct > 3) throw new Error('Đáp án đúng nằm ngoài các phương án');
  } else if (type === 'short') {
    if (typeof raw.answer !== 'string' || raw.answer === '' || raw.answer === 'NaN' || raw.answer === 'Infinity' || raw.answer === '-Infinity') {
      throw new Error('Đáp án trả lời ngắn không hợp lệ');
    }
  } else if (type === 'tf') {
    if (!Array.isArray(raw.statements) || raw.statements.length !== 4) throw new Error('Cần 4 mệnh đề');
  }
  if (!raw.parts) throw new Error('Thiếu lời giải');
}

/**
 * Hình minh họa cho câu hình học tọa độ (Oxy/Oxyz): đọc các điểm/vectơ có SỐ trong đề bài và vẽ lại.
 * Chỉ vẽ những gì đề đã cho (điểm, vectơ cho sẵn, đoạn/tam giác được nhắc tới) nên không làm lộ đáp án.
 */
const GEO_LESSONS = new Set(['g10-toa-do-mat-phang', 'g12-toa-do-khong-gian', 'g12-phuong-trinh-mat-phang-duong-thang']);
function autoGeoFigure(lesson, stem) {
  if (!GEO_LESSONS.has(lesson) || typeof stem !== 'string') return null;
  const num = (v) => (v === undefined ? undefined : Number(v));
  const pts = [];
  const seen = new Set();
  const reP = /(?:^|[^A-Za-z\\])([A-Z])\((-?\d+);\\ (-?\d+)(?:;\\ (-?\d+))?\)/g;
  let m;
  while ((m = reP.exec(stem))) {
    if (seen.has(m[1])) continue;
    seen.add(m[1]);
    pts.push({ n: m[1], x: num(m[2]), y: num(m[3]), z: num(m[4]) });
  }
  const is3 = pts.length ? pts[0].z !== undefined : /Oxyz/.test(stem);
  const vecs = [];
  const reV = /\\vec\s?\{?([a-z])\}?=\((-?\d+);\\ (-?\d+)(?:;\\ (-?\d+))?\)/g;
  while ((m = reV.exec(stem))) {
    const d = [num(m[2]), num(m[3])];
    if (m[4] !== undefined) d.push(num(m[4]));
    vecs.push({ label: m[1], d });
  }
  // đề có vectơ chứa ẩn (vd. a=(-8; m)) → không vẽ nửa vời
  if ((stem.match(/\\vec\s?\{?[a-z]\}?=\(/g) || []).length !== vecs.length) return null;
  const good = pts.filter((p) => (p.z !== undefined) === is3);
  if (!good.length && !vecs.length) return null;
  const all = good.flatMap((p) => (is3 ? [p.x, p.y, p.z] : [p.x, p.y])).concat(vecs.flatMap((v) => v.d));
  if (all.some((v) => !Number.isFinite(v) || Math.abs(v) > 20)) return null;
  if (vecs.some((v) => v.d.length !== (is3 ? 3 : 2))) return null;
  const P = good.slice(0, 4);
  const byName = (n) => P.findIndex((p) => p.n === n);
  const origin = is3 ? [0, 0, 0] : [0, 0];
  const out = { kind: is3 ? 'geo3d' : 'geo2d', points: P, vectors: [], segs: [] };
  const ar = /\\overrightarrow\{([A-Z])([A-Z])\}/.exec(stem);
  if (ar && byName(ar[1]) >= 0 && byName(ar[2]) >= 0) {
    const a = P[byName(ar[1])], b = P[byName(ar[2])];
    out.vectors.push({ label: ar[1] + ar[2], from: is3 ? [a.x, a.y, a.z] : [a.x, a.y], to: is3 ? [b.x, b.y, b.z] : [b.x, b.y] });
  } else if (P.length === 3 && /tam giác|\(ABC\)|ba điểm/.test(stem)) {
    if (is3) out.poly = [0, 1, 2]; else out.segs.push([0, 1], [1, 2], [2, 0]);
  } else if (P.length === 2 && /đoạn thẳng|trung điểm/.test(stem)) {
    out.segs.push([0, 1]);
  }
  vecs.slice(0, 2).forEach((v) => {
    const from = v.label === 'n' && P.length ? (is3 ? [P[0].x, P[0].y, P[0].z] : [P[0].x, P[0].y]) : origin;
    out.vectors.push({ label: v.label, from, to: from.map((c, i) => c + v.d[i]) });
  });
  if (!out.vectors.length && !out.segs.length && !out.poly && P.length < 1) return null;
  return out;
}

/**
 * Sinh một câu hỏi. Thử lại với seed khác nếu bộ sinh báo "retry" hoặc kiểm chứng không đạt.
 * @returns câu hỏi chuẩn hóa hoặc ném lỗi nếu không sinh được.
 */
function generate({ key, type = 'mcq', level = 2, seed = 1, maxAttempts = 80 }) {
  const g = BY_KEY.get(key);
  if (!g) throw new Error(`Không có bộ sinh: ${key}`);
  if (!supports(g, type, level)) throw new Error(`Bộ sinh ${key} không hỗ trợ ${type} mức ${level}`);
  let lastErr = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const rng = core.makeRng((Math.imul(seed >>> 0, 2654435761) + attempt * 97 + 13) >>> 0);
    try {
      const raw = g.gen(rng, type, level);
      validateRaw(raw, type);
      const ver = raw.ver || K.failv('không có', 'bộ sinh không cung cấp kiểm chứng');
      if (!ver.passed) {
        lastErr = new Error(`Kiểm chứng không đạt (${ver.method}): ${ver.detail}`);
        lastErr.verifyFail = true;
        continue;
      }
      const solution = K.buildSolution(raw.parts, ver);
      return {
        key: g.key,
        grade: g.grade,
        lesson: g.lesson,
        problemType: g.problemType,
        type,
        level: raw.level || level,
        seed,
        attempt,
        stem: raw.stem,
        options: raw.options || null,
        correct: raw.correct === undefined ? null : raw.correct,
        answer: raw.answer === undefined ? null : raw.answer,
        answerDisplay: raw.answerDisplay === undefined ? null : raw.answerDisplay,
        tolerance: raw.tolerance === undefined ? null : raw.tolerance,
        statements: raw.statements || null,
        finalMd: raw.finalMd || '',
        hints: raw.hints || [],
        figure: raw.figure || autoGeoFigure(g.lesson, raw.stem),
        solution,
        verification: {
          status: 'verified',
          method: ver.method,
          detail: ver.detail || '',
        },
      };
    } catch (e) {
      lastErr = e;
      if (e && e.retry) continue;
      // lỗi lập trình trong bộ sinh: ghi lại và thử seed khác
      continue;
    }
  }
  const err = new Error(`Không sinh được câu hỏi cho ${key} (${type}, mức ${level}): ${lastErr ? lastErr.message : 'không rõ'}`);
  err.cause = lastErr;
  throw err;
}

module.exports = { GENERATORS, listGenerators, generate, supports, BY_KEY };

}, {"../math/core":"src/math/core.js","./kit":"src/generators/kit.js","./g09":"src/generators/g09.js","./g10":"src/generators/g10.js","./g11":"src/generators/g11.js","./g12":"src/generators/g12.js"}],
"src/math/core.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/**
 * Lõi toán học dùng chung cho bộ sinh câu hỏi:
 *  - RNG có seed (tái lập được đề)
 *  - Phân số chính xác (Frac)
 *  - Đa thức hệ số hữu tỉ (Poly)
 *  - Định dạng LaTeX / văn bản tiếng Việt
 * Chỉ dùng số nguyên an toàn của JavaScript; các bộ sinh giữ giá trị nhỏ nên không tràn.
 */

// ---------- RNG ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRng(seed) {
  const next = mulberry32(seed);
  const rng = {
    seed,
    float: () => next(),
    int(a, b) {
      return a + Math.floor(next() * (b - a + 1));
    },
    nonzero(a, b) {
      let v = 0;
      let guard = 0;
      while (v === 0 && guard++ < 1000) v = rng.int(a, b);
      return v === 0 ? 1 : v;
    },
    bool(p = 0.5) {
      return next() < p;
    },
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    shuffle(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
    sample(arr, k) {
      return rng.shuffle(arr).slice(0, k);
    },
    sign() {
      return next() < 0.5 ? -1 : 1;
    },
  };
  return rng;
}

// ---------- Số học nguyên ----------
function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}
function lcm(a, b) {
  return Math.abs(a * b) / (gcd(a, b) || 1);
}
function fact(n) {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}
function perm(n, k) {
  let r = 1;
  for (let i = 0; i < k; i++) r *= n - i;
  return r;
}
function comb(n, k) {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

// ---------- Phân số ----------
class Frac {
  constructor(n, d = 1) {
    if (!Number.isInteger(n) || !Number.isInteger(d)) throw new Error('Frac cần số nguyên');
    if (d === 0) throw new Error('Chia cho 0');
    if (d < 0) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d) || 1;
    this.n = n / g;
    this.d = d / g;
  }
  add(o) {
    o = F(o);
    return new Frac(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(o) {
    o = F(o);
    return new Frac(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(o) {
    o = F(o);
    return new Frac(this.n * o.n, this.d * o.d);
  }
  div(o) {
    o = F(o);
    return new Frac(this.n * o.d, this.d * o.n);
  }
  neg() {
    return new Frac(-this.n, this.d);
  }
  abs() {
    return new Frac(Math.abs(this.n), this.d);
  }
  inv() {
    return new Frac(this.d, this.n);
  }
  pow(k) {
    let r = new Frac(1);
    for (let i = 0; i < k; i++) r = r.mul(this);
    return r;
  }
  eq(o) {
    o = F(o);
    return this.n === o.n && this.d === o.d;
  }
  cmp(o) {
    o = F(o);
    const v = this.n * o.d - o.n * this.d;
    return v < 0 ? -1 : v > 0 ? 1 : 0;
  }
  lt(o) {
    return this.cmp(o) < 0;
  }
  gt(o) {
    return this.cmp(o) > 0;
  }
  sign() {
    return Math.sign(this.n);
  }
  isZero() {
    return this.n === 0;
  }
  isInt() {
    return this.d === 1;
  }
  num() {
    return this.n / this.d;
  }
  /** LaTeX: 3, -3, \frac{1}{2}, -\frac{1}{2} */
  tex() {
    if (this.d === 1) return String(this.n);
    return (this.n < 0 ? '-' : '') + `\\frac{${Math.abs(this.n)}}{${this.d}}`;
  }
  /** Văn bản thuần: 3, -3, 1/2 */
  plain() {
    return this.d === 1 ? String(this.n) : `${this.n}/${this.d}`;
  }
  /** Chuỗi biểu thức cho bộ đánh giá: (1/2) */
  expr() {
    return this.d === 1 ? (this.n < 0 ? `(${this.n})` : String(this.n)) : `(${this.n}/${this.d})`;
  }
}
function F(n, d = 1) {
  return n instanceof Frac ? n : new Frac(n, d);
}

// ---------- Định dạng số ----------
/** Số thập phân kiểu Việt Nam trong LaTeX: 2{,}5 */
function decTex(x, maxDigits = 6) {
  const s = trimNum(x, maxDigits).replace('.', '{,}');
  return s;
}
/** Số thập phân kiểu Việt Nam trong văn bản: 2,5 */
function decText(x, maxDigits = 6) {
  return trimNum(x, maxDigits).replace('.', ',');
}
function trimNum(x, maxDigits = 6) {
  if (Number.isInteger(x)) return String(x);
  let s = Number(x.toFixed(maxDigits)).toString();
  if (s === '-0') s = '0';
  return s;
}
/** Chuỗi chuẩn (dấu chấm) để lưu đáp án */
function canonNum(x, maxDigits = 6) {
  return trimNum(x, maxDigits);
}

// ---------- Đa thức ----------
class Poly {
  /** c: mảng hệ số tăng dần (số nguyên hoặc Frac) */
  constructor(c) {
    this.c = c.map((v) => F(v));
    while (this.c.length > 1 && this.c[this.c.length - 1].isZero()) this.c.pop();
    if (this.c.length === 0) this.c = [new Frac(0)];
  }
  static fromDesc(arr) {
    return new Poly(arr.slice().reverse());
  }
  static fromRoots(roots, lead = 1) {
    let p = new Poly([lead]);
    for (const r of roots) p = p.mul(new Poly([F(r).neg(), 1]));
    return p;
  }
  deg() {
    return this.c.length - 1;
  }
  coef(k) {
    return this.c[k] || new Frac(0);
  }
  add(o) {
    const n = Math.max(this.c.length, o.c.length);
    const r = [];
    for (let i = 0; i < n; i++) r.push(this.coef(i).add(o.coef(i)));
    return new Poly(r);
  }
  sub(o) {
    return this.add(o.scale(-1));
  }
  scale(k) {
    return new Poly(this.c.map((v) => v.mul(k)));
  }
  mul(o) {
    const r = new Array(this.c.length + o.c.length - 1).fill(0).map(() => new Frac(0));
    this.c.forEach((a, i) => o.c.forEach((b, j) => (r[i + j] = r[i + j].add(a.mul(b)))));
    return new Poly(r);
  }
  deriv() {
    if (this.c.length === 1) return new Poly([0]);
    return new Poly(this.c.slice(1).map((v, i) => v.mul(i + 1)));
  }
  /** Nguyên hàm với hằng số C = 0 */
  integ() {
    return new Poly([0].concat(this.c.map((v, i) => v.div(i + 1))));
  }
  /** Giá trị chính xác tại x (Frac hoặc số nguyên) */
  at(x) {
    x = F(x);
    let r = new Frac(0);
    for (let i = this.c.length - 1; i >= 0; i--) r = r.mul(x).add(this.c[i]);
    return r;
  }
  /** Giá trị số thực */
  atN(x) {
    let r = 0;
    for (let i = this.c.length - 1; i >= 0; i--) r = r * x + this.c[i].num();
    return r;
  }
  isZero() {
    return this.c.length === 1 && this.c[0].isZero();
  }
  /** LaTeX theo bậc giảm dần */
  tex(v = 'x') {
    let out = '';
    for (let k = this.c.length - 1; k >= 0; k--) {
      const co = this.c[k];
      if (co.isZero()) continue;
      const neg = co.sign() < 0;
      const a = co.abs();
      let body;
      const isOne = a.eq(1);
      const pw = k === 0 ? '' : k === 1 ? v : k >= 10 ? `${v}^{${k}}` : `${v}^${k}`;
      if (k === 0) body = a.tex();
      else if (isOne) body = pw;
      else if (a.isInt()) body = `${a.n}${pw}`;
      else body = `${a.tex()}${pw}`;
      if (out === '') out = (neg ? '-' : '') + body;
      else out += (neg ? ' - ' : ' + ') + body;
    }
    return out === '' ? '0' : out;
  }
  /** Chuỗi biểu thức cho bộ đánh giá (mathexpr), ví dụ 2*x^3-3*x+1 */
  expr(v = 'x') {
    let out = '';
    for (let k = this.c.length - 1; k >= 0; k--) {
      const co = this.c[k];
      if (co.isZero()) continue;
      const neg = co.sign() < 0;
      const a = co.abs();
      let term;
      const pw = k === 0 ? '' : k === 1 ? v : `${v}^${k}`;
      if (k === 0) term = a.isInt() ? String(a.n) : `(${a.n}/${a.d})`;
      else if (a.eq(1)) term = pw;
      else term = (a.isInt() ? String(a.n) : `(${a.n}/${a.d})`) + '*' + pw;
      out += out === '' ? (neg ? '-' : '') + term : (neg ? '-' : '+') + term;
    }
    return out === '' ? '0' : out;
  }
}

// ---------- Tiện ích LaTeX ----------
/** Hiển thị a·x + b dạng "ax+b" với a,b nguyên (v là biến) */
function linTex(a, b, v = 'x') {
  return new Poly([b, a]).tex(v);
}
/** Số hạng có dấu: " + 3" hoặc " - 3" */
function signedTex(n) {
  return n < 0 ? ` - ${Math.abs(n)}` : ` + ${n}`;
}
/** Bao ngoặc nếu âm: (-3) */
function par(n) {
  return n < 0 ? `(${n})` : String(n);
}
/** Giá trị tuyệt đối gần bằng */
function approx(a, b, tol = 1e-9) {
  return Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
}

/** Dạng nhóm giá trị trùng nhau: dùng để kiểm tra đáp án nhiễu không trùng đáp án đúng */
function uniqueBy(arr, keyFn) {
  const seen = new Set();
  const out = [];
  for (const x of arr) {
    const k = keyFn(x);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(x);
    }
  }
  return out;
}

module.exports = {
  makeRng,
  gcd,
  lcm,
  fact,
  perm,
  comb,
  Frac,
  F,
  Poly,
  decTex,
  decText,
  canonNum,
  trimNum,
  linTex,
  signedTex,
  par,
  approx,
  uniqueBy,
};

}, {}],
"src/generators/kit.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/**
 * Bộ công cụ dùng chung cho các bộ sinh câu hỏi:
 *  - dựng 4 phương án trắc nghiệm, câu trả lời ngắn, câu đúng/sai
 *  - dựng lời giải 7 bước theo cấu trúc sư phạm
 *  - các hàm kiểm chứng số độc lập (đạo hàm số, tích phân số, đếm nghiệm...)
 */
const core = require('../math/core');
const ME = require('../../public/js/mathexpr.js');

const LEVEL_NAMES = { 1: 'Nhận biết', 2: 'Thông hiểu', 3: 'Vận dụng', 4: 'Vận dụng cao' };
const LETTERS = ['A', 'B', 'C', 'D'];

function retry(msg) {
  const e = new Error(msg || 'retry');
  e.retry = true;
  throw e;
}

// ---------- Trắc nghiệm ----------
/**
 * items: [{text, value?, correct?}]. Chọn đúng 1 đáp án đúng + 3 nhiễu khác nhau.
 * opts.sort: sắp theo value tăng dần (nếu mọi mục có value).
 */
function mcq(rng, items, opts = {}) {
  const seenText = new Set();
  const seenVal = new Set();
  const uniq = [];
  for (const it of items) {
    const kv = it.value !== undefined ? String(Math.round(it.value * 1e9) / 1e9) : null;
    if (seenText.has(it.text) || (kv !== null && seenVal.has(kv))) continue;
    seenText.add(it.text);
    if (kv !== null) seenVal.add(kv);
    uniq.push(it);
  }
  const correct = uniq.filter((i) => i.correct);
  if (correct.length !== 1) retry('Phải có đúng 1 đáp án đúng (sau khi loại trùng)');
  const wrong = uniq.filter((i) => !i.correct);
  if (wrong.length < 3) retry('Không đủ đáp án nhiễu khác nhau');
  let chosen = [correct[0], ...rng.shuffle(wrong).slice(0, 3)];
  if (opts.sort && chosen.every((c) => c.value !== undefined)) chosen.sort((a, b) => a.value - b.value);
  else chosen = rng.shuffle(chosen);
  return { options: chosen.map((c) => ({ text: c.text })), correct: chosen.indexOf(correct[0]) };
}

// ---------- Trả lời ngắn ----------
function short(value, o = {}) {
  const digits = o.digits === undefined ? 6 : o.digits;
  return {
    answer: core.canonNum(value, digits),
    answerDisplay: core.decText(value, digits),
    tolerance: o.tol === undefined ? 1e-9 : o.tol,
  };
}

/** Làm tròn an toàn: trả về null nếu giá trị nằm sát ranh giới làm tròn */
function roundSafe(x, d) {
  const m = Math.pow(10, d);
  const y = x * m;
  const frac = y - Math.floor(y);
  if (Math.abs(frac - 0.5) < 1e-7) return null;
  return Math.round(y) / m;
}
/** Phân số có biểu diễn thập phân hữu hạn? (mẫu chỉ chứa 2 và 5) */
function isFinite10(fr) {
  let d = fr.d;
  while (d % 2 === 0) d /= 2;
  while (d % 5 === 0) d /= 5;
  return d === 1;
}

// ---------- Đúng / Sai ----------
/**
 * slots: [{ ok, bad, why, evalTruth(isOk)->boolean }]
 * Mỗi ý có bản đúng (ok) và bản sai (bad); chọn ngẫu nhiên để có từ 1 đến 3 ý đúng (đôi khi 0/4).
 * Trả về {statements, verifyPassed, detail}
 */
function tf(rng, slots) {
  let pattern;
  do {
    pattern = slots.map(() => rng.bool(0.5));
    const t = pattern.filter(Boolean).length;
    if (t === 0 || t === slots.length) {
      if (rng.bool(0.8)) continue;
    }
    break;
  } while (true);
  const statements = slots.map((s, i) => ({
    text: pattern[i] ? s.ok : s.bad,
    truth: pattern[i],
    explain: s.why,
  }));
  // kiểm chứng độc lập từng ý
  const bad = [];
  slots.forEach((s, i) => {
    if (typeof s.evalTruth === 'function') {
      const real = s.evalTruth(pattern[i]);
      if (real !== pattern[i]) bad.push(`ý ${'abcd'[i]}`);
    }
  });
  return { statements, tfOk: bad.length === 0, tfBad: bad };
}

// ---------- Dựng lời giải 7 bước ----------
function list(items, ordered = false) {
  return items.map((x, i) => (ordered ? `${i + 1}. ${x}` : `- ${x}`)).join('\n');
}

/**
 * parts: {
 *   restate, given[], ask, terms[],            // Bước 1
 *   knowledge[{name, formula, meaning}], prereq // Bước 2
 *   why, signs,                                // Bước 3
 *   work[],                                    // Bước 4 (mỗi phần tử là một đoạn, có giải thích)
 *   check[],                                   // Bước 5
 *   casio: {guide, note},                      // Bước 6
 *   recap, mistakes[]                          // Bước 7
 * }
 * ver: {passed, method, detail}
 */
function buildSolution(parts, ver) {
  const s1 = [];
  if (parts.restate) s1.push(`**Viết lại đề cho dễ hiểu:** ${parts.restate}`);
  s1.push(`**Dữ kiện đã cho:**\n${list(parts.given || [])}`);
  s1.push(`**Yêu cầu cần tìm:** ${parts.ask}`);
  if (parts.terms && parts.terms.length) s1.push(`**Giải thích ký hiệu, thuật ngữ:**\n${list(parts.terms)}`);

  const s2 = [];
  if (parts.prereq) s2.push(`**Kiến thức nền cần nhớ:** ${parts.prereq}`);
  s2.push(
    (parts.knowledge || [])
      .map((k) => `- **${k.name}**: $${k.formula}$ — ${k.meaning}`)
      .join('\n')
  );

  const s3 = [];
  s3.push(`**Vì sao chọn cách này?** ${parts.why}`);
  if (parts.signs) s3.push(`**Dấu hiệu nhận biết dạng toán:** ${parts.signs}`);

  const s4 = (parts.work || []).join('\n\n');

  const s5 = [];
  if (parts.check && parts.check.length) s5.push(list(parts.check));
  if (ver) {
    s5.push(
      ver.passed
        ? `**Hệ thống đã kiểm chứng đáp án** bằng phương pháp độc lập: ${ver.method}. ${ver.detail || ''}`.trim()
        : `**Cảnh báo:** đáp án này chưa vượt qua kiểm chứng tự động (${ver.method}). Hãy báo lỗi cho quản trị viên.`
    );
  }

  const casio = parts.casio || {};
  const s6 = casio.guide
    ? `Dạng này có thể dùng máy tính để **kiểm tra** kết quả. Xem hướng dẫn **${casio.title || casio.guide}** trong mục *Máy tính Casio* (mã \`${casio.guide}\`).\n\n${casio.note || ''}\n\n> Máy tính chỉ giúp kiểm tra; hãy luôn hiểu cách giải bằng Toán ở Bước 4. Kết quả trên máy có thể là số gần đúng.`
    : `${casio.note || 'Dạng này không cần (hoặc không nên dùng) máy tính để giải trực tiếp; chỉ dùng máy để kiểm tra các phép tính số.'}`;

  const s7 = [];
  s7.push(`**Tóm tắt phương pháp:** ${parts.recap}`);
  if (parts.mistakes && parts.mistakes.length) s7.push(`**Lỗi sai thường gặp:**\n${list(parts.mistakes)}`);
  s7.push('**Luyện thêm:** bấm *Cho bài tương tự* để làm một bài cùng dạng, lời giải chỉ hiện khi bạn yêu cầu hoặc sau khi nộp đáp án.');

  return [
    { no: 1, title: 'Đọc và hiểu đề', md: s1.join('\n\n') },
    { no: 2, title: 'Xác định kiến thức cần dùng', md: s2.join('\n\n') },
    { no: 3, title: 'Phân tích hướng giải', md: s3.join('\n\n') },
    { no: 4, title: 'Giải từng bước', md: s4 },
    { no: 5, title: 'Kiểm tra kết quả', md: s5.join('\n\n') },
    { no: 6, title: 'Hướng dẫn dùng máy tính Casio', md: s6, casioGuide: casio.guide || null },
    { no: 7, title: 'Củng cố', md: s7.join('\n\n') },
  ];
}

// ---------- Kiểm chứng số ----------
const num = {
  /** đạo hàm số của biểu thức theo x tại x0 */
  deriv(expr, x0) {
    return ME.numDeriv(ME.toFunction(expr), x0);
  },
  /** tích phân số của biểu thức trên [a,b] */
  integ(expr, a, b, parts = 2000) {
    return ME.numInteg(ME.toFunction(expr), a, b, parts);
  },
  f(expr) {
    return ME.toFunction(expr);
  },
  /** giá trị lớn nhất/nhỏ nhất của f trên [a,b] bằng lấy mẫu dày */
  extrema(expr, a, b, steps = 200000) {
    const f = ME.toFunction(expr);
    let mx = -Infinity,
      mn = Infinity;
    for (let i = 0; i <= steps; i++) {
      const x = a + ((b - a) * i) / steps;
      const y = f(x);
      if (!Number.isFinite(y)) continue;
      if (y > mx) mx = y;
      if (y < mn) mn = y;
    }
    return { max: mx, min: mn };
  },
  /** đếm số nghiệm của f(x)=0 trên [a,b] bằng lấy mẫu + gộp cụm */
  countZeros(f, a, b, step = 1e-3, thr = 2e-4, gap = 0.02) {
    const pts = [];
    const n = Math.round((b - a) / step);
    let prev = f(a);
    if (Math.abs(prev) < thr) pts.push(a);
    for (let i = 1; i <= n; i++) {
      const x = a + (i * (b - a)) / n;
      const y = f(x);
      if (Math.abs(y) < thr || (Number.isFinite(prev) && Number.isFinite(y) && prev * y < 0)) pts.push(x);
      prev = y;
    }
    let clusters = 0;
    let last = -Infinity;
    for (const x of pts) {
      if (x - last > gap) clusters++;
      last = x;
    }
    return clusters;
  },
};

function pass(method, detail) {
  return { passed: true, method, detail: detail || '' };
}
function failv(method, detail) {
  return { passed: false, method, detail: detail || '' };
}
function closeTo(a, b, tol = 1e-6) {
  return Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
}

/** Tập hợp dạng LaTeX: \{a; b\} */
function setTex(vals) {
  return `\\left\\{${vals.map((v) => (v.tex ? v.tex() : String(v))).join(';\\ ')}\\right\\}`;
}

module.exports = {
  core,
  ME,
  LEVEL_NAMES,
  LETTERS,
  retry,
  mcq,
  short,
  roundSafe,
  isFinite10,
  tf,
  list,
  buildSolution,
  num,
  pass,
  failv,
  closeTo,
  setTex,
};

}, {"../math/core":"src/math/core.js","../../public/js/mathexpr.js":"public/js/mathexpr.js"}],
"public/js/mathexpr.js": [function (module, exports, require, __dirname, __filename) {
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

}, {}],
"src/generators/g09.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Nền tảng (lớp 6–9): phân số, phương trình bậc nhất, hằng đẳng thức, căn bậc hai. */
const K = require('./kit');
const { core, retry, mcq, short, pass, failv, closeTo, isFinite10 } = K;
const { Frac, F, Poly, decTex, gcd } = core;

function fracOpts(rng, val, extra) {
  const wr = extra.filter((f) => f && f.d !== 0 && !f.eq(val));
  return mcq(rng, [val, ...wr].map((f, i) => ({ text: `$${f.tex()}$`, value: f.num(), correct: i === 0 })), { sort: true });
}
function shortFrac(out, val) {
  // đáp án nhập là p+q của phân số tối giản p/q (hoặc số thập phân hữu hạn)
  if (isFinite10(val)) {
    Object.assign(out, short(val.num()));
    return `$${val.tex()}=${decTex(val.num())}$`;
  }
  Object.assign(out, short(val.n + val.d));
  return `$${val.tex()}$ ⇒ $p+q=${val.n + val.d}$`;
}
const suffixShort = (val) => (isFinite10(val) ? ' (viết dưới dạng số thập phân)' : ' Viết kết quả dưới dạng phân số tối giản $\\dfrac{p}{q}$ ($q>0$) và nhập $p+q$.');

const fractions = {
  key: 'g09.fractions',
  grade: 9,
  lesson: 'g09-phan-so',
  problemType: 'tinh-phan-so',
  title: 'Cộng, trừ, nhân, chia phân số',
  types: ['mcq', 'short'],
  levels: [1, 2, 3],
  gen(rng, type, level) {
    const out = { level };
    const mk = () => new Frac(rng.nonzero(-9, 9), rng.int(2, 9));
    let a, b, c, ex, val, work, tex;
    if (level === 1) {
      a = mk();
      b = mk();
      const op = rng.pick(['+', '-']);
      val = op === '+' ? a.add(b) : a.sub(b);
      tex = `${a.tex()}${op === '+' ? '+' : '-'}${b.n < 0 ? `\\left(${b.tex()}\\right)` : b.tex()}`;
      ex = `(${a.expr()})${op}(${b.expr()})`;
      const L = core.lcm(a.d, b.d);
      work = [`**Quy đồng mẫu số.** Mẫu chung nhỏ nhất của $${a.d}$ và $${b.d}$ là $${L}$.`, `$${a.tex()}=\\dfrac{${a.n * (L / a.d)}}{${L}}$ và $${b.tex()}=\\dfrac{${b.n * (L / b.d)}}{${L}}$.`, `**Thực hiện phép ${op === '+' ? 'cộng' : 'trừ'} tử số** (giữ nguyên mẫu): $\\dfrac{${a.n * (L / a.d)}${op}${core.par(b.n * (L / b.d))}}{${L}}=\\dfrac{${(op === '+' ? a.n * (L / a.d) + b.n * (L / b.d) : a.n * (L / a.d) - b.n * (L / b.d))}}{${L}}$.`, `**Rút gọn** bằng cách chia tử và mẫu cho ƯCLN: $=${val.tex()}$.`];
    } else if (level === 2) {
      a = mk();
      b = mk();
      const op = rng.pick(['\\cdot', ':']);
      if (op === ':' && b.isZero()) retry();
      val = op === '\\cdot' ? a.mul(b) : a.div(b);
      tex = `${a.tex()}${op === '\\cdot' ? '\\cdot' : ':'}${b.n < 0 ? `\\left(${b.tex()}\\right)` : b.tex()}`;
      ex = `(${a.expr()})${op === '\\cdot' ? '*' : '/'}(${b.expr()})`;
      work = op === '\\cdot' ? [`**Nhân phân số:** nhân tử với tử, mẫu với mẫu: $\\dfrac{${a.n}\\cdot${core.par(b.n)}}{${a.d}\\cdot${b.d}}=\\dfrac{${a.n * b.n}}{${a.d * b.d}}$.`, `Rút gọn: $=${val.tex()}$.`] : [`**Chia phân số** là nhân với phân số nghịch đảo: $${a.tex()}:${b.tex()}=${a.tex()}\\cdot\\dfrac{${b.d * Math.sign(b.n)}}{${Math.abs(b.n)}}$.`, `Nhân tử với tử, mẫu với mẫu rồi rút gọn: $=${val.tex()}$.`];
    } else {
      a = mk();
      b = mk();
      c = mk();
      if (b.isZero()) retry();
      val = a.div(b).sub(c);
      tex = `${a.tex()}:${b.n < 0 ? `\\left(${b.tex()}\\right)` : b.tex()}-${c.n < 0 ? `\\left(${c.tex()}\\right)` : c.tex()}`;
      ex = `(${a.expr()})/(${b.expr()})-(${c.expr()})`;
      const q = a.div(b);
      work = [`**Thứ tự phép tính:** làm phép chia trước, phép trừ sau.`, `$${a.tex()}:${b.tex()}=${a.tex()}\\cdot\\dfrac{${b.d * Math.sign(b.n)}}{${Math.abs(b.n)}}=${q.tex()}$.`, `Trừ: $${q.tex()}-${core.par(c.n)}${c.d === 1 ? '' : '/' + c.d}$ — quy đồng rồi trừ: $=${val.tex()}$.`];
    }
    const chk = K.ME.evaluate(ex);
    out.ver = closeTo(chk, val.num(), 1e-12) ? pass('tính lại bằng số thực bằng bộ đánh giá biểu thức độc lập', `≈ ${Number(chk.toFixed(8))}.`) : failv('đánh giá biểu thức', `${chk} vs ${val.num()}`);
    out.stem = `Tính $${tex}$.`;
    if (type === 'short') {
      out.stem += suffixShort(val);
      out.finalMd = shortFrac(out, val);
    } else {
      out.stem = `Giá trị của biểu thức $${tex}$ bằng`;
      Object.assign(out, fracOpts(rng, val, [val.neg(), val.add(1), new Frac(val.n + 1, val.d), val.inv && !val.isZero() ? val.inv() : null, a.add(b)]));
      out.finalMd = `$${val.tex()}$`;
    }
    out.parts = {
      restate: 'Thực hiện các phép tính với phân số theo đúng quy tắc.',
      given: [`Biểu thức $${tex}$`],
      ask: 'giá trị biểu thức (phân số tối giản).',
      terms: ['**Phân số** $\\dfrac{a}{b}$ ($b\\neq0$): $a$ là tử số, $b$ là mẫu số.', '**Phân số tối giản**: tử và mẫu không còn ước chung lớn hơn 1.', '**Nghịch đảo** của $\\dfrac{a}{b}$ là $\\dfrac{b}{a}$.'],
      knowledge: [
        { name: 'Cộng/trừ', formula: '\\dfrac{a}{c}\\pm\\dfrac{b}{c}=\\dfrac{a\\pm b}{c}', meaning: 'chỉ cộng/trừ khi cùng mẫu; khác mẫu thì quy đồng trước' },
        { name: 'Nhân', formula: '\\dfrac{a}{b}\\cdot\\dfrac{c}{d}=\\dfrac{ac}{bd}', meaning: 'tử nhân tử, mẫu nhân mẫu' },
        { name: 'Chia', formula: '\\dfrac{a}{b}:\\dfrac{c}{d}=\\dfrac{a}{b}\\cdot\\dfrac{d}{c}', meaning: 'chia là nhân với nghịch đảo' },
      ],
      why: 'Mỗi phép tính phân số có một quy tắc riêng; làm đúng thứ tự và rút gọn ở cuối.',
      signs: 'Biểu thức chỉ có số hữu tỉ và các phép $+,-,\\cdot,:$.',
      work,
      check: ['Dùng máy tính bỏ túi nhập phân số để so sánh kết quả.'],
      casio: { guide: 'casio-eval', title: 'Tính giá trị biểu thức', note: 'Máy tính cho kết quả dạng phân số (nếu ở chế độ hiển thị toán học).' },
      recap: 'Cộng/trừ: quy đồng; nhân: tử·tử/mẫu·mẫu; chia: nhân nghịch đảo; luôn rút gọn.',
      mistakes: ['Cộng cả tử và cả mẫu ($\\dfrac12+\\dfrac13\\neq\\dfrac25$).', 'Quên đổi phép chia thành phép nhân nghịch đảo.', 'Sai dấu khi có số âm.'],
    };
    out.hints = ['Quy đồng nếu cần.', 'Rút gọn bằng ƯCLN.'];
    return out;
  },
};

const linearEq = {
  key: 'g09.linear_eq',
  grade: 9,
  lesson: 'g09-pt-bac-nhat',
  problemType: 'giai-pt-bac-nhat',
  title: 'Giải phương trình bậc nhất một ẩn',
  types: ['mcq', 'short'],
  levels: [1, 2, 3],
  gen(rng, type, level) {
    const out = { level };
    let x, tex, work, check;
    if (level === 1) {
      const a = rng.nonzero(-9, 9);
      x = new Frac(rng.int(-9, 9));
      const b = rng.int(-12, 12);
      const c = a * x.n + b;
      tex = `${new Poly([b, a]).tex()}=${c}`;
      work = [`**Mục tiêu:** đưa $x$ về một vế, số về vế còn lại.`, `Chuyển số hạng tự do: $${a}x=${c}${b < 0 ? '+' : '-'}${Math.abs(b)}=${c - b}$.`, `Chia hai vế cho hệ số của $x$ (khác 0): $x=\\dfrac{${c - b}}{${a}}=${x.tex()}$.`];
      check = [`Thay $x=${x.tex()}$: vế trái $=${a}\\cdot${core.par(x.n)}${core.signedTex(b)}=${c}$ ✓.`];
    } else if (level === 2) {
      let a, c;
      do {
        a = rng.nonzero(-8, 8);
        c = rng.nonzero(-8, 8);
      } while (a === c);
      x = new Frac(rng.int(-8, 8));
      const b = rng.int(-10, 10);
      const d = a * x.n + b - c * x.n;
      tex = `${new Poly([b, a]).tex()}=${new Poly([d, c]).tex()}`;
      work = [`Chuyển các số hạng chứa $x$ sang vế trái, số hạng tự do sang vế phải (đổi dấu khi chuyển vế): $${a}x-${core.par(c)}x=${d}-${core.par(b)}$.`, `Thu gọn: $${a - c}x=${d - b}$.`, `$x=\\dfrac{${d - b}}{${a - c}}=${x.tex()}$.`];
      check = [`Hai vế khi $x=${x.n}$: ${a * x.n + b} và ${c * x.n + d} ✓.`];
    } else {
      const m = rng.pick([2, 3, 4, 5]);
      const n = rng.pick([2, 3, 4, 6]);
      x = new Frac(rng.int(-6, 9));
      const p = rng.int(-6, 6);
      const q = rng.int(-6, 6);
      // (x+p)/m = (x+q)/n + k  -> chọn k sao cho x nguyên
      const lhs = new Frac(x.n + p, m);
      const rhs0 = new Frac(x.n + q, n);
      const k = lhs.sub(rhs0);
      if (k.d !== 1) retry();
      tex = `\\dfrac{x${core.signedTex(p)}}{${m}}=\\dfrac{x${core.signedTex(q)}}{${n}}${k.n < 0 ? '-' : '+'}${Math.abs(k.n)}`;
      const L = core.lcm(m, n);
      work = [`**Khử mẫu:** nhân hai vế với BCNN$(${m},${n})=${L}$: $${L / m}(x${core.signedTex(p)})=${L / n}(x${core.signedTex(q)})${k.n < 0 ? '-' : '+'}${Math.abs(k.n * L)}$.`, `Khai triển: $${L / m}x${core.signedTex(p * (L / m))}=${L / n}x${core.signedTex(q * (L / n))}${k.n < 0 ? '-' : '+'}${Math.abs(k.n * L)}$.`, `Chuyển vế, thu gọn: $${L / m - L / n}x=${q * (L / n) + k.n * L - p * (L / m)}$ ⇒ $x=${x.tex()}$.`];
      check = [`Thay $x=${x.n}$: vế trái $=\\dfrac{${x.n + p}}{${m}}$, vế phải $=\\dfrac{${x.n + q}}{${n}}${k.n < 0 ? '-' : '+'}${Math.abs(k.n)}$ — hai số bằng nhau ✓.`];
    }
    // kiểm chứng: thay nghiệm vào phương trình bằng số học chính xác
    const sides = tex.split('=');
    const sexpr = (s) => s.replace(/\\dfrac\{([^}]*)\}\{([^}]*)\}/g, '(($1)/($2))');
    const e = (s) => K.ME.evaluate(sexpr(s), { x: x.num() });
    const okSub = closeTo(e(sides[0]), e(sides[1]), 1e-12);
    out.ver = okSub ? pass('thay nghiệm vào hai vế của phương trình và so sánh', '') : failv('thay nghiệm', `${e(sides[0])} vs ${e(sides[1])}`);
    out.stem = type === 'short' ? `Nghiệm của phương trình $${tex}$ là $x=x_0$. Tính $x_0$.` : `Nghiệm của phương trình $${tex}$ là`;
    if (type === 'short') Object.assign(out, short(x.num()));
    else Object.assign(out, fracOpts(rng, x, [x.neg(), x.add(1), x.sub(1), new Frac(x.n * 2, 1), x.add(2)]));
    out.finalMd = `$x=${x.tex()}$`;
    out.parts = {
      restate: 'Tìm số $x$ làm hai vế của phương trình bằng nhau.',
      given: [`Phương trình $${tex}$`],
      ask: 'nghiệm $x$.',
      terms: ['**Phương trình bậc nhất một ẩn**: dạng $ax+b=0$ với $a\\neq0$.', '**Chuyển vế**: chuyển một số hạng sang vế kia thì phải **đổi dấu**.'],
      knowledge: [{ name: 'Quy tắc biến đổi', formula: 'A=B\\iff A+C=B+C;\\quad A=B\\iff kA=kB\\ (k\\neq0)', meaning: 'cộng/nhân cả hai vế với cùng một số (nhân thì số đó khác 0) thì phương trình mới tương đương' }],
      why: 'Mỗi bước biến đổi giữ nguyên tập nghiệm nhưng làm phương trình đơn giản hơn, cuối cùng còn $x=$ số.',
      signs: 'Ẩn $x$ chỉ có mũ 1.',
      work,
      check,
      casio: { guide: 'casio-eval', title: 'Tính giá trị biểu thức', note: 'Có thể thay nghiệm vào hai vế bằng máy để kiểm tra.' },
      recap: 'Gom $x$ một vế, số một vế (đổi dấu khi chuyển vế), chia cho hệ số của $x$.',
      mistakes: ['Quên đổi dấu khi chuyển vế.', 'Chỉ nhân một số hạng khi khử mẫu (phải nhân mọi số hạng).', 'Chia nhầm cho số hạng tự do.'],
    };
    out.hints = ['Chuyển các số hạng chứa $x$ về một vế.', 'Chia cho hệ số của $x$.'];
    return out;
  },
};

const identities = {
  key: 'g09.identities',
  grade: 9,
  lesson: 'g09-hang-dang-thuc',
  problemType: 'khai-trien-phan-tich',
  title: 'Hằng đẳng thức và phân tích đa thức thành nhân tử',
  types: ['mcq', 'short'],
  levels: [1, 2, 3],
  gen(rng, type, level) {
    const out = { level };
    const kn = [
      { name: 'Bình phương một tổng/hiệu', formula: '(A\\pm B)^2=A^2\\pm2AB+B^2', meaning: '$A,B$ là các biểu thức bất kỳ' },
      { name: 'Hiệu hai bình phương', formula: 'A^2-B^2=(A-B)(A+B)', meaning: 'nhận dạng: hai số hạng, hiệu, cả hai là bình phương' },
    ];
    const checkPoly = (P, Q) => [-3, -2, -1, 0, 1, 2, 3, 5].every((x) => closeTo(P.atN(x), Q.atN(x), 1e-12));
    if (level === 1) {
      const a = rng.nonzero(-3, 3);
      const b = rng.nonzero(-7, 7);
      const sg = rng.pick([1, -1]);
      const P = Poly.fromRoots([new Frac(-b, a), new Frac(-b, a)], a * a); // (ax+b)^2
      const base = new Poly([b, a]);
      const exp = base.mul(base);
      out.ver = checkPoly(exp, P) ? pass('so sánh hai đa thức tại 8 giá trị của $x$', '') : failv('', '');
      const coefX = 2 * a * b;
      out.stem = `Khai triển $(${base.tex()})^2$ ta được đa thức có hệ số của $x$ bằng`;
      if (type === 'short') {
        out.stem = `Khai triển $(${base.tex()})^2=px^2+qx+r$. Tính $p+q+r$.`;
        Object.assign(out, short(exp.coef(2).n + exp.coef(1).n + exp.coef(0).n));
      } else Object.assign(out, mcq(rng, [coefX, a * a, b * b, a * b, -coefX, coefX + 2].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
      out.finalMd = type === 'short' ? `$${exp.tex()}$` : `$${coefX}$`;
      out.parts = { restate: `Nhân $(${base.tex()})$ với chính nó.`, given: [`$(${base.tex()})^2$`], ask: type === 'short' ? '$p+q+r$.' : 'hệ số của $x$.', terms: ['**Khai triển** là viết tích/lũy thừa thành tổng các số hạng.'], knowledge: [kn[0]], why: 'Dùng ngay hằng đẳng thức thay vì nhân từng cặp số hạng.', signs: 'Bình phương của một tổng hoặc hiệu.', work: [`Với $A=${a === 1 ? '' : a}x$, $B=${b}$: $(A+B)^2=A^2+2AB+B^2$.`, `$A^2=${a * a}x^2$; $2AB=2\\cdot${core.par(a)}x\\cdot${core.par(b)}=${coefX}x$; $B^2=${b * b}$.`, `Kết quả: $${exp.tex()}$.`], check: [`Thử $x=1$: $(${a}+${b})^2=${(a + b) ** 2}$ và $${exp.tex().replace(/x\^2/g, '1').replace(/x/g, '1')}$ đều bằng cùng một số.`.replace(/\$[^$]*\$ đều/, '$' + exp.atN(1) + '$ đều')], casio: { guide: 'casio-eval', title: 'Tính giá trị biểu thức', note: 'Thử một vài giá trị $x$ để kiểm tra khai triển.' }, recap: '$(A+B)^2=A^2+2AB+B^2$.', mistakes: ['Quên số hạng $2AB$ ($(A+B)^2\\neq A^2+B^2$).', 'Sai dấu của $2AB$ khi $B$ âm.'] };
      out.hints = ['Dùng $(A+B)^2=A^2+2AB+B^2$.'];
      return out;
    }
    if (level === 2) {
      const a = rng.nonzero(-3, 3);
      const m = rng.int(2, 9);
      const P = new Poly([-m * m, 0, a * a]); // a^2 x^2 - m^2
      const f1 = new Poly([-m, a]);
      const f2 = new Poly([m, a]);
      out.ver = checkPoly(P, f1.mul(f2)) ? pass('nhân lại hai nhân tử và so sánh tại 8 giá trị', '') : failv('', '');
      out.stem = `Phân tích đa thức $${P.tex()}$ thành nhân tử ta được`;
      const items = [{ text: `$(${f1.tex()})(${f2.tex()})$`, correct: true }, { text: `$(${f1.tex()})^2$` }, { text: `$(${f2.tex()})^2$` }, { text: `$(${new Poly([-m * m, a]).tex()})(${new Poly([1, a]).tex()})$` }, { text: `$${a * a}(x-${m})(x+${m})$` }];
      if (type === 'short') {
        out.stem = `Phân tích $${P.tex()}=(${f1.tex()})(${f2.tex()})$. Tính tổng hai nghiệm của phương trình $${P.tex()}=0$ (nghiệm viết dạng số thập phân; lấy kết quả của $x_1+x_2$).`;
        Object.assign(out, short(0));
        out.finalMd = '$0$';
      } else {
        Object.assign(out, mcq(rng, items));
        out.finalMd = `$(${f1.tex()})(${f2.tex()})$`;
      }
      out.parts = { restate: 'Viết đa thức thành tích của các đa thức bậc thấp hơn.', given: [`$${P.tex()}$`], ask: 'dạng phân tích thành nhân tử.', terms: ['**Phân tích thành nhân tử**: viết thành tích.'], knowledge: [kn[1]], why: `Đa thức có hai số hạng, là hiệu của hai bình phương: $${a * a}x^2=(${Math.abs(a)}x)^2$ và $${m * m}=${m}^2$.`, signs: 'Hiệu của hai bình phương.', work: [`$${P.tex()}=(${Math.abs(a)}x)^2-${m}^2$.`, `Áp dụng $A^2-B^2=(A-B)(A+B)$ với $A=${Math.abs(a)}x$, $B=${m}$: $(${Math.abs(a)}x-${m})(${Math.abs(a)}x+${m})$.`, a < 0 ? `Với $a=${a}<0$ ta đổi dấu một nhân tử: $${f1.tex()}$ và $${f2.tex()}$ (tích không đổi).` : 'Kết quả như trên.'], check: ['Nhân lại hai nhân tử để kiểm tra.'], casio: { guide: 'casio-eval', title: 'Tính giá trị biểu thức', note: 'Thử $x$ bất kỳ vào cả hai dạng để so sánh.' }, recap: '$A^2-B^2=(A-B)(A+B)$.', mistakes: ['Viết $(A-B)^2$ thay vì $(A-B)(A+B)$.', 'Quên rằng số $m^2$ phải là bình phương của $m$.'] };
      out.hints = ['Nhận ra hiệu hai bình phương.'];
      return out;
    }
    // level 3: phân tích tam thức x^2 + sx + p
    const r1 = rng.int(-9, 9);
    const r2 = rng.int(-9, 9);
    if (r1 === r2) retry();
    const P = new Poly([r1 * r2, -(r1 + r2), 1]);
    const f1 = new Poly([-r1, 1]);
    const f2 = new Poly([-r2, 1]);
    out.ver = checkPoly(P, f1.mul(f2)) ? pass('nhân lại hai nhân tử và so sánh tại 8 giá trị', '') : failv('', '');
    out.stem = `Phân tích đa thức $${P.tex()}$ thành nhân tử ta được`;
    const items = [{ text: `$(${f1.tex()})(${f2.tex()})$`, correct: true }, { text: `$(${new Poly([r1, 1]).tex()})(${new Poly([r2, 1]).tex()})$` }, { text: `$(${f1.tex()})(${new Poly([r2, 1]).tex()})$` }, { text: `$(${new Poly([r1, 1]).tex()})(${f2.tex()})$` }];
    const dedup = items.filter((it, i, arr) => arr.findIndex((o) => o.text === it.text) === i);
    if (dedup.length < 4) retry();
    if (type === 'short') {
      out.stem = `Phân tích $${P.tex()}=(x-a)(x-b)$ với $a<b$. Tính $a\\cdot b$.`;
      Object.assign(out, short(r1 * r2));
      out.finalMd = `$ab=${r1 * r2}$`;
    } else {
      Object.assign(out, mcq(rng, dedup));
      out.finalMd = `$(${f1.tex()})(${f2.tex()})$`;
    }
    out.parts = { restate: 'Tìm hai số $a,b$ sao cho tổng và tích khớp với hệ số của tam thức.', given: [`$${P.tex()}$`], ask: 'dạng phân tích.', terms: ['**Tam thức bậc hai** $x^2+sx+p$.', 'Cần hai số có **tổng** $=s$ và **tích** $=p$.'], knowledge: [{ name: 'Phân tích $x^2+sx+p$', formula: 'x^2+sx+p=(x+u)(x+v)\\ \\text{với}\\ u+v=s,\\ uv=p', meaning: 'tìm $u,v$ bằng cách thử các cặp ước của $p$' }], why: 'Khi khai triển $(x+u)(x+v)=x^2+(u+v)x+uv$, nên ta làm ngược lại.', signs: 'Hệ số của $x^2$ bằng 1, ba số hạng.', work: [`Cần $u+v=${-(r1 + r2)}$ và $uv=${r1 * r2}$.`, `Thử các cặp ước của $${r1 * r2}$: được $u=${-r1}$, $v=${-r2}$ (tổng $${-r1 - r2}$, tích $${r1 * r2}$).`, `Vậy $${P.tex()}=(${f1.tex()})(${f2.tex()})$.`], check: ['Khai triển lại để kiểm tra.'], casio: { guide: 'casio-quadratic', title: 'Giải phương trình bậc hai', note: 'Hai nghiệm của $x^2+sx+p=0$ là $r_1,r_2$ thì $x^2+sx+p=(x-r_1)(x-r_2)$.' }, recap: 'Tìm $u,v$ có tổng $=s$, tích $=p$.', mistakes: ['Nhầm dấu của nhân tử ($x-r$ chứ không phải $x+r$ với nghiệm $r$).', 'Chỉ kiểm tra tích mà quên kiểm tra tổng.'] };
    out.hints = ['Tìm hai số có tổng và tích cho trước.'];
    return out;
  },
};

const sqrtSimp = {
  key: 'g09.sqrt_simplify',
  grade: 9,
  lesson: 'g09-can-bac-hai',
  problemType: 'rut-gon-can',
  title: 'Căn bậc hai: rút gọn và trục căn thức',
  types: ['mcq', 'short'],
  levels: [1, 2, 3],
  gen(rng, type, level) {
    const out = { level };
    const kn = [
      { name: 'Căn bậc hai', formula: '\\sqrt{a^2}=|a|;\\ \\sqrt{ab}=\\sqrt a\\cdot\\sqrt b\\ (a,b\\ge0)', meaning: '$\\sqrt{a}$ là số không âm có bình phương bằng $a$' },
      { name: 'Trục căn ở mẫu', formula: '\\dfrac{1}{\\sqrt a+\\sqrt b}=\\dfrac{\\sqrt a-\\sqrt b}{a-b}', meaning: 'nhân tử và mẫu với biểu thức liên hợp' },
    ];
    if (level === 1) {
      const k = rng.int(2, 7);
      const m = rng.pick([2, 3, 5, 6, 7]);
      const n = k * k * m;
      const val = k * Math.sqrt(m);
      out.ver = closeTo(Math.sqrt(n), val, 1e-12) ? pass('so sánh giá trị số của $\\sqrt{n}$ và $k\\sqrt m$', `≈ ${Number(val.toFixed(6))}.`) : failv('', '');
      out.stem = `Rút gọn $\\sqrt{${n}}$ ta được $k\\sqrt{m}$ với $m$ không chứa thừa số chính phương. Giá trị của $k+m$ là`;
      if (type === 'short') {
        out.stem = `Viết $\\sqrt{${n}}=k\\sqrt{m}$ với $k,m$ nguyên dương và $m$ không chia hết cho bình phương số nguyên nào lớn hơn 1. Tính $k+m$.`;
        Object.assign(out, short(k + m));
      } else Object.assign(out, mcq(rng, [k + m, k * m, k + m + 1, k + m - 1, n].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
      out.finalMd = `$\\sqrt{${n}}=${k}\\sqrt{${m}}$, $k+m=${k + m}$`;
      out.parts = { restate: 'Đưa thừa số chính phương ra ngoài dấu căn.', given: [`$\\sqrt{${n}}$`], ask: '$k+m$.', terms: ['**Số chính phương** là bình phương của một số nguyên: $1,4,9,16,25,\\dots$'], knowledge: [kn[0]], why: 'Phân tích $n$ thành tích của một số chính phương và một số không còn thừa số chính phương.', signs: 'Số dưới căn chia hết cho một số chính phương.', work: [`$${n}=${k * k}\\cdot${m}$ (với $${k * k}=${k}^2$).`, `$\\sqrt{${n}}=\\sqrt{${k}^2\\cdot${m}}=${k}\\sqrt{${m}}$.`, `$k+m=${k}+${m}=${k + m}$.`], check: [`Bình phương lại: $(${k}\\sqrt{${m}})^2=${k * k}\\cdot${m}=${n}$ ✓.`], casio: { guide: 'casio-eval', title: 'Tính giá trị biểu thức', note: 'Máy có thể hiển thị dạng căn đã rút gọn; đối chiếu với kết quả.' }, recap: 'Tách thừa số chính phương lớn nhất ra khỏi căn.', mistakes: ['Tách không hết thừa số chính phương.', 'Quên bình phương khi đưa ra ngoài căn.'] };
      out.hints = ['Tìm số chính phương lớn nhất là ước của số dưới căn.'];
      return out;
    }
    if (level === 2) {
      const a = rng.pick([2, 3, 5, 6, 7, 10]);
      const k1 = rng.int(1, 4);
      const k2 = rng.int(1, 4);
      const m = rng.pick([2, 3, 5, 7]);
      // k1*sqrt(a^2*m) ... đơn giản: √(a^2 m)+... -> tổng căn đồng dạng
      const t1 = new Frac(k1);
      const e = `${k1}*sqrt(${m * 4})+${k2}*sqrt(${m * 9})-sqrt(${m})`;
      const coef = 2 * k1 + 3 * k2 - 1;
      out.ver = closeTo(K.ME.evaluate(e), coef * Math.sqrt(m), 1e-12) ? pass('đánh giá số hai vế', `≈ ${Number((coef * Math.sqrt(m)).toFixed(6))}.`) : failv('', '');
      out.stem = `Rút gọn biểu thức $${k1}\\sqrt{${m * 4}}+${k2}\\sqrt{${m * 9}}-\\sqrt{${m}}$ ta được $c\\sqrt{${m}}$. Giá trị của $c$ là`;
      if (type === 'short') Object.assign(out, short(coef));
      else Object.assign(out, mcq(rng, [coef, coef + 1, coef - 1, k1 + k2 - 1, 2 * k1 + 3 * k2].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
      out.finalMd = `$c=${coef}$`;
      out.parts = { restate: 'Đưa các căn về dạng đồng dạng (cùng $\\sqrt{' + m + '}$) rồi cộng/trừ hệ số.', given: [`$${k1}\\sqrt{${m * 4}}+${k2}\\sqrt{${m * 9}}-\\sqrt{${m}}$`], ask: '$c$.', terms: ['**Căn đồng dạng**: các căn có cùng biểu thức dưới dấu căn sau khi rút gọn.'], knowledge: [kn[0]], why: 'Chỉ cộng trừ được các căn đồng dạng.', signs: 'Tổng/hiệu nhiều căn của số có thừa số chính phương.', work: [`$\\sqrt{${m * 4}}=2\\sqrt{${m}}$; $\\sqrt{${m * 9}}=3\\sqrt{${m}}$.`, `Biểu thức $=${k1}\\cdot2\\sqrt{${m}}+${k2}\\cdot3\\sqrt{${m}}-\\sqrt{${m}}=(${2 * k1}+${3 * k2}-1)\\sqrt{${m}}=${coef}\\sqrt{${m}}$.`], check: ['Tính gần đúng hai vế bằng máy.'], casio: { guide: 'casio-eval', title: 'Tính giá trị biểu thức', note: 'Đối chiếu giá trị số hai vế.' }, recap: 'Rút gọn từng căn → gom căn đồng dạng.', mistakes: ['Cộng các số dưới căn ($\\sqrt a+\\sqrt b\\neq\\sqrt{a+b}$).'] };
      out.hints = ['Rút gọn từng căn trước.'];
      return out;
    }
    const a = rng.pick([2, 3, 5, 6, 7]);
    let b;
    do b = rng.pick([1, 2, 3, 5, 6]);
    while (b === a);
    // 1/(√a+√b) = (√a-√b)/(a-b)
    const d = a - b;
    const e = `1/(sqrt(${a})+sqrt(${b}))`;
    const val = K.ME.evaluate(e);
    const alt = (Math.sqrt(a) - Math.sqrt(b)) / d;
    out.ver = closeTo(val, alt, 1e-12) ? pass('so sánh giá trị số hai vế', `≈ ${Number(val.toFixed(8))}.`) : failv('', '');
    out.stem = `Trục căn thức ở mẫu của $\\dfrac{1}{\\sqrt{${a}}+${b === 1 ? '1' : `\\sqrt{${b}}`}}$ ta được`;
    const num1 = `\\sqrt{${a}}-${b === 1 ? '1' : `\\sqrt{${b}}`}`;
    const items = [{ text: `$\\dfrac{${num1}}{${d}}$`, correct: true }, { text: `$\\dfrac{\\sqrt{${a}}+${b === 1 ? '1' : `\\sqrt{${b}}`}}{${d}}$` }, { text: `$\\dfrac{${num1}}{${a + b}}$` }, { text: `$${num1}$` }];
    if (type === 'short') {
      out.stem = `Biết $\\dfrac{1}{\\sqrt{${a}}+${b === 1 ? '1' : `\\sqrt{${b}}`}}=\\dfrac{\\sqrt{${a}}-${b === 1 ? '1' : `\\sqrt{${b}}`}}{k}$. Tìm $k$.`;
      Object.assign(out, short(d));
      out.finalMd = `$k=${d}$`;
    } else {
      Object.assign(out, mcq(rng, items));
      out.finalMd = `$\\dfrac{${num1}}{${d}}$`;
    }
    out.parts = { restate: 'Đưa căn thức ra khỏi mẫu số bằng biểu thức liên hợp.', given: [`$\\dfrac{1}{\\sqrt{${a}}+${b === 1 ? '1' : `\\sqrt{${b}}`}}$`], ask: 'biểu thức sau khi trục căn.', terms: ['**Biểu thức liên hợp** của $\\sqrt a+\\sqrt b$ là $\\sqrt a-\\sqrt b$ (đổi dấu giữa hai số hạng).'], knowledge: [kn[1], { name: 'Hiệu hai bình phương', formula: '(\\sqrt a+\\sqrt b)(\\sqrt a-\\sqrt b)=a-b', meaning: 'tích của hai biểu thức liên hợp không còn căn' }], why: 'Nhân tử và mẫu với biểu thức liên hợp làm mẫu thành số nguyên.', signs: 'Mẫu có dạng $\\sqrt a\\pm\\sqrt b$.', work: [`Nhân tử và mẫu với $${num1}$ (khác 0 vì $a\\neq b$).`, `Mẫu: $(\\sqrt{${a}}+${b === 1 ? '1' : `\\sqrt{${b}}`})(${num1})=${a}-${b}=${d}$.`, `Vậy biểu thức bằng $\\dfrac{${num1}}{${d}}$.`], check: [`Tính gần đúng: vế trái $\\approx${Number(val.toFixed(5))}$, vế phải $\\approx${Number(alt.toFixed(5))}$ ✓.`], casio: { guide: 'casio-eval', title: 'Tính giá trị biểu thức', note: 'Nhập hai vế để kiểm tra bằng số.' }, recap: 'Nhân với biểu thức liên hợp, dùng $A^2-B^2$ cho mẫu.', mistakes: ['Dùng liên hợp có cùng dấu (không triệt căn).', 'Quên nhân cả tử.'] };
    out.hints = ['Nhân với biểu thức liên hợp.'];
    return out;
  },
};

module.exports = [fractions, linearEq, identities, sqrtSimp];

}, {"./kit":"src/generators/kit.js"}],
"src/generators/g10.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Bộ sinh câu hỏi Toán lớp 10. Mỗi câu có kiểm chứng độc lập (thay ngược, vét cạn, tính lại bằng cách khác). */
const K = require('./kit');
const { core, retry, mcq, short, tf, buildSolution, pass, failv, closeTo, num, isFinite10, roundSafe } = K;
const { Frac, F, Poly, comb, perm, fact, gcd, decTex, decText } = core;

// ---------- Tiện ích dùng chung ----------
function simpSqrt(n) {
  let out = 1;
  let inn = n;
  for (let f = 2; f * f <= inn; f++) {
    while (inn % (f * f) === 0) {
      inn /= f * f;
      out *= f;
    }
  }
  return { out, inn };
}
function sqrtTex(n) {
  const { out, inn } = simpSqrt(n);
  if (inn === 1) return String(out);
  return out === 1 ? `\\sqrt{${inn}}` : `${out}\\sqrt{${inn}}`;
}
function isSquare(n) {
  const r = Math.round(Math.sqrt(n));
  return r * r === n;
}
function pointTex(x, y) {
  return `(${x.tex ? x.tex() : x};\\ ${y.tex ? y.tex() : y})`;
}
function fracOf(n, d) {
  return new Frac(n, d);
}
/** Các bước giải phương trình bậc hai a x^2 + b x + c = 0 bằng biệt thức Δ */
function quadSteps(A, B, C, vname = 'x') {
  const D = B * B - 4 * A * C;
  const lines = [];
  lines.push(`**Xác định hệ số.** Đưa phương trình về dạng $ax^2+bx+c=0$: $a=${A},\\ b=${B},\\ c=${C}$.`);
  lines.push(
    `**Tính biệt thức** $\\Delta=b^2-4ac=${core.par(B)}^2-4\\cdot${core.par(A)}\\cdot${core.par(C)}=${D}$. (Δ cho biết phương trình có bao nhiêu nghiệm: Δ>0 có 2 nghiệm phân biệt, Δ=0 có nghiệm kép, Δ<0 vô nghiệm.)`
  );
  if (D > 0 && isSquare(D)) {
    const s = Math.round(Math.sqrt(D));
    const x1 = new Frac(-B - s, 2 * A);
    const x2 = new Frac(-B + s, 2 * A);
    lines.push(`Vì $\\Delta=${D}>0$ và $\\sqrt{\\Delta}=${s}$ nên phương trình có hai nghiệm phân biệt:`);
    lines.push(
      `$${vname}_1=\\dfrac{-b-\\sqrt{\\Delta}}{2a}=\\dfrac{${-B}-${s}}{${2 * A}}=${x1.tex()}$ và $${vname}_2=\\dfrac{-b+\\sqrt{\\Delta}}{2a}=\\dfrac{${-B}+${s}}{${2 * A}}=${x2.tex()}$.`
    );
  }
  return lines;
}
function sorted2(a, b) {
  return a.cmp(b) <= 0 ? [a, b] : [b, a];
}
function setOf(a, b) {
  const [lo, hi] = sorted2(F(a), F(b));
  return `\\left\\{${lo.tex()};\\ ${hi.tex()}\\right\\}`;
}

// ---------- 1. Giải phương trình bậc hai ----------
const quadRoots = {
  key: 'g10.quad_roots',
  grade: 10,
  lesson: 'g10-pt-bac-hai',
  problemType: 'giai-pt-bac-hai',
  title: 'Giải phương trình bậc hai',
  types: ['mcq', 'short'],
  levels: [1, 2, 3],
  gen(rng, type, level) {
    let r1, r2, A, B, C, eqTex, prep = null;
    if (level === 1) {
      do {
        r1 = new Frac(rng.int(-9, 9));
        r2 = new Frac(rng.int(-9, 9));
      } while (r1.eq(r2));
      A = 1;
      B = -(r1.n + r2.n);
      C = r1.n * r2.n;
      eqTex = new Poly([C, B, A]).tex();
      eqTex += '=0';
    } else if (level === 2) {
      const qs = type === 'short' ? [1, 2, 4, 5] : [1, 2, 3, 4, 5];
      let p1, q1, p2, q2;
      do {
        q1 = rng.pick(qs);
        q2 = rng.pick(qs);
        p1 = rng.int(-9, 9);
        p2 = rng.int(-9, 9);
        r1 = new Frac(p1, q1);
        r2 = new Frac(p2, q2);
      } while (r1.eq(r2) || (q1 === 1 && q2 === 1) || p1 === 0 || p2 === 0);
      A = r1.d * r2.d;
      B = -(r1.d * r2.n + r2.d * r1.n);
      C = r1.n * r2.n;
      const g = gcd(gcd(A, B), C);
      A /= g;
      B /= g;
      C /= g;
      eqTex = new Poly([C, B, A]).tex() + '=0';
    } else {
      // Mức 3: phải chuyển vế rồi mới giải
      let u, v, k, w;
      do {
        r1 = new Frac(rng.int(-7, 7));
        r2 = new Frac(rng.int(-7, 7));
        u = rng.int(-5, 5);
        v = rng.int(-5, 5);
      } while (r1.eq(r2));
      k = u + v + r1.n + r2.n;
      w = u * v - r1.n * r2.n;
      A = 1;
      B = -(r1.n + r2.n);
      C = r1.n * r2.n;
      const lhs = `(${core.linTex(1, u)})(${core.linTex(1, v)})`;
      const rhs = new Poly([w, k]).tex();
      eqTex = `${lhs}=${rhs}`;
      prep = { u, v, k, w };
    }
    const [lo, hi] = sorted2(r1, r2);
    const D = B * B - 4 * A * C;

    // Kiểm chứng độc lập: (1) thay nghiệm vào đa thức chuẩn bằng số học chính xác; (2) công thức nghiệm số thực
    const P = new Poly([C, B, A]);
    const sq = Math.sqrt(D);
    const f1 = (-B - sq) / (2 * A);
    const f2 = (-B + sq) / (2 * A);
    const okSub = P.at(lo).isZero() && P.at(hi).isZero();
    const okFormula = closeTo(Math.min(f1, f2), lo.num()) && closeTo(Math.max(f1, f2), hi.num());
    let okOrig = true;
    if (prep) {
      const g = (x) => (x + prep.u) * (x + prep.v) - (prep.k * x + prep.w);
      okOrig = Math.abs(g(lo.num())) < 1e-9 && Math.abs(g(hi.num())) < 1e-9;
    }
    const ver =
      okSub && okFormula && okOrig && D > 0
        ? pass('thay hai nghiệm vào phương trình ban đầu và đối chiếu công thức nghiệm', `Δ = ${D} > 0.`)
        : failv('thay nghiệm / công thức nghiệm', 'không khớp');

    const stem =
      type === 'short'
        ? `Nghiệm lớn nhất của phương trình $${eqTex}$ là bao nhiêu?`
        : `Tập nghiệm $S$ của phương trình $${eqTex}$ là`;
    const out = { stem, ver, level };
    if (type === 'mcq') {
      const cands = [
        [r1, r2],
        [r1.neg(), r2.neg()],
        [r1.neg(), r2],
        [r1, r2.neg()],
        [r1.add(1), r2],
        [r1, r2.add(-1)],
      ];
      const items = cands.map((c, i) => ({ text: `$S=${setOf(c[0], c[1])}$`, correct: i === 0 }));
      Object.assign(out, mcq(rng, items));
    } else {
      Object.assign(out, short(hi.num()));
    }
    const parts = {
      restate: `Tìm các số $x$ làm cho phương trình $${eqTex}$ đúng${type === 'short' ? ', rồi chọn nghiệm lớn nhất' : ''}.`,
      given: [`Phương trình: $${eqTex}$`],
      ask: type === 'short' ? 'nghiệm lớn nhất của phương trình.' : 'tập hợp tất cả các nghiệm của phương trình.',
      terms: [
        '"Nghiệm" của phương trình là giá trị của $x$ khi thay vào thì hai vế bằng nhau.',
        'Phương trình bậc hai là phương trình có dạng $ax^2+bx+c=0$ với $a\\neq0$.',
      ],
      knowledge: [
        { name: 'Biệt thức', formula: '\\Delta=b^2-4ac', meaning: 'số dùng để biết có bao nhiêu nghiệm; $a,b,c$ là các hệ số của $x^2$, $x$ và số hạng tự do' },
        {
          name: 'Công thức nghiệm',
          formula: 'x=\\dfrac{-b\\pm\\sqrt{\\Delta}}{2a}',
          meaning: 'khi $\\Delta>0$; dấu $\\pm$ cho hai nghiệm khác nhau',
        },
      ],
      why: 'Mọi phương trình bậc hai đều giải được bằng công thức nghiệm, nên ta đưa về dạng chuẩn rồi tính $\\Delta$.',
      signs: 'Có $x^2$ là số mũ cao nhất và vế phải bằng 0 (sau khi chuyển vế) → dùng biệt thức.',
      work: [],
      check: [],
      casio: { guide: 'casio-quadratic', title: 'Giải phương trình bậc hai', note: 'Máy giải ra nghiệm gần đúng hoặc dạng phân số; bạn dùng để đối chiếu với nghiệm vừa tìm.' },
      recap: 'Đưa về dạng $ax^2+bx+c=0$ → tính $\\Delta$ → nếu $\\Delta>0$ dùng công thức nghiệm.',
      mistakes: ['Nhầm dấu của $b$ khi viết $-b$.', 'Quên chia cho $2a$ (chia nhầm cho $a$).', 'Chưa chuyển vế đủ để vế phải bằng 0 trước khi xác định hệ số.'],
    };
    if (prep) {
      parts.work.push(
        `**Chuyển vế và thu gọn.** Khai triển vế trái rồi chuyển hết sang một vế để vế phải bằng $0$:\n$$${eqTex}\\iff ${new Poly([prep.u * prep.v, prep.u + prep.v, 1]).tex()}=${new Poly([prep.w, prep.k]).tex()}\\iff ${new Poly([C, B, A]).tex()}=0.$$`
      );
    }
    parts.work.push(...quadSteps(A, B, C));
    parts.work.push(
      type === 'short'
        ? `Hai nghiệm là $${lo.tex()}$ và $${hi.tex()}$. Nghiệm lớn nhất là $${hi.tex()}$.`
        : `Vậy tập nghiệm là $S=${setOf(r1, r2)}$.`
    );
    parts.check = [
      `Thử lại: thay $x=${lo.tex()}$ và $x=${hi.tex()}$ vào $${new Poly([C, B, A]).tex()}$ đều được $0$.`,
    ];
    out.parts = parts;
    out.finalMd = type === 'short' ? `$${hi.tex()}$` : `$S=${setOf(r1, r2)}$`;
    out.hints = [
      'Đưa phương trình về dạng $ax^2+bx+c=0$ và xác định $a,b,c$.',
      `Tính $\\Delta=b^2-4ac$ (ở đây $\\Delta=${D}$), rồi dùng công thức nghiệm.`,
    ];
    return out;
  },
};

// ---------- 2. Định lý Viète ----------
const quadViete = {
  key: 'g10.quad_viete',
  grade: 10,
  lesson: 'g10-pt-bac-hai',
  problemType: 'dinh-ly-viete',
  title: 'Tổng và tích hai nghiệm (Viète)',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    let A = 1;
    if (level >= 2) A = rng.pick([1, 2, 3]);
    let B, C, D;
    let guard = 0;
    do {
      B = rng.int(-9, 9);
      C = rng.int(-9, 9);
      if (A > 1) B = A * rng.int(-4, 4) + rng.int(-1, 1);
      D = B * B - 4 * A * C;
      guard++;
    } while ((D <= 0 || C === 0 || B === 0) && guard < 500);
    if (D <= 0) retry();
    const Sf = new Frac(-B, A);
    const Pf = new Frac(C, A);
    const eq = new Poly([C, B, A]).tex() + '=0';
    let ask, target, targetTex, askTex, formula, formulaMeaning, why;
    let kind;
    if (level === 1) kind = rng.pick(['sum', 'prod']);
    else if (level === 2) kind = rng.pick(['sum', 'prod', 'sq']);
    else if (level === 3) kind = rng.pick(['inv', 'sq', 'sub1']);
    else kind = rng.pick(['diff', 'cube']);
    let val; // Frac hoặc số
    let valTex;
    let work = [];
    const S = Sf,
      P = Pf;
    switch (kind) {
      case 'sum':
        val = S;
        askTex = 'x_1+x_2';
        work.push(`Áp dụng: $x_1+x_2=-\\dfrac{b}{a}=-\\dfrac{${core.par(B)}}{${A}}=${S.tex()}$.`);
        break;
      case 'prod':
        val = P;
        askTex = 'x_1x_2';
        work.push(`Áp dụng: $x_1x_2=\\dfrac{c}{a}=\\dfrac{${core.par(C)}}{${A}}=${P.tex()}$.`);
        break;
      case 'sq':
        val = S.mul(S).sub(P.mul(2));
        askTex = 'x_1^2+x_2^2';
        work.push(
          `Biến đổi: $x_1^2+x_2^2=(x_1+x_2)^2-2x_1x_2$ (vì $(x_1+x_2)^2=x_1^2+2x_1x_2+x_2^2$).`,
          `Thay $S=${S.tex()}$, $P=${P.tex()}$: $x_1^2+x_2^2=(${S.tex()})^2-2\\cdot(${P.tex()})=${val.tex()}$.`
        );
        break;
      case 'inv':
        val = S.div(P);
        askTex = '\\dfrac{1}{x_1}+\\dfrac{1}{x_2}';
        work.push(
          `Quy đồng: $\\dfrac{1}{x_1}+\\dfrac{1}{x_2}=\\dfrac{x_1+x_2}{x_1x_2}$ (điều kiện $x_1x_2\\neq0$, ở đây $P=${P.tex()}\\neq0$).`,
          `Thay số: $=\\dfrac{${S.tex()}}{${P.tex()}}=${val.tex()}$.`
        );
        break;
      case 'sub1':
        val = P.sub(S).add(1);
        askTex = '(x_1-1)(x_2-1)';
        work.push(
          `Khai triển: $(x_1-1)(x_2-1)=x_1x_2-(x_1+x_2)+1=P-S+1$.`,
          `Thay số: $=${P.tex()}-(${S.tex()})+1=${val.tex()}$.`
        );
        break;
      case 'cube':
        val = S.pow(3).sub(S.mul(P).mul(3));
        askTex = 'x_1^3+x_2^3';
        work.push(
          `Dùng hằng đẳng thức $x_1^3+x_2^3=(x_1+x_2)^3-3x_1x_2(x_1+x_2)=S^3-3PS$.`,
          `Thay số: $=(${S.tex()})^3-3\\cdot(${P.tex()})\\cdot(${S.tex()})=${val.tex()}$.`
        );
        break;
      case 'diff': {
        // |x1-x2| = sqrt(D)/|A|
        const wantInt = type === 'short';
        if (wantInt && !isSquare(D)) retry();
        const dd = new Frac(D, A * A); // (x1-x2)^2
        askTex = '|x_1-x_2|';
        if (isSquare(D)) {
          val = new Frac(Math.round(Math.sqrt(D)), A);
          valTex = val.tex();
        } else {
          valTex = `\\dfrac{${sqrtTex(D)}}{${A}}`;
          if (A === 1) valTex = sqrtTex(D);
          val = null;
        }
        work.push(
          `Ta có $(x_1-x_2)^2=(x_1+x_2)^2-4x_1x_2=S^2-4P=(${S.tex()})^2-4\\cdot(${P.tex()})=${dd.tex()}$.`,
          `Lấy căn bậc hai (nhớ $|x_1-x_2|\\ge0$): $|x_1-x_2|=\\sqrt{${dd.tex()}}=${valTex}$.`
        );
        break;
      }
    }
    // Kiểm chứng: tính nghiệm số thực rồi tính biểu thức trực tiếp
    const sq = Math.sqrt(D);
    const xa = (-B - sq) / (2 * A);
    const xb = (-B + sq) / (2 * A);
    let real;
    switch (kind) {
      case 'sum':
        real = xa + xb;
        break;
      case 'prod':
        real = xa * xb;
        break;
      case 'sq':
        real = xa * xa + xb * xb;
        break;
      case 'inv':
        real = 1 / xa + 1 / xb;
        break;
      case 'sub1':
        real = (xa - 1) * (xb - 1);
        break;
      case 'cube':
        real = xa ** 3 + xb ** 3;
        break;
      case 'diff':
        real = Math.abs(xa - xb);
        break;
    }
    const claim = val ? val.num() : Math.sqrt(D) / A;
    const ver = closeTo(real, claim, 1e-9)
      ? pass('giải hai nghiệm bằng công thức nghiệm (số thực) rồi tính trực tiếp biểu thức', `Δ = ${D} > 0, giá trị tính được ≈ ${Number(real.toFixed(6))}.`)
      : failv('tính trực tiếp từ nghiệm', `lệch: ${real} vs ${claim}`);

    const stem = `Gọi $x_1,\\ x_2$ là hai nghiệm của phương trình $${eq}$. Giá trị của biểu thức $${askTex}$ bằng`;
    const out = { stem, ver, level };
    if (type === 'short') {
      if (!val) retry();
      if (!isFinite10(val)) retry();
      Object.assign(out, short(val.num()));
    } else {
      const wrongs = [];
      const addW = (fr, tex) => wrongs.push({ text: `$${tex !== undefined ? tex : fr.tex()}$`, value: fr.num() });
      const addGoodW = (fr) => addW(fr);
      if (val) {
        const corr = { text: `$${val.tex()}$`, value: val.num(), correct: true };
        addGoodW(val.neg());
        if (kind === 'sq') {
          addGoodW(S.mul(S).add(P.mul(2)));
          addGoodW(S.mul(S).sub(P));
        } else if (kind === 'inv') {
          addGoodW(P.div(S));
          addGoodW(S.neg().div(P));
        } else if (kind === 'sub1') {
          addGoodW(P.add(S).add(1));
          addGoodW(P.sub(S).sub(1));
        } else if (kind === 'cube') {
          addGoodW(S.pow(3).add(S.mul(P).mul(3)));
          addGoodW(S.pow(3).sub(P.mul(3)));
        } else if (kind === 'diff') {
          addGoodW(new Frac(D, A));
          addGoodW(new Frac(Math.round(Math.sqrt(D)) + 1, A));
        } else {
          addGoodW(S);
          addGoodW(P);
          addGoodW(S.add(1));
        }
        addGoodW(val.add(1));
        addGoodW(val.sub(1));
        Object.assign(out, mcq(rng, [corr, ...wrongs], { sort: true }));
      } else {
        const corr = { text: `$${valTex}$`, value: Math.sqrt(D) / A, correct: true };
        const cands = [D, D + A, Math.max(1, D - A), D + 4].filter((n) => n !== D);
        const items = [corr];
        cands.forEach((n) => items.push({ text: `$${A === 1 ? sqrtTex(n) : `\\dfrac{${sqrtTex(n)}}{${A}}`}$`, value: Math.sqrt(n) / A }));
        items.push({ text: `$${D}$`, value: D });
        Object.assign(out, mcq(rng, items, { sort: true }));
      }
    }
    out.parts = {
      restate: `Hai nghiệm $x_1,x_2$ của phương trình $${eq}$ không nhất thiết phải tìm ra cụ thể; ta chỉ cần tính biểu thức $${askTex}$ từ tổng và tích hai nghiệm.`,
      given: [`Phương trình: $${eq}$, có $a=${A},\\ b=${B},\\ c=${C}$`, `Biệt thức $\\Delta=${D}>0$ nên có hai nghiệm phân biệt $x_1,x_2$`],
      ask: `giá trị của $${askTex}$.`,
      terms: ['$x_1,x_2$ là hai nghiệm của phương trình.', '$S=x_1+x_2$ là tổng hai nghiệm; $P=x_1x_2$ là tích hai nghiệm.'],
      knowledge: [
        { name: 'Định lý Viète', formula: 'x_1+x_2=-\\dfrac{b}{a},\\quad x_1x_2=\\dfrac{c}{a}', meaning: 'liên hệ giữa nghiệm và hệ số $a,b,c$ khi phương trình có hai nghiệm' },
      ],
      why: 'Biểu thức cần tính đối xứng theo $x_1,x_2$ nên viết được qua $S$ và $P$; như vậy không cần giải phương trình.',
      signs: 'Đề nói "gọi $x_1,x_2$ là hai nghiệm" và hỏi một biểu thức đối xứng → dùng Viète.',
      work: [`Trước hết tính $S=-\\dfrac{b}{a}=${S.tex()}$ và $P=\\dfrac{c}{a}=${P.tex()}$.`, ...work],
      check: ['Có thể giải ra hai nghiệm $x_1,x_2$ (số thập phân) rồi tính trực tiếp biểu thức để đối chiếu.'],
      casio: { guide: 'casio-quadratic', title: 'Giải phương trình bậc hai', note: 'Máy cho hai nghiệm; bạn lưu vào biến A, B rồi tính biểu thức để đối chiếu với kết quả Viète.' },
      recap: 'Viết biểu thức qua $S=x_1+x_2$ và $P=x_1x_2$, rồi thay $S=-b/a$, $P=c/a$.',
      mistakes: ['Nhầm $x_1+x_2=\\dfrac{b}{a}$ (quên dấu trừ).', 'Viết sai $x_1^2+x_2^2=S^2+2P$ (đúng là $S^2-2P$).', 'Quên kiểm tra phương trình có nghiệm ($\\Delta\\ge0$) trước khi dùng Viète.'],
    };
    out.finalMd = val ? `$${val.tex()}$` : `$${valTex}$`;
    out.hints = [`Tính $S=-b/a$ và $P=c/a$ trước.`, 'Biểu diễn biểu thức cần tính theo $S$ và $P$.'];
    return out;
  },
};

// ---------- 3. Parabol: trục, đỉnh, GTLN-GTNN, đi qua 3 điểm ----------
const parabola = {
  key: 'g10.parabola',
  grade: 10,
  lesson: 'g10-ham-bac-hai',
  problemType: 'parabol-dinh-truc',
  title: 'Parabol: trục đối xứng, đỉnh, giá trị lớn nhất / nhỏ nhất',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    if (level === 4) return parabolaThreePoints(rng, type);
    const a = rng.pick([1, 2, 3, -1, -2, -3]);
    const h = rng.int(-5, 5);
    const k = rng.int(-9, 9);
    // y = a(x-h)^2 + k
    const b = -2 * a * h;
    const c = a * h * h + k;
    const P = new Poly([c, b, a]);
    const fx = P.tex();
    let kind = level === 1 ? 'axis' : level === 2 ? 'vertex' : 'extreme';
    if (kind === 'axis' && h === 0) retry();
    // kiểm chứng: lấy mẫu để tìm điểm cực trị
    const f = num.f(P.expr());
    let bestX = 0,
      best = a > 0 ? Infinity : -Infinity;
    for (let i = -20000; i <= 20000; i++) {
      const x = i / 1000;
      const y = f(x);
      if ((a > 0 && y < best) || (a < 0 && y > best)) {
        best = y;
        bestX = x;
      }
    }
    const ok = closeTo(bestX, h, 1e-6) && closeTo(best, k, 1e-6);
    const ver = ok
      ? pass('tìm điểm thấp nhất/cao nhất của hàm số bằng lấy mẫu trên $[-20;20]$', `đỉnh tìm được ≈ (${bestX}; ${best}).`)
      : failv('lấy mẫu', 'không khớp');
    const out = { level, ver };
    const word = a > 0 ? 'nhỏ nhất' : 'lớn nhất';
    if (kind === 'axis') {
      out.stem = `Trục đối xứng của parabol $y=${fx}$ là đường thẳng`;
      if (type === 'short') {
        out.stem = `Parabol $y=${fx}$ có trục đối xứng là đường thẳng $x=x_0$. Tính $x_0$.`;
        Object.assign(out, short(h));
      } else {
        const items = [h, -h, h + 1, h - 1, b, -b].map((v, i) => ({ text: `$x=${v}$`, value: v, correct: i === 0 }));
        Object.assign(out, mcq(rng, items, { sort: true }));
      }
      out.finalMd = `$x=${h}$`;
    } else if (kind === 'vertex') {
      out.stem = `Tọa độ đỉnh $I$ của parabol $y=${fx}$ là`;
      if (type === 'short') {
        out.stem = `Parabol $y=${fx}$ có đỉnh $I(x_I;\\ y_I)$. Tính $x_I+y_I$.`;
        Object.assign(out, short(h + k));
      } else {
        const cands = [
          [h, k],
          [-h, k],
          [h, -k],
          [-h, -k],
          [h, c],
          [b, k],
        ];
        const items = cands.map((p, i) => ({ text: `$I${pointTex(p[0], p[1])}$`, correct: i === 0 }));
        Object.assign(out, mcq(rng, items));
      }
      out.finalMd = `$I${pointTex(h, k)}$`;
    } else {
      out.stem = `Giá trị ${word} của hàm số $y=${fx}$ bằng`;
      if (type === 'short') {
        out.stem = `Giá trị ${word} của hàm số $y=${fx}$ bằng bao nhiêu?`;
        Object.assign(out, short(k));
      } else {
        const items = [k, -k, c, h, k + 1, k - 1].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 }));
        Object.assign(out, mcq(rng, items, { sort: true }));
      }
      out.finalMd = `$${k}$`;
    }
    const delta = b * b - 4 * a * c;
    out.parts = {
      restate: `Cho hàm số bậc hai $y=${fx}$ có đồ thị là một parabol. ${kind === 'axis' ? 'Tìm đường thẳng chia parabol thành hai nửa đối xứng.' : kind === 'vertex' ? 'Tìm điểm cao nhất hoặc thấp nhất của parabol.' : `Tìm giá trị ${word} mà $y$ có thể đạt được.`}`,
      given: [`Hàm số $y=ax^2+bx+c$ với $a=${a},\\ b=${b},\\ c=${c}$`],
      ask: kind === 'axis' ? 'phương trình trục đối xứng.' : kind === 'vertex' ? 'tọa độ đỉnh $I$.' : `giá trị ${word} của hàm số.`,
      terms: ['**Parabol** là đồ thị của hàm số bậc hai $y=ax^2+bx+c$ $(a\\neq0)$.', '**Đỉnh** là điểm cao nhất (khi $a<0$) hoặc thấp nhất (khi $a>0$) của parabol.', '**Trục đối xứng** là đường thẳng đứng đi qua đỉnh.'],
      knowledge: [
        { name: 'Hoành độ đỉnh / trục đối xứng', formula: 'x_I=-\\dfrac{b}{2a}', meaning: 'đường thẳng $x=x_I$ là trục đối xứng' },
        { name: 'Tung độ đỉnh', formula: 'y_I=-\\dfrac{\\Delta}{4a}\\ \\ (\\Delta=b^2-4ac)', meaning: 'hoặc thay $x_I$ vào hàm số' },
        { name: 'Chiều của parabol', formula: 'a>0:\\ \\text{bề lõm lên};\\ a<0:\\ \\text{bề lõm xuống}', meaning: 'quyết định đỉnh là điểm thấp nhất hay cao nhất' },
      ],
      why: 'Mọi thông tin về đỉnh và trục của parabol đều tính được từ ba hệ số $a,b,c$.',
      signs: 'Đề hỏi "đỉnh", "trục đối xứng", "giá trị lớn nhất/nhỏ nhất" của hàm số bậc hai.',
      work: [
        `Hoành độ đỉnh: $x_I=-\\dfrac{b}{2a}=-\\dfrac{${core.par(b)}}{2\\cdot${core.par(a)}}=${h}$.`,
        ...(kind !== 'axis'
          ? [`Tung độ đỉnh: thay $x=${h}$ vào hàm số: $y_I=${a}\\cdot${core.par(h)}^2${core.signedTex(b)}\\cdot${core.par(h)}${core.signedTex(c)}=${k}$. (Cũng có thể dùng $y_I=-\\dfrac{\\Delta}{4a}=-\\dfrac{${delta}}{${4 * a}}=${k}$.)`]
          : []),
        ...(kind === 'extreme'
          ? [`Vì $a=${a}${a > 0 ? '>0' : '<0'}$ nên parabol có bề lõm ${a > 0 ? 'hướng lên' : 'hướng xuống'}, đỉnh là điểm ${a > 0 ? 'thấp nhất' : 'cao nhất'}. Vậy giá trị ${word} là $y_I=${k}$, đạt tại $x=${h}$.`]
          : []),
        kind === 'axis' ? `Vậy trục đối xứng là đường thẳng $x=${h}$.` : kind === 'vertex' ? `Vậy đỉnh là $I${pointTex(h, k)}$.` : '',
      ].filter(Boolean),
      check: [`Kiểm tra bằng cách thử hai điểm đối xứng qua $x=${h}$: $y(${h - 1})=y(${h + 1})=${a + k}$.`],
      casio: { guide: 'casio-table', title: 'Bảng giá trị hàm số', note: 'Lập bảng giá trị quanh $x_I$ để thấy $y$ nhỏ nhất/lớn nhất tại đâu.' },
      recap: 'Tìm $x_I=-b/(2a)$, thay vào hàm số để được $y_I$; dấu của $a$ cho biết là GTLN hay GTNN.',
      mistakes: ['Quên dấu trừ: $x_I=-\\dfrac{b}{2a}$.', 'Nhầm GTLN với GTNN (nhìn dấu của $a$).', 'Tính $y_I$ sai do thay $x_I$ âm mà không đặt trong ngoặc.'],
    };
    out.hints = ['Tính hoành độ đỉnh $x_I=-b/(2a)$.', 'Thay $x_I$ vào hàm số để tìm tung độ đỉnh.'];
    return out;
  },
};

function parabolaThreePoints(rng, type) {
  const a = rng.pick([1, 2, -1, -2, 3]);
  const b = rng.int(-5, 5);
  const c = rng.int(-6, 6);
  const f = (x) => a * x * x + b * x + c;
  const xs = [-1, 1, 2];
  const pts = xs.map((x) => [x, f(x)]);
  // giải hệ bằng khử Gauss (số thực) – cách độc lập với cách dựng
  const M = pts.map(([x, y]) => [x * x, x, 1, y]);
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    for (let r = 0; r < 3; r++) {
      if (r === i) continue;
      const t = M[r][i] / M[i][i];
      for (let cI = i; cI < 4; cI++) M[r][cI] -= t * M[i][cI];
    }
  }
  const sol = [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
  const ok = closeTo(sol[0], a, 1e-9) && closeTo(sol[1], b, 1e-9) && closeTo(sol[2], c, 1e-9);
  const T = a + 2 * b + 3 * c;
  const ver = ok
    ? pass('giải lại hệ 3 phương trình 3 ẩn bằng khử Gauss (số thực) và thay ngược 3 điểm', `a=${a}, b=${b}, c=${c}.`)
    : failv('khử Gauss', 'không khớp');
  const out = { level: 4, ver };
  out.stem = `Biết parabol $(P):\\ y=ax^2+bx+c$ đi qua ba điểm $A(${pts[0][0]};\\ ${pts[0][1]})$, $B(${pts[1][0]};\\ ${pts[1][1]})$, $C(${pts[2][0]};\\ ${pts[2][1]})$. Giá trị của $T=a+2b+3c$ bằng`;
  if (type === 'short') {
    out.stem = out.stem.replace('bằng', 'bằng bao nhiêu?').replace('bao nhiêu? ', 'bao nhiêu?');
    Object.assign(out, short(T));
  } else {
    const items = [T, T + 1, T - 1, a + b + c, -T, 2 * a + b + 3 * c].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 }));
    Object.assign(out, mcq(rng, items, { sort: true }));
  }
  const [e1, e2, e3] = pts.map(([x, y]) => `${x * x}a${x < 0 ? '-' : '+'}${Math.abs(x) === 1 ? '' : ''}${x < 0 ? Math.abs(x) === 1 ? 'b' : Math.abs(x) + 'b' : x === 1 ? 'b' : x + 'b'}+c=${y}`);
  out.parts = {
    restate: 'Parabol "đi qua" một điểm nghĩa là tọa độ điểm đó thỏa mãn phương trình parabol. Ba điểm cho ba phương trình để tìm ba số $a,b,c$.',
    given: [`$A(${pts[0][0]};${pts[0][1]})$, $B(${pts[1][0]};${pts[1][1]})$, $C(${pts[2][0]};${pts[2][1]})$ thuộc $(P)$`],
    ask: '$T=a+2b+3c$ — nên cần tìm đủ $a,b,c$.',
    terms: ['Điểm $M(x_0;y_0)$ thuộc đồ thị $y=f(x)$ khi $y_0=f(x_0)$.'],
    knowledge: [{ name: 'Điểm thuộc đồ thị', formula: 'y_0=ax_0^2+bx_0+c', meaning: 'thay tọa độ điểm vào hàm số' }],
    why: 'Có 3 ẩn $a,b,c$ nên cần đúng 3 phương trình; mỗi điểm cho một phương trình.',
    signs: 'Đề nói "parabol đi qua ba điểm" → lập hệ ba phương trình.',
    work: [
      `**Lập hệ.** Thay tọa độ từng điểm vào $y=ax^2+bx+c$:\n$$\\begin{cases} a-b+c=${pts[0][1]} & (A)\\\\ a+b+c=${pts[1][1]} & (B)\\\\ 4a+2b+c=${pts[2][1]} & (C)\\end{cases}$$`,
      `**Tìm $b$.** Lấy (B) trừ (A): $2b=${pts[1][1] - pts[0][1]}\\Rightarrow b=${b}$.`,
      `**Tìm $a$ và $c$.** Từ (B): $a+c=${pts[1][1] - b}$. Từ (C): $4a+c=${pts[2][1] - 2 * b}$. Trừ hai phương trình: $3a=${pts[2][1] - 2 * b - (pts[1][1] - b)}\\Rightarrow a=${a}$, suy ra $c=${c}$.`,
      `**Tính $T$.** $T=a+2b+3c=${a}+2\\cdot${core.par(b)}+3\\cdot${core.par(c)}=${T}$.`,
    ],
    check: [`Thử lại điểm $C$: $4a+2b+c=${4 * a}+${2 * b}+${c}=${f(2)}$ ✓.`],
    casio: { guide: 'casio-system2', title: 'Giải hệ phương trình', note: 'Máy có chế độ giải hệ 3 ẩn để đối chiếu giá trị $a,b,c$.' },
    recap: 'Thay tọa độ điểm vào hàm số → hệ phương trình → giải hệ → tính biểu thức đề yêu cầu.',
    mistakes: ['Sai dấu khi thay $x=-1$: $x^2=1$ nhưng $bx=-b$.', 'Tính $T$ nhưng nhầm hệ số của $b$ và $c$.'],
  };
  out.finalMd = `$T=${T}$`;
  out.hints = ['Thay tọa độ từng điểm vào hàm số để được 3 phương trình.', 'Trừ các phương trình để khử bớt ẩn.'];
  return out;
}

// ---------- 4. Bất phương trình bậc hai ----------
const quadIneq = {
  key: 'g10.quad_ineq',
  grade: 10,
  lesson: 'g10-bpt-bac-hai',
  problemType: 'giai-bpt-bac-hai',
  title: 'Giải bất phương trình bậc hai',
  types: ['mcq', 'short'],
  levels: [1, 2, 3],
  gen(rng, type, level) {
    let r1, r2;
    do {
      r1 = rng.int(-8, 8);
      r2 = rng.int(-8, 8);
    } while (r1 >= r2 || (type === 'short' && r2 - r1 < 3));
    let a = level === 1 ? 1 : rng.pick([1, -1, 2, -2]);
    let ops = level === 1 ? ['>', '<'] : ['>', '<', '≥', '≤'];
    let op = rng.pick(ops);
    // Mức 3 + short: cần tập nghiệm là đoạn giữa hai nghiệm (hữu hạn số nguyên)
    const between = (a > 0 && (op === '<' || op === '≤')) || (a < 0 && (op === '>' || op === '≥'));
    if (type === 'short') {
      if (!between) {
        a = -a; // đổi dấu a để tập nghiệm nằm giữa
      }
      // sau khi đổi dấu a, "between" đúng
    }
    const between2 = (a > 0 && (op === '<' || op === '≤')) || (a < 0 && (op === '>' || op === '≥'));
    const closed = op === '≥' || op === '≤';
    const P = Poly.fromRoots([r1, r2], a);
    const opTex = { '>': '>', '<': '<', '≥': '\\ge', '≤': '\\le' }[op];
    const stem0 = `$${P.tex()}${' ' + opTex} 0$`;
    const sets = {
      betweenOpen: `(${r1};\\ ${r2})`,
      betweenClosed: `[${r1};\\ ${r2}]`,
      outsideOpen: `(-\\infty;\\ ${r1})\\cup(${r2};\\ +\\infty)`,
      outsideClosed: `(-\\infty;\\ ${r1}]\\cup[${r2};\\ +\\infty)`,
    };
    const correctKey = between2 ? (closed ? 'betweenClosed' : 'betweenOpen') : closed ? 'outsideClosed' : 'outsideOpen';
    // kiểm chứng: lấy mẫu các điểm k/4 và so với tập nghiệm
    const inSet = (x) => {
      if (between2) return closed ? x >= r1 && x <= r2 : x > r1 && x < r2;
      return closed ? x <= r1 || x >= r2 : x < r1 || x > r2;
    };
    const holds = (x) => {
      const y = P.atN(x);
      return op === '>' ? y > 1e-12 : op === '<' ? y < -1e-12 : op === '≥' ? y >= -1e-12 : y <= 1e-12;
    };
    let okAll = true;
    for (let k = -240; k <= 240; k++) {
      const x = k / 4;
      if (inSet(x) !== holds(x)) {
        okAll = false;
        break;
      }
    }
    const intsCount = between2 ? (closed ? r2 - r1 + 1 : r2 - r1 - 1) : null;
    let okCount = true;
    if (type === 'short') {
      let cnt = 0;
      for (let x = -60; x <= 60; x++) if (holds(x)) cnt++;
      okCount = cnt === intsCount;
    }
    const ver = okAll && okCount ? pass('thử 481 điểm $x=k/4$ (với $k=-240..240$) vào bất phương trình và so với tập nghiệm', type === 'short' ? 'đếm vét cạn các số nguyên trong $[-60;60]$ khớp.' : '') : failv('lấy mẫu', 'không khớp');
    const out = { level, ver };
    if (type === 'short') {
      out.stem = `Số nghiệm nguyên của bất phương trình ${stem0} là bao nhiêu?`;
      Object.assign(out, short(intsCount));
      out.finalMd = `$${intsCount}$`;
    } else {
      out.stem = `Tập nghiệm của bất phương trình ${stem0} là`;
      const items = Object.keys(sets).map((k) => ({ text: `$${sets[k]}$`, correct: k === correctKey }));
      Object.assign(out, mcq(rng, items));
      out.finalMd = `$${sets[correctKey]}$`;
    }
    const fac = `${a === 1 ? '' : a === -1 ? '-' : a}(${core.linTex(1, -r1)})(${core.linTex(1, -r2)})`;
    out.parts = {
      restate: `Tìm tất cả các số $x$ sao cho $${P.tex()}$ ${op === '>' ? 'dương' : op === '<' ? 'âm' : op === '≥' ? 'không âm' : 'không dương'}.`,
      given: [`Tam thức $f(x)=${P.tex()}$ có $a=${a}$`, `Hai nghiệm của $f(x)=0$ là $x=${r1}$ và $x=${r2}$ (phân tích: $f(x)=${fac}$)`],
      ask: type === 'short' ? 'số nghiệm nguyên của bất phương trình.' : 'tập nghiệm của bất phương trình.',
      terms: ['**Tam thức bậc hai** là biểu thức $f(x)=ax^2+bx+c$ $(a\\neq0)$.', 'Dấu của $f(x)$ phụ thuộc vào vị trí của $x$ so với hai nghiệm.'],
      knowledge: [
        { name: 'Định lý về dấu tam thức bậc hai', formula: 'f(x)\\ \\text{cùng dấu}\\ a\\ \\text{khi}\\ x\\ \\text{ngoài hai nghiệm; trái dấu}\\ a\\ \\text{khi}\\ x\\ \\text{nằm giữa}', meaning: 'áp dụng khi $\\Delta>0$ có hai nghiệm $x_1<x_2$' },
      ],
      why: 'Tìm nghiệm của tam thức rồi lập bảng xét dấu để biết đoạn nào thỏa mãn.',
      signs: 'Đề cho dạng $ax^2+bx+c>0$, $<0$, $\\ge0$ hoặc $\\le0$.',
      work: [
        `**Tìm nghiệm của tam thức.** $f(x)=0\\iff x=${r1}$ hoặc $x=${r2}$.`,
        `**Xét dấu.** Vì $a=${a}${a > 0 ? '>0' : '<0'}$: $f(x)$ ${a > 0 ? 'dương' : 'âm'} khi $x$ nằm ngoài $[${r1};${r2}]$ và ${a > 0 ? 'âm' : 'dương'} khi $x$ nằm trong $(${r1};${r2})$.`,
        `**Chọn miền thỏa $${opTex}0$.** ${closed ? 'Dấu bằng được lấy nên hai đầu mút thuộc tập nghiệm.' : 'Không có dấu bằng nên hai đầu mút không thuộc tập nghiệm.'} Tập nghiệm là $${sets[correctKey]}$.`,
        ...(type === 'short' ? [`**Đếm số nguyên.** Các số nguyên thuộc tập nghiệm là ${closed ? `$${r1},${r1 + 1},\\dots,${r2}$` : `$${r1 + 1},\\dots,${r2 - 1}$`}, gồm **${intsCount}** số.`] : []),
      ],
      check: [`Thử một điểm: với $x=${between2 ? Math.floor((r1 + r2) / 2) : r2 + 1}$ thì $f(x)=${P.atN(between2 ? Math.floor((r1 + r2) / 2) : r2 + 1)}$, ${holds(between2 ? Math.floor((r1 + r2) / 2) : r2 + 1) ? 'thỏa' : 'không thỏa'} bất phương trình.`],
      casio: { guide: 'casio-quadratic', title: 'Giải phương trình bậc hai', note: 'Dùng máy tìm hai nghiệm của $f(x)=0$, sau đó tự xét dấu bằng kiến thức ở Bước 4.' },
      recap: 'Tìm nghiệm → xét dấu theo dấu của $a$ → chọn miền → để ý dấu bằng.',
      mistakes: ['Quên đổi chiều khi $a<0$.', 'Nhầm ngoặc tròn/vuông khi bất phương trình có dấu bằng.', 'Đếm sai số nguyên khi hai đầu mút bị loại.'],
    };
    out.hints = ['Tìm hai nghiệm của tam thức rồi xét dấu theo dấu của $a$.', 'Chú ý dấu bằng quyết định ngoặc tròn hay vuông.'];
    return out;
  },
};

// ---------- 5. Vectơ trong mặt phẳng tọa độ ----------
const TRIPLES = [
  [3, 4, 5],
  [5, 12, 13],
  [6, 8, 10],
  [8, 15, 17],
  [9, 12, 15],
  [7, 24, 25],
];
const vectorCoords = {
  key: 'g10.vector_coords',
  grade: 10,
  lesson: 'g10-toa-do-mat-phang',
  problemType: 'vecto-toa-do-oxy',
  title: 'Tọa độ vectơ trong mặt phẳng Oxy',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    if (level === 1) {
      const A = [rng.int(-6, 6), rng.int(-6, 6)];
      const B = [rng.int(-6, 6), rng.int(-6, 6)];
      const v = [B[0] - A[0], B[1] - A[1]];
      if (v[0] === 0 && v[1] === 0) retry();
      out.stem = `Trong mặt phẳng $Oxy$, cho $A(${A[0]};\\ ${A[1]})$ và $B(${B[0]};\\ ${B[1]})$. Tọa độ của vectơ $\\overrightarrow{AB}$ là`;
      out.ver = v[0] === B[0] - A[0] && v[1] === B[1] - A[1] && A[0] + v[0] === B[0] && A[1] + v[1] === B[1] ? pass('kiểm tra $A+\\overrightarrow{AB}=B$', 'cộng ngược lại được đúng điểm $B$.') : failv('A+AB=B', '');
      if (type === 'short') {
        out.stem = `Trong mặt phẳng $Oxy$, cho $A(${A[0]};\\ ${A[1]})$ và $B(${B[0]};\\ ${B[1]})$. Vectơ $\\overrightarrow{AB}=(m;\\ n)$. Tính $m+n$.`;
        Object.assign(out, short(v[0] + v[1]));
        out.finalMd = `$${v[0] + v[1]}$`;
      } else {
        const cands = [v, [-v[0], -v[1]], [A[0] + B[0], A[1] + B[1]], [v[0], -v[1]]];
        Object.assign(out, mcq(rng, cands.map((c, i) => ({ text: `$(${c[0]};\\ ${c[1]})$`, correct: i === 0 }))));
        out.finalMd = `$(${v[0]};\\ ${v[1]})$`;
      }
      out.parts = {
        restate: 'Vectơ $\\overrightarrow{AB}$ là mũi tên đi từ điểm $A$ đến điểm $B$. Ta cần tìm "độ dịch" theo trục hoành và trục tung.',
        given: [`$A(${A[0]};${A[1]})$`, `$B(${B[0]};${B[1]})$`],
        ask: 'tọa độ $\\overrightarrow{AB}$.',
        terms: ['**Tọa độ vectơ** $(m;n)$: $m$ là độ dịch theo chiều ngang, $n$ là độ dịch theo chiều dọc.'],
        knowledge: [{ name: 'Tọa độ vectơ từ hai điểm', formula: '\\overrightarrow{AB}=(x_B-x_A;\\ y_B-y_A)', meaning: '"đầu trừ đuôi": tọa độ điểm cuối trừ điểm đầu' }],
        why: 'Công thức "điểm cuối trừ điểm đầu" cho ngay tọa độ vectơ.',
        signs: 'Đề yêu cầu tọa độ của $\\overrightarrow{AB}$ khi biết tọa độ $A,B$.',
        work: [`$x_B-x_A=${A[0] < 0 ? B[0] + '-(' + A[0] + ')' : B[0] + '-' + A[0]}=${v[0]}$.`, `$y_B-y_A=${A[1] < 0 ? B[1] + '-(' + A[1] + ')' : B[1] + '-' + A[1]}=${v[1]}$.`, `Vậy $\\overrightarrow{AB}=(${v[0]};\\ ${v[1]})$${type === 'short' ? `, nên $m+n=${v[0] + v[1]}$` : ''}.`],
        check: ['Cộng ngược lại: $A+\\overrightarrow{AB}$ phải ra điểm $B$.'],
        casio: { note: 'Phép tính chỉ gồm trừ số, có thể tính nhẩm hoặc dùng máy để kiểm tra từng phép trừ.' },
        recap: '"Đầu trừ đuôi": lấy tọa độ điểm cuối trừ tọa độ điểm đầu.',
        mistakes: ['Lấy $A-B$ thay vì $B-A$ (ra vectơ ngược hướng).', 'Cộng tọa độ hai điểm thay vì trừ.'],
      };
      out.hints = ['Dùng "đầu trừ đuôi".', `$x_B-x_A$ và $y_B-y_A$.`];
      return out;
    }
    if (level === 2) {
      const t = rng.pick(TRIPLES);
      const dx = rng.sign() * t[0];
      const dy = rng.sign() * t[1];
      const swap = rng.bool();
      const A = [rng.int(-5, 5), rng.int(-5, 5)];
      const v = swap ? [dy, dx] : [dx, dy];
      const B = [A[0] + v[0], A[1] + v[1]];
      const len = t[2];
      const useSqrt = type === 'mcq' && rng.bool(0.5);
      let L2 = v[0] * v[0] + v[1] * v[1];
      out.stem = `Trong mặt phẳng $Oxy$, cho $A(${A[0]};\\ ${A[1]})$ và $B(${B[0]};\\ ${B[1]})$. Độ dài đoạn thẳng $AB$ bằng`;
      const d = Math.hypot(B[0] - A[0], B[1] - A[1]);
      out.ver = closeTo(d, len, 1e-12) && L2 === len * len ? pass('tính khoảng cách bằng hàm $\\text{hypot}$ (số thực)', `$AB=${len}$.`) : failv('hypot', '');
      if (type === 'short') {
        Object.assign(out, short(len));
      } else {
        Object.assign(out, mcq(rng, [len, len + 1, len - 1, len * len, len + 2, len - 2].map((x, i) => ({ text: `$${x}$`, value: x, correct: i === 0 })), { sort: true }));
      }
      out.finalMd = `$${len}$`;
      out.parts = {
        restate: 'Độ dài $AB$ là khoảng cách giữa hai điểm $A$ và $B$ trên mặt phẳng.',
        given: [`$A(${A[0]};${A[1]})$`, `$B(${B[0]};${B[1]})$`],
        ask: 'độ dài $AB$.',
        terms: ['**Độ dài vectơ** $|\\overrightarrow{AB}|$ bằng độ dài đoạn $AB$.'],
        knowledge: [
          { name: 'Độ dài đoạn thẳng', formula: 'AB=\\sqrt{(x_B-x_A)^2+(y_B-y_A)^2}', meaning: 'chính là định lý Pythagore áp dụng cho độ dịch ngang và dọc' },
        ],
        why: 'Độ dịch ngang và độ dịch dọc là hai cạnh góc vuông; $AB$ là cạnh huyền.',
        signs: 'Đề hỏi khoảng cách giữa hai điểm hoặc độ dài vectơ.',
        work: [
          `Độ dịch ngang: $x_B-x_A=${v[0]}$; độ dịch dọc: $y_B-y_A=${v[1]}$.`,
          `$AB=\\sqrt{${core.par(v[0])}^2+${core.par(v[1])}^2}=\\sqrt{${v[0] * v[0]}+${v[1] * v[1]}}=\\sqrt{${L2}}=${len}$.`,
        ],
        check: [`Kiểm tra bộ ba Pythagore: $${t[0]}^2+${t[1]}^2=${t[2]}^2$.`],
        casio: { guide: 'casio-eval', title: 'Tính giá trị biểu thức', note: 'Nhập $\\sqrt{(x_B-x_A)^2+(y_B-y_A)^2}$ để kiểm tra.' },
        recap: 'Lấy hiệu tọa độ, bình phương, cộng lại rồi khai căn.',
        mistakes: ['Quên khai căn (để nguyên $AB^2$).', 'Bình phương hiệu sai dấu khi hiệu âm: $(-3)^2=9$.'],
      };
      out.hints = ['Tính $x_B-x_A$ và $y_B-y_A$.', 'Dùng công thức khoảng cách (Pythagore).'];
      return out;
    }
    if (level === 3) {
      // a ⟂ b: tìm m
      const q = rng.pick([1, 2, 3, 4, -1, -2, -3]);
      const p = rng.nonzero(-5, 5);
      const r = q * rng.nonzero(-4, 4);
      const m = (-p * r) / q;
      if (!Number.isInteger(m) || m === 0) retry();
      out.stem = `Trong mặt phẳng $Oxy$, cho hai vectơ $\\vec{a}=(${r};\\ m)$ và $\\vec{b}=(${p};\\ ${q})$. Tìm $m$ để $\\vec{a}\\perp\\vec{b}$.`;
      out.ver = r * p + m * q === 0 ? pass('thay $m$ vào tích vô hướng $\\vec a\\cdot\\vec b$', 'kết quả bằng 0.') : failv('tích vô hướng', '');
      if (type === 'short') Object.assign(out, short(m));
      else Object.assign(out, mcq(rng, [m, -m, m + 1, m - 1, (p * r) / q + 1, r * q].map((x, i) => ({ text: `$m=${x}$`, value: x, correct: i === 0 })), { sort: true }));
      out.finalMd = `$m=${m}$`;
      out.parts = {
        restate: 'Hai vectơ vuông góc khi tích vô hướng của chúng bằng $0$.',
        given: [`$\\vec a=(${r};m)$`, `$\\vec b=(${p};${q})$`, '$\\vec a\\perp\\vec b$'],
        ask: 'giá trị của $m$.',
        terms: ['**Tích vô hướng** của $\\vec a=(a_1;a_2)$ và $\\vec b=(b_1;b_2)$ là $\\vec a\\cdot\\vec b=a_1b_1+a_2b_2$ (một số, không phải vectơ).', '$\\vec a\\perp\\vec b$ nghĩa là hai vectơ vuông góc.'],
        knowledge: [{ name: 'Điều kiện vuông góc', formula: '\\vec a\\perp\\vec b\\iff \\vec a\\cdot\\vec b=0', meaning: 'góc giữa hai vectơ bằng $90^\\circ$ thì $\\cos 90^\\circ=0$' }],
        why: 'Vì điều kiện vuông góc chuyển thành một phương trình bậc nhất theo $m$.',
        signs: 'Đề có "vuông góc" ($\\perp$) và có tham số $m$ trong tọa độ.',
        work: [`$\\vec a\\cdot\\vec b=${r}\\cdot${core.par(p)}+m\\cdot${core.par(q)}=${r * p}${q < 0 ? '' : '+'}${q}m$.`, `Cho $\\vec a\\cdot\\vec b=0$: $${r * p}${q < 0 ? '' : '+'}${q}m=0\\Rightarrow m=${m}$.`],
        check: [`Thay lại: $${r}\\cdot${core.par(p)}+(${m})\\cdot${core.par(q)}=${r * p + m * q}$ ✓.`],
        casio: { guide: 'casio-vector', title: 'Vectơ', note: 'Có thể tính tích vô hướng để kiểm tra khi đã biết $m$.' },
        recap: 'Vuông góc ⇔ tích vô hướng bằng 0 ⇒ giải phương trình theo $m$.',
        mistakes: ['Nhầm tích vô hướng với "nhân từng tọa độ" rồi giữ lại cả hai kết quả.', 'Sai dấu khi nhân với số âm.'],
      };
      out.hints = ['Viết $\\vec a\\cdot\\vec b$ theo $m$.', 'Cho tích vô hướng bằng $0$.'];
      return out;
    }
    // level 4: hình bình hành
    const A = [rng.int(-6, 6), rng.int(-6, 6)];
    const B = [rng.int(-6, 6), rng.int(-6, 6)];
    const C = [rng.int(-6, 6), rng.int(-6, 6)];
    const cross = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if (cross === 0) retry();
    const D = [A[0] + C[0] - B[0], A[1] + C[1] - B[1]];
    const mid1 = [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2];
    const mid2 = [(B[0] + D[0]) / 2, (B[1] + D[1]) / 2];
    const ABv = [B[0] - A[0], B[1] - A[1]];
    const DCv = [C[0] - D[0], C[1] - D[1]];
    out.ver = mid1[0] === mid2[0] && mid1[1] === mid2[1] && ABv[0] === DCv[0] && ABv[1] === DCv[1] ? pass('kiểm tra $\\overrightarrow{AB}=\\overrightarrow{DC}$ và trung điểm $AC$ trùng trung điểm $BD$', '') : failv('hình bình hành', '');
    out.stem = `Trong mặt phẳng $Oxy$, cho ba điểm $A(${A[0]};\\ ${A[1]})$, $B(${B[0]};\\ ${B[1]})$, $C(${C[0]};\\ ${C[1]})$. Điểm $D(x_D;\\ y_D)$ sao cho $ABCD$ là hình bình hành. Tính $x_D+y_D$.`;
    if (type === 'short') Object.assign(out, short(D[0] + D[1]));
    else {
      out.stem = `Trong mặt phẳng $Oxy$, cho ba điểm $A(${A[0]};\\ ${A[1]})$, $B(${B[0]};\\ ${B[1]})$, $C(${C[0]};\\ ${C[1]})$. Tọa độ điểm $D$ để $ABCD$ là hình bình hành là`;
      const cands = [D, [A[0] + B[0] - C[0], A[1] + B[1] - C[1]], [B[0] + C[0] - A[0], B[1] + C[1] - A[1]], [-D[0], -D[1]], [D[0] + 1, D[1]]];
      Object.assign(out, mcq(rng, cands.map((c, i) => ({ text: `$D(${c[0]};\\ ${c[1]})$`, correct: i === 0 }))));
    }
    out.finalMd = type === 'short' ? `$${D[0] + D[1]}$` : `$D(${D[0]};\\ ${D[1]})$`;
    out.parts = {
      restate: 'Tứ giác $ABCD$ là hình bình hành khi hai cạnh đối bằng nhau và song song, tức là $\\overrightarrow{AB}=\\overrightarrow{DC}$.',
      given: [`$A(${A[0]};${A[1]})$, $B(${B[0]};${B[1]})$, $C(${C[0]};${C[1]})$`, '$ABCD$ là hình bình hành (các đỉnh theo thứ tự $A,B,C,D$)'],
      ask: type === 'short' ? '$x_D+y_D$.' : 'tọa độ điểm $D$.',
      terms: ['**Hình bình hành** $ABCD$: $AB\\parallel DC$ và $AB=DC$ (cùng hướng) nên $\\overrightarrow{AB}=\\overrightarrow{DC}$.'],
      knowledge: [
        { name: 'Điều kiện hình bình hành', formula: '\\overrightarrow{AB}=\\overrightarrow{DC}', meaning: 'hai vectơ bằng nhau khi các tọa độ tương ứng bằng nhau' },
        { name: 'Tọa độ vectơ', formula: '\\overrightarrow{AB}=(x_B-x_A;\\ y_B-y_A)', meaning: 'điểm cuối trừ điểm đầu' },
      ],
      why: 'Biến điều kiện hình học thành hai phương trình về tọa độ của $D$.',
      signs: 'Đề có "hình bình hành" và biết tọa độ ba đỉnh.',
      work: [
        `$\\overrightarrow{AB}=(${ABv[0]};\\ ${ABv[1]})$ và $\\overrightarrow{DC}=(${C[0]}-x_D;\\ ${C[1]}-y_D)$.`,
        `Từ $\\overrightarrow{AB}=\\overrightarrow{DC}$: $${C[0]}-x_D=${ABv[0]}\\Rightarrow x_D=${D[0]}$; $${C[1]}-y_D=${ABv[1]}\\Rightarrow y_D=${D[1]}$.`,
        `Vậy $D(${D[0]};\\ ${D[1]})$${type === 'short' ? `, suy ra $x_D+y_D=${D[0] + D[1]}$` : ''}.`,
      ],
      check: [`Trung điểm $AC$ là $(${mid1[0]};${mid1[1]})$ trùng trung điểm $BD$ ✓ (hai đường chéo cắt nhau tại trung điểm mỗi đường).`],
      casio: { note: 'Chỉ gồm các phép cộng trừ số nguyên; dùng máy nếu cần kiểm tra phép tính.' },
      recap: 'Hình bình hành $ABCD$ ⇒ $\\overrightarrow{AB}=\\overrightarrow{DC}$ ⇒ $D=A+C-B$.',
      mistakes: ['Nhầm thứ tự đỉnh: $ABCD$ nên $D$ đối diện $B$, không phải $D=B+C-A$.', 'Sai dấu khi lấy $x_D=x_A+x_C-x_B$.'],
    };
    out.hints = ['Dùng $\\overrightarrow{AB}=\\overrightarrow{DC}$.', 'So sánh từng tọa độ để tìm $x_D,y_D$.'];
    return out;
  },
};

// ---------- 6. Hệ phương trình bậc nhất hai ẩn ----------
const system2 = {
  key: 'g10.system2',
  grade: 10,
  lesson: 'g10-he-pt',
  problemType: 'he-pt-bac-nhat-2-an',
  title: 'Hệ phương trình bậc nhất hai ẩn',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    if (level === 4) return system2Param(rng, type);
    let x, y, a1, b1, a2, b2, word = null;
    do {
      x = rng.int(-6, 8);
      y = rng.int(-6, 8);
      const R = level === 1 ? 3 : 6;
      a1 = rng.nonzero(-R, R);
      b1 = rng.nonzero(-R, R);
      a2 = rng.nonzero(-R, R);
      b2 = rng.nonzero(-R, R);
      if (level === 3) {
        x = rng.int(2, 12);
        y = rng.int(2, 12);
        a1 = rng.int(1, 5);
        b1 = rng.int(1, 5);
        a2 = rng.int(1, 5);
        b2 = rng.int(1, 5);
      }
    } while (a1 * b2 - a2 * b1 === 0 || (level >= 1 && Math.abs(a1 * b2 - a2 * b1) > 30));
    const c1 = a1 * x + b1 * y;
    const c2 = a2 * x + b2 * y;
    const det = a1 * b2 - a2 * b1;
    // Kiểm chứng: Cramer (số thực) + thay ngược
    const dx = c1 * b2 - c2 * b1;
    const dy = a1 * c2 - a2 * c1;
    const ok = closeTo(dx / det, x, 1e-12) && closeTo(dy / det, y, 1e-12) && a1 * x + b1 * y === c1 && a2 * x + b2 * y === c2;
    out.ver = ok ? pass('giải lại bằng quy tắc Cramer và thay nghiệm vào cả hai phương trình', `$D=${det}$, $D_x=${dx}$, $D_y=${dy}$.`) : failv('Cramer', '');
    const eqTex = (a, b, c) => `${new Poly([0, a]).tex('x') === '0' ? '' : ''}${a === 1 ? 'x' : a === -1 ? '-x' : a + 'x'}${b < 0 ? '-' : '+'}${Math.abs(b) === 1 ? '' : Math.abs(b)}y=${c}`;
    let stemSys;
    if (level === 3) {
      // bài toán lời văn
      const items = rng.pick([
        ['bút', 'quyển vở', 'nghìn đồng'],
        ['kg cam', 'kg táo', 'nghìn đồng'],
        ['vé người lớn', 'vé trẻ em', 'nghìn đồng'],
      ]);
      word = items;
      stemSys = `Một cửa hàng bán ${items[0].startsWith('kg') ? items[0] : items[0]} và ${items[1]}. Mua ${a1} ${items[0]} và ${b1} ${items[1]} hết ${c1} ${items[2]}; mua ${a2} ${items[0]} và ${b2} ${items[1]} hết ${c2} ${items[2]}. `;
      if (type === 'short') stemSys += `Tổng giá của một ${items[0]} và một ${items[1]} là bao nhiêu ${items[2]}?`;
      else stemSys += `Giá của một ${items[0]} là bao nhiêu ${items[2]}?`;
      out.stem = stemSys.replace('kg cam', 'kg cam').replace(/ một kg/g, ' 1 kg');
      if (type === 'short') Object.assign(out, short(x + y));
      else Object.assign(out, mcq(rng, [x, y, x + y, x - y, x + 1, y + 1].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
      out.finalMd = type === 'short' ? `$${x + y}$` : `$${x}$`;
    } else {
      out.stem = `Nghiệm $(x;\\ y)$ của hệ phương trình $\\begin{cases}${eqTex(a1, b1, c1)}\\\\ ${eqTex(a2, b2, c2)}\\end{cases}$ là`;
      if (type === 'short') {
        out.stem = `Hệ phương trình $\\begin{cases}${eqTex(a1, b1, c1)}\\\\ ${eqTex(a2, b2, c2)}\\end{cases}$ có nghiệm duy nhất $(x;\\ y)$. Tính $x+y$.`;
        Object.assign(out, short(x + y));
        out.finalMd = `$${x + y}$`;
      } else {
        const cands = [
          [x, y],
          [y, x],
          [-x, y],
          [x, -y],
          [x + 1, y],
        ];
        Object.assign(out, mcq(rng, cands.map((c, i) => ({ text: `$(${c[0]};\\ ${c[1]})$`, correct: i === 0 }))));
        out.finalMd = `$(${x};\\ ${y})$`;
      }
    }
    const sysLatex = `\\begin{cases}${eqTex(a1, b1, c1)}&(1)\\\\ ${eqTex(a2, b2, c2)}&(2)\\end{cases}`;
    out.parts = {
      restate: word
        ? `Gọi $x$ là giá của một ${word[0]} và $y$ là giá của một ${word[1]}; từ đề lập được hệ hai phương trình hai ẩn.`
        : 'Tìm cặp số $(x;y)$ thỏa mãn đồng thời cả hai phương trình.',
      given: word ? [`${a1} ${word[0]} + ${b1} ${word[1]} = ${c1}`, `${a2} ${word[0]} + ${b2} ${word[1]} = ${c2}`] : [`Hệ: $${sysLatex}$`],
      ask: word ? (type === 'short' ? 'tổng giá của một món mỗi loại.' : `giá của một ${word[0]}.`) : type === 'short' ? '$x+y$.' : 'nghiệm $(x;y)$ của hệ.',
      terms: ['**Hệ phương trình** là nhiều phương trình phải thỏa mãn cùng lúc.', '**Nghiệm** của hệ là cặp $(x;y)$ thỏa mãn cả hai phương trình.'],
      knowledge: [
        { name: 'Phương pháp cộng đại số', formula: '\\text{nhân hai vế để hai hệ số của một ẩn đối nhau/bằng nhau rồi cộng/trừ}', meaning: 'khử bớt một ẩn để còn phương trình một ẩn' },
      ],
      why: 'Khử một ẩn đưa hệ về phương trình bậc nhất một ẩn, rất dễ giải.',
      signs: 'Hai phương trình bậc nhất theo $x$ và $y$ cần giải cùng lúc.',
      work: [
        word ? `**Lập hệ phương trình.** $\\begin{cases}${eqTex(a1, b1, c1)}&(1)\\\\ ${eqTex(a2, b2, c2)}&(2)\\end{cases}$ với $x$ là giá một ${word[0]}, $y$ là giá một ${word[1]}.` : `Đặt hệ: $${sysLatex}$.`,
        `**Khử $y$.** Nhân (1) với ${Math.abs(b2)}${b2 < 0 ? ' (và đổi dấu cho phù hợp)' : ''}, nhân (2) với ${Math.abs(b1)}: để hệ số của $y$ trở nên đối nhau hoặc bằng nhau. Cụ thể ta tính định thức $D=a_1b_2-a_2b_1=${a1}\\cdot${core.par(b2)}-${core.par(a2)}\\cdot${core.par(b1)}=${det}$, và $D_x=c_1b_2-c_2b_1=${dx}$, $D_y=a_1c_2-a_2c_1=${dy}$ (đây là cách gọn tương đương với phương pháp cộng).`,
        `**Suy ra nghiệm.** $x=\\dfrac{D_x}{D}=\\dfrac{${dx}}{${det}}=${x}$, $y=\\dfrac{D_y}{D}=\\dfrac{${dy}}{${det}}=${y}$.`,
        word ? `Vậy giá một ${word[0]} là $${x}$ ${word[2]}, giá một ${word[1]} là $${y}$ ${word[2]}.` : `Vậy nghiệm của hệ là $(${x};\\ ${y})$.`,
      ],
      check: [`Thay $(x;y)=(${x};${y})$ vào (1): $${a1}\\cdot${core.par(x)}+${core.par(b1)}\\cdot${core.par(y)}=${c1}$ ✓. Vào (2): $${a2}\\cdot${core.par(x)}+${core.par(b2)}\\cdot${core.par(y)}=${c2}$ ✓.`],
      casio: { guide: 'casio-system2', title: 'Giải hệ phương trình', note: 'Nhập đúng các hệ số $a_1,b_1,c_1,a_2,b_2,c_2$ theo đúng thứ tự máy yêu cầu.' },
      recap: 'Khử một ẩn (cộng/trừ đại số hoặc thế) → giải phương trình một ẩn → thay lại tìm ẩn còn lại → thử lại.',
      mistakes: ['Nhân một vế mà quên nhân vế còn lại.', 'Sai dấu khi trừ hai phương trình.', 'Giải được $x$ nhưng quên tìm $y$.'],
    };
    out.hints = ['Khử một ẩn bằng cách làm cho hệ số của ẩn đó đối nhau.', 'Thay giá trị tìm được vào một phương trình để tìm ẩn còn lại.'];
    return out;
  },
};

function system2Param(rng, type) {
  // a1 x + b1 y = c1 ; a2 x + m y = c2 : vô nghiệm khi m = a2*b1/a1 và c2*a1 != c1*a2
  let a1, b1, a2, m, c1, c2, guard = 0;
  do {
    a1 = rng.pick([1, 2, 3]);
    b1 = rng.nonzero(-5, 5);
    a2 = rng.nonzero(-6, 6);
    m = (a2 * b1) / a1;
    c1 = rng.int(-6, 6);
    c2 = rng.int(-6, 6);
    guard++;
  } while ((!Number.isInteger(m) || m === 0 || c2 * a1 === c1 * a2 || a2 === a1 * 0 || guard < 0) && guard < 2000);
  if (!Number.isInteger(m) || m === 0 || c2 * a1 === c1 * a2) retry();
  const detOf = (mm) => a1 * mm - a2 * b1;
  let ok = detOf(m) === 0;
  // các m khác phải cho nghiệm duy nhất
  for (let mm = -40; mm <= 40; mm++) if (mm !== m && detOf(mm) === 0) ok = false;
  // nhất quán: với m, hệ vô nghiệm vì tỉ lệ hệ số bằng nhau nhưng vế phải không tỉ lệ
  ok = ok && c2 * a1 !== c1 * a2;
  const out = { level: 4 };
  out.ver = ok ? pass('xét định thức $D=a_1m-a_2b_1$ cho $m\\in[-40;40]$ và kiểm tra tính nhất quán của vế phải', `chỉ $m=${m}$ làm $D=0$ và hệ mâu thuẫn.`) : failv('định thức', '');
  const e1 = `${a1 === 1 ? '' : a1}x${b1 < 0 ? '-' : '+'}${Math.abs(b1) === 1 ? '' : Math.abs(b1)}y=${c1}`;
  const e2 = `${a2 === 1 ? '' : a2 === -1 ? '-' : a2}x+my=${c2}`;
  out.stem = `Tìm giá trị của tham số $m$ để hệ phương trình $\\begin{cases}${e1}\\\\ ${e2}\\end{cases}$ vô nghiệm.`;
  if (type === 'short') Object.assign(out, short(m));
  else Object.assign(out, mcq(rng, [m, -m, m + 1, m - 1, a2 + b1, c1].map((v, i) => ({ text: `$m=${v}$`, value: v, correct: i === 0 })), { sort: true }));
  out.finalMd = `$m=${m}$`;
  out.parts = {
    restate: 'Hệ vô nghiệm khi hai đường thẳng của hai phương trình song song nhưng không trùng nhau.',
    given: [`$(1):\\ ${e1}$`, `$(2):\\ ${e2}$`],
    ask: 'giá trị $m$ để hệ không có nghiệm nào.',
    terms: ['Mỗi phương trình bậc nhất hai ẩn là một đường thẳng. Hệ vô nghiệm ⇔ hai đường thẳng song song (không có điểm chung).'],
    knowledge: [{ name: 'Điều kiện vô nghiệm', formula: '\\dfrac{a_1}{a_2}=\\dfrac{b_1}{b_2}\\neq\\dfrac{c_1}{c_2}', meaning: 'hệ số của $x,y$ tỉ lệ nhưng vế phải không tỉ lệ (dùng khi các mẫu khác 0)' }],
    why: 'Bước đầu: cho định thức bằng 0 để tìm $m$ làm hệ không có nghiệm duy nhất; bước sau: loại trường hợp vô số nghiệm.',
    signs: 'Đề hỏi "vô nghiệm" cùng tham số $m$.',
    work: [
      `**Điều kiện hai hệ số tỉ lệ.** $a_1m-a_2b_1=0$: $${a1}\\cdot m-${core.par(a2)}\\cdot${core.par(b1)}=0\\Rightarrow m=${m}$.`,
      `**Loại trường hợp vô số nghiệm.** Với $m=${m}$, phương trình (2) có hệ số bằng $${a2 / a1}$ lần hệ số của (1) nhưng vế phải của (1) nhân với $${a2 / a1}$ được $${(c1 * a2) / a1}$, khác $${c2}$. Vậy hai đường thẳng song song và không trùng nhau.`,
      `Vậy hệ vô nghiệm khi $m=${m}$.`,
    ],
    check: [`Với $m=${m}$: nhân (1) với $${a2}/${a1}$ rồi trừ (2) được $0=${(c1 * a2) / a1 - c2}$ (vô lý) ⇒ vô nghiệm.`],
    casio: { note: 'Dạng có tham số nên giải bằng lập luận Toán; máy chỉ giúp thử một vài giá trị $m$.' },
    recap: 'Vô nghiệm ⇔ định thức $D=0$ và hệ mâu thuẫn (vế phải không tỉ lệ).',
    mistakes: ['Chỉ cho $D=0$ mà không kiểm tra trường hợp vô số nghiệm.', 'Nhầm "vô nghiệm" với "vô số nghiệm".'],
  };
  out.hints = ['Hai đường thẳng song song ⇒ hệ số $x$ và $y$ tỉ lệ.', 'Kiểm tra vế phải để chắc chắn không trùng nhau.'];
  return out;
}

// ---------- 7. Số đặc trưng của mẫu số liệu ----------
const stats = {
  key: 'g10.stats',
  grade: 10,
  lesson: 'g10-thong-ke',
  problemType: 'so-dac-trung-mau',
  title: 'Số đặc trưng của mẫu số liệu',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    const ns = level === 3 ? [4, 5, 8, 10] : level === 4 ? [8, 9, 10, 11, 12] : [5, 6, 7, 8, 10];
    const n = rng.pick(ns);
    let data;
    let kind = level === 1 ? 'mean' : level === 2 ? 'median' : level === 3 ? 'var' : 'iqr';
    if (kind === 'var') {
      // trung bình nguyên để phương sai là số thập phân hữu hạn
      const mean = rng.int(5, 12);
      data = [];
      let s = 0;
      for (let i = 0; i < n - 1; i++) {
        const v = mean + rng.int(-4, 4);
        data.push(v);
        s += v;
      }
      const last = mean * n - s;
      if (Math.abs(last - mean) > 5) retry();
      data.push(last);
    } else {
      data = Array.from({ length: n }, () => rng.int(1, 15));
    }
    if (kind === 'mean' && type === 'short') {
      const sum = data.reduce((a, b) => a + b, 0);
      if (!isFinite10(new Frac(sum, n))) retry();
    }
    const dataTex = rng.shuffle(data).join(';\\ ');
    const sortedD = data.slice().sort((a, b) => a - b);
    const sum = data.reduce((a, b) => a + b, 0);
    const mean = sum / n;
    const median = (arr) => {
      const m = arr.length;
      return m % 2 ? arr[(m - 1) / 2] : (arr[m / 2 - 1] + arr[m / 2]) / 2;
    };
    let value, desc, work = [], knowledge, terms, askText;
    if (kind === 'mean') {
      value = mean;
      askText = 'số trung bình cộng';
      desc = 'trung bình cộng';
      work = [`Cộng tất cả các số: $${data.join('+')}=${sum}$.`, `Chia cho số phần tử $n=${n}$: $\\bar x=\\dfrac{${sum}}{${n}}=${decTex(mean)}$.`];
      knowledge = [{ name: 'Số trung bình', formula: '\\bar x=\\dfrac{x_1+x_2+\\dots+x_n}{n}', meaning: '$n$ là số phần tử, $x_i$ là từng giá trị' }];
      terms = ['**Mẫu số liệu** là danh sách các giá trị thu thập được.', '**Số trung bình** là tổng chia cho số phần tử.'];
    } else if (kind === 'median') {
      value = median(sortedD);
      askText = 'số trung vị';
      desc = 'trung vị';
      work = [
        `Sắp xếp tăng dần: $${sortedD.join(';\\ ')}$.`,
        n % 2 ? `Có $n=${n}$ (lẻ) phần tử nên trung vị là số ở giữa, vị trí thứ $${(n + 1) / 2}$: $M_e=${decTex(value)}$.` : `Có $n=${n}$ (chẵn) phần tử nên trung vị là trung bình cộng hai số giữa (vị trí $${n / 2}$ và $${n / 2 + 1}$): $M_e=\\dfrac{${sortedD[n / 2 - 1]}+${sortedD[n / 2]}}{2}=${decTex(value)}$.`,
      ];
      knowledge = [{ name: 'Trung vị', formula: 'M_e', meaning: 'số đứng giữa dãy đã sắp xếp (nếu $n$ chẵn: trung bình hai số giữa)' }];
      terms = ['**Trung vị** chia dãy đã sắp thứ tự thành hai nửa có số phần tử bằng nhau.'];
    } else if (kind === 'var') {
      const sq = data.map((v) => (v - mean) * (v - mean));
      value = sq.reduce((a, b) => a + b, 0) / n;
      askText = 'phương sai';
      desc = 'phương sai';
      work = [
        `Số trung bình: $\\bar x=\\dfrac{${sum}}{${n}}=${decTex(mean)}$.`,
        `Tính bình phương độ lệch $(x_i-\\bar x)^2$: ${data.map((v) => `$(${v}-${mean})^2=${(v - mean) ** 2}$`).join('; ')}.`,
        `Cộng lại: $\\sum(x_i-\\bar x)^2=${sq.reduce((a, b) => a + b, 0)}$, chia cho $n=${n}$: $s^2=${decTex(value)}$.`,
      ];
      knowledge = [{ name: 'Phương sai', formula: 's^2=\\dfrac{1}{n}\\sum_{i=1}^{n}(x_i-\\bar x)^2', meaning: 'trung bình của bình phương độ lệch so với số trung bình; càng lớn dữ liệu càng phân tán' }];
      terms = ['**Phương sai** đo mức độ phân tán của dữ liệu quanh số trung bình.'];
    } else {
      // khoảng tứ phân vị
      const m = sortedD.length;
      const half = Math.floor(m / 2);
      const lower = sortedD.slice(0, half);
      const upper = sortedD.slice(m - half);
      const q1 = median(lower);
      const q2 = median(sortedD);
      const q3 = median(upper);
      value = q3 - q1;
      askText = 'khoảng tứ phân vị';
      desc = 'khoảng tứ phân vị';
      work = [
        `Sắp xếp tăng dần: $${sortedD.join(';\\ ')}$.`,
        `Trung vị $Q_2=${decTex(q2)}$. ${m % 2 ? 'Vì $n$ lẻ nên khi chia hai nửa ta **bỏ** số ở giữa.' : 'Vì $n$ chẵn nên chia đôi dãy thành hai nửa bằng nhau.'}`,
        `Nửa dưới: $${lower.join(';\\ ')}$ ⇒ $Q_1=${decTex(q1)}$. Nửa trên: $${upper.join(';\\ ')}$ ⇒ $Q_3=${decTex(q3)}$.`,
        `Khoảng tứ phân vị: $\\Delta_Q=Q_3-Q_1=${decTex(q3)}-${decTex(q1)}=${decTex(value)}$.`,
      ];
      knowledge = [{ name: 'Khoảng tứ phân vị', formula: '\\Delta_Q=Q_3-Q_1', meaning: '$Q_1$ là trung vị nửa dưới, $Q_3$ là trung vị nửa trên (khi $n$ lẻ, bỏ số trung vị)' }];
      terms = ['**Tứ phân vị** chia dãy đã sắp xếp thành 4 phần có số phần tử xấp xỉ bằng nhau: $Q_1,Q_2,Q_3$.'];
    }
    // Kiểm chứng bằng cách tính khác
    let alt;
    if (kind === 'mean') alt = data.reduce((a, b) => a + (b - 8) / n, 0) + 8; // tính qua độ lệch so với 8
    else if (kind === 'median') alt = (sortedD[Math.floor((n - 1) / 2)] + sortedD[Math.ceil((n - 1) / 2)]) / 2;
    else if (kind === 'var') alt = data.reduce((a, b) => a + b * b, 0) / n - mean * mean; // E[x^2]-mean^2
    else {
      const m = sortedD.length;
      const lo = sortedD.slice(0, Math.floor(m / 2));
      const hi = sortedD.slice(Math.ceil(m / 2));
      const md = (arr) => (arr.length % 2 ? arr[(arr.length - 1) / 2] : (arr[arr.length / 2 - 1] + arr[arr.length / 2]) / 2);
      alt = md(hi) - md(lo);
    }
    out.ver = closeTo(alt, value, 1e-9) ? pass('tính lại bằng công thức khác', kind === 'var' ? '$s^2=\\overline{x^2}-\\bar x^2$.' : kind === 'mean' ? 'qua độ lệch so với $8$.' : '') : failv('tính lại', `${alt} vs ${value}`);
    out.stem = `Cho mẫu số liệu: $${dataTex}$. Tìm ${askText} của mẫu số liệu này.`;
    if (type === 'short') {
      if (!isFinite10(F(Math.round(value * 1000), 1000))) retry();
      const rv = roundSafe(value, 2);
      if (rv === null || Math.abs(rv - value) > 1e-9) retry();
      Object.assign(out, short(value));
      out.finalMd = `$${decTex(value)}$`;
    } else {
      const cands = [value, value + 1, value - 1, value + 0.5, value * 2, mean === value ? value + 2 : mean];
      Object.assign(out, mcq(rng, cands.map((x, i) => ({ text: `$${decTex(x)}$`, value: x, correct: i === 0 })), { sort: true }));
      out.finalMd = `$${decTex(value)}$`;
    }
    out.parts = {
      restate: `Cho một danh sách $${n}$ số liệu. Hãy tính ${desc} của chúng.`,
      given: [`Mẫu số liệu gồm $n=${n}$ giá trị: $${dataTex}$`],
      ask: `${askText} của mẫu số liệu.`,
      terms,
      knowledge,
      why: kind === 'mean' ? 'Số trung bình cho biết giá trị "điển hình" của dữ liệu.' : kind === 'median' ? 'Trung vị không bị ảnh hưởng nhiều bởi giá trị quá lớn hoặc quá nhỏ.' : 'Đây là số đặc trưng đo độ phân tán của mẫu số liệu.',
      signs: `Đề yêu cầu "${askText}" của một mẫu số liệu.`,
      work,
      check: [kind === 'mean' ? 'Kết quả phải nằm giữa giá trị nhỏ nhất và lớn nhất của mẫu.' : kind === 'var' ? 'Phương sai luôn $\\ge0$; có thể kiểm tra bằng công thức $s^2=\\overline{x^2}-\\bar x^2$.' : 'Kiểm tra lại việc sắp xếp dãy theo thứ tự tăng dần.'],
      casio: { guide: 'casio-stats-1var', title: 'Thống kê một biến', note: 'Nhập dữ liệu vào bảng thống kê để máy cho $\\bar x$, độ lệch chuẩn $\\sigma$ (phương sai $=\\sigma^2$), trung vị và tứ phân vị.' },
      recap: kind === 'mean' ? 'Tổng chia số phần tử.' : kind === 'median' ? 'Sắp xếp rồi lấy số ở giữa.' : kind === 'var' ? 'Trung bình của bình phương độ lệch.' : 'Chia đôi dãy đã sắp xếp, lấy trung vị mỗi nửa rồi trừ.',
      mistakes: ['Quên sắp xếp trước khi tìm trung vị/tứ phân vị.', 'Chia cho $n-1$ thay vì $n$ (chương trình lớp 10 dùng $n$).', 'Khi $n$ lẻ, quên bỏ số trung vị trước khi tìm $Q_1,Q_3$.'],
    };
    out.hints = ['Viết rõ công thức cần dùng.', 'Sắp xếp dữ liệu nếu đề hỏi trung vị hoặc tứ phân vị.'];
    return out;
  },
};

// ---------- 8. Đại số tổ hợp ----------
function permsCount(n, pred) {
  // đếm hoán vị của 0..n-1 thỏa pred (Heap, n<=8)
  const a = Array.from({ length: n }, (_, i) => i);
  let count = 0;
  const c = new Array(n).fill(0);
  if (pred(a)) count++;
  let i = 0;
  while (i < n) {
    if (c[i] < i) {
      if (i % 2 === 0) [a[0], a[i]] = [a[i], a[0]];
      else [a[c[i]], a[i]] = [a[i], a[c[i]]];
      if (pred(a)) count++;
      c[i]++;
      i = 0;
    } else {
      c[i] = 0;
      i++;
    }
  }
  return count;
}
function subsetsCount(n, k, pred) {
  let cnt = 0;
  for (let mask = 0; mask < 1 << n; mask++) {
    let bits = 0;
    for (let i = 0; i < n; i++) if (mask & (1 << i)) bits++;
    if (bits !== k) continue;
    if (pred(mask)) cnt++;
  }
  return cnt;
}
function pascal(n, k) {
  const t = [[1]];
  for (let i = 1; i <= n; i++) {
    t[i] = [1];
    for (let j = 1; j < i; j++) t[i][j] = t[i - 1][j - 1] + t[i - 1][j];
    t[i][i] = 1;
  }
  return t[n][k];
}
const combinatorics = {
  key: 'g10.combinatorics',
  grade: 10,
  lesson: 'g10-to-hop',
  problemType: 'hoan-vi-chinh-hop-to-hop',
  title: 'Hoán vị, chỉnh hợp, tổ hợp',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    let stem, value, work, wrongs, formula, ver, why, signs, mistakes, recap;
    let knowledge = [
      { name: 'Hoán vị', formula: 'P_n=n!', meaning: 'số cách xếp $n$ phần tử khác nhau vào $n$ vị trí (có phân biệt thứ tự)' },
      { name: 'Chỉnh hợp', formula: 'A_n^k=\\dfrac{n!}{(n-k)!}', meaning: 'chọn $k$ trong $n$ phần tử **có** xét thứ tự' },
      { name: 'Tổ hợp', formula: 'C_n^k=\\dfrac{n!}{k!(n-k)!}', meaning: 'chọn $k$ trong $n$ phần tử **không** xét thứ tự' },
    ];
    const terms = ['**$n!$** (giai thừa) $=1\\cdot2\\cdot3\\cdots n$.', 'Xét thứ tự nghĩa là đổi chỗ hai phần tử cho ta một cách khác.'];
    if (level === 1) {
      const kind = rng.pick(['C', 'A', 'P']);
      const n = rng.int(5, 10);
      const k = rng.int(2, Math.min(4, n - 1));
      if (kind === 'C') {
        value = comb(n, k);
        stem = `Giá trị của $C_{${n}}^{${k}}$ bằng`;
        ver = pascal(n, k) === value ? pass('tính lại bằng tam giác Pascal', `$C_{${n}}^{${k}}=${value}$.`) : failv('Pascal', '');
        work = [`$C_{${n}}^{${k}}=\\dfrac{${n}!}{${k}!\\cdot${n - k}!}=\\dfrac{${perm(n, k)}}{${fact(k)}}=${value}$ (rút gọn: $${n}!/${(n - k)}!=${perm(n, k)}$).`];
        wrongs = [perm(n, k), comb(n, k + 1), comb(n + 1, k), fact(k)];
      } else if (kind === 'A') {
        value = perm(n, k);
        stem = `Giá trị của $A_{${n}}^{${k}}$ bằng`;
        let alt = 1;
        for (let i = n; i > n - k; i--) alt *= i;
        ver = alt === value ? pass('nhân $k$ số liên tiếp giảm dần từ $n$', `$A_{${n}}^{${k}}=${value}$.`) : failv('', '');
        work = [`$A_{${n}}^{${k}}=\\dfrac{${n}!}{${n - k}!}=${Array.from({ length: k }, (_, i) => n - i).join('\\cdot')}=${value}$.`];
        wrongs = [comb(n, k), fact(k), perm(n, k - 1), perm(n + 1, k)];
      } else {
        const m = rng.int(4, 8);
        value = fact(m);
        stem = `Giá trị của $P_{${m}}=${m}!$ bằng`;
        let alt = 1;
        for (let i = 1; i <= m; i++) alt *= i;
        ver = alt === value ? pass('nhân lần lượt $1\\cdot2\\cdots m$', '') : failv('', '');
        work = [`$${m}!=${Array.from({ length: m }, (_, i) => m - i).join('\\cdot')}=${value}$.`];
        wrongs = [fact(m - 1), fact(m + 1), m * m, comb(m, 2)];
      }
      why = 'Chỉ cần nhận dạng đúng công thức rồi tính.';
      signs = 'Đề cho sẵn ký hiệu $P_n$, $A_n^k$ hoặc $C_n^k$.';
      mistakes = ['Nhầm $A_n^k$ với $C_n^k$ (thiếu chia cho $k!$).', 'Quên $0!=1$.'];
      recap = 'Hoán vị: $n!$; chỉnh hợp: $\\dfrac{n!}{(n-k)!}$; tổ hợp: $\\dfrac{n!}{k!(n-k)!}$.';
    } else if (level === 2) {
      const n = rng.int(6, 9);
      const kind = rng.pick(['pair', 'pick3', 'line']);
      if (kind === 'pair') {
        value = perm(n, 2);
        stem = `Một lớp có tổ gồm ${n} học sinh. Có bao nhiêu cách chọn ra 1 bạn làm tổ trưởng và 1 bạn làm tổ phó (hai bạn khác nhau)?`;
        const brute = subsetsCount(n, 2, () => true) * 2; // mỗi cặp có 2 cách phân vai
        ver = brute === value ? pass('đếm vét cạn: mỗi cặp 2 bạn có 2 cách phân vai', `${comb(n, 2)} cặp × 2 = ${value}.`) : failv('', '');
        work = [`Chọn tổ trưởng và tổ phó là chọn 2 bạn **có phân biệt vai trò** (đổi vai là cách khác) ⇒ chỉnh hợp chập 2 của ${n}.`, `$A_{${n}}^{2}=${n}\\cdot${n - 1}=${value}$.`];
        wrongs = [comb(n, 2), n * n, fact(n), perm(n, 3)];
        signs = 'Chọn có phân biệt vai trò (tổ trưởng/tổ phó).';
      } else if (kind === 'pick3') {
        value = comb(n, 3);
        stem = `Một tổ có ${n} học sinh. Có bao nhiêu cách chọn ra 3 bạn đi trực nhật (3 bạn có vai trò như nhau)?`;
        ver = subsetsCount(n, 3, () => true) === value ? pass('đếm vét cạn tất cả tập con 3 phần tử', `${value} cách.`) : failv('', '');
        work = [`Chọn 3 bạn **không phân biệt thứ tự** ⇒ tổ hợp chập 3 của ${n}.`, `$C_{${n}}^{3}=\\dfrac{${n}!}{3!\\cdot${n - 3}!}=\\dfrac{${n}\\cdot${n - 1}\\cdot${n - 2}}{6}=${value}$.`];
        wrongs = [perm(n, 3), fact(n), comb(n, 2), n * 3];
        signs = 'Chọn một nhóm, các bạn trong nhóm có vai trò như nhau.';
      } else {
        const m = Math.min(n, 7);
        value = fact(m);
        stem = `Có bao nhiêu cách xếp ${m} học sinh khác nhau thành một hàng ngang?`;
        const b = permsCount(m, () => true);
        ver = b === value ? pass('liệt kê tất cả hoán vị bằng thuật toán Heap và đếm', `${value} hoán vị.`) : failv('', '');
        work = [`Mỗi cách xếp là một hoán vị của ${m} học sinh.`, `Số cách: $${m}!=${value}$.`];
        wrongs = [fact(m - 1), comb(m, 2), m * m, fact(m + 1)];
        signs = 'Xếp tất cả các phần tử vào một hàng.';
      }
      why = 'Phải xác định xem bài toán có xét thứ tự hay không để chọn đúng công thức.';
      mistakes = ['Nhầm giữa tổ hợp và chỉnh hợp.', 'Dùng $n!$ khi chỉ chọn một phần của các phần tử.'];
      recap = 'Có phân biệt vai trò/thứ tự → chỉnh hợp; không phân biệt → tổ hợp; xếp hết → hoán vị.';
    } else if (level === 3) {
      const boys = rng.int(4, 6);
      const girls = rng.int(3, 5);
      const n = boys + girls;
      const kind = rng.pick(['mix', 'atleast']);
      if (kind === 'mix') {
        value = comb(boys, 2) * comb(girls, 2);
        stem = `Một nhóm có ${boys} nam và ${girls} nữ. Có bao nhiêu cách chọn một đội gồm 2 nam và 2 nữ?`;
        const bm = (1 << boys) - 1;
        const cnt = subsetsCount(n, 4, (mask) => {
          let b = 0;
          for (let i = 0; i < boys; i++) if (mask & (1 << i)) b++;
          return b === 2;
        });
        ver = cnt === value ? pass('đếm vét cạn các tập 4 người có đúng 2 nam', `${value} cách.`) : failv('', '');
        work = [`Chọn 2 nam trong ${boys} nam: $C_{${boys}}^{2}=${comb(boys, 2)}$ cách.`, `Chọn 2 nữ trong ${girls} nữ: $C_{${girls}}^{2}=${comb(girls, 2)}$ cách.`, `Hai việc làm **liên tiếp và độc lập** nên nhân theo quy tắc nhân: $${comb(boys, 2)}\\cdot${comb(girls, 2)}=${value}$.`];
        wrongs = [comb(n, 4), comb(boys, 2) + comb(girls, 2), perm(boys, 2) * perm(girls, 2), comb(boys, 2) * girls];
        signs = 'Chọn theo nhóm (nam/nữ) với số lượng cố định ⇒ nhân các tổ hợp.';
      } else {
        const k = 3;
        value = comb(n, k) - comb(boys, k);
        stem = `Một nhóm có ${boys} nam và ${girls} nữ. Có bao nhiêu cách chọn 3 người sao cho có ít nhất 1 nữ?`;
        const cnt = subsetsCount(n, k, (mask) => {
          for (let i = boys; i < n; i++) if (mask & (1 << i)) return true;
          return false;
        });
        ver = cnt === value ? pass('đếm vét cạn các tập 3 người có ít nhất 1 nữ', `${value} cách.`) : failv('', '');
        work = [`**Cách gián tiếp.** "Có ít nhất 1 nữ" là phần bù của "không có nữ nào" (toàn nam).`, `Tổng số cách chọn 3 người: $C_{${n}}^{3}=${comb(n, 3)}$.`, `Số cách chọn 3 người toàn nam: $C_{${boys}}^{3}=${comb(boys, 3)}$.`, `Số cách thỏa đề: $${comb(n, 3)}-${comb(boys, 3)}=${value}$.`];
        wrongs = [comb(n, 3), comb(girls, 1) * comb(n - 1, 2), comb(boys, 3), comb(n, 3) + comb(boys, 3)];
        signs = 'Cụm "ít nhất" ⇒ lấy tổng trừ đi trường hợp trái ngược.';
      }
      why = 'Bài có điều kiện nên chia thành các việc nhỏ hoặc dùng phần bù.';
      mistakes = ['Dùng quy tắc cộng khi phải dùng quy tắc nhân (và ngược lại).', 'Chọn "1 nữ rồi 2 người còn lại tùy ý" sẽ đếm trùng.'];
      recap = 'Việc gồm nhiều giai đoạn → nhân; nhiều trường hợp loại trừ nhau → cộng; "ít nhất" → dùng phần bù.';
      knowledge.push({ name: 'Quy tắc nhân / cộng', formula: 'm\\cdot n\\ \\ /\\ \\ m+n', meaning: 'nhân khi làm liên tiếp các bước; cộng khi chia thành các trường hợp không giao nhau' });
    } else {
      const kind = rng.pick(['adjacent', 'even']);
      if (kind === 'adjacent') {
        const n = rng.int(5, 7);
        value = 2 * fact(n - 1);
        stem = `Có bao nhiêu cách xếp ${n} bạn thành một hàng ngang sao cho hai bạn An và Bình luôn đứng cạnh nhau?`;
        const cnt = permsCount(n, (a) => Math.abs(a.indexOf(0) - a.indexOf(1)) === 1);
        ver = cnt === value ? pass('liệt kê tất cả hoán vị và đếm các hoán vị có An, Bình cạnh nhau', `${value} cách.`) : failv('', '');
        work = [`**Ghép hai bạn thành một "khối".** Khi An và Bình đứng cạnh nhau ta xem họ là 1 phần tử. Lúc đó có $${n - 1}$ phần tử (1 khối + ${n - 2} bạn còn lại) xếp thành hàng: $${n - 1}!=${fact(n - 1)}$ cách.`, `**Hoán đổi trong khối.** Trong khối, An và Bình đổi chỗ được $2!=2$ cách.`, `Theo quy tắc nhân: $${fact(n - 1)}\\cdot2=${value}$ cách.`];
        wrongs = [fact(n - 1), fact(n), fact(n - 1) * 3, fact(n - 2) * 2];
        signs = 'Cụm "luôn đứng cạnh nhau" ⇒ kỹ thuật ghép khối (buộc dây).';
      } else {
        const digits = rng.pick([[1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 7], [0, 1, 2, 3, 4, 5]]);
        const evens = digits.filter((d) => d % 2 === 0);
        // số tự nhiên chẵn có 3 chữ số đôi một khác nhau
        let cnt = 0;
        for (const a of digits) for (const b of digits) for (const c of digits) if (a !== 0 && a !== b && b !== c && a !== c && c % 2 === 0) cnt++;
        value = cnt;
        stem = `Từ các chữ số $${digits.join(',')}$ lập được bao nhiêu số tự nhiên chẵn có 3 chữ số đôi một khác nhau?`;
        ver = pass('liệt kê mọi bộ 3 chữ số và đếm số thỏa điều kiện', `${cnt} số.`);
        let calc;
        if (digits.includes(0)) {
          const c0 = 1 * perm(digits.length - 1, 2);
          const cOther = (evens.length - 1) * (digits.length - 2) * (digits.length - 2);
          calc = [`**Trường hợp 1: chữ số hàng đơn vị là $0$.** Hai chữ số còn lại chọn từ ${digits.length - 1} chữ số khác: $A_{${digits.length - 1}}^{2}=${c0}$ số.`, `**Trường hợp 2: hàng đơn vị là $${evens.filter((e) => e !== 0).join('$ hoặc $')}$** (${evens.length - 1} cách). Hàng trăm khác $0$ và khác hàng đơn vị: ${digits.length - 2} cách; hàng chục: ${digits.length - 2} cách ⇒ $${evens.length - 1}\\cdot${digits.length - 2}\\cdot${digits.length - 2}=${cOther}$ số.`, `Tổng: $${c0}+${cOther}=${c0 + cOther}$.`];
          if (c0 + cOther !== cnt) retry();
        } else {
          const c1 = evens.length * perm(digits.length - 1, 2);
          calc = [`Chữ số hàng đơn vị chẵn: có ${evens.length} cách chọn.`, `Hai chữ số còn lại (hàng trăm, hàng chục) chọn từ ${digits.length - 1} chữ số còn lại và có xét thứ tự: $A_{${digits.length - 1}}^{2}=${perm(digits.length - 1, 2)}$.`, `Theo quy tắc nhân: $${evens.length}\\cdot${perm(digits.length - 1, 2)}=${c1}$ số.`];
          if (c1 !== cnt) retry();
        }
        work = calc;
        wrongs = [cnt + digits.length, cnt - evens.length, perm(digits.length, 3), comb(digits.length, 3)];
        signs = 'Lập số có điều kiện ⇒ chọn chữ số "khó" nhất trước (hàng đơn vị chẵn, chữ số đầu khác 0).';
      }
      why = 'Chọn vị trí bị ràng buộc trước để các lựa chọn sau không bị lặp.';
      mistakes = ['Quên hoán đổi bên trong khối.', 'Quên điều kiện chữ số đầu tiên khác 0.', 'Đếm trùng khi xét trường hợp chữ số 0.'];
      recap = 'Xử lý điều kiện ràng buộc trước, tách trường hợp rõ ràng, rồi dùng quy tắc nhân/cộng.';
    }
    out.stem = stem;
    out.ver = ver;
    if (type === 'short') Object.assign(out, short(value));
    else Object.assign(out, mcq(rng, [value, ...wrongs].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
    out.finalMd = `$${value}$`;
    out.parts = {
      restate: 'Bài toán đếm: cần biết có bao nhiêu cách thực hiện một công việc theo yêu cầu.',
      given: [stem],
      ask: 'số cách (một số nguyên dương).',
      terms,
      knowledge,
      why,
      signs: signs || 'Đề cho ký hiệu tổ hợp/chỉnh hợp.',
      work,
      check: ['Kết quả phải là một số nguyên dương và hợp lý về độ lớn (so sánh với tổng số cách không có điều kiện).'],
      casio: { guide: 'casio-combinatorics', title: 'Tổ hợp, chỉnh hợp, giai thừa', note: 'Dùng các phím $nCr$, $nPr$, $!$ để kiểm tra từng đại lượng thành phần.' },
      recap,
      mistakes,
    };
    out.hints = ['Hỏi: có xét thứ tự không? Có phải xếp hết không?', 'Tách thành các bước nhỏ rồi nhân hoặc cộng.'];
    return out;
  },
};

// ---------- 9. Phương trình chứa căn ----------
const sqrtEq = {
  key: 'g10.sqrt_equation',
  grade: 10,
  lesson: 'g10-pt-quy-ve-bac-hai',
  problemType: 'pt-chua-can-bac-hai',
  title: 'Phương trình chứa căn bậc hai',
  types: ['mcq', 'short'],
  levels: [3, 4],
  gen(rng, type, level) {
    // √(x+p) = x - q ; hai nghiệm bình phương r1 (nhận), r2 (loại)
    let r1, r2, q, p, guard = 0;
    do {
      r1 = rng.int(-2, 9);
      r2 = rng.int(-6, 9);
      guard++;
    } while (((r1 + r2) % 2 === 0 || r1 === r2 || guard > 3000) && guard < 3000);
    if ((r1 + r2) % 2 === 0 || r1 === r2) retry();
    q = (r1 + r2 - 1) / 2;
    p = q * q - r1 * r2;
    if (!(r1 - q >= 0 && r2 - q < 0)) retry();
    if (r1 + p < 0) retry();
    const lhs = p === 0 ? '\\sqrt{x}' : `\\sqrt{x${p < 0 ? '-' : '+'}${Math.abs(p)}}`;
    const rhs = core.linTex(1, -q);
    const eq = `${lhs}=${rhs}`;
    // kiểm chứng: quét lưới tìm nghiệm của √(x+p) - (x-q) = 0 trên [-50, 50]
    const g = (x) => (x + p < 0 ? NaN : Math.sqrt(x + p) - (x - q));
    const sols = [];
    for (let i = -2000; i <= 2000; i++) {
      const x = i / 40;
      const y = g(x);
      const y2 = g((i + 1) / 40);
      if (Number.isFinite(y) && Number.isFinite(y2) && (Math.abs(y) < 1e-9 || y * y2 < 0)) sols.push(Math.abs(y) < 1e-9 ? x : x + 1 / 80);
    }
    const uniq = [];
    for (const s of sols) if (!uniq.some((u) => Math.abs(u - s) < 0.1)) uniq.push(s);
    const ok = uniq.length === 1 && Math.abs(uniq[0] - r1) < 0.05 && Math.abs(g(r1)) < 1e-9 && g(r2) !== 0;
    const ver = ok ? pass('quét lưới $x\\in[-50;50]$ bước $0{,}025$ tìm nghiệm của phương trình gốc, và thay lần lượt hai nghiệm của phương trình bình phương', `chỉ $x=${r1}$ là nghiệm của phương trình gốc; $x=${r2}$ bị loại.`) : failv('quét lưới', JSON.stringify(uniq));
    const out = { level, ver };
    out.stem = `Phương trình $${eq}$ có tập nghiệm là`;
    if (type === 'short') {
      out.stem = `Phương trình $${eq}$ có nghiệm duy nhất $x=x_0$. Tìm $x_0$.`;
      Object.assign(out, short(r1));
    } else {
      const sets = [[r1], [r2], [r1, r2], []];
      const txt = (s) => (s.length === 0 ? '$S=\\varnothing$' : `$S=\\{${s.join(';\\ ')}\\}$`);
      Object.assign(out, mcq(rng, [{ text: txt([r1]), correct: true }, { text: txt([r2]) }, { text: txt([r1, r2].sort((a, b) => a - b)) }, { text: txt([]) }, { text: txt([-r1]) }]));
    }
    out.finalMd = type === 'short' ? `$${r1}$` : `$S=\\{${r1}\\}$`;
    const B2 = -(2 * q + 1);
    const C2 = q * q - p;
    out.parts = {
      restate: 'Tìm số $x$ sao cho căn bậc hai của $x$ cộng một số bằng biểu thức ở vế phải.',
      given: [`Phương trình $${eq}$`],
      ask: 'nghiệm của phương trình (nhớ loại nghiệm "ngoại lai").',
      terms: ['**Điều kiện xác định:** biểu thức trong căn phải $\\ge0$.', '**Nghiệm ngoại lai** là nghiệm xuất hiện sau khi bình phương nhưng không thỏa phương trình ban đầu.'],
      knowledge: [{ name: 'Bình phương hai vế', formula: '\\sqrt{A}=B\\iff\\begin{cases}B\\ge0\\\\ A=B^2\\end{cases}', meaning: 'điều kiện $B\\ge0$ bắt buộc, vì căn bậc hai luôn không âm' }],
      why: 'Bình phương để mất dấu căn, nhưng phải đặt điều kiện $B\\ge0$ trước để không nhận nhầm nghiệm.',
      signs: 'Có căn bậc hai ở một vế và biểu thức bậc nhất ở vế còn lại.',
      work: [
        `**Điều kiện.** Vế trái là căn bậc hai nên không âm ⇒ vế phải phải $\\ge0$: $${rhs}\\ge0\\iff x\\ge${q}$.`,
        `**Bình phương hai vế.** $${p === 0 ? 'x' : `x${p < 0 ? '-' : '+'}${Math.abs(p)}`}=(${rhs})^2\\iff ${new Poly([C2, B2, 1]).tex()}=0$.`,
        ...quadSteps(1, B2, C2),
        `**Đối chiếu điều kiện $x\\ge${q}$.** Nghiệm $x=${r1}$ thỏa ($${r1}\\ge${q}$). Nghiệm $x=${r2}$ không thỏa ($${r2}<${q}$) nên bị loại.`,
        `Vậy phương trình có nghiệm duy nhất $x=${r1}$.`,
      ],
      check: [`Thay $x=${r1}$: vế trái $=\\sqrt{${r1 + p}}=${Math.sqrt(r1 + p)}$, vế phải $=${r1}-${core.par(q)}=${r1 - q}$ ✓.`, `Thay $x=${r2}$: vế phải $=${r2 - q}<0$ trong khi vế trái $\\ge0$ ⇒ loại.`],
      casio: { guide: 'casio-quadratic', title: 'Giải phương trình bậc hai', note: 'Máy chỉ giải phương trình bậc hai sau khi bình phương; bạn phải tự đối chiếu điều kiện để loại nghiệm ngoại lai.' },
      recap: 'Đặt điều kiện vế phải $\\ge0$ → bình phương → giải → loại nghiệm không thỏa điều kiện.',
      mistakes: ['Bình phương xong quên đối chiếu điều kiện nên nhận cả hai nghiệm.', 'Quên điều kiện biểu thức trong căn không âm.'],
    };
    out.hints = ['Đặt điều kiện vế phải không âm.', 'Bình phương hai vế rồi giải phương trình bậc hai, sau đó loại nghiệm.'];
    return out;
  },
};

// ---------- 10. Đúng / Sai về parabol ----------
const tfParabola = {
  key: 'g10.tf_parabola',
  grade: 10,
  lesson: 'g10-ham-bac-hai',
  problemType: 'dung-sai-ham-bac-hai',
  title: 'Đúng/Sai về hàm số bậc hai',
  types: ['tf'],
  levels: [2, 3],
  gen(rng, type, level) {
    const a = rng.pick([1, 2, -1, -2]);
    const h = rng.int(-4, 4);
    const k = rng.int(-8, 8);
    const b = -2 * a * h;
    const c = a * h * h + k;
    if (k === 0 || h === 0) retry();
    const P = new Poly([c, b, a]);
    const f = (x) => P.atN(x);
    const incPart = a > 0 ? '(h; +∞)' : '(-∞; h)';
    const slots = [
      {
        ok: `Parabol có đỉnh $I(${h};\\ ${k})$.`,
        bad: `Parabol có đỉnh $I(${-h};\\ ${k})$.`,
        why: `Đỉnh có hoành độ $x_I=-\\dfrac{b}{2a}=${h}$ và tung độ $y_I=${k}$.`,
        evalTruth: (isOk) => {
          const [hx, ky] = isOk ? [h, k] : [-h, k];
          // đỉnh là điểm thấp/cao nhất: f(hx)=ky và f gần hx không vượt
          return Math.abs(f(hx) - ky) < 1e-9 && f(hx + 0.01) * Math.sign(a) >= ky * Math.sign(a) && f(hx - 0.01) * Math.sign(a) >= ky * Math.sign(a);
        },
      },
      {
        ok: `Hàm số ${a > 0 ? 'đồng biến' : 'nghịch biến'} trên khoảng $(${h};\\ +\\infty)$.`,
        bad: `Hàm số ${a > 0 ? 'nghịch biến' : 'đồng biến'} trên khoảng $(${h};\\ +\\infty)$.`,
        why: `Vì $a=${a}${a > 0 ? '>0' : '<0'}$, hàm số ${a > 0 ? 'đồng biến' : 'nghịch biến'} bên phải đỉnh (với $x>${h}$).`,
        evalTruth: (isOk) => {
          const inc = f(h + 2) > f(h + 1);
          const claimInc = isOk ? a > 0 : a < 0; // ý nói "đồng biến" đúng khi...
          // ok: nói "đồng biến" nếu a>0, "nghịch biến" nếu a<0 → mệnh đề thật; bad ngược lại
          const saysIncreasing = isOk ? a > 0 : a < 0;
          return saysIncreasing === inc;
        },
      },
      {
        ok: `Parabol cắt trục tung tại điểm $(0;\\ ${c})$.`,
        bad: `Parabol cắt trục tung tại điểm $(0;\\ ${c === k ? -k : k})$.`,
        why: `Giao với trục tung: $x=0\\Rightarrow y=c=${c}$.`,
        evalTruth: (isOk) => Math.abs(f(0) - (isOk ? c : c === k ? -k : k)) < 1e-9,
      },
      {
        ok: `Giá trị ${a > 0 ? 'nhỏ nhất' : 'lớn nhất'} của hàm số bằng $${k}$.`,
        bad: `Giá trị ${a > 0 ? 'lớn nhất' : 'nhỏ nhất'} của hàm số bằng $${k}$.`,
        why: `Vì $a${a > 0 ? '>0' : '<0'}$ nên $y_I=${k}$ là giá trị ${a > 0 ? 'nhỏ nhất' : 'lớn nhất'}, hàm số không có giá trị ${a > 0 ? 'lớn nhất' : 'nhỏ nhất'}.`,
        evalTruth: (isOk) => {
          let mn = Infinity, mx = -Infinity;
          for (let x = -50; x <= 50; x += 0.01) {
            const y = f(x);
            if (y < mn) mn = y;
            if (y > mx) mx = y;
          }
          const claimsMin = isOk ? a > 0 : a < 0;
          return claimsMin ? Math.abs(mn - k) < 1e-6 : Math.abs(mx - k) < 1e-6;
        },
      },
    ];
    const t = tf(rng, slots);
    const ver = t.tfOk ? pass('kiểm tra từng ý bằng tính giá trị hàm số tại các điểm / lấy mẫu trên $[-50;50]$', '') : failv('kiểm tra từng ý', t.tfBad.join(', '));
    const out = { level, ver, statements: t.statements };
    out.stem = `Cho hàm số $y=${P.tex()}$ có đồ thị là parabol $(P)$. Xét tính đúng/sai của các mệnh đề sau:`;
    out.parts = {
      restate: 'Với mỗi mệnh đề (a), (b), (c), (d) hãy quyết định đúng hay sai một cách độc lập.',
      given: [`$y=${P.tex()}$ với $a=${a},\\ b=${b},\\ c=${c}$`],
      ask: 'xác định mệnh đề đúng/sai.',
      terms: ['Đồng biến: $x$ tăng thì $y$ tăng. Nghịch biến: $x$ tăng thì $y$ giảm.'],
      knowledge: [
        { name: 'Đỉnh', formula: 'x_I=-\\dfrac{b}{2a},\\ y_I=f(x_I)', meaning: 'điểm đổi chiều biến thiên' },
        { name: 'Giao Oy', formula: '(0;\\ c)', meaning: 'thay $x=0$' },
      ],
      why: 'Chuyển $y=ax^2+bx+c$ sang dạng $a(x-h)^2+k$ để đọc ngay đỉnh và chiều biến thiên.',
      signs: 'Đề cho một hàm bậc hai và nêu bốn nhận định.',
      work: [`$x_I=-\\dfrac{${core.par(b)}}{2\\cdot${core.par(a)}}=${h}$, $y_I=${k}$ nên đỉnh $I(${h};${k})$.`, ...t.statements.map((s, i) => `**(${'abcd'[i]}) ${s.truth ? 'ĐÚNG' : 'SAI'}.** ${s.explain}`)],
      check: ['Có thể kiểm tra từng ý bằng cách thử vài giá trị $x$ cụ thể.'],
      casio: { guide: 'casio-table', title: 'Bảng giá trị hàm số', note: 'Lập bảng giá trị để kiểm tra chiều biến thiên và giá trị lớn nhất/nhỏ nhất.' },
      recap: 'Đọc đỉnh, trục, chiều biến thiên từ $a$ và $x_I$.',
      mistakes: ['Nhầm đồng biến với nghịch biến ở hai phía của đỉnh.', 'Nhầm tung độ giao điểm với $y_I$.'],
    };
    out.finalMd = t.statements.map((s, i) => `(${'abcd'[i]}) ${s.truth ? 'Đúng' : 'Sai'}`).join('; ');
    out.figure = { kind: 'graph', exprs: [P.expr()], xmin: h - 6, xmax: h + 6 };
    out.hints = ['Tìm đỉnh trước.', 'Xét dấu của $a$ để biết bề lõm.'];
    return out;
  },
};

module.exports = [quadRoots, quadViete, parabola, quadIneq, vectorCoords, system2, stats, combinatorics, sqrtEq, tfParabola];

}, {"./kit":"src/generators/kit.js"}],
"src/generators/g11.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Bộ sinh câu hỏi Toán lớp 11. */
const K = require('./kit');
const { core, retry, mcq, short, tf, pass, failv, closeTo, num, isFinite10 } = K;
const { Frac, F, Poly, comb, perm, fact, gcd, decTex, decText } = core;

function lin(a, b, v = 'x') {
  return core.linTex(a, b, v);
}
function fracVal(fr) {
  return fr.num();
}

// ---------- 1. Cấp số cộng ----------
const arith = {
  key: 'g11.arith_seq',
  grade: 11,
  lesson: 'g11-cap-so-cong-nhan',
  problemType: 'cap-so-cong',
  title: 'Cấp số cộng',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const u1 = rng.int(-10, 12);
    let d = rng.nonzero(-6, 7);
    const out = { level };
    const seq = (n) => {
      const a = [u1];
      for (let i = 1; i < n; i++) a.push(a[i - 1] + d);
      return a;
    };
    let value, stem, work, why, formulaUsed, check, mistakes, wrongs;
    const kn = [
      { name: 'Số hạng tổng quát', formula: 'u_n=u_1+(n-1)d', meaning: '$u_1$ là số hạng đầu, $d$ là công sai (hiệu hai số hạng liên tiếp), $n$ là số thứ tự' },
      { name: 'Tổng $n$ số hạng đầu', formula: 'S_n=\\dfrac{n\\,(u_1+u_n)}{2}=\\dfrac{n\\,[2u_1+(n-1)d]}{2}', meaning: '$S_n=u_1+u_2+\\dots+u_n$' },
    ];
    if (level === 1) {
      const k = rng.int(5, 15);
      value = u1 + (k - 1) * d;
      const s = seq(k);
      out.ver = s[k - 1] === value ? pass('cộng dồn công sai $k-1$ lần từ $u_1$', '') : failv('', '');
      stem = `Cho cấp số cộng $(u_n)$ có $u_1=${u1}$ và công sai $d=${d}$. Số hạng $u_{${k}}$ bằng`;
      work = [`Áp dụng $u_n=u_1+(n-1)d$ với $n=${k}$.`, `$u_{${k}}=${u1}+(${k}-1)\\cdot${core.par(d)}=${u1}+${(k - 1) * d}=${value}$.`];
      wrongs = [u1 + k * d, u1 + (k - 2) * d, u1 * k * d, u1 - (k - 1) * d];
      why = 'Cấp số cộng được xác định bởi $u_1$ và $d$; công thức số hạng tổng quát cho ngay $u_k$.';
      mistakes = ['Nhầm $(n-1)d$ thành $nd$.', 'Sai dấu khi $d$ âm.'];
    } else if (level === 2) {
      const m = rng.int(2, 5);
      const p = m + rng.int(2, 6);
      const um = u1 + (m - 1) * d;
      const up = u1 + (p - 1) * d;
      const ask = rng.pick(['d', 'u1']);
      value = ask === 'd' ? d : u1;
      const s = seq(p);
      out.ver = s[m - 1] === um && s[p - 1] === up && (ask === 'd' ? (up - um) / (p - m) === d : um - (m - 1) * d === u1) ? pass('dựng lại dãy bằng cách cộng dồn rồi đối chiếu hai số hạng cho trước', '') : failv('', '');
      stem = `Cho cấp số cộng $(u_n)$ có $u_{${m}}=${um}$ và $u_{${p}}=${up}$. ${ask === 'd' ? 'Công sai $d$ của cấp số cộng bằng' : 'Số hạng đầu $u_1$ bằng'}`;
      work = [
        `Từ $u_n=u_1+(n-1)d$: $u_{${p}}-u_{${m}}=(${p}-${m})d=${p - m}d$.`,
        `Do đó $${p - m}d=${up}-${core.par(um)}=${up - um}\\Rightarrow d=${d}$.`,
        ...(ask === 'u1' ? [`Từ $u_{${m}}=u_1+${m - 1}d$: $u_1=${um}-${m - 1}\\cdot${core.par(d)}=${u1}$.`] : []),
      ];
      wrongs = ask === 'd' ? [-d, d + 1, d - 1, (up + um) / 2, up - um] : [u1 + 1, u1 - 1, um - m * d, um - (m - 2) * d, -u1];
      why = 'Hai số hạng cho trước cho hai phương trình theo $u_1$ và $d$; trừ vế theo vế để khử $u_1$.';
      mistakes = ['Chia cho $p+m$ thay vì $p-m$.', 'Nhầm vị trí số hạng: $u_p=u_1+(p-1)d$ chứ không phải $+pd$.'];
    } else if (level === 3) {
      const n = rng.int(6, 20);
      const un = u1 + (n - 1) * d;
      value = (n * (u1 + un)) / 2;
      const s = seq(n).reduce((a, b) => a + b, 0);
      out.ver = s === value ? pass('cộng trực tiếp $n$ số hạng đã liệt kê', `$S_{${n}}=${s}$.`) : failv('', '');
      stem = `Cho cấp số cộng $(u_n)$ có $u_1=${u1}$ và $d=${d}$. Tổng $S_{${n}}$ của ${n} số hạng đầu bằng`;
      work = [`Cách 1: $u_{${n}}=${u1}+${n - 1}\\cdot${core.par(d)}=${un}$, rồi $S_{${n}}=\\dfrac{${n}(${u1}+${core.par(un)})}{2}=${value}$.`, `Cách 2: $S_n=\\dfrac{n[2u_1+(n-1)d]}{2}=\\dfrac{${n}\\cdot[${2 * u1}+${n - 1}\\cdot${core.par(d)}]}{2}=${value}$.`];
      wrongs = [value + n, value - n, n * (u1 + un), (n * (2 * u1 + n * d)) / 2, un * n];
      why = 'Cần tổng nhiều số hạng liên tiếp của cấp số cộng nên dùng công thức $S_n$.';
      mistakes = ['Quên chia 2.', 'Dùng $u_n$ sai (thay $n$ thay vì $n-1$ khi tính $(n-1)d$).'];
    } else {
      // tìm n để S_n = S
      const n0 = rng.int(4, 14);
      const u1b = rng.int(-6, 10);
      let db = rng.nonzero(-3, 4);
      const Sn = (n) => (n * (2 * u1b + (n - 1) * db)) / 2;
      const S = Sn(n0);
      const all = [];
      for (let n = 1; n <= 500; n++) if (Sn(n) === S) all.push(n);
      if (all.length !== 1) retry();
      value = n0;
      out.ver = pass('tính $S_n$ lần lượt với $n=1,2,\\dots,500$ và tìm các $n$ cho $S_n=S$', `chỉ có $n=${n0}$.`);
      stem = `Cho cấp số cộng có số hạng đầu $u_1=${u1b}$ và công sai $d=${db}$. Biết tổng $n$ số hạng đầu bằng $${S}$. Giá trị của $n$ là`;
      const A = db,
        B = 2 * u1b - db,
        C = -2 * S;
      const D = B * B - 4 * A * C;
      work = [
        `Dùng $S_n=\\dfrac{n[2u_1+(n-1)d]}{2}$: $${S}=\\dfrac{n[${2 * u1b}+(n-1)\\cdot${core.par(db)}]}{2}$.`,
        `Nhân hai vế với 2 và thu gọn: $${db}n^2+${core.par(2 * u1b - db)}n-${2 * S}=0$ hay $${new Poly([C, B, A]).tex('n')}=0$.`,
        `$\\Delta=${B}^2-4\\cdot${core.par(A)}\\cdot${core.par(C)}=${D}$, $\\sqrt{\\Delta}=${Math.round(Math.sqrt(D))}$.`,
        `Hai nghiệm: $n=\\dfrac{${-B}\\pm${Math.round(Math.sqrt(D))}}{${2 * A}}$, tức là $n=${n0}$ hoặc $n=${(-B - Math.round(Math.sqrt(D)) * Math.sign(A) * 1) / (2 * A) === n0 ? (-B + Math.round(Math.sqrt(D))) / (2 * A) : (-B - Math.round(Math.sqrt(D))) / (2 * A)}$ (không là số nguyên dương).`,
        `Vì $n$ là số nguyên dương nên $n=${n0}$.`,
      ];
      if (!Number.isInteger(Math.sqrt(D))) retry();
      wrongs = [n0 + 1, n0 - 1, n0 + 2, S, n0 * 2];
      why = 'Biết tổng $S_n$ nên lập phương trình bậc hai theo $n$, rồi chỉ giữ nghiệm nguyên dương.';
      mistakes = ['Quên loại nghiệm âm hoặc không nguyên.', 'Sai khi nhân hai vế với 2.'];
      out.stem = stem;
      if (type === 'short') Object.assign(out, short(value));
      else Object.assign(out, mcq(rng, [value, ...wrongs].filter((v) => v > 0).map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
      out.finalMd = `$n=${value}$`;
      out.parts = {
        restate: 'Biết công thức tổng và biết tổng bằng một số cho trước, hãy tìm số thứ tự $n$ phù hợp.',
        given: [`$u_1=${u1b}$, $d=${db}$`, `$S_n=${S}$`],
        ask: 'giá trị $n$ (số nguyên dương).',
        terms: ['**Công sai** $d$ là hiệu giữa hai số hạng liên tiếp.', '$S_n$ là tổng $n$ số hạng đầu.'],
        knowledge: kn,
        why,
        signs: 'Biết tổng của cấp số cộng và tìm số số hạng $n$.',
        work,
        check: [`Thử lại: $S_{${n0}}=${Sn(n0)}$ ✓.`],
        casio: { guide: 'casio-sequence-sum', title: 'Tính tổng dãy số', note: 'Dùng $\\Sigma$ để tính $S_n$ với vài giá trị $n$ và đối chiếu.' },
        recap: 'Lập phương trình theo $n$ → giải → chọn nghiệm nguyên dương.',
        mistakes,
      };
      out.hints = ['Viết $S_n$ theo $n$ rồi cho bằng giá trị đã cho.', 'Giải phương trình bậc hai theo $n$ và loại nghiệm không hợp lệ.'];
      return out;
    }
    out.stem = stem;
    if (type === 'short') Object.assign(out, short(value));
    else Object.assign(out, mcq(rng, [value, ...wrongs].map((v, i) => ({ text: `$${decTex(v)}$`, value: v, correct: i === 0 })), { sort: true }));
    out.finalMd = `$${decTex(value)}$`;
    out.parts = {
      restate: 'Dãy số mà mỗi số hạng bằng số hạng trước cộng thêm một số không đổi $d$ gọi là cấp số cộng.',
      given: [stem.replace(/^Cho /, '').split('.')[0] + '.'],
      ask: level === 3 ? 'tổng các số hạng đầu.' : 'giá trị cần tìm của cấp số cộng.',
      terms: ['**Công sai** $d$ là hiệu giữa hai số hạng liên tiếp: $d=u_{n+1}-u_n$.'],
      knowledge: kn,
      why,
      signs: 'Cụm "cấp số cộng", "công sai $d$", "số hạng đầu $u_1$".',
      work,
      check: ['Kiểm tra bằng cách liệt kê vài số hạng đầu để thấy quy luật cộng thêm $d$.'],
      casio: { guide: 'casio-sequence-sum', title: 'Tính tổng dãy số', note: 'Dùng chức năng tính biểu thức hoặc tổng $\\Sigma$ để kiểm tra.' },
      recap: 'Nhớ hai công thức: $u_n=u_1+(n-1)d$ và $S_n=\\dfrac{n(u_1+u_n)}{2}$.',
      mistakes,
    };
    out.hints = ['Viết công thức số hạng tổng quát.', 'Thay số cẩn thận, chú ý dấu của $d$.'];
    return out;
  },
};

// ---------- 2. Cấp số nhân ----------
const geom = {
  key: 'g11.geom_seq',
  grade: 11,
  lesson: 'g11-cap-so-cong-nhan',
  problemType: 'cap-so-nhan',
  title: 'Cấp số nhân',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    const kn = [
      { name: 'Số hạng tổng quát', formula: 'u_n=u_1q^{n-1}', meaning: '$q$ là công bội (tỉ số hai số hạng liên tiếp)' },
      { name: 'Tổng $n$ số hạng đầu', formula: 'S_n=u_1\\dfrac{q^n-1}{q-1}\\ \\ (q\\neq1)', meaning: '$S_n=u_1+\\dots+u_n$' },
      { name: 'Tổng cấp số nhân lùi vô hạn', formula: 'S=\\dfrac{u_1}{1-q}\\ \\ (|q|<1)', meaning: 'tổng của vô hạn số hạng khi $|q|<1$' },
    ];
    let value, stem, work, wrongs, why, mistakes, ver, given, ask, recap;
    if (level === 1) {
      const u1 = rng.int(1, 5) * rng.sign();
      const q = rng.pick([2, 3, -2, -3]);
      const k = rng.int(4, 7);
      value = u1 * q ** (k - 1);
      let t = u1;
      for (let i = 1; i < k; i++) t *= q;
      ver = t === value ? pass('nhân dồn công bội $k-1$ lần từ $u_1$', '') : failv('', '');
      stem = `Cho cấp số nhân $(u_n)$ có $u_1=${u1}$ và công bội $q=${q}$. Số hạng $u_{${k}}$ bằng`;
      work = [`$u_n=u_1q^{n-1}$ với $n=${k}$: $u_{${k}}=${u1}\\cdot${core.par(q)}^{${k - 1}}=${u1}\\cdot${q ** (k - 1)}=${value}$.`];
      wrongs = [u1 * q ** k, u1 * q * (k - 1), -value, u1 * q ** (k - 2), u1 + (k - 1) * q];
      why = 'Cấp số nhân được xác định bởi $u_1$ và $q$.';
      mistakes = ['Dùng mũ $n$ thay vì $n-1$.', 'Nhầm với cấp số cộng (cộng thay vì nhân).'];
      given = [`$u_1=${u1}$, $q=${q}$`];
      ask = `$u_{${k}}$.`;
      recap = '$u_n=u_1\\cdot q^{n-1}$.';
    } else if (level === 2) {
      const u1 = rng.int(1, 4);
      const q = rng.pick([2, 3, -2, -3]);
      const m = rng.int(1, 3);
      const p = m + 3;
      const um = u1 * q ** (m - 1);
      const up = u1 * q ** (p - 1);
      value = q;
      ver = um * q ** 3 === up ? pass('kiểm tra $u_p=u_m\\cdot q^{p-m}$', '') : failv('', '');
      stem = `Cho cấp số nhân $(u_n)$ có $u_{${m}}=${um}$ và $u_{${p}}=${up}$. Công bội $q$ bằng`;
      work = [`Chia $u_{${p}}$ cho $u_{${m}}$: $\\dfrac{u_{${p}}}{u_{${m}}}=q^{${p - m}}$ (vì $u_{${p}}=u_{${m}}\\cdot q^{${p - m}}$).`, `$q^{3}=\\dfrac{${up}}{${um}}=${q ** 3}\\Rightarrow q=${q}$ (căn bậc ba của số ${q ** 3 < 0 ? 'âm' : 'dương'} là số ${q < 0 ? 'âm' : 'dương'}, chỉ có một giá trị).`];
      wrongs = [-q, q + 1, q - 1, Math.abs(q) + 2, up / um];
      why = 'Chia hai số hạng để khử $u_1$ và chỉ còn lũy thừa của $q$.';
      mistakes = ['Quên rằng căn bậc ba của số âm vẫn là số thực (âm).', 'Lấy hiệu thay vì thương.'];
      given = [`$u_{${m}}=${um}$`, `$u_{${p}}=${up}$`];
      ask = 'công bội $q$.';
      recap = 'Chia hai số hạng cho nhau để tìm $q^{k}$.';
    } else if (level === 3) {
      const u1 = rng.int(1, 4);
      const q = rng.pick([2, 3, -2]);
      const n = rng.int(4, 7);
      value = (u1 * (q ** n - 1)) / (q - 1);
      let s = 0;
      for (let i = 0, t = u1; i < n; i++, t *= q) s += t;
      ver = s === value ? pass('cộng trực tiếp $n$ số hạng', `$S_{${n}}=${s}$.`) : failv('', '');
      stem = `Cho cấp số nhân $(u_n)$ có $u_1=${u1}$ và $q=${q}$. Tổng $S_{${n}}$ của ${n} số hạng đầu bằng`;
      work = [`Áp dụng $S_n=u_1\\dfrac{q^n-1}{q-1}$ với $n=${n}$:`, `$S_{${n}}=${u1}\\cdot\\dfrac{${core.par(q)}^{${n}}-1}{${core.par(q)}-1}=${u1}\\cdot\\dfrac{${q ** n - 1}}{${q - 1}}=${value}$.`];
      wrongs = [value + u1, (u1 * (q ** n + 1)) / (q - 1), u1 * q ** n, value - 1, (u1 * (q ** (n - 1) - 1)) / (q - 1)];
      why = 'Tổng của nhiều số hạng cấp số nhân có công thức riêng.';
      mistakes = ['Nhầm $q^n$ với $q^{n-1}$.', 'Dùng công thức khi $q=1$ (khi đó $S_n=nu_1$).'];
      given = [`$u_1=${u1}$, $q=${q}$, $n=${n}$`];
      ask = `$S_{${n}}$.`;
      recap = '$S_n=u_1\\dfrac{q^n-1}{q-1}$.';
    } else {
      const q = rng.pick([new Frac(1, 2), new Frac(1, 3), new Frac(-1, 2), new Frac(2, 3), new Frac(1, 4), new Frac(-1, 3)]);
      const base = q.d * rng.int(1, 3);
      const u1 = base;
      const S = new Frac(u1).div(new Frac(1).sub(q));
      value = S.num();
      let s = 0;
      for (let i = 0, t = u1; i < 400; i++, t *= q.num()) s += t;
      ver = closeTo(s, value, 1e-9) ? pass('cộng 400 số hạng đầu bằng số thực', `tổng ≈ ${Number(s.toFixed(8))}.`) : failv('', `${s} vs ${value}`);
      stem = `Tính tổng $S=${u1}${core.signedTex(0).includes('x') ? '' : ''}+${new Frac(u1).mul(q).tex()}${core.signedTex(0) && ''}+${new Frac(u1).mul(q).mul(q).tex()}+\\cdots$ của cấp số nhân lùi vô hạn có $u_1=${u1}$ và công bội $q=${q.tex()}$.`.replace(/\+\-/g, '-');
      stem = `Cho cấp số nhân lùi vô hạn có số hạng đầu $u_1=${u1}$ và công bội $q=${q.tex()}$. Tổng $S=u_1+u_2+u_3+\\cdots$ của cấp số nhân đó bằng`;
      work = [`Vì $|q|=${q.abs().tex()}<1$ nên có thể dùng $S=\\dfrac{u_1}{1-q}$.`, `$S=\\dfrac{${u1}}{1-(${q.tex()})}=\\dfrac{${u1}}{${new Frac(1).sub(q).tex()}}=${S.tex()}$.`];
      wrongs = [new Frac(u1).div(new Frac(1).add(q)).num(), u1 * q.num(), u1 / q.num(), value + 1, value - 1, new Frac(u1).mul(new Frac(1).sub(q)).num()];
      why = 'Tổng của vô hạn số hạng chỉ hữu hạn khi $|q|<1$, và khi đó có công thức gọn.';
      mistakes = ['Dùng công thức khi $|q|\\ge1$ (tổng không hữu hạn).', 'Nhầm $1-q$ thành $1+q$ khi $q$ âm.'];
      given = [`$u_1=${u1}$, $q=${q.tex()}$ với $|q|<1$`];
      ask = '$S=u_1+u_2+\\cdots$.';
      recap = '$|q|<1$ ⇒ $S=\\dfrac{u_1}{1-q}$.';
      if (type === 'short' && !isFinite10(S)) retry();
    }
    out.ver = ver;
    out.stem = stem;
    if (type === 'short') Object.assign(out, short(value));
    else Object.assign(out, mcq(rng, [value, ...wrongs].map((v, i) => ({ text: `$${decTex(v)}$`, value: v, correct: i === 0 })), { sort: true }));
    out.finalMd = `$${decTex(value)}$`;
    out.parts = {
      restate: 'Cấp số nhân là dãy số mà mỗi số hạng bằng số hạng đứng trước nhân với cùng một số $q$.',
      given,
      ask,
      terms: ['**Công bội** $q=\\dfrac{u_{n+1}}{u_n}$ (các số hạng khác 0).'],
      knowledge: kn,
      why,
      signs: 'Cụm "cấp số nhân", "công bội $q$".',
      work,
      check: ['Liệt kê vài số hạng đầu: mỗi số bằng số trước nhân với $q$.'],
      casio: { guide: 'casio-sequence-sum', title: 'Tính tổng dãy số', note: 'Dùng máy kiểm tra các lũy thừa hoặc tổng bằng $\\Sigma$.' },
      recap,
      mistakes,
    };
    out.hints = ['Viết công thức phù hợp với dữ kiện.', 'Thay số, chú ý dấu của $q$.'];
    return out;
  },
};

// ---------- 3. Giới hạn của dãy số ----------
const limitSeq = {
  key: 'g11.limit_seq',
  grade: 11,
  lesson: 'g11-gioi-han',
  problemType: 'gioi-han-day-so',
  title: 'Giới hạn của dãy số',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    let exprStr, texExpr, limitVal, limitTex, work, wrongs, why, mistakes, inf = 0;
    const P = (a, b, c) => new Poly([c, b, a]).tex('n');
    if (level === 1) {
      const a = rng.nonzero(-6, 6);
      const b = rng.int(-6, 6);
      const c = rng.nonzero(-6, 6);
      const d = rng.int(-6, 6);
      const lv = new Frac(a, c);
      limitVal = lv.num();
      limitTex = lv.tex();
      exprStr = `(${a}*n+${b})/(${c}*n+${d})`.replace(/\+-/g, '-');
      texExpr = `\\dfrac{${new Poly([b, a]).tex('n')}}{${new Poly([d, c]).tex('n')}}`;
      work = [`Chia cả tử và mẫu cho $n$ (lũy thừa cao nhất của $n$): $\\dfrac{${a}+\\frac{${b}}{n}}{${c}+\\frac{${d}}{n}}$.`, `Khi $n\\to+\\infty$ thì $\\dfrac{${b}}{n}\\to0$ và $\\dfrac{${d}}{n}\\to0$ nên giới hạn là $\\dfrac{${a}}{${c}}=${limitTex}$.`];
      wrongs = [new Frac(c, a), new Frac(b, d), lv.neg(), new Frac(a + b, c + d)].map((f) => (f.d === 0 ? 0 : f));
      why = 'Dạng $\\dfrac{\\infty}{\\infty}$: chia tử và mẫu cho lũy thừa cao nhất của $n$.';
      mistakes = ['Chỉ lấy hệ số tự do $b/d$.', 'Quên rằng $\\dfrac{1}{n}\\to0$.'];
    } else if (level === 2) {
      const a = rng.nonzero(-5, 5);
      const b = rng.int(-6, 6);
      const c = rng.int(-6, 6);
      const d = rng.nonzero(-5, 5);
      const e = rng.int(-6, 6);
      const f = rng.int(-6, 6);
      const lv = new Frac(a, d);
      limitVal = lv.num();
      limitTex = lv.tex();
      exprStr = `(${a}*n^2+${b}*n+${c})/(${d}*n^2+${e}*n+${f})`.replace(/\+-/g, '-');
      texExpr = `\\dfrac{${P(a, b, c)}}{${P(d, e, f)}}`;
      work = [`Chia tử và mẫu cho $n^2$: $\\dfrac{${a}+\\frac{${b}}{n}+\\frac{${c}}{n^2}}{${d}+\\frac{${e}}{n}+\\frac{${f}}{n^2}}$.`, `Khi $n\\to+\\infty$, các phân số có $n$ ở mẫu tiến về $0$, nên giới hạn là $\\dfrac{${a}}{${d}}=${limitTex}$.`];
      wrongs = [new Frac(d, a), lv.neg(), new Frac(c, f === 0 ? 1 : f), new Frac(b, e === 0 ? 1 : e), lv.add(1)];
      why = 'Tử và mẫu cùng bậc 2: giới hạn bằng thương hai hệ số của $n^2$.';
      mistakes = ['Lấy tỉ số các hệ số của $n$ (bậc 1) hoặc hệ số tự do.', 'Nhầm dấu của hệ số.'];
    } else if (level === 3) {
      const kind = rng.pick(['zero', 'plusinf', 'minusinf']);
      const a = rng.nonzero(-5, 5);
      const d = rng.nonzero(-5, 5);
      if (kind === 'zero') {
        exprStr = `(${a}*n^2+${rng.int(-5, 5)}*n+${rng.int(-5, 5)})/(${d}*n^3+${rng.int(-5, 5)})`.replace(/\+-/g, '-');
        const m = /\((.*)\)\/\((.*)\)/.exec(exprStr);
        texExpr = `\\dfrac{${m[1].replace(/\*/g, '').replace(/n\^(\d)/g, 'n^$1')}}{${m[2].replace(/\*/g, '').replace(/n\^(\d)/g, 'n^$1')}}`;
        limitVal = 0;
        limitTex = '0';
        work = [`Tử có bậc 2, mẫu có bậc 3. Chia cả tử và mẫu cho $n^3$ (lũy thừa cao nhất ở mẫu): tử trở thành $\\dfrac{${a}}{n}+\\dots\\to0$, còn mẫu $\\to${d}$.`, `Vậy giới hạn là $\\dfrac{0}{${d}}=0$.`];
      } else {
        const sgn = kind === 'plusinf' ? 1 : -1;
        // tử bậc 3, mẫu bậc 2: dấu của a/d * ... quyết định
        const lead = a / d;
        exprStr = `(${a}*n^3+${rng.int(-5, 5)}*n)/(${d}*n^2+${rng.int(-5, 5)})`.replace(/\+-/g, '-');
        const m = /\((.*)\)\/\((.*)\)/.exec(exprStr);
        texExpr = `\\dfrac{${m[1].replace(/\*/g, '')}}{${m[2].replace(/\*/g, '')}}`;
        limitVal = lead > 0 ? Infinity : -Infinity;
        limitTex = lead > 0 ? '+\\infty' : '-\\infty';
        inf = lead > 0 ? 1 : -1;
        work = [`Tử bậc 3, mẫu bậc 2: chia cả tử và mẫu cho $n^2$ được $\\dfrac{${a}n+\\dots}{${d}+\\dots}$.`, `Tử $\\to${a > 0 ? '+' : '-'}\\infty$ và mẫu $\\to${d}$ (${d > 0 ? 'dương' : 'âm'}), nên giới hạn là $${limitTex}$ (dấu bằng dấu của $\\dfrac{${a}}{${d}}$).`];
      }
      wrongs = null;
      why = 'Khi bậc tử khác bậc mẫu: bậc tử < bậc mẫu thì giới hạn là $0$; bậc tử > bậc mẫu thì giới hạn là $\\pm\\infty$, dấu theo hệ số.';
      mistakes = ['Nhầm kết quả là hệ số khi bậc không bằng nhau.', 'Quên xét dấu khi giới hạn là vô cực.'];
    } else {
      // căn thức: lim( sqrt(n^2+pn+q) - n ) = p/2
      const p = rng.nonzero(-9, 9);
      const q = rng.int(-6, 6);
      if (type === 'mcq' && rng.bool(0.5)) {
        const r = rng.int(-8, 8);
        const s = rng.int(-6, 6);
        // sqrt(n^2+pn+q) - sqrt(n^2+rn+s) -> (p-r)/2
        if (p === r) retry();
        limitVal = (p - r) / 2;
        limitTex = new Frac(p - r, 2).tex();
        exprStr = `sqrt(n^2+${p}*n+${q})-sqrt(n^2+${r}*n+${s})`.replace(/\+-/g, '-');
        texExpr = `\\sqrt{${P(1, p, q)}}-\\sqrt{${P(1, r, s)}}`;
        work = [`Nhân và chia với biểu thức liên hợp $\\sqrt{${P(1, p, q)}}+\\sqrt{${P(1, r, s)}}$ để làm mất căn ở tử.`, `Tử trở thành $(${P(1, p, q)})-(${P(1, r, s)})=${new Poly([q - s, p - r]).tex('n')}$.`, `Chia tử và mẫu cho $n$: giới hạn $=\\dfrac{${p - r}}{1+1}=${limitTex}$ (vì $\\dfrac{\\sqrt{n^2+\\dots}}{n}\\to1$).`];
      } else {
        limitVal = p / 2;
        limitTex = new Frac(p, 2).tex();
        exprStr = `sqrt(n^2+${p}*n+${q})-n`.replace(/\+-/g, '-');
        texExpr = `\\sqrt{${P(1, p, q)}}-n`;
        work = [`Dạng $\\infty-\\infty$ nên nhân và chia với biểu thức liên hợp $\\sqrt{${P(1, p, q)}}+n$.`, `Tử: $(${P(1, p, q)})-n^2=${new Poly([q, p]).tex('n')}$.`, `Chia tử và mẫu cho $n$: $\\dfrac{${p}+\\frac{${q}}{n}}{\\sqrt{1+\\frac{${p}}{n}+\\frac{${q}}{n^2}}+1}\\to\\dfrac{${p}}{1+1}=${limitTex}$.`];
      }
      wrongs = [limitVal * 2, -limitVal, limitVal + 1, 0, limitVal - 1].map((v) => new Frac(Math.round(v * 2), 2));
      why = 'Hiệu hai căn bậc hai (dạng $\\infty-\\infty$) được xử lý bằng nhân với biểu thức liên hợp.';
      mistakes = ['Cho rằng $\\sqrt{n^2+pn}-n\\to0$ vì $\\sqrt{n^2}=n$.', 'Quên chia cho $n$ ở bước cuối.'];
    }
    // Kiểm chứng số: tính biểu thức tại n lớn
    const fn = num.f(exprStr.replace(/\bn\b/g, 'x'));
    const v1 = fn(1e5);
    const v2 = fn(1e6);
    let ok;
    if (Number.isFinite(limitVal)) ok = Math.abs(v2 - limitVal) < 1e-3 && Math.abs(v1 - limitVal) < 1e-2;
    else ok = Math.sign(v2) === inf && Math.abs(v2) > Math.abs(v1) && Math.abs(v2) > 1e3;
    out.ver = ok ? pass('tính trực tiếp biểu thức tại $n=10^5$ và $n=10^6$ rồi so sánh với giới hạn', `giá trị tại $n=10^6$ ≈ ${Number.isFinite(v2) ? Number(v2.toFixed(6)) : v2}.`) : failv('tính số', `${v1}, ${v2} vs ${limitVal}`);
    out.stem = `Tính $\\lim\\limits_{n\\to+\\infty} ${texExpr}$.`;
    if (type === 'short') {
      if (!Number.isFinite(limitVal)) retry();
      if (!isFinite10(F(Math.round(limitVal * 1000), 1000)) || Math.abs(limitVal * 2 - Math.round(limitVal * 2)) > 1e-9 && level < 3) retry();
      Object.assign(out, short(limitVal));
      out.finalMd = `$${decTex(limitVal)}$`;
    } else {
      let items;
      if (level === 3) {
        items = [
          { text: `$${limitTex}$`, correct: true },
          { text: '$0$', correct: limitTex === '0' },
          { text: '$+\\infty$', correct: limitTex === '+\\infty' },
          { text: '$-\\infty$', correct: limitTex === '-\\infty' },
          { text: '$1$', correct: false },
        ];
        // đảm bảo đúng 1 đáp án đúng
        const seen = new Set();
        items = items.filter((it) => {
          if (seen.has(it.text)) return false;
          seen.add(it.text);
          return true;
        });
        const corr = items.filter((i) => i.correct);
        if (corr.length > 1) {
          items = items.filter((i, idx) => !i.correct || idx === 0);
        }
        // nếu chưa đủ 4 phương án, thêm vài giá trị nhiễu
        const extras = ['$2$', '$-1$', '$\\dfrac{1}{2}$'];
        for (const e of extras) if (items.length < 4 && !items.some((i) => i.text === e)) items.push({ text: e, correct: false });
        Object.assign(out, mcq(rng, items));
      } else {
        const items = [{ text: `$${limitTex}$`, correct: true }];
        wrongs.forEach((w) => items.push({ text: `$${w.tex ? w.tex() : decTex(w)}$` }));
        Object.assign(out, mcq(rng, items));
      }
      out.finalMd = `$${limitTex}$`;
    }
    out.parts = {
      restate: 'Khi $n$ rất lớn ($n\\to+\\infty$), giá trị của biểu thức tiến gần tới một số (hoặc tăng vô hạn). Cần tìm số đó.',
      given: [`Biểu thức $u_n=${texExpr}$`],
      ask: '$\\lim u_n$ khi $n\\to+\\infty$.',
      terms: ['**$\\lim$** (giới hạn) là giá trị mà biểu thức tiến tới khi $n$ lớn dần.', '$\\dfrac{1}{n}\\to0$ và $\\dfrac{1}{n^k}\\to0$ khi $n\\to+\\infty$.'],
      knowledge: [
        { name: 'Giới hạn cơ bản', formula: '\\lim\\dfrac{1}{n^k}=0\\ (k>0)', meaning: 'phân số có tử cố định và mẫu rất lớn thì rất nhỏ' },
        { name: 'Chia cho lũy thừa cao nhất', formula: '\\dfrac{a_kn^k+\\dots}{b_kn^k+\\dots}\\to\\dfrac{a_k}{b_k}', meaning: 'khi tử và mẫu cùng bậc' },
      ],
      why,
      signs: level <= 2 ? 'Phân thức của $n$ — chia tử và mẫu cho lũy thừa cao nhất.' : 'Dạng vô định hoặc so sánh bậc tử và mẫu.',
      work,
      check: ['Thử bằng máy tính: nhập biểu thức rồi gán $n=1\\,000\\,000$ (hoặc $10^6$) để xem giá trị gần nhất với số nào.'],
      casio: { guide: 'casio-limit-check', title: 'Kiểm tra giới hạn bằng CALC', note: 'Chỉ là kiểm tra gần đúng, không phải chứng minh.' },
      recap: 'Xác định bậc cao nhất, chia tử và mẫu, cho các phân số có $n$ ở mẫu tiến về $0$.',
      mistakes,
    };
    out.hints = ['Tìm lũy thừa cao nhất của $n$ ở mẫu.', 'Chia cả tử và mẫu cho lũy thừa đó.'];
    return out;
  },
};

// ---------- 4. Phương trình lượng giác cơ bản ----------
const SIN_T = [
  { t: '0', v: 0, a: new Frac(0) },
  { t: '\\dfrac{1}{2}', v: 0.5, a: new Frac(1, 6) },
  { t: '-\\dfrac{1}{2}', v: -0.5, a: new Frac(-1, 6) },
  { t: '\\dfrac{\\sqrt{2}}{2}', v: Math.SQRT2 / 2, a: new Frac(1, 4) },
  { t: '-\\dfrac{\\sqrt{2}}{2}', v: -Math.SQRT2 / 2, a: new Frac(-1, 4) },
  { t: '\\dfrac{\\sqrt{3}}{2}', v: Math.sqrt(3) / 2, a: new Frac(1, 3) },
  { t: '-\\dfrac{\\sqrt{3}}{2}', v: -Math.sqrt(3) / 2, a: new Frac(-1, 3) },
  { t: '1', v: 1, a: new Frac(1, 2) },
  { t: '-1', v: -1, a: new Frac(-1, 2) },
];
const COS_T = [
  { t: '0', v: 0, b: new Frac(1, 2) },
  { t: '\\dfrac{1}{2}', v: 0.5, b: new Frac(1, 3) },
  { t: '-\\dfrac{1}{2}', v: -0.5, b: new Frac(2, 3) },
  { t: '\\dfrac{\\sqrt{2}}{2}', v: Math.SQRT2 / 2, b: new Frac(1, 4) },
  { t: '-\\dfrac{\\sqrt{2}}{2}', v: -Math.SQRT2 / 2, b: new Frac(3, 4) },
  { t: '\\dfrac{\\sqrt{3}}{2}', v: Math.sqrt(3) / 2, b: new Frac(1, 6) },
  { t: '-\\dfrac{\\sqrt{3}}{2}', v: -Math.sqrt(3) / 2, b: new Frac(5, 6) },
  { t: '1', v: 1, b: new Frac(0) },
  { t: '-1', v: -1, b: new Frac(1) },
];
function piTex(fr) {
  if (fr.n === 0) return '0';
  const sign = fr.n < 0 ? '-' : '';
  const n = Math.abs(fr.n);
  if (fr.d === 1) return `${sign}${n === 1 ? '' : n}\\pi`;
  return `${sign}\\dfrac{${n === 1 ? '' : n}\\pi}{${fr.d}}`;
}
/** các góc (đơn vị π, theo mod 2) là nghiệm của sin x = s */
function sinAngles(row) {
  const a = row.a;
  const b = new Frac(1).sub(a);
  const norm = (f) => {
    let r = f.sub(new Frac(2).mul(new Frac(Math.floor(f.num() / 2))));
    return r;
  };
  const list = [norm(a), norm(b)];
  const out = [];
  for (const f of list) if (!out.some((o) => o.eq(f))) out.push(f);
  return out;
}
function cosAngles(row) {
  const b = row.b;
  const norm = (f) => f.sub(new Frac(2).mul(new Frac(Math.floor(f.num() / 2))));
  const list = [norm(b), norm(b.neg())];
  const out = [];
  for (const f of list) if (!out.some((o) => o.eq(f))) out.push(f);
  return out;
}
function solsInInterval(angles, A, B) {
  // A,B: Frac (đơn vị π); đoạn đóng
  const res = [];
  for (const th of angles) {
    const kmin = Math.floor((A.num() - th.num()) / 2) - 1;
    const kmax = Math.ceil((B.num() - th.num()) / 2) + 1;
    for (let k = kmin; k <= kmax; k++) {
      const x = th.add(new Frac(2 * k));
      if (x.cmp(A) >= 0 && x.cmp(B) <= 0 && !res.some((r) => r.eq(x))) res.push(x);
    }
  }
  return res;
}
function famTex(fnName, angles) {
  // trình bày họ nghiệm: x = α + k2π (k ∈ Z)
  return angles.map((a) => `x=${a.n === 0 ? '' : piTex(a) + '+'}k2\\pi`).join('\\ \\text{hoặc}\\ ').replace(/\+k2\\pi$/, '+k2\\pi') + '\\ (k\\in\\mathbb{Z})';
}
function famTexPM(beta) {
  return `x=\\pm${piTex(beta)}+k2\\pi\\ (k\\in\\mathbb{Z})`;
}
function solFamilyTex(kind, row) {
  if (kind === 'sin') {
    const angs = sinAngles(row);
    return angs
      .map((a) => {
        const ang = a.cmp(1) > 0 ? a.sub(2) : a; // đưa về (-1,1]
        return `x=${ang.n === 0 ? '' : piTex(ang) + '+'}k2\\pi`;
      })
      .join('\\ \\text{hoặc}\\ ') + '\\ (k\\in\\mathbb{Z})';
  }
  const beta = row.b;
  if (beta.n === 0) return 'x=k2\\pi\\ (k\\in\\mathbb{Z})';
  if (beta.eq(1)) return 'x=\\pi+k2\\pi\\ (k\\in\\mathbb{Z})';
  return famTexPM(beta);
}
function factorTex(kind, row) {
  const fn = kind === 'sin' ? '\\sin x' : '\\cos x';
  if (row.v === 0) return fn;
  if (row.v > 0) return `${fn}-${row.t}`;
  return `${fn}+${row.t.replace(/^-/, '')}`;
}
const trig = {
  key: 'g11.trig_equation',
  grade: 11,
  lesson: 'g11-luong-giac',
  problemType: 'pt-luong-giac-co-ban',
  title: 'Phương trình lượng giác cơ bản',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  combos: { 1: ['mcq'], 2: ['mcq', 'short'], 3: ['mcq', 'short'], 4: ['mcq', 'short'] },
  gen(rng, type, level) {
    const out = { level };
    const kn = [
      { name: 'Phương trình $\\sin x=m$', formula: 'x=\\alpha+k2\\pi\\ \\text{hoặc}\\ x=\\pi-\\alpha+k2\\pi', meaning: '$\\alpha$ là góc thỏa $\\sin\\alpha=m$ (khi $|m|\\le1$); $k\\in\\mathbb{Z}$' },
      { name: 'Phương trình $\\cos x=m$', formula: 'x=\\pm\\beta+k2\\pi', meaning: '$\\beta$ là góc thỏa $\\cos\\beta=m$ (khi $|m|\\le1$)' },
    ];
    const terms = ['**Họ nghiệm:** vì sin và cos lặp lại sau mỗi $2\\pi$ nên nghiệm có dạng "góc + $k2\\pi$", $k$ là số nguyên.', 'Góc đặc biệt: $\\dfrac{\\pi}{6},\\dfrac{\\pi}{4},\\dfrac{\\pi}{3},\\dfrac{\\pi}{2}$.'];
    if (level === 1) {
      const kind = rng.pick(['sin', 'cos']);
      const rows = kind === 'sin' ? SIN_T : COS_T;
      const row = rng.pick(rows);
      const correct = solFamilyTex(kind, row);
      // kiểm chứng: thử các nghiệm theo họ trong vài giá trị k
      const f = (x) => (kind === 'sin' ? Math.sin(x) : Math.cos(x)) - row.v;
      const angles = kind === 'sin' ? sinAngles(row) : cosAngles(row);
      let ok = true;
      for (const a of angles) for (let k = -3; k <= 3; k++) if (Math.abs(f((a.num() + 2 * k) * Math.PI)) > 1e-9) ok = false;
      out.ver = ok ? pass('thay các nghiệm trong họ nghiệm (với $k=-3..3$) vào phương trình', '') : failv('', '');
      out.stem = `Nghiệm của phương trình $\\${kind}\\,x=${row.t}$ là`;
      const items = [{ text: `$${correct}$`, correct: true }];
      const others = rows.filter((r) => r !== row);
      for (const r of rng.shuffle(others).slice(0, 5)) items.push({ text: `$${solFamilyTex(kind, r)}$` });
      // nhiễu "kπ"
      Object.assign(out, mcq(rng, items));
      out.finalMd = `$${correct}$`;
      out.parts = {
        restate: `Tìm mọi giá trị $x$ (tính bằng radian) thỏa $\\${kind} x=${row.t}$.`,
        given: [`Phương trình $\\${kind}\\,x=${row.t}$`],
        ask: 'công thức nghiệm tổng quát.',
        terms,
        knowledge: kn,
        why: 'Phương trình có vế phải là giá trị lượng giác đặc biệt nên đưa về $\\sin x=\\sin\\alpha$ (hoặc $\\cos x=\\cos\\beta$).',
        signs: 'Có $\\sin x$ hoặc $\\cos x$ bằng một số đặc biệt.',
        work: [
          kind === 'sin'
            ? `Tìm góc $\\alpha$ sao cho $\\sin\\alpha=${row.t}$: $\\alpha=${piTex(row.a)}$.`
            : `Tìm góc $\\beta$ sao cho $\\cos\\beta=${row.t}$: $\\beta=${piTex(row.b)}$.`,
          kind === 'sin' ? `Áp dụng công thức cho $\\sin x=\\sin\\alpha$: $x=\\alpha+k2\\pi$ hoặc $x=\\pi-\\alpha+k2\\pi$.` : `Áp dụng công thức cho $\\cos x=\\cos\\beta$: $x=\\pm\\beta+k2\\pi$.`,
          `Kết quả: $${correct}$.`,
        ],
        check: ['Thử một giá trị $k$ (ví dụ $k=0$) rồi tính $\\sin$ hoặc $\\cos$ của góc đó.'],
        casio: { guide: 'casio-eval', title: 'Tính giá trị biểu thức', note: 'Chuyển máy sang chế độ radian, tính $\\sin$ hoặc $\\cos$ của nghiệm tìm được để kiểm tra.' },
        recap: 'Nhận biết giá trị đặc biệt → tìm góc → viết họ nghiệm có $k2\\pi$.',
        mistakes: ['Quên nghiệm thứ hai $\\pi-\\alpha$ của phương trình sin.', 'Quên $k2\\pi$.', 'Nhầm góc $\\dfrac{\\pi}{3}$ và $\\dfrac{\\pi}{6}$.'],
      };
      out.hints = ['Nhớ bảng giá trị lượng giác của góc đặc biệt.', 'Dùng công thức nghiệm của $\\sin x=\\sin\\alpha$ / $\\cos x=\\cos\\beta$.'];
      return out;
    }
    // Mức 2–4: đếm số nghiệm trong một đoạn
    let A, B, intervalTex;
    const pick = rng.pick([
      [new Frac(0), new Frac(2)],
      [new Frac(-1), new Frac(1)],
      [new Frac(0), new Frac(1)],
      [new Frac(0), new Frac(3)],
    ]);
    [A, B] = pick;
    intervalTex = `[${piTex(A)};\\ ${piTex(B)}]`;
    let f, solsSet, eqTex;
    if (level === 2 || level === 3) {
      const kind = rng.pick(['sin', 'cos']);
      const rows = kind === 'sin' ? SIN_T : COS_T;
      const row = rng.pick(rows);
      const angles = kind === 'sin' ? sinAngles(row) : cosAngles(row);
      solsSet = solsInInterval(angles, A, B);
      f = (x) => (kind === 'sin' ? Math.sin(x) : Math.cos(x)) - row.v;
      if (level === 2) eqTex = `\\${kind}\\,x=${row.t}`;
      else {
        // dạng a·sin x + b = 0 hoặc a·cos x = b nhưng vẫn là giá trị đặc biệt
        const m = rng.pick([2, 3, 4]);
        if (row.t.includes('sqrt')) {
          // 2 sin x = √3 → sin x = √3/2 (m=2 chỉ đúng khi giá trị có mẫu 2); dùng m=2
          const rhsRaw = row.t.replace('\\dfrac{', '').replace('}{2}', '').replace(/^-/, '');
          eqTex = `2\\${kind}\\,x${row.v < 0 ? '+' : '-'}${rhsRaw}=0`;
        } else if (row.t === '0' || row.t === '1' || row.t === '-1') {
          eqTex = `${m}\\${kind}\\,x${row.v < 0 ? '+' : '-'}${Math.abs(row.v) * m}=0`.replace('-0=0', '=0').replace('+0=0', '=0');
          if (row.v === 0) eqTex = `${m}\\${kind}\\,x=0`;
        } else {
          eqTex = `2\\${kind}\\,x${row.v < 0 ? '+' : '-'}1=0`;
        }
      }
    } else {
      // Mức 4: tích hai nhân tử
      const rs = rng.pick(SIN_T.filter((r) => Math.abs(r.v) < 1));
      const rc = rng.pick(COS_T.filter((r) => Math.abs(r.v) < 1));
      const sA = solsInInterval(sinAngles(rs), A, B);
      const sB = solsInInterval(cosAngles(rc), A, B);
      solsSet = [...sA];
      for (const x of sB) if (!solsSet.some((s) => s.eq(x))) solsSet.push(x);
      f = (x) => (Math.sin(x) - rs.v) * (Math.cos(x) - rc.v);
      eqTex = `(${factorTex('sin', rs)})(${factorTex('cos', rc)})=0`;
    }
    const count = solsSet.length;
    if (count === 0) retry();
    const zeros = num.countZeros(f, A.num() * Math.PI, B.num() * Math.PI);
    out.ver = zeros === count ? pass('đếm số nghiệm bằng quét lưới trên đoạn đã cho (bước $10^{-3}$) và so với đếm theo họ nghiệm', `cả hai cách cho ${count} nghiệm.`) : failv('quét lưới', `${zeros} vs ${count}`);
    out.stem = `Số nghiệm của phương trình $${eqTex}$ trên đoạn $${intervalTex}$ là`;
    if (type === 'short') {
      out.stem = `Phương trình $${eqTex}$ có bao nhiêu nghiệm trên đoạn $${intervalTex}$?`;
      Object.assign(out, short(count));
    } else {
      Object.assign(out, mcq(rng, [count, count + 1, count - 1, count + 2, count * 2].filter((v) => v >= 0).map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
    }
    out.finalMd = `$${count}$`;
    const listTex = solsSet
      .slice()
      .sort((a, b) => a.cmp(b))
      .map((s) => `$${piTex(s)}$`)
      .join('; ');
    out.parts = {
      restate: `Giải phương trình rồi đếm xem có bao nhiêu nghiệm nằm trong đoạn $${intervalTex}$ (kể cả hai đầu mút).`,
      given: [`Phương trình $${eqTex}$`, `Đoạn $${intervalTex}$ (đóng, tính cả hai đầu mút)`],
      ask: 'số nghiệm của phương trình thuộc đoạn đã cho.',
      terms,
      knowledge: kn,
      why: 'Đếm đúng cần liệt kê các nghiệm thuộc đoạn, chú ý nghiệm trùng nhau giữa các họ nghiệm.',
      signs: 'Hỏi "số nghiệm trên đoạn/khoảng" của phương trình lượng giác.',
      work: [
        level === 4 ? 'Phương trình tích bằng $0$ khi một trong hai nhân tử bằng $0$: giải riêng từng nhân tử rồi gộp, **loại nghiệm trùng**.' : 'Đưa về phương trình lượng giác cơ bản rồi viết họ nghiệm.',
        `Cho $k$ nhận các giá trị nguyên sao cho nghiệm thuộc $${intervalTex}$, ta được các nghiệm: ${listTex}.`,
        `Vậy có **${count}** nghiệm trên đoạn đã cho.`,
      ],
      check: ['Có thể vẽ đường tròn lượng giác hoặc đồ thị để đếm lại số giao điểm.'],
      casio: { guide: 'casio-table', title: 'Bảng giá trị hàm số', note: 'Lập bảng giá trị của hàm lượng giác (đơn vị radian) để thấy số lần đổi dấu.' },
      recap: 'Viết họ nghiệm → thử các giá trị $k$ → loại trùng → đếm.',
      mistakes: ['Quên các nghiệm ở đầu mút của đoạn đóng.', 'Đếm hai lần nghiệm trùng nhau giữa hai nhân tử.', 'Nhầm đơn vị độ và radian.'],
    };
    out.hints = ['Giải phương trình để có họ nghiệm.', 'Thử lần lượt các giá trị $k$ để chọn nghiệm thuộc đoạn.'];
    return out;
  },
};

// ---------- 5. Đạo hàm ----------
const derivative = {
  key: 'g11.derivative',
  grade: 11,
  lesson: 'g11-dao-ham',
  problemType: 'tinh-dao-ham',
  title: 'Tính đạo hàm',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  combos: { 1: ['mcq'], 2: ['mcq', 'short'], 3: ['mcq', 'short'], 4: ['mcq', 'short'] },
  gen(rng, type, level) {
    const out = { level };
    const kn = [
      { name: 'Đạo hàm lũy thừa', formula: '(x^n)^\\prime=nx^{n-1},\\ (c)^\\prime=0', meaning: '$c$ là hằng số, $n$ là số mũ' },
      { name: 'Quy tắc cộng, hệ số', formula: '(u+v)^\\prime=u^\\prime+v^\\prime,\\ (ku)^\\prime=ku^\\prime', meaning: 'đạo hàm từng số hạng rồi cộng lại' },
      { name: 'Quy tắc tích', formula: '(uv)^\\prime=u^\\prime v+uv^\\prime', meaning: '$u,v$ là hai biểu thức chứa $x$; $u^\\prime,v^\\prime$ là đạo hàm của chúng' },
      { name: 'Quy tắc thương', formula: '\\left(\\dfrac{u}{v}\\right)^\\prime=\\dfrac{u^\\prime v-uv^\\prime}{v^2}', meaning: 'điều kiện $v\\neq0$' },
      { name: 'Hàm hợp', formula: '[(ax+b)^n]^\\prime=n\\,a\\,(ax+b)^{n-1}', meaning: 'nhớ nhân thêm đạo hàm của biểu thức bên trong' },
    ].filter((k) => k.meaning !== '' || true);
    if (level === 1) {
      const deg = rng.int(2, 4);
      const coefs = Array.from({ length: deg + 1 }, (_, i) => (i === deg ? rng.nonzero(-5, 5) : rng.int(-6, 6)));
      const P = new Poly(coefs);
      const dP = P.deriv();
      // kiểm chứng: so sánh với đạo hàm số tại 5 điểm
      let ok = true;
      for (const x0 of [-2, -1, 0.5, 1, 3]) if (!closeTo(num.deriv(P.expr(), x0), dP.atN(x0), 1e-6)) ok = false;
      out.ver = ok ? pass('so sánh với đạo hàm số (sai phân 5 điểm) tại 5 giá trị của $x$', '') : failv('đạo hàm số', '');
      out.stem = `Đạo hàm của hàm số $y=${P.tex()}$ là`;
      const w1 = new Poly(P.c.map((c, i) => (i >= 1 ? c : new Frac(0))).slice(1)); // chỉ giảm mũ, giữ hệ số
      const w2 = P.integ();
      const w3 = dP.add(new Poly([P.c[0]]));
      const w4 = new Poly(dP.c.map((c, i) => (i === dP.c.length - 1 ? c.neg() : c)));
      const items = [dP, w1, w2, w3, w4].map((p, i) => ({ text: `$y'=${p.tex()}$`, correct: i === 0 }));
      Object.assign(out, mcq(rng, items));
      out.finalMd = `$y'=${dP.tex()}$`;
      out.parts = {
        restate: 'Đạo hàm cho biết tốc độ thay đổi của hàm số. Với đa thức, ta đạo hàm từng số hạng.',
        given: [`$y=${P.tex()}$`],
        ask: "$y'$.",
        terms: ["**$y'$** là ký hiệu đạo hàm của $y$ theo $x$."],
        knowledge: kn.slice(0, 2),
        why: 'Đa thức là tổng các số hạng $ax^n$, mỗi số hạng có quy tắc đạo hàm riêng.',
        signs: 'Hàm số là đa thức và đề hỏi đạo hàm.',
        work: [`Đạo hàm từng số hạng: ${P.c.map((c, k) => (c.isZero() ? null : `$(${new Poly([0].concat(Array(k - 1 < 0 ? 0 : k - 1).fill(0), [c])).tex().replace(/^$/, '0') ? new Poly(Array(k).fill(0).concat([c])).tex() : ''})'=${new Poly(Array(k).fill(0).concat([c])).deriv().tex()}$`)).filter(Boolean).join('; ')}.`, `Cộng lại: $y'=${dP.tex()}$.`],
        check: ['Số hạng tự do có đạo hàm bằng $0$; bậc của $y\'$ thấp hơn $y$ một bậc.'],
        casio: { guide: 'casio-derivative-at-point', title: 'Đạo hàm tại một điểm', note: 'Máy chỉ tính được **giá trị** đạo hàm tại một điểm, không cho biểu thức $y\'$.' },
        recap: '$(ax^n)^\\prime=nax^{n-1}$; hằng số đạo hàm bằng 0.',
        mistakes: ['Chỉ giảm số mũ mà quên nhân với số mũ.', 'Giữ lại số hạng tự do.', 'Nhầm đạo hàm với nguyên hàm.'],
      };
      out.hints = ['Áp dụng $(ax^n)^\\prime=nax^{n-1}$ cho từng số hạng.', 'Đạo hàm của hằng số bằng 0.'];
      return out;
    }
    if (level === 2) {
      const deg = rng.int(2, 4);
      const coefs = Array.from({ length: deg + 1 }, (_, i) => (i === deg ? rng.nonzero(-4, 4) : rng.int(-5, 5)));
      const P = new Poly(coefs);
      const x0 = rng.int(-3, 3);
      const val = P.deriv().at(x0);
      const real = num.deriv(P.expr(), x0);
      out.ver = closeTo(real, val.num(), 1e-6) ? pass('đạo hàm số bằng sai phân 5 điểm', `$y'(${x0})\\approx${Number(real.toFixed(6))}$.`) : failv('đạo hàm số', '');
      out.stem = `Cho hàm số $f(x)=${P.tex()}$. Giá trị của $f'(${x0})$ bằng`;
      if (type === 'short') Object.assign(out, short(val.num()));
      else Object.assign(out, mcq(rng, [val.num(), val.num() + 1, val.num() - 1, -val.num(), P.at(x0).num()].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
      out.finalMd = `$${val.num()}$`;
      out.parts = {
        restate: `Tính tốc độ thay đổi của $f$ tại điểm $x=${x0}$.`,
        given: [`$f(x)=${P.tex()}$`, `Điểm $x_0=${x0}$`],
        ask: `$f'(${x0})$.`,
        terms: ["$f'(x_0)$ là giá trị của đạo hàm $f'(x)$ khi thay $x=x_0$."],
        knowledge: kn.slice(0, 2),
        why: 'Muốn có giá trị đạo hàm tại một điểm, tìm $f\'(x)$ trước rồi thay số.',
        signs: 'Đề hỏi "$f\'(x_0)$" với $x_0$ cụ thể.',
        work: [`$f'(x)=${P.deriv().tex()}$.`, `Thay $x=${x0}$: $f'(${x0})=${P.deriv().tex().replace(/x/g, `\\cdot(${x0})`).length ? '' : ''}${val.num()}$.`.replace(/\$f'\((.*?)\)=.*\$\./, `$f'($1)=${val.num()}$.`)],
        check: ['Có thể kiểm tra bằng máy tính chức năng đạo hàm tại một điểm.'],
        casio: { guide: 'casio-derivative-at-point', title: 'Đạo hàm tại một điểm', note: 'Nhập hàm số và điểm $x_0$ để máy cho giá trị gần đúng của $f\'(x_0)$.' },
        recap: 'Tìm $f\'(x)$ → thay $x=x_0$.',
        mistakes: ['Thay $x_0$ vào $f$ thay vì vào $f\'$.', 'Sai dấu khi thay $x_0$ âm.'],
      };
      out.hints = ["Tính $f'(x)$ trước.", 'Thay $x_0$ vào $f\'(x)$.'];
      return out;
    }
    if (level === 3) {
      const kind = rng.pick(['chain', 'product', 'quot']);
      let exprS, tex, dval, workLines;
      const x0 = rng.int(-2, 3);
      if (kind === 'chain') {
        const a = rng.nonzero(-3, 3);
        const b = rng.int(-4, 4);
        const n = rng.int(3, 5);
        exprS = `(${a}*x+${b})^${n}`;
        tex = `(${lin(a, b)})^${n}`;
        dval = new Frac(n * a).mul(new Frac(a * x0 + b).pow(n - 1));
        workLines = [`Áp dụng $[(ax+b)^n]^\\prime=n\\,a\\,(ax+b)^{n-1}$ với $a=${a}$, $b=${b}$, $n=${n}$: $y'=${n * a}(${lin(a, b)})^{${n - 1}}$.`, `Thay $x=${x0}$: $y'(${x0})=${n * a}\\cdot(${a * x0 + b})^{${n - 1}}=${dval.tex()}$.`];
      } else if (kind === 'product') {
        const a = rng.nonzero(-2, 2);
        const b = rng.int(-3, 3);
        const c = rng.nonzero(-3, 3);
        const d = rng.int(-3, 3);
        const U = new Poly([b, 0, a]);
        const V = new Poly([d, c]);
        exprS = `(${U.expr()})*(${V.expr()})`;
        tex = `(${U.tex()})(${V.tex()})`;
        const dd = U.deriv().mul(V).add(U.mul(V.deriv()));
        dval = dd.at(x0);
        workLines = [`Đặt $u=${U.tex()}$, $v=${V.tex()}$ ⇒ $u'=${U.deriv().tex()}$, $v'=${V.deriv().tex()}$.`, `Quy tắc tích: $y'=u'v+uv'=(${U.deriv().tex()})(${V.tex()})+(${U.tex()})\\cdot${core.par(c)}$.`, `Thay $x=${x0}$: $u=${U.at(x0).tex()}$, $v=${V.at(x0).tex()}$, $u'=${U.deriv().at(x0).tex()}$, $v'=${c}$ ⇒ $y'(${x0})=${U.deriv().at(x0).tex()}\\cdot${core.par(V.at(x0).n)}+${core.par(U.at(x0).n)}\\cdot${core.par(c)}=${dval.tex()}$.`];
      } else {
        let a, b, c, d;
        do {
          a = rng.nonzero(-4, 4);
          b = rng.int(-4, 4);
          c = rng.nonzero(-3, 3);
          d = rng.int(-4, 4);
        } while (a * d - b * c === 0 || c * x0 + d === 0);
        exprS = `(${a}*x+${b})/(${c}*x+${d})`;
        tex = `\\dfrac{${lin(a, b)}}{${lin(c, d)}}`;
        const k = a * d - b * c;
        dval = new Frac(k, (c * x0 + d) ** 2);
        workLines = [`Quy tắc thương với $u=${lin(a, b)}$, $v=${lin(c, d)}$: $y'=\\dfrac{u'v-uv'}{v^2}=\\dfrac{${a}(${lin(c, d)})-(${lin(a, b)})\\cdot${core.par(c)}}{(${lin(c, d)})^2}=\\dfrac{${k}}{(${lin(c, d)})^2}$.`, `Thay $x=${x0}$: $y'(${x0})=\\dfrac{${k}}{(${c * x0 + d})^2}=${dval.tex()}$.`];
      }
      const real = num.deriv(exprS, x0);
      out.ver = closeTo(real, dval.num(), 1e-6) ? pass('đạo hàm số của biểu thức chưa khai triển (sai phân 5 điểm)', `$y'(${x0})\\approx${Number(real.toFixed(6))}$.`) : failv('đạo hàm số', `${real} vs ${dval.num()}`);
      out.stem = `Cho hàm số $y=${tex}$. Giá trị $y'(${x0})$ bằng`;
      if (type === 'short') {
        if (!isFinite10(dval)) retry();
        Object.assign(out, short(dval.num()));
      } else {
        const cands = [dval, dval.neg(), dval.add(1), dval.sub(1), dval.mul(2), new Frac(Math.round(dval.num()) + 3)];
        Object.assign(out, mcq(rng, cands.map((v, i) => ({ text: `$${v.tex()}$`, value: v.num(), correct: i === 0 })), { sort: true }));
      }
      out.finalMd = `$${dval.tex()}$`;
      out.parts = {
        restate: `Tính đạo hàm của hàm số (có dạng ${kind === 'chain' ? 'lũy thừa của một biểu thức bậc nhất' : kind === 'product' ? 'tích hai biểu thức' : 'thương hai biểu thức'}) tại $x=${x0}$.`,
        given: [`$y=${tex}$`, `Điểm $x_0=${x0}$`],
        ask: `$y'(${x0})$.`,
        terms: kind === 'chain' ? ['Hàm hợp là hàm có "hàm bên trong", ví dụ $(2x+1)^3$ có biểu thức bên trong là $2x+1$.'] : ['$u,v$ là các biểu thức chứa $x$ ở tử/mẫu hoặc hai thừa số; $u^\\prime,v^\\prime$ là đạo hàm của chúng.'],
        knowledge: kn.slice(kind === 'chain' ? 4 : kind === 'product' ? 2 : 3, kind === 'chain' ? 5 : kind === 'product' ? 3 : 4),
        why: 'Hàm số không phải đa thức đơn giản nên cần dùng đúng quy tắc đạo hàm.',
        signs: kind === 'chain' ? 'Lũy thừa của biểu thức chứa $x$.' : kind === 'product' ? 'Hai biểu thức chứa $x$ nhân với nhau.' : 'Một phân thức có $x$ ở cả tử và mẫu.',
        work: workLines,
        check: ['Có thể kiểm tra bằng máy tính chức năng đạo hàm tại một điểm.'],
        casio: { guide: 'casio-derivative-at-point', title: 'Đạo hàm tại một điểm', note: 'Nhập nguyên biểu thức chưa khai triển, máy trả về giá trị gần đúng.' },
        recap: kind === 'chain' ? 'Nhớ nhân thêm hệ số $a$ của biểu thức bên trong.' : kind === 'product' ? '$(uv)^\\prime=u^\\prime v+uv^\\prime$.' : '$\\left(\\dfrac uv\\right)^\\prime=\\dfrac{u^\\prime v-uv^\\prime}{v^2}$.',
        mistakes: ['Quên nhân đạo hàm của biểu thức bên trong.', 'Đạo hàm của tích bằng tích các đạo hàm (sai).', 'Đảo thứ tự $u^\\prime v-uv^\\prime$ trong quy tắc thương.'],
      };
      out.hints = ['Nhận dạng quy tắc: tích, thương hay hàm hợp?', 'Đạo hàm xong mới thay $x_0$.'];
      return out;
    }
    // level 4: tiếp tuyến
    const deg = rng.pick([2, 3]);
    const coefs = Array.from({ length: deg + 1 }, (_, i) => (i === deg ? rng.nonzero(-2, 2) : rng.int(-4, 4)));
    const P = new Poly(coefs);
    const x0 = rng.int(-2, 2);
    const kk = P.deriv().at(x0);
    const y0 = P.at(x0);
    const mm = y0.sub(kk.mul(x0));
    const ask = rng.pick(['m', 'sum']);
    const real = num.deriv(P.expr(), x0);
    const ok = closeTo(real, kk.num(), 1e-6) && closeTo(num.f(P.expr())(x0), y0.num(), 1e-9);
    out.ver = ok ? pass('đạo hàm số và giá trị hàm tại $x_0$; kiểm tra tiếp tuyến đi qua điểm tiếp xúc', `hệ số góc ≈ ${Number(real.toFixed(6))}.`) : failv('', '');
    const val = ask === 'm' ? mm : kk.add(mm);
    out.stem = `Tiếp tuyến của đồ thị hàm số $y=${P.tex()}$ tại điểm có hoành độ $x_0=${x0}$ có phương trình $y=kx+m$. ${ask === 'm' ? 'Giá trị của $m$ bằng' : 'Giá trị của $k+m$ bằng'}`;
    if (type === 'short') Object.assign(out, short(val.num()));
    else Object.assign(out, mcq(rng, [val.num(), val.num() + 1, val.num() - 1, -val.num(), y0.num(), kk.num()].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
    out.finalMd = `$${val.num()}$`;
    out.parts = {
      restate: 'Tiếp tuyến tại một điểm là đường thẳng "chạm" đồ thị tại điểm đó, có hệ số góc bằng đạo hàm tại điểm ấy.',
      given: [`$y=${P.tex()}$`, `Điểm tiếp xúc có hoành độ $x_0=${x0}$`],
      ask: ask === 'm' ? '$m$ trong phương trình tiếp tuyến $y=kx+m$.' : '$k+m$.',
      terms: ['**Hệ số góc** $k$ của tiếp tuyến bằng $f\'(x_0)$.', '**Tiếp điểm** là $M(x_0;\\ f(x_0))$.'],
      knowledge: [{ name: 'Phương trình tiếp tuyến', formula: 'y=f\'(x_0)(x-x_0)+f(x_0)', meaning: 'đi qua tiếp điểm và có hệ số góc $f\'(x_0)$' }],
      why: 'Phương trình tiếp tuyến chỉ cần ba đại lượng: $x_0$, $f(x_0)$ và $f\'(x_0)$.',
      signs: 'Đề nói "tiếp tuyến tại điểm có hoành độ $x_0$".',
      work: [`$f(${x0})=${y0.tex()}$ ⇒ tiếp điểm $M(${x0};\\ ${y0.tex()})$.`, `$f'(x)=${P.deriv().tex()}$ ⇒ $k=f'(${x0})=${kk.tex()}$.`, `Phương trình tiếp tuyến: $y=${kk.tex()}(x-${core.par(x0)})+${y0.tex()}$, tức $y=${kk.tex()}x${mm.sign() < 0 ? '' : '+'}${mm.tex()}$. Vậy $m=${mm.tex()}$${ask === 'sum' ? `, $k+m=${kk.add(mm).tex()}$` : ''}.`],
      check: [`Thay $x=${x0}$ vào $y=kx+m$: $${kk.tex()}\\cdot${core.par(x0)}+${core.par(mm.n)}=${y0.tex()}=f(${x0})$ ✓.`],
      casio: { guide: 'casio-derivative-at-point', title: 'Đạo hàm tại một điểm', note: 'Dùng máy tính $f\'(x_0)$ và $f(x_0)$ để kiểm tra $k$ và $m$.' },
      recap: 'Tìm $f(x_0)$ và $f\'(x_0)$ rồi viết $y=f\'(x_0)(x-x_0)+f(x_0)$.',
      mistakes: ['Nhầm $m$ với $f(x_0)$.', 'Quên khai triển $-kx_0$ khi đưa về dạng $y=kx+m$.'],
    };
    out.hints = ["Tính $f(x_0)$ và $f'(x_0)$.", 'Viết $y=f\'(x_0)(x-x_0)+f(x_0)$ rồi rút gọn.'];
    return out;
  },
};

// ---------- 6. Phương trình mũ, lôgarit ----------
const expLog = {
  key: 'g11.exp_log',
  grade: 11,
  lesson: 'g11-mu-logarit',
  problemType: 'pt-mu-logarit',
  title: 'Phương trình mũ và lôgarit',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    const kn = [
      { name: 'Phương trình mũ cơ bản', formula: 'a^{f(x)}=a^{g(x)}\\iff f(x)=g(x)\\ \\ (a>0,\\ a\\neq1)', meaning: 'cùng cơ số thì cho hai số mũ bằng nhau' },
      { name: 'Phương trình lôgarit cơ bản', formula: '\\log_a f(x)=b\\iff f(x)=a^b\\ \\ (f(x)>0)', meaning: 'điều kiện: biểu thức trong lôgarit phải dương' },
      { name: 'Tổng hai lôgarit cùng cơ số', formula: '\\log_aM+\\log_aN=\\log_a(MN)\\ \\ (M,N>0)', meaning: 'chỉ dùng khi cả hai biểu thức đều dương' },
    ];
    let value, stem, work, wrongs, ver, why, mistakes, signs, given, ask, check;
    if (level === 1) {
      const base = rng.pick([2, 3, 5]);
      const s = rng.int(-3, 4);
      const t = rng.int(1, 5);
      value = t - s;
      stem = `Nghiệm của phương trình $${base}^{x${s < 0 ? '-' : '+'}${Math.abs(s) || ''}}=${base ** t}$ là`;
      if (s === 0) stem = `Nghiệm của phương trình $${base}^{x}=${base ** t}$ là`;
      const lhs = (x) => Math.pow(base, x + s);
      ver = lhs(value) === base ** t ? pass('thay nghiệm vào phương trình', `$${base}^{${value + s}}=${base ** t}$.`) : failv('', '');
      work = [`Viết $${base ** t}=${base}^{${t}}$ để hai vế cùng cơ số $${base}$.`, `Hai lũy thừa cùng cơ số bằng nhau thì số mũ bằng nhau: $x${s < 0 ? '-' : '+'}${Math.abs(s)}=${t}\\Rightarrow x=${value}$.`];
      wrongs = [t + s, -value, value + 1, value - 1, t * s];
      why = 'Đưa về cùng cơ số rồi so sánh số mũ.';
      signs = 'Ẩn $x$ nằm ở số mũ; vế phải là lũy thừa của cùng cơ số.';
      given = [stem.replace('Nghiệm của phương trình', 'Phương trình').replace(' là', '')];
      ask = 'nghiệm $x$.';
      mistakes = ['Chuyển vế sai dấu khi giải $x+s=t$.', 'Quên viết vế phải dưới dạng lũy thừa cùng cơ số.'];
      check = [`Thay $x=${value}$: $${base}^{${value + s}}=${base ** t}$ ✓.`];
    } else if (level === 2) {
      const base = rng.pick([2, 3, 5]);
      const q = rng.int(1, 3);
      const p = rng.int(-4, 6);
      value = base ** q - p;
      stem = `Nghiệm của phương trình $\\log_{${base}}(x${p < 0 ? '-' : '+'}${Math.abs(p)})=${q}$ là`;
      if (p === 0) stem = `Nghiệm của phương trình $\\log_{${base}}x=${q}$ là`;
      ver = Math.abs(Math.log(value + p) / Math.log(base) - q) < 1e-9 && value + p > 0 ? pass('thay nghiệm vào phương trình gốc và kiểm tra điều kiện $x+p>0$', '') : failv('', '');
      work = [`**Điều kiện:** $x${p < 0 ? '-' : '+'}${Math.abs(p)}>0\\iff x>${-p}$.`, `Theo định nghĩa lôgarit: $x${p < 0 ? '-' : '+'}${Math.abs(p)}=${base}^{${q}}=${base ** q}$.`, `Suy ra $x=${base ** q}${p < 0 ? '+' : '-'}${Math.abs(p)}=${value}$, thỏa điều kiện $x>${-p}$ (vì $${value}>${-p}$).`];
      wrongs = [base * q - p, base ** q + p, value + 1, q - p, value - 1];
      why = 'Phương trình lôgarit cơ bản đổi sang dạng mũ theo định nghĩa.';
      signs = 'Ẩn $x$ nằm trong dấu $\\log$.';
      given = [`Phương trình $\\log_{${base}}(x${p < 0 ? '-' : '+'}${Math.abs(p)})=${q}$`];
      ask = 'nghiệm $x$.';
      mistakes = ['Quên đặt điều kiện biểu thức trong $\\log$ dương.', 'Nhầm $\\log_ab=c\\Rightarrow b=c^a$ (đúng là $b=a^c$).'];
      check = [`Thay $x=${value}$: $\\log_{${base}}(${value + p})=\\log_{${base}}${base ** q}=${q}$ ✓.`];
    } else if (level === 3) {
      // log2(x+p) + log2(x+r) = q : đúng 1 nghiệm hợp lệ
      let found = null;
      for (let tries = 0; tries < 400 && !found; tries++) {
        const p = rng.int(-3, 3);
        const r = rng.int(-3, 3);
        const q = rng.int(2, 6);
        // (x+p)(x+r)=2^q → x^2+(p+r)x+pr-2^q=0
        const B = p + r;
        const C = p * r - 2 ** q;
        const D = B * B - 4 * C;
        if (D <= 0 || !Number.isInteger(Math.sqrt(D))) continue;
        const sq = Math.sqrt(D);
        const rts = [(-B - sq) / 2, (-B + sq) / 2];
        if (!rts.every(Number.isInteger)) continue;
        const valid = rts.filter((x) => x + p > 0 && x + r > 0);
        if (valid.length === 1 && p !== r) found = { p, r, q, rts, valid: valid[0], B, C, D };
      }
      if (!found) retry();
      value = found.valid;
      const { p, r, q, rts, B, C, D } = found;
      const lg = (x) => Math.log2(x + p) + Math.log2(x + r) - q;
      let scan = [];
      for (let x = -40; x <= 40; x++) if (x + p > 0 && x + r > 0 && Math.abs(lg(x)) < 1e-9) scan.push(x);
      ver = scan.length === 1 && scan[0] === value && Math.abs(lg(value)) < 1e-9 ? pass('thay thử mọi số nguyên $x\\in[-40;40]$ thuộc tập xác định vào phương trình gốc', `chỉ $x=${value}$ thỏa.`) : failv('quét nguyên', JSON.stringify(scan));
      const tx = (v) => `x${v < 0 ? '-' : '+'}${Math.abs(v)}`;
      const t1 = p === 0 ? 'x' : tx(p);
      const t2 = r === 0 ? 'x' : tx(r);
      stem = `Nghiệm của phương trình $\\log_2(${t1})+\\log_2(${t2})=${q}$ là`;
      const other = rts.find((x) => x !== value);
      work = [
        `**Điều kiện:** $${t1}>0$ và $${t2}>0$, tức $x>${Math.max(-p, -r)}$.`,
        `Dùng $\\log_aM+\\log_aN=\\log_a(MN)$: $\\log_2[(${t1})(${t2})]=${q}\\iff(${t1})(${t2})=2^{${q}}=${2 ** q}$.`,
        `Khai triển: $${new Poly([C, B, 1]).tex()}=0$. $\\Delta=${D}$, hai nghiệm $x=${rts[0]}$ và $x=${rts[1]}$.`,
        `**Đối chiếu điều kiện $x>${Math.max(-p, -r)}$:** $x=${value}$ thỏa; $x=${other}$ không thỏa nên bị loại.`,
        `Vậy phương trình có nghiệm $x=${value}$.`,
      ];
      wrongs = [other, value + 1, value - 1, rts[0] + rts[1], 2 ** q];
      why = 'Gộp hai lôgarit cùng cơ số rồi đổi sang dạng mũ; nhưng phải đối chiếu điều kiện vì phép gộp có thể sinh nghiệm ngoại lai.';
      signs = 'Có tổng (hoặc hiệu) các $\\log$ cùng cơ số.';
      given = [`Phương trình $\\log_2(${t1})+\\log_2(${t2})=${q}$`];
      ask = 'nghiệm $x$ (nhớ loại nghiệm không thỏa điều kiện).';
      mistakes = ['Không đặt điều kiện nên nhận cả hai nghiệm.', 'Gộp $\\log_2(x+p)+\\log_2(x+r)$ thành $\\log_2(2x+p+r)$ (sai).'];
      check = [`Thay $x=${value}$: $\\log_2(${value + p})+\\log_2(${value + r})=${Math.log2(value + p) + Math.log2(value + r)}=${q}$ ✓.`];
    } else {
      // 4^x - m*2^x + n = 0 với nghiệm a,b
      let a, b;
      do {
        a = rng.int(0, 4);
        b = rng.int(0, 4);
      } while (a === b);
      const m = 2 ** a + 2 ** b;
      const n = 2 ** (a + b);
      const ask0 = rng.pick(['sum', 'prod']);
      value = ask0 === 'sum' ? a + b : a * b;
      if (ask0 === 'prod' && (a === 0 || b === 0)) retry();
      const g = (x) => 4 ** x - m * 2 ** x + n;
      const cnt = num.countZeros(g, -10, 10, 1e-3, 1e-9, 0.02);
      const subOk = Math.abs(g(a)) < 1e-9 && Math.abs(g(b)) < 1e-9;
      ver = subOk && cnt === 2 ? pass('thay nghiệm vào phương trình gốc và quét đổi dấu trên $[-10;10]$', 'đúng hai nghiệm.') : failv('', `cnt=${cnt}`);
      stem = `Gọi $x_1,x_2$ là các nghiệm của phương trình $4^x-${m}\\cdot2^x+${n}=0$. Giá trị của ${ask0 === 'sum' ? '$x_1+x_2$' : '$x_1\\cdot x_2$'} bằng`;
      work = [
        `**Đặt ẩn phụ.** $4^x=(2^x)^2$. Đặt $t=2^x$ với $t>0$, phương trình thành $t^2-${m}t+${n}=0$.`,
        `Giải: $\\Delta=${m * m - 4 * n}$, suy ra $t=${2 ** a}$ hoặc $t=${2 ** b}$ (cả hai đều dương nên nhận).`,
        `Quay lại: $2^x=${2 ** a}\\Rightarrow x=${a}$; $2^x=${2 ** b}\\Rightarrow x=${b}$.`,
        ask0 === 'sum' ? `Vậy $x_1+x_2=${a}+${b}=${a + b}$.` : `Vậy $x_1\\cdot x_2=${a}\\cdot${b}=${a * b}$.`,
      ];
      wrongs = ask0 === 'sum' ? [a * b, 2 ** a + 2 ** b, a + b + 1, a + b - 1, n] : [a + b, 2 ** (a + b), a * b + 1, a * b - 1, n];
      why = 'Phương trình có $4^x$ và $2^x$ nên đặt $t=2^x$ để đưa về phương trình bậc hai.';
      signs = 'Có hai lũy thừa cùng ẩn $x$ với cơ số liên hệ ($4=2^2$).';
      given = [`Phương trình $4^x-${m}\\cdot2^x+${n}=0$`];
      ask = ask0 === 'sum' ? '$x_1+x_2$.' : '$x_1x_2$.';
      mistakes = ['Quên điều kiện $t>0$.', 'Nhầm nghiệm $t$ với nghiệm $x$ (phải quay lại $2^x=t$).'];
      check = [`Thay $x=${a}$ và $x=${b}$ vào phương trình gốc đều cho $0$ ✓.`];
    }
    out.ver = ver;
    out.stem = stem;
    if (type === 'short') Object.assign(out, short(value));
    else Object.assign(out, mcq(rng, [value, ...wrongs].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
    out.finalMd = `$${value}$`;
    out.parts = {
      restate: 'Tìm giá trị của $x$ làm phương trình đúng.',
      given,
      ask,
      terms: ['**Lôgarit** $\\log_ab=c$ nghĩa là $a^c=b$.', '**Điều kiện xác định** bảo đảm mọi biểu thức đều có nghĩa.'],
      knowledge: kn,
      why,
      signs,
      work,
      check,
      casio: { guide: 'casio-logexp', title: 'Kiểm tra nghiệm phương trình mũ/lôgarit', note: 'Thay nghiệm tìm được vào hai vế để kiểm tra (cũng có thể dùng $\\log_ab$ hoặc phím SOLVE nếu máy hỗ trợ).' },
      recap: 'Đặt điều kiện → đưa về cùng cơ số / đặt ẩn phụ → giải → đối chiếu điều kiện.',
      mistakes,
    };
    out.hints = ['Đặt điều kiện xác định trước.', 'Đưa về dạng cơ bản (cùng cơ số hoặc đặt ẩn phụ).'];
    return out;
  },
};

// ---------- 7. Xác suất cổ điển ----------
function sumFrac(n, d) {
  return new Frac(n, d);
}
const probability = {
  key: 'g11.probability',
  grade: 11,
  lesson: 'g11-xac-suat',
  problemType: 'xac-suat-co-dien',
  title: 'Xác suất cổ điển',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    const kn = [
      { name: 'Xác suất cổ điển', formula: 'P(A)=\\dfrac{n(A)}{n(\\Omega)}', meaning: '$n(\\Omega)$ là số kết quả có thể xảy ra (đồng khả năng), $n(A)$ là số kết quả thuận lợi cho biến cố $A$' },
      { name: 'Biến cố đối', formula: 'P(\\bar A)=1-P(A)', meaning: 'dùng khi đề có "ít nhất"' },
    ];
    let nOmega, nA, stem, work, given, signs, why, mistakes, brute;
    if (level === 1) {
      const ev = rng.pick([
        { t: 'xuất hiện mặt có số chấm chẵn', f: (k) => k % 2 === 0 },
        { t: 'xuất hiện mặt có số chấm chia hết cho 3', f: (k) => k % 3 === 0 },
        { t: 'xuất hiện mặt có số chấm lớn hơn 4', f: (k) => k > 4 },
        { t: 'xuất hiện mặt có số chấm là số nguyên tố', f: (k) => [2, 3, 5].includes(k) },
      ]);
      nOmega = 6;
      nA = [1, 2, 3, 4, 5, 6].filter(ev.f).length;
      brute = nA;
      stem = `Gieo một con xúc xắc cân đối, đồng chất. Xác suất của biến cố "${ev.t}" là`;
      work = [`Không gian mẫu $\\Omega=\\{1;2;3;4;5;6\\}$ nên $n(\\Omega)=6$.`, `Các kết quả thuận lợi: ${[1, 2, 3, 4, 5, 6].filter(ev.f).join(', ')} ⇒ $n(A)=${nA}$.`, `$P(A)=\\dfrac{${nA}}{6}=${sumFrac(nA, 6).tex()}$.`];
      given = ['Gieo 1 con xúc xắc 6 mặt cân đối'];
      signs = 'Các kết quả đồng khả năng và đếm được.';
      why = 'Bài toán thuộc dạng xác suất cổ điển: đếm kết quả thuận lợi và tổng số kết quả.';
      mistakes = ['Quên rằng xúc xắc có 6 mặt (chia cho sai).', 'Không xem số 1 không phải số nguyên tố.'];
    } else if (level === 2) {
      const red = rng.int(3, 6);
      const blue = rng.int(3, 6);
      const n = red + blue;
      const kind = rng.pick(['same', 'diff']);
      nOmega = comb(n, 2);
      nA = kind === 'same' ? comb(red, 2) + comb(blue, 2) : red * blue;
      // đếm vét cạn
      let cnt = 0;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const ci = i < red ? 'r' : 'b';
          const cj = j < red ? 'r' : 'b';
          if ((kind === 'same') === (ci === cj)) cnt++;
        }
      brute = cnt;
      stem = `Một hộp chứa ${red} viên bi đỏ và ${blue} viên bi xanh có kích thước như nhau. Lấy ngẫu nhiên đồng thời 2 viên bi. Xác suất để hai viên bi lấy được ${kind === 'same' ? 'cùng màu' : 'khác màu'} là`;
      work = [`Số cách lấy 2 viên từ ${n} viên: $n(\\Omega)=C_{${n}}^{2}=${nOmega}$.`, kind === 'same' ? `Cùng màu: hoặc cùng đỏ ($C_{${red}}^{2}=${comb(red, 2)}$) hoặc cùng xanh ($C_{${blue}}^{2}=${comb(blue, 2)}$) ⇒ $n(A)=${comb(red, 2)}+${comb(blue, 2)}=${nA}$ (quy tắc cộng).` : `Khác màu: 1 đỏ và 1 xanh ⇒ $n(A)=C_{${red}}^{1}\\cdot C_{${blue}}^{1}=${red}\\cdot${blue}=${nA}$ (quy tắc nhân).`, `$P(A)=\\dfrac{${nA}}{${nOmega}}=${sumFrac(nA, nOmega).tex()}$.`];
      given = [`${red} bi đỏ, ${blue} bi xanh`, 'Lấy đồng thời 2 viên'];
      signs = 'Lấy đồng thời một số vật từ hộp ⇒ dùng tổ hợp.';
      why = 'Lấy đồng thời nên không xét thứ tự: dùng tổ hợp để đếm.';
      mistakes = ['Dùng chỉnh hợp thay vì tổ hợp.', 'Nhầm "cùng màu" với chỉ một màu.'];
    } else if (level === 3) {
      const red = rng.int(3, 5);
      const blue = rng.int(3, 5);
      const n = red + blue;
      nOmega = comb(n, 3);
      nA = comb(n, 3) - comb(blue, 3);
      let cnt = 0;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) if (i < red || j < red || k < red) cnt++;
      brute = cnt;
      stem = `Một hộp chứa ${red} viên bi đỏ và ${blue} viên bi xanh. Lấy ngẫu nhiên 3 viên bi. Xác suất để trong 3 viên bi lấy được có ít nhất 1 viên bi đỏ là`;
      work = [`$n(\\Omega)=C_{${n}}^{3}=${nOmega}$.`, `Biến cố đối $\\bar A$: "không có bi đỏ nào", tức cả 3 bi đều xanh: $n(\\bar A)=C_{${blue}}^{3}=${comb(blue, 3)}$.`, `$P(A)=1-P(\\bar A)=1-\\dfrac{${comb(blue, 3)}}{${nOmega}}=\\dfrac{${nA}}{${nOmega}}=${sumFrac(nA, nOmega).tex()}$.`];
      given = [`${red} bi đỏ, ${blue} bi xanh`, 'Lấy 3 viên, cần "ít nhất 1 viên đỏ"'];
      signs = 'Cụm "ít nhất" ⇒ dùng biến cố đối.';
      why = '"Ít nhất 1" gồm nhiều trường hợp; tính phần bù (không có viên đỏ nào) sẽ gọn hơn.';
      mistakes = ['Chia nhiều trường hợp rồi sót hoặc trùng.', 'Quên lấy $1-P(\\bar A)$.'];
    } else {
      const kind = rng.pick(['sum', 'prod']);
      nOmega = 36;
      if (kind === 'sum') {
        const s = rng.int(4, 10);
        let cnt = 0;
        for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b === s) cnt++;
        nA = cnt;
        brute = cnt;
        stem = `Gieo hai con xúc xắc cân đối, đồng chất. Xác suất để tổng số chấm xuất hiện trên hai con xúc xắc bằng $${s}$ là`;
        const pairs = [];
        for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b === s) pairs.push(`(${a};${b})`);
        work = [`Mỗi kết quả là một cặp có thứ tự $(a;b)$ nên $n(\\Omega)=6\\cdot6=36$.`, `Các cặp có tổng $${s}$: ${pairs.join(', ')} ⇒ $n(A)=${nA}$.`, `$P(A)=\\dfrac{${nA}}{36}=${sumFrac(nA, 36).tex()}$.`];
        given = ['Gieo 2 con xúc xắc, xem cặp kết quả $(a;b)$'];
        signs = 'Hai phép thử độc lập: số kết quả là tích.';
        why = 'Liệt kê các cặp thuận lợi để không bỏ sót (nhớ $(a;b)$ khác $(b;a)$).';
        mistakes = ['Coi $(2;3)$ và $(3;2)$ là một kết quả.', 'Dùng $n(\\Omega)=12$.'];
      } else {
        let cnt = 0;
        for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if ((a * b) % 2 === 0) cnt++;
        nA = cnt;
        brute = cnt;
        stem = 'Gieo hai con xúc xắc cân đối, đồng chất. Xác suất để tích số chấm xuất hiện trên hai con xúc xắc là số chẵn bằng';
        work = [`$n(\\Omega)=36$.`, `Biến cố đối $\\bar A$: tích là số **lẻ** ⇔ cả hai số chấm đều lẻ: $3\\cdot3=9$ cách.`, `$n(A)=36-9=${nA}$, nên $P(A)=\\dfrac{${nA}}{36}=${sumFrac(nA, 36).tex()}$.`];
        given = ['Gieo 2 con xúc xắc'];
        signs = '"Tích là số chẵn" khó đếm trực tiếp ⇒ đếm phần bù.';
        why = 'Tích chẵn ⇔ ít nhất một số chẵn; phần bù (cả hai lẻ) dễ đếm hơn.';
        mistakes = ['Chỉ đếm trường hợp "cả hai chẵn".', 'Quên đếm các cặp một chẵn một lẻ.'];
      }
    }
    const P = sumFrac(nA, nOmega);
    out.ver = brute === nA ? pass('đếm vét cạn các kết quả thuận lợi bằng vòng lặp', `$n(A)=${nA}$, $n(\\Omega)=${nOmega}$.`) : failv('vét cạn', `${brute} vs ${nA}`);
    out.stem = stem;
    if (type === 'short') {
      // hỏi số kết quả thuận lợi (số nguyên) hoặc P nếu là số thập phân hữu hạn
      if (isFinite10(P) && rng.bool(0.5)) {
        out.stem = stem.replace(/ là$/, '').replace(/ bằng$/, '') + ' bằng bao nhiêu? (viết dạng số thập phân)';
        out.stem = out.stem.replace(' bằng bao nhiêu? (viết dạng số thập phân)', ' là bao nhiêu? (viết dưới dạng số thập phân)');
        Object.assign(out, short(P.num()));
        out.finalMd = `$${decTex(P.num())}$`;
      } else {
        out.stem = stem.replace(/Xác suất để (.*?) (là|bằng)$/, 'Số kết quả thuận lợi cho biến cố "$1" là bao nhiêu?').replace(/^(.*)Xác suất của biến cố "(.*)" là$/, '$1Có bao nhiêu kết quả thuận lợi cho biến cố "$2"?');
        if (out.stem === stem) out.stem = stem.replace(/Xác suất/, 'Có bao nhiêu kết quả thuận lợi (số phần tử của biến cố) trong bài toán tính xác suất');
        Object.assign(out, short(nA));
        out.finalMd = `$${nA}$`;
      }
    } else {
      const wr = [P.neg().add(1), new Frac(nA, nOmega + 1), new Frac(nA + 1, nOmega), new Frac(nA, nOmega * 2), new Frac(nOmega - nA + 1, nOmega), new Frac(1, nOmega)].filter((f) => f.d !== 0 && !f.eq(P));
      const items = [P, ...wr].map((f, i) => ({ text: `$${f.tex()}$`, value: f.num(), correct: i === 0 }));
      Object.assign(out, mcq(rng, items, { sort: true }));
      out.finalMd = `$${P.tex()}$`;
    }
    out.parts = {
      restate: 'Xác suất cho biết khả năng xảy ra của một sự kiện. Ở đây các kết quả đều có khả năng như nhau nên ta chỉ cần đếm.',
      given,
      ask: out.stem.includes('kết quả thuận lợi') ? 'số kết quả thuận lợi.' : 'xác suất của biến cố.',
      terms: ['**Không gian mẫu** $\\Omega$: tập mọi kết quả có thể xảy ra.', '**Biến cố** $A$: tập các kết quả thuận lợi.'],
      knowledge: kn,
      why,
      signs,
      work,
      check: ['Xác suất luôn nằm trong đoạn $[0;1]$.'],
      casio: { guide: 'casio-combinatorics', title: 'Tổ hợp, chỉnh hợp, giai thừa', note: 'Dùng nCr để tính nhanh các số tổ hợp trong $n(\\Omega)$ và $n(A)$.' },
      recap: 'Tính $n(\\Omega)$ → tính $n(A)$ (dùng tổ hợp, quy tắc nhân, biến cố đối) → lấy tỉ số.',
      mistakes,
    };
    out.hints = ['Tính số phần tử của không gian mẫu.', 'Đếm số kết quả thuận lợi (có thể dùng biến cố đối).'];
    return out;
  },
};

// ---------- 8. Đúng / Sai về đạo hàm ----------
const tfDerivative = {
  key: 'g11.tf_derivative',
  grade: 11,
  lesson: 'g11-dao-ham',
  problemType: 'dung-sai-dao-ham',
  title: 'Đúng/Sai về đạo hàm',
  types: ['tf'],
  levels: [2, 3],
  gen(rng, type, level) {
    const P = new Poly([rng.int(-5, 5), rng.int(-5, 5), rng.nonzero(-3, 3), rng.nonzero(-2, 2)]);
    const dP = P.deriv();
    const x0 = rng.pick([-2, -1, 1, 2]);
    const f = num.f(P.expr());
    const dnum = (x) => num.deriv(P.expr(), x);
    const k = dP.at(x0);
    const y0 = P.at(x0);
    const m = y0.sub(k.mul(x0));
    const wrongDP = new Poly([dP.coef(0).add(1), dP.coef(1), dP.coef(2)]);
    const D = dP.coef(1).n * dP.coef(1).n - 4 * dP.coef(2).n * dP.coef(0).n;
    const nRoots = D > 0 ? 2 : D === 0 ? 1 : 0;
    const wrongRoots = nRoots === 2 ? 0 : 2;
    const slots = [
      {
        ok: `$f'(x)=${dP.tex()}$.`,
        bad: `$f'(x)=${wrongDP.tex()}$.`,
        why: `Đạo hàm từng số hạng: $f'(x)=${dP.tex()}$.`,
        evalTruth: (isOk) => {
          const Q = isOk ? dP : wrongDP;
          return [-2, -1, 0.5, 1, 3].every((x) => closeTo(dnum(x), Q.atN(x), 1e-6));
        },
      },
      {
        ok: `$f'(${x0})=${k.tex()}$.`,
        bad: `$f'(${x0})=${k.add(2).tex()}$.`,
        why: `Thay $x=${x0}$ vào $f'(x)$ được $${k.tex()}$.`,
        evalTruth: (isOk) => closeTo(dnum(x0), isOk ? k.num() : k.add(2).num(), 1e-6),
      },
      {
        ok: `Tiếp tuyến của đồ thị tại điểm có hoành độ $x=${x0}$ có phương trình $y=${k.tex()}x${m.sign() < 0 ? '' : '+'}${m.tex()}$.`.replace('x+-', 'x-'),
        bad: `Tiếp tuyến của đồ thị tại điểm có hoành độ $x=${x0}$ có phương trình $y=${k.tex()}x${m.add(1).sign() < 0 ? '' : '+'}${m.add(1).tex()}$.`.replace('x+-', 'x-'),
        why: `Tiếp tuyến: $y=f'(${x0})(x-${core.par(x0)})+f(${x0})$ với $f(${x0})=${y0.tex()}$, thu gọn được $y=${k.tex()}x${m.sign() < 0 ? '' : '+'}${m.tex()}$.`,
        evalTruth: (isOk) => {
          const mm = isOk ? m : m.add(1);
          // đường thẳng y=kx+mm phải đi qua (x0,f(x0)) với hệ số góc f'(x0)
          return closeTo(k.num() * x0 + mm.num(), f(x0), 1e-9) && closeTo(dnum(x0), k.num(), 1e-6);
        },
      },
      {
        ok: `Phương trình $f'(x)=0$ có ${nRoots === 0 ? 'không có nghiệm thực nào' : nRoots === 1 ? 'đúng một nghiệm thực (nghiệm kép)' : 'hai nghiệm thực phân biệt'}.`,
        bad: `Phương trình $f'(x)=0$ có ${wrongRoots === 0 ? 'không có nghiệm thực nào' : wrongRoots === 1 ? 'đúng một nghiệm thực (nghiệm kép)' : 'hai nghiệm thực phân biệt'}.`,
        why: `$f'(x)=${dP.tex()}$ có $\\Delta=${D}$ ${D > 0 ? '$>0$ nên có hai nghiệm phân biệt' : D === 0 ? '$=0$ nên có nghiệm kép' : '$<0$ nên vô nghiệm'}.`,
        evalTruth: (isOk) => {
          const want = isOk ? nRoots : wrongRoots;
          // đếm số nghiệm thực của f'(x)=0 bằng quét lưới trên dùng đạo hàm số
          const cnt = num.countZeros((x) => dnum(x), -30, 30, 2e-3, 1e-3, 0.03);
          return cnt === want;
        },
      },
    ];
    const t = tf(rng, slots);
    const ver = t.tfOk ? pass('đối chiếu từng ý bằng đạo hàm số (sai phân 5 điểm) và quét lưới nghiệm của $f\'$', '') : failv('kiểm tra từng ý', t.tfBad.join(', '));
    const out = { level, ver, statements: t.statements };
    out.stem = `Cho hàm số $f(x)=${P.tex()}$. Xét tính đúng/sai của các mệnh đề sau:`;
    out.parts = {
      restate: 'Với mỗi mệnh đề, tự tính đạo hàm rồi so sánh để kết luận đúng hay sai.',
      given: [`$f(x)=${P.tex()}$`],
      ask: 'xác định đúng/sai từng mệnh đề.',
      terms: ["$f'(x_0)$: giá trị đạo hàm tại $x_0$; chính là hệ số góc tiếp tuyến tại điểm có hoành độ $x_0$."],
      knowledge: kn0(),
      why: 'Mọi mệnh đề đều xuất phát từ $f\'(x)$, nên tìm $f\'(x)$ trước.',
      signs: 'Đề cho một hàm và nhiều nhận định về đạo hàm, tiếp tuyến.',
      work: [`$f'(x)=${dP.tex()}$.`, ...t.statements.map((s, i) => `**(${'abcd'[i]}) ${s.truth ? 'ĐÚNG' : 'SAI'}.** ${s.explain}`)],
      check: ['Thử lại từng giá trị bằng cách tính cẩn thận lần hai.'],
      casio: { guide: 'casio-derivative-at-point', title: 'Đạo hàm tại một điểm', note: 'Kiểm tra giá trị $f\'(x_0)$ bằng máy tính.' },
      recap: 'Tìm $f\'(x)$ → thay số → viết tiếp tuyến → xét nghiệm của $f\'$.',
      mistakes: ['Sai hệ số khi đạo hàm số hạng bậc cao.', 'Quên dấu khi thay $x_0$ âm.'],
    };
    out.finalMd = t.statements.map((s, i) => `(${'abcd'[i]}) ${s.truth ? 'Đúng' : 'Sai'}`).join('; ');
    out.hints = ["Tính $f'(x)$ trước.", 'Kiểm tra từng ý độc lập.'];
    return out;
  },
};
function kn0() {
  return [
    { name: 'Đạo hàm lũy thừa', formula: '(x^n)^\\prime=nx^{n-1}', meaning: 'hằng số có đạo hàm bằng 0' },
    { name: 'Tiếp tuyến', formula: 'y=f\'(x_0)(x-x_0)+f(x_0)', meaning: 'đi qua tiếp điểm, hệ số góc $f\'(x_0)$' },
  ];
}

module.exports = [arith, geom, limitSeq, trig, derivative, expLog, probability, tfDerivative];

}, {"./kit":"src/generators/kit.js"}],
"src/generators/g12.js": [function (module, exports, require, __dirname, __filename) {
'use strict'; module.exports = [...require('./g12_calc'), ...require('./g12_geo'), ...((typeof window !== 'undefined' && typeof window.MT_ND_GEN === 'function') ? window.MT_ND_GEN(require('./kit')) : []), ...((typeof window !== 'undefined' && typeof window.MT_DC_GEN === 'function') ? window.MT_DC_GEN(require('./kit')) : [])];

}, {"./g12_calc":"src/generators/g12_calc.js","./g12_geo":"src/generators/g12_geo.js","./kit":"src/generators/kit.js"}],
"src/generators/g12_calc.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Lớp 12 – Giải tích: đơn điệu, cực trị, GTLN-GTNN, tiệm cận, nguyên hàm, tích phân, diện tích – thể tích. */
const K = require('./kit');
const { core, retry, mcq, short, tf, pass, failv, closeTo, num, isFinite10 } = K;
const { Frac, F, Poly, decTex } = core;

const INF = Infinity;
const infTex = (v) => (v === -INF ? '-\\infty' : v === INF ? '+\\infty' : String(v));
const itv = (lo, hi) => `(${infTex(lo)};\\ ${infTex(hi)})`;

function cubicFrom(a, p, q, d) {
  const twoB = -3 * a * (p + q);
  if (twoB % 2 !== 0) return null;
  return new Poly([d, 3 * a * p * q, twoB / 2, a]);
}
function pickCubic(rng, o = {}) {
  for (let i = 0; i < 300; i++) {
    const a = rng.pick(o.as || [1, 2, -1, -2]);
    let p = rng.int(o.lo === undefined ? -4 : o.lo, o.hi === undefined ? 4 : o.hi);
    let q = rng.int(o.lo === undefined ? -4 : o.lo, o.hi === undefined ? 4 : o.hi);
    if (p === q) continue;
    if (p > q) [p, q] = [q, p];
    if (o.maxGap && q - p > o.maxGap) continue;
    const f = cubicFrom(a, p, q, rng.int(-6, 6));
    if (!f) continue;
    return { a, p, q, f, fp: f.deriv() };
  }
  retry();
}
function monoAnalytic(a, p, q, lo, hi, dir) {
  const incOuter = a > 0;
  const inner = lo >= p && hi <= q;
  const outer = hi <= p || lo >= q;
  if (dir > 0) return incOuter ? outer : inner;
  return incOuter ? inner : outer;
}
function monoSample(fp, lo, hi, dir) {
  const L = lo === -INF ? -60 : lo;
  const H = hi === INF ? 60 : hi;
  for (let i = 1; i < 400; i++) {
    const x = L + ((H - L) * i) / 400;
    if (fp(x) * dir < -1e-9) return false;
  }
  return true;
}
const kn = {
  mono: { name: 'Đơn điệu và dấu đạo hàm', formula: "f'(x)>0\\Rightarrow f\\ \\text{đồng biến};\\quad f'(x)<0\\Rightarrow f\\ \\text{nghịch biến}", meaning: 'xét dấu $f\'(x)$ trên từng khoảng' },
  ext: { name: 'Cực trị', formula: "f'\\ \\text{đổi dấu tại}\\ x_0\\Rightarrow x_0\\ \\text{là điểm cực trị}", meaning: '$f\'$ đổi dấu từ $+$ sang $-$: cực đại; từ $-$ sang $+$: cực tiểu' },
};

// ---------- 1. Tính đơn điệu ----------
const monotonic = {
  key: 'g12.monotonic',
  grade: 12,
  lesson: 'g12-ung-dung-dao-ham',
  problemType: 'tinh-don-dieu',
  title: 'Tính đơn điệu của hàm số',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  combos: { 1: ['mcq'], 2: ['mcq', 'short'], 3: ['mcq', 'short'], 4: ['mcq', 'short'] },
  gen(rng, type, level) {
    const out = { level };
    if (level === 1) {
      const c = pickCubic(rng);
      const dir = rng.pick([1, -1]);
      const cands = [[-INF, c.p], [c.p, c.q], [c.q, INF], [c.p, INF], [-INF, c.q], [c.p - 1, c.q + 1], [c.p - 1, c.p + 1], [-INF, INF]];
      const fpf = (x) => c.fp.atN(x);
      let agree = true;
      const truths = cands.map(([lo, hi]) => {
        const an = monoAnalytic(c.a, c.p, c.q, lo, hi, dir);
        if (an !== monoSample(fpf, lo, hi, dir)) agree = false;
        return an;
      });
      const T = cands.map((_, i) => i).filter((i) => truths[i]);
      const Fl = cands.map((_, i) => i).filter((i) => !truths[i]);
      if (!T.length || Fl.length < 3) retry();
      const ti = rng.pick(T);
      const chosen = [ti, ...rng.sample(Fl, 3)];
      const items = chosen.map((i) => ({ text: `$${itv(cands[i][0], cands[i][1])}$`, correct: i === ti }));
      Object.assign(out, mcq(rng, items));
      const word = dir > 0 ? 'đồng biến' : 'nghịch biến';
      out.stem = `Cho hàm số $y=${c.f.tex()}$. Hàm số ${word} trên khoảng nào sau đây?`;
      out.ver = agree ? pass('so sánh kết luận bằng xét dấu với lấy mẫu $f\'(x)$ tại 399 điểm trong từng khoảng đề cho', '') : failv('lấy mẫu', '');
      out.finalMd = `$${itv(cands[ti][0], cands[ti][1])}$`;
      out.parts = {
        restate: `Tìm khoảng mà trên đó đồ thị hàm số đi ${dir > 0 ? 'lên' : 'xuống'} (khi $x$ tăng).`,
        given: [`$y=${c.f.tex()}$`],
        ask: `khoảng trên đó hàm số ${word}.`,
        terms: ['**Đồng biến**: $x$ tăng thì $y$ tăng. **Nghịch biến**: $x$ tăng thì $y$ giảm.', "**$y'$** là đạo hàm của $y$."],
        knowledge: [kn.mono],
        why: "Dấu của đạo hàm cho biết hàm số đang tăng hay giảm; ta tìm các điểm làm $y'=0$ rồi xét dấu.",
        signs: 'Đề hỏi "đồng biến/nghịch biến trên khoảng nào".',
        work: [
          `$y'=${c.fp.tex()}$.`,
          `$y'=0\\iff x=${c.p}$ hoặc $x=${c.q}$ (hệ số cao nhất $${c.fp.coef(2).n}${c.a > 0 ? '>0' : '<0'}$).`,
          `Vì hệ số của $x^2$ trong $y'$ là ${c.a > 0 ? 'dương' : 'âm'}, $y'$ ${c.a > 0 ? 'dương' : 'âm'} khi $x$ nằm ngoài $[${c.p};${c.q}]$ và ${c.a > 0 ? 'âm' : 'dương'} khi $x\\in(${c.p};${c.q})$.`,
          `Do đó hàm số đồng biến trên ${c.a > 0 ? `$(-\\infty;${c.p})$ và $(${c.q};+\\infty)$` : `$(${c.p};${c.q})$`}, nghịch biến trên ${c.a > 0 ? `$(${c.p};${c.q})$` : `$(-\\infty;${c.p})$ và $(${c.q};+\\infty)$`}.`,
          `Đáp án là $${itv(cands[ti][0], cands[ti][1])}$.`,
        ],
        check: ['Thử một điểm trong khoảng vào $y\'$ để kiểm tra dấu.'],
        casio: { guide: 'casio-derivative-at-point', title: 'Đạo hàm tại một điểm', note: 'Tính $f\'(x_0)$ tại vài điểm đại diện để kiểm tra dấu.' },
        recap: "Tìm $y'$ → nghiệm của $y'=0$ → xét dấu $y'$ → kết luận khoảng.",
        mistakes: ['Nhầm đồng biến với nghịch biến.', 'Chọn khoảng chứa điểm cực trị (đạo hàm đổi dấu trong khoảng đó).'],
      };
      out.hints = ["Tính $y'$ và tìm nghiệm.", "Xét dấu $y'$ trên từng khoảng."];
      return out;
    }
    if (level === 2) {
      const kind = rng.pick(['mult', 'biquad']);
      if (kind === 'mult') {
        const roots = rng.sample([-4, -3, -2, -1, 0, 1, 2, 3, 4], 3).sort((a, b) => a - b);
        const mults = rng.shuffle([1, 2, 3, 1, 2]).slice(0, 3);
        if (!mults.some((m) => m % 2 === 0)) retry();
        const cnt = mults.filter((m) => m % 2 === 1).length;
        const fp = (x) => roots.reduce((acc, r, i) => acc * Math.pow(x - r, mults[i]), 1);
        let ch = 0;
        roots.forEach((r) => {
          const l = fp(r - 0.3);
          const rr = fp(r + 0.3);
          if (l * rr < 0) ch++;
        });
        out.ver = ch === cnt ? pass("đếm số nghiệm mà $f'(x)$ đổi dấu bằng cách tính $f'$ tại hai điểm sát hai bên mỗi nghiệm", `có ${cnt} điểm đổi dấu.`) : failv('đổi dấu', `${ch} vs ${cnt}`);
        const fac = roots.map((r, i) => `(x${r < 0 ? '+' : '-'}${Math.abs(r) || ''})${mults[i] > 1 ? '^' + mults[i] : ''}`.replace('(x-)', 'x').replace('(x+)', 'x'));
        const facs = roots.map((r, i) => `${r === 0 ? 'x' : `(x${r < 0 ? '+' : '-'}${Math.abs(r)})`}${mults[i] > 1 ? `^{${mults[i]}}` : ''}`);
        out.stem = `Cho hàm số $f(x)$ có đạo hàm $f'(x)=${facs.join('')}$ với mọi $x\\in\\mathbb{R}$. Số điểm cực trị của hàm số $f(x)$ là`;
        if (type === 'short') Object.assign(out, short(cnt));
        else Object.assign(out, mcq(rng, [cnt, cnt + 1, cnt - 1, 3, 4, 2, 0].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })).filter((o) => o.value >= 0), { sort: true }));
        out.finalMd = `$${cnt}$`;
        out.parts = {
          restate: "Đề cho đạo hàm đã phân tích thành nhân tử. Cần đếm số nghiệm của $f'(x)=0$ mà tại đó $f'$ **đổi dấu**.",
          given: [`$f'(x)=${facs.join('')}$`],
          ask: 'số điểm cực trị.',
          terms: ['**Điểm cực trị** là điểm mà tại đó đạo hàm bằng 0 (hoặc không xác định) và **đổi dấu**.', '**Bội** của nghiệm là số mũ của nhân tử tương ứng.'],
          knowledge: [kn.ext, { name: 'Nghiệm bội chẵn / lẻ', formula: '\\text{bội lẻ: }f\'\\ \\text{đổi dấu};\\ \\text{bội chẵn: }f\'\\ \\text{không đổi dấu}', meaning: 'chỉ nghiệm bội lẻ cho cực trị' }],
          why: "Có $f'=0$ chưa chắc có cực trị; phải xét $f'$ có đổi dấu hay không.",
          signs: 'Đề cho $f\'(x)$ dưới dạng tích các nhân tử có số mũ.',
          work: [`Nghiệm của $f'(x)=0$: ${roots.map((r, i) => `$x=${r}$ (bội ${mults[i]})`).join(', ')}.`, `Bội chẵn không làm $f'$ đổi dấu ⇒ không là cực trị. Bội lẻ: ${roots.filter((r, i) => mults[i] % 2).map((r) => `$x=${r}$`).join(', ')}.`, `Vậy có **${cnt}** điểm cực trị.`],
          check: ['Chọn hai điểm sát hai bên mỗi nghiệm, tính dấu $f\'$ để kiểm tra.'],
          casio: { note: 'Dạng này dùng lập luận về dấu; máy tính chỉ giúp thử dấu tại vài điểm.' },
          recap: 'Chỉ nghiệm bội lẻ của $f\'$ mới là điểm cực trị.',
          mistakes: ['Đếm cả nghiệm bội chẵn.', 'Nhầm bội với số lượng nghiệm.'],
        };
        out.hints = ["Xác định nghiệm và bội của từng nghiệm.", "Chỉ lấy nghiệm bội lẻ."];
        return out;
      }
      // trùng phương
      const a = rng.pick([1, 2, -1, -2]);
      const b = rng.nonzero(-6, 6);
      const c = rng.int(-4, 4);
      const cnt = a * b < 0 ? 3 : 1;
      const f = new Poly([c, 0, b, 0, a]);
      const fp = f.deriv();
      let zc = 0;
      let prevSign = Math.sign(fp.atN(-30));
      for (let x = -29.99; x <= 30; x += 0.01) {
        const s = Math.sign(fp.atN(x));
        if (s !== 0 && prevSign !== 0 && s !== prevSign) zc++;
        if (s !== 0) prevSign = s;
      }
      out.ver = zc === cnt ? pass("đếm số lần $f'$ đổi dấu trên $[-30;30]$ (bước $0{,}01$)", `${zc} lần.`) : failv('quét dấu', `${zc} vs ${cnt}`);
      out.stem = `Số điểm cực trị của hàm số $y=${f.tex()}$ là`;
      if (type === 'short') Object.assign(out, short(cnt));
      else Object.assign(out, mcq(rng, [cnt, 0, 1, 2, 3, 4].filter((v, i) => i === 0 || v !== cnt).map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
      out.finalMd = `$${cnt}$`;
      out.parts = {
        restate: 'Hàm trùng phương $y=ax^4+bx^2+c$ có thể có 1 hoặc 3 điểm cực trị.',
        given: [`$y=${f.tex()}$ với $a=${a}$, $b=${b}$`],
        ask: 'số điểm cực trị.',
        terms: ["Hàm trùng phương chỉ chứa $x^4$, $x^2$ và hằng số."],
        knowledge: [kn.ext, { name: 'Hàm trùng phương', formula: 'a\\cdot b<0\\Rightarrow3\\ \\text{cực trị};\\ a\\cdot b\\ge0\\Rightarrow1\\ \\text{cực trị}', meaning: 'với $y=ax^4+bx^2+c$, $a\\neq0$' }],
        why: "Đạo hàm là $y'=4ax^3+2bx=2x(2ax^2+b)$ nên nghiệm khác $0$ tồn tại khi $-\\dfrac{b}{2a}>0$.",
        signs: 'Hàm bậc 4 chỉ có $x^4$, $x^2$.',
        work: [`$y'=${fp.tex()}=2x(${new Poly([b, 0, 2 * a]).tex()})$.`, `Phương trình $${new Poly([b, 0, 2 * a]).tex()}=0\\iff x^2=${new Frac(-b, 2 * a).tex()}$ ${a * b < 0 ? '(dương ⇒ có hai nghiệm phân biệt khác 0)' : '(không dương ⇒ không có nghiệm khác 0)'}.`, `Vậy $y'=0$ có ${cnt} nghiệm đơn ⇒ **${cnt}** điểm cực trị.`],
        check: [`Kiểm tra: $a\\cdot b=${a * b}${a * b < 0 ? '<0' : '\\ge0'}$.`],
        casio: { note: 'Dùng lập luận về dấu của $a\\cdot b$; máy chỉ giúp thử giá trị.' },
        recap: '$ab<0$: 3 cực trị; $ab\\ge0$: 1 cực trị.',
        mistakes: ['Quên nghiệm $x=0$.', 'Nhầm điều kiện của $a\\cdot b$.'],
      };
      out.hints = ["Tính $y'$ và phân tích thành nhân tử.", 'Xét nghiệm $x^2=-b/(2a)$.'];
      return out;
    }
    if (level === 3) {
      const A = rng.pick([1, 2]);
      const b = rng.nonzero(-6, 6);
      const c = rng.int(-4, 4);
      const mMin = Math.ceil(b * b / (3 * A));
      if (b * b % (3 * A) === 0) retry(); // tránh trường hợp biên khó hiểu
      const f = (m) => (x) => 3 * A * x * x + 2 * b * x + m; // f'
      const minVal = (m) => {
        let mn = Infinity;
        for (let x = -30; x <= 30; x += 0.001) mn = Math.min(mn, f(m)(x));
        return mn;
      };
      const ok = minVal(mMin) >= -1e-9 && minVal(mMin - 1) < -1e-9;
      out.ver = ok ? pass("tìm giá trị nhỏ nhất của $y'$ trên $[-30;30]$: đúng với $m_{\\min}$ và sai với $m_{\\min}-1$", `$m_{\\min}=${mMin}$.`) : failv('quét $y\'$', '');
      const fx = `${A === 1 ? '' : A}x^3${b < 0 ? '-' : '+'}${Math.abs(b) === 1 ? '' : Math.abs(b)}x^2+mx${c < 0 ? '-' : '+'}${Math.abs(c)}`;
      out.stem = `Có bao nhiêu giá trị nguyên nhỏ nhất của tham số $m$ để hàm số $y=${fx}$ đồng biến trên $\\mathbb{R}$? Giá trị nguyên nhỏ nhất của $m$ là`;
      out.stem = `Giá trị nguyên nhỏ nhất của tham số $m$ để hàm số $y=${fx}$ đồng biến trên $\\mathbb{R}$ là`;
      if (type === 'short') Object.assign(out, short(mMin));
      else Object.assign(out, mcq(rng, [mMin, mMin - 1, mMin + 1, -mMin, mMin + 2, Math.floor(b * b / (3 * A))].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
      out.finalMd = `$${mMin}$`;
      const D = 4 * b * b - 12 * A * 0;
      out.parts = {
        restate: "Hàm số đồng biến trên toàn $\\mathbb{R}$ khi đạo hàm không âm với mọi $x$.",
        given: [`$y=${fx}$`],
        ask: 'giá trị nguyên nhỏ nhất của $m$.',
        terms: ["Đồng biến trên $\\mathbb{R}$ nghĩa là $y'\\ge0$ với mọi $x$ (dấu bằng chỉ tại hữu hạn điểm).", "$\\Delta'$ là biệt thức thu gọn của $y'$."],
        knowledge: [kn.mono, { name: 'Dấu tam thức bậc hai', formula: 'ax^2+bx+c\\ge0\\ \\forall x\\iff a>0\\ \\text{và}\\ \\Delta\\le0', meaning: 'áp dụng cho $y\'$ là tam thức bậc hai' }],
        why: "Đạo hàm của hàm bậc ba là tam thức bậc hai; điều kiện không âm với mọi $x$ ⇔ $a>0$ và $\\Delta\\le0$.",
        signs: 'Đề có tham số $m$ và "đồng biến trên $\\mathbb{R}$".',
        work: [
          `$y'=${new Poly([0, 0, 3 * A]).tex()}${b < 0 ? '-' : '+'}${Math.abs(2 * b)}x+m$, có hệ số $${3 * A}>0$.`,
          `Cần $y'\\ge0\\ \\forall x\\iff\\Delta'=(${b})^2-${3 * A}\\cdot m\\le0$ (dùng $\\Delta'=b'^2-ac$ với $b'=${b}$).`,
          `$\\iff m\\ge\\dfrac{${b * b}}{${3 * A}}=${new Frac(b * b, 3 * A).tex()}\\approx${decTex(b * b / (3 * A), 3)}$.`,
          `Giá trị nguyên nhỏ nhất của $m$ là $${mMin}$.`,
        ],
        check: [`Với $m=${mMin}$: $\\Delta'=${b * b}-${3 * A * mMin}=${b * b - 3 * A * mMin}\\le0$ ✓; với $m=${mMin - 1}$: $\\Delta'=${b * b - 3 * A * (mMin - 1)}>0$ ⇒ $y'$ đổi dấu.`],
        casio: { note: 'Có thể thử bằng cách tính $y\'$ nhỏ nhất ứng với vài giá trị $m$, nhưng nên dùng điều kiện $\\Delta\\le0$ để có kết luận chính xác.' },
        recap: "Đồng biến trên $\\mathbb{R}$ ⇒ $y'\\ge0\\ \\forall x$ ⇒ $\\Delta'\\le0$ (với $a>0$).",
        mistakes: ['Dùng $\\Delta<0$ (bỏ trường hợp bằng 0).', 'Làm tròn sai khi $m\\ge$ số thập phân (phải lấy số nguyên lớn hơn hoặc bằng).'],
      };
      out.hints = ["Tính $y'$ rồi dùng điều kiện $\\Delta\\le0$.", 'Lấy số nguyên nhỏ nhất thỏa bất phương trình.'];
      return out;
    }
    // L4: y=(mx+k)/(x+m)
    const k = rng.pick([1, 4, 9, 16]);
    const lo = -10;
    const hi = 10;
    let cnt = 0;
    const good = [];
    for (let m = lo; m <= hi; m++) {
      // y' = (m^2 - k)/(x+m)^2 ; kiểm tra số học tại các điểm x trong từng khoảng xác định
      let inc = true;
      let any = false;
      for (const x of [-m - 5, -m - 1, -m - 0.5, -m + 0.5, -m + 1, -m + 5]) {
        const d = num.deriv(`(${m}*x+${k})/(x+${m})`, x);
        any = true;
        if (!(d > 1e-6)) inc = false;
      }
      if (inc && any) {
        cnt++;
        good.push(m);
      }
    }
    const exp = [];
    for (let m = lo; m <= hi; m++) if (m * m > k) exp.push(m);
    out.ver = cnt === exp.length && good.every((m, i) => m === exp[i]) ? pass("tính đạo hàm số của $y$ tại 6 điểm trong hai khoảng xác định, với từng $m\\in[-10;10]$", `${cnt} giá trị nguyên của $m$.`) : failv('quét m', `${cnt} vs ${exp.length}`);
    out.stem = `Có bao nhiêu giá trị nguyên của tham số $m\\in[-10;10]$ để hàm số $y=\\dfrac{mx+${k}}{x+m}$ đồng biến trên từng khoảng xác định của nó?`;
    if (type === 'short') Object.assign(out, short(cnt));
    else Object.assign(out, mcq(rng, [cnt, cnt + 1, cnt - 1, cnt + 2, 21 - cnt].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
    out.finalMd = `$${cnt}$`;
    out.parts = {
      restate: 'Hàm phân thức bậc nhất đồng biến trên từng khoảng xác định khi đạo hàm luôn dương trên các khoảng đó.',
      given: [`$y=\\dfrac{mx+${k}}{x+m}$`, '$m$ nguyên và $-10\\le m\\le10$'],
      ask: 'số giá trị nguyên của $m$.',
      terms: ['**Khoảng xác định**: các khoảng mà mẫu số khác 0, ở đây $x\\neq-m$.'],
      knowledge: [kn.mono, { name: 'Đạo hàm hàm phân thức bậc nhất', formula: "y=\\dfrac{ax+b}{cx+d}\\Rightarrow y'=\\dfrac{ad-bc}{(cx+d)^2}", meaning: 'dấu của $y\'$ chính là dấu của $ad-bc$' }],
      why: "Mẫu của $y'$ luôn dương nên chỉ cần $ad-bc>0$.",
      signs: 'Hàm $y=\\dfrac{ax+b}{cx+d}$ có tham số $m$.',
      work: [`Với $a=m,b=${k},c=1,d=m$: $ad-bc=m\\cdot m-${k}\\cdot1=m^2-${k}$.`, `$y'=\\dfrac{m^2-${k}}{(x+m)^2}>0\\iff m^2>${k}\\iff m<-${Math.sqrt(k)}$ hoặc $m>${Math.sqrt(k)}$.`, `Với $m=\\pm${Math.sqrt(k)}$: hàm số trở thành hằng số (không đồng biến) nên loại.`, `Các số nguyên $m\\in[-10;10]$ thỏa: $m\\in[-10;-${Math.sqrt(k) + 1}]\\cup[${Math.sqrt(k) + 1};10]$, có $2\\cdot(${10 - Math.sqrt(k)})=${cnt}$ giá trị.`],
      check: [`Đếm: từ $${Math.sqrt(k) + 1}$ đến $10$ có $${10 - Math.sqrt(k)}$ số; nhân đôi vì đối xứng.`],
      casio: { note: 'Dạng có tham số nên giải bằng đại số; máy chỉ giúp thử một vài giá trị $m$.' },
      recap: 'Đồng biến trên từng khoảng ⇔ $ad-bc>0$.',
      mistakes: ['Chọn $m^2\\ge k$ (nhầm trường hợp hàm hằng).', 'Quên rằng đề giới hạn $m\\in[-10;10]$.'],
    };
    out.hints = ["Tính $y'$ theo $m$.", 'Giải bất phương trình $m^2>k$ rồi đếm số nguyên.'];
    return out;
  },
};

// ---------- 2. Cực trị ----------
const extrema = {
  key: 'g12.extrema',
  grade: 12,
  lesson: 'g12-ung-dung-dao-ham',
  problemType: 'cuc-tri',
  title: 'Cực trị của hàm số',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    if (level === 4) {
      const a = rng.pick([1, 2, 3, -1, -2, -3]);
      const t = rng.pick([1, 2]);
      const b = -2 * a * t * t;
      const c = rng.int(-4, 4);
      const f = new Poly([c, 0, b, 0, a]);
      const yc = f.at(t);
      const height = Math.abs(yc.n - c);
      const base = 2 * t;
      const area = (base * height) / 2;
      // kiểm chứng số: tìm 3 nghiệm của f' rồi dùng công thức Shoelace
      const fp = (x) => 4 * a * x * x * x + 2 * b * x;
      const pts = [];
      let prev = fp(-t * 3);
      for (let x = -t * 3 + 0.0005; x <= t * 3; x += 0.0005) {
        const y = fp(x);
        if (prev * y < 0) pts.push(x - 0.00025);
        prev = y;
      }
      let ok = pts.length === 3;
      let shoel = NaN;
      if (ok) {
        const P = pts.map((x) => [Math.round(x * 1000) / 1000, f.atN(Math.round(x * 1000) / 1000)]);
        shoel = Math.abs(P[0][0] * (P[1][1] - P[2][1]) + P[1][0] * (P[2][1] - P[0][1]) + P[2][0] * (P[0][1] - P[1][1])) / 2;
        ok = closeTo(shoel, area, 1e-3);
      }
      out.ver = ok ? pass('tìm 3 nghiệm của $y\'$ bằng quét đổi dấu và tính diện tích tam giác bằng công thức Shoelace', `diện tích ≈ ${Number(shoel.toFixed(3))}.`) : failv('Shoelace', `${shoel} vs ${area}`);
      out.stem = `Cho hàm số $y=${f.tex()}$ có ba điểm cực trị $A,B,C$. Diện tích tam giác $ABC$ bằng`;
      if (type === 'short') Object.assign(out, short(area));
      else Object.assign(out, mcq(rng, [area, area * 2, area / 2, area + 1, Math.abs(a) * t, height].map((v, i) => ({ text: `$${decTex(v)}$`, value: v, correct: i === 0 })), { sort: true }));
      out.finalMd = `$${decTex(area)}$`;
      out.parts = {
        restate: 'Ba điểm cực trị của hàm trùng phương tạo thành một tam giác cân: một đỉnh trên trục $Oy$ và hai điểm đối xứng nhau qua $Oy$.',
        given: [`$y=${f.tex()}$`],
        ask: 'diện tích tam giác $ABC$ của ba điểm cực trị.',
        terms: ['**Điểm cực trị**: điểm mà $y\'$ đổi dấu.'],
        knowledge: [{ name: 'Diện tích tam giác', formula: 'S=\\dfrac{1}{2}\\cdot\\text{đáy}\\cdot\\text{chiều cao}', meaning: 'tam giác cân: đáy là đoạn nối hai điểm đối xứng, chiều cao là khoảng cách từ đỉnh còn lại đến đáy' }],
        why: 'Tìm tọa độ ba điểm cực trị rồi tính diện tích bằng đáy × cao.',
        signs: 'Hàm trùng phương có ba cực trị và hỏi diện tích/chu vi tam giác cực trị.',
        work: [
          `$y'=${f.deriv().tex()}=2x(${new Poly([b, 0, 2 * a]).tex()})$.`,
          `$y'=0\\iff x=0$ hoặc $x=\\pm${t}$.`,
          `Tọa độ ba điểm: $A(0;${c})$, $B(-${t};${yc.n})$, $C(${t};${yc.n})$.`,
          `Đáy $BC=${base}$ (hai điểm cùng tung độ). Chiều cao là khoảng cách từ $A$ đến đường $y=${yc.n}$: $h=|${c}-${core.par(yc.n)}|=${height}$.`,
          `$S=\\dfrac{1}{2}\\cdot${base}\\cdot${height}=${decTex(area)}$.`,
        ],
        check: [`Nhìn cách khác: $S=|a|\\,t^5=${Math.abs(a)}\\cdot${t}^5=${Math.abs(a) * t ** 5}$ (với $a=${a}$, hai điểm cách trục $Oy$ là $t=${t}$).`],
        casio: { note: 'Dùng máy để kiểm tra $y(t)$ và các phép tính số.' },
        recap: 'Tìm $x$ cực trị → tính $y$ → xác định đáy và chiều cao → $S=\\frac12\\cdot$ đáy $\\cdot$ cao.',
        mistakes: ['Quên chia 2 trong công thức diện tích.', 'Nhầm chiều cao với tung độ của điểm $A$.'],
      };
      out.hints = ['Tìm ba điểm cực trị.', 'Dùng đáy × cao ÷ 2.'];
      return out;
    }
    const c = pickCubic(rng);
    const { a, p, q, f, fp } = c;
    const fmax = a > 0 ? p : q;
    const fmin = a > 0 ? q : p;
    const yMax = f.at(fmax);
    const yMin = f.at(fmin);
    // kiểm chứng: đạo hàm đổi dấu đúng chiều và giá trị hàm
    const dn = (x) => num.deriv(f.expr(), x);
    const okMax = dn(fmax - 0.2) > 0 && dn(fmax + 0.2) < 0 && closeTo(num.f(f.expr())(fmax), yMax.num(), 1e-9);
    const okMin = dn(fmin - 0.2) < 0 && dn(fmin + 0.2) > 0 && closeTo(num.f(f.expr())(fmin), yMin.num(), 1e-9);
    out.ver = okMax && okMin ? pass("kiểm tra $f'$ đổi dấu quanh hai điểm bằng đạo hàm số và tính lại $f$ tại hai điểm", '') : failv('đổi dấu', '');
    const common = {
      terms: ['**Cực đại**: điểm mà hàm số đạt giá trị lớn nhất trong lân cận ($f\'$ đổi dấu $+\\to-$).', '**Cực tiểu**: giá trị nhỏ nhất trong lân cận ($f\'$ đổi dấu $-\\to+$).', '$y_{CĐ}$, $y_{CT}$ là giá trị cực đại, cực tiểu.'],
      knowledge: [kn.ext],
      why: "Cực trị xảy ra tại nghiệm của $y'=0$ mà $y'$ đổi dấu; sau đó thay vào hàm số để lấy giá trị.",
      signs: 'Đề hỏi giá trị/tọa độ điểm cực đại, cực tiểu.',
      casio: { guide: 'casio-table', title: 'Bảng giá trị hàm số', note: 'Lập bảng giá trị quanh các điểm cực trị để quan sát.' },
      recap: "Tìm $x$: $y'=0$ → xét dấu → tính $y$.",
      mistakes: ['Nhầm cực đại với cực tiểu (xét dấu $a$).', 'Nhầm giá trị cực trị $y$ với điểm cực trị $x$.', 'Sai dấu khi thay số âm.'],
    };
    const workBase = [
      `$y'=${fp.tex()}$ ⇒ $y'=0\\iff x=${p}$ hoặc $x=${q}$.`,
      `Hệ số $a=${a}${a > 0 ? '>0' : '<0'}$: ${a > 0 ? `đạo hàm đổi dấu $+\\to-$ tại $x=${p}$ (cực đại) và $-\\to+$ tại $x=${q}$ (cực tiểu)` : `đạo hàm đổi dấu $-\\to+$ tại $x=${p}$ (cực tiểu) và $+\\to-$ tại $x=${q}$ (cực đại)`}.`,
      `Điểm cực đại $x=${fmax}$, điểm cực tiểu $x=${fmin}$.`,
      `$y(${fmax})=${yMax.tex()}$; $y(${fmin})=${yMin.tex()}$.`,
    ];
    if (level === 1) {
      const askMax = rng.bool();
      const v = askMax ? yMax.n : yMin.n;
      out.stem = `Giá trị ${askMax ? 'cực đại' : 'cực tiểu'} của hàm số $y=${f.tex()}$ bằng`;
      if (type === 'short') Object.assign(out, short(v));
      else Object.assign(out, mcq(rng, [v, askMax ? yMin.n : yMax.n, v + 1, v - 1, askMax ? fmax : fmin, -v].map((x, i) => ({ text: `$${x}$`, value: x, correct: i === 0 })), { sort: true }));
      out.finalMd = `$${v}$`;
      out.parts = { restate: `Tìm giá trị của $y$ tại điểm ${askMax ? 'cực đại' : 'cực tiểu'}.`, given: [`$y=${f.tex()}$`], ask: `$y_{${askMax ? 'CĐ' : 'CT'}}$.`, ...common, work: [...workBase, `Vậy $y_{${askMax ? 'CĐ' : 'CT'}}=${v}$.`], check: [`Thử một điểm lân cận: $y(${fmax + (a > 0 ? 0.5 : 0.5)})$ nhỏ hơn $y_{CĐ}$ và lớn hơn $y_{CT}$ ở lân cận tương ứng.`] };
    } else if (level === 2) {
      const askMax = rng.bool();
      const xv = askMax ? fmax : fmin;
      const yv = askMax ? yMax.n : yMin.n;
      out.stem = `Tọa độ điểm ${askMax ? 'cực đại' : 'cực tiểu'} của đồ thị hàm số $y=${f.tex()}$ là`;
      if (type === 'short') {
        out.stem = `Đồ thị hàm số $y=${f.tex()}$ có điểm ${askMax ? 'cực đại' : 'cực tiểu'} là $M(x_M;\\ y_M)$. Tính $x_M+y_M$.`;
        Object.assign(out, short(xv + yv));
        out.finalMd = `$${xv + yv}$`;
      } else {
        const cands = [[xv, yv], [yv, xv], [askMax ? fmin : fmax, askMax ? yMin.n : yMax.n], [xv, -yv], [-xv, yv]];
        Object.assign(out, mcq(rng, cands.map((pt, i) => ({ text: `$(${pt[0]};\\ ${pt[1]})$`, correct: i === 0 }))));
        out.finalMd = `$(${xv};\\ ${yv})$`;
      }
      out.parts = { restate: `Tìm cả hoành độ và tung độ của điểm ${askMax ? 'cực đại' : 'cực tiểu'}.`, given: [`$y=${f.tex()}$`], ask: `tọa độ điểm ${askMax ? 'cực đại' : 'cực tiểu'}.`, ...common, work: [...workBase, `Điểm ${askMax ? 'cực đại' : 'cực tiểu'} là $(${xv};\\ ${yv})$.`], check: ['Tọa độ gồm $x$ (nghiệm của $y\'=0$) rồi mới đến $y$.'] };
    } else {
      const diff = yMax.n - yMin.n;
      const sum = yMax.n + yMin.n;
      const askDiff = rng.bool();
      const v = askDiff ? diff : sum;
      out.stem = `Gọi $y_{CĐ}$, $y_{CT}$ lần lượt là giá trị cực đại và giá trị cực tiểu của hàm số $y=${f.tex()}$. Giá trị của ${askDiff ? '$y_{CĐ}-y_{CT}$' : '$y_{CĐ}+y_{CT}$'} bằng`;
      if (type === 'short') Object.assign(out, short(v));
      else Object.assign(out, mcq(rng, [v, -v, v + 1, v - 1, askDiff ? sum : diff, v * 2].map((x, i) => ({ text: `$${x}$`, value: x, correct: i === 0 })), { sort: true }));
      out.finalMd = `$${v}$`;
      out.parts = { restate: 'Tìm hai giá trị cực trị rồi cộng hoặc trừ chúng.', given: [`$y=${f.tex()}$`], ask: askDiff ? '$y_{CĐ}-y_{CT}$.' : '$y_{CĐ}+y_{CT}$.', ...common, work: [...workBase, `${askDiff ? `$y_{CĐ}-y_{CT}=${yMax.n}-${core.par(yMin.n)}=${v}$` : `$y_{CĐ}+y_{CT}=${yMax.n}+${core.par(yMin.n)}=${v}$`}.`], check: ['Đảm bảo $y_{CĐ}>y_{CT}$ khi hai cực trị ở lân cận nhau (với hàm bậc ba đúng như vậy).'] };
    }
    out.hints = ["Tìm nghiệm của $y'=0$ và xét dấu.", 'Thay các điểm cực trị vào hàm số.'];
    return out;
  },
};

// ---------- 3. GTLN – GTNN ----------
const maxMin = {
  key: 'g12.max_min',
  grade: 12,
  lesson: 'g12-ung-dung-dao-ham',
  problemType: 'gtln-gtnn',
  title: 'Giá trị lớn nhất, nhỏ nhất trên đoạn',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    const kn2 = [
      { name: 'Quy trình tìm GTLN, GTNN trên $[a;b]$', formula: "\\text{so sánh}\\ f(a),\\ f(b),\\ f(x_i)\\ \\text{với}\\ x_i\\in(a;b),\\ f'(x_i)=0", meaning: 'giá trị lớn nhất/nhỏ nhất của hàm liên tục trên đoạn đạt tại đầu mút hoặc điểm cực trị' },
    ];
    const common = { terms: ['**GTLN** (giá trị lớn nhất) và **GTNN** (giá trị nhỏ nhất) là số lớn nhất/nhỏ nhất mà $y$ đạt được trên đoạn đã cho.'], knowledge: kn2, signs: 'Đề hỏi "giá trị lớn nhất / nhỏ nhất của hàm số trên đoạn $[a;b]$".', casio: { guide: 'casio-table', title: 'Bảng giá trị hàm số', note: 'Lập bảng giá trị trên đoạn để kiểm tra kết quả (chú ý bước nhảy đủ nhỏ).' }, recap: "Tính $y'$ → điểm tới hạn trong đoạn → lập bảng giá trị tại các điểm và hai đầu mút → chọn lớn nhất/nhỏ nhất.", mistakes: ['Quên tính giá trị tại hai đầu mút.', 'Dùng cả nghiệm của $y\'=0$ nằm ngoài đoạn.', 'Nhầm GTLN với GTNN.'], why: 'Hàm liên tục trên đoạn đóng luôn đạt GTLN, GTNN; chúng chỉ có thể nằm tại đầu mút hoặc nghiệm của $y\'=0$ trong đoạn.' };
    if (level === 4) {
      const s = rng.pick([1, 2, 3]);
      const k = s * s;
      const lo = rng.int(1, s);
      const hi = rng.int(s + 1, s + 4);
      if (lo === s) retry();
      const f = (x) => x + k / x;
      const vals = [new Frac(lo).add(new Frac(k, lo)), new Frac(hi).add(new Frac(k, hi)), new Frac(2 * s)];
      const mx = vals.reduce((a, b) => (a.gt(b) ? a : b));
      const mn = vals.reduce((a, b) => (a.lt(b) ? a : b));
      const ex = num.extrema(`x+${k}/x`, lo, hi);
      out.ver = closeTo(ex.max, mx.num(), 1e-6) && closeTo(ex.min, mn.num(), 1e-6) ? pass('lấy mẫu 200 001 điểm trên đoạn và so với kết quả', `max ≈ ${Number(ex.max.toFixed(6))}, min ≈ ${Number(ex.min.toFixed(6))}.`) : failv('lấy mẫu', '');
      const askSum = rng.bool();
      const v = askSum ? mx.add(mn) : mx.sub(mn);
      out.stem = `Gọi $M$, $m$ lần lượt là giá trị lớn nhất và giá trị nhỏ nhất của hàm số $y=x+\\dfrac{${k}}{x}$ trên đoạn $[${lo};\\ ${hi}]$. Giá trị của ${askSum ? '$M+m$' : '$M-m$'} bằng`;
      if (type === 'short') {
        if (!isFinite10(v)) retry();
        Object.assign(out, short(v.num()));
      } else Object.assign(out, mcq(rng, [v, v.add(1), v.sub(1), mx, mn, v.mul(2)].map((x, i) => ({ text: `$${x.tex()}$`, value: x.num(), correct: i === 0 })), { sort: true }));
      out.finalMd = `$${v.tex()}$`;
      out.parts = {
        restate: `Tìm số lớn nhất và số nhỏ nhất của $y=x+\\dfrac{${k}}{x}$ khi $x$ chạy từ $${lo}$ đến $${hi}$.`,
        given: [`$y=x+\\dfrac{${k}}{x}$`, `Đoạn $[${lo};${hi}]$ (đều dương nên hàm xác định)`],
        ask: askSum ? '$M+m$.' : '$M-m$.',
        ...common,
        work: [
          `$y'=1-\\dfrac{${k}}{x^2}=\\dfrac{x^2-${k}}{x^2}$; $y'=0\\iff x=\\pm${s}$.`,
          `Chỉ $x=${s}$ thuộc đoạn $[${lo};${hi}]$ (vì $${lo}<${s}<${hi}$).`,
          `$y(${lo})=${vals[0].tex()}$; $y(${s})=${2 * s}$; $y(${hi})=${vals[1].tex()}$.`,
          `So sánh: $M=${mx.tex()}$, $m=${mn.tex()}$.`,
          `${askSum ? `$M+m=${v.tex()}$` : `$M-m=${v.tex()}$`}.`,
        ],
        check: ['Với $x>0$, bất đẳng thức Cô-si: $x+\\dfrac{k}{x}\\ge2\\sqrt{k}$, dấu bằng khi $x=\\sqrt{k}$ — khớp với GTNN tìm được.'],
      };
      out.hints = ["Tìm $y'=0$ trong đoạn.", 'Tính $y$ tại điểm tới hạn và hai đầu mút.'];
      return out;
    }
    let f, lo, hi, exprS, crit = [], tex;
    if (level === 1) {
      const a = rng.pick([1, 2, -1, -2]);
      const h = rng.int(-3, 3);
      const k = rng.int(-6, 6);
      f = Poly.fromRoots([h, h], a).add(new Poly([k]));
      lo = rng.int(-5, 0);
      hi = rng.int(1, 5);
      crit = [h];
    } else {
      const c = pickCubic(rng, { lo: -3, hi: 3 });
      f = c.f;
      crit = [c.p, c.q];
      lo = rng.int(-4, 0);
      hi = rng.int(1, 4);
    }
    if (hi <= lo + 1) retry();
    const inside = crit.filter((x) => x > lo && x < hi);
    if (level >= 2 && inside.length === 0) retry();
    const pts = [lo, ...inside, hi];
    const vals = pts.map((x) => f.at(x));
    const mx = vals.reduce((a, b) => (a.gt(b) ? a : b));
    const mn = vals.reduce((a, b) => (a.lt(b) ? a : b));
    const ex = num.extrema(f.expr(), lo, hi);
    out.ver = closeTo(ex.max, mx.num(), 1e-6) && closeTo(ex.min, mn.num(), 1e-6) ? pass('lấy mẫu 200 001 điểm trên đoạn rồi tìm max, min', `max ≈ ${Number(ex.max.toFixed(6))}, min ≈ ${Number(ex.min.toFixed(6))}.`) : failv('lấy mẫu', `${ex.max}/${mx.num()} ${ex.min}/${mn.num()}`);
    let ask;
    if (level <= 2) ask = rng.pick(['max', 'min']);
    else ask = rng.pick(['sum', 'prod']);
    const v = ask === 'max' ? mx : ask === 'min' ? mn : ask === 'sum' ? mx.add(mn) : mx.mul(mn);
    const desc = { max: 'giá trị lớn nhất', min: 'giá trị nhỏ nhất', sum: '$M+m$ (với $M$, $m$ là GTLN, GTNN)', prod: '$M\\cdot m$ (với $M$, $m$ là GTLN, GTNN)' }[ask];
    out.stem = ask === 'max' || ask === 'min' ? `Giá trị ${ask === 'max' ? 'lớn nhất' : 'nhỏ nhất'} của hàm số $y=${f.tex()}$ trên đoạn $[${lo};\\ ${hi}]$ bằng` : `Gọi $M$, $m$ lần lượt là giá trị lớn nhất và nhỏ nhất của hàm số $y=${f.tex()}$ trên đoạn $[${lo};\\ ${hi}]$. Giá trị của ${ask === 'sum' ? '$M+m$' : '$M\\cdot m$'} bằng`;
    if (type === 'short') Object.assign(out, short(v.num()));
    else Object.assign(out, mcq(rng, [v, v.add(1), v.sub(1), ask === 'max' ? mn : mx, v.neg(), v.add(2)].map((x, i) => ({ text: `$${x.tex()}$`, value: x.num(), correct: i === 0 })), { sort: true }));
    out.finalMd = `$${v.tex()}$`;
    out.parts = {
      restate: `Tìm ${desc} của $y$ khi $x$ chạy trong đoạn $[${lo};${hi}]$.`,
      given: [`$y=${f.tex()}$`, `Đoạn $[${lo};${hi}]$`],
      ask: `${desc}.`,
      ...common,
      work: [
        `$y'=${f.deriv().tex()}$; $y'=0\\iff ${crit.map((x) => `x=${x}`).join('\\ \\text{hoặc}\\ ')}$.`,
        `Các nghiệm thuộc đoạn $[${lo};${hi}]$ (kể cả bên trong): ${inside.length ? inside.map((x) => `$x=${x}$`).join(', ') : 'không có'}.`,
        `Tính giá trị: ${pts.map((x, i) => `$y(${x})=${vals[i].tex()}$`).join('; ')}.`,
        `$M=${mx.tex()}$, $m=${mn.tex()}$.`,
        ask === 'max' ? `Đáp án: $${mx.tex()}$.` : ask === 'min' ? `Đáp án: $${mn.tex()}$.` : ask === 'sum' ? `$M+m=${mx.tex()}+${core.par(mn.n)}=${v.tex()}$.` : `$M\\cdot m=${mx.tex()}\\cdot${core.par(mn.n)}=${v.tex()}$.`,
      ],
      check: ['Thử lại bằng bảng giá trị với bước nhảy nhỏ để thấy giá trị lớn nhất/nhỏ nhất.'],
    };
    out.hints = ["Tìm nghiệm của $y'=0$ trong đoạn.", 'So sánh giá trị tại các điểm tìm được và hai đầu mút.'];
    return out;
  },
};

// ---------- 4. Tiệm cận ----------
const asymptote = {
  key: 'g12.asymptote',
  grade: 12,
  lesson: 'g12-khao-sat-ham-so',
  problemType: 'tiem-can',
  title: 'Đường tiệm cận của đồ thị hàm số',
  types: ['mcq', 'short'],
  levels: [1, 2, 3],
  combos: { 1: ['mcq', 'short'], 2: ['mcq', 'short'], 3: ['mcq', 'short'] },
  gen(rng, type, level) {
    const out = { level };
    const kn3 = [
      { name: 'Tiệm cận ngang', formula: 'y=y_0\\ \\text{nếu}\\ \\lim_{x\\to\\pm\\infty}f(x)=y_0', meaning: 'đồ thị tiến sát đường ngang khi $x$ rất lớn hoặc rất nhỏ' },
      { name: 'Tiệm cận đứng', formula: 'x=x_0\\ \\text{nếu}\\ \\lim_{x\\to x_0^{\\pm}}|f(x)|=+\\infty', meaning: 'đồ thị vút lên/xuống sát đường thẳng đứng $x=x_0$' },
      { name: 'Hàm $\\dfrac{ax+b}{cx+d}$', formula: 'x=-\\dfrac{d}{c},\\quad y=\\dfrac{a}{c}\\quad(c\\neq0,\\ ad-bc\\neq0)', meaning: 'đường tiệm cận đứng và tiệm cận ngang' },
    ];
    const common = { terms: ['**Tiệm cận** là đường thẳng mà đồ thị tiến sát tới vô hạn.'], knowledge: kn3, casio: { guide: 'casio-limit-check', title: 'Kiểm tra giới hạn bằng CALC', note: 'Dùng CALC với $x$ rất lớn (như $10^7$) hoặc gần điểm đặc biệt để quan sát xu hướng.' }, mistakes: ['Nhầm tiệm cận ngang với tiệm cận đứng.', 'Quên rút gọn nhân tử chung trước khi tìm tiệm cận đứng.'] };
    if (level <= 2) {
      let a, b, c, d, guard = 0;
      do {
        a = rng.nonzero(-6, 6);
        b = rng.int(-6, 6);
        c = rng.nonzero(-4, 4);
        d = rng.int(-6, 6);
        guard++;
      } while ((a * d - b * c === 0 || (Math.abs(c) > 1 && gcdAll(a, c) === 1 && type === 'short' && !isFinite10(new Frac(a, c)))) && guard < 300);
      if (a * d - b * c === 0) retry();
      const x0 = new Frac(-d, c);
      const y0 = new Frac(a, c);
      // kiểm chứng số
      const fn = num.f(`(${a}*x+${b})/(${c}*x+${d})`);
      const big = 1e8;
      const limOk = closeTo(fn(big), y0.num(), 1e-6) && closeTo(fn(-big), y0.num(), 1e-6);
      const eps = 1e-7;
      const vaOk = Math.abs(fn(x0.num() + eps)) > 1e5 && Math.abs(fn(x0.num() - eps)) > 1e5;
      out.ver = limOk && vaOk ? pass('tính $f$ tại $x=\\pm10^8$ và tại hai điểm sát $x_0$ ($\\pm10^{-7}$)', `$f(10^8)\\approx${Number(fn(big).toFixed(6))}$.`) : failv('giới hạn số', '');
      const ftex = `\\dfrac{${new Poly([b, a]).tex()}}{${new Poly([d, c]).tex()}}`;
      const askKind = level === 1 ? rng.pick(['ngang', 'dung']) : 'both';
      if (askKind === 'ngang') {
        out.stem = `Đường tiệm cận ngang của đồ thị hàm số $y=${ftex}$ là đường thẳng`;
        if (type === 'short') {
          out.stem = `Đồ thị hàm số $y=${ftex}$ có tiệm cận ngang $y=y_0$. Tính $y_0$.`;
          if (!isFinite10(y0)) retry();
          Object.assign(out, short(y0.num()));
        } else Object.assign(out, mcq(rng, [y0, x0, y0.neg(), new Frac(b, d || 1), y0.add(1), new Frac(c, a)].map((v, i) => ({ text: `$${i === 2 || i === 1 ? (i === 1 ? 'x' : 'y') : 'y'}=${v.tex()}$`, value: v.num() + (i === 1 ? 1000 : 0), correct: i === 0 })), {}));
        out.finalMd = `$y=${y0.tex()}$`;
      } else if (askKind === 'dung') {
        out.stem = `Đường tiệm cận đứng của đồ thị hàm số $y=${ftex}$ là đường thẳng`;
        if (type === 'short') {
          out.stem = `Đồ thị hàm số $y=${ftex}$ có tiệm cận đứng $x=x_0$. Tính $x_0$.`;
          if (!isFinite10(x0)) retry();
          Object.assign(out, short(x0.num()));
        } else Object.assign(out, mcq(rng, [x0, x0.neg(), y0, new Frac(d, c).neg().add(1), new Frac(d, c)].map((v, i) => ({ text: `$${i === 2 ? 'y' : 'x'}=${v.tex()}$`, value: v.num() + (i === 2 ? 1000 : 0), correct: i === 0 })), {}));
        out.finalMd = `$x=${x0.tex()}$`;
      } else {
        out.stem = `Giao điểm $I$ của hai đường tiệm cận của đồ thị hàm số $y=${ftex}$ là`;
        if (type === 'short') {
          out.stem = `Hai đường tiệm cận của đồ thị hàm số $y=${ftex}$ cắt nhau tại $I(x_I;\\ y_I)$. Tính $x_I+y_I$.`;
          const sum = x0.add(y0);
          if (!isFinite10(sum)) retry();
          Object.assign(out, short(sum.num()));
          out.finalMd = `$${sum.tex()}$`;
        } else {
          const cands = [[x0, y0], [y0, x0], [x0.neg(), y0], [x0, y0.neg()], [new Frac(d, c), new Frac(a, c).neg()]];
          Object.assign(out, mcq(rng, cands.map((pt, i) => ({ text: `$I(${pt[0].tex()};\\ ${pt[1].tex()})$`, correct: i === 0 }))));
          out.finalMd = `$I(${x0.tex()};\\ ${y0.tex()})$`;
        }
      }
      out.parts = {
        restate: 'Tìm các đường thẳng mà đồ thị hàm phân thức bậc nhất tiến sát khi $x\\to\\pm\\infty$ hoặc khi mẫu tiến về $0$.',
        given: [`$y=${ftex}$ với $a=${a},b=${b},c=${c},d=${d}$; $ad-bc=${a * d - b * c}\\neq0$`],
        ask: askKind === 'ngang' ? 'phương trình tiệm cận ngang.' : askKind === 'dung' ? 'phương trình tiệm cận đứng.' : 'giao điểm hai tiệm cận.',
        ...common,
        why: 'Hàm phân thức bậc nhất có đúng hai tiệm cận: tiệm cận đứng khi mẫu bằng 0 và tiệm cận ngang theo tỉ số hệ số của $x$.',
        signs: 'Hàm số dạng $\\dfrac{ax+b}{cx+d}$.',
        work: [
          `**Tiệm cận ngang:** chia tử và mẫu cho $x$: $\\lim\\limits_{x\\to\\pm\\infty}y=\\dfrac{a}{c}=\\dfrac{${a}}{${c}}=${y0.tex()}$ ⇒ $y=${y0.tex()}$.`,
          `**Tiệm cận đứng:** mẫu $=0\\iff ${new Poly([d, c]).tex()}=0\\iff x=${x0.tex()}$ (tại đó tử $\\neq0$ vì $ad-bc\\neq0$) ⇒ $x=${x0.tex()}$.`,
          `Giao điểm hai tiệm cận: $I(${x0.tex()};\\ ${y0.tex()})$.`,
        ],
        check: ['Đồ thị nhận $I$ làm tâm đối xứng; thử $x$ rất lớn để thấy $y$ gần $\\dfrac{a}{c}$.'],
        recap: 'Tiệm cận đứng $x=-\\dfrac dc$, tiệm cận ngang $y=\\dfrac ac$.',
      };
      out.hints = ['Tiệm cận ngang: lấy tỉ số hệ số của $x$.', 'Tiệm cận đứng: cho mẫu bằng 0.'];
      return out;
    }
    // L3: đếm tiệm cận
    const kind = rng.pick(['A1', 'A2', 'B', 'C']);
    let exprS, tex, count, vaList = [], ha = null, work;
    const sset = rng.sample([1, 2, 3, 4], 2);
    if (kind === 'A1' || kind === 'A2') {
      const s = rng.int(1, 4);
      const r1 = kind === 'A1' ? s : rng.pick([-3, -2, -1, 0, 1, 2, 3].filter((v) => Math.abs(v) !== s));
      // y = (x - r1)/(x^2 - s^2)
      exprS = `(x-${r1})/(x^2-${s * s})`.replace('x--', 'x+').replace(/-(-?)0\)/, ')');
      tex = `\\dfrac{${new Poly([-r1, 1]).tex()}}{x^2-${s * s}}`;
      if (r1 === 0) {
        exprS = `x/(x^2-${s * s})`;
        tex = `\\dfrac{x}{x^2-${s * s}}`;
      }
      const vas = [s, -s].filter((r) => r !== r1);
      vaList = vas;
      ha = 0;
      count = vas.length + 1;
      work = [
        `Mẫu $x^2-${s * s}=0\\iff x=\\pm${s}$.`,
        kind === 'A1' ? `Tử $x-${r1}=0$ tại $x=${r1}$, trùng nghiệm $x=${s}$ của mẫu ⇒ rút gọn: $y=\\dfrac{1}{x+${s}}$ (với $x\\neq${s}$): chỉ còn tiệm cận đứng $x=-${s}$.` : `Tử bằng 0 tại $x=${r1}$ (không trùng nghiệm của mẫu) ⇒ cả hai nghiệm $x=\\pm${s}$ đều là tiệm cận đứng.`,
        `Bậc tử (1) < bậc mẫu (2) ⇒ $\\lim\\limits_{x\\to\\pm\\infty}y=0$ ⇒ tiệm cận ngang $y=0$.`,
        `Tổng số đường tiệm cận: $${vas.length}+1=${count}$.`,
      ];
    } else if (kind === 'B') {
      const s = rng.int(1, 4);
      const k = rng.int(1, 3);
      exprS = `(x^2+${k})/(x-${s})`;
      tex = `\\dfrac{x^2+${k}}{x-${s}}`;
      vaList = [s];
      ha = null;
      count = 1;
      work = [`Mẫu $x-${s}=0\\iff x=${s}$; tại đó tử $=${s * s + k}\\neq0$ ⇒ tiệm cận đứng $x=${s}$.`, `Bậc tử (2) > bậc mẫu (1) ⇒ $y\\to\\pm\\infty$ khi $x\\to\\pm\\infty$ ⇒ **không có** tiệm cận ngang (chỉ có tiệm cận xiên $y=x+${s}$, không tính ở đây).`, 'Số đường tiệm cận **đứng và ngang**: $1$.'];
    } else {
      const k = rng.int(1, 5);
      const a = rng.nonzero(-4, 4);
      exprS = `${a}/(x^2+${k})`;
      tex = `\\dfrac{${a}}{x^2+${k}}`;
      vaList = [];
      ha = 0;
      count = 1;
      work = [`Mẫu $x^2+${k}>0$ với mọi $x$ ⇒ không có tiệm cận đứng.`, `$\\lim\\limits_{x\\to\\pm\\infty}\\dfrac{${a}}{x^2+${k}}=0$ ⇒ tiệm cận ngang $y=0$.`, 'Tổng cộng: $1$ đường tiệm cận.'];
    }
    const fn = num.f(exprS);
    let vaCount = 0;
    const candVA = [...new Set([...vaList, ...[-4, -3, -2, -1, 0, 1, 2, 3, 4]])];
    for (const r of candVA) if (Math.abs(fn(r + 1e-7)) > 1e5 && Math.abs(fn(r - 1e-7)) > 1e5) vaCount++;
    const bigv = fn(1e8);
    const haCount = Math.abs(bigv) < 1e-4 ? 1 : Number.isFinite(bigv) && Math.abs(bigv) < 1e6 ? 1 : 0;
    const total = vaCount + (kind === 'B' ? 0 : haCount);
    out.ver = total === count ? pass('đếm cực điểm bằng cách tính $|f|$ tại các điểm sát nghiệm mẫu và kiểm tra giới hạn tại $x=10^8$', `${vaCount} tiệm cận đứng, ${kind === 'B' ? 0 : haCount} tiệm cận ngang.`) : failv('đếm số', `${total} vs ${count}`);
    out.stem = `Số đường tiệm cận (đứng và ngang) của đồ thị hàm số $y=${tex}$ là`;
    if (type === 'short') Object.assign(out, short(count));
    else Object.assign(out, mcq(rng, [count, count + 1, count - 1, count + 2, 0, 4].filter((v, i) => i === 0 || (v !== count && v >= 0)).map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
    out.finalMd = `$${count}$`;
    out.parts = {
      restate: 'Đếm số đường thẳng mà đồ thị tiến sát (ở dạng đứng hoặc ngang).',
      given: [`$y=${tex}$`],
      ask: 'tổng số tiệm cận đứng và tiệm cận ngang.',
      ...common,
      why: 'Phải xét riêng nghiệm của mẫu (tiệm cận đứng) và giới hạn khi $x\\to\\pm\\infty$ (tiệm cận ngang), nhớ rút gọn nhân tử chung.',
      signs: 'Hàm phân thức với mẫu bậc 2 hoặc tử bậc cao hơn mẫu.',
      work,
      check: ['So sánh bậc của tử và mẫu để kiểm tra việc có hay không tiệm cận ngang.'],
      recap: 'Đếm tiệm cận đứng (nghiệm của mẫu sau rút gọn) và tiệm cận ngang (giới hạn hữu hạn khi $x\\to\\pm\\infty$).',
    };
    out.hints = ['Xét nghiệm của mẫu và xem có bị rút gọn không.', 'So sánh bậc tử và mẫu.'];
    return out;
  },
};
function gcdAll(a, b) {
  return core.gcd(Math.abs(a), Math.abs(b));
}

// ---------- 5. Nguyên hàm ----------
function antiTex(p) {
  return p.tex();
}
const antiderivative = {
  key: 'g12.antiderivative',
  grade: 12,
  lesson: 'g12-nguyen-ham-tich-phan',
  problemType: 'nguyen-ham',
  title: 'Nguyên hàm',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  combos: { 1: ['mcq'], 2: ['mcq', 'short'], 3: ['mcq', 'short'], 4: ['mcq', 'short'] },
  gen(rng, type, level) {
    const out = { level };
    const kn4 = [
      { name: 'Nguyên hàm của lũy thừa', formula: '\\int x^n\\,dx=\\dfrac{x^{n+1}}{n+1}+C\\ \\ (n\\neq-1)', meaning: '$C$ là hằng số tùy ý; $F$ là nguyên hàm của $f$ nếu $F\'=f$' },
      { name: 'Tính chất', formula: '\\int [af(x)+bg(x)]\\,dx=a\\int f+b\\int g', meaning: 'tách từng số hạng' },
    ];
    const baseParts = { terms: ["**Nguyên hàm** $F(x)$ của $f(x)$ là hàm số có đạo hàm bằng $f(x)$: $F'(x)=f(x)$.", '**$C$** là hằng số bất kỳ (nguyên hàm không duy nhất).'], knowledge: kn4, casio: { note: 'Máy tính không tìm nguyên hàm tổng quát; có thể kiểm tra bằng cách đạo hàm lại tại một điểm.' }, mistakes: ['Quên chia cho $n+1$.', 'Quên $+C$.', 'Lấy đạo hàm thay vì nguyên hàm.'] };
    if (level === 1) {
      const Fp = new Poly([0, rng.int(-5, 5), rng.int(-4, 4), rng.nonzero(-3, 3), rng.pick([0, 1, -1, 2])]);
      if (Fp.deg() < 3) retry();
      const f = Fp.deriv();
      const corr = Fp;
      const w1 = new Poly(f.c.map((c, i) => c).concat([]));
      const w2 = new Poly([0].concat(f.c)); // quên chia
      const w3 = f.deriv();
      const w4 = Fp.add(new Poly([0, 1]));
      const opts = [corr, w2, w3, w4, w1];
      const fn = (P) => P.expr();
      let okAll = true;
      const matches = opts.map((P) => [-2, -1, 0.5, 1, 2, 3].every((x) => closeTo(num.deriv(fn(P), x), f.atN(x), 1e-6)));
      if (matches.filter(Boolean).length !== 1 || !matches[0]) okAll = false;
      out.ver = okAll ? pass('đạo hàm số của từng phương án tại 6 điểm rồi so với $f(x)$: chỉ phương án đúng khớp', '') : failv('đạo hàm số', '');
      out.stem = `Nguyên hàm của hàm số $f(x)=${f.tex()}$ là`;
      const items = opts.map((P, i) => ({ text: `$${P.tex()}+C$`, correct: i === 0 }));
      Object.assign(out, mcq(rng, items));
      out.finalMd = `$${corr.tex()}+C$`;
      out.parts = {
        restate: 'Tìm hàm số mà khi đạo hàm cho ra $f(x)$.',
        given: [`$f(x)=${f.tex()}$`],
        ask: 'nguyên hàm $F(x)$.',
        ...baseParts,
        why: 'Nguyên hàm của đa thức: nguyên hàm từng số hạng bằng công thức lũy thừa.',
        signs: 'Đề hỏi "nguyên hàm" của đa thức.',
        work: [`$\\int ${f.tex()}\\,dx=${f.c.map((c, k) => (c.isZero() ? null : `\\int ${new Poly(Array(k).fill(0).concat([c])).tex()}\\,dx`)).filter(Boolean).join('+')}$.`, `Tính từng số hạng: số hạng $ax^k$ có nguyên hàm $\\dfrac{a}{k+1}x^{k+1}$.`, `Kết quả: $F(x)=${corr.tex()}+C$.`],
        check: [`Đạo hàm lại: $(${corr.tex()})'=${f.tex()}$ ✓.`],
        recap: '$\\int ax^n dx=\\dfrac{a}{n+1}x^{n+1}+C$.',
      };
      out.hints = ['Nguyên hàm từng số hạng.', 'Kiểm tra bằng cách đạo hàm lại.'];
      return out;
    }
    if (level === 2) {
      const Fp = new Poly([0, rng.int(-4, 5), rng.int(-3, 3), rng.nonzero(-3, 3)]);
      const f = Fp.deriv();
      const c0 = rng.int(-6, 6);
      const x1 = rng.pick([-2, -1, 1, 2]);
      const Fx1 = Fp.at(x1).add(c0);
      const num1 = num.integ(f.expr(), 0, x1) + c0;
      out.ver = closeTo(num1, Fx1.num(), 1e-6) ? pass("$F(x_1)=F(0)+\\int_0^{x_1}f$ tính bằng tích phân số", `$F(${x1})\\approx${Number(num1.toFixed(6))}$.`) : failv('tích phân số', '');
      out.stem = `Biết $F(x)$ là một nguyên hàm của hàm số $f(x)=${f.tex()}$ và $F(0)=${c0}$. Giá trị của $F(${x1})$ bằng`;
      if (type === 'short') Object.assign(out, short(Fx1.num()));
      else Object.assign(out, mcq(rng, [Fx1.num(), Fx1.num() + 1, Fx1.num() - 1, Fp.at(x1).num(), -Fx1.num(), Fx1.num() + c0].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
      out.finalMd = `$${Fx1.num()}$`;
      out.parts = {
        restate: 'Nguyên hàm có nhiều dạng khác nhau bởi hằng số $C$; điều kiện $F(0)$ giúp xác định đúng $C$.',
        given: [`$f(x)=${f.tex()}$`, `$F(0)=${c0}$`],
        ask: `$F(${x1})$.`,
        ...baseParts,
        why: 'Tìm $F(x)=\\int f+C$, dùng $F(0)$ tìm $C$, rồi thay $x$.',
        signs: 'Đề cho một giá trị của nguyên hàm.',
        work: [`$F(x)=\\int(${f.tex()})dx=${Fp.tex()}+C$.`, `$F(0)=${c0}\\Rightarrow C=${c0}$ (vì các số hạng chứa $x$ bằng 0 khi $x=0$).`, `$F(x)=${Fp.tex()}${core.signedTex(c0)}$ ⇒ $F(${x1})=${Fp.at(x1).tex()}${core.signedTex(c0)}=${Fx1.tex()}$.`],
        check: [`Kiểm tra: $F(${x1})-F(0)=\\int_0^{${x1}}f(x)dx=${Fp.at(x1).tex()}$.`],
        recap: 'Tìm $F$ có $+C$ → dùng điều kiện tìm $C$ → thay giá trị.',
      };
      out.hints = ['Tìm $F(x)+C$.', 'Dùng $F(0)$ để tìm $C$.'];
      return out;
    }
    if (level === 3) {
      const a = rng.pick([2, 3, -2, -1, 4]);
      const b = rng.int(-3, 4);
      const n = rng.int(2, 4);
      const x0 = rng.int(-1, 1);
      const x1 = rng.pick([0, 1, 2]);
      if (x1 === x0) retry();
      const v0 = rng.int(-4, 5);
      // F(x) = (ax+b)^(n+1)/(a(n+1)) + C ; F(x0)=v0
      const G = (x) => new Frac((a * x + b) ** (n + 1), a * (n + 1));
      const C = new Frac(v0).sub(G(x0));
      const ans = G(x1).add(C);
      const numv = num.integ(`(${a}*x+${b})^${n}`, x0, x1) + v0;
      out.ver = closeTo(numv, ans.num(), 1e-6) ? pass("$F(x_1)=F(x_0)+\\int_{x_0}^{x_1}f$ bằng tích phân số", `≈ ${Number(numv.toFixed(6))}.`) : failv('tích phân số', `${numv} vs ${ans.num()}`);
      const ex = `(${core.linTex(a, b)})^{${n}}`;
      out.stem = `Biết $F(x)$ là nguyên hàm của $f(x)=${ex}$ và $F(${x0})=${v0}$. Giá trị $F(${x1})$ bằng`;
      if (type === 'short') {
        if (!isFinite10(ans)) retry();
        Object.assign(out, short(ans.num()));
      } else Object.assign(out, mcq(rng, [ans, ans.add(1), ans.sub(1), ans.neg(), ans.mul(a)].map((v, i) => ({ text: `$${v.tex()}$`, value: v.num(), correct: i === 0 })), { sort: true }));
      out.finalMd = `$${ans.tex()}$`;
      out.parts = {
        restate: `Hàm có dạng lũy thừa của biểu thức bậc nhất; nguyên hàm có thêm hệ số $\\dfrac{1}{a}$ từ đạo hàm biểu thức bên trong.`,
        given: [`$f(x)=${ex}$`, `$F(${x0})=${v0}$`],
        ask: `$F(${x1})$.`,
        ...baseParts,
        knowledge: [{ name: 'Nguyên hàm của $(ax+b)^n$', formula: '\\int(ax+b)^n\\,dx=\\dfrac{(ax+b)^{n+1}}{a(n+1)}+C', meaning: 'nhớ chia thêm cho $a$ (hệ số của $x$)' }],
        why: 'Đặt $u=ax+b$ thì $du=a\\,dx$, nên phải chia thêm cho $a$.',
        signs: 'Hàm có dạng $(ax+b)^n$.',
        work: [`$F(x)=\\dfrac{(${core.linTex(a, b)})^{${n + 1}}}{${a}\\cdot${n + 1}}+C=\\dfrac{(${core.linTex(a, b)})^{${n + 1}}}{${a * (n + 1)}}+C$.`, `$F(${x0})=\\dfrac{(${a * x0 + b})^{${n + 1}}}{${a * (n + 1)}}+C=${G(x0).tex()}+C=${v0}\\Rightarrow C=${C.tex()}$.`, `$F(${x1})=\\dfrac{(${a * x1 + b})^{${n + 1}}}{${a * (n + 1)}}+C=${G(x1).tex()}+${core.par(C.n)}${C.d !== 1 ? '' : ''}=${ans.tex()}$.`.replace(/\+\(-/g, '-(').replace(/\)=/, ')=')],
        check: ['Đạo hàm lại nguyên hàm tìm được để kiểm tra có ra $f(x)$.'],
        recap: '$\\int(ax+b)^n dx=\\dfrac{(ax+b)^{n+1}}{a(n+1)}+C$.',
        mistakes: ['Quên chia cho $a$.', 'Nhầm $n+1$ với $n$.'],
      };
      out.hints = ['Chia thêm cho hệ số $a$ của $x$.', 'Dùng điều kiện để tìm $C$.'];
      return out;
    }
    // L4: lượng giác
    const a = rng.nonzero(-3, 4);
    const b = rng.nonzero(-3, 4);
    const v0 = rng.int(-4, 5);
    const x1 = rng.pick(['pi', 'pi/2']);
    // F = a sin x - b cos x + C ; f = a cos x + b sin x
    const FF = (x) => a * Math.sin(x) - b * Math.cos(x);
    const C = v0 - FF(0);
    const ans = x1 === 'pi' ? v0 + 2 * b : v0 + a + b;
    const xv = x1 === 'pi' ? Math.PI : Math.PI / 2;
    const numv = num.integ(`${a}*cos(x)+${b}*sin(x)`, 0, xv) + v0;
    out.ver = closeTo(numv, ans, 1e-6) ? pass('tích phân số của $f$ từ $0$ đến điểm cần tính, cộng $F(0)$', `≈ ${Number(numv.toFixed(6))}.`) : failv('tích phân số', `${numv} vs ${ans}`);
    const f = `${a === 1 ? '' : a === -1 ? '-' : a}\\cos x${b < 0 ? '-' : '+'}${Math.abs(b) === 1 ? '' : Math.abs(b)}\\sin x`;
    out.stem = `Biết $F(x)$ là nguyên hàm của $f(x)=${f}$ và $F(0)=${v0}$. Giá trị của $F\\left(${x1 === 'pi' ? '\\pi' : '\\dfrac{\\pi}{2}'}\\right)$ bằng`;
    if (type === 'short') Object.assign(out, short(ans));
    else Object.assign(out, mcq(rng, [ans, ans + 1, ans - 1, -ans, ans + b].map((v, i) => ({ text: `$${v}$`, value: v, correct: i === 0 })), { sort: true }));
    out.finalMd = `$${ans}$`;
    out.parts = {
      restate: 'Hàm số chứa $\\sin x$ và $\\cos x$. Dùng nguyên hàm cơ bản của hai hàm này, rồi dùng điều kiện đầu để tìm $C$.',
      given: [`$f(x)=${f}$`, `$F(0)=${v0}$`],
      ask: `$F\\left(${x1 === 'pi' ? '\\pi' : '\\dfrac{\\pi}{2}'}\\right)$.`,
      ...baseParts,
      knowledge: [{ name: 'Nguyên hàm lượng giác', formula: '\\int\\cos x\\,dx=\\sin x+C,\\quad\\int\\sin x\\,dx=-\\cos x+C', meaning: 'kiểm tra bằng đạo hàm: $(\\sin x)\'=\\cos x$, $(-\\cos x)\'=\\sin x$' }],
      why: 'Đây là các nguyên hàm cơ bản; điều kiện $F(0)$ xác định $C$.',
      signs: 'Hàm số chứa $\\sin x$, $\\cos x$ cộng với hệ số.',
      work: [`$F(x)=${a}\\sin x${b < 0 ? '+' : '-'}${Math.abs(b)}\\cos x+C$ (vì $\\int\\sin x\\,dx=-\\cos x$).`, `$F(0)=${a}\\cdot0-${core.par(b)}\\cdot1+C=${-b}+C=${v0}\\Rightarrow C=${v0 + b}$.`, x1 === 'pi' ? `$F(\\pi)=${a}\\cdot0-${core.par(b)}\\cdot(-1)+C=${b}+${v0 + b}=${ans}$.` : `$F\\left(\\dfrac{\\pi}{2}\\right)=${a}\\cdot1-${core.par(b)}\\cdot0+C=${a}+${v0 + b}=${ans}$.`],
      check: ['Đạo hàm lại $F$ để kiểm tra ra $f$.'],
      recap: '$\\int\\cos=\\sin$; $\\int\\sin=-\\cos$; dùng điều kiện đầu tìm $C$.',
      mistakes: ['Nhầm dấu của nguyên hàm $\\sin x$.', 'Dùng độ thay vì radian khi thay $x=\\pi$.'],
    };
    out.hints = ['Nhớ $\\int\\sin x\\,dx=-\\cos x+C$.', 'Dùng $F(0)$ tìm $C$.'];
    return out;
  },
};

// ---------- 6. Tích phân ----------
const integral = {
  key: 'g12.integral',
  grade: 12,
  lesson: 'g12-nguyen-ham-tich-phan',
  problemType: 'tich-phan',
  title: 'Tích phân',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    const kn5 = [
      { name: 'Công thức Newton–Leibniz', formula: '\\int_a^bf(x)\\,dx=F(b)-F(a)', meaning: '$F$ là một nguyên hàm của $f$; $a,b$ là hai cận' },
      { name: 'Tính chất', formula: '\\int_a^b f=\\int_a^c f+\\int_c^b f;\\quad\\int_a^b[kf+g]=k\\int_a^b f+\\int_a^b g', meaning: 'tách đoạn và tách tổng' },
    ];
    const common = { terms: ['**Tích phân** $\\int_a^bf(x)dx$ là hiệu $F(b)-F(a)$; $a$ là cận dưới, $b$ là cận trên.'], knowledge: kn5, casio: { guide: 'casio-integral', title: 'Tích phân xác định', note: 'Máy cho kết quả gần đúng; dùng để kiểm tra chứ không thay cho việc tính bằng nguyên hàm.' }, mistakes: ['Lấy $F(a)-F(b)$ (ngược dấu).', 'Quên cộng hằng số khi cần (nhưng $C$ triệt tiêu trong hiệu).', 'Sai dấu khi thay cận âm.'] };
    if (level === 1) {
      const P = new Poly([rng.int(-4, 5), rng.int(-4, 5), rng.nonzero(-3, 3), rng.pick([0, 1, 2])]);
      const lo = rng.int(-2, 1);
      const hi = rng.int(lo + 1, lo + 3);
      const I = P.integ();
      const val = I.at(hi).sub(I.at(lo));
      const numv = num.integ(P.expr(), lo, hi);
      out.ver = closeTo(numv, val.num(), 1e-8) ? pass('tích phân số bằng cầu phương Gauss–Legendre ghép', `≈ ${Number(numv.toFixed(8))}.`) : failv('tích phân số', '');
      out.stem = `Tích phân $I=\\displaystyle\\int_{${lo}}^{${hi}}\\left(${P.tex()}\\right)dx$ bằng`;
      if (type === 'short') {
        if (!isFinite10(val)) retry();
        Object.assign(out, short(val.num()));
      } else Object.assign(out, mcq(rng, [val, val.add(1), val.sub(1), val.neg(), I.at(lo).sub(I.at(hi))].map((v, i) => ({ text: `$${v.tex()}$`, value: v.num(), correct: i === 0 })), { sort: true }));
      out.finalMd = `$${val.tex()}$`;
      out.parts = { restate: `Tính diện tích đại số dưới đồ thị $y=${P.tex()}$ từ $x=${lo}$ đến $x=${hi}$.`, given: [`$f(x)=${P.tex()}$`, `Cận: $a=${lo}$, $b=${hi}$`], ask: '$I=\\int_a^bf(x)dx$.', ...common, why: 'Biết nguyên hàm của đa thức nên dùng công thức Newton–Leibniz.', signs: 'Tích phân xác định của đa thức.', work: [`Nguyên hàm: $F(x)=${I.tex()}$.`, `$I=F(${hi})-F(${lo})=${I.at(hi).tex()}-(${I.at(lo).tex()})=${val.tex()}$.`], check: ['Có thể kiểm tra bằng chức năng tích phân của máy tính.'], recap: 'Tìm nguyên hàm rồi lấy $F(b)-F(a)$.' };
      out.hints = ['Tìm nguyên hàm $F$.', 'Tính $F(b)-F(a)$.'];
      return out;
    }
    if (level === 2) {
      const kind = rng.pick(['chain', 'trig', 'inv']);
      let ex, val, exprS, cond;
      if (kind === 'chain') {
        const a = rng.pick([2, 3, -2, 1]);
        const b = rng.int(-2, 3);
        const n = rng.int(2, 4);
        const lo = rng.int(-1, 1);
        const hi = lo + rng.int(1, 2);
        const G = (x) => new Frac((a * x + b) ** (n + 1), a * (n + 1));
        val = G(hi).sub(G(lo));
        exprS = `(${a}*x+${b})^${n}`;
        ex = `\\displaystyle\\int_{${lo}}^{${hi}}(${core.linTex(a, b)})^{${n}}dx`;
        cond = { lo, hi, work: [`Nguyên hàm: $\\dfrac{(${core.linTex(a, b)})^{${n + 1}}}{${a * (n + 1)}}$ (chia thêm cho $a=${a}$).`, `$I=\\dfrac{(${a * hi + b})^{${n + 1}}-(${a * lo + b})^{${n + 1}}}{${a * (n + 1)}}=${val.tex()}$.`] };
      } else if (kind === 'trig') {
        const a = rng.nonzero(-3, 4);
        const b = rng.nonzero(-3, 4);
        val = new Frac(a + b);
        exprS = `${a}*cos(x)+${b}*sin(x)`;
        ex = `\\displaystyle\\int_{0}^{\\pi/2}\\left(${a === 1 ? '' : a === -1 ? '-' : a}\\cos x${b < 0 ? '-' : '+'}${Math.abs(b) === 1 ? '' : Math.abs(b)}\\sin x\\right)dx`;
        cond = { lo: 0, hi: Math.PI / 2, work: [`Nguyên hàm: $${a}\\sin x${b < 0 ? '+' : '-'}${Math.abs(b)}\\cos x$.`, `$I=\\left[${a}\\sin x${b < 0 ? '+' : '-'}${Math.abs(b)}\\cos x\\right]_0^{\\pi/2}=(${a}\\cdot1-${core.par(b)}\\cdot0)-(${a}\\cdot0-${core.par(b)}\\cdot1)=${a}+${b}=${a + b}$.`] };
      } else {
        const a = rng.nonzero(-3, 4);
        const b = rng.int(0, 3);
        val = new Frac(a);
        exprS = `${a}/x`;
        ex = `\\displaystyle\\int_{1}^{e}\\dfrac{${a}}{x}dx`;
        cond = { lo: 1, hi: Math.E, work: ['Nguyên hàm: $\\int\\dfrac{1}{x}dx=\\ln|x|+C$.', `$I=${a}[\\ln x]_1^{e}=${a}(\\ln e-\\ln1)=${a}(1-0)=${a}$.`] };
      }
      const numv = num.integ(exprS, cond.lo, cond.hi);
      out.ver = closeTo(numv, val.num(), 1e-7) ? pass('tích phân số bằng cầu phương Gauss–Legendre ghép', `≈ ${Number(numv.toFixed(8))}.`) : failv('tích phân số', `${numv} vs ${val.num()}`);
      out.stem = `Giá trị của tích phân $I=${ex}$ bằng`;
      if (type === 'short') {
        if (!isFinite10(val)) retry();
        Object.assign(out, short(val.num()));
      } else Object.assign(out, mcq(rng, [val, val.add(1), val.sub(1), val.neg(), val.mul(2)].map((v, i) => ({ text: `$${v.tex()}$`, value: v.num(), correct: i === 0 })), { sort: true }));
      out.finalMd = `$${val.tex()}$`;
      out.parts = { restate: 'Tính tích phân bằng nguyên hàm cơ bản và công thức Newton–Leibniz.', given: [`$I=${ex}$`], ask: '$I$.', ...common, why: kind === 'chain' ? 'Hàm có dạng $(ax+b)^n$ nên dùng công thức nguyên hàm riêng.' : kind === 'trig' ? 'Dùng nguyên hàm của $\\sin,\\cos$.' : 'Dùng $\\int\\frac1x dx=\\ln|x|$.', signs: 'Tích phân của hàm cơ bản.', work: cond.work, check: ['Kiểm tra bằng chức năng tích phân của máy tính (đơn vị radian nếu có lượng giác).'], recap: 'Tìm nguyên hàm → thay cận → trừ.' };
      out.hints = ['Tìm nguyên hàm.', 'Thay cận trên trừ cận dưới.'];
      return out;
    }
    if (level === 3) {
      // tính chất tích phân dựa trên hàm f cụ thể (ẩn)
      const P = new Poly([rng.int(-3, 4), rng.nonzero(-3, 3), rng.pick([0, 1, 2, -1])]);
      const I = P.integ();
      const A = rng.int(0, 1);
      const m = rng.int(2, 4);
      const c = m + rng.int(1, 3);
      const d = c + rng.int(1, 3);
      const I1 = I.at(m).sub(I.at(A));
      const I2 = I.at(c).sub(I.at(m));
      const I3 = I.at(d).sub(I.at(c));
      const k = rng.pick([2, 3, -2]);
      const g = rng.int(-4, 5);
      // yêu cầu: ∫_A^c [k f(x) + g] dx với ∫_A^m f = I1, ∫_m^c f = I2
      const ans = I1.add(I2).mul(k).add(g * (c - A));
      const numv = k * num.integ(P.expr(), A, c) + g * (c - A);
      out.ver = closeTo(numv, ans.num(), 1e-7) ? pass('dựng một hàm $f$ cụ thể thỏa các giá trị tích phân đã cho và tính lại tích phân yêu cầu bằng phương pháp số', `≈ ${Number(numv.toFixed(8))}.`) : failv('tích phân số', '');
      out.stem = `Cho hàm số $f(x)$ liên tục trên $\\mathbb{R}$ thỏa $\\displaystyle\\int_{${A}}^{${m}}f(x)dx=${I1.tex()}$ và $\\displaystyle\\int_{${m}}^{${c}}f(x)dx=${I2.tex()}$. Giá trị của $\\displaystyle\\int_{${A}}^{${c}}\\left[${k}f(x)${g < 0 ? '-' : '+'}${Math.abs(g)}\\right]dx$ bằng`;
      if (type === 'short') {
        if (!isFinite10(ans)) retry();
        Object.assign(out, short(ans.num()));
      } else Object.assign(out, mcq(rng, [ans, ans.add(1), ans.sub(1), I1.add(I2).add(g * (c - A)), ans.neg()].map((v, i) => ({ text: `$${v.tex()}$`, value: v.num(), correct: i === 0 })), { sort: true }));
      out.finalMd = `$${ans.tex()}$`;
      out.parts = {
        restate: 'Không cho công thức của $f$, chỉ cho giá trị tích phân trên hai đoạn liền kề. Dùng tính chất của tích phân để suy ra.',
        given: [`$\\int_{${A}}^{${m}}f=${I1.tex()}$`, `$\\int_{${m}}^{${c}}f=${I2.tex()}$`],
        ask: `$\\int_{${A}}^{${c}}[${k}f(x)${g < 0 ? '-' : '+'}${Math.abs(g)}]dx$.`,
        ...common,
        why: 'Ghép hai đoạn liền kề rồi tách tổng, đưa hằng số ra ngoài.',
        signs: 'Đề cho tích phân của $f$ trên các đoạn, hỏi tích phân của biểu thức chứa $f$.',
        work: [`Ghép đoạn: $\\int_{${A}}^{${c}}f=\\int_{${A}}^{${m}}f+\\int_{${m}}^{${c}}f=${I1.tex()}+${I2.tex()}=${I1.add(I2).tex()}$.`, `Tách tổng: $\\int_{${A}}^{${c}}[${k}f+${g}]dx=${k}\\int_{${A}}^{${c}}f\\,dx+${g}\\int_{${A}}^{${c}}dx=${k}\\cdot${core.par(I1.add(I2).n)}${I1.add(I2).d !== 1 ? '/' + I1.add(I2).d : ''}+${core.par(g)}\\cdot(${c}-${A})$.`, `$=${ans.tex()}$.`],
        check: ['Nhớ $\\int_a^b k\\,dx=k(b-a)$.'],
        recap: 'Ghép đoạn liền kề + tách tổng + $\\int_a^b k\\,dx=k(b-a)$.',
      };
      out.hints = ['Ghép hai tích phân thành một.', 'Tính phần hằng số riêng: $k(b-a)$.'];
      return out;
    }
    // L4: đổi biến x(x^2+k)^n
    const k = rng.int(0, 3);
    const n = rng.int(2, 4);
    const lo = rng.int(0, 1);
    const hi = lo + rng.int(1, 2);
    const val = new Frac((hi * hi + k) ** (n + 1) - (lo * lo + k) ** (n + 1), 2 * (n + 1));
    const numv = num.integ(`x*(x^2+${k})^${n}`, lo, hi);
    out.ver = closeTo(numv, val.num(), 1e-7) ? pass('tích phân số bằng cầu phương Gauss–Legendre ghép', `≈ ${Number(numv.toFixed(8))}.`) : failv('tích phân số', `${numv} vs ${val.num()}`);
    const inner = k === 0 ? 'x^2' : `x^2+${k}`;
    out.stem = `Giá trị của tích phân $I=\\displaystyle\\int_{${lo}}^{${hi}}x\\left(${inner}\\right)^{${n}}dx$ bằng`;
    if (type === 'short') {
      if (!isFinite10(val)) retry();
      Object.assign(out, short(val.num()));
    } else Object.assign(out, mcq(rng, [val, val.add(1), val.neg(), val.mul(2), new Frac((hi * hi + k) ** (n + 1) - (lo * lo + k) ** (n + 1), n + 1)].map((v, i) => ({ text: `$${v.tex()}$`, value: v.num(), correct: i === 0 })), { sort: true }));
    out.finalMd = `$${val.tex()}$`;
    out.parts = {
      restate: 'Biểu thức có dạng $x\\cdot g(x^2)$: đặt $u=x^2+k$ để đưa về tích phân đơn giản.',
      given: [`$I=\\int_{${lo}}^{${hi}}x(${inner})^{${n}}dx$`],
      ask: '$I$.',
      ...common,
      knowledge: [{ name: 'Đổi biến', formula: '\\int f(u(x))\\,u\'(x)\\,dx=\\int f(u)\\,du', meaning: 'khi đổi biến phải đổi cả cận' }, kn5[0]],
      why: "Vì $(x^2+k)'=2x$ xuất hiện (chỉ lệch hằng số) nên đổi biến $u=x^2+k$ làm mất $x$.",
      signs: 'Tích $x\\cdot(x^2+k)^n$: đạo hàm của biểu thức trong ngoặc tỉ lệ với thừa số $x$.',
      work: [`Đặt $u=${inner}$ ⇒ $du=2x\\,dx\\Rightarrow x\\,dx=\\dfrac{du}{2}$.`, `Đổi cận: $x=${lo}\\Rightarrow u=${lo * lo + k}$; $x=${hi}\\Rightarrow u=${hi * hi + k}$.`, `$I=\\dfrac{1}{2}\\int_{${lo * lo + k}}^{${hi * hi + k}}u^{${n}}du=\\dfrac{1}{2}\\cdot\\dfrac{u^{${n + 1}}}{${n + 1}}\\Big|_{${lo * lo + k}}^{${hi * hi + k}}=\\dfrac{${(hi * hi + k) ** (n + 1)}-${(lo * lo + k) ** (n + 1)}}{${2 * (n + 1)}}=${val.tex()}$.`],
      check: ['Có thể kiểm tra lại bằng máy tính (chức năng tích phân).'],
      recap: 'Nhận ra $u=x^2+k$ → đổi cận → tích phân theo $u$.',
    };
    out.hints = ['Đặt $u=x^2+k$.', 'Nhớ đổi cận theo $u$.'];
    return out;
  },
};

// ---------- 7. Diện tích – Thể tích ----------
const areaVolume = {
  key: 'g12.area_volume',
  grade: 12,
  lesson: 'g12-ung-dung-tich-phan',
  problemType: 'dien-tich-the-tich',
  title: 'Ứng dụng tích phân: diện tích, thể tích',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    const kn6 = [
      { name: 'Diện tích hình phẳng', formula: 'S=\\int_a^b|f(x)-g(x)|\\,dx', meaning: 'giới hạn bởi hai đồ thị $y=f(x)$, $y=g(x)$ và hai đường $x=a$, $x=b$ (cận là hai giao điểm khi đề không cho)' },
      { name: 'Thể tích khối tròn xoay', formula: 'V=\\pi\\int_a^b[f(x)]^2\\,dx', meaning: 'quay quanh trục $Ox$ hình phẳng giới hạn bởi $y=f(x)$, $Ox$, $x=a$, $x=b$' },
    ];
    const common = { knowledge: kn6, casio: { guide: 'casio-integral', title: 'Tích phân xác định', note: 'Dùng tích phân của máy để kiểm tra diện tích (nhập giá trị tuyệt đối khi cần).' }, mistakes: ['Quên giá trị tuyệt đối khi đồ thị đổi vị trí.', 'Sai cận khi tìm giao điểm.', 'Quên bình phương $f(x)$ và hệ số $\\pi$ khi tính thể tích.'] };
    if (level <= 2) {
      let a, al, be, f, g, ask;
      if (level === 1) {
        a = rng.pick([1, 2, -1, -2, 3]);
        let r1 = rng.int(-4, 3);
        let r2 = rng.int(r1 + 1, r1 + 4);
        al = r1;
        be = r2;
        f = Poly.fromRoots([al, be], a);
        g = new Poly([0]);
      } else {
        a = rng.pick([1, 2, -1, -2]);
        let r1 = rng.int(-3, 2);
        let r2 = rng.int(r1 + 1, r1 + 4);
        al = r1;
        be = r2;
        g = new Poly([rng.int(-4, 5), rng.nonzero(-3, 3)]);
        f = g.add(Poly.fromRoots([al, be], a));
      }
      const area = new Frac(Math.abs(a) * (be - al) ** 3, 6);
      const h = f.sub(g);
      const numv = num.integ(`abs(${h.expr()})`, al, be, 4000);
      out.ver = closeTo(numv, area.num(), 1e-6) ? pass("tích phân số $\\int|f-g|dx$ trên đoạn giữa hai giao điểm", `≈ ${Number(numv.toFixed(8))}.`) : failv('tích phân số', `${numv} vs ${area.num()}`);
      out.stem = level === 1 ? `Diện tích hình phẳng giới hạn bởi parabol $y=${f.tex()}$ và trục hoành bằng` : `Diện tích hình phẳng giới hạn bởi parabol $y=${f.tex()}$ và đường thẳng $y=${g.tex()}$ bằng`;
      if (type === 'short') {
        if (!isFinite10(area)) retry();
        Object.assign(out, short(area.num()));
      } else Object.assign(out, mcq(rng, [area, area.add(1), area.mul(2), area.div(2), area.add(new Frac(1, 3)), new Frac(Math.abs(a) * (be - al) ** 3, 3)].map((v, i) => ({ text: `$${v.tex()}$`, value: v.num(), correct: i === 0 })), { sort: true }));
      out.finalMd = `$${area.tex()}$`;
      out.figure = { kind: 'graph', exprs: level === 1 ? [f.expr()] : [f.expr(), g.expr()], xmin: al - 2, xmax: be + 2 };
      out.parts = {
        restate: level === 1 ? 'Phần mặt phẳng bị chắn giữa parabol và trục $Ox$ là một "cái vòm"; ta tính diện tích của nó.' : 'Hình phẳng bị chắn giữa parabol và đường thẳng; cận của tích phân là hoành độ hai giao điểm.',
        given: [`$y=${f.tex()}$`, level === 1 ? '$y=0$ (trục hoành)' : `$y=${g.tex()}$`],
        ask: 'diện tích $S$.',
        terms: ['**Giao điểm**: nơi hai đồ thị cắt nhau, giải bằng $f(x)=g(x)$.'],
        ...common,
        why: 'Diện tích giữa hai đồ thị bằng tích phân của hiệu hai hàm giữa hai giao điểm liên tiếp.',
        signs: 'Hình phẳng giới hạn bởi đồ thị và trục hoành/đường thẳng.',
        work: [`Giải $f(x)=g(x)$: $${h.tex()}=0\\iff x=${al}$ hoặc $x=${be}$.`, `Trên $[${al};${be}]$ hiệu $f-g=${h.tex()}$ ${a > 0 ? 'không dương' : 'không âm'} (parabol ${a > 0 ? 'bề lõm lên' : 'bề lõm xuống'}), nên $S=\\int_{${al}}^{${be}}|${h.tex()}|dx$.`, `Dùng công thức (hoặc tính trực tiếp): $S=\\dfrac{|a|(\\beta-\\alpha)^3}{6}=\\dfrac{${Math.abs(a)}\\cdot${be - al}^3}{6}=${area.tex()}$.`, `Kiểm tra bằng nguyên hàm: $\\left|\\int_{${al}}^{${be}}(${h.tex()})dx\\right|=${area.tex()}$.`],
        check: ['Diện tích luôn dương.'],
        recap: 'Tìm giao điểm → tích phân của $|f-g|$ giữa hai giao điểm.',
      };
      out.hints = ['Giải phương trình hoành độ giao điểm.', 'Tích phân của $|f-g|$.'];
      return out;
    }
    if (level === 3) {
      const kind = rng.pick(['lin', 'quad']);
      let f, lo, hi;
      if (kind === 'lin') {
        f = new Poly([rng.int(0, 3), rng.nonzero(-2, 3)]);
        lo = 0;
        hi = rng.int(1, 3);
      } else {
        f = new Poly([rng.int(0, 2), 0, rng.pick([1, 2])]);
        lo = rng.int(0, 1);
        hi = lo + rng.int(1, 2);
      }
      const sq = f.mul(f);
      const I = sq.integ();
      const Vk = I.at(hi).sub(I.at(lo));
      const numv = num.integ(`(${f.expr()})^2`, lo, hi);
      out.ver = closeTo(numv, Vk.num(), 1e-7) ? pass("tích phân số của $[f(x)]^2$ (thể tích $=\\pi\\times$ giá trị đó)", `$V/\\pi\\approx${Number(numv.toFixed(8))}$.`) : failv('tích phân số', '');
      out.stem = `Thể tích khối tròn xoay tạo thành khi quay quanh trục $Ox$ hình phẳng giới hạn bởi đồ thị hàm số $y=${f.tex()}$, trục $Ox$ và hai đường thẳng $x=${lo}$, $x=${hi}$ bằng $V=k\\pi$. Giá trị của $k$ là`;
      if (type === 'short') {
        if (!isFinite10(Vk)) retry();
        Object.assign(out, short(Vk.num()));
      } else Object.assign(out, mcq(rng, [Vk, Vk.add(1), Vk.mul(2), Vk.div(2), new Frac(Number(I.at(hi).sub(I.at(lo)).n) + 1, I.at(hi).sub(I.at(lo)).d)].map((v, i) => ({ text: `$${v.tex()}$`, value: v.num(), correct: i === 0 })), { sort: true }));
      out.finalMd = `$k=${Vk.tex()}$`;
      out.figure = { kind: 'graph', exprs: [f.expr()], xmin: lo - 1, xmax: hi + 1 };
      out.parts = {
        restate: 'Quay hình phẳng quanh trục $Ox$ ta được một khối tròn xoay; thể tích tính bằng tích phân của $[f(x)]^2$ nhân $\\pi$.',
        given: [`$f(x)=${f.tex()}$`, `$x$ từ $${lo}$ đến $${hi}$`],
        ask: '$k$ với $V=k\\pi$.',
        terms: ['**Khối tròn xoay**: khối tạo ra khi quay một hình phẳng quanh một trục.'],
        ...common,
        why: 'Mỗi lát cắt vuông góc trục $Ox$ là hình tròn bán kính $|f(x)|$, diện tích $\\pi f^2$.',
        signs: 'Đề nói "quay quanh trục $Ox$" và hỏi thể tích.',
        work: [`$V=\\pi\\int_{${lo}}^{${hi}}(${f.tex()})^2dx=\\pi\\int_{${lo}}^{${hi}}(${sq.tex()})dx$.`, `Nguyên hàm: $${I.tex()}$.`, `$V=\\pi\\left[${I.at(hi).tex()}-${core.par(I.at(lo).n)}${I.at(lo).d !== 1 ? '' : ''}\\right]=${Vk.tex()}\\pi$ ⇒ $k=${Vk.tex()}$.`.replace(/-\(-/g, '+(').replace(/\+\(-?(\d+)\)/g, (m) => m)],
        check: ['Thể tích luôn dương, đơn vị khối.'],
        recap: '$V=\\pi\\int_a^b f^2(x)dx$.',
      };
      out.hints = ['Bình phương hàm số trước khi lấy nguyên hàm.', 'Đừng quên $\\pi$ (đề cho $V=k\\pi$).'];
      return out;
    }
    // L4: cubic với Ox
    const r = rng.sample([-3, -2, -1, 0, 1, 2, 3], 3).sort((x, y) => x - y);
    const f = Poly.fromRoots(r, 1);
    const I = f.integ();
    const part1 = I.at(r[1]).sub(I.at(r[0]));
    const part2 = I.at(r[2]).sub(I.at(r[1]));
    const S = part1.abs().add(part2.abs());
    const numv = num.integ(`abs(${f.expr()})`, r[0], r[2], 6000);
    out.ver = closeTo(numv, S.num(), 1e-6) ? pass('tích phân số $\\int|f|dx$ trên $[x_1;x_3]$', `≈ ${Number(numv.toFixed(8))}.`) : failv('tích phân số', `${numv} vs ${S.num()}`);
    out.stem = `Diện tích hình phẳng giới hạn bởi đồ thị hàm số $y=${f.tex()}$ và trục hoành bằng`;
    if (type === 'short') {
      if (!isFinite10(S)) retry();
      Object.assign(out, short(S.num()));
    } else Object.assign(out, mcq(rng, [S, S.add(1), S.mul(2), part1.add(part2).abs(), S.sub(1)].map((v, i) => ({ text: `$${v.tex()}$`, value: v.num(), correct: i === 0 })), { sort: true }));
    out.finalMd = `$${S.tex()}$`;
    out.figure = { kind: 'graph', exprs: [f.expr()], xmin: r[0] - 1, xmax: r[2] + 1 };
    out.parts = {
      restate: 'Đồ thị cắt trục hoành tại ba điểm nên hình phẳng gồm hai phần nằm ở hai phía trục $Ox$; phải tính riêng từng phần rồi cộng diện tích.',
      given: [`$y=${f.tex()}$`],
      ask: 'diện tích tổng cộng.',
      terms: ['Diện tích luôn không âm nên phải dùng **giá trị tuyệt đối**.'],
      ...common,
      why: 'Hàm đổi dấu trên đoạn nên không thể tính một tích phân duy nhất.',
      signs: 'Đồ thị cắt trục hoành tại nhiều hơn 2 điểm.',
      work: [`Giao với $Ox$: $x=${r[0]}$, $x=${r[1]}$, $x=${r[2]}$.`, `$\\int_{${r[0]}}^{${r[1]}}f\\,dx=${part1.tex()}$; $\\int_{${r[1]}}^{${r[2]}}f\\,dx=${part2.tex()}$ (hai giá trị trái dấu).`, `$S=|${part1.tex()}|+|${part2.tex()}|=${S.tex()}$.`],
      check: ['Diện tích ≥ |tổng hai tích phân|; ở đây hai phần trái dấu nên $S$ lớn hơn.'],
      recap: 'Chia theo các nghiệm → lấy giá trị tuyệt đối từng phần → cộng.',
    };
    out.hints = ['Tìm 3 nghiệm.', 'Tính riêng từng phần và lấy giá trị tuyệt đối.'];
    return out;
  },
};

// ---------- 8. Đúng/Sai hàm bậc ba ----------
const tfCubic = {
  key: 'g12.tf_cubic',
  grade: 12,
  lesson: 'g12-khao-sat-ham-so',
  problemType: 'dung-sai-ham-bac-ba',
  title: 'Đúng/Sai về hàm bậc ba',
  types: ['tf'],
  levels: [2, 3],
  gen(rng, type, level) {
    const c = pickCubic(rng, { lo: -3, hi: 3 });
    const { a, p, q, f, fp } = c;
    const fmax = a > 0 ? p : q;
    const fmin = a > 0 ? q : p;
    const yMax = f.at(fmax);
    const yMin = f.at(fmin);
    const g = (x) => f.atN(x);
    const dn = (x) => num.deriv(f.expr(), x);
    const sgn = (v) => (v > 0 ? 1 : -1);
    const zeros = num.countZeros(g, -30, 30, 2e-3, 1e-3, 0.03);
    const nZero = yMax.n * yMin.n < 0 ? 3 : yMax.n * yMin.n === 0 ? 2 : 1;
    const wrongZero = nZero === 3 ? 1 : 3;
    const slots = [
      {
        ok: `Hàm số đạt cực đại tại $x=${fmax}$.`,
        bad: `Hàm số đạt cực đại tại $x=${fmin}$.`,
        why: `$y'=0$ tại $x=${p}$ và $x=${q}$; với $a${a > 0 ? '>0' : '<0'}$, cực đại tại $x=${fmax}$ và cực tiểu tại $x=${fmin}$.`,
        evalTruth: (isOk) => {
          const x = isOk ? fmax : fmin;
          return dn(x - 0.2) > 0 && dn(x + 0.2) < 0;
        },
      },
      {
        ok: `Giá trị cực tiểu của hàm số bằng $${yMin.n}$.`,
        bad: `Giá trị cực tiểu của hàm số bằng $${yMax.n}$.`,
        why: `$y(${fmin})=${yMin.n}$ là giá trị cực tiểu; $y(${fmax})=${yMax.n}$ là giá trị cực đại.`,
        evalTruth: (isOk) => {
          const v = isOk ? yMin.n : yMax.n;
          // v là giá trị cực tiểu nếu tồn tại x với f(x)=v và f' đổi dấu - + tại x
          const xs = [p, q].filter((x) => Math.abs(g(x) - v) < 1e-9);
          return xs.some((x) => dn(x - 0.2) < 0 && dn(x + 0.2) > 0);
        },
      },
      {
        ok: `Hàm số ${a > 0 ? 'nghịch biến' : 'đồng biến'} trên khoảng $(${p};\\ ${q})$.`,
        bad: `Hàm số ${a > 0 ? 'đồng biến' : 'nghịch biến'} trên khoảng $(${p};\\ ${q})$.`,
        why: `Trên $(${p};${q})$, $y'$ ${a > 0 ? 'âm' : 'dương'} (cùng dấu ${a > 0 ? 'âm' : 'dương'} với $-a\\cdot$ trong khoảng giữa hai nghiệm), nên hàm số ${a > 0 ? 'nghịch biến' : 'đồng biến'}.`,
        evalTruth: (isOk) => {
          const inc = dn((p + q) / 2) > 0;
          const says = isOk ? a < 0 : a > 0; // câu nói "đồng biến" khi...
          return says === inc;
        },
      },
      {
        ok: `Phương trình $y=0$ có ${nZero === 3 ? 'ba nghiệm thực phân biệt' : nZero === 2 ? 'đúng hai nghiệm thực phân biệt' : 'đúng một nghiệm thực'}.`,
        bad: `Phương trình $y=0$ có ${wrongZero === 3 ? 'ba nghiệm thực phân biệt' : wrongZero === 2 ? 'đúng hai nghiệm thực phân biệt' : 'đúng một nghiệm thực'}.`,
        why: `Hai giá trị cực trị $y_{CĐ}=${yMax.n}$, $y_{CT}=${yMin.n}$ ${yMax.n * yMin.n < 0 ? 'trái dấu ⇒ đồ thị cắt $Ox$ tại 3 điểm' : yMax.n * yMin.n === 0 ? 'có một giá trị bằng 0 ⇒ đồ thị tiếp xúc $Ox$ ⇒ 2 nghiệm' : 'cùng dấu ⇒ đồ thị cắt $Ox$ tại 1 điểm'}.`,
        evalTruth: (isOk) => zeros === (isOk ? nZero : wrongZero),
      },
    ];
    const t = tf(rng, slots);
    const out = { level, statements: t.statements };
    out.ver = t.tfOk ? pass('kiểm tra từng ý bằng đạo hàm số quanh điểm tới hạn và đếm nghiệm bằng quét lưới trên $[-30;30]$', '') : failv('kiểm tra từng ý', t.tfBad.join(', '));
    out.stem = `Cho hàm số $y=${f.tex()}$ có đồ thị $(C)$. Xét tính đúng/sai của các mệnh đề sau:`;
    out.figure = { kind: 'bbt', xs: [-INF, p, q, INF], ys: [a > 0 ? '-\\infty' : '+\\infty', f.at(p).tex(), f.at(q).tex(), a > 0 ? '+\\infty' : '-\\infty'], dirs: a > 0 ? ['+', '-', '+'] : ['-', '+', '-'] };
    out.parts = {
      restate: 'Với mỗi mệnh đề, xét độc lập và kết luận đúng hoặc sai.',
      given: [`$y=${f.tex()}$`],
      ask: 'xác định đúng/sai từng mệnh đề.',
      terms: ['**Cực đại/cực tiểu**: điểm mà $y\'$ đổi dấu.', '**Nghiệm của $y=0$**: giao điểm của đồ thị với trục hoành.'],
      knowledge: [kn.mono, kn.ext, { name: 'Số nghiệm của hàm bậc ba', formula: 'y_{CĐ}\\cdot y_{CT}<0\\Rightarrow3\\ \\text{nghiệm};\\ =0\\Rightarrow2;\\ >0\\Rightarrow1', meaning: 'khi hàm có hai cực trị' }],
      why: 'Lập bảng biến thiên để đọc mọi tính chất.',
      signs: 'Đề cho hàm bậc ba và nêu nhiều nhận định.',
      work: [`$y'=${fp.tex()}$ ⇒ $y'=0\\iff x=${p}$ hoặc $x=${q}$.`, `$y(${p})=${f.at(p).tex()}$, $y(${q})=${f.at(q).tex()}$.`, ...t.statements.map((s, i) => `**(${'abcd'[i]}) ${s.truth ? 'ĐÚNG' : 'SAI'}.** ${s.explain}`)],
      check: ['Đối chiếu với bảng biến thiên ở trên.'],
      casio: { guide: 'casio-table', title: 'Bảng giá trị hàm số', note: 'Lập bảng giá trị để kiểm tra nhanh các nhận định.' },
      recap: 'Lập bảng biến thiên rồi đối chiếu từng nhận định.',
      mistakes: ['Nhầm cực đại và cực tiểu.', 'Nhầm giá trị cực trị và điểm cực trị.'],
    };
    out.finalMd = t.statements.map((s, i) => `(${'abcd'[i]}) ${s.truth ? 'Đúng' : 'Sai'}`).join('; ');
    out.hints = ['Lập bảng biến thiên.', 'Đọc từng mệnh đề trên bảng.'];
    return out;
  },
};

module.exports = [monotonic, extrema, maxMin, asymptote, antiderivative, integral, areaVolume, tfCubic];

}, {"./kit":"src/generators/kit.js"}],
"src/generators/g12_geo.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Lớp 12 – Hình học tọa độ Oxyz, xác suất có điều kiện, thống kê ghép nhóm. */
const K = require('./kit');
const { core, retry, mcq, short, tf, pass, failv, closeTo, num, isFinite10, roundSafe } = K;
const { Frac, F, Poly, comb, decTex, decText } = core;

const TRIP3 = [[2, 3, 6, 7], [1, 4, 8, 9], [4, 4, 7, 9], [2, 6, 9, 11], [6, 6, 7, 11], [3, 4, 12, 13], [2, 10, 11, 15], [1, 2, 2, 3]];
const pt = (p) => `(${p.join(';\\ ')})`;
const vec = (v) => `(${v.join(';\\ ')})`;
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len3 = (a) => Math.sqrt(dot3(a, a));
const rnd3 = (rng, lo, hi) => [rng.int(lo, hi), rng.int(lo, hi), rng.int(lo, hi)];
function planeTex(A, B, C, D) {
  const terms = [[A, 'x'], [B, 'y'], [C, 'z']].filter(([c]) => c !== 0);
  let s = '';
  terms.forEach(([c, v], i) => {
    const ab = Math.abs(c);
    const coef = ab === 1 ? '' : ab;
    s += i === 0 ? `${c < 0 ? '-' : ''}${coef}${v}` : `${c < 0 ? ' - ' : ' + '}${coef}${v}`;
  });
  if (D !== 0) s += D < 0 ? ` - ${Math.abs(D)}` : ` + ${D}`;
  return `${s}=0`;
}

// ---------- 1. Vectơ trong không gian ----------
const oxyzVector = {
  key: 'g12.oxyz_vector',
  grade: 12,
  lesson: 'g12-toa-do-khong-gian',
  problemType: 'vecto-toa-do-oxyz',
  title: 'Tọa độ vectơ và điểm trong không gian Oxyz',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    const kn = [
      { name: 'Tọa độ vectơ', formula: '\\overrightarrow{AB}=(x_B-x_A;\\ y_B-y_A;\\ z_B-z_A)', meaning: '"đầu trừ đuôi"' },
      { name: 'Độ dài', formula: 'AB=\\sqrt{(x_B-x_A)^2+(y_B-y_A)^2+(z_B-z_A)^2}', meaning: 'Pythagore trong không gian' },
      { name: 'Tích vô hướng', formula: '\\vec a\\cdot\\vec b=a_1b_1+a_2b_2+a_3b_3',  meaning: '$\\vec a\\perp\\vec b\\iff\\vec a\\cdot\\vec b=0$' },
      { name: 'Trung điểm / trọng tâm', formula: 'M\\left(\\tfrac{x_A+x_B}{2};\\tfrac{y_A+y_B}{2};\\tfrac{z_A+z_B}{2}\\right),\\ G\\left(\\tfrac{x_A+x_B+x_C}{3};\\dots\\right)', meaning: 'trung bình cộng tọa độ' },
    ];
    const terms = ['Trong không gian $Oxyz$, mỗi điểm có 3 tọa độ $(x;y;z)$, mỗi vectơ cũng có 3 tọa độ.'];
    if (level === 1) {
      const A = rnd3(rng, -5, 5);
      const B = rnd3(rng, -5, 5);
      const v = sub3(B, A);
      if (v.every((x) => x === 0)) retry();
      const kind = rng.pick(['vec', 'sum']);
      out.ver = A[0] + v[0] === B[0] && A[1] + v[1] === B[1] && A[2] + v[2] === B[2] ? pass('cộng ngược $A+\\overrightarrow{AB}=B$', '') : failv('', '');
      if (kind === 'vec') {
        out.stem = `Trong không gian $Oxyz$, cho $A${pt(A)}$ và $B${pt(B)}$. Tọa độ vectơ $\\overrightarrow{AB}$ là`;
        Object.assign(out, mcq(rng, [v, v.map((x) => -x), [A[0] + B[0], A[1] + B[1], A[2] + B[2]], [v[0], -v[1], v[2]], [v[0], v[1], -v[2]]].map((c, i) => ({ text: `$${vec(c)}$`, correct: i === 0 }))));
        out.finalMd = `$${vec(v)}$`;
      } else {
        out.stem = `Trong không gian $Oxyz$, cho $A${pt(A)}$ và $B${pt(B)}$. Vectơ $\\overrightarrow{AB}=(m;\\ n;\\ p)$. Tính $m+n+p$.`;
        Object.assign(out, short(v[0] + v[1] + v[2]));
        out.finalMd = `$${v[0] + v[1] + v[2]}$`;
        if (type === 'mcq') {
          out.stem = out.stem.replace('Tính $m+n+p$.', 'Giá trị $m+n+p$ bằng');
          const s = v[0] + v[1] + v[2];
          Object.assign(out, mcq(rng, [s, -s, s + 1, s - 1, A[0] + A[1] + A[2]].map((x, i) => ({ text: `$${x}$`, value: x, correct: i === 0 })), { sort: true }));
        }
      }
      out.parts = { restate: 'Tìm "độ dịch" theo ba trục từ $A$ tới $B$.', given: [`$A${pt(A)}$`, `$B${pt(B)}$`], ask: kind === 'vec' ? 'tọa độ $\\overrightarrow{AB}$.' : '$m+n+p$.', terms, knowledge: [kn[0]], why: 'Công thức "đầu trừ đuôi" cho trực tiếp tọa độ vectơ.', signs: 'Cho tọa độ hai điểm, hỏi tọa độ vectơ.', work: [`$\\overrightarrow{AB}=(${B[0]}-${core.par(A[0])};\\ ${B[1]}-${core.par(A[1])};\\ ${B[2]}-${core.par(A[2])})=${vec(v)}$.`, ...(kind === 'sum' ? [`$m+n+p=${v.join('+')}=${v[0] + v[1] + v[2]}$.`.replace(/\+-/g, '-')] : [])], check: ['Cộng ngược lại: $A+\\overrightarrow{AB}=B$.'], casio: { note: 'Chỉ là các phép trừ số; có thể dùng máy kiểm tra từng phép.' }, recap: '"Đầu trừ đuôi" cho từng tọa độ.', mistakes: ['Lấy $A-B$ thay vì $B-A$.', 'Cộng tọa độ thay vì trừ.'] };
      out.hints = ['Điểm cuối trừ điểm đầu.'];
      return out;
    }
    if (level === 2) {
      const t = rng.pick(TRIP3);
      const sg = [rng.sign(), rng.sign(), rng.sign()];
      const perm = rng.shuffle([0, 1, 2]);
      const d = [0, 0, 0];
      [t[0], t[1], t[2]].forEach((x, i) => (d[perm[i]] = x * sg[i]));
      const A = rnd3(rng, -4, 4);
      const B = [A[0] + d[0], A[1] + d[1], A[2] + d[2]];
      const L = t[3];
      out.ver = closeTo(len3(sub3(B, A)), L, 1e-12) ? pass('tính $AB$ bằng căn bậc hai của tổng bình phương (số thực)', `$AB=${L}$.`) : failv('', '');
      out.stem = `Trong không gian $Oxyz$, cho $A${pt(A)}$ và $B${pt(B)}$. Độ dài đoạn thẳng $AB$ bằng`;
      if (type === 'short') Object.assign(out, short(L));
      else Object.assign(out, mcq(rng, [L, L + 1, L - 1, L * L, L + 2].map((x, i) => ({ text: `$${x}$`, value: x, correct: i === 0 })), { sort: true }));
      out.finalMd = `$${L}$`;
      out.parts = { restate: 'Độ dài $AB$ là khoảng cách giữa hai điểm.', given: [`$A${pt(A)}$`, `$B${pt(B)}$`], ask: 'độ dài $AB$.', terms, knowledge: [kn[0], kn[1]], why: 'Dùng công thức khoảng cách giữa hai điểm.', signs: 'Hỏi độ dài đoạn thẳng khi biết tọa độ hai đầu.', work: [`$\\overrightarrow{AB}=${vec(d)}$.`, `$AB=\\sqrt{${core.par(d[0])}^2+${core.par(d[1])}^2+${core.par(d[2])}^2}=\\sqrt{${d[0] ** 2}+${d[1] ** 2}+${d[2] ** 2}}=\\sqrt{${L * L}}=${L}$.`], check: [`Bộ ba bình phương: $${t[0]}^2+${t[1]}^2+${t[2]}^2=${t[3]}^2$.`], casio: { guide: 'casio-vector', title: 'Vectơ', note: 'Dùng chế độ vectơ (VCT) của máy để tính độ dài, hoặc nhập trực tiếp $\\sqrt{\\dots}$ để kiểm tra.' }, recap: 'Hiệu tọa độ → bình phương → cộng → khai căn.', mistakes: ['Quên khai căn.', 'Bình phương sai dấu khi hiệu âm.'] };
      out.hints = ['Tìm $\\overrightarrow{AB}$ trước.', 'Dùng công thức độ dài.'];
      return out;
    }
    if (level === 3) {
      const kind = rng.pick(['dot', 'perp', 'mid', 'centroid']);
      if (kind === 'dot') {
        const a = rnd3(rng, -4, 4);
        const b = rnd3(rng, -4, 4);
        const v = dot3(a, b);
        out.ver = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] === v ? pass('tính lại từng tích tọa độ và cộng', '') : failv('', '');
        out.stem = `Trong không gian $Oxyz$, cho $\\vec a=${vec(a)}$ và $\\vec b=${vec(b)}$. Tích vô hướng $\\vec a\\cdot\\vec b$ bằng`;
        if (type === 'short') Object.assign(out, short(v));
        else Object.assign(out, mcq(rng, [v, -v, v + 1, v - 1, a[0] * b[0]].map((x, i) => ({ text: `$${x}$`, value: x, correct: i === 0 })), { sort: true }));
        out.finalMd = `$${v}$`;
        out.parts = { restate: 'Tích vô hướng là một **số** (không phải vectơ).', given: [`$\\vec a=${vec(a)}$`, `$\\vec b=${vec(b)}$`], ask: '$\\vec a\\cdot\\vec b$.', terms, knowledge: [kn[2]], why: 'Nhân từng cặp tọa độ cùng vị trí rồi cộng.', signs: 'Đề hỏi tích vô hướng.', work: [`$\\vec a\\cdot\\vec b=${core.par(a[0])}\\cdot${core.par(b[0])}+${core.par(a[1])}\\cdot${core.par(b[1])}+${core.par(a[2])}\\cdot${core.par(b[2])}=${a[0] * b[0]}+${a[1] * b[1]}+${a[2] * b[2]}=${v}$.`.replace(/\+-/g, '-')], check: ['Kết quả là một số.'], casio: { guide: 'casio-vector', title: 'Vectơ', note: 'Máy có chức năng tích vô hướng giữa hai vectơ (VctA·VctB).' }, recap: 'Nhân tương ứng rồi cộng.', mistakes: ['Nhầm với tích có hướng.', 'Sai dấu khi nhân số âm.'] };
      } else if (kind === 'perp') {
        let a, b, m;
        let guard = 0;
        do {
          a = [rng.int(-4, 4), rng.nonzero(-4, 4), rng.int(-4, 4)];
          b = [rng.int(-4, 4), rng.int(-4, 4), rng.nonzero(-3, 3)];
          // a·b = a0*b0 + a1*b1 + a2*b2 ; thay b1 = m: a0*b0 + a1*m + a2*b2 = 0
          const rest = a[0] * b[0] + a[2] * b[2];
          m = -rest / a[1];
          guard++;
        } while (!Number.isInteger(m) && guard < 200);
        if (!Number.isInteger(m)) retry();
        const bb = [b[0], m, b[2]];
        out.ver = dot3(a, bb) === 0 ? pass('thay $m$ vào tích vô hướng', 'bằng $0$.') : failv('', '');
        out.stem = `Trong không gian $Oxyz$, cho $\\vec a=${vec(a)}$ và $\\vec b=(${b[0]};\\ m;\\ ${b[2]})$. Tìm $m$ để $\\vec a\\perp\\vec b$.`;
        if (type === 'short') Object.assign(out, short(m));
        else Object.assign(out, mcq(rng, [m, -m, m + 1, m - 1, m + 2].map((x, i) => ({ text: `$m=${x}$`, value: x, correct: i === 0 })), { sort: true }));
        out.finalMd = `$m=${m}$`;
        out.parts = { restate: 'Hai vectơ vuông góc ⇔ tích vô hướng bằng 0.', given: [`$\\vec a=${vec(a)}$`, `$\\vec b=(${b[0]};m;${b[2]})$`], ask: '$m$.', terms, knowledge: [kn[2]], why: 'Biến điều kiện vuông góc thành một phương trình bậc nhất theo $m$.', signs: 'Có "$\\vec a\\perp\\vec b$" và tham số $m$.', work: [`$\\vec a\\cdot\\vec b=${core.par(a[0])}\\cdot${core.par(b[0])}+${core.par(a[1])}\\cdot m+${core.par(a[2])}\\cdot${core.par(b[2])}=${a[1]}m${core.signedTex(a[0] * b[0] + a[2] * b[2])}$.`, `$\\vec a\\cdot\\vec b=0\\iff ${a[1]}m${core.signedTex(a[0] * b[0] + a[2] * b[2])}=0\\iff m=${m}$.`], check: [`Thay lại: $${dot3(a, bb)}=0$ ✓.`], casio: { guide: 'casio-vector', title: 'Vectơ', note: 'Thử tích vô hướng với $m$ tìm được.' }, recap: 'Vuông góc ⇒ tích vô hướng $=0$.', mistakes: ['Quên số hạng không chứa $m$.', 'Sai dấu khi chuyển vế.'] };
      } else if (kind === 'mid') {
        const A = rnd3(rng, -6, 6).map((x) => x * 2);
        const B = rnd3(rng, -6, 6).map((x) => x * 2);
        const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2];
        out.ver = M.every((x, i) => closeTo(A[i] - x, x - B[i], 1e-12)) ? pass('kiểm tra $\\overrightarrow{AM}=\\overrightarrow{MB}$', '') : failv('', '');
        out.stem = `Trong không gian $Oxyz$, cho $A${pt(A)}$ và $B${pt(B)}$. Trung điểm $M$ của đoạn thẳng $AB$ có tọa độ là`;
        Object.assign(out, mcq(rng, [M, A.map((x, i) => x + B[i]), M.map((x) => -x), [M[0], M[1], M[2] + 1], [(A[0] - B[0]) / 2, (A[1] - B[1]) / 2, (A[2] - B[2]) / 2]].map((c, i) => ({ text: `$M${vec(c)}$`, correct: i === 0 }))));
        out.finalMd = `$M${vec(M)}$`;
        out.parts = { restate: 'Trung điểm nằm đúng giữa hai đầu mút; mỗi tọa độ là trung bình cộng.', given: [`$A${pt(A)}$`, `$B${pt(B)}$`], ask: 'tọa độ $M$.', terms, knowledge: [kn[3]], why: 'Công thức trung điểm.', signs: 'Hỏi trung điểm của đoạn thẳng.', work: [`$x_M=\\dfrac{${A[0]}+${core.par(B[0])}}{2}=${M[0]}$; $y_M=\\dfrac{${A[1]}+${core.par(B[1])}}{2}=${M[1]}$; $z_M=\\dfrac{${A[2]}+${core.par(B[2])}}{2}=${M[2]}$.`], check: ['Khoảng cách $AM=MB$.'], casio: { note: 'Chỉ gồm cộng và chia 2.' }, recap: 'Trung điểm = trung bình cộng tọa độ.', mistakes: ['Quên chia 2.', 'Lấy hiệu thay vì tổng.'] };
      } else {
        const x = [rng.int(-4, 4), rng.int(-4, 4), rng.int(-4, 4)];
        const A = x.map((v) => v * 3 + rng.int(0, 0));
        const G = rnd3(rng, -3, 3);
        const A1 = rnd3(rng, -5, 5);
        const B1 = rnd3(rng, -5, 5);
        const C1 = [3 * G[0] - A1[0] - B1[0], 3 * G[1] - A1[1] - B1[1], 3 * G[2] - A1[2] - B1[2]];
        out.ver = closeTo((A1[0] + B1[0] + C1[0]) / 3, G[0], 1e-12) && closeTo((A1[1] + B1[1] + C1[1]) / 3, G[1], 1e-12) && closeTo((A1[2] + B1[2] + C1[2]) / 3, G[2], 1e-12) ? pass('kiểm tra trọng tâm = trung bình cộng ba đỉnh', '') : failv('', '');
        out.stem = `Trong không gian $Oxyz$, cho tam giác $ABC$ có $A${pt(A1)}$, $B${pt(B1)}$ và trọng tâm $G${pt(G)}$. Tọa độ điểm $C$ là`;
        Object.assign(out, mcq(rng, [C1, [G[0] * 3, G[1] * 3, G[2] * 3], [3 * G[0] + A1[0] + B1[0], 3 * G[1] + A1[1] + B1[1], 3 * G[2] + A1[2] + B1[2]], C1.map((v) => -v), [C1[0] + 1, C1[1], C1[2]]].map((c, i) => ({ text: `$C${vec(c)}$`, correct: i === 0 }))));
        out.finalMd = `$C${vec(C1)}$`;
        out.parts = { restate: 'Biết trọng tâm và hai đỉnh, tìm đỉnh còn lại bằng công thức trọng tâm.', given: [`$A${pt(A1)}$, $B${pt(B1)}$`, `$G${pt(G)}$`], ask: 'tọa độ $C$.', terms, knowledge: [kn[3]], why: 'Từ $x_G=\\dfrac{x_A+x_B+x_C}{3}$ suy ra $x_C=3x_G-x_A-x_B$.', signs: 'Cho trọng tâm của tam giác.', work: [`$x_C=3x_G-x_A-x_B=3\\cdot${core.par(G[0])}-${core.par(A1[0])}-${core.par(B1[0])}=${C1[0]}$.`, `$y_C=3\\cdot${core.par(G[1])}-${core.par(A1[1])}-${core.par(B1[1])}=${C1[1]}$.`, `$z_C=3\\cdot${core.par(G[2])}-${core.par(A1[2])}-${core.par(B1[2])}=${C1[2]}$.`], check: ['Tính lại trọng tâm của $A,B,C$ có ra $G$ không.'], casio: { note: 'Chỉ gồm phép nhân, cộng, trừ.' }, recap: '$C=3G-A-B$.', mistakes: ['Quên nhân 3.', 'Sai dấu khi trừ số âm.'] };
      }
      out.hints = ['Nhớ công thức tương ứng với từng dạng.', 'Tính từng tọa độ riêng.'];
      return out;
    }
    // L4: hình bình hành
    const A = rnd3(rng, -4, 4);
    const B = rnd3(rng, -4, 4);
    const C = rnd3(rng, -4, 4);
    const cr = cross3(sub3(B, A), sub3(C, A));
    if (cr.every((x) => x === 0)) retry();
    const D = [A[0] + C[0] - B[0], A[1] + C[1] - B[1], A[2] + C[2] - B[2]];
    const ABv = sub3(B, A);
    const DCv = sub3(C, D);
    out.ver = ABv.every((x, i) => x === DCv[i]) ? pass('kiểm tra $\\overrightarrow{AB}=\\overrightarrow{DC}$ và $A,B,C$ không thẳng hàng (tích có hướng $\\ne\\vec0$)', '') : failv('', '');
    out.stem = `Trong không gian $Oxyz$, cho ba điểm $A${pt(A)}$, $B${pt(B)}$, $C${pt(C)}$. Điểm $D(x_D;\\ y_D;\\ z_D)$ sao cho $ABCD$ là hình bình hành. Tính $x_D+y_D+z_D$.`;
    const sum = D[0] + D[1] + D[2];
    if (type === 'short') Object.assign(out, short(sum));
    else {
      out.stem = `Trong không gian $Oxyz$, cho ba điểm $A${pt(A)}$, $B${pt(B)}$, $C${pt(C)}$. Tọa độ điểm $D$ để $ABCD$ là hình bình hành là`;
      Object.assign(out, mcq(rng, [D, [A[0] + B[0] - C[0], A[1] + B[1] - C[1], A[2] + B[2] - C[2]], [B[0] + C[0] - A[0], B[1] + C[1] - A[1], B[2] + C[2] - A[2]], D.map((x) => -x), [D[0], D[1], D[2] + 1]].map((c, i) => ({ text: `$D${vec(c)}$`, correct: i === 0 }))));
    }
    out.finalMd = type === 'short' ? `$${sum}$` : `$D${vec(D)}$`;
    out.parts = { restate: '$ABCD$ là hình bình hành khi $\\overrightarrow{AB}=\\overrightarrow{DC}$.', given: [`$A${pt(A)}$, $B${pt(B)}$, $C${pt(C)}$`], ask: type === 'short' ? '$x_D+y_D+z_D$.' : 'tọa độ $D$.', terms, knowledge: [kn[0]], why: 'Biến điều kiện hình học thành ba phương trình.', signs: 'Có "hình bình hành $ABCD$" và biết ba đỉnh.', work: [`$\\overrightarrow{AB}=${vec(ABv)}$ và $\\overrightarrow{DC}=(${C[0]}-x_D;\\ ${C[1]}-y_D;\\ ${C[2]}-z_D)$.`, `Từ $\\overrightarrow{AB}=\\overrightarrow{DC}$: $x_D=${D[0]}$, $y_D=${D[1]}$, $z_D=${D[2]}$ (tức $D=A+C-B$).`, type === 'short' ? `$x_D+y_D+z_D=${sum}$.` : `Vậy $D${vec(D)}$.`], check: ['Trung điểm $AC$ trùng trung điểm $BD$.'], casio: { note: 'Chỉ gồm cộng và trừ số nguyên.' }, recap: '$ABCD$ hình bình hành ⇒ $D=A+C-B$.', mistakes: ['Nhầm thứ tự đỉnh (D đối diện B).'] };
    out.hints = ['Dùng $\\overrightarrow{AB}=\\overrightarrow{DC}$.'];
    return out;
  },
};

// ---------- 2. Mặt phẳng và đường thẳng ----------
const oxyzPlane = {
  key: 'g12.oxyz_plane',
  grade: 12,
  lesson: 'g12-phuong-trinh-mat-phang-duong-thang',
  problemType: 'mat-phang-duong-thang',
  title: 'Phương trình mặt phẳng và đường thẳng trong không gian',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    const common = { terms: ['**Vectơ pháp tuyến** $\\vec n$ của mặt phẳng là vectơ vuông góc với mặt phẳng.', '**Vectơ chỉ phương** $\\vec u$ của đường thẳng là vectơ cùng phương với đường thẳng.'], casio: { guide: 'casio-vector', title: 'Vectơ', note: 'Dùng chế độ vectơ để kiểm tra tích có hướng hoặc tích vô hướng.' } };
    if (level === 1) {
      const A = rnd3(rng, -4, 4);
      const n = [rng.nonzero(-3, 3), rng.nonzero(-3, 3), rng.nonzero(-3, 3)];
      const D = -dot3(n, A);
      const eq = planeTex(n[0], n[1], n[2], D);
      out.ver = dot3(n, A) + D === 0 ? pass('thay tọa độ điểm $A$ vào phương trình', 'thỏa $0=0$.') : failv('', '');
      out.stem = `Trong không gian $Oxyz$, mặt phẳng đi qua điểm $A${pt(A)}$ và nhận $\\vec n=${vec(n)}$ làm vectơ pháp tuyến có phương trình là`;
      const cands = [[n[0], n[1], n[2], D], [n[0], n[1], n[2], -D], [n[0], n[1], n[2], dot3(n, A)], [n[0], n[1], n[2], D + 1], [n[0], n[1], -n[2], D]].filter((c, i, a) => a.findIndex((d) => d.join() === c.join()) === i);
      if (cands.length < 4) retry();
      Object.assign(out, mcq(rng, cands.map((c, i) => ({ text: `$${planeTex(...c)}$`, correct: i === 0 }))));
      if (type === 'short') {
        out.stem = `Mặt phẳng đi qua $A${pt(A)}$ và có vectơ pháp tuyến $\\vec n=${vec(n)}$ có phương trình dạng $${n[0]}x${n[1] < 0 ? '-' : '+'}${Math.abs(n[1])}y${n[2] < 0 ? '-' : '+'}${Math.abs(n[2])}z+d=0$. Tìm $d$.`;
        delete out.options;
        delete out.correct;
        Object.assign(out, short(D));
        out.finalMd = `$d=${D}$`;
      } else out.finalMd = `$${eq}$`;
      out.parts = { restate: 'Mặt phẳng được xác định khi biết một điểm nó đi qua và một vectơ pháp tuyến.', given: [`$A${pt(A)}$`, `$\\vec n=${vec(n)}$`], ask: 'phương trình mặt phẳng.', ...common, knowledge: [{ name: 'Phương trình mặt phẳng', formula: 'a(x-x_0)+b(y-y_0)+c(z-z_0)=0', meaning: '$(a;b;c)$ là vectơ pháp tuyến, $(x_0;y_0;z_0)$ là điểm thuộc mặt phẳng' }], why: 'Điểm $M(x;y;z)$ thuộc mặt phẳng khi $\\overrightarrow{AM}\\perp\\vec n$.', signs: 'Cho điểm và vectơ pháp tuyến.', work: [`$${n[0]}(x-${core.par(A[0])})+${core.par(n[1])}(y-${core.par(A[1])})+${core.par(n[2])}(z-${core.par(A[2])})=0$.`, `Khai triển: $${n[0]}x${n[1] < 0 ? '' : '+'}${n[1]}y${n[2] < 0 ? '' : '+'}${n[2]}z${core.signedTex(D)}=0$.`], check: [`Thay $A$ vào: $${dot3(n, A)}${core.signedTex(D)}=0$ ✓.`], recap: 'Viết $a(x-x_0)+b(y-y_0)+c(z-z_0)=0$ rồi khai triển.', mistakes: ['Sai dấu khi khai triển.', 'Nhầm vectơ pháp tuyến với vectơ chỉ phương.'] };
      out.hints = ['Dùng $a(x-x_0)+b(y-y_0)+c(z-z_0)=0$.'];
      return out;
    }
    if (level === 2) {
      const t = rng.pick(TRIP3.filter((r) => r.length === 4));
      const n = [t[0] * rng.sign(), t[1] * rng.sign(), t[2] * rng.sign()];
      const den = t[3];
      const M = rnd3(rng, -4, 4);
      let d0;
      do d0 = rng.int(-9, 9);
      while (false);
      const val = n[0] * M[0] + n[1] * M[1] + n[2] * M[2] + d0;
      if (val === 0) retry();
      const dist = new Frac(Math.abs(val), den);
      // kiểm chứng: khoảng cách bằng cách chiếu điểm lên mặt phẳng
      const k = -val / (den * den);
      const H = [M[0] + k * n[0], M[1] + k * n[1], M[2] + k * n[2]];
      const onPlane = Math.abs(n[0] * H[0] + n[1] * H[1] + n[2] * H[2] + d0) < 1e-9;
      const dd = len3([H[0] - M[0], H[1] - M[1], H[2] - M[2]]);
      out.ver = onPlane && closeTo(dd, dist.num(), 1e-9) ? pass('tìm hình chiếu vuông góc $H$ của $M$ lên mặt phẳng rồi tính $MH$', `$MH\\approx${Number(dd.toFixed(6))}$.`) : failv('hình chiếu', '');
      const eq = planeTex(n[0], n[1], n[2], d0);
      out.stem = `Trong không gian $Oxyz$, khoảng cách từ điểm $M${pt(M)}$ đến mặt phẳng $(P):\\ ${eq}$ bằng`;
      if (type === 'short') {
        if (!isFinite10(dist)) retry();
        Object.assign(out, short(dist.num()));
      } else Object.assign(out, mcq(rng, [dist, dist.mul(den), dist.add(1), dist.div(2), new Frac(Math.abs(val), 1)].map((v, i) => ({ text: `$${v.tex()}$`, value: v.num(), correct: i === 0 })), { sort: true }));
      out.finalMd = `$${dist.tex()}$`;
      out.parts = { restate: 'Khoảng cách từ điểm đến mặt phẳng là độ dài đoạn vuông góc hạ từ điểm đó xuống mặt phẳng.', given: [`$M${pt(M)}$`, `$(P):\\ ${eq}$ với $a=${n[0]},b=${n[1]},c=${n[2]},d=${d0}$`], ask: '$d(M,(P))$.', ...common, knowledge: [{ name: 'Khoảng cách điểm – mặt phẳng', formula: 'd(M,(P))=\\dfrac{|ax_0+by_0+cz_0+d|}{\\sqrt{a^2+b^2+c^2}}', meaning: '$M(x_0;y_0;z_0)$; $(a;b;c)$ là vectơ pháp tuyến' }], why: 'Công thức cho trực tiếp khoảng cách mà không cần dựng hình chiếu.', signs: 'Hỏi khoảng cách từ một điểm đến mặt phẳng.', work: [`Tử số: $|${n[0]}\\cdot${core.par(M[0])}+${core.par(n[1])}\\cdot${core.par(M[1])}+${core.par(n[2])}\\cdot${core.par(M[2])}+${core.par(d0)}|=|${val}|=${Math.abs(val)}$.`, `Mẫu số: $\\sqrt{${n[0] ** 2}+${n[1] ** 2}+${n[2] ** 2}}=\\sqrt{${den * den}}=${den}$.`, `$d(M,(P))=\\dfrac{${Math.abs(val)}}{${den}}=${dist.tex()}$.`], check: ['Khoảng cách luôn không âm.'], recap: 'Thay tọa độ vào vế trái, lấy giá trị tuyệt đối, chia cho độ dài vectơ pháp tuyến.', mistakes: ['Quên giá trị tuyệt đối.', 'Quên chia cho căn.'] };
      out.hints = ['Dùng công thức khoảng cách.', 'Tính mẫu $\\sqrt{a^2+b^2+c^2}$.'];
      return out;
    }
    if (level === 3) {
      const A = rnd3(rng, -3, 3);
      const B = rnd3(rng, -3, 3);
      const C = rnd3(rng, -3, 3);
      const AB = sub3(B, A);
      const AC = sub3(C, A);
      let n = cross3(AB, AC);
      if (n.every((x) => x === 0)) retry();
      const g = n.reduce((a, b) => core.gcd(a, b), 0);
      const nn = n.map((x) => x / g);
      if (nn.some((x) => Math.abs(x) > 12)) retry();
      const ok = dot3(nn, AB) === 0 && dot3(nn, AC) === 0;
      out.ver = ok ? pass('kiểm tra $\\vec n\\cdot\\overrightarrow{AB}=0$ và $\\vec n\\cdot\\overrightarrow{AC}=0$', '') : failv('', '');
      out.stem = `Trong không gian $Oxyz$, cho ba điểm $A${pt(A)}$, $B${pt(B)}$, $C${pt(C)}$. Một vectơ pháp tuyến của mặt phẳng $(ABC)$ là`;
      const cands = [nn, nn.map((x) => -x), [nn[0], nn[1], -nn[2]], [nn[1], nn[0], nn[2]], [nn[0] + 1, nn[1], nn[2]]];
      // vì $\vec n$ và $-\vec n$ đều là vectơ pháp tuyến đúng nên loại -nn khỏi nhiễu và chỉ giữ nhiễu thật sự sai
      const wrong = cands.slice(2).filter((c) => !(dot3(c, AB) === 0 && dot3(c, AC) === 0));
      if (wrong.length < 3) retry();
      const items = [nn, ...wrong.slice(0, 3)].map((c, i) => ({ text: `$\\vec n=${vec(c)}$`, correct: i === 0 }));
      Object.assign(out, mcq(rng, items));
      if (type === 'short') {
        delete out.options;
        delete out.correct;
        out.stem = `Trong không gian $Oxyz$, cho ba điểm $A${pt(A)}$, $B${pt(B)}$, $C${pt(C)}$. Mặt phẳng $(ABC)$ có một vectơ pháp tuyến $\\vec n=${vec(nn.map((x, i) => (i === 0 ? 'a' : i === 1 ? 'b' : 'c')))}$ với $a,b,c$ là các số nguyên nguyên tố cùng nhau và $a>0$ (nếu $a=0$ thì $b>0$...). Tính $a+b+c$.`;
        const s = nn[0] > 0 || (nn[0] === 0 && (nn[1] > 0 || (nn[1] === 0 && nn[2] > 0))) ? nn : nn.map((x) => -x);
        if (s[0] === 0) retry();
        out.stem = `Trong không gian $Oxyz$, cho ba điểm $A${pt(A)}$, $B${pt(B)}$, $C${pt(C)}$. Mặt phẳng $(ABC)$ có một vectơ pháp tuyến $\\vec n=(a;\\ b;\\ c)$ với $a,b,c$ là các số nguyên có ước chung lớn nhất bằng 1 và $a>0$. Tính $a+b+c$.`;
        Object.assign(out, short(s[0] + s[1] + s[2]));
        out.finalMd = `$${s[0] + s[1] + s[2]}$`;
      } else out.finalMd = `$\\vec n=${vec(nn)}$`;
      out.parts = { restate: 'Mặt phẳng đi qua ba điểm không thẳng hàng; vectơ pháp tuyến vuông góc với hai vectơ $\\overrightarrow{AB}$, $\\overrightarrow{AC}$.', given: [`$A${pt(A)}$, $B${pt(B)}$, $C${pt(C)}$`], ask: 'một vectơ pháp tuyến của $(ABC)$.', ...common, knowledge: [{ name: 'Tích có hướng', formula: '[\\vec u,\\vec v]=(u_2v_3-u_3v_2;\\ u_3v_1-u_1v_3;\\ u_1v_2-u_2v_1)', meaning: 'vuông góc với cả $\\vec u$ và $\\vec v$' }], why: 'Tích có hướng của hai vectơ không cùng phương trong mặt phẳng cho ngay vectơ pháp tuyến.', signs: 'Đề hỏi vectơ pháp tuyến / phương trình mặt phẳng qua 3 điểm.', work: [`$\\overrightarrow{AB}=${vec(AB)}$, $\\overrightarrow{AC}=${vec(AC)}$.`, `$[\\overrightarrow{AB},\\overrightarrow{AC}]=(${AB[1]}\\cdot${core.par(AC[2])}-${core.par(AB[2])}\\cdot${core.par(AC[1])};\\ ${AB[2]}\\cdot${core.par(AC[0])}-${core.par(AB[0])}\\cdot${core.par(AC[2])};\\ ${AB[0]}\\cdot${core.par(AC[1])}-${core.par(AB[1])}\\cdot${core.par(AC[0])})=${vec(n)}$.`, g > 1 ? `Rút gọn bằng cách chia cho ${g}: $\\vec n=${vec(nn)}$ (mọi vectơ cùng phương đều là vectơ pháp tuyến).` : `$\\vec n=${vec(nn)}$.`], check: [`$\\vec n\\cdot\\overrightarrow{AB}=${dot3(nn, AB)}$, $\\vec n\\cdot\\overrightarrow{AC}=${dot3(nn, AC)}$ ✓.`], recap: '$\\vec n=[\\overrightarrow{AB},\\overrightarrow{AC}]$.', mistakes: ['Nhầm thứ tự khi tính tích có hướng (đổi dấu).', 'Tính nhầm một thành phần.'] };
      out.hints = ['Tính $\\overrightarrow{AB},\\overrightarrow{AC}$.', 'Lấy tích có hướng.'];
      return out;
    }
    // L4: giao điểm đường thẳng - mặt phẳng
    const A = rnd3(rng, -4, 4);
    const u = [rng.nonzero(-3, 3), rng.int(-3, 3), rng.nonzero(-3, 3)];
    const t0 = rng.nonzero(-3, 3);
    const H = [A[0] + t0 * u[0], A[1] + t0 * u[1], A[2] + t0 * u[2]];
    const n = [rng.nonzero(-3, 3), rng.nonzero(-3, 3), rng.nonzero(-3, 3)];
    if (dot3(n, u) === 0) retry();
    const d0 = -dot3(n, H);
    const eqP = planeTex(n[0], n[1], n[2], d0);
    const par = (a, b) => (b === 0 ? `${a}` : `${a}${b < 0 ? '-' : '+'}${Math.abs(b) === 1 ? '' : Math.abs(b)}t`);
    // kiểm chứng: H thuộc d (t0) và (P); và nghiệm t duy nhất
    const tt = -(dot3(n, A) + d0) / dot3(n, u);
    out.ver = closeTo(tt, t0, 1e-12) && Math.abs(dot3(n, H) + d0) === 0 ? pass('thay $H$ vào phương trình mặt phẳng và tìm lại tham số $t$ từ phương trình bậc nhất', `$t=${t0}$.`) : failv('', '');
    out.stem = `Trong không gian $Oxyz$, cho đường thẳng $d:\\ \\begin{cases}x=${par(A[0], u[0])}\\\\ y=${par(A[1], u[1])}\\\\ z=${par(A[2], u[2])}\\end{cases}$ và mặt phẳng $(P):\\ ${eqP}$. Gọi $M(x_M;\\ y_M;\\ z_M)$ là giao điểm của $d$ và $(P)$. Tính $x_M+y_M+z_M$.`;
    const sum = H[0] + H[1] + H[2];
    if (type === 'short') Object.assign(out, short(sum));
    else {
      out.stem = out.stem.replace('Tính $x_M+y_M+z_M$.', 'Tọa độ điểm $M$ là');
      Object.assign(out, mcq(rng, [H, A, [H[0] + 1, H[1], H[2]], [-H[0], -H[1], -H[2]], [H[0], H[1], H[2] - 1]].map((c, i) => ({ text: `$M${vec(c)}$`, correct: i === 0 }))));
    }
    out.finalMd = type === 'short' ? `$${sum}$` : `$M${vec(H)}$`;
    out.parts = { restate: 'Giao điểm vừa nằm trên đường thẳng vừa nằm trong mặt phẳng: thay tọa độ tham số vào phương trình mặt phẳng để tìm $t$.', given: [`$d$ qua $A${pt(A)}$ với vectơ chỉ phương $\\vec u=${vec(u)}$`, `$(P):\\ ${eqP}$`], ask: type === 'short' ? '$x_M+y_M+z_M$.' : 'tọa độ giao điểm $M$.', ...common, knowledge: [{ name: 'Giao điểm đường thẳng – mặt phẳng', formula: 'M\\in d\\Rightarrow M(x(t);y(t);z(t))\\ \\text{thay vào}\\ (P)\\Rightarrow t', meaning: '$t$ là tham số của đường thẳng' }], why: 'Giải phương trình một ẩn $t$ thay cho hệ ba ẩn.', signs: 'Đường thẳng cho dạng tham số và một mặt phẳng.', work: [`Thay vào $(P)$: $${n[0]}(${par(A[0], u[0])})${core.signedTex(0).slice(0, 0)}${n[1] < 0 ? '' : '+'}${n[1]}(${par(A[1], u[1])})${n[2] < 0 ? '' : '+'}${n[2]}(${par(A[2], u[2])})${core.signedTex(d0)}=0$.`, `Gom lại: $${dot3(n, u)}t${core.signedTex(dot3(n, A) + d0)}=0\\Rightarrow t=${t0}$.`, `Thay $t=${t0}$ vào $d$: $M${vec(H)}$.`, ...(type === 'short' ? [`$x_M+y_M+z_M=${sum}$.`] : [])], check: [`Thay $M$ vào $(P)$: $${dot3(n, H)}${core.signedTex(d0)}=0$ ✓.`], recap: 'Thay tham số vào phương trình mặt phẳng → tìm $t$ → suy ra tọa độ.', mistakes: ['Sai dấu khi gom hệ số của $t$.', 'Quên thay $t$ ngược lại để tìm tọa độ.'] };
    out.hints = ['Thay $x,y,z$ theo $t$ vào phương trình mặt phẳng.'];
    return out;
  },
};

// ---------- 3. Xác suất có điều kiện ----------
const condProb = {
  key: 'g12.cond_prob',
  grade: 12,
  lesson: 'g12-xac-suat-co-dieu-kien',
  problemType: 'xac-suat-co-dieu-kien',
  title: 'Xác suất có điều kiện',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    const kn = [
      { name: 'Xác suất có điều kiện', formula: 'P(A\\mid B)=\\dfrac{P(AB)}{P(B)}\\ \\ (P(B)>0)', meaning: 'xác suất của $A$ khi biết $B$ đã xảy ra' },
      { name: 'Công thức xác suất toàn phần', formula: 'P(B)=P(A)P(B\\mid A)+P(\\bar A)P(B\\mid\\bar A)', meaning: 'chia theo hai trường hợp $A$ và $\\bar A$' },
      { name: 'Công thức Bayes', formula: 'P(A\\mid B)=\\dfrac{P(A)P(B\\mid A)}{P(B)}', meaning: 'đảo điều kiện' },
    ];
    const common = { terms: ['$P(A\\mid B)$: xác suất của $A$ với điều kiện $B$ đã xảy ra.', '$\\bar A$: biến cố đối của $A$.'], knowledge: kn, casio: { guide: 'casio-eval', title: 'Tính giá trị biểu thức', note: 'Dùng máy tính phân số để cộng/nhân các xác suất thành phần.' }, mistakes: ['Nhầm $P(A\\mid B)$ với $P(B\\mid A)$.', 'Chia cho tổng cả bảng thay vì chia cho số phần tử của $B$.', 'Quên cộng đủ các nhánh khi dùng xác suất toàn phần.'] };
    if (level <= 2) {
      // bảng 2x2: nam/nữ × thích/không thích
      const a = rng.int(10, 40);
      const b = rng.int(10, 40);
      const c = rng.int(10, 40);
      const d = rng.int(10, 40);
      const N = a + b + c + d;
      const rows = rng.pick([['nam', 'nữ'], ['học sinh khối 11', 'học sinh khối 12']]);
      const cols = rng.pick([['đạt', 'không đạt'], ['thích bóng đá', 'không thích bóng đá']]);
      const asks = level === 1 ? ['AgivenB'] : ['AgivenB', 'BgivenA'];
      const ask = rng.pick(asks);
      // phần tử: hàng 1 = rows[0] (a: cột 1, b: cột 2), hàng 2 = rows[1] (c: cột1, d: cột2)
      let nume, den, desc;
      if (ask === 'AgivenB') {
        // P(rows[0] | cols[0]) = a/(a+c)
        nume = a;
        den = a + c;
        desc = `Chọn ngẫu nhiên một em trong nhóm ${cols[0]}. Xác suất em đó là ${rows[0]} là`;
      } else {
        // P(cols[0] | rows[1]) = c/(c+d)
        nume = c;
        den = c + d;
        desc = `Chọn ngẫu nhiên một ${rows[1]}. Xác suất để em đó ${cols[0]} là`;
      }
      // kiểm chứng bằng đếm vét cạn trên tập hợp bản ghi
      const people = [];
      for (let i = 0; i < a; i++) people.push([0, 0]);
      for (let i = 0; i < b; i++) people.push([0, 1]);
      for (let i = 0; i < c; i++) people.push([1, 0]);
      for (let i = 0; i < d; i++) people.push([1, 1]);
      let cnt = 0;
      let tot = 0;
      for (const [r, cc] of people) {
        if (ask === 'AgivenB') {
          if (cc === 0) {
            tot++;
            if (r === 0) cnt++;
          }
        } else if (r === 1) {
          tot++;
          if (cc === 0) cnt++;
        }
      }
      out.ver = cnt === nume && tot === den ? pass('đếm vét cạn trên danh sách ' + N + ' bản ghi', `${nume}/${den}.`) : failv('', '');
      const P = new Frac(nume, den);
      out.stem = `Khảo sát ${N} em học sinh ta được bảng sau:\n\n| | ${cols[0]} | ${cols[1]} |\n|---|---|---|\n| ${rows[0]} | ${a} | ${b} |\n| ${rows[1]} | ${c} | ${d} |\n\n${desc}`;
      if (type === 'short') {
        if (!isFinite10(P)) {
          out.stem = out.stem.replace(/(xác suất .*|Xác suất .*) là$/, '') + ' (viết dưới dạng phân số tối giản $\\dfrac{p}{q}$; đáp án nhập $p+q$).';
          Object.assign(out, short(P.n + P.d));
          out.finalMd = `$${P.tex()}$, $p+q=${P.n + P.d}$`;
        } else {
          out.stem += ' (viết dưới dạng số thập phân)';
          Object.assign(out, short(P.num()));
          out.finalMd = `$${P.tex()}=${decTex(P.num())}$`;
        }
      } else {
        const wr = [new Frac(nume, N), new Frac(den - nume, den), new Frac(nume, den + 1), ask === 'AgivenB' ? new Frac(a, a + b) : new Frac(c, a + c), new Frac(den, N)].filter((f) => !f.eq(P));
        Object.assign(out, mcq(rng, [P, ...wr].map((f, i) => ({ text: `$${f.tex()}$`, value: f.num(), correct: i === 0 })), { sort: true }));
        out.finalMd = `$${P.tex()}$`;
      }
      out.parts = { restate: 'Điều kiện thu hẹp "không gian mẫu": chỉ xét những em thuộc nhóm đã cho.', given: [`Bảng $2\\times2$ với tổng $${N}$ em`], ask: 'xác suất có điều kiện.', ...common, why: 'Khi biết điều kiện, ta chỉ đếm trong nhóm thỏa điều kiện: số em thuận lợi chia cho số em trong nhóm đó.', signs: 'Cụm "biết rằng", "trong nhóm", "chọn ngẫu nhiên một em ... trong số ...".', work: [ask === 'AgivenB' ? `Nhóm ${cols[0]} có $${a}+${c}=${den}$ em.` : `Nhóm ${rows[1]} có $${c}+${d}=${den}$ em.`, `Trong nhóm đó, số em thỏa yêu cầu là $${nume}$.`, `Xác suất $=\\dfrac{${nume}}{${den}}=${P.tex()}$.`], check: ['Xác suất nằm trong $[0;1]$ và mẫu số là kích thước nhóm điều kiện, không phải $' + N + '$.'], recap: 'Xác suất có điều kiện = số thuận lợi trong nhóm ÷ số phần tử của nhóm.' };
      out.hints = ['Xác định nhóm điều kiện.', 'Đếm số thuận lợi trong nhóm đó.'];
      return out;
    }
    // L3-L4: xác suất toàn phần / Bayes (dùng quần thể 100 đơn vị)
    const x = rng.int(2, 8) * 10; // %A
    const pa = x / 100;
    const q1 = rng.int(2, 9) / 10; // P(B|A)
    const q2 = rng.int(1, 9) / 10; // P(B|not A)
    if (Math.abs(q1 - q2) < 1e-9) retry();
    const A_ = ['máy A', 'dây chuyền 1', 'phân xưởng I'][rng.int(0, 2)];
    const idx = ['máy A', 'dây chuyền 1', 'phân xưởng I'].indexOf(A_);
    const other = ['máy B', 'dây chuyền 2', 'phân xưởng II'][idx];
    // dùng quần thể 10000 sản phẩm để đếm
    const total = 10000;
    const nA = Math.round(pa * total);
    const nAB = Math.round(nA * q1);
    const nNB = Math.round((total - nA) * q2);
    const nB = nAB + nNB;
    const pB = new Frac(nB, total);
    const bayes = new Frac(nAB, nB);
    out.ver = pass('đếm trên quần thể $10\\,000$ sản phẩm: ghép các nhánh và so sánh với công thức', `$P(B)=${pB.tex()}$, $P(A\\mid B)=${bayes.tex()}$.`);
    const label = (v) => decTex(v);
    const askKind = level === 3 ? 'total' : 'bayes';
    const P = askKind === 'total' ? pB : bayes;
    out.stem = `Một nhà máy có hai nguồn sản xuất: ${A_} sản xuất ${x}% tổng số sản phẩm, ${other} sản xuất phần còn lại. Tỉ lệ sản phẩm lỗi của ${A_} là $${label(q1 * 100)}\\%$ và của ${other} là $${label(q2 * 100)}\\%$. ${askKind === 'total' ? 'Chọn ngẫu nhiên một sản phẩm. Xác suất để sản phẩm đó bị lỗi là' : 'Chọn ngẫu nhiên một sản phẩm thì thấy bị lỗi. Xác suất để sản phẩm đó do ' + A_ + ' sản xuất là'}`;
    if (type === 'short') {
      if (isFinite10(P)) {
        out.stem += ' (viết dưới dạng số thập phân)';
        Object.assign(out, short(P.num()));
        out.finalMd = `$${P.tex()}=${decTex(P.num())}$`;
      } else {
        out.stem += ' (làm tròn đến hàng phần trăm)';
        const r = roundSafe(P.num(), 2);
        if (r === null) retry();
        Object.assign(out, short(r, { digits: 2 }));
        out.finalMd = `$${P.tex()}\\approx${decTex(r, 2)}$`;
      }
    } else {
      const wr = askKind === 'total' ? [new Frac(Math.round(pa * 100) * 1, 100), new Frac(Math.round(q1 * 10) + Math.round(q2 * 10), 20), new Frac(nAB, total), new Frac(nNB, total)] : [new Frac(nA, total), new Frac(nAB, total), new Frac(nNB, nB), new Frac(nA * 2 > total ? nA - 1 : nA + 1, total)];
      const items = [P, ...wr.filter((f) => !f.eq(P))].slice(0, 4).map((f, i) => ({ text: `$${f.tex()}$`, value: f.num(), correct: i === 0 }));
      Object.assign(out, mcq(rng, items, { sort: true }));
      out.finalMd = `$${P.tex()}$`;
    }
    out.parts = {
      restate: askKind === 'total' ? 'Sản phẩm lỗi có thể đến từ hai nguồn; cộng xác suất theo từng nguồn.' : 'Biết sản phẩm lỗi, cần tìm xác suất nó đến từ ' + A_ + ' (đảo điều kiện — công thức Bayes).',
      given: [`$P(A)=${decTex(pa)}$ ($A$: do ${A_} sản xuất), $P(\\bar A)=${decTex(1 - pa)}$`, `$P(B\\mid A)=${decTex(q1)}$, $P(B\\mid\\bar A)=${decTex(q2)}$ ($B$: sản phẩm lỗi)`],
      ask: askKind === 'total' ? '$P(B)$.' : '$P(A\\mid B)$.',
      ...common,
      why: askKind === 'total' ? 'Biến cố $B$ gồm hai trường hợp loại trừ nhau: ($A$ và $B$) hoặc ($\\bar A$ và $B$).' : 'Muốn tính $P(A\\mid B)$ cần $P(AB)$ và $P(B)$.',
      signs: askKind === 'total' ? 'Có hai (hoặc nhiều) nguồn và hỏi tỉ lệ chung.' : 'Biết kết quả cuối (lỗi) và hỏi nguồn gốc.',
      work: [`$P(B)=P(A)P(B\\mid A)+P(\\bar A)P(B\\mid\\bar A)=${decTex(pa)}\\cdot${decTex(q1)}+${decTex(1 - pa)}\\cdot${decTex(q2)}=${pB.tex()}=${decTex(pB.num())}$.`, ...(askKind === 'bayes' ? [`$P(A\\mid B)=\\dfrac{P(A)P(B\\mid A)}{P(B)}=\\dfrac{${decTex(pa)}\\cdot${decTex(q1)}}{${decTex(pB.num())}}=${bayes.tex()}\\approx${decTex(bayes.num(), 4)}$.`] : [])],
      check: ['Xác suất nằm trong $[0;1]$; có thể kiểm tra bằng cách tưởng tượng có $10\\,000$ sản phẩm rồi đếm.'],
      recap: askKind === 'total' ? 'Xác suất toàn phần: cộng các nhánh.' : 'Bayes: nhánh thuận lợi ÷ tổng các nhánh.',
    };
    out.hints = ['Vẽ sơ đồ cây.', 'Cộng các nhánh dẫn tới biến cố cần tìm.'];
    return out;
  },
};

// ---------- 4. Thống kê ghép nhóm ----------
const groupedStats = {
  key: 'g12.grouped_stats',
  grade: 12,
  lesson: 'g12-thong-ke-ghep-nhom',
  problemType: 'thong-ke-ghep-nhom',
  title: 'Số đặc trưng của mẫu số liệu ghép nhóm',
  types: ['mcq', 'short'],
  levels: [1, 2, 3, 4],
  gen(rng, type, level) {
    const out = { level };
    const width = rng.pick([2, 5, 10]);
    const start = rng.pick([0, 5, 10, 20]);
    const k = rng.int(4, 5);
    const bounds = Array.from({ length: k + 1 }, (_, i) => start + i * width);
    const freq = Array.from({ length: k }, () => rng.int(2, 12));
    const n = freq.reduce((a, b) => a + b, 0);
    const mids = Array.from({ length: k }, (_, i) => (bounds[i] + bounds[i + 1]) / 2);
    const mean = mids.reduce((a, m, i) => a + m * freq[i], 0) / n;
    const variance = mids.reduce((a, m, i) => a + freq[i] * (m - mean) ** 2, 0) / n;
    const unit = rng.pick(['phút', 'kg', 'điểm', 'cm']);
    const tableMd = (hdr) => `| ${hdr} | ${bounds.slice(0, k).map((b, i) => `$[${b};${bounds[i + 1]})$`).join(' | ')} |\n|---|${bounds.slice(0, k).map(() => '---').join('|')}|\n| Tần số | ${freq.join(' | ')} |`;
    const kn = [
      { name: 'Giá trị đại diện', formula: 'c_i=\\dfrac{a_i+a_{i+1}}{2}', meaning: 'trung điểm của nhóm $[a_i;a_{i+1})$' },
      { name: 'Số trung bình', formula: '\\bar x=\\dfrac{n_1c_1+n_2c_2+\\dots+n_kc_k}{n}', meaning: '$n_i$ là tần số nhóm $i$; $n=\\sum n_i$' },
      { name: 'Phương sai', formula: 's^2=\\dfrac{1}{n}\\sum n_i(c_i-\\bar x)^2=\\dfrac{1}{n}\\sum n_ic_i^2-\\bar x^2', meaning: 'độ lệch chuẩn $s=\\sqrt{s^2}$' },
      { name: 'Tứ phân vị nhóm', formula: 'Q_1=u_m+\\dfrac{\\frac{n}{4}-C}{n_m}(u_{m+1}-u_m)', meaning: '$[u_m;u_{m+1})$ là nhóm chứa $Q_1$; $C$ là tần số tích lũy các nhóm trước; $n_m$ là tần số nhóm đó' },
    ];
    const common = { terms: ['**Mẫu số liệu ghép nhóm**: dữ liệu được gom vào các nhóm $[a;b)$ kèm tần số.', '**Tần số** $n_i$: số giá trị rơi vào nhóm $i$.'], knowledge: kn, casio: { guide: 'casio-stats-1var', title: 'Thống kê một biến', note: 'Nhập giá trị đại diện $c_i$ vào cột X và tần số vào cột FREQ để máy cho $\\bar x$ và $\\sigma$.' }, mistakes: ['Dùng đầu mút thay vì giá trị đại diện (trung điểm).', 'Chia cho số nhóm thay vì tổng tần số.', 'Nhầm phương sai với độ lệch chuẩn.'] };
    const kinds = { 1: 'range', 2: 'mean', 3: 'var', 4: 'q' }[level];
    let value, desc, work, ask;
    if (kinds === 'range') {
      value = bounds[k] - bounds[0];
      ask = 'khoảng biến thiên';
      desc = 'Khoảng biến thiên $R=a_{k+1}-a_1$ (đầu mút lớn nhất trừ đầu mút nhỏ nhất).';
      work = [`Đầu mút nhỏ nhất: $a_1=${bounds[0]}$; đầu mút lớn nhất: $a_{${k + 1}}=${bounds[k]}$.`, `$R=${bounds[k]}-${bounds[0]}=${value}$.`];
      out.ver = pass('tính lại từ danh sách đầu mút các nhóm', '');
    } else if (kinds === 'mean') {
      value = mean;
      ask = 'số trung bình cộng';
      desc = 'Số trung bình của mẫu ghép nhóm tính qua giá trị đại diện.';
      work = [`Giá trị đại diện: ${mids.map((m, i) => `$c_${i + 1}=${decTex(m)}$`).join(', ')}.`, `Tổng tần số $n=${freq.join('+')}=${n}$.`, `$\\bar x=\\dfrac{${mids.map((m, i) => `${freq[i]}\\cdot${decTex(m)}`).join('+')}}{${n}}=\\dfrac{${decTex(mids.reduce((a, m, i) => a + m * freq[i], 0))}}{${n}}\\approx${decTex(mean, 4)}$.`];
      // kiểm chứng: dựng danh sách giá trị đại diện và tính trực tiếp
      const list = [];
      mids.forEach((m, i) => { for (let j = 0; j < freq[i]; j++) list.push(m); });
      const m2 = list.reduce((a, b) => a + b, 0) / list.length;
      out.ver = closeTo(m2, mean, 1e-12) ? pass('dựng danh sách đầy đủ các giá trị đại diện theo tần số rồi tính trung bình', `$\\bar x\\approx${Number(m2.toFixed(4))}$.`) : failv('', '');
    } else if (kinds === 'var') {
      value = variance;
      ask = 'phương sai';
      desc = 'Phương sai đo độ phân tán của mẫu ghép nhóm.';
      work = [`Giá trị đại diện: ${mids.map((m, i) => `$c_${i + 1}=${decTex(m)}$`).join(', ')}; $n=${n}$.`, `$\\bar x=${decTex(mean, 4)}$.`, `$s^2=\\dfrac{1}{${n}}\\sum n_i(c_i-\\bar x)^2=\\dfrac{${mids.map((m, i) => `${freq[i]}(${decTex(m)}-${decTex(mean, 4)})^2`).join('+')}}{${n}}\\approx${decTex(variance, 4)}$.`, `Cách 2: $s^2=\\dfrac{\\sum n_ic_i^2}{n}-\\bar x^2=${decTex(mids.reduce((a, m, i) => a + freq[i] * m * m, 0) / n, 4)}-${decTex(mean * mean, 4)}\\approx${decTex(variance, 4)}$.`];
      const list = [];
      mids.forEach((m, i) => { for (let j = 0; j < freq[i]; j++) list.push(m); });
      const mu = list.reduce((a, b) => a + b, 0) / list.length;
      const v2 = list.reduce((a, b) => a + (b - mu) ** 2, 0) / list.length;
      const v3 = list.reduce((a, b) => a + b * b, 0) / list.length - mu * mu;
      out.ver = closeTo(v2, variance, 1e-9) && closeTo(v3, variance, 1e-9) ? pass('tính bằng hai công thức: trung bình bình phương độ lệch và $\\overline{x^2}-\\bar x^2$ trên danh sách giá trị đại diện', `$s^2\\approx${Number(v2.toFixed(4))}$.`) : failv('', '');
    } else {
      // Q1 hoặc Q3
      const which = rng.pick([1, 3]);
      const target = (which * n) / 4;
      let cum = 0;
      let m = 0;
      for (; m < k; m++) {
        if (cum + freq[m] >= target) break;
        cum += freq[m];
      }
      value = bounds[m] + ((target - cum) / freq[m]) * width;
      ask = `tứ phân vị thứ ${which === 1 ? 'nhất' : 'ba'} $Q_${which}$`;
      desc = `Tứ phân vị thứ ${which === 1 ? 'nhất' : 'ba'} của mẫu ghép nhóm.`;
      work = [`Tổng tần số $n=${n}$ ⇒ $\\dfrac{${which}n}{4}=${decTex(target)}$.`, `Tần số tích lũy: ${freq.map((_, i) => `${freq.slice(0, i + 1).reduce((a, b) => a + b, 0)}`).join(', ')}. Nhóm đầu tiên có tần số tích lũy $\\ge${decTex(target)}$ là $[${bounds[m]};${bounds[m + 1]})$ (nhóm thứ ${m + 1}), với $C=${cum}$, $n_m=${freq[m]}$.`, `$Q_${which}=${bounds[m]}+\\dfrac{${decTex(target)}-${cum}}{${freq[m]}}\\cdot${width}\\approx${decTex(value, 4)}$.`];
      // kiểm chứng: nội suy tuyến tính tần số tích lũy
      let acc = 0;
      let q = null;
      for (let i = 0; i < k; i++) {
        if (acc + freq[i] >= target) {
          q = bounds[i] + ((target - acc) / freq[i]) * (bounds[i + 1] - bounds[i]);
          break;
        }
        acc += freq[i];
      }
      out.ver = closeTo(q, value, 1e-12) ? pass('nội suy tuyến tính trên đa giác tần số tích lũy', `$Q_${which}\\approx${Number(q.toFixed(4))}$.`) : failv('', '');
    }
    if (type === 'short') {
      const r = Number.isInteger(value) ? value : roundSafe(value, 2);
      if (r === null) retry();
      out.stem = `Số liệu về ${unit === 'phút' ? 'thời gian (phút)' : unit === 'kg' ? 'cân nặng (kg)' : unit === 'điểm' ? 'điểm kiểm tra' : 'chiều cao (cm)'} của ${n} đối tượng được cho trong bảng sau:\n\n${tableMd('Nhóm')}\n\nTìm ${ask} của mẫu số liệu ghép nhóm này${Number.isInteger(value) ? '' : ' (làm tròn đến hàng phần trăm)'}.`;
      Object.assign(out, short(r, { digits: 2 }));
      out.finalMd = `$${decTex(r, 2)}$`;
    } else {
      const r = Number.isInteger(value) ? value : Math.round(value * 100) / 100;
      out.stem = `Số liệu về ${unit === 'phút' ? 'thời gian (phút)' : unit === 'kg' ? 'cân nặng (kg)' : unit === 'điểm' ? 'điểm kiểm tra' : 'chiều cao (cm)'} của ${n} đối tượng được cho trong bảng sau:\n\n${tableMd('Nhóm')}\n\n${ask[0].toUpperCase() + ask.slice(1)} của mẫu số liệu ghép nhóm này${Number.isInteger(value) ? '' : ' (làm tròn đến hàng phần trăm)'} là`;
      const wr = [r + width, r - width / 2 > 0 ? r - width / 2 : r + 1, r * 1.1, r + 0.5, kinds === 'var' ? Math.sqrt(variance) : kinds === 'mean' ? mids.reduce((a, m) => a + m, 0) / k : r + 1.25].map((x) => Math.round(x * 100) / 100);
      const items = [{ text: `$${decTex(r, 2)}$`, value: r, correct: true }, ...wr.map((x) => ({ text: `$${decTex(x, 2)}$`, value: x }))];
      Object.assign(out, mcq(rng, items, { sort: true }));
      out.finalMd = `$${decTex(r, 2)}$`;
    }
    out.parts = { restate: `Mẫu ghép nhóm không còn từng giá trị riêng lẻ nên ta dùng giá trị đại diện (trung điểm mỗi nhóm) để tính ${ask}.`, given: [`${k} nhóm, độ rộng mỗi nhóm $${width}$`, `Tần số: ${freq.join(', ')} (tổng $n=${n}$)`], ask: ask + '.', ...common, why: desc, signs: 'Bảng số liệu chia theo nhóm $[a;b)$ kèm tần số.', work, check: ['Kết quả phải nằm trong khoảng từ đầu mút nhỏ nhất đến đầu mút lớn nhất của bảng (trừ phương sai).'], recap: 'Dùng giá trị đại diện và tần số để tính.' };
    out.hints = ['Tìm giá trị đại diện của từng nhóm.', 'Dùng tần số làm trọng số.'];
    return out;
  },
};

module.exports = [oxyzVector, oxyzPlane, condProb, groupedStats];

}, {"./kit":"src/generators/kit.js"}],
"src/services/exam.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Dựng ma trận đề, tạo đề, làm bài, chấm bài. */
const G = require('../generators');
const core = require('../math/core');
const ME = require('../../public/js/mathexpr');
const bank = require('./bank');
const { P } = bank;

const TYPES = ['mcq', 'tf', 'short', 'essay'];
const SECTION_NAME = { mcq: 'Phần I. Trắc nghiệm nhiều lựa chọn', tf: 'Phần II. Đúng/Sai', short: 'Phần III. Trả lời ngắn', essay: 'Phần IV. Tự luận (tự chấm)' };
const DEFAULT_SCORING = { mcq: 0.25, tf: [0, 0.1, 0.25, 0.5, 1], short: 0.5, essay: 1 };

class ValidationError extends Error { constructor(m) { super(m); this.status = 400; } }

function allocate(total, weights) {
  const keys = Object.keys(weights).filter((k) => weights[k] > 0);
  const sum = keys.reduce((s, k) => s + weights[k], 0);
  if (!keys.length || total <= 0) return {};
  const raw = keys.map((k) => ({ k, v: (weights[k] / sum) * total }));
  const out = {}; let used = 0;
  raw.forEach((r) => { out[r.k] = Math.floor(r.v); used += out[r.k]; });
  raw.sort((a, b) => (b.v - Math.floor(b.v)) - (a.v - Math.floor(a.v)));
  for (let i = 0; used < total; i++, used++) out[raw[i % raw.length].k]++;
  return out;
}

function normalizeConfig(db, input) {
  const c = input || {};
  const num = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };
  const count = {};
  let total = 0;
  for (const t of TYPES) { count[t] = num((c.count || {})[t], 0, 0, 60); total += count[t]; }
  if (total === 0) throw new ValidationError('Đề cần có ít nhất 1 câu.');
  if (total > 60) throw new ValidationError('Tối đa 60 câu mỗi đề.');
  const lm = c.levelMix || { 1: 0.3, 2: 0.3, 3: 0.3, 4: 0.1 };
  const levelMix = {};
  for (const l of [1, 2, 3, 4]) levelMix[l] = Math.max(0, Number(lm[l]) || 0);
  if (Object.values(levelMix).every((v) => v === 0)) throw new ValidationError('Tỉ lệ mức độ không hợp lệ.');
  const lessons = Array.isArray(c.lessons) ? c.lessons.filter((x) => typeof x === 'string').slice(0, 60) : [];
  for (const lc of lessons) if (!db.get('SELECT 1 FROM lessons WHERE code=?', lc)) throw new ValidationError('Bài học không tồn tại: ' + lc);
  const problemTypes = Array.isArray(c.problemTypes) ? c.problemTypes.filter((x) => typeof x === 'string').slice(0, 80) : [];
  const grade = c.grade ? num(c.grade, null, 6, 12) : null;
  const mode = c.mode === 'strict' ? 'strict' : 'practice';
  const sc = c.scoring || DEFAULT_SCORING;
  return {
    name: String(c.name || 'Đề luyện tập').slice(0, 120),
    purpose: ['quick', 'chapter', 'midterm', 'final', 'thpt', 'practice'].includes(c.purpose) ? c.purpose : 'practice',
    grade, lessons, problemTypes, count, levelMix,
    durationMin: num(c.durationMin, 45, 5, 240), mode,
    realWorld: !!c.realWorld, calculator: c.calculator !== false, hints: mode === 'practice' && c.hints !== false,
    sourcePref: c.sourcePref === 'bank' ? 'bank' : 'generate',
    seed: num(c.seed, Math.floor(Math.random() * 1e9), 0, 2 ** 31),
    scoring: { mcq: Number(sc.mcq) || DEFAULT_SCORING.mcq, tf: Array.isArray(sc.tf) && sc.tf.length === 5 ? sc.tf.map(Number) : DEFAULT_SCORING.tf, short: Number(sc.short) || DEFAULT_SCORING.short, essay: Number(sc.essay) || 1 },
    focusWeak: !!c.focusWeak,
  };
}

/** Lập ma trận (chủ đề × mức độ) và danh sách ô cần sinh. */
function planMatrix(db, cfg, weights = null) {
  const rng = core.makeRng(cfg.seed);
  let gens = G.GENERATORS.filter((g) => (!cfg.grade || g.grade <= cfg.grade) && (!cfg.lessons.length || cfg.lessons.includes(g.lesson)) && (!cfg.problemTypes.length || cfg.problemTypes.includes(g.problemType)));
  if (!cfg.lessons.length && cfg.grade) gens = gens.filter((g) => g.grade === cfg.grade || (g.grade === 9 && false));
  if (!gens.length) throw new ValidationError('Phạm vi đã chọn chưa có bộ câu hỏi nào được hỗ trợ.');
  const usage = new Map(); const slots = []; const shortfalls = []; const relaxed = [];
  for (const type of TYPES) {
    const n = cfg.count[type]; if (!n) continue;
    const avail = [1, 2, 3, 4].filter((l) => gens.some((g) => G.supports(g, type, l)));
    if (!avail.length) { shortfalls.push({ type, missing: n, reason: 'Phạm vi đã chọn chưa có câu loại này' }); continue; }
    const lv = allocate(n, Object.fromEntries(avail.map((l) => [l, cfg.levelMix[l] || 0.0001])));
    for (const level of avail) for (let i = 0; i < (lv[level] || 0); i++) {
      const cands = gens.filter((g) => G.supports(g, type, level));
      const w = (g) => (weights && weights[g.lesson] ? 1 / (1 + (usage.get(g.key) || 0)) * weights[g.lesson] : 1 / (1 + (usage.get(g.key) || 0)));
      let tot = cands.reduce((s, g) => s + w(g), 0); let r = rng.float() * tot; let pick = cands[0];
      for (const g of cands) { r -= w(g); if (r <= 0) { pick = g; break; } }
      usage.set(pick.key, (usage.get(pick.key) || 0) + 1);
      slots.push({ type, level, gen: pick });
    }
    const asked = Object.fromEntries([1, 2, 3, 4].map((l) => [l, 0])); // eslint-disable-line
    for (const l of [1, 2, 3, 4]) if (cfg.levelMix[l] > 0 && !avail.includes(l)) relaxed.push({ type, level: l, note: `Không có câu ${type} mức ${l} trong phạm vi này; đã chuyển sang mức khác.` });
  }
  slots.sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type) || a.level - b.level);
  return { slots, shortfalls, relaxed, rng };
}

function matrixOf(slots, shortfalls, relaxed, db) {
  const rows = new Map();
  for (const s of slots) {
    const k = s.gen.lesson;
    if (!rows.has(k)) rows.set(k, { lesson: k, cells: { 1: 0, 2: 0, 3: 0, 4: 0 }, total: 0 });
    const r = rows.get(k); r.cells[s.level]++; r.total++;
  }
  const out = [...rows.values()].map((r) => ({ ...r, name: (db.get('SELECT name FROM lessons WHERE code=?', r.lesson) || {}).name || r.lesson }));
  const levelTotals = { 1: 0, 2: 0, 3: 0, 4: 0 }; const typeTotals = {};
  slots.forEach((s) => { levelTotals[s.level]++; typeTotals[s.type] = (typeTotals[s.type] || 0) + 1; });
  return { rows: out, levelTotals, typeTotals, shortfalls, relaxed, total: slots.length };
}

function previewMatrix(db, input) {
  const cfg = normalizeConfig(db, input);
  const plan = planMatrix(db, cfg);
  return { config: cfg, matrix: matrixOf(plan.slots, plan.shortfalls, plan.relaxed, db) };
}

function weakWeights(db, userId) {
  const rows = db.all('SELECT l.code, SUM(t.attempts) a, SUM(t.correct) c FROM topic_stats t JOIN lessons l ON l.id=t.lesson_id WHERE t.user_id=? GROUP BY l.code', userId);
  const w = {};
  for (const r of rows) w[r.code] = 1 + 2 * (1 - (r.c + 1) / (r.a + 2));
  return w;
}

/** Tạo đề và lưu. Trả về {id, matrix}. */
function buildExam(db, userId, input, parentExamId = null, version = 1) {
  const cfg = normalizeConfig(db, input);
  const plan = planMatrix(db, cfg, cfg.focusWeak ? weakWeights(db, userId) : null);
  const used = new Set(); const items = [];
  let pos = 0;
  for (const s of plan.slots) {
    let id = null;
    if (cfg.sourcePref === 'bank') {
      const rows = db.all("SELECT id,stem FROM questions WHERE gen_key=? AND type=? AND level=? AND moderation='approved' AND verification_status='verified' ORDER BY id", s.gen.key, s.type, s.level);
      const order = core.makeRng(cfg.seed + pos).shuffle(rows.slice());
      for (const r of order) { const sig = bank.hash(r.stem); if (!used.has(sig) && !items.some((x) => x.id === r.id)) { used.add(sig); id = r.id; break; } }
    }
    if (!id) id = bank.makeQuestion(db, { key: s.gen.key, type: s.type, level: s.level, seed: (cfg.seed + pos * 104729) >>> 0 }, used);
    if (!id) { plan.shortfalls.push({ type: s.type, missing: 1, reason: `Không tạo được câu khác biệt cho "${s.gen.title}"` }); continue; }
    items.push({ id, type: s.type, level: s.level }); pos++;
  }
  if (!items.length) throw new ValidationError('Không tạo được câu hỏi nào.');
  const matrix = matrixOf(plan.slots, plan.shortfalls, plan.relaxed, db);
  const ex = db.tx(() => {
    const r = db.run('INSERT INTO generated_exams (user_id,name,config_json,matrix_json,mode,duration_min,version,parent_exam_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      userId, cfg.name, JSON.stringify(cfg), JSON.stringify(matrix), cfg.mode, cfg.durationMin, version, parentExamId, Date.now());
    const eid = Number(r.lastInsertRowid);
    items.forEach((it, i) => {
      const pts = it.type === 'tf' ? cfg.scoring.tf[4] : cfg.scoring[it.type];
      db.run('INSERT INTO generated_exam_items (exam_id,position,question_id,section,points) VALUES (?,?,?,?,?)', eid, i + 1, it.id, it.type, pts);
    });
    return eid;
  });
  return { id: ex, matrix };
}

function ownExam(db, userId, examId) {
  const e = db.get('SELECT * FROM generated_exams WHERE id=? AND user_id=?', examId, userId);
  if (!e) { const err = new Error('Không tìm thấy đề'); err.status = 404; throw err; }
  return e;
}
function examItems(db, examId) { return db.all('SELECT position,question_id,section,points FROM generated_exam_items WHERE exam_id=? ORDER BY position', examId); }

function examSummary(db, e) {
  const items = examItems(db, e.id);
  return { id: e.id, name: e.name, mode: e.mode, durationMin: e.duration_min, version: e.version, createdAt: e.created_at, config: P(e.config_json), matrix: P(e.matrix_json), count: items.length, maxScore: items.reduce((s, i) => s + i.points, 0) };
}

function startAttempt(db, userId, examId, modeOverride) {
  const e = ownExam(db, userId, examId);
  const open = db.get("SELECT id FROM exam_attempts WHERE exam_id=? AND user_id=? AND status='in_progress'", examId, userId);
  if (open) return attemptView(db, userId, open.id);
  const mode = modeOverride === 'strict' || modeOverride === 'practice' ? modeOverride : e.mode;
  const t = Date.now();
  const r = db.run('INSERT INTO exam_attempts (exam_id,user_id,mode,started_at,deadline) VALUES (?,?,?,?,?)', examId, userId, mode, t, mode === 'strict' || true ? t + e.duration_min * 60000 : null);
  return attemptView(db, userId, Number(r.lastInsertRowid));
}

function ownAttempt(db, userId, id) {
  const a = db.get('SELECT * FROM exam_attempts WHERE id=? AND user_id=?', id, userId);
  if (!a) { const err = new Error('Không tìm thấy bài làm'); err.status = 404; throw err; }
  return a;
}

/** Dữ liệu cho màn hình làm bài: KHÔNG chứa đáp án/lời giải. */
function attemptView(db, userId, attemptId) {
  let a = ownAttempt(db, userId, attemptId);
  if (a.status === 'in_progress' && a.deadline && Date.now() > a.deadline + 5000) { submitAttempt(db, userId, attemptId, true); a = ownAttempt(db, userId, attemptId); }
  const e = db.get('SELECT * FROM generated_exams WHERE id=?', a.exam_id);
  const cfg = P(e.config_json);
  const items = examItems(db, a.exam_id);
  const ans = Object.fromEntries(db.all('SELECT question_id,answer_json,flagged FROM user_answers WHERE attempt_id=?', attemptId).map((r) => [r.question_id, { answer: P(r.answer_json), flagged: !!r.flagged }]));
  return {
    attempt: { id: a.id, examId: a.exam_id, mode: a.mode, status: a.status, startedAt: a.started_at, deadline: a.deadline, serverNow: Date.now(), submittedAt: a.submitted_at },
    exam: { id: e.id, name: e.name, durationMin: e.duration_min, hints: a.mode === 'practice' && cfg.hints, calculator: cfg.calculator, sections: SECTION_NAME },
    items: items.map((it) => {
      const q = bank.getQuestion(db, it.question_id, { forStudent: true });
      if (!(a.mode === 'practice' && cfg.hints)) q.hints = [];
      return { position: it.position, section: it.section, points: it.points, question: q, saved: ans[it.question_id] || null };
    }),
  };
}

function saveAnswer(db, userId, attemptId, body) {
  const a = ownAttempt(db, userId, attemptId);
  if (a.status !== 'in_progress') throw Object.assign(new Error('Bài đã nộp'), { status: 409 });
  if (a.deadline && Date.now() > a.deadline + 5000) throw Object.assign(new Error('Đã hết giờ'), { status: 409 });
  const qid = Number(body.questionId);
  const it = db.get('SELECT 1 FROM generated_exam_items WHERE exam_id=? AND question_id=?', a.exam_id, qid);
  if (!it) throw new ValidationError('Câu hỏi không thuộc đề này');
  const q = db.get('SELECT type FROM questions WHERE id=?', qid);
  let ansJson = null;
  if (body.answer !== undefined && body.answer !== null) {
    const v = body.answer;
    if (q.type === 'mcq') { if (!(Number.isInteger(v.choice) && v.choice >= 0 && v.choice <= 3)) throw new ValidationError('Đáp án không hợp lệ'); ansJson = { choice: v.choice }; }
    else if (q.type === 'tf') { if (!Array.isArray(v.values) || v.values.length !== 4 || v.values.some((x) => x !== null && typeof x !== 'boolean')) throw new ValidationError('Đáp án không hợp lệ'); ansJson = { values: v.values }; }
    else if (q.type === 'essay') {
      const txt = typeof v.text === 'string' ? v.text.slice(0, 4000) : '';
      const rawImgs = Array.isArray(v.images) ? v.images.slice(0, 2) : [];
      const cleanImgs = [];
      for (const im of rawImgs) {
        if (!im || typeof im !== 'object') continue;
        const mime = ['image/jpeg', 'image/png', 'image/webp'].includes(im.mime) ? im.mime : 'image/jpeg';
        let base64 = typeof im.base64 === 'string' ? im.base64 : '';
        let dataUrl = typeof im.dataUrl === 'string' ? im.dataUrl : '';
        if (!base64 && dataUrl.startsWith('data:image/')) base64 = dataUrl.split(',')[1] || '';
        if (!dataUrl && base64) dataUrl = 'data:' + mime + ';base64,' + base64;
        if (base64 && base64.length <= 3800000) cleanImgs.push({ mime, base64, dataUrl });
      }
      ansJson = cleanImgs.length ? { text: txt, images: cleanImgs } : { text: txt };
    }
    else { if (typeof v.text !== 'string' || v.text.length > 4000) throw new ValidationError('Đáp án không hợp lệ'); ansJson = { text: v.text }; }
  }
  const cur = db.get('SELECT * FROM user_answers WHERE attempt_id=? AND question_id=?', attemptId, qid);
  const flagged = body.flagged === undefined ? (cur ? cur.flagged : 0) : (body.flagged ? 1 : 0);
  const aj = ansJson !== null ? JSON.stringify(ansJson) : (body.answer === null ? null : (cur ? cur.answer_json : null));
  db.run('INSERT INTO user_answers (attempt_id,question_id,answer_json,flagged,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(attempt_id,question_id) DO UPDATE SET answer_json=excluded.answer_json, flagged=excluded.flagged, updated_at=excluded.updated_at', attemptId, qid, aj, flagged, Date.now());
  return { ok: true, savedAt: Date.now() };
}

function parseNumber(text) {
  let s = String(text || '').trim().replace(/\s+/g, '').replace(/,/g, '.').replace(/−/g, '-');
  if (!s || s.length > 40) return NaN;
  if (!/^[-+]?[0-9.]+(\/[-+]?[0-9.]+)?$/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s)) return NaN;
  try { const v = ME.evaluate(s.replace(/^\+/, ''), {}); return typeof v === 'number' ? v : NaN; } catch (_) { return NaN; }
}

/** Chấm một câu. Trả về { fraction (0..1) hoặc null nếu tự chấm, correct } */
function gradeOne(q, ans, scoring) {
  if (!ans) return { fraction: 0, correct: false, blank: true };
  if (q.type === 'mcq') { const ok = ans.choice === q.correct_index; return { fraction: ok ? 1 : 0, correct: ok }; }
  if (q.type === 'tf') {
    const st = P(q.statements_json); let k = 0;
    st.forEach((s, i) => { if (ans.values && ans.values[i] === s.truth) k++; });
    return { fraction: scoring.tf[k] / scoring.tf[4], correct: k === 4, partial: k, detail: st.map((s, i) => ans.values ? ans.values[i] === s.truth : false) };
  }
  if (q.type === 'short') {
    if (!Number.isFinite(Number(q.answer)) && String(q.answer || '').length) { const nm = (x) => String(x || '').toLowerCase().replace(/\s+/g, '').replace(/−/g, '-').replace(/^y=/, ''); const ok = nm(ans.text) === nm(q.answer); return { fraction: ok ? 1 : 0, correct: ok, blank: !String(ans.text || '').trim() }; }
    const u = parseNumber(ans.text); const t = Number(q.answer);
    if (!Number.isFinite(u) || !Number.isFinite(t)) return { fraction: 0, correct: false, blank: !String(ans.text || '').trim(), unparsed: !!String(ans.text || '').trim() };
    const tol = Math.max(q.tolerance || 0, 1e-9 * Math.abs(t), 1e-9);
    const ok = Math.abs(u - t) <= tol;
    return { fraction: ok ? 1 : 0, correct: ok };
  }
  return { fraction: null, correct: null, self: true };
}

function updateStats(db, userId, q, correct) {
  if (!q.lesson_id || correct === null) return;
  db.run('INSERT INTO topic_stats (user_id,lesson_id,problem_type,attempts,correct,last_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,lesson_id,problem_type) DO UPDATE SET attempts=attempts+1, correct=correct+?, last_at=excluded.last_at',
    userId, q.lesson_id, q.problem_type || '', 1, correct ? 1 : 0, Date.now(), correct ? 1 : 0);
}

function submitAttempt(db, userId, attemptId, auto = false) {
  const a = ownAttempt(db, userId, attemptId);
  if (a.status !== 'in_progress') return resultView(db, userId, attemptId);
  const e = db.get('SELECT * FROM generated_exams WHERE id=?', a.exam_id);
  const cfg = P(e.config_json);
  const items = examItems(db, a.exam_id);
  db.tx(() => {
    let score = 0; let max = 0;
    for (const it of items) {
      const q = db.get('SELECT * FROM questions WHERE id=?', it.question_id);
      const ua = db.get('SELECT answer_json FROM user_answers WHERE attempt_id=? AND question_id=?', attemptId, it.question_id);
      const g = gradeOne(q, ua ? P(ua.answer_json) : null, cfg.scoring);
      const sc = g.fraction === null ? null : g.fraction * it.points;
      max += it.points; if (sc !== null) score += sc;
      db.run('INSERT INTO user_answers (attempt_id,question_id,answer_json,flagged,is_correct,score,updated_at) VALUES (?,?,?,0,?,?,?) ON CONFLICT(attempt_id,question_id) DO UPDATE SET is_correct=excluded.is_correct, score=excluded.score',
        attemptId, it.question_id, ua ? ua.answer_json : null, g.correct === null ? null : (g.correct ? 1 : 0), sc, Date.now());
      updateStats(db, userId, q, g.correct);
      if (q.lesson_id) db.run("INSERT INTO learning_progress (user_id,lesson_id,status,last_at) VALUES (?,?,'started',?) ON CONFLICT(user_id,lesson_id) DO UPDATE SET last_at=excluded.last_at", userId, q.lesson_id, Date.now());
    }
    db.run('UPDATE exam_attempts SET status=?, submitted_at=?, score=?, max_score=? WHERE id=?', auto ? 'expired' : 'submitted', Date.now(), score, max, attemptId);
  });
  return resultView(db, userId, attemptId);
}

function selfGrade(db, userId, attemptId, questionId, fraction) {
  const a = ownAttempt(db, userId, attemptId);
  if (a.status === 'in_progress') throw Object.assign(new Error('Hãy nộp bài trước'), { status: 409 });
  const it = db.get('SELECT i.points, q.type FROM generated_exam_items i JOIN questions q ON q.id=i.question_id WHERE i.exam_id=? AND i.question_id=?', a.exam_id, questionId);
  if (!it || it.type !== 'essay') throw new ValidationError('Chỉ câu tự luận mới tự chấm');
  const f = Number(fraction); if (!(f >= 0 && f <= 1)) throw new ValidationError('Tỉ lệ điểm phải từ 0 đến 1');
  db.tx(() => {
    db.run('UPDATE user_answers SET score=?, is_correct=? WHERE attempt_id=? AND question_id=?', f * it.points, f >= 0.5 ? 1 : 0, attemptId, questionId);
    const sum = db.get('SELECT COALESCE(SUM(score),0) s FROM user_answers WHERE attempt_id=?', attemptId).s;
    db.run('UPDATE exam_attempts SET score=? WHERE id=?', sum, attemptId);
  });
  return resultView(db, userId, attemptId);
}

function resultView(db, userId, attemptId) {
  const a = ownAttempt(db, userId, attemptId);
  if (a.status === 'in_progress') throw Object.assign(new Error('Bài chưa nộp'), { status: 409 });
  const e = db.get('SELECT * FROM generated_exams WHERE id=?', a.exam_id);
  const items = examItems(db, a.exam_id);
  const rows = []; const byLesson = new Map(); const mist = new Map();
  for (const it of items) {
    const q = bank.getQuestion(db, it.question_id, { forStudent: true });
    const full = db.get('SELECT l.code lc, l.name ln FROM questions x LEFT JOIN lessons l ON l.id=x.lesson_id WHERE x.id=?', it.question_id);
    const ua = db.get('SELECT * FROM user_answers WHERE attempt_id=? AND question_id=?', attemptId, it.question_id);
    const reveal = bank.getReveal(db, it.question_id);
    const row = { position: it.position, section: it.section, points: it.points, score: ua ? ua.score : 0, correct: ua && ua.is_correct !== null ? !!ua.is_correct : null, answer: ua ? P(ua.answer_json) : null, question: q, reveal, lesson: full ? { code: full.lc, name: full.ln } : null };
    rows.push(row);
    if (full && full.lc && row.correct !== null) {
      const b = byLesson.get(full.lc) || { code: full.lc, name: full.ln, total: 0, right: 0, score: 0, max: 0 };
      b.total++; if (row.correct) b.right++; b.score += row.score || 0; b.max += it.points; byLesson.set(full.lc, b);
    }
    if (row.correct === false && full && full.lc) mist.set(full.lc, (mist.get(full.lc) || 0) + 1);
  }
  const lessonsStat = [...byLesson.values()].map((b) => ({ ...b, accuracy: b.total ? b.right / b.total : 0 })).sort((x, y) => x.accuracy - y.accuracy);
  const weak = lessonsStat.filter((b) => b.accuracy < 0.6);
  const analysis = weak.map((b) => {
    const les = db.get('SELECT content_json FROM lessons WHERE code=?', b.code);
    const content = les ? P(les.content_json) : {};
    const unanswered = rows.filter((r) => r.lesson && r.lesson.code === b.code && r.answer === null).length;
    return { lesson: b.code, name: b.name, accuracy: b.accuracy, unanswered, likelyCauses: (content.mistakes || []).slice(0, 3), note: 'Đây là các lỗi thường gặp ở chủ đề này (gợi ý), không phải chẩn đoán chắc chắn về bài làm của bạn.', review: [b.code] };
  });
  const maxScore = a.max_score || items.reduce((s, i) => s + i.points, 0);
  return {
    attempt: { id: a.id, examId: a.exam_id, mode: a.mode, status: a.status, startedAt: a.started_at, submittedAt: a.submitted_at, score: a.score, maxScore, score10: maxScore ? Math.round((a.score / maxScore) * 100) / 10 : 0 },
    exam: { id: e.id, name: e.name },
    rows, lessons: lessonsStat, analysis,
    pendingSelfGrade: rows.filter((r) => r.question.type === 'essay' && r.score === null).length,
    wrongQuestionIds: rows.filter((r) => r.correct === false).map((r) => r.question.id),
  };
}

/** Làm lại các câu sai thành đề mới; hoặc đề tương tự theo điểm yếu. */
function redoWrong(db, userId, attemptId) {
  const a = ownAttempt(db, userId, attemptId);
  const e = db.get('SELECT * FROM generated_exams WHERE id=?', a.exam_id);
  const wrong = db.all('SELECT question_id FROM user_answers WHERE attempt_id=? AND is_correct=0', attemptId).map((r) => r.question_id);
  if (!wrong.length) throw new ValidationError('Bạn không có câu sai nào.');
  const cfg = P(e.config_json);
  const r = db.tx(() => {
    const ins = db.run('INSERT INTO generated_exams (user_id,name,config_json,matrix_json,mode,duration_min,version,parent_exam_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)', userId, 'Làm lại câu sai – ' + e.name, JSON.stringify({ ...cfg, name: 'Làm lại câu sai' }), e.matrix_json, 'practice', Math.max(10, wrong.length * 3), e.version + 1, e.id, Date.now());
    const id = Number(ins.lastInsertRowid);
    wrong.forEach((qid, i) => { const it = db.get('SELECT points,section FROM generated_exam_items WHERE exam_id=? AND question_id=?', a.exam_id, qid); db.run('INSERT INTO generated_exam_items (exam_id,position,question_id,section,points) VALUES (?,?,?,?,?)', id, i + 1, qid, it.section, it.points); });
    return id;
  });
  return { id: r };
}

function similarExam(db, userId, examId, weak) {
  const e = ownExam(db, userId, examId);
  const cfg = P(e.config_json);
  const next = { ...cfg, seed: Math.floor(Math.random() * 1e9), name: (weak ? 'Đề điểm yếu – ' : 'Phiên bản mới – ') + e.name.replace(/^(Đề điểm yếu|Phiên bản mới) – /, ''), focusWeak: !!weak };
  return buildExam(db, userId, next, e.id, e.version + 1);
}

module.exports = { normalizeConfig, previewMatrix, buildExam, ownExam, examSummary, startAttempt, attemptView, saveAnswer, submitAttempt, resultView, selfGrade, redoWrong, similarExam, gradeOne, parseNumber, ValidationError, SECTION_NAME, TYPES, allocate };

}, {"../generators":"src/generators/index.js","../math/core":"src/math/core.js","../../public/js/mathexpr":"public/js/mathexpr.js","./bank":"src/services/bank.js"}],
"src/services/nl.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Chuyển yêu cầu tự nhiên → cấu hình đề (quy tắc từ khóa). Luôn trả về diễn giải để người dùng XÁC NHẬN trước khi tạo đề. */
const KEYWORDS = [
  ['g09-phan-so', ['phân số']], ['g09-pt-bac-nhat', ['phương trình bậc nhất']], ['g09-hang-dang-thuc', ['hằng đẳng thức', 'phân tích đa thức', 'nhân tử']], ['g09-can-bac-hai', ['căn bậc hai', 'căn thức']],
  ['g10-pt-bac-hai', ['phương trình bậc hai', 'viète', 'viet', 'biệt thức']], ['g10-ham-bac-hai', ['hàm số bậc hai', 'parabol']], ['g10-bpt-bac-hai', ['bất phương trình bậc hai', 'tam thức']],
  ['g10-pt-quy-ve-bac-hai', ['phương trình chứa căn', 'phương trình vô tỉ']], ['g10-he-pt', ['hệ phương trình']], ['g10-toa-do-mat-phang', ['vectơ', 'vecto', 'tọa độ mặt phẳng']],
  ['g10-thong-ke', ['thống kê', 'phương sai', 'tứ phân vị']], ['g10-to-hop', ['tổ hợp', 'hoán vị', 'chỉnh hợp']],
  ['g11-cap-so-cong-nhan', ['cấp số', 'dãy số']], ['g11-gioi-han', ['giới hạn']], ['g11-luong-giac', ['lượng giác']], ['g11-dao-ham', ['đạo hàm']], ['g11-mu-logarit', ['mũ', 'lôgarit', 'logarit']], ['g11-xac-suat', ['xác suất']],
  ['g12-ung-dung-dao-ham', ['hàm số', 'đơn điệu', 'cực trị', 'giá trị lớn nhất', 'ứng dụng đạo hàm']], ['g12-khao-sat-ham-so', ['khảo sát', 'tiệm cận', 'bảng biến thiên']],
  ['g12-nguyen-ham-tich-phan', ['nguyên hàm', 'tích phân']], ['g12-ung-dung-tich-phan', ['diện tích', 'thể tích', 'ứng dụng tích phân']],
  ['g12-toa-do-khong-gian', ['oxyz', 'không gian', 'tọa độ không gian']], ['g12-phuong-trinh-mat-phang-duong-thang', ['mặt phẳng', 'đường thẳng trong không gian']],
  ['g12-thong-ke-ghep-nhom', ['ghép nhóm']], ['g12-xac-suat-co-dieu-kien', ['có điều kiện', 'bayes']],
];
const norm = (s) => String(s).toLowerCase();

function parseRequest(text, known) {
  const t = norm(text); const notes = []; const unmatched = [];
  const cfg = { name: 'Đề theo yêu cầu', purpose: 'practice', lessons: [], count: { mcq: 0, tf: 0, short: 0, essay: 0 }, levelMix: { 1: 0.3, 2: 0.3, 3: 0.3, 4: 0.1 }, durationMin: 45, mode: 'practice' };
  const lessons = new Set();
  for (const [code, kws] of KEYWORDS) if (known.has(code) && kws.some((k) => t.includes(k))) lessons.add(code);
  if (t.includes('đạo hàm') && t.includes('khảo sát')) lessons.add('g12-khao-sat-ham-so');
  cfg.lessons = [...lessons];
  notes.push(cfg.lessons.length ? `Phạm vi: ${cfg.lessons.length} bài học được nhận diện.` : 'Không nhận diện được chủ đề; sẽ lấy toàn bộ chương trình của lớp (nếu có).');
  const g = /lớp\s*(9|10|11|12)/.exec(t); if (g) { cfg.grade = Number(g[1]); notes.push('Lớp ' + g[1]); }
  const n = /(\d+)\s*câu/.exec(t); const total = n ? Math.min(60, Number(n[1])) : 0;
  const types = { mcq: /trắc nghiệm|tn\b/.test(t), tf: /đúng\s*[\/-]?\s*sai|đúng sai/.test(t), short: /trả lời ngắn/.test(t) };
  const anyType = types.mcq || types.tf || types.short;
  if (/thi thử|tốt nghiệp|thpt/.test(t) && !n) { Object.assign(cfg, { purpose: 'thpt', count: { mcq: 12, tf: 4, short: 6, essay: 0 }, durationMin: 90, mode: 'strict' }); notes.push('Dùng cấu trúc mẫu 12 TN + 4 Đ/S + 6 trả lời ngắn (cần đối chiếu cấu trúc đề năm thi).'); }
  else {
    const tot = total || 20;
    if (!anyType) cfg.count.mcq = tot;
    else { const ks = Object.keys(types).filter((k) => types[k]); const per = Math.floor(tot / ks.length); ks.forEach((k, i) => { cfg.count[k] = per + (i === 0 ? tot - per * ks.length : 0); }); }
    cfg.durationMin = Math.max(10, Math.round(tot * 2.25));
    notes.push(`${tot} câu${total ? '' : ' (mặc định)'}, thời gian ${cfg.durationMin} phút (có thể sửa).`);
  }
  const m = /(\d+)\s*phút/.exec(t); if (m) { cfg.durationMin = Math.min(240, Number(m[1])); notes.push('Thời gian ' + cfg.durationMin + ' phút.'); }
  if (/giữa kỳ|giữa kì/.test(t)) cfg.purpose = 'midterm'; else if (/cuối kỳ|cuối kì/.test(t)) cfg.purpose = 'final'; else if (/15 phút|kiểm tra nhanh/.test(t)) cfg.purpose = 'quick'; else if (/ôn chương|ôn tập chương/.test(t)) cfg.purpose = 'chapter';
  if (/từ dễ đến khó/.test(t)) { cfg.levelMix = { 1: 0.3, 2: 0.3, 3: 0.3, 4: 0.1 }; notes.push('Sắp xếp từ dễ đến khó (đề luôn xếp theo mức độ tăng dần).'); }
  else if (/cơ bản|mất gốc|nền tảng/.test(t)) { cfg.levelMix = { 1: 0.6, 2: 0.4, 3: 0, 4: 0 }; notes.push('Thiên về mức nhận biết/thông hiểu.'); }
  else if (/nâng cao|vận dụng cao|khó/.test(t)) { cfg.levelMix = { 1: 0.1, 2: 0.2, 3: 0.4, 4: 0.3 }; notes.push('Thiên về vận dụng/vận dụng cao.'); }
  if (/nghiêm túc|mô phỏng|thi thật/.test(t)) cfg.mode = 'strict';
  const explainWrong = /giảng lại|giải thích lại|dạy lại/.test(t);
  if (explainWrong) notes.push('Sau khi nộp bài, bạn sẽ có nút "Giảng lại" cho từng câu sai (gia sư AI cần được kết nối; nếu chưa có AI vẫn xem được lời giải chi tiết có sẵn).');
  if (/thực tế/.test(t)) unmatched.push('"Câu thực tế": bộ sinh tự động hiện chưa gắn nhãn câu thực tế nên chưa lọc được.');
  if (!types.mcq && /tự luận/.test(t)) unmatched.push('Tự luận: chỉ hỗ trợ khi có câu tự luận thủ công trong ngân hàng; đề tự động không tạo câu tự luận.');
  return { config: cfg, notes, unmatched, explainWrong, method: 'rules' };
}
module.exports = { parseRequest };

}, {}],
"src/services/progress.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
const bank = require('./bank');
const E = require('./exam');
const G = require('../generators');
const { P } = bank;

function lessonTree(db, userId) {
  const rows = db.all(`SELECT g.number grade, s.number semester, c.code ccode, c.name cname, c.position cpos, l.id lid, l.code lcode, l.name lname, l.position lpos
    FROM lessons l JOIN chapters c ON c.id=l.chapter_id JOIN semesters s ON s.id=c.semester_id JOIN grades g ON g.id=s.grade_id WHERE l.published=1 ORDER BY g.number, s.number, c.position, l.position`);
  const st = new Map(db.all('SELECT lesson_id, SUM(attempts) a, SUM(correct) c FROM topic_stats WHERE user_id=? GROUP BY lesson_id', userId || -1).map((r) => [r.lesson_id, r]));
  const prog = new Map(db.all('SELECT lesson_id,status FROM learning_progress WHERE user_id=?', userId || -1).map((r) => [r.lesson_id, r.status]));
  const qcount = new Map(db.all("SELECT lesson_id, COUNT(*) n FROM questions WHERE moderation='approved' GROUP BY lesson_id").map((r) => [r.lesson_id, r.n]));
  const grades = [];
  for (const r of rows) {
    let g = grades.find((x) => x.grade === r.grade); if (!g) { g = { grade: r.grade, chapters: [] }; grades.push(g); }
    let c = g.chapters.find((x) => x.code === r.ccode); if (!c) { c = { code: r.ccode, name: r.cname, semester: r.semester, lessons: [] }; g.chapters.push(c); }
    const s = st.get(r.lid);
    c.lessons.push({ code: r.lcode, name: r.lname, status: prog.get(r.lid) || null, attempts: s ? s.a : 0, accuracy: s && s.a ? s.c / s.a : null, questions: qcount.get(r.lid) || 0 });
  }
  return grades;
}

function lessonDetail(db, userId, code) {
  const l = db.get('SELECT l.*, c.name chapter_name, c.code chapter_code FROM lessons l JOIN chapters c ON c.id=l.chapter_id WHERE l.code=? AND l.published=1', code);
  if (!l) return null;
  const prereqs = db.all('SELECT p.code,p.name FROM lesson_prereqs r JOIN lessons p ON p.id=r.prereq_id WHERE r.lesson_id=?', l.id);
  const stats = userId ? new Map(db.all('SELECT lesson_id, SUM(attempts) a, SUM(correct) c FROM topic_stats WHERE user_id=? GROUP BY lesson_id', userId).map((r) => [r.lesson_id, r])) : new Map();
  const weakPrereqs = prereqs.map((p) => { const id = db.get('SELECT id FROM lessons WHERE code=?', p.code).id; const s = stats.get(id); return { ...p, attempts: s ? s.a : 0, accuracy: s && s.a ? s.c / s.a : null }; });
  const needReview = weakPrereqs.filter((p) => p.attempts >= 3 && p.accuracy < 0.6).map((p) => p.code);
  const notTried = weakPrereqs.filter((p) => p.attempts === 0).map((p) => p.code);
  const topics = db.all('SELECT t.id,t.code,t.name FROM topics t WHERE t.lesson_id=?', l.id).map((t) => ({ ...t, problemTypes: db.all('SELECT code,name FROM problem_types WHERE topic_id=?', t.id) }));
  const gens = G.GENERATORS.filter((g) => g.lesson === code);
  const casio = [...new Set(gens.flatMap((g) => g.casio || []))];
  return { code: l.code, name: l.name, chapter: { code: l.chapter_code, name: l.chapter_name }, content: P(l.content_json), prereqs: weakPrereqs, reviewSuggested: needReview, prereqNotTried: notTried, topics, availableTypes: gens.map((g) => ({ key: g.key, problemType: g.problemType, title: g.title, types: g.types, levels: g.levels })) };
}

/** Câu luyện tập tức thời theo dạng (không đưa đáp án). */
function practiceNext(db, f) {
  const gens = G.GENERATORS.filter((g) => g.lesson === f.lesson && (!f.problemType || g.problemType === f.problemType));
  const type = ['mcq', 'tf', 'short'].includes(f.type) ? f.type : 'mcq';
  const level = [1, 2, 3, 4].includes(Number(f.level)) ? Number(f.level) : 1;
  const cands = gens.filter((g) => G.supports(g, type, level));
  if (!cands.length) { const e = new Error('Chưa có câu hỏi phù hợp với lựa chọn này.'); e.status = 404; throw e; }
  const g = cands[Math.floor(Math.random() * cands.length)];
  const id = bank.makeQuestion(db, { key: g.key, type, level, seed: Math.floor(Math.random() * 2 ** 31) }, null);
  return bank.getQuestion(db, id, { forStudent: true });
}

function practiceAnswer(db, userId, body) {
  const qid = Number(body.questionId);
  const q = db.get("SELECT * FROM questions WHERE id=? AND moderation='approved'", qid);
  if (!q) { const e = new Error('Không tìm thấy câu hỏi'); e.status = 404; throw e; }
  if (q.type === 'essay') throw new E.ValidationError('Câu tự luận không chấm tự động');
  const ans = body.answer || null;
  if (ans && q.type === 'mcq' && !(Number.isInteger(ans.choice) && ans.choice >= 0 && ans.choice <= 3)) throw new E.ValidationError('Đáp án không hợp lệ');
  if (ans && q.type === 'tf' && !(Array.isArray(ans.values) && ans.values.length === 4)) throw new E.ValidationError('Đáp án không hợp lệ');
  if (ans && q.type === 'short' && (typeof ans.text !== 'string' || ans.text.length > 100)) throw new E.ValidationError('Đáp án không hợp lệ');
  const g = E.gradeOne(q, ans, { tf: [0, 0.1, 0.25, 0.5, 1] });
  db.run('INSERT INTO practice_log (user_id,question_id,correct,created_at) VALUES (?,?,?,?)', userId, qid, g.correct ? 1 : 0, Date.now());
  if (q.lesson_id) {
    db.run('INSERT INTO topic_stats (user_id,lesson_id,problem_type,attempts,correct,last_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,lesson_id,problem_type) DO UPDATE SET attempts=attempts+1, correct=correct+?, last_at=excluded.last_at', userId, q.lesson_id, q.problem_type || '', 1, g.correct ? 1 : 0, Date.now(), g.correct ? 1 : 0);
    db.run("INSERT INTO learning_progress (user_id,lesson_id,status,last_at) VALUES (?,?,'started',?) ON CONFLICT(user_id,lesson_id) DO UPDATE SET last_at=excluded.last_at", userId, q.lesson_id, Date.now());
  }
  return { correct: g.correct, partial: g.partial === undefined ? null : g.partial, detail: g.detail || null, reveal: bank.getReveal(db, qid) };
}

function dashboard(db, userId) {
  const att = db.all("SELECT id,exam_id,score,max_score,submitted_at,started_at FROM exam_attempts WHERE user_id=? AND status<>'in_progress' ORDER BY submitted_at DESC", userId);
  const avg10 = att.length ? att.reduce((s, a) => s + (a.max_score ? (a.score / a.max_score) * 10 : 0), 0) / att.length : null;
  const minutes = att.reduce((s, a) => s + Math.max(0, (a.submitted_at - a.started_at) / 60000), 0);
  const perf = db.all(`SELECT l.code,l.name,SUM(t.attempts) a,SUM(t.correct) c FROM topic_stats t JOIN lessons l ON l.id=t.lesson_id WHERE t.user_id=? GROUP BY l.id ORDER BY (1.0*SUM(t.correct)/SUM(t.attempts))`, userId).map((r) => ({ code: r.code, name: r.name, attempts: r.a, accuracy: r.c / r.a }));
  const byType = db.all('SELECT problem_type pt, SUM(attempts) a, SUM(correct) c FROM topic_stats WHERE user_id=? GROUP BY problem_type ORDER BY (1.0*SUM(correct)/SUM(attempts)) LIMIT 8', userId).map((r) => ({ problemType: r.pt, attempts: r.a, accuracy: r.c / r.a }));
  const recent = db.all(`SELECT l.code,l.name,p.last_at,p.status FROM learning_progress p JOIN lessons l ON l.id=p.lesson_id WHERE p.user_id=? ORDER BY p.last_at DESC LIMIT 5`, userId);
  const total = db.get('SELECT COUNT(*) n FROM lessons WHERE published=1').n;
  const started = db.get('SELECT COUNT(*) n FROM learning_progress WHERE user_id=?', userId).n;
  const practiced = db.get('SELECT COALESCE(SUM(attempts),0) n FROM topic_stats WHERE user_id=?', userId).n;
  const open = db.get("SELECT id FROM exam_attempts WHERE user_id=? AND status='in_progress' ORDER BY started_at DESC LIMIT 1", userId);
  return {
    attempts: att.length, avgScore10: avg10 === null ? null : Math.round(avg10 * 10) / 10, minutes: Math.round(minutes), questionsPracticed: practiced,
    lessonsStarted: started, lessonsTotal: total, lessonPerf: perf, weakest: perf.filter((p) => p.attempts >= 3 && p.accuracy < 0.6).slice(0, 5), byType,
    recentLessons: recent, openAttemptId: open ? open.id : null,
    history: att.slice(0, 10).map((a) => ({ id: a.id, examId: a.exam_id, score10: a.max_score ? Math.round((a.score / a.max_score) * 100) / 10 : 0, at: a.submitted_at, name: (db.get('SELECT name FROM generated_exams WHERE id=?', a.exam_id) || {}).name })),
    note: 'Điểm số chỉ là một phần; hãy xem xu hướng và các dạng bài hay sai.',
  };
}

/** Lộ trình 7 ngày theo quy tắc: ôn tiên quyết → điểm yếu → bài mới. KHÔNG phải kết luận về năng lực. */
function makePlan(db, userId) {
  const d = dashboard(db, userId);
  const items = [];
  const seen = new Set();
  const add = (kind, code, name, why) => { if (seen.has(kind + code)) return; seen.add(kind + code); items.push({ kind, lesson: code, name, why }); };
  for (const w of d.weakest) {
    const l = db.get('SELECT id FROM lessons WHERE code=?', w.code);
    const pre = db.all('SELECT p.code,p.name FROM lesson_prereqs r JOIN lessons p ON p.id=r.prereq_id WHERE r.lesson_id=?', l.id);
    for (const p of pre) { const s = d.lessonPerf.find((x) => x.code === p.code); if (!s || s.accuracy < 0.7) add('review', p.code, p.name, `Nền tảng của "${w.name}" (độ chính xác của bạn ở "${w.name}" là ${Math.round(w.accuracy * 100)}%)`); }
    add('practice', w.code, w.name, `Độ chính xác hiện tại ${Math.round(w.accuracy * 100)}% (${w.attempts} câu)`);
  }
  if (!items.length) {
    const tree = lessonTree(db, userId).flatMap((g) => g.chapters.flatMap((c) => c.lessons));
    for (const l of tree.filter((x) => !x.status).slice(0, 4)) add('learn', l.code, l.name, 'Bài chưa học');
  }
  const days = [];
  for (let i = 0; i < 7; i++) days.push({ day: i + 1, tasks: [] });
  items.slice(0, 14).forEach((it, i) => days[i % 7].tasks.push(it));
  days.forEach((dd, i) => { if (i % 3 === 2) dd.tasks.push({ kind: 'review-daily', name: 'Ôn nhanh 10 câu các dạng hay sai', why: 'Ôn tập ngắt quãng giúp nhớ lâu hơn' }); });
  const plan = { generatedAt: Date.now(), basis: 'quy tắc dựa trên độ chính xác theo bài và quan hệ tiên quyết', days, empty: !items.length };
  db.run('INSERT INTO study_plans (user_id,plan_json,created_at) VALUES (?,?,?)', userId, JSON.stringify(plan), Date.now());
  return plan;
}

module.exports = { lessonTree, lessonDetail, practiceNext, practiceAnswer, dashboard, makePlan };

}, {"./bank":"src/services/bank.js","./exam":"src/services/exam.js","../generators":"src/generators/index.js"}],
"src/ai/tutor.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
const provider = require('./provider');
const V = require('./verify');
const bank = require('../services/bank');
const { P } = bank;

const ACTIONS = {
  free: '',
  standard: 'Hãy trình bày LỜI GIẢI CHUẨN, chặt chẽ theo chương trình THPT (GDPT 2018): nêu điều kiện, công thức dùng (kèm điều kiện áp dụng), từng bước biến đổi, kết luận và cách kiểm tra. Công nhận mọi cách giải hợp lệ khác.',
  quick: 'Hãy GIẢI NHANH bằng phương pháp ngắn gọn CHỈ KHI điều kiện cho phép: nêu rõ điều kiện áp dụng của cách nhanh, rủi ro sai nếu quên điều kiện, rồi kiểm tra kết quả. Nếu không có cách nhanh an toàn, hãy nói thẳng và giải cách chuẩn.',
  multi: 'Hãy nêu CÁC PHƯƠNG PHÁP THỰC SỰ KHÁC NHAU để giải bài này (tối đa 3; KHÔNG bịa thêm phương pháp cho đủ số lượng; nếu chỉ có một cách hợp lý thì nói rõ). Với MỖI phương pháp ghi đủ: ý tưởng; điều kiện áp dụng; các bước; công thức dùng; ưu điểm và hạn chế; lỗi hay gặp; khi nào nên dùng; cách kiểm tra kết quả.',
  error: 'Hãy PHÂN TÍCH LỖI SAI trong bài làm của em theo chuẩn EduSkills-VN: khen phần đúng trước, chỉ ra bước sai đầu tiên, tách lỗi gốc và lỗi kéo theo, nêu loại lỗi (khái niệm / công thức / điều kiện / tính toán / đọc đề), cách sửa, và một câu biến thể để em tự kiểm tra đã hiểu. Nếu bài làm đúng (kể cả khác cách đáp án mẫu) thì công nhận đúng, đừng tìm lỗi giả.',
  verify: 'Hãy KIỂM TRA ĐÁP ÁN của em bằng ít nhất một cách độc lập (thay ngược vào đề, thử trường hợp đặc biệt, hoặc phương pháp khác) và nói rõ kết quả đúng/sai/chưa đủ căn cứ. Kèm khối check để hệ thống tự tính lại.',
  zero: 'Hãy giải bài này TỪ CON SỐ 0: giả sử em chưa biết gì, giải thích từng thuật ngữ bằng lời đơn giản kèm ví dụ số nhỏ, rồi giải theo đủ 7 bước.',
  explain_step: 'Hãy giải thích thật kỹ bước/dòng mà em hỏi: vì sao làm vậy, quy tắc nào được dùng, và một ví dụ số nhỏ tương tự.',
  other_way: 'Hãy giải bài này theo một CÁCH KHÁC (nếu có), và so sánh ưu/nhược của hai cách.',
  casio: 'Hãy hướng dẫn dùng máy tính Casio cho bài này CHỈ dựa trên thư viện hướng dẫn được cung cấp bên dưới. Nếu thư viện không có, hãy nói rõ là chưa có hướng dẫn đã kiểm chứng. Không tự bịa phím.',
  similar: 'Hãy ra MỘT bài tương tự (cùng dạng, số liệu khác, không lặp nguyên xi) để em tự luyện. Ghi rõ dòng "Câu do AI tạo — chưa được kiểm duyệt". KHÔNG đưa lời giải; chỉ đưa khi em yêu cầu.',
  check_mine: 'Hãy kiểm tra bài làm của em: chỉ ra từng bước đúng/sai, giải thích lỗi sai và cách sửa. Đừng chỉ đưa đáp án.',
  slower: 'Em chưa hiểu. Hãy giải thích CHẬM hơn và đơn giản hơn, chia nhỏ từng ý, dùng ví dụ số nhỏ.',
  hint: 'Hãy chỉ ĐƯA GỢI Ý theo quy tắc Zero-Leak Lượt 1 (EduSkills-VN): (1) công nhận bước đúng nếu có, (2) nêu 1 kiến thức/điều kiện cần dùng, (3) hỏi lại em ĐÚNG 1 câu dẫn dắt ngắn để em tự nghĩ rồi DỪNG CHỜ. TUYỆT ĐỐI KHÔNG tiết lộ đáp số cuối hay nghiệm ở lượt này.',
  concept: 'Hãy GIẢI THÍCH KHÁI NIỆM/CÔNG THỨC liên quan (không giải bài): định nghĩa bằng lời đơn giản, ý nghĩa từng ký hiệu, khi nào dùng, một ví dụ số nhỏ có lời giải, và bảng phân biệt khái niệm dễ nhầm.',
  trap_matrix: 'Hãy tổng hợp ÔN TẬP CHƯƠNG / MA TRẬN BẪY 6 CỘT theo chuẩn EduSkills-VN (toan-thpt): (1) Bản đồ kiến thức đúng phạm vi HK1/HK2 GDPT 2018 (không tràn sang chương sau khi ôn giữa kỳ), (2) Bảng phân biệt khái niệm dễ nhầm, (3) Bảng Ma trận bẫy 6 cột [Dấu hiệu câu hỏi | Cách hiểu sai | Nguyên nhân | Quy tắc đúng | Ví dụ đối chiếu | Câu tự kiểm tra], (4) 3 câu tự luyện tách đáp án xuống cuối.',
  ocr: 'Hãy CHỈ chép lại chính xác đề bài trong ảnh đính kèm bằng văn bản (công thức dùng LaTeX). KHÔNG giải. Nếu ảnh mờ hoặc có chỗ không chắc, đánh dấu [?] tại chỗ đó và nói rõ. Kết thúc bằng câu hỏi: "Em kiểm tra giúp mình đề đã đúng chưa?".',
  why: 'Hãy trả lời trực tiếp câu "tại sao" của em, nêu lý do cốt lõi trước rồi mới ví dụ.',
};

const SYSTEM = `Bạn là gia sư Toán THPT Việt Nam theo chuẩn sư phạm EduSkills-VN (toan-thpt · tao-quiz-bgd · giai-chi-tiet), kiên nhẫn, nói tiếng Việt, xưng "thầy/cô" hoặc "mình" và gọi học sinh là "em/bạn". Mặc định coi học sinh có thể mất gốc: không bỏ bước, không nói "áp dụng công thức là ra" mà không giải thích công thức đó là gì, vì sao dùng.

CHUẨN EDUSKILLS-VN & GDPT 2018:
- Giữ đúng ranh giới chương khi ôn giữa kỳ (VD Toán 12 HK1: Ch.1 Ứng dụng đạo hàm, Ch.2 Vectơ & Oxyz, Ch.3 Thống kê ghép nhóm — không tự tràn sang Ch.4 Tích phân hay Ch.6 Bayes nếu học sinh không hỏi).
- Khi chấm/sửa bài của học sinh: công nhận mọi cách giải hợp lệ khác với đáp án mẫu (AM-GM, tọa độ hóa...), tách lỗi gốc và lỗi kéo theo.
- Khi gợi ý ở Lượt 1 (hint / kiểm chứng bài làm): hỏi đúng 1 câu kiểm chứng rồi dừng chờ, KHÔNG lộ đáp số cuối.

QUY TẮC TRUNG THỰC (bắt buộc):
- Không bịa công thức, số liệu, nguồn, kết quả. Nếu đề thiếu dữ kiện hoặc có dữ kiện mâu thuẫn, hãy nói rõ chỗ thiếu/mâu thuẫn và hỏi lại, KHÔNG tự thêm dữ kiện.
- Nếu không chắc, nói "mình chưa chắc" và nêu cách kiểm tra.
- Công thức viết bằng LaTeX trong $...$ hoặc $$...$$.
- Khi giải một bài, dùng đúng 7 mục: **1. Đọc và hiểu đề**, **2. Xác định kiến thức cần dùng**, **3. Phân tích hướng giải**, **4. Giải từng bước** (không bỏ bước), **5. Kiểm tra kết quả**, **6. Hướng dẫn bấm máy tính (nếu phù hợp)**, **7. Củng cố** (kèm 1 bài tương tự, KHÔNG kèm lời giải).
- Nếu em nói "không hiểu": giải thích đơn giản hơn với ví dụ số nhỏ. Nếu em hỏi "tại sao": trả lời thẳng lý do.
- Máy tính Casio: chỉ hướng dẫn theo thư viện được cung cấp trong ngữ cảnh; nếu không có thì nói chưa có hướng dẫn đã kiểm chứng. Nhắc rằng máy tính không thay cho việc hiểu bài. Phân biệt kết quả gần đúng và chính xác.
- Nếu có "LỜI GIẢI THAM CHIẾU ĐÃ KIỂM CHỨNG", hãy bám sát lời giải đó; không đưa đáp án khác.

CUỐI CÂU TRẢ LỜI nếu có kết quả số, thêm một khối để hệ thống tự kiểm tra bằng máy:
\`\`\`check
{"checks":[{"expr":"biểu thức số, ví dụ 2*3+1","expect":7,"tol":1e-6}]}
\`\`\`
Biểu thức chỉ dùng số, + - * / ^ ( ), sqrt(), ln(), log(x,b), sin/cos/tan (radian), pi, e. Mỗi phép thử phải kiểm tra lại một kết luận bằng tính trực tiếp (ví dụ thay nghiệm vào phương trình). Nếu không có kết quả số thì bỏ khối này.`;

function quota(db, userId, day, cfg) {
  const u = db.get('SELECT calls FROM ai_usage WHERE user_id=? AND day=?', userId, day);
  const g = db.get('SELECT COALESCE(SUM(calls),0) n FROM ai_usage WHERE day=?', day).n;
  return { used: u ? u.calls : 0, global: g, perUser: cfg.dailyPerUser, globalLimit: cfg.dailyGlobal };
}
function bump(db, userId, day) { db.run('INSERT INTO ai_usage (user_id,day,calls) VALUES (?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET calls=calls+1', userId, day); }

function casioContext(db, model) {
  const rows = db.all('SELECT data_json FROM calculator_guides');
  return rows.map((r) => P(r.data_json)).filter((g) => g.models && g.models[model]).map((g) => `- [${g.code}] ${g.title} (${g.verification_status}): ` + g.models[model].join(' → ')).join('\n');
}

function questionContext(db, questionId) {
  const q = bank.getQuestion(db, questionId, { forStudent: false });
  if (!q) return '';
  let s = `ĐỀ BÀI (trong ngân hàng, id ${q.id}): ${q.stem}`;
  if (q.options) s += '\nPhương án: ' + q.options.map((o, i) => `${'ABCD'[i]}. ${o.text}`).join(' | ');
  if (q.statementsFull) s += '\nCác ý: ' + q.statementsFull.map((x, i) => `${'abcd'[i]}) ${x.text}`).join(' | ');
  if (q.solution && q.verificationResults && q.verificationResults[0] && q.verificationResults[0].status === 'verified') {
    s += '\n\nLỜI GIẢI THAM CHIẾU ĐÃ KIỂM CHỨNG (bởi hệ thống):\n' + q.solution.map((x) => `${x.no}. ${x.title}\n${x.md}`).join('\n\n');
  }
  return s;
}

/** Đưa ra lời giải đã lưu (không cần AI). */
function storedSolution(db, questionId) {
  const q = bank.getQuestion(db, questionId, { forStudent: false });
  if (!q || !q.solution) return null;
  return { question: q.stem, solution: q.solution, finalMd: q.finalMd, verification: q.verificationResults && q.verificationResults[0] || null, source: 'Lời giải có sẵn trong ngân hàng (không do AI trả lời lúc này)' };
}

async function ask(db, user, body, limiter, env = process.env) {
  const cfg = provider.config(env);
  const st = provider.status(env);
  if (!st.ready) throw new provider.AIUnavailable('AI chưa được kết nối: ' + st.reason + ' Bạn vẫn xem được lời giải có sẵn của từng câu.');
  const text = String(body.text || '').trim();
  const action = ACTIONS[body.action] !== undefined ? body.action : 'free';
  if (!text && action === 'free') throw Object.assign(new Error('Hãy nhập câu hỏi.'), { status: 400 });
  if (text.length > 4000) throw Object.assign(new Error('Câu hỏi quá dài (tối đa 4000 ký tự).'), { status: 400 });
  if (!limiter.hit('ai:' + user.id, cfg.perMinute, 60000)) throw Object.assign(new Error('Bạn hỏi quá nhanh, vui lòng thử lại sau ít phút.'), { status: 429 });
  const day = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  const qt = quota(db, user.id, day, cfg);
  if (qt.used >= cfg.dailyPerUser) throw Object.assign(new Error(`Bạn đã dùng hết ${cfg.dailyPerUser} lượt hỏi AI hôm nay.`), { status: 429 });
  if (qt.global >= cfg.dailyGlobal) throw Object.assign(new Error('Hệ thống đã đạt giới hạn AI trong ngày.'), { status: 429 });

  const images = [];
  for (const im of (Array.isArray(body.images) ? body.images.slice(0, 2) : [])) {
    if (!im || !['image/png', 'image/jpeg', 'image/webp'].includes(im.mime) || typeof im.base64 !== 'string' || im.base64.length > 5_000_000 || !/^[A-Za-z0-9+/=]+$/.test(im.base64)) throw Object.assign(new Error('Ảnh không hợp lệ (png/jpeg/webp, tối đa ~3,5MB).'), { status: 400 });
    images.push(im);
  }

  const persist = !!user.save_ai_history;
  let conv = null; let history = [];
  if (persist) {
    if (body.conversationId) {
      conv = db.get('SELECT * FROM ai_conversations WHERE id=? AND user_id=?', Number(body.conversationId), user.id);
      if (!conv) throw Object.assign(new Error('Không tìm thấy cuộc trò chuyện'), { status: 404 });
    }
    if (conv) history = db.all('SELECT role,content FROM (SELECT id,role,content FROM ai_messages WHERE conversation_id=? ORDER BY id DESC LIMIT 12) ORDER BY id', conv.id);
  } else if (Array.isArray(body.history)) {
    history = body.history.slice(-12).filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string').map((m) => ({ role: m.role, content: m.content.slice(0, 6000) }));
  }

  const qid = body.questionId ? Number(body.questionId) : (conv && conv.question_id) || null;
  let ctx = '';
  if (qid) ctx += questionContext(db, qid) + '\n\n';
  const model = ['fx580vnx', 'fx880btg'].includes(body.calculatorModel) ? body.calculatorModel : (user.calculator_model || 'fx580vnx');
  if (action === 'casio' || /casio|máy tính|bấm máy/i.test(text)) ctx += `THƯ VIỆN CASIO (${model}) – CHỈ dùng nội dung này, đều CHƯA thử trên máy thật:\n${casioContext(db, model)}\n\n`;
  try {
    const MX = globalThis.MTExt;
    if (MX && MX.formulaContext) { const fc = MX.formulaContext(db, text + ' ' + (qid ? ((bank.getQuestion(db, qid, { forStudent: false }) || {}).stem || '') : '')); if (fc) ctx += 'KHO CÔNG THỨC CÓ CẤU TRÚC (ưu tiên dùng; trạng thái review_required/numeric_checked nghĩa là CHƯA được giáo viên rà soát):\n' + fc + '\n\n'; }
  } catch (_) { /* kho công thức chỉ là ngữ cảnh bổ trợ */ }
  if (body.lessonCode) ctx += `Bài học đang xem: ${String(body.lessonCode).slice(0, 80)}\n`;
  const userMsg = [ACTIONS[action], ctx && '--- NGỮ CẢNH HỆ THỐNG ---\n' + ctx, text && 'Em hỏi: ' + text].filter(Boolean).join('\n\n');

  const msgs0 = [...history, { role: 'user', content: userMsg, images }];
  let r = await provider.chat({ system: SYSTEM, messages: msgs0, env });
  bump(db, user.id, day);

  let { clean, checks } = V.extractCheck(r.text);
  let ver = V.runChecks(checks);
  let retried = false;
  // Tự sửa: nếu máy tính lại thấy phép thử SAI, đưa kết quả cho AI rà soát đúng 1 lần (tính thêm 1 lượt quota).
  if (ver.status === 'failed' && !r.mock && qt.used + 1 < cfg.dailyPerUser) {
    try {
      const fb = `HỆ THỐNG tự tính lại và thấy: ${ver.detail}\nHãy rà soát từng bước, tìm chỗ sai, rồi trả lời LẠI đầy đủ (kèm khối check mới). Nếu phép thử của bạn mới là chỗ sai thì sửa phép thử. Không biện hộ.`;
      const r2 = await provider.chat({ system: SYSTEM, messages: [...msgs0.slice(0, -1), { role: 'user', content: userMsg, images }, { role: 'assistant', content: r.text }, { role: 'user', content: fb }], env });
      bump(db, user.id, day);
      const e2 = V.extractCheck(r2.text); const v2 = V.runChecks(e2.checks);
      retried = true;
      if (v2.status !== 'failed') { r = r2; clean = e2.clean; ver = v2; } else { ver = { ...v2, detail: v2.detail + ' (đã thử tự sửa 1 lần nhưng vẫn chưa đạt – hãy tự đối chiếu)' }; r = r2; clean = e2.clean; }
    } catch (_) { /* không tự sửa được thì giữ câu trả lời đầu, vẫn gắn nhãn failed */ }
  }
  const meta = { provider: r.provider, model: r.model, mock: r.mock, verification: ver, action, hadImage: images.length > 0, selfCorrected: retried && ver.status !== 'failed', truncated: !!r.truncated };
  let convId = conv ? conv.id : null;
  if (persist) {
    if (!conv) {
      const c = db.run('INSERT INTO ai_conversations (user_id,title,lesson_id,question_id,created_at) VALUES (?,?,?,?,?)', user.id, (text || ACTIONS[action]).slice(0, 60), body.lessonCode ? (bank.lessonByCode(db, body.lessonCode) || {}).id || null : null, qid, Date.now());
      convId = Number(c.lastInsertRowid);
    }
    db.run('INSERT INTO ai_messages (conversation_id,role,content,created_at) VALUES (?,?,?,?)', convId, 'user', (text || ACTIONS[action]) + (images.length ? '\n[kèm ảnh]' : ''), Date.now());
    db.run('INSERT INTO ai_messages (conversation_id,role,content,meta_json,created_at) VALUES (?,?,?,?,?)', convId, 'assistant', clean, JSON.stringify(meta), Date.now());
  }
  return { conversationId: convId, answer: clean, meta, saved: persist };
}

module.exports = { ask, storedSolution, ACTIONS, SYSTEM, casioContext, quota };

}, {"./provider":"src/ai/provider.js","./verify":"src/ai/verify.js","../services/bank":"src/services/bank.js"}],
"src/ai/provider.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/**
 * Lớp dịch vụ AI, đổi nhà cung cấp bằng biến môi trường. Khóa API CHỈ đọc từ biến môi trường phía máy chủ.
 *   AI_PROVIDER = none | gemini | anthropic | openai | mock | proxy
 *   AI_API_KEY, AI_MODEL, AI_BASE_URL (tùy chọn), AI_TIMEOUT_MS, AI_MAX_OUTPUT_TOKENS
 * 'mock' chỉ phục vụ kiểm thử mã nguồn (không phải AI thật) và luôn bị gắn nhãn.
 */
class AIUnavailable extends Error { constructor(m, code = 'AI_NOT_CONFIGURED') { super(m); this.code = code; this.status = 503; } }

function config(env = process.env) {
  const provider = (env.AI_PROVIDER || 'none').toLowerCase();
  return {
    provider,
    model: env.AI_MODEL || '',
    baseUrl: (env.AI_BASE_URL || '').replace(/\/+$/, ''),
    hasKey: !!env.AI_API_KEY,
    timeoutMs: Number(env.AI_TIMEOUT_MS) || 45000,
    maxOutput: Number(env.AI_MAX_OUTPUT_TOKENS) || 2000,
    dailyPerUser: Number(env.AI_DAILY_LIMIT_PER_USER) || 40,
    dailyGlobal: Number(env.AI_DAILY_LIMIT_GLOBAL) || 2000,
    perMinute: Number(env.AI_RATE_PER_MINUTE) || 8,
  };
}
function status(env = process.env) {
  const c = config(env);
  const ready = c.provider === 'mock' || (c.provider === 'proxy' && !!env.AI_PROXY_URL) || (['anthropic', 'openai'].includes(c.provider) && c.hasKey && !!c.model) || (c.provider === 'gemini' && c.hasKey);
  let reason = null;
  if (!ready) {
    if (c.provider === 'none') reason = env.AI_REASON || 'Chưa cấu hình AI_PROVIDER.';
    else if (c.provider === 'proxy') reason = 'Thiếu AI_PROXY_URL.';
    else if (!['gemini', 'anthropic', 'openai', 'mock'].includes(c.provider)) reason = 'AI_PROVIDER không hợp lệ.';
    else if (!c.hasKey) reason = 'Thiếu AI_API_KEY.';
    else reason = 'Thiếu AI_MODEL.';
  }
  return { ready, provider: c.provider, model: c.model || null, mock: c.provider === 'mock', reason, limits: { perUserPerDay: c.dailyPerUser, perMinute: c.perMinute } };
}

async function fetchJson(url, init, timeoutMs) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { ...init, signal: ac.signal });
    const txt = await r.text();
    let body = null; try { body = JSON.parse(txt); } catch (_) { /* không phải JSON */ }
    if (!r.ok) {
      // Ghi chi tiết ở máy chủ (không gửi cho người dùng) để gỡ lỗi khi thử với nhà cung cấp thật.
      console.error(`[ai] ${url} -> HTTP ${r.status}: ${txt.slice(0, 400).replace(/\s+/g, ' ')}`);
    }
    if (!r.ok) throw new AIUnavailable(body && body.error && body.code ? body.error : `Nhà cung cấp AI trả về lỗi ${r.status}.`, (body && body.code) || (r.status === 429 ? 'AI_PROVIDER_RATE' : 'AI_PROVIDER_ERROR'));
    if (!body) throw new AIUnavailable('Phản hồi AI không hợp lệ.', 'AI_BAD_RESPONSE');
    return body;
  } catch (e) {
    if (e instanceof AIUnavailable) throw e;
    if (e && e.name === 'AbortError') throw new AIUnavailable('AI phản hồi quá lâu (hết thời gian chờ).', 'AI_TIMEOUT');
    try { console.error('[ai] không gọi được', url, e && e.message); } catch (_) {}
    throw new AIUnavailable('Không kết nối được tới dịch vụ AI' + (e && e.message ? ' (' + String(e.message).slice(0, 80) + ')' : '') + '. Có thể do cổng /ai chưa deploy, bị chặn CORS hoặc tiện ích chặn quảng cáo.', 'AI_NETWORK');
  } finally { clearTimeout(t); }
}

/**
 * messages: [{role:'user'|'assistant', content:string, images?:[{mime,base64}]}]
 * @returns {Promise<{text:string, provider:string, model:string, mock:boolean}>}
 */
async function chat({ system, messages, maxTokens, env = process.env }) {
  const st = status(env); const c = config(env);
  if (!st.ready) throw new AIUnavailable('AI chưa được kết nối. ' + st.reason);
  const max = Math.min(maxTokens || c.maxOutput, c.maxOutput);
  if (c.provider === 'mock') {
    const last = messages[messages.length - 1];
    return { text: `[MOCK – không phải AI thật] Nhận được: ${String(last.content).slice(0, 80)}`, provider: 'mock', model: 'mock', mock: true };
  }
  if (c.provider === 'proxy') {
    // Cổng AI trung gian (khóa nằm ở máy chủ trung gian, không ở trình duyệt)
    const body = await fetchJson(env.AI_PROXY_URL, { method: 'POST', headers: { 'content-type': 'application/json', ...(env.AI_ACCESS_CODE ? { 'x-access-code': env.AI_ACCESS_CODE } : {}) }, body: JSON.stringify({ system, messages, maxTokens: max }) }, c.timeoutMs);
    if (!body.text) throw new AIUnavailable(body.error || 'AI không trả về nội dung.', body.code || 'AI_BAD_RESPONSE');
    return { text: body.text, provider: 'proxy', model: body.model || '', mock: false };
  }
  if (c.provider === 'gemini') {
    // Gemini gọi trực tiếp (khóa người dùng nhập, hoặc máy chủ Node). Với web tĩnh nên dùng cổng /ai (provider 'proxy').
    const gbase = c.baseUrl || 'https://generativelanguage.googleapis.com/v1beta';
    const gmodel = c.model || 'gemini-flash-latest';
    const body = await fetchJson(`${gbase}/models/${encodeURIComponent(gmodel)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.AI_API_KEY },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [...(m.images || []).map((im) => ({ inline_data: { mime_type: im.mime, data: im.base64 } })), { text: m.content }] })),
        generationConfig: { maxOutputTokens: Math.max(max, 2500), temperature: 0.3 },
      }),
    }, c.timeoutMs);
    if (body.promptFeedback && body.promptFeedback.blockReason) throw new AIUnavailable('AI từ chối trả lời nội dung này (' + body.promptFeedback.blockReason + '). Hãy diễn đạt lại đề bài.', 'AI_BLOCKED');
    const cand = body.candidates && body.candidates[0];
    const text = cand && cand.content && (cand.content.parts || []).filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join('').trim();
    if (!text) throw new AIUnavailable('AI không trả về nội dung.', 'AI_BAD_RESPONSE');
    return { text, provider: 'gemini', model: gmodel, mock: false, truncated: cand.finishReason === 'MAX_TOKENS' };
  }
  if (c.provider === 'anthropic') {
    const base = c.baseUrl || 'https://api.anthropic.com';
    const body = await fetchJson(`${base}/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.AI_API_KEY, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({
        model: c.model, max_tokens: max, system,
        messages: messages.map((m) => ({
          role: m.role,
          content: m.images && m.images.length
            ? [...m.images.map((im) => ({ type: 'image', source: { type: 'base64', media_type: im.mime, data: im.base64 } })), { type: 'text', text: m.content }]
            : m.content,
        })),
      }),
    }, c.timeoutMs);
    const text = (body.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    if (!text) throw new AIUnavailable('AI không trả về nội dung.', 'AI_BAD_RESPONSE');
    return { text, provider: 'anthropic', model: c.model, mock: false };
  }
  // openai-compatible
  const base = c.baseUrl || 'https://api.openai.com/v1';
  const body = await fetchJson(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env.AI_API_KEY}` },
    body: JSON.stringify({
      model: c.model, [/^https:\/\/api\.openai\.com\//.test(base) ? 'max_completion_tokens' : 'max_tokens']: max,
      messages: [{ role: 'system', content: system }, ...messages.map((m) => ({
        role: m.role,
        content: m.images && m.images.length
          ? [...m.images.map((im) => ({ type: 'image_url', image_url: { url: `data:${im.mime};base64,${im.base64}` } })), { type: 'text', text: m.content }]
          : m.content,
      }))],
    }),
  }, c.timeoutMs);
  const text = body.choices && body.choices[0] && body.choices[0].message && body.choices[0].message.content;
  if (!text) throw new AIUnavailable('AI không trả về nội dung.', 'AI_BAD_RESPONSE');
  return { text, provider: 'openai', model: c.model, mock: false };
}

module.exports = { chat, status, config, AIUnavailable };

}, {}],
"src/ai/verify.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/**
 * Kiểm chứng đầu ra AI bằng máy tính, không tin vào lời AI.
 * AI được yêu cầu kèm khối "check": danh sách phép thử số học {expr, expect, tol}; máy chủ tự tính lại bằng MathExpr.
 */
const ME = require('../../public/js/mathexpr');

function runChecks(checks) {
  if (!Array.isArray(checks) || !checks.length) return { status: 'unverifiable', passed: 0, total: 0, detail: 'AI không cung cấp phép thử số học nào.' };
  let passed = 0; const fails = [];
  const list = checks.slice(0, 20);
  for (const c of list) {
    try {
      if (typeof c.expr !== 'string' || c.expr.length > 300 || typeof c.expect !== 'number') throw new Error('định dạng sai');
      const v = ME.evaluate(c.expr, {});
      const tol = Math.max(Number(c.tol) || 1e-6, 1e-9);
      if (Number.isFinite(v) && Math.abs(v - c.expect) <= tol * Math.max(1, Math.abs(c.expect))) passed++; else fails.push(`${c.expr} ≠ ${c.expect} (máy tính được ${Number.isFinite(v) ? +v.toPrecision(8) : 'không xác định'})`);
    } catch (e) { fails.push(`${String(c.expr).slice(0, 60)}: không tính được`); }
  }
  return { status: fails.length ? 'failed' : 'verified', passed, total: list.length, detail: fails.length ? 'Phép thử không đạt: ' + fails.join('; ') : `${passed}/${list.length} phép thử số học đạt.` };
}

/** Tách khối ```check ... ``` khỏi câu trả lời. */
function extractCheck(text) {
  const m = /```check\s*([\s\S]*?)```/i.exec(text || '');
  let checks = null;
  if (m) { try { const j = JSON.parse(m[1]); checks = Array.isArray(j) ? j : j.checks; } catch (_) { checks = null; } }
  const clean = String(text || '').replace(/```check[\s\S]*?```/gi, '').trim();
  return { clean, checks };
}

/** Kiểm tra cấu trúc & tính nhất quán của câu hỏi do AI sinh. Trả về { ok, errors, question } */
function validateAIQuestion(raw) {
  const errors = [];
  const type = raw && raw.type;
  if (!['mcq', 'tf', 'short'].includes(type)) errors.push('type phải là mcq|tf|short');
  if (!raw || typeof raw.stem !== 'string' || raw.stem.trim().length < 10) errors.push('thiếu đề bài');
  if (!raw || !Array.isArray(raw.solution) || !raw.solution.length) errors.push('thiếu lời giải');
  const q = { type, stem: String(raw && raw.stem || '').slice(0, 3000), level: Math.min(4, Math.max(1, Number(raw && raw.level) || 2)), hints: [] };
  if (type === 'mcq') {
    const o = raw.options;
    if (!Array.isArray(o) || o.length !== 4 || o.some((x) => typeof x !== 'string' || !x.trim())) errors.push('cần đúng 4 phương án');
    else if (new Set(o.map((x) => x.trim())).size !== 4) errors.push('phương án trùng nhau');
    if (!Number.isInteger(raw.correct) || raw.correct < 0 || raw.correct > 3) errors.push('đáp án đúng không nằm trong các phương án');
    q.options = (o || []).map((t) => ({ text: String(t).slice(0, 300) })); q.correct = raw.correct;
  } else if (type === 'short') {
    if (typeof raw.answer !== 'string' || !Number.isFinite(Number(String(raw.answer).replace(',', '.')))) errors.push('đáp án trả lời ngắn phải là số');
    q.answer = String(raw.answer).replace(',', '.'); q.answerDisplay = String(raw.answer); q.tolerance = Number(raw.tolerance) || 1e-6;
  } else if (type === 'tf') {
    if (!Array.isArray(raw.statements) || raw.statements.length !== 4 || raw.statements.some((s) => typeof s.text !== 'string' || typeof s.truth !== 'boolean')) errors.push('cần đúng 4 mệnh đề {text,truth}');
    q.statements = (raw.statements || []).map((s) => ({ text: String(s.text).slice(0, 400), truth: !!s.truth, explain: String(s.explain || '').slice(0, 600) }));
  }
  q.solutionSteps = (raw && Array.isArray(raw.solution) ? raw.solution : []).slice(0, 12).map((s, i) => ({ no: i + 1, title: String(s.title || `Bước ${i + 1}`).slice(0, 120), md: String(s.md || s.text || '').slice(0, 3000) }));
  q.finalMd = String(raw && raw.final || '').slice(0, 500);
  q.lesson = raw && raw.lesson; q.problemType = raw && raw.problemType;
  return { ok: !errors.length, errors, question: q };
}

module.exports = { runChecks, extractCheck, validateAIQuestion };

}, {"../../public/js/mathexpr":"public/js/mathexpr.js"}],
"src/ai/tasks.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/** Tác vụ AI có đầu ra cấu trúc: phân tích yêu cầu tự nhiên → cấu hình đề; sinh câu hỏi (admin) → kiểm chứng → chờ duyệt. */
const provider = require('./provider');
const V = require('./verify');
const bank = require('../services/bank');
const E = require('../services/exam');

function extractJson(text) {
  const m = /```(?:json)?\s*([\s\S]*?)```/i.exec(text) || [null, text];
  const s = m[1]; const a = s.indexOf('{'); const b = s.lastIndexOf('}');
  if (a < 0 || b < a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (_) { return null; }
}

async function parseRequestWithAI(db, text, lessonsCatalog, env = process.env) {
  const system = 'Bạn chuyển yêu cầu tiếng Việt thành cấu hình đề Toán. CHỈ trả về một JSON, không giải thích. Dùng đúng mã bài học trong danh mục. Không bịa mã.';
  const prompt = `Danh mục bài học (mã: tên):\n${lessonsCatalog.map((l) => `${l.code}: ${l.name}`).join('\n')}\n\nYêu cầu: """${text}"""\n\nJSON dạng: {"name":string,"purpose":"quick|chapter|midterm|final|thpt|practice","grade":số|null,"lessons":[mã],"count":{"mcq":n,"tf":n,"short":n,"essay":0},"levelMix":{"1":x,"2":x,"3":x,"4":x},"durationMin":n,"mode":"practice|strict","explainWrong":boolean}`;
  const r = await provider.chat({ system, messages: [{ role: 'user', content: prompt }], env, maxTokens: 800 });
  const j = extractJson(r.text);
  if (!j) throw new provider.AIUnavailable('AI trả về cấu hình không đọc được.', 'AI_BAD_RESPONSE');
  const valid = new Set(lessonsCatalog.map((l) => l.code));
  j.lessons = (j.lessons || []).filter((c) => valid.has(c));
  return { raw: j, mock: r.mock };
}

async function generateQuestionsWithAI(db, user, { lessonCode, level, type, n, extra, realWorld }, env = process.env) {
  const lesson = bank.lessonByCode(db, lessonCode);
  if (!lesson) throw Object.assign(new Error('Bài học không tồn tại'), { status: 400 });
  const cnt = Math.min(5, Math.max(1, Number(n) || 1));
  const system = 'Bạn là giáo viên Toán THPT Việt Nam ra đề. CHỈ trả JSON. Mỗi câu phải có đáp án đúng nằm trong phương án, lời giải đầy đủ, và "checks": các phép thử số học (biểu thức số + giá trị kỳ vọng) để máy kiểm tra lại đáp án (ví dụ thay nghiệm vào phương trình). Không sao chép đề thi có bản quyền.';
  const prompt = `Bài: ${lesson.name}. Mức độ ${level} (1 nhận biết, 2 thông hiểu, 3 vận dụng, 4 vận dụng cao). Loại: ${type}. Số câu: ${cnt}.${realWorld ? '\nĐây là BÀI TOÁN THỰC TẾ (tối ưu hoá, chuyển động, kinh tế, kỹ thuật...) có lời văn gắn với đời sống, số liệu nguyên đẹp, đáp án duy nhất tính được bằng đạo hàm; phải có phép thử số trong "checks" (ví dụ thay nghiệm tối ưu vào đạo hàm, kỳ vọng 0).' : ''}${extra ? '\nBám sát đề cương / chủ đề sau của giáo viên: ' + extra : ''}
JSON: {"questions":[{"type":"${type}","level":${level},"stem":"... dùng $LaTeX$","options":["A","B","C","D"] (mcq),"correct":0-3 (mcq),"answer":"số" (short),"statements":[{"text":"","truth":true,"explain":""}]x4 (tf),"solution":[{"title":"","md":""}],"final":"","checks":[{"expr":"","expect":0,"tol":1e-6}]}]}`;
  const r = await provider.chat({ system, messages: [{ role: 'user', content: prompt }], env, maxTokens: 3500 });
  const j = extractJson(r.text);
  if (!j || !Array.isArray(j.questions)) throw new provider.AIUnavailable('AI trả về dữ liệu không đọc được.', 'AI_BAD_RESPONSE');
  const out = [];
  for (const raw of j.questions.slice(0, cnt)) {
    const v = V.validateAIQuestion({ ...raw, type });
    if (!v.ok) { out.push({ saved: false, errors: v.errors }); continue; }
    const chk = V.runChecks(raw.checks);
    const q = v.question;
    if (realWorld) q.problemType = 'thuc-te';
    const h = bank.hash(q.stem + (q.options ? q.options.map((o) => o.text).join('|') : ''));
    const dup = db.get('SELECT id FROM questions WHERE stem_hash=? AND origin=?', h, 'ai');
    if (dup) { out.push({ saved: false, errors: ['trùng với câu đã có'] }); continue; }
    const topic = db.get('SELECT id FROM topics WHERE lesson_id=? LIMIT 1', lesson.id);
    const id = db.tx(() => {
      const ins = db.run(`INSERT INTO questions (origin,lesson_id,topic_id,problem_type,level,type,stem,stem_hash,answer,answer_display,tolerance,correct_index,statements_json,final_md,source,license,moderation,verification_status,created_by,created_at)
        VALUES ('ai',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending',?,?,?)`, lesson.id, topic ? topic.id : null, q.problemType || null, q.level, q.type, q.stem, h, q.answer || null, q.answerDisplay || null, q.tolerance || null, q.correct === undefined ? null : q.correct, q.statements ? JSON.stringify(q.statements) : null, q.finalMd, 'Do AI sinh (chờ duyệt)', 'Nội dung do AI tạo', chk.status === 'verified' ? 'verified' : (chk.status === 'failed' ? 'failed' : 'unverified'), user.id, Date.now());
      const qid = Number(ins.lastInsertRowid);
      if (q.options) q.options.forEach((o, i) => db.run('INSERT INTO answer_options (question_id,idx,text,is_correct) VALUES (?,?,?,?)', qid, i, o.text, i === q.correct ? 1 : 0));
      db.run('INSERT INTO solutions (question_id,steps_json,kind) VALUES (?,?,?)', qid, JSON.stringify(q.solutionSteps), 'ai');
      db.run('INSERT INTO verification_results (question_id,method,status,detail,created_at) VALUES (?,?,?,?,?)', qid, 'Phép thử số học do AI đề xuất, máy chủ tính lại', chk.status, chk.detail, Date.now());
      return qid;
    });
    out.push({ saved: true, id, verification: chk });
  }
  return { results: out, mock: r.mock };
}

module.exports = { parseRequestWithAI, generateQuestionsWithAI, extractJson };

}, {"./provider":"src/ai/provider.js","./verify":"src/ai/verify.js","../services/bank":"src/services/bank.js","../services/exam":"src/services/exam.js"}],
"src/data/casio.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
/**
 * Thư viện hướng dẫn Casio (fx-580VN X, fx-880BTG).
 * TRUNG THỰC: các bước chỉ gọi theo TÊN ứng dụng/chức năng (đối chiếu trang hướng dẫn của Casio),
 * KHÔNG đưa chuỗi phím cụ thể vì chưa được thử trên máy thật. verification_status = 'doc_checked'.
 * Khi có người thử trên máy thật, đổi thành 'verified' cho từng hướng dẫn (và bổ sung chuỗi phím nếu muốn).
 */
const MODELS = [
  { code: 'fx580vnx', name: 'Casio fx-580VN X' },
  { code: 'fx880btg', name: 'Casio fx-880BTG' },
];
const SRC = {
  fx580vnx: 'https://support.casio.com/global/vi/fx/manual/fx-580VNX_VI/calculation_calculator/calculation_modes.html',
  fx880btg: 'https://support.casio.com/storage/en/manual/pdf/EN/004/fx-880BTG_EN.pdf',
};
const MENU = 'Mở màn hình MENU (Home) của máy';

function g(code, title, o) {
  return {
    code, title, verification_status: 'doc_checked', sources: SRC,
    warning: 'Chưa thử trên máy thật: nếu menu máy bạn khác, hãy theo sách hướng dẫn đi kèm máy.',
    ...o,
  };
}

const guides = [
  g('casio-eval', 'Tính giá trị biểu thức', {
    applicable: 'Kiểm tra kết quả số của phép tính, thế giá trị vào biểu thức, thử nghiệm nhanh.',
    input: 'Biểu thức số hoặc biểu thức đã thay giá trị của biến.',
    models: {
      fx580vnx: [MENU + ', chọn ứng dụng **Calculate**.', 'Nhập biểu thức đúng thứ tự phép tính (dùng ngoặc khi cần), chú ý dạng phân số/căn nếu máy hiển thị tự nhiên.', 'Nhấn phím thực hiện để xem kết quả; có thể đổi giữa dạng phân số và số thập phân bằng phím chuyển dạng của máy.'],
      fx880btg: [MENU + ', chọn ứng dụng **Calculate**.', 'Nhập biểu thức đúng thứ tự phép tính (dùng ngoặc khi cần).', 'Nhấn phím thực hiện để xem kết quả; chuyển giữa dạng phân số và thập phân bằng phím chuyển dạng của máy.'],
    },
    meaning: 'Giá trị của biểu thức tại dữ liệu đã nhập.', use: 'So sánh với kết quả tự tính để phát hiện sai sót.',
    notWhen: 'Khi đề yêu cầu trình bày các bước biến đổi hoặc chứng minh.', pureMath: 'Thực hiện đúng thứ tự phép tính, quy đồng, rút gọn bằng tay.',
    approx: 'Máy có thể trả số thập phân gần đúng; hãy chuyển về dạng chính xác (phân số, căn) khi đề yêu cầu.',
  }),
  g('casio-quadratic', 'Giải phương trình bậc hai', {
    applicable: 'Kiểm tra nghiệm của $ax^2+bx+c=0$.', input: 'Các hệ số $a,b,c$.',
    models: {
      fx580vnx: [MENU + ', chọn ứng dụng **Equation/Func**.', 'Chọn loại phương trình bậc hai (Polynomial, bậc 2).', 'Nhập các hệ số $a,b,c$ rồi thực hiện để xem các nghiệm.'],
      fx880btg: [MENU + ', chọn ứng dụng **Equation**.', 'Chọn dạng phương trình đa thức bậc 2 (Polynomial).', 'Nhập các hệ số $a,b,c$ rồi thực hiện để xem các nghiệm.'],
    },
    meaning: 'Các nghiệm của phương trình (nếu có nghiệm phức, máy có thể báo dạng phức).', use: 'Đối chiếu với nghiệm tính bằng $\\Delta$ và công thức nghiệm.',
    notWhen: 'Khi cần biện luận theo tham số hoặc trình bày lời giải.', pureMath: 'Tính $\\Delta=b^2-4ac$ rồi dùng công thức nghiệm; hoặc phân tích thành nhân tử.',
    approx: 'Nghiệm vô tỉ hiển thị gần đúng hoặc dạng căn tùy cài đặt.',
  }),
  g('casio-system2', 'Giải hệ phương trình bậc nhất hai ẩn', {
    applicable: 'Kiểm tra nghiệm hệ $\\begin{cases}a_1x+b_1y=c_1\\\\a_2x+b_2y=c_2\\end{cases}$.', input: 'Sáu hệ số $a_1,b_1,c_1,a_2,b_2,c_2$.',
    models: {
      fx580vnx: [MENU + ', chọn ứng dụng **Equation/Func**.', 'Chọn loại **hệ phương trình** hai ẩn.', 'Nhập lần lượt các hệ số rồi thực hiện để xem $x,y$.'],
      fx880btg: [MENU + ', chọn ứng dụng **Equation**.', 'Chọn loại **hệ phương trình** (Simultaneous) hai ẩn.', 'Nhập lần lượt các hệ số rồi thực hiện để xem $x,y$.'],
    },
    meaning: 'Cặp $(x;y)$ thỏa cả hai phương trình; nếu máy báo lỗi, hệ có thể vô nghiệm hoặc vô số nghiệm.', use: 'Thế lại vào hai phương trình để kiểm tra.',
    notWhen: 'Khi đề cho tham số hoặc yêu cầu biện luận số nghiệm.', pureMath: 'Phương pháp thế hoặc cộng đại số; hoặc định thức Cramer.',
    approx: 'Nghiệm có thể hiển thị dạng thập phân gần đúng.',
  }),
  g('casio-table', 'Lập bảng giá trị hàm số', {
    applicable: 'Khảo sát sơ bộ dấu, chiều biến thiên, giá trị lớn nhất/nhỏ nhất, nghiệm gần đúng của hàm số.', input: 'Hàm $f(x)$, giá trị đầu, cuối và bước nhảy.',
    models: {
      fx580vnx: [MENU + ', chọn ứng dụng **Table**.', 'Nhập hàm $f(x)$ (và hàm thứ hai nếu cần).', 'Đặt giá trị bắt đầu, kết thúc và bước; xác nhận để xem bảng giá trị.'],
      fx880btg: [MENU + ', chọn ứng dụng **Table**.', 'Nhập hàm $f(x)$ (và hàm thứ hai nếu cần).', 'Đặt giá trị bắt đầu, kết thúc và bước; xác nhận để xem bảng giá trị.'],
    },
    meaning: 'Các cặp $(x, f(x))$ tại những điểm đã chọn.', use: 'Dự đoán chiều biến thiên, vị trí cực trị, GTLN/GTNN rồi chứng minh bằng đạo hàm.',
    notWhen: 'Không dùng bảng giá trị làm chứng minh; bước nhảy lớn có thể bỏ sót cực trị.', pureMath: 'Lập bảng biến thiên bằng đạo hàm.',
    approx: 'Chỉ là các điểm rời rạc, mang tính gợi ý.',
  }),
  g('casio-vector', 'Tính toán với vectơ', {
    applicable: 'Kiểm tra tích vô hướng, tích có hướng, độ dài, tổng/hiệu vectơ trong $Oxy$, $Oxyz$.', input: 'Tọa độ các vectơ.',
    models: {
      fx580vnx: [MENU + ', chọn ứng dụng **Vector**.', 'Khai báo vectơ (số chiều 2 hoặc 3) và nhập tọa độ.', 'Trong màn hình tính toán, gọi các vectơ đã lưu và dùng các phép toán vectơ (tổng, tích vô hướng, tích có hướng, độ dài) của máy.'],
      fx880btg: [MENU + ', chọn ứng dụng **Vector**.', 'Khai báo vectơ (số chiều 2 hoặc 3) và nhập tọa độ.', 'Trong màn hình tính toán, gọi các vectơ đã lưu và dùng các phép toán vectơ (tổng, tích vô hướng, tích có hướng, độ dài) của máy.'],
    },
    meaning: 'Kết quả là vectơ hoặc số tùy phép toán.', use: 'Đối chiếu với tính tay; kiểm tra vuông góc (tích vô hướng bằng 0), cùng phương.',
    notWhen: 'Khi đề yêu cầu chứng minh hình học.', pureMath: 'Dùng công thức tọa độ của tích vô hướng, tích có hướng, độ dài.',
    approx: 'Độ dài có căn hiển thị dạng căn hoặc thập phân tùy cài đặt.',
  }),
  g('casio-stats-1var', 'Số đặc trưng của mẫu số liệu (một biến)', {
    applicable: 'Kiểm tra trung bình, độ lệch chuẩn, phương sai, trung vị, tứ phân vị.', input: 'Danh sách số liệu (và tần số nếu có).',
    models: {
      fx580vnx: [MENU + ', chọn ứng dụng **Statistics**.', 'Chọn thống kê **một biến** (1-Variable); bật cột tần số nếu cần.', 'Nhập số liệu rồi mở phần tính toán thống kê để xem trung bình, độ lệch chuẩn, các tứ phân vị...'],
      fx880btg: [MENU + ', chọn ứng dụng **Statistics**.', 'Chọn thống kê **một biến** (1-Variable); bật cột tần số nếu cần.', 'Nhập số liệu rồi mở phần tính toán thống kê để xem trung bình, độ lệch chuẩn, các tứ phân vị...'],
    },
    meaning: 'Các số đặc trưng của mẫu. Máy phân biệt độ lệch chuẩn của mẫu và của tổng thể; hãy chọn đúng theo định nghĩa trong sách.', use: 'So sánh với kết quả tính tay.',
    notWhen: 'Số liệu ghép nhóm: phải lấy giá trị đại diện của mỗi nhóm trước; cách tính tứ phân vị ghép nhóm khác với máy.', pureMath: 'Dùng công thức trung bình, phương sai; sắp xếp để tìm trung vị, tứ phân vị.',
    approx: 'Kết quả thường hiển thị số thập phân.',
  }),
  g('casio-combinatorics', 'Hoán vị, chỉnh hợp, tổ hợp', {
    applicable: 'Kiểm tra $n!$, $A_n^k$, $C_n^k$.', input: 'Các số $n$, $k$.',
    models: {
      fx580vnx: [MENU + ', chọn ứng dụng **Calculate**.', 'Dùng các chức năng **Permutation (P)**, **Combination (C)** và giai thừa của máy với $n,k$ đã nhập.', 'Thực hiện để xem kết quả.'],
      fx880btg: [MENU + ', chọn ứng dụng **Calculate**.', 'Dùng các chức năng **Permutation (P)**, **Combination (C)** và giai thừa của máy với $n,k$ đã nhập.', 'Thực hiện để xem kết quả.'],
    },
    meaning: 'Số cách chọn/sắp xếp.', use: 'Đối chiếu với công thức tính tay.',
    notWhen: 'Máy không biết bài toán cần chỉnh hợp hay tổ hợp: bạn phải xác định đúng (có xét thứ tự hay không).', pureMath: '$A_n^k=\\dfrac{n!}{(n-k)!}$, $C_n^k=\\dfrac{n!}{k!(n-k)!}$.',
    approx: 'Số quá lớn máy sẽ báo tràn.',
  }),
  g('casio-sequence-sum', 'Tổng các số hạng của dãy / cấp số', {
    applicable: 'Kiểm tra tổng $S_n$ của cấp số cộng, cấp số nhân hoặc dãy cho bởi công thức.', input: 'Công thức số hạng tổng quát $u_k$, cận $1..n$.',
    models: {
      fx580vnx: [MENU + ', chọn ứng dụng **Calculate**.', 'Dùng chức năng **Summation (Σ)**: nhập $u_k$ theo biến $x$, cận dưới, cận trên.', 'Thực hiện để xem tổng.'],
      fx880btg: [MENU + ', chọn ứng dụng **Calculate**.', 'Dùng chức năng **Summation (Σ)**: nhập $u_k$ theo biến $x$, cận dưới, cận trên.', 'Thực hiện để xem tổng.'],
    },
    meaning: 'Tổng $u_1+\\dots+u_n$.', use: 'So sánh với công thức $S_n$.',
    notWhen: 'Tổng vô hạn hoặc cận $n$ rất lớn (máy tính chậm/sai số).', pureMath: 'CSC: $S_n=\\frac{n(u_1+u_n)}2$; CSN: $S_n=u_1\\frac{1-q^n}{1-q}$.',
    approx: 'Có thể là số thập phân.',
  }),
  g('casio-limit-check', 'Kiểm tra giới hạn bằng giá trị gần đúng', {
    applicable: 'Dự đoán giới hạn của dãy hoặc hàm số khi $n\\to\\infty$ hay $x\\to x_0$.', input: 'Biểu thức và một giá trị rất lớn (hoặc rất gần $x_0$).',
    models: {
      fx580vnx: [MENU + ', chọn ứng dụng **Calculate** (hoặc **Table** để xem nhiều giá trị).', 'Tính giá trị biểu thức tại $n$ rất lớn, hoặc tại $x$ gần $x_0$ từ hai phía.', 'Quan sát giá trị tiến tới số nào.'],
      fx880btg: [MENU + ', chọn ứng dụng **Calculate** (hoặc **Table** để xem nhiều giá trị).', 'Tính giá trị biểu thức tại $n$ rất lớn, hoặc tại $x$ gần $x_0$ từ hai phía.', 'Quan sát giá trị tiến tới số nào.'],
    },
    meaning: 'Giá trị gần đúng gợi ý giới hạn (máy không tính giới hạn bằng ký hiệu).', use: 'Phát hiện nhầm lẫn; dự đoán rồi chứng minh bằng đại số.',
    notWhen: 'Không dùng làm chứng minh; sai số làm tròn có thể gây kết luận sai.', pureMath: 'Chia cả tử và mẫu cho lũy thừa cao nhất, nhân liên hợp...',
    approx: 'Luôn là gần đúng.',
  }),
  g('casio-derivative-at-point', 'Giá trị đạo hàm tại một điểm', {
    applicable: 'Kiểm tra $f\'(x_0)$ sau khi tính đạo hàm bằng tay.', input: 'Hàm $f(x)$ và điểm $x_0$.',
    models: {
      fx580vnx: [MENU + ', chọn ứng dụng **Calculate**.', 'Dùng chức năng **Derivative (d/dx)**: nhập $f(x)$ và điểm $x_0$.', 'Thực hiện để xem giá trị gần đúng của $f\'(x_0)$; so với đạo hàm tính tay thế $x_0$.'],
      fx880btg: [MENU + ', chọn ứng dụng **Calculate**.', 'Dùng chức năng **Derivative (d/dx)**: nhập $f(x)$ và điểm $x_0$.', 'Thực hiện để xem giá trị gần đúng của $f\'(x_0)$; so với đạo hàm tính tay thế $x_0$.'],
    },
    meaning: 'Giá trị số xấp xỉ của đạo hàm tại điểm đó.', use: 'Thế cùng $x_0$ vào đạo hàm tính tay và so sánh.',
    notWhen: 'Tại điểm hàm không khả vi, máy vẫn có thể trả số sai.', pureMath: 'Dùng quy tắc đạo hàm của tổng, tích, thương, hàm hợp.',
    approx: 'Là xấp xỉ số, không phải biểu thức đạo hàm.',
  }),
  g('casio-integral', 'Giá trị tích phân xác định', {
    applicable: 'Kiểm tra $\\int_a^b f(x)\\,dx$, diện tích, thể tích.', input: 'Hàm $f(x)$ và hai cận $a,b$.',
    models: {
      fx580vnx: [MENU + ', chọn ứng dụng **Calculate**.', 'Dùng chức năng **Integration (∫)**: nhập $f(x)$ và hai cận.', 'Thực hiện để xem giá trị gần đúng.'],
      fx880btg: [MENU + ', chọn ứng dụng **Calculate**.', 'Dùng chức năng **Integration (∫)**: nhập $f(x)$ và hai cận.', 'Thực hiện để xem giá trị gần đúng.'],
    },
    meaning: 'Giá trị số của tích phân (có thể thể hiện chính xác hoặc xấp xỉ).', use: 'Đối chiếu với $F(b)-F(a)$ tính tay.',
    notWhen: 'Hàm có dấu giá trị tuyệt đối/đổi dấu khi tính diện tích: phải tách đoạn; hàm gián đoạn trên $[a,b]$.', pureMath: 'Tìm nguyên hàm $F$ rồi tính $F(b)-F(a)$.',
    approx: 'Thường là xấp xỉ.',
  }),
  g('casio-logexp', 'Kiểm tra nghiệm phương trình mũ, lôgarit', {
    applicable: 'Thử nghiệm đã tìm có thỏa phương trình $a^{f(x)}=b$, $\\log_a f(x)=b$ hay không.', input: 'Phương trình và nghiệm cần thử.',
    models: {
      fx580vnx: [MENU + ', chọn ứng dụng **Calculate**.', 'Nhập hai vế của phương trình với giá trị nghiệm đã thế; dùng chức năng lũy thừa và lôgarit (log cơ số bất kỳ) của máy.', 'So sánh hai vế (hoặc hiệu bằng 0); nhớ kiểm tra điều kiện xác định.'],
      fx880btg: [MENU + ', chọn ứng dụng **Calculate**.', 'Nhập hai vế của phương trình với giá trị nghiệm đã thế; dùng chức năng lũy thừa và lôgarit (log cơ số bất kỳ) của máy.', 'So sánh hai vế (hoặc hiệu bằng 0); nhớ kiểm tra điều kiện xác định.'],
    },
    meaning: 'Hai vế bằng nhau (trong sai số) ⇒ nghiệm hợp lý.', use: 'Loại nghiệm ngoại lai.',
    notWhen: 'Máy không thay việc đặt điều kiện xác định.', pureMath: 'Đưa về cùng cơ số hoặc đặt ẩn phụ, nhớ điều kiện.',
    approx: 'So sánh số thập phân có sai số làm tròn.',
  }),
];

module.exports = { MODELS, guides };

}, {}],
"src/services/print.js": [function (module, exports, require, __dirname, __filename) {
'use strict';
const katex = require('../../public/vendor/katex/katex.min.js');
const R = require('../../public/js/render.js')(katex);
const bank = require('./bank');
const E = require('./exam');
const esc = R.escape;

/** Trang HTML để in/xuất PDF bằng chức năng in của trình duyệt. */
function render(db, exam, withSolutions) {
  const items = db.all('SELECT position,question_id,section,points FROM generated_exam_items WHERE exam_id=? ORDER BY position', exam.id);
  let body = ''; let sec = '';
  for (const it of items) {
    const q = bank.getQuestion(db, it.question_id, { forStudent: false });
    if (it.section !== sec) { sec = it.section; body += `<h2>${esc(E.SECTION_NAME[sec] || sec)}</h2>`; }
    body += `<div class="q"><div class="qh"><b>Câu ${it.position}.</b> <span class="pts">(${it.points} điểm)</span></div><div>${R(q.stem)}</div>`;
    if (q.figure) body += '<p class="fig"><i>[Hình/đồ thị: xem trên màn hình]</i></p>';
    if (q.options) body += '<ol type="A" class="opts">' + q.options.map((o) => `<li>${R(o.text)}</li>`).join('') + '</ol>';
    if (q.statementsFull) body += '<ol type="a" class="opts">' + q.statementsFull.map((s) => `<li>${R(s.text)}</li>`).join('') + '</ol>';
    if (q.type === 'short') body += '<p>Đáp số: ................................</p>';
    if (withSolutions) {
      let ans = '';
      if (q.type === 'mcq') ans = 'Đáp án: ' + 'ABCD'[q.correct]; else if (q.type === 'short') ans = 'Đáp án: ' + esc(q.answerDisplay || ''); else if (q.statementsFull) ans = 'Đáp án: ' + q.statementsFull.map((s, i) => 'abcd'[i] + ')' + (s.truth ? 'Đ' : 'S')).join(' ');
      body += `<div class="sol"><b>${ans}</b>` + (q.solution ? q.solution.map((s) => `<div><b>${s.no}. ${esc(s.title)}</b>${R(s.md)}</div>`).join('') : '') + '</div>';
    }
    body += '</div>';
  }
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(exam.name)}</title><link rel="stylesheet" href="/vendor/katex/katex.min.css">
<style>body{font:14px/1.5 "Times New Roman",serif;max-width:800px;margin:20px auto;padding:0 16px;color:#000}h1{font-size:20px;text-align:center}h2{font-size:16px;border-bottom:1px solid #000;margin-top:24px}.q{margin:12px 0;break-inside:avoid}.opts{margin:4px 0}.sol{border-left:3px solid #888;padding-left:10px;margin-top:6px;font-size:13px}.pts{color:#444}.tbl-wrap table{border-collapse:collapse}td,th{border:1px solid #000;padding:2px 8px}.bar{background:#eef;padding:8px;margin-bottom:12px}@media print{.bar{display:none}}</style></head><body>
<div class="bar">Dùng Ctrl+P (hoặc Cmd+P) rồi chọn "Lưu thành PDF". <button id="pb">In ngay</button></div>
<h1>${esc(exam.name)}</h1><p style="text-align:center">Thời gian: ${exam.duration_min} phút${withSolutions ? ' — BẢN CÓ ĐÁP ÁN VÀ LỜI GIẢI' : ''}</p>${body}
<script src="/js/print-boot.js"></script></body></html>`;
}
module.exports = { render };

}, {"../../public/vendor/katex/katex.min.js":"public/vendor/katex/katex.min.js","../../public/js/render.js":"public/js/render.js","./bank":"src/services/bank.js","./exam":"src/services/exam.js"}],
"public/vendor/katex/katex.min.js": [function (module, exports, require, __dirname, __filename) {
!function(e,t){"object"==typeof exports&&"object"==typeof module?module.exports=t():"function"==typeof define&&define.amd?define([],t):"object"==typeof exports?exports.katex=t():e.katex=t()}("undefined"!=typeof self?self:this,(function(){return function(){"use strict";var e={d:function(t,r){for(var n in r)e.o(r,n)&&!e.o(t,n)&&Object.defineProperty(t,n,{enumerable:!0,get:r[n]})},o:function(e,t){return Object.prototype.hasOwnProperty.call(e,t)}},t={};e.d(t,{default:function(){return Yn}});class r{constructor(e,t){this.name=void 0,this.position=void 0,this.length=void 0,this.rawMessage=void 0;let n,o,s="KaTeX parse error: "+e;const i=t&&t.loc;if(i&&i.start<=i.end){const e=i.lexer.input;n=i.start,o=i.end,n===e.length?s+=" at end of input: ":s+=" at position "+(n+1)+": ";const t=e.slice(n,o).replace(/[^]/g,"$&\u0332");let r,a;r=n>15?"\u2026"+e.slice(n-15,n):e.slice(0,n),a=o+15<e.length?e.slice(o,o+15)+"\u2026":e.slice(o),s+=r+t+a}const a=new Error(s);return a.name="ParseError",a.__proto__=r.prototype,a.position=n,null!=n&&null!=o&&(a.length=o-n),a.rawMessage=e,a}}r.prototype.__proto__=Error.prototype;var n=r;const o=/([A-Z])/g,s={"&":"&amp;",">":"&gt;","<":"&lt;",'"':"&quot;","'":"&#x27;"},i=/[&><"']/g;const a=function(e){return"ordgroup"===e.type||"color"===e.type?1===e.body.length?a(e.body[0]):e:"font"===e.type?a(e.body):e};var l={contains:function(e,t){return-1!==e.indexOf(t)},deflt:function(e,t){return void 0===e?t:e},escape:function(e){return String(e).replace(i,(e=>s[e]))},hyphenate:function(e){return e.replace(o,"-$1").toLowerCase()},getBaseElem:a,isCharacterBox:function(e){const t=a(e);return"mathord"===t.type||"textord"===t.type||"atom"===t.type},protocolFromUrl:function(e){const t=/^[\x00-\x20]*([^\\/#?]*?)(:|&#0*58|&#x0*3a|&colon)/i.exec(e);return t?":"!==t[2]?null:/^[a-zA-Z][a-zA-Z0-9+\-.]*$/.test(t[1])?t[1].toLowerCase():null:"_relative"}};const h={displayMode:{type:"boolean",description:"Render math in display mode, which puts the math in display style (so \\int and \\sum are large, for example), and centers the math on the page on its own line.",cli:"-d, --display-mode"},output:{type:{enum:["htmlAndMathml","html","mathml"]},description:"Determines the markup language of the output.",cli:"-F, --format <type>"},leqno:{type:"boolean",description:"Render display math in leqno style (left-justified tags)."},fleqn:{type:"boolean",description:"Render display math flush left."},throwOnError:{type:"boolean",default:!0,cli:"-t, --no-throw-on-error",cliDescription:"Render errors (in the color given by --error-color) instead of throwing a ParseError exception when encountering an error."},errorColor:{type:"string",default:"#cc0000",cli:"-c, --error-color <color>",cliDescription:"A color string given in the format 'rgb' or 'rrggbb' (no #). This option determines the color of errors rendered by the -t option.",cliProcessor:e=>"#"+e},macros:{type:"object",cli:"-m, --macro <def>",cliDescription:"Define custom macro of the form '\\foo:expansion' (use multiple -m arguments for multiple macros).",cliDefault:[],cliProcessor:(e,t)=>(t.push(e),t)},minRuleThickness:{type:"number",description:"Specifies a minimum thickness, in ems, for fraction lines, `\\sqrt` top lines, `{array}` vertical lines, `\\hline`, `\\hdashline`, `\\underline`, `\\overline`, and the borders of `\\fbox`, `\\boxed`, and `\\fcolorbox`.",processor:e=>Math.max(0,e),cli:"--min-rule-thickness <size>",cliProcessor:parseFloat},colorIsTextColor:{type:"boolean",description:"Makes \\color behave like LaTeX's 2-argument \\textcolor, instead of LaTeX's one-argument \\color mode change.",cli:"-b, --color-is-text-color"},strict:{type:[{enum:["warn","ignore","error"]},"boolean","function"],description:"Turn on strict / LaTeX faithfulness mode, which throws an error if the input uses features that are not supported by LaTeX.",cli:"-S, --strict",cliDefault:!1},trust:{type:["boolean","function"],description:"Trust the input, enabling all HTML features such as \\url.",cli:"-T, --trust"},maxSize:{type:"number",default:1/0,description:"If non-zero, all user-specified sizes, e.g. in \\rule{500em}{500em}, will be capped to maxSize ems. Otherwise, elements and spaces can be arbitrarily large",processor:e=>Math.max(0,e),cli:"-s, --max-size <n>",cliProcessor:parseInt},maxExpand:{type:"number",default:1e3,description:"Limit the number of macro expansions to the specified number, to prevent e.g. infinite macro loops. If set to Infinity, the macro expander will try to fully expand as in LaTeX.",processor:e=>Math.max(0,e),cli:"-e, --max-expand <n>",cliProcessor:e=>"Infinity"===e?1/0:parseInt(e)},globalGroup:{type:"boolean",cli:!1}};function c(e){if(e.default)return e.default;const t=e.type,r=Array.isArray(t)?t[0]:t;if("string"!=typeof r)return r.enum[0];switch(r){case"boolean":return!1;case"string":return"";case"number":return 0;case"object":return{}}}class m{constructor(e){this.displayMode=void 0,this.output=void 0,this.leqno=void 0,this.fleqn=void 0,this.throwOnError=void 0,this.errorColor=void 0,this.macros=void 0,this.minRuleThickness=void 0,this.colorIsTextColor=void 0,this.strict=void 0,this.trust=void 0,this.maxSize=void 0,this.maxExpand=void 0,this.globalGroup=void 0,e=e||{};for(const t in h)if(h.hasOwnProperty(t)){const r=h[t];this[t]=void 0!==e[t]?r.processor?r.processor(e[t]):e[t]:c(r)}}reportNonstrict(e,t,r){let o=this.strict;if("function"==typeof o&&(o=o(e,t,r)),o&&"ignore"!==o){if(!0===o||"error"===o)throw new n("LaTeX-incompatible input and strict mode is set to 'error': "+t+" ["+e+"]",r);"warn"===o?"undefined"!=typeof console&&console.warn("LaTeX-incompatible input and strict mode is set to 'warn': "+t+" ["+e+"]"):"undefined"!=typeof console&&console.warn("LaTeX-incompatible input and strict mode is set to unrecognized '"+o+"': "+t+" ["+e+"]")}}useStrictBehavior(e,t,r){let n=this.strict;if("function"==typeof n)try{n=n(e,t,r)}catch(e){n="error"}return!(!n||"ignore"===n)&&(!0===n||"error"===n||("warn"===n?("undefined"!=typeof console&&console.warn("LaTeX-incompatible input and strict mode is set to 'warn': "+t+" ["+e+"]"),!1):("undefined"!=typeof console&&console.warn("LaTeX-incompatible input and strict mode is set to unrecognized '"+n+"': "+t+" ["+e+"]"),!1)))}isTrusted(e){if(e.url&&!e.protocol){const t=l.protocolFromUrl(e.url);if(null==t)return!1;e.protocol=t}const t="function"==typeof this.trust?this.trust(e):this.trust;return Boolean(t)}}class p{constructor(e,t,r){this.id=void 0,this.size=void 0,this.cramped=void 0,this.id=e,this.size=t,this.cramped=r}sup(){return u[d[this.id]]}sub(){return u[g[this.id]]}fracNum(){return u[f[this.id]]}fracDen(){return u[b[this.id]]}cramp(){return u[y[this.id]]}text(){return u[x[this.id]]}isTight(){return this.size>=2}}const u=[new p(0,0,!1),new p(1,0,!0),new p(2,1,!1),new p(3,1,!0),new p(4,2,!1),new p(5,2,!0),new p(6,3,!1),new p(7,3,!0)],d=[4,5,4,5,6,7,6,7],g=[5,5,5,5,7,7,7,7],f=[2,3,4,5,6,7,6,7],b=[3,3,5,5,7,7,7,7],y=[1,1,3,3,5,5,7,7],x=[0,1,2,3,2,3,2,3];var w={DISPLAY:u[0],TEXT:u[2],SCRIPT:u[4],SCRIPTSCRIPT:u[6]};const v=[{name:"latin",blocks:[[256,591],[768,879]]},{name:"cyrillic",blocks:[[1024,1279]]},{name:"armenian",blocks:[[1328,1423]]},{name:"brahmic",blocks:[[2304,4255]]},{name:"georgian",blocks:[[4256,4351]]},{name:"cjk",blocks:[[12288,12543],[19968,40879],[65280,65376]]},{name:"hangul",blocks:[[44032,55215]]}];const k=[];function S(e){for(let t=0;t<k.length;t+=2)if(e>=k[t]&&e<=k[t+1])return!0;return!1}v.forEach((e=>e.blocks.forEach((e=>k.push(...e)))));const M=80,z={doubleleftarrow:"M262 157\nl10-10c34-36 62.7-77 86-123 3.3-8 5-13.3 5-16 0-5.3-6.7-8-20-8-7.3\n 0-12.2.5-14.5 1.5-2.3 1-4.8 4.5-7.5 10.5-49.3 97.3-121.7 169.3-217 216-28\n 14-57.3 25-88 33-6.7 2-11 3.8-13 5.5-2 1.7-3 4.2-3 7.5s1 5.8 3 7.5\nc2 1.7 6.3 3.5 13 5.5 68 17.3 128.2 47.8 180.5 91.5 52.3 43.7 93.8 96.2 124.5\n 157.5 9.3 8 15.3 12.3 18 13h6c12-.7 18-4 18-10 0-2-1.7-7-5-15-23.3-46-52-87\n-86-123l-10-10h399738v-40H218c328 0 0 0 0 0l-10-8c-26.7-20-65.7-43-117-69 2.7\n-2 6-3.7 10-5 36.7-16 72.3-37.3 107-64l10-8h399782v-40z\nm8 0v40h399730v-40zm0 194v40h399730v-40z",doublerightarrow:"M399738 392l\n-10 10c-34 36-62.7 77-86 123-3.3 8-5 13.3-5 16 0 5.3 6.7 8 20 8 7.3 0 12.2-.5\n 14.5-1.5 2.3-1 4.8-4.5 7.5-10.5 49.3-97.3 121.7-169.3 217-216 28-14 57.3-25 88\n-33 6.7-2 11-3.8 13-5.5 2-1.7 3-4.2 3-7.5s-1-5.8-3-7.5c-2-1.7-6.3-3.5-13-5.5-68\n-17.3-128.2-47.8-180.5-91.5-52.3-43.7-93.8-96.2-124.5-157.5-9.3-8-15.3-12.3-18\n-13h-6c-12 .7-18 4-18 10 0 2 1.7 7 5 15 23.3 46 52 87 86 123l10 10H0v40h399782\nc-328 0 0 0 0 0l10 8c26.7 20 65.7 43 117 69-2.7 2-6 3.7-10 5-36.7 16-72.3 37.3\n-107 64l-10 8H0v40zM0 157v40h399730v-40zm0 194v40h399730v-40z",leftarrow:"M400000 241H110l3-3c68.7-52.7 113.7-120\n 135-202 4-14.7 6-23 6-25 0-7.3-7-11-21-11-8 0-13.2.8-15.5 2.5-2.3 1.7-4.2 5.8\n-5.5 12.5-1.3 4.7-2.7 10.3-4 17-12 48.7-34.8 92-68.5 130S65.3 228.3 18 247\nc-10 4-16 7.7-18 11 0 8.7 6 14.3 18 17 47.3 18.7 87.8 47 121.5 85S196 441.3 208\n 490c.7 2 1.3 5 2 9s1.2 6.7 1.5 8c.3 1.3 1 3.3 2 6s2.2 4.5 3.5 5.5c1.3 1 3.3\n 1.8 6 2.5s6 1 10 1c14 0 21-3.7 21-11 0-2-2-10.3-6-25-20-79.3-65-146.7-135-202\n l-3-3h399890zM100 241v40h399900v-40z",leftbrace:"M6 548l-6-6v-35l6-11c56-104 135.3-181.3 238-232 57.3-28.7 117\n-45 179-50h399577v120H403c-43.3 7-81 15-113 26-100.7 33-179.7 91-237 174-2.7\n 5-6 9-10 13-.7 1-7.3 1-20 1H6z",leftbraceunder:"M0 6l6-6h17c12.688 0 19.313.3 20 1 4 4 7.313 8.3 10 13\n 35.313 51.3 80.813 93.8 136.5 127.5 55.688 33.7 117.188 55.8 184.5 66.5.688\n 0 2 .3 4 1 18.688 2.7 76 4.3 172 5h399450v120H429l-6-1c-124.688-8-235-61.7\n-331-161C60.687 138.7 32.312 99.3 7 54L0 41V6z",leftgroup:"M400000 80\nH435C64 80 168.3 229.4 21 260c-5.9 1.2-18 0-18 0-2 0-3-1-3-3v-38C76 61 257 0\n 435 0h399565z",leftgroupunder:"M400000 262\nH435C64 262 168.3 112.6 21 82c-5.9-1.2-18 0-18 0-2 0-3 1-3 3v38c76 158 257 219\n 435 219h399565z",leftharpoon:"M0 267c.7 5.3 3 10 7 14h399993v-40H93c3.3\n-3.3 10.2-9.5 20.5-18.5s17.8-15.8 22.5-20.5c50.7-52 88-110.3 112-175 4-11.3 5\n-18.3 3-21-1.3-4-7.3-6-18-6-8 0-13 .7-15 2s-4.7 6.7-8 16c-42 98.7-107.3 174.7\n-196 228-6.7 4.7-10.7 8-12 10-1.3 2-2 5.7-2 11zm100-26v40h399900v-40z",leftharpoonplus:"M0 267c.7 5.3 3 10 7 14h399993v-40H93c3.3-3.3 10.2-9.5\n 20.5-18.5s17.8-15.8 22.5-20.5c50.7-52 88-110.3 112-175 4-11.3 5-18.3 3-21-1.3\n-4-7.3-6-18-6-8 0-13 .7-15 2s-4.7 6.7-8 16c-42 98.7-107.3 174.7-196 228-6.7 4.7\n-10.7 8-12 10-1.3 2-2 5.7-2 11zm100-26v40h399900v-40zM0 435v40h400000v-40z\nm0 0v40h400000v-40z",leftharpoondown:"M7 241c-4 4-6.333 8.667-7 14 0 5.333.667 9 2 11s5.333\n 5.333 12 10c90.667 54 156 130 196 228 3.333 10.667 6.333 16.333 9 17 2 .667 5\n 1 9 1h5c10.667 0 16.667-2 18-6 2-2.667 1-9.667-3-21-32-87.333-82.667-157.667\n-152-211l-3-3h399907v-40zM93 281 H400000 v-40L7 241z",leftharpoondownplus:"M7 435c-4 4-6.3 8.7-7 14 0 5.3.7 9 2 11s5.3 5.3 12\n 10c90.7 54 156 130 196 228 3.3 10.7 6.3 16.3 9 17 2 .7 5 1 9 1h5c10.7 0 16.7\n-2 18-6 2-2.7 1-9.7-3-21-32-87.3-82.7-157.7-152-211l-3-3h399907v-40H7zm93 0\nv40h399900v-40zM0 241v40h399900v-40zm0 0v40h399900v-40z",lefthook:"M400000 281 H103s-33-11.2-61-33.5S0 197.3 0 164s14.2-61.2 42.5\n-83.5C70.8 58.2 104 47 142 47 c16.7 0 25 6.7 25 20 0 12-8.7 18.7-26 20-40 3.3\n-68.7 15.7-86 37-10 12-15 25.3-15 40 0 22.7 9.8 40.7 29.5 54 19.7 13.3 43.5 21\n 71.5 23h399859zM103 281v-40h399897v40z",leftlinesegment:"M40 281 V428 H0 V94 H40 V241 H400000 v40z\nM40 281 V428 H0 V94 H40 V241 H400000 v40z",leftmapsto:"M40 281 V448H0V74H40V241H400000v40z\nM40 281 V448H0V74H40V241H400000v40z",leftToFrom:"M0 147h400000v40H0zm0 214c68 40 115.7 95.7 143 167h22c15.3 0 23\n-.3 23-1 0-1.3-5.3-13.7-16-37-18-35.3-41.3-69-70-101l-7-8h399905v-40H95l7-8\nc28.7-32 52-65.7 70-101 10.7-23.3 16-35.7 16-37 0-.7-7.7-1-23-1h-22C115.7 265.3\n 68 321 0 361zm0-174v-40h399900v40zm100 154v40h399900v-40z",longequal:"M0 50 h400000 v40H0z m0 194h40000v40H0z\nM0 50 h400000 v40H0z m0 194h40000v40H0z",midbrace:"M200428 334\nc-100.7-8.3-195.3-44-280-108-55.3-42-101.7-93-139-153l-9-14c-2.7 4-5.7 8.7-9 14\n-53.3 86.7-123.7 153-211 199-66.7 36-137.3 56.3-212 62H0V214h199568c178.3-11.7\n 311.7-78.3 403-201 6-8 9.7-12 11-12 .7-.7 6.7-1 18-1s17.3.3 18 1c1.3 0 5 4 11\n 12 44.7 59.3 101.3 106.3 170 141s145.3 54.3 229 60h199572v120z",midbraceunder:"M199572 214\nc100.7 8.3 195.3 44 280 108 55.3 42 101.7 93 139 153l9 14c2.7-4 5.7-8.7 9-14\n 53.3-86.7 123.7-153 211-199 66.7-36 137.3-56.3 212-62h199568v120H200432c-178.3\n 11.7-311.7 78.3-403 201-6 8-9.7 12-11 12-.7.7-6.7 1-18 1s-17.3-.3-18-1c-1.3 0\n-5-4-11-12-44.7-59.3-101.3-106.3-170-141s-145.3-54.3-229-60H0V214z",oiintSize1:"M512.6 71.6c272.6 0 320.3 106.8 320.3 178.2 0 70.8-47.7 177.6\n-320.3 177.6S193.1 320.6 193.1 249.8c0-71.4 46.9-178.2 319.5-178.2z\nm368.1 178.2c0-86.4-60.9-215.4-368.1-215.4-306.4 0-367.3 129-367.3 215.4 0 85.8\n60.9 214.8 367.3 214.8 307.2 0 368.1-129 368.1-214.8z",oiintSize2:"M757.8 100.1c384.7 0 451.1 137.6 451.1 230 0 91.3-66.4 228.8\n-451.1 228.8-386.3 0-452.7-137.5-452.7-228.8 0-92.4 66.4-230 452.7-230z\nm502.4 230c0-111.2-82.4-277.2-502.4-277.2s-504 166-504 277.2\nc0 110 84 276 504 276s502.4-166 502.4-276z",oiiintSize1:"M681.4 71.6c408.9 0 480.5 106.8 480.5 178.2 0 70.8-71.6 177.6\n-480.5 177.6S202.1 320.6 202.1 249.8c0-71.4 70.5-178.2 479.3-178.2z\nm525.8 178.2c0-86.4-86.8-215.4-525.7-215.4-437.9 0-524.7 129-524.7 215.4 0\n85.8 86.8 214.8 524.7 214.8 438.9 0 525.7-129 525.7-214.8z",oiiintSize2:"M1021.2 53c603.6 0 707.8 165.8 707.8 277.2 0 110-104.2 275.8\n-707.8 275.8-606 0-710.2-165.8-710.2-275.8C311 218.8 415.2 53 1021.2 53z\nm770.4 277.1c0-131.2-126.4-327.6-770.5-327.6S248.4 198.9 248.4 330.1\nc0 130 128.8 326.4 772.7 326.4s770.5-196.4 770.5-326.4z",rightarrow:"M0 241v40h399891c-47.3 35.3-84 78-110 128\n-16.7 32-27.7 63.7-33 95 0 1.3-.2 2.7-.5 4-.3 1.3-.5 2.3-.5 3 0 7.3 6.7 11 20\n 11 8 0 13.2-.8 15.5-2.5 2.3-1.7 4.2-5.5 5.5-11.5 2-13.3 5.7-27 11-41 14.7-44.7\n 39-84.5 73-119.5s73.7-60.2 119-75.5c6-2 9-5.7 9-11s-3-9-9-11c-45.3-15.3-85\n-40.5-119-75.5s-58.3-74.8-73-119.5c-4.7-14-8.3-27.3-11-40-1.3-6.7-3.2-10.8-5.5\n-12.5-2.3-1.7-7.5-2.5-15.5-2.5-14 0-21 3.7-21 11 0 2 2 10.3 6 25 20.7 83.3 67\n 151.7 139 205zm0 0v40h399900v-40z",rightbrace:"M400000 542l\n-6 6h-17c-12.7 0-19.3-.3-20-1-4-4-7.3-8.3-10-13-35.3-51.3-80.8-93.8-136.5-127.5\ns-117.2-55.8-184.5-66.5c-.7 0-2-.3-4-1-18.7-2.7-76-4.3-172-5H0V214h399571l6 1\nc124.7 8 235 61.7 331 161 31.3 33.3 59.7 72.7 85 118l7 13v35z",rightbraceunder:"M399994 0l6 6v35l-6 11c-56 104-135.3 181.3-238 232-57.3\n 28.7-117 45-179 50H-300V214h399897c43.3-7 81-15 113-26 100.7-33 179.7-91 237\n-174 2.7-5 6-9 10-13 .7-1 7.3-1 20-1h17z",rightgroup:"M0 80h399565c371 0 266.7 149.4 414 180 5.9 1.2 18 0 18 0 2 0\n 3-1 3-3v-38c-76-158-257-219-435-219H0z",rightgroupunder:"M0 262h399565c371 0 266.7-149.4 414-180 5.9-1.2 18 0 18\n 0 2 0 3 1 3 3v38c-76 158-257 219-435 219H0z",rightharpoon:"M0 241v40h399993c4.7-4.7 7-9.3 7-14 0-9.3\n-3.7-15.3-11-18-92.7-56.7-159-133.7-199-231-3.3-9.3-6-14.7-8-16-2-1.3-7-2-15-2\n-10.7 0-16.7 2-18 6-2 2.7-1 9.7 3 21 15.3 42 36.7 81.8 64 119.5 27.3 37.7 58\n 69.2 92 94.5zm0 0v40h399900v-40z",rightharpoonplus:"M0 241v40h399993c4.7-4.7 7-9.3 7-14 0-9.3-3.7-15.3-11\n-18-92.7-56.7-159-133.7-199-231-3.3-9.3-6-14.7-8-16-2-1.3-7-2-15-2-10.7 0-16.7\n 2-18 6-2 2.7-1 9.7 3 21 15.3 42 36.7 81.8 64 119.5 27.3 37.7 58 69.2 92 94.5z\nm0 0v40h399900v-40z m100 194v40h399900v-40zm0 0v40h399900v-40z",rightharpoondown:"M399747 511c0 7.3 6.7 11 20 11 8 0 13-.8 15-2.5s4.7-6.8\n 8-15.5c40-94 99.3-166.3 178-217 13.3-8 20.3-12.3 21-13 5.3-3.3 8.5-5.8 9.5\n-7.5 1-1.7 1.5-5.2 1.5-10.5s-2.3-10.3-7-15H0v40h399908c-34 25.3-64.7 57-92 95\n-27.3 38-48.7 77.7-64 119-3.3 8.7-5 14-5 16zM0 241v40h399900v-40z",rightharpoondownplus:"M399747 705c0 7.3 6.7 11 20 11 8 0 13-.8\n 15-2.5s4.7-6.8 8-15.5c40-94 99.3-166.3 178-217 13.3-8 20.3-12.3 21-13 5.3-3.3\n 8.5-5.8 9.5-7.5 1-1.7 1.5-5.2 1.5-10.5s-2.3-10.3-7-15H0v40h399908c-34 25.3\n-64.7 57-92 95-27.3 38-48.7 77.7-64 119-3.3 8.7-5 14-5 16zM0 435v40h399900v-40z\nm0-194v40h400000v-40zm0 0v40h400000v-40z",righthook:"M399859 241c-764 0 0 0 0 0 40-3.3 68.7-15.7 86-37 10-12 15-25.3\n 15-40 0-22.7-9.8-40.7-29.5-54-19.7-13.3-43.5-21-71.5-23-17.3-1.3-26-8-26-20 0\n-13.3 8.7-20 26-20 38 0 71 11.2 99 33.5 0 0 7 5.6 21 16.7 14 11.2 21 33.5 21\n 66.8s-14 61.2-42 83.5c-28 22.3-61 33.5-99 33.5L0 241z M0 281v-40h399859v40z",rightlinesegment:"M399960 241 V94 h40 V428 h-40 V281 H0 v-40z\nM399960 241 V94 h40 V428 h-40 V281 H0 v-40z",rightToFrom:"M400000 167c-70.7-42-118-97.7-142-167h-23c-15.3 0-23 .3-23\n 1 0 1.3 5.3 13.7 16 37 18 35.3 41.3 69 70 101l7 8H0v40h399905l-7 8c-28.7 32\n-52 65.7-70 101-10.7 23.3-16 35.7-16 37 0 .7 7.7 1 23 1h23c24-69.3 71.3-125 142\n-167z M100 147v40h399900v-40zM0 341v40h399900v-40z",twoheadleftarrow:"M0 167c68 40\n 115.7 95.7 143 167h22c15.3 0 23-.3 23-1 0-1.3-5.3-13.7-16-37-18-35.3-41.3-69\n-70-101l-7-8h125l9 7c50.7 39.3 85 86 103 140h46c0-4.7-6.3-18.7-19-42-18-35.3\n-40-67.3-66-96l-9-9h399716v-40H284l9-9c26-28.7 48-60.7 66-96 12.7-23.333 19\n-37.333 19-42h-46c-18 54-52.3 100.7-103 140l-9 7H95l7-8c28.7-32 52-65.7 70-101\n 10.7-23.333 16-35.7 16-37 0-.7-7.7-1-23-1h-22C115.7 71.3 68 127 0 167z",twoheadrightarrow:"M400000 167\nc-68-40-115.7-95.7-143-167h-22c-15.3 0-23 .3-23 1 0 1.3 5.3 13.7 16 37 18 35.3\n 41.3 69 70 101l7 8h-125l-9-7c-50.7-39.3-85-86-103-140h-46c0 4.7 6.3 18.7 19 42\n 18 35.3 40 67.3 66 96l9 9H0v40h399716l-9 9c-26 28.7-48 60.7-66 96-12.7 23.333\n-19 37.333-19 42h46c18-54 52.3-100.7 103-140l9-7h125l-7 8c-28.7 32-52 65.7-70\n 101-10.7 23.333-16 35.7-16 37 0 .7 7.7 1 23 1h22c27.3-71.3 75-127 143-167z",tilde1:"M200 55.538c-77 0-168 73.953-177 73.953-3 0-7\n-2.175-9-5.437L2 97c-1-2-2-4-2-6 0-4 2-7 5-9l20-12C116 12 171 0 207 0c86 0\n 114 68 191 68 78 0 168-68 177-68 4 0 7 2 9 5l12 19c1 2.175 2 4.35 2 6.525 0\n 4.35-2 7.613-5 9.788l-19 13.05c-92 63.077-116.937 75.308-183 76.128\n-68.267.847-113-73.952-191-73.952z",tilde2:"M344 55.266c-142 0-300.638 81.316-311.5 86.418\n-8.01 3.762-22.5 10.91-23.5 5.562L1 120c-1-2-1-3-1-4 0-5 3-9 8-10l18.4-9C160.9\n 31.9 283 0 358 0c148 0 188 122 331 122s314-97 326-97c4 0 8 2 10 7l7 21.114\nc1 2.14 1 3.21 1 4.28 0 5.347-3 9.626-7 10.696l-22.3 12.622C852.6 158.372 751\n 181.476 676 181.476c-149 0-189-126.21-332-126.21z",tilde3:"M786 59C457 59 32 175.242 13 175.242c-6 0-10-3.457\n-11-10.37L.15 138c-1-7 3-12 10-13l19.2-6.4C378.4 40.7 634.3 0 804.3 0c337 0\n 411.8 157 746.8 157 328 0 754-112 773-112 5 0 10 3 11 9l1 14.075c1 8.066-.697\n 16.595-6.697 17.492l-21.052 7.31c-367.9 98.146-609.15 122.696-778.15 122.696\n -338 0-409-156.573-744-156.573z",tilde4:"M786 58C457 58 32 177.487 13 177.487c-6 0-10-3.345\n-11-10.035L.15 143c-1-7 3-12 10-13l22-6.7C381.2 35 637.15 0 807.15 0c337 0 409\n 177 744 177 328 0 754-127 773-127 5 0 10 3 11 9l1 14.794c1 7.805-3 13.38-9\n 14.495l-20.7 5.574c-366.85 99.79-607.3 139.372-776.3 139.372-338 0-409\n -175.236-744-175.236z",vec:"M377 20c0-5.333 1.833-10 5.5-14S391 0 397 0c4.667 0 8.667 1.667 12 5\n3.333 2.667 6.667 9 10 19 6.667 24.667 20.333 43.667 41 57 7.333 4.667 11\n10.667 11 18 0 6-1 10-3 12s-6.667 5-14 9c-28.667 14.667-53.667 35.667-75 63\n-1.333 1.333-3.167 3.5-5.5 6.5s-4 4.833-5 5.5c-1 .667-2.5 1.333-4.5 2s-4.333 1\n-7 1c-4.667 0-9.167-1.833-13.5-5.5S337 184 337 178c0-12.667 15.667-32.333 47-59\nH213l-171-1c-8.667-6-13-12.333-13-19 0-4.667 4.333-11.333 13-20h359\nc-16-25.333-24-45-24-59z",widehat1:"M529 0h5l519 115c5 1 9 5 9 10 0 1-1 2-1 3l-4 22\nc-1 5-5 9-11 9h-2L532 67 19 159h-2c-5 0-9-4-11-9l-5-22c-1-6 2-12 8-13z",widehat2:"M1181 0h2l1171 176c6 0 10 5 10 11l-2 23c-1 6-5 10\n-11 10h-1L1182 67 15 220h-1c-6 0-10-4-11-10l-2-23c-1-6 4-11 10-11z",widehat3:"M1181 0h2l1171 236c6 0 10 5 10 11l-2 23c-1 6-5 10\n-11 10h-1L1182 67 15 280h-1c-6 0-10-4-11-10l-2-23c-1-6 4-11 10-11z",widehat4:"M1181 0h2l1171 296c6 0 10 5 10 11l-2 23c-1 6-5 10\n-11 10h-1L1182 67 15 340h-1c-6 0-10-4-11-10l-2-23c-1-6 4-11 10-11z",widecheck1:"M529,159h5l519,-115c5,-1,9,-5,9,-10c0,-1,-1,-2,-1,-3l-4,-22c-1,\n-5,-5,-9,-11,-9h-2l-512,92l-513,-92h-2c-5,0,-9,4,-11,9l-5,22c-1,6,2,12,8,13z",widecheck2:"M1181,220h2l1171,-176c6,0,10,-5,10,-11l-2,-23c-1,-6,-5,-10,\n-11,-10h-1l-1168,153l-1167,-153h-1c-6,0,-10,4,-11,10l-2,23c-1,6,4,11,10,11z",widecheck3:"M1181,280h2l1171,-236c6,0,10,-5,10,-11l-2,-23c-1,-6,-5,-10,\n-11,-10h-1l-1168,213l-1167,-213h-1c-6,0,-10,4,-11,10l-2,23c-1,6,4,11,10,11z",widecheck4:"M1181,340h2l1171,-296c6,0,10,-5,10,-11l-2,-23c-1,-6,-5,-10,\n-11,-10h-1l-1168,273l-1167,-273h-1c-6,0,-10,4,-11,10l-2,23c-1,6,4,11,10,11z",baraboveleftarrow:"M400000 620h-399890l3 -3c68.7 -52.7 113.7 -120 135 -202\nc4 -14.7 6 -23 6 -25c0 -7.3 -7 -11 -21 -11c-8 0 -13.2 0.8 -15.5 2.5\nc-2.3 1.7 -4.2 5.8 -5.5 12.5c-1.3 4.7 -2.7 10.3 -4 17c-12 48.7 -34.8 92 -68.5 130\ns-74.2 66.3 -121.5 85c-10 4 -16 7.7 -18 11c0 8.7 6 14.3 18 17c47.3 18.7 87.8 47\n121.5 85s56.5 81.3 68.5 130c0.7 2 1.3 5 2 9s1.2 6.7 1.5 8c0.3 1.3 1 3.3 2 6\ns2.2 4.5 3.5 5.5c1.3 1 3.3 1.8 6 2.5s6 1 10 1c14 0 21 -3.7 21 -11\nc0 -2 -2 -10.3 -6 -25c-20 -79.3 -65 -146.7 -135 -202l-3 -3h399890z\nM100 620v40h399900v-40z M0 241v40h399900v-40zM0 241v40h399900v-40z",rightarrowabovebar:"M0 241v40h399891c-47.3 35.3-84 78-110 128-16.7 32\n-27.7 63.7-33 95 0 1.3-.2 2.7-.5 4-.3 1.3-.5 2.3-.5 3 0 7.3 6.7 11 20 11 8 0\n13.2-.8 15.5-2.5 2.3-1.7 4.2-5.5 5.5-11.5 2-13.3 5.7-27 11-41 14.7-44.7 39\n-84.5 73-119.5s73.7-60.2 119-75.5c6-2 9-5.7 9-11s-3-9-9-11c-45.3-15.3-85-40.5\n-119-75.5s-58.3-74.8-73-119.5c-4.7-14-8.3-27.3-11-40-1.3-6.7-3.2-10.8-5.5\n-12.5-2.3-1.7-7.5-2.5-15.5-2.5-14 0-21 3.7-21 11 0 2 2 10.3 6 25 20.7 83.3 67\n151.7 139 205zm96 379h399894v40H0zm0 0h399904v40H0z",baraboveshortleftharpoon:"M507,435c-4,4,-6.3,8.7,-7,14c0,5.3,0.7,9,2,11\nc1.3,2,5.3,5.3,12,10c90.7,54,156,130,196,228c3.3,10.7,6.3,16.3,9,17\nc2,0.7,5,1,9,1c0,0,5,0,5,0c10.7,0,16.7,-2,18,-6c2,-2.7,1,-9.7,-3,-21\nc-32,-87.3,-82.7,-157.7,-152,-211c0,0,-3,-3,-3,-3l399351,0l0,-40\nc-398570,0,-399437,0,-399437,0z M593 435 v40 H399500 v-40z\nM0 281 v-40 H399908 v40z M0 281 v-40 H399908 v40z",rightharpoonaboveshortbar:"M0,241 l0,40c399126,0,399993,0,399993,0\nc4.7,-4.7,7,-9.3,7,-14c0,-9.3,-3.7,-15.3,-11,-18c-92.7,-56.7,-159,-133.7,-199,\n-231c-3.3,-9.3,-6,-14.7,-8,-16c-2,-1.3,-7,-2,-15,-2c-10.7,0,-16.7,2,-18,6\nc-2,2.7,-1,9.7,3,21c15.3,42,36.7,81.8,64,119.5c27.3,37.7,58,69.2,92,94.5z\nM0 241 v40 H399908 v-40z M0 475 v-40 H399500 v40z M0 475 v-40 H399500 v40z",shortbaraboveleftharpoon:"M7,435c-4,4,-6.3,8.7,-7,14c0,5.3,0.7,9,2,11\nc1.3,2,5.3,5.3,12,10c90.7,54,156,130,196,228c3.3,10.7,6.3,16.3,9,17c2,0.7,5,1,9,\n1c0,0,5,0,5,0c10.7,0,16.7,-2,18,-6c2,-2.7,1,-9.7,-3,-21c-32,-87.3,-82.7,-157.7,\n-152,-211c0,0,-3,-3,-3,-3l399907,0l0,-40c-399126,0,-399993,0,-399993,0z\nM93 435 v40 H400000 v-40z M500 241 v40 H400000 v-40z M500 241 v40 H400000 v-40z",shortrightharpoonabovebar:"M53,241l0,40c398570,0,399437,0,399437,0\nc4.7,-4.7,7,-9.3,7,-14c0,-9.3,-3.7,-15.3,-11,-18c-92.7,-56.7,-159,-133.7,-199,\n-231c-3.3,-9.3,-6,-14.7,-8,-16c-2,-1.3,-7,-2,-15,-2c-10.7,0,-16.7,2,-18,6\nc-2,2.7,-1,9.7,3,21c15.3,42,36.7,81.8,64,119.5c27.3,37.7,58,69.2,92,94.5z\nM500 241 v40 H399408 v-40z M500 435 v40 H400000 v-40z"};class A{constructor(e){this.children=void 0,this.classes=void 0,this.height=void 0,this.depth=void 0,this.maxFontSize=void 0,this.style=void 0,this.children=e,this.classes=[],this.height=0,this.depth=0,this.maxFontSize=0,this.style={}}hasClass(e){return l.contains(this.classes,e)}toNode(){const e=document.createDocumentFragment();for(let t=0;t<this.children.length;t++)e.appendChild(this.children[t].toNode());return e}toMarkup(){let e="";for(let t=0;t<this.children.length;t++)e+=this.children[t].toMarkup();return e}toText(){return this.children.map((e=>e.toText())).join("")}}var T={"AMS-Regular":{32:[0,0,0,0,.25],65:[0,.68889,0,0,.72222],66:[0,.68889,0,0,.66667],67:[0,.68889,0,0,.72222],68:[0,.68889,0,0,.72222],69:[0,.68889,0,0,.66667],70:[0,.68889,0,0,.61111],71:[0,.68889,0,0,.77778],72:[0,.68889,0,0,.77778],73:[0,.68889,0,0,.38889],74:[.16667,.68889,0,0,.5],75:[0,.68889,0,0,.77778],76:[0,.68889,0,0,.66667],77:[0,.68889,0,0,.94445],78:[0,.68889,0,0,.72222],79:[.16667,.68889,0,0,.77778],80:[0,.68889,0,0,.61111],81:[.16667,.68889,0,0,.77778],82:[0,.68889,0,0,.72222],83:[0,.68889,0,0,.55556],84:[0,.68889,0,0,.66667],85:[0,.68889,0,0,.72222],86:[0,.68889,0,0,.72222],87:[0,.68889,0,0,1],88:[0,.68889,0,0,.72222],89:[0,.68889,0,0,.72222],90:[0,.68889,0,0,.66667],107:[0,.68889,0,0,.55556],160:[0,0,0,0,.25],165:[0,.675,.025,0,.75],174:[.15559,.69224,0,0,.94666],240:[0,.68889,0,0,.55556],295:[0,.68889,0,0,.54028],710:[0,.825,0,0,2.33334],732:[0,.9,0,0,2.33334],770:[0,.825,0,0,2.33334],771:[0,.9,0,0,2.33334],989:[.08167,.58167,0,0,.77778],1008:[0,.43056,.04028,0,.66667],8245:[0,.54986,0,0,.275],8463:[0,.68889,0,0,.54028],8487:[0,.68889,0,0,.72222],8498:[0,.68889,0,0,.55556],8502:[0,.68889,0,0,.66667],8503:[0,.68889,0,0,.44445],8504:[0,.68889,0,0,.66667],8513:[0,.68889,0,0,.63889],8592:[-.03598,.46402,0,0,.5],8594:[-.03598,.46402,0,0,.5],8602:[-.13313,.36687,0,0,1],8603:[-.13313,.36687,0,0,1],8606:[.01354,.52239,0,0,1],8608:[.01354,.52239,0,0,1],8610:[.01354,.52239,0,0,1.11111],8611:[.01354,.52239,0,0,1.11111],8619:[0,.54986,0,0,1],8620:[0,.54986,0,0,1],8621:[-.13313,.37788,0,0,1.38889],8622:[-.13313,.36687,0,0,1],8624:[0,.69224,0,0,.5],8625:[0,.69224,0,0,.5],8630:[0,.43056,0,0,1],8631:[0,.43056,0,0,1],8634:[.08198,.58198,0,0,.77778],8635:[.08198,.58198,0,0,.77778],8638:[.19444,.69224,0,0,.41667],8639:[.19444,.69224,0,0,.41667],8642:[.19444,.69224,0,0,.41667],8643:[.19444,.69224,0,0,.41667],8644:[.1808,.675,0,0,1],8646:[.1808,.675,0,0,1],8647:[.1808,.675,0,0,1],8648:[.19444,.69224,0,0,.83334],8649:[.1808,.675,0,0,1],8650:[.19444,.69224,0,0,.83334],8651:[.01354,.52239,0,0,1],8652:[.01354,.52239,0,0,1],8653:[-.13313,.36687,0,0,1],8654:[-.13313,.36687,0,0,1],8655:[-.13313,.36687,0,0,1],8666:[.13667,.63667,0,0,1],8667:[.13667,.63667,0,0,1],8669:[-.13313,.37788,0,0,1],8672:[-.064,.437,0,0,1.334],8674:[-.064,.437,0,0,1.334],8705:[0,.825,0,0,.5],8708:[0,.68889,0,0,.55556],8709:[.08167,.58167,0,0,.77778],8717:[0,.43056,0,0,.42917],8722:[-.03598,.46402,0,0,.5],8724:[.08198,.69224,0,0,.77778],8726:[.08167,.58167,0,0,.77778],8733:[0,.69224,0,0,.77778],8736:[0,.69224,0,0,.72222],8737:[0,.69224,0,0,.72222],8738:[.03517,.52239,0,0,.72222],8739:[.08167,.58167,0,0,.22222],8740:[.25142,.74111,0,0,.27778],8741:[.08167,.58167,0,0,.38889],8742:[.25142,.74111,0,0,.5],8756:[0,.69224,0,0,.66667],8757:[0,.69224,0,0,.66667],8764:[-.13313,.36687,0,0,.77778],8765:[-.13313,.37788,0,0,.77778],8769:[-.13313,.36687,0,0,.77778],8770:[-.03625,.46375,0,0,.77778],8774:[.30274,.79383,0,0,.77778],8776:[-.01688,.48312,0,0,.77778],8778:[.08167,.58167,0,0,.77778],8782:[.06062,.54986,0,0,.77778],8783:[.06062,.54986,0,0,.77778],8785:[.08198,.58198,0,0,.77778],8786:[.08198,.58198,0,0,.77778],8787:[.08198,.58198,0,0,.77778],8790:[0,.69224,0,0,.77778],8791:[.22958,.72958,0,0,.77778],8796:[.08198,.91667,0,0,.77778],8806:[.25583,.75583,0,0,.77778],8807:[.25583,.75583,0,0,.77778],8808:[.25142,.75726,0,0,.77778],8809:[.25142,.75726,0,0,.77778],8812:[.25583,.75583,0,0,.5],8814:[.20576,.70576,0,0,.77778],8815:[.20576,.70576,0,0,.77778],8816:[.30274,.79383,0,0,.77778],8817:[.30274,.79383,0,0,.77778],8818:[.22958,.72958,0,0,.77778],8819:[.22958,.72958,0,0,.77778],8822:[.1808,.675,0,0,.77778],8823:[.1808,.675,0,0,.77778],8828:[.13667,.63667,0,0,.77778],8829:[.13667,.63667,0,0,.77778],8830:[.22958,.72958,0,0,.77778],8831:[.22958,.72958,0,0,.77778],8832:[.20576,.70576,0,0,.77778],8833:[.20576,.70576,0,0,.77778],8840:[.30274,.79383,0,0,.77778],8841:[.30274,.79383,0,0,.77778],8842:[.13597,.63597,0,0,.77778],8843:[.13597,.63597,0,0,.77778],8847:[.03517,.54986,0,0,.77778],8848:[.03517,.54986,0,0,.77778],8858:[.08198,.58198,0,0,.77778],8859:[.08198,.58198,0,0,.77778],8861:[.08198,.58198,0,0,.77778],8862:[0,.675,0,0,.77778],8863:[0,.675,0,0,.77778],8864:[0,.675,0,0,.77778],8865:[0,.675,0,0,.77778],8872:[0,.69224,0,0,.61111],8873:[0,.69224,0,0,.72222],8874:[0,.69224,0,0,.88889],8876:[0,.68889,0,0,.61111],8877:[0,.68889,0,0,.61111],8878:[0,.68889,0,0,.72222],8879:[0,.68889,0,0,.72222],8882:[.03517,.54986,0,0,.77778],8883:[.03517,.54986,0,0,.77778],8884:[.13667,.63667,0,0,.77778],8885:[.13667,.63667,0,0,.77778],8888:[0,.54986,0,0,1.11111],8890:[.19444,.43056,0,0,.55556],8891:[.19444,.69224,0,0,.61111],8892:[.19444,.69224,0,0,.61111],8901:[0,.54986,0,0,.27778],8903:[.08167,.58167,0,0,.77778],8905:[.08167,.58167,0,0,.77778],8906:[.08167,.58167,0,0,.77778],8907:[0,.69224,0,0,.77778],8908:[0,.69224,0,0,.77778],8909:[-.03598,.46402,0,0,.77778],8910:[0,.54986,0,0,.76042],8911:[0,.54986,0,0,.76042],8912:[.03517,.54986,0,0,.77778],8913:[.03517,.54986,0,0,.77778],8914:[0,.54986,0,0,.66667],8915:[0,.54986,0,0,.66667],8916:[0,.69224,0,0,.66667],8918:[.0391,.5391,0,0,.77778],8919:[.0391,.5391,0,0,.77778],8920:[.03517,.54986,0,0,1.33334],8921:[.03517,.54986,0,0,1.33334],8922:[.38569,.88569,0,0,.77778],8923:[.38569,.88569,0,0,.77778],8926:[.13667,.63667,0,0,.77778],8927:[.13667,.63667,0,0,.77778],8928:[.30274,.79383,0,0,.77778],8929:[.30274,.79383,0,0,.77778],8934:[.23222,.74111,0,0,.77778],8935:[.23222,.74111,0,0,.77778],8936:[.23222,.74111,0,0,.77778],8937:[.23222,.74111,0,0,.77778],8938:[.20576,.70576,0,0,.77778],8939:[.20576,.70576,0,0,.77778],8940:[.30274,.79383,0,0,.77778],8941:[.30274,.79383,0,0,.77778],8994:[.19444,.69224,0,0,.77778],8995:[.19444,.69224,0,0,.77778],9416:[.15559,.69224,0,0,.90222],9484:[0,.69224,0,0,.5],9488:[0,.69224,0,0,.5],9492:[0,.37788,0,0,.5],9496:[0,.37788,0,0,.5],9585:[.19444,.68889,0,0,.88889],9586:[.19444,.74111,0,0,.88889],9632:[0,.675,0,0,.77778],9633:[0,.675,0,0,.77778],9650:[0,.54986,0,0,.72222],9651:[0,.54986,0,0,.72222],9654:[.03517,.54986,0,0,.77778],9660:[0,.54986,0,0,.72222],9661:[0,.54986,0,0,.72222],9664:[.03517,.54986,0,0,.77778],9674:[.11111,.69224,0,0,.66667],9733:[.19444,.69224,0,0,.94445],10003:[0,.69224,0,0,.83334],10016:[0,.69224,0,0,.83334],10731:[.11111,.69224,0,0,.66667],10846:[.19444,.75583,0,0,.61111],10877:[.13667,.63667,0,0,.77778],10878:[.13667,.63667,0,0,.77778],10885:[.25583,.75583,0,0,.77778],10886:[.25583,.75583,0,0,.77778],10887:[.13597,.63597,0,0,.77778],10888:[.13597,.63597,0,0,.77778],10889:[.26167,.75726,0,0,.77778],10890:[.26167,.75726,0,0,.77778],10891:[.48256,.98256,0,0,.77778],10892:[.48256,.98256,0,0,.77778],10901:[.13667,.63667,0,0,.77778],10902:[.13667,.63667,0,0,.77778],10933:[.25142,.75726,0,0,.77778],10934:[.25142,.75726,0,0,.77778],10935:[.26167,.75726,0,0,.77778],10936:[.26167,.75726,0,0,.77778],10937:[.26167,.75726,0,0,.77778],10938:[.26167,.75726,0,0,.77778],10949:[.25583,.75583,0,0,.77778],10950:[.25583,.75583,0,0,.77778],10955:[.28481,.79383,0,0,.77778],10956:[.28481,.79383,0,0,.77778],57350:[.08167,.58167,0,0,.22222],57351:[.08167,.58167,0,0,.38889],57352:[.08167,.58167,0,0,.77778],57353:[0,.43056,.04028,0,.66667],57356:[.25142,.75726,0,0,.77778],57357:[.25142,.75726,0,0,.77778],57358:[.41951,.91951,0,0,.77778],57359:[.30274,.79383,0,0,.77778],57360:[.30274,.79383,0,0,.77778],57361:[.41951,.91951,0,0,.77778],57366:[.25142,.75726,0,0,.77778],57367:[.25142,.75726,0,0,.77778],57368:[.25142,.75726,0,0,.77778],57369:[.25142,.75726,0,0,.77778],57370:[.13597,.63597,0,0,.77778],57371:[.13597,.63597,0,0,.77778]},"Caligraphic-Regular":{32:[0,0,0,0,.25],65:[0,.68333,0,.19445,.79847],66:[0,.68333,.03041,.13889,.65681],67:[0,.68333,.05834,.13889,.52653],68:[0,.68333,.02778,.08334,.77139],69:[0,.68333,.08944,.11111,.52778],70:[0,.68333,.09931,.11111,.71875],71:[.09722,.68333,.0593,.11111,.59487],72:[0,.68333,.00965,.11111,.84452],73:[0,.68333,.07382,0,.54452],74:[.09722,.68333,.18472,.16667,.67778],75:[0,.68333,.01445,.05556,.76195],76:[0,.68333,0,.13889,.68972],77:[0,.68333,0,.13889,1.2009],78:[0,.68333,.14736,.08334,.82049],79:[0,.68333,.02778,.11111,.79611],80:[0,.68333,.08222,.08334,.69556],81:[.09722,.68333,0,.11111,.81667],82:[0,.68333,0,.08334,.8475],83:[0,.68333,.075,.13889,.60556],84:[0,.68333,.25417,0,.54464],85:[0,.68333,.09931,.08334,.62583],86:[0,.68333,.08222,0,.61278],87:[0,.68333,.08222,.08334,.98778],88:[0,.68333,.14643,.13889,.7133],89:[.09722,.68333,.08222,.08334,.66834],90:[0,.68333,.07944,.13889,.72473],160:[0,0,0,0,.25]},"Fraktur-Regular":{32:[0,0,0,0,.25],33:[0,.69141,0,0,.29574],34:[0,.69141,0,0,.21471],38:[0,.69141,0,0,.73786],39:[0,.69141,0,0,.21201],40:[.24982,.74947,0,0,.38865],41:[.24982,.74947,0,0,.38865],42:[0,.62119,0,0,.27764],43:[.08319,.58283,0,0,.75623],44:[0,.10803,0,0,.27764],45:[.08319,.58283,0,0,.75623],46:[0,.10803,0,0,.27764],47:[.24982,.74947,0,0,.50181],48:[0,.47534,0,0,.50181],49:[0,.47534,0,0,.50181],50:[0,.47534,0,0,.50181],51:[.18906,.47534,0,0,.50181],52:[.18906,.47534,0,0,.50181],53:[.18906,.47534,0,0,.50181],54:[0,.69141,0,0,.50181],55:[.18906,.47534,0,0,.50181],56:[0,.69141,0,0,.50181],57:[.18906,.47534,0,0,.50181],58:[0,.47534,0,0,.21606],59:[.12604,.47534,0,0,.21606],61:[-.13099,.36866,0,0,.75623],63:[0,.69141,0,0,.36245],65:[0,.69141,0,0,.7176],66:[0,.69141,0,0,.88397],67:[0,.69141,0,0,.61254],68:[0,.69141,0,0,.83158],69:[0,.69141,0,0,.66278],70:[.12604,.69141,0,0,.61119],71:[0,.69141,0,0,.78539],72:[.06302,.69141,0,0,.7203],73:[0,.69141,0,0,.55448],74:[.12604,.69141,0,0,.55231],75:[0,.69141,0,0,.66845],76:[0,.69141,0,0,.66602],77:[0,.69141,0,0,1.04953],78:[0,.69141,0,0,.83212],79:[0,.69141,0,0,.82699],80:[.18906,.69141,0,0,.82753],81:[.03781,.69141,0,0,.82699],82:[0,.69141,0,0,.82807],83:[0,.69141,0,0,.82861],84:[0,.69141,0,0,.66899],85:[0,.69141,0,0,.64576],86:[0,.69141,0,0,.83131],87:[0,.69141,0,0,1.04602],88:[0,.69141,0,0,.71922],89:[.18906,.69141,0,0,.83293],90:[.12604,.69141,0,0,.60201],91:[.24982,.74947,0,0,.27764],93:[.24982,.74947,0,0,.27764],94:[0,.69141,0,0,.49965],97:[0,.47534,0,0,.50046],98:[0,.69141,0,0,.51315],99:[0,.47534,0,0,.38946],100:[0,.62119,0,0,.49857],101:[0,.47534,0,0,.40053],102:[.18906,.69141,0,0,.32626],103:[.18906,.47534,0,0,.5037],104:[.18906,.69141,0,0,.52126],105:[0,.69141,0,0,.27899],106:[0,.69141,0,0,.28088],107:[0,.69141,0,0,.38946],108:[0,.69141,0,0,.27953],109:[0,.47534,0,0,.76676],110:[0,.47534,0,0,.52666],111:[0,.47534,0,0,.48885],112:[.18906,.52396,0,0,.50046],113:[.18906,.47534,0,0,.48912],114:[0,.47534,0,0,.38919],115:[0,.47534,0,0,.44266],116:[0,.62119,0,0,.33301],117:[0,.47534,0,0,.5172],118:[0,.52396,0,0,.5118],119:[0,.52396,0,0,.77351],120:[.18906,.47534,0,0,.38865],121:[.18906,.47534,0,0,.49884],122:[.18906,.47534,0,0,.39054],160:[0,0,0,0,.25],8216:[0,.69141,0,0,.21471],8217:[0,.69141,0,0,.21471],58112:[0,.62119,0,0,.49749],58113:[0,.62119,0,0,.4983],58114:[.18906,.69141,0,0,.33328],58115:[.18906,.69141,0,0,.32923],58116:[.18906,.47534,0,0,.50343],58117:[0,.69141,0,0,.33301],58118:[0,.62119,0,0,.33409],58119:[0,.47534,0,0,.50073]},"Main-Bold":{32:[0,0,0,0,.25],33:[0,.69444,0,0,.35],34:[0,.69444,0,0,.60278],35:[.19444,.69444,0,0,.95833],36:[.05556,.75,0,0,.575],37:[.05556,.75,0,0,.95833],38:[0,.69444,0,0,.89444],39:[0,.69444,0,0,.31944],40:[.25,.75,0,0,.44722],41:[.25,.75,0,0,.44722],42:[0,.75,0,0,.575],43:[.13333,.63333,0,0,.89444],44:[.19444,.15556,0,0,.31944],45:[0,.44444,0,0,.38333],46:[0,.15556,0,0,.31944],47:[.25,.75,0,0,.575],48:[0,.64444,0,0,.575],49:[0,.64444,0,0,.575],50:[0,.64444,0,0,.575],51:[0,.64444,0,0,.575],52:[0,.64444,0,0,.575],53:[0,.64444,0,0,.575],54:[0,.64444,0,0,.575],55:[0,.64444,0,0,.575],56:[0,.64444,0,0,.575],57:[0,.64444,0,0,.575],58:[0,.44444,0,0,.31944],59:[.19444,.44444,0,0,.31944],60:[.08556,.58556,0,0,.89444],61:[-.10889,.39111,0,0,.89444],62:[.08556,.58556,0,0,.89444],63:[0,.69444,0,0,.54305],64:[0,.69444,0,0,.89444],65:[0,.68611,0,0,.86944],66:[0,.68611,0,0,.81805],67:[0,.68611,0,0,.83055],68:[0,.68611,0,0,.88194],69:[0,.68611,0,0,.75555],70:[0,.68611,0,0,.72361],71:[0,.68611,0,0,.90416],72:[0,.68611,0,0,.9],73:[0,.68611,0,0,.43611],74:[0,.68611,0,0,.59444],75:[0,.68611,0,0,.90138],76:[0,.68611,0,0,.69166],77:[0,.68611,0,0,1.09166],78:[0,.68611,0,0,.9],79:[0,.68611,0,0,.86388],80:[0,.68611,0,0,.78611],81:[.19444,.68611,0,0,.86388],82:[0,.68611,0,0,.8625],83:[0,.68611,0,0,.63889],84:[0,.68611,0,0,.8],85:[0,.68611,0,0,.88472],86:[0,.68611,.01597,0,.86944],87:[0,.68611,.01597,0,1.18888],88:[0,.68611,0,0,.86944],89:[0,.68611,.02875,0,.86944],90:[0,.68611,0,0,.70277],91:[.25,.75,0,0,.31944],92:[.25,.75,0,0,.575],93:[.25,.75,0,0,.31944],94:[0,.69444,0,0,.575],95:[.31,.13444,.03194,0,.575],97:[0,.44444,0,0,.55902],98:[0,.69444,0,0,.63889],99:[0,.44444,0,0,.51111],100:[0,.69444,0,0,.63889],101:[0,.44444,0,0,.52708],102:[0,.69444,.10903,0,.35139],103:[.19444,.44444,.01597,0,.575],104:[0,.69444,0,0,.63889],105:[0,.69444,0,0,.31944],106:[.19444,.69444,0,0,.35139],107:[0,.69444,0,0,.60694],108:[0,.69444,0,0,.31944],109:[0,.44444,0,0,.95833],110:[0,.44444,0,0,.63889],111:[0,.44444,0,0,.575],112:[.19444,.44444,0,0,.63889],113:[.19444,.44444,0,0,.60694],114:[0,.44444,0,0,.47361],115:[0,.44444,0,0,.45361],116:[0,.63492,0,0,.44722],117:[0,.44444,0,0,.63889],118:[0,.44444,.01597,0,.60694],119:[0,.44444,.01597,0,.83055],120:[0,.44444,0,0,.60694],121:[.19444,.44444,.01597,0,.60694],122:[0,.44444,0,0,.51111],123:[.25,.75,0,0,.575],124:[.25,.75,0,0,.31944],125:[.25,.75,0,0,.575],126:[.35,.34444,0,0,.575],160:[0,0,0,0,.25],163:[0,.69444,0,0,.86853],168:[0,.69444,0,0,.575],172:[0,.44444,0,0,.76666],176:[0,.69444,0,0,.86944],177:[.13333,.63333,0,0,.89444],184:[.17014,0,0,0,.51111],198:[0,.68611,0,0,1.04166],215:[.13333,.63333,0,0,.89444],216:[.04861,.73472,0,0,.89444],223:[0,.69444,0,0,.59722],230:[0,.44444,0,0,.83055],247:[.13333,.63333,0,0,.89444],248:[.09722,.54167,0,0,.575],305:[0,.44444,0,0,.31944],338:[0,.68611,0,0,1.16944],339:[0,.44444,0,0,.89444],567:[.19444,.44444,0,0,.35139],710:[0,.69444,0,0,.575],711:[0,.63194,0,0,.575],713:[0,.59611,0,0,.575],714:[0,.69444,0,0,.575],715:[0,.69444,0,0,.575],728:[0,.69444,0,0,.575],729:[0,.69444,0,0,.31944],730:[0,.69444,0,0,.86944],732:[0,.69444,0,0,.575],733:[0,.69444,0,0,.575],915:[0,.68611,0,0,.69166],916:[0,.68611,0,0,.95833],920:[0,.68611,0,0,.89444],923:[0,.68611,0,0,.80555],926:[0,.68611,0,0,.76666],928:[0,.68611,0,0,.9],931:[0,.68611,0,0,.83055],933:[0,.68611,0,0,.89444],934:[0,.68611,0,0,.83055],936:[0,.68611,0,0,.89444],937:[0,.68611,0,0,.83055],8211:[0,.44444,.03194,0,.575],8212:[0,.44444,.03194,0,1.14999],8216:[0,.69444,0,0,.31944],8217:[0,.69444,0,0,.31944],8220:[0,.69444,0,0,.60278],8221:[0,.69444,0,0,.60278],8224:[.19444,.69444,0,0,.51111],8225:[.19444,.69444,0,0,.51111],8242:[0,.55556,0,0,.34444],8407:[0,.72444,.15486,0,.575],8463:[0,.69444,0,0,.66759],8465:[0,.69444,0,0,.83055],8467:[0,.69444,0,0,.47361],8472:[.19444,.44444,0,0,.74027],8476:[0,.69444,0,0,.83055],8501:[0,.69444,0,0,.70277],8592:[-.10889,.39111,0,0,1.14999],8593:[.19444,.69444,0,0,.575],8594:[-.10889,.39111,0,0,1.14999],8595:[.19444,.69444,0,0,.575],8596:[-.10889,.39111,0,0,1.14999],8597:[.25,.75,0,0,.575],8598:[.19444,.69444,0,0,1.14999],8599:[.19444,.69444,0,0,1.14999],8600:[.19444,.69444,0,0,1.14999],8601:[.19444,.69444,0,0,1.14999],8636:[-.10889,.39111,0,0,1.14999],8637:[-.10889,.39111,0,0,1.14999],8640:[-.10889,.39111,0,0,1.14999],8641:[-.10889,.39111,0,0,1.14999],8656:[-.10889,.39111,0,0,1.14999],8657:[.19444,.69444,0,0,.70277],8658:[-.10889,.39111,0,0,1.14999],8659:[.19444,.69444,0,0,.70277],8660:[-.10889,.39111,0,0,1.14999],8661:[.25,.75,0,0,.70277],8704:[0,.69444,0,0,.63889],8706:[0,.69444,.06389,0,.62847],8707:[0,.69444,0,0,.63889],8709:[.05556,.75,0,0,.575],8711:[0,.68611,0,0,.95833],8712:[.08556,.58556,0,0,.76666],8715:[.08556,.58556,0,0,.76666],8722:[.13333,.63333,0,0,.89444],8723:[.13333,.63333,0,0,.89444],8725:[.25,.75,0,0,.575],8726:[.25,.75,0,0,.575],8727:[-.02778,.47222,0,0,.575],8728:[-.02639,.47361,0,0,.575],8729:[-.02639,.47361,0,0,.575],8730:[.18,.82,0,0,.95833],8733:[0,.44444,0,0,.89444],8734:[0,.44444,0,0,1.14999],8736:[0,.69224,0,0,.72222],8739:[.25,.75,0,0,.31944],8741:[.25,.75,0,0,.575],8743:[0,.55556,0,0,.76666],8744:[0,.55556,0,0,.76666],8745:[0,.55556,0,0,.76666],8746:[0,.55556,0,0,.76666],8747:[.19444,.69444,.12778,0,.56875],8764:[-.10889,.39111,0,0,.89444],8768:[.19444,.69444,0,0,.31944],8771:[.00222,.50222,0,0,.89444],8773:[.027,.638,0,0,.894],8776:[.02444,.52444,0,0,.89444],8781:[.00222,.50222,0,0,.89444],8801:[.00222,.50222,0,0,.89444],8804:[.19667,.69667,0,0,.89444],8805:[.19667,.69667,0,0,.89444],8810:[.08556,.58556,0,0,1.14999],8811:[.08556,.58556,0,0,1.14999],8826:[.08556,.58556,0,0,.89444],8827:[.08556,.58556,0,0,.89444],8834:[.08556,.58556,0,0,.89444],8835:[.08556,.58556,0,0,.89444],8838:[.19667,.69667,0,0,.89444],8839:[.19667,.69667,0,0,.89444],8846:[0,.55556,0,0,.76666],8849:[.19667,.69667,0,0,.89444],8850:[.19667,.69667,0,0,.89444],8851:[0,.55556,0,0,.76666],8852:[0,.55556,0,0,.76666],8853:[.13333,.63333,0,0,.89444],8854:[.13333,.63333,0,0,.89444],8855:[.13333,.63333,0,0,.89444],8856:[.13333,.63333,0,0,.89444],8857:[.13333,.63333,0,0,.89444],8866:[0,.69444,0,0,.70277],8867:[0,.69444,0,0,.70277],8868:[0,.69444,0,0,.89444],8869:[0,.69444,0,0,.89444],8900:[-.02639,.47361,0,0,.575],8901:[-.02639,.47361,0,0,.31944],8902:[-.02778,.47222,0,0,.575],8968:[.25,.75,0,0,.51111],8969:[.25,.75,0,0,.51111],8970:[.25,.75,0,0,.51111],8971:[.25,.75,0,0,.51111],8994:[-.13889,.36111,0,0,1.14999],8995:[-.13889,.36111,0,0,1.14999],9651:[.19444,.69444,0,0,1.02222],9657:[-.02778,.47222,0,0,.575],9661:[.19444,.69444,0,0,1.02222],9667:[-.02778,.47222,0,0,.575],9711:[.19444,.69444,0,0,1.14999],9824:[.12963,.69444,0,0,.89444],9825:[.12963,.69444,0,0,.89444],9826:[.12963,.69444,0,0,.89444],9827:[.12963,.69444,0,0,.89444],9837:[0,.75,0,0,.44722],9838:[.19444,.69444,0,0,.44722],9839:[.19444,.69444,0,0,.44722],10216:[.25,.75,0,0,.44722],10217:[.25,.75,0,0,.44722],10815:[0,.68611,0,0,.9],10927:[.19667,.69667,0,0,.89444],10928:[.19667,.69667,0,0,.89444],57376:[.19444,.69444,0,0,0]},"Main-BoldItalic":{32:[0,0,0,0,.25],33:[0,.69444,.11417,0,.38611],34:[0,.69444,.07939,0,.62055],35:[.19444,.69444,.06833,0,.94444],37:[.05556,.75,.12861,0,.94444],38:[0,.69444,.08528,0,.88555],39:[0,.69444,.12945,0,.35555],40:[.25,.75,.15806,0,.47333],41:[.25,.75,.03306,0,.47333],42:[0,.75,.14333,0,.59111],43:[.10333,.60333,.03306,0,.88555],44:[.19444,.14722,0,0,.35555],45:[0,.44444,.02611,0,.41444],46:[0,.14722,0,0,.35555],47:[.25,.75,.15806,0,.59111],48:[0,.64444,.13167,0,.59111],49:[0,.64444,.13167,0,.59111],50:[0,.64444,.13167,0,.59111],51:[0,.64444,.13167,0,.59111],52:[.19444,.64444,.13167,0,.59111],53:[0,.64444,.13167,0,.59111],54:[0,.64444,.13167,0,.59111],55:[.19444,.64444,.13167,0,.59111],56:[0,.64444,.13167,0,.59111],57:[0,.64444,.13167,0,.59111],58:[0,.44444,.06695,0,.35555],59:[.19444,.44444,.06695,0,.35555],61:[-.10889,.39111,.06833,0,.88555],63:[0,.69444,.11472,0,.59111],64:[0,.69444,.09208,0,.88555],65:[0,.68611,0,0,.86555],66:[0,.68611,.0992,0,.81666],67:[0,.68611,.14208,0,.82666],68:[0,.68611,.09062,0,.87555],69:[0,.68611,.11431,0,.75666],70:[0,.68611,.12903,0,.72722],71:[0,.68611,.07347,0,.89527],72:[0,.68611,.17208,0,.8961],73:[0,.68611,.15681,0,.47166],74:[0,.68611,.145,0,.61055],75:[0,.68611,.14208,0,.89499],76:[0,.68611,0,0,.69777],77:[0,.68611,.17208,0,1.07277],78:[0,.68611,.17208,0,.8961],79:[0,.68611,.09062,0,.85499],80:[0,.68611,.0992,0,.78721],81:[.19444,.68611,.09062,0,.85499],82:[0,.68611,.02559,0,.85944],83:[0,.68611,.11264,0,.64999],84:[0,.68611,.12903,0,.7961],85:[0,.68611,.17208,0,.88083],86:[0,.68611,.18625,0,.86555],87:[0,.68611,.18625,0,1.15999],88:[0,.68611,.15681,0,.86555],89:[0,.68611,.19803,0,.86555],90:[0,.68611,.14208,0,.70888],91:[.25,.75,.1875,0,.35611],93:[.25,.75,.09972,0,.35611],94:[0,.69444,.06709,0,.59111],95:[.31,.13444,.09811,0,.59111],97:[0,.44444,.09426,0,.59111],98:[0,.69444,.07861,0,.53222],99:[0,.44444,.05222,0,.53222],100:[0,.69444,.10861,0,.59111],101:[0,.44444,.085,0,.53222],102:[.19444,.69444,.21778,0,.4],103:[.19444,.44444,.105,0,.53222],104:[0,.69444,.09426,0,.59111],105:[0,.69326,.11387,0,.35555],106:[.19444,.69326,.1672,0,.35555],107:[0,.69444,.11111,0,.53222],108:[0,.69444,.10861,0,.29666],109:[0,.44444,.09426,0,.94444],110:[0,.44444,.09426,0,.64999],111:[0,.44444,.07861,0,.59111],112:[.19444,.44444,.07861,0,.59111],113:[.19444,.44444,.105,0,.53222],114:[0,.44444,.11111,0,.50167],115:[0,.44444,.08167,0,.48694],116:[0,.63492,.09639,0,.385],117:[0,.44444,.09426,0,.62055],118:[0,.44444,.11111,0,.53222],119:[0,.44444,.11111,0,.76777],120:[0,.44444,.12583,0,.56055],121:[.19444,.44444,.105,0,.56166],122:[0,.44444,.13889,0,.49055],126:[.35,.34444,.11472,0,.59111],160:[0,0,0,0,.25],168:[0,.69444,.11473,0,.59111],176:[0,.69444,0,0,.94888],184:[.17014,0,0,0,.53222],198:[0,.68611,.11431,0,1.02277],216:[.04861,.73472,.09062,0,.88555],223:[.19444,.69444,.09736,0,.665],230:[0,.44444,.085,0,.82666],248:[.09722,.54167,.09458,0,.59111],305:[0,.44444,.09426,0,.35555],338:[0,.68611,.11431,0,1.14054],339:[0,.44444,.085,0,.82666],567:[.19444,.44444,.04611,0,.385],710:[0,.69444,.06709,0,.59111],711:[0,.63194,.08271,0,.59111],713:[0,.59444,.10444,0,.59111],714:[0,.69444,.08528,0,.59111],715:[0,.69444,0,0,.59111],728:[0,.69444,.10333,0,.59111],729:[0,.69444,.12945,0,.35555],730:[0,.69444,0,0,.94888],732:[0,.69444,.11472,0,.59111],733:[0,.69444,.11472,0,.59111],915:[0,.68611,.12903,0,.69777],916:[0,.68611,0,0,.94444],920:[0,.68611,.09062,0,.88555],923:[0,.68611,0,0,.80666],926:[0,.68611,.15092,0,.76777],928:[0,.68611,.17208,0,.8961],931:[0,.68611,.11431,0,.82666],933:[0,.68611,.10778,0,.88555],934:[0,.68611,.05632,0,.82666],936:[0,.68611,.10778,0,.88555],937:[0,.68611,.0992,0,.82666],8211:[0,.44444,.09811,0,.59111],8212:[0,.44444,.09811,0,1.18221],8216:[0,.69444,.12945,0,.35555],8217:[0,.69444,.12945,0,.35555],8220:[0,.69444,.16772,0,.62055],8221:[0,.69444,.07939,0,.62055]},"Main-Italic":{32:[0,0,0,0,.25],33:[0,.69444,.12417,0,.30667],34:[0,.69444,.06961,0,.51444],35:[.19444,.69444,.06616,0,.81777],37:[.05556,.75,.13639,0,.81777],38:[0,.69444,.09694,0,.76666],39:[0,.69444,.12417,0,.30667],40:[.25,.75,.16194,0,.40889],41:[.25,.75,.03694,0,.40889],42:[0,.75,.14917,0,.51111],43:[.05667,.56167,.03694,0,.76666],44:[.19444,.10556,0,0,.30667],45:[0,.43056,.02826,0,.35778],46:[0,.10556,0,0,.30667],47:[.25,.75,.16194,0,.51111],48:[0,.64444,.13556,0,.51111],49:[0,.64444,.13556,0,.51111],50:[0,.64444,.13556,0,.51111],51:[0,.64444,.13556,0,.51111],52:[.19444,.64444,.13556,0,.51111],53:[0,.64444,.13556,0,.51111],54:[0,.64444,.13556,0,.51111],55:[.19444,.64444,.13556,0,.51111],56:[0,.64444,.13556,0,.51111],57:[0,.64444,.13556,0,.51111],58:[0,.43056,.0582,0,.30667],59:[.19444,.43056,.0582,0,.30667],61:[-.13313,.36687,.06616,0,.76666],63:[0,.69444,.1225,0,.51111],64:[0,.69444,.09597,0,.76666],65:[0,.68333,0,0,.74333],66:[0,.68333,.10257,0,.70389],67:[0,.68333,.14528,0,.71555],68:[0,.68333,.09403,0,.755],69:[0,.68333,.12028,0,.67833],70:[0,.68333,.13305,0,.65277],71:[0,.68333,.08722,0,.77361],72:[0,.68333,.16389,0,.74333],73:[0,.68333,.15806,0,.38555],74:[0,.68333,.14028,0,.525],75:[0,.68333,.14528,0,.76888],76:[0,.68333,0,0,.62722],77:[0,.68333,.16389,0,.89666],78:[0,.68333,.16389,0,.74333],79:[0,.68333,.09403,0,.76666],80:[0,.68333,.10257,0,.67833],81:[.19444,.68333,.09403,0,.76666],82:[0,.68333,.03868,0,.72944],83:[0,.68333,.11972,0,.56222],84:[0,.68333,.13305,0,.71555],85:[0,.68333,.16389,0,.74333],86:[0,.68333,.18361,0,.74333],87:[0,.68333,.18361,0,.99888],88:[0,.68333,.15806,0,.74333],89:[0,.68333,.19383,0,.74333],90:[0,.68333,.14528,0,.61333],91:[.25,.75,.1875,0,.30667],93:[.25,.75,.10528,0,.30667],94:[0,.69444,.06646,0,.51111],95:[.31,.12056,.09208,0,.51111],97:[0,.43056,.07671,0,.51111],98:[0,.69444,.06312,0,.46],99:[0,.43056,.05653,0,.46],100:[0,.69444,.10333,0,.51111],101:[0,.43056,.07514,0,.46],102:[.19444,.69444,.21194,0,.30667],103:[.19444,.43056,.08847,0,.46],104:[0,.69444,.07671,0,.51111],105:[0,.65536,.1019,0,.30667],106:[.19444,.65536,.14467,0,.30667],107:[0,.69444,.10764,0,.46],108:[0,.69444,.10333,0,.25555],109:[0,.43056,.07671,0,.81777],110:[0,.43056,.07671,0,.56222],111:[0,.43056,.06312,0,.51111],112:[.19444,.43056,.06312,0,.51111],113:[.19444,.43056,.08847,0,.46],114:[0,.43056,.10764,0,.42166],115:[0,.43056,.08208,0,.40889],116:[0,.61508,.09486,0,.33222],117:[0,.43056,.07671,0,.53666],118:[0,.43056,.10764,0,.46],119:[0,.43056,.10764,0,.66444],120:[0,.43056,.12042,0,.46389],121:[.19444,.43056,.08847,0,.48555],122:[0,.43056,.12292,0,.40889],126:[.35,.31786,.11585,0,.51111],160:[0,0,0,0,.25],168:[0,.66786,.10474,0,.51111],176:[0,.69444,0,0,.83129],184:[.17014,0,0,0,.46],198:[0,.68333,.12028,0,.88277],216:[.04861,.73194,.09403,0,.76666],223:[.19444,.69444,.10514,0,.53666],230:[0,.43056,.07514,0,.71555],248:[.09722,.52778,.09194,0,.51111],338:[0,.68333,.12028,0,.98499],339:[0,.43056,.07514,0,.71555],710:[0,.69444,.06646,0,.51111],711:[0,.62847,.08295,0,.51111],713:[0,.56167,.10333,0,.51111],714:[0,.69444,.09694,0,.51111],715:[0,.69444,0,0,.51111],728:[0,.69444,.10806,0,.51111],729:[0,.66786,.11752,0,.30667],730:[0,.69444,0,0,.83129],732:[0,.66786,.11585,0,.51111],733:[0,.69444,.1225,0,.51111],915:[0,.68333,.13305,0,.62722],916:[0,.68333,0,0,.81777],920:[0,.68333,.09403,0,.76666],923:[0,.68333,0,0,.69222],926:[0,.68333,.15294,0,.66444],928:[0,.68333,.16389,0,.74333],931:[0,.68333,.12028,0,.71555],933:[0,.68333,.11111,0,.76666],934:[0,.68333,.05986,0,.71555],936:[0,.68333,.11111,0,.76666],937:[0,.68333,.10257,0,.71555],8211:[0,.43056,.09208,0,.51111],8212:[0,.43056,.09208,0,1.02222],8216:[0,.69444,.12417,0,.30667],8217:[0,.69444,.12417,0,.30667],8220:[0,.69444,.1685,0,.51444],8221:[0,.69444,.06961,0,.51444],8463:[0,.68889,0,0,.54028]},"Main-Regular":{32:[0,0,0,0,.25],33:[0,.69444,0,0,.27778],34:[0,.69444,0,0,.5],35:[.19444,.69444,0,0,.83334],36:[.05556,.75,0,0,.5],37:[.05556,.75,0,0,.83334],38:[0,.69444,0,0,.77778],39:[0,.69444,0,0,.27778],40:[.25,.75,0,0,.38889],41:[.25,.75,0,0,.38889],42:[0,.75,0,0,.5],43:[.08333,.58333,0,0,.77778],44:[.19444,.10556,0,0,.27778],45:[0,.43056,0,0,.33333],46:[0,.10556,0,0,.27778],47:[.25,.75,0,0,.5],48:[0,.64444,0,0,.5],49:[0,.64444,0,0,.5],50:[0,.64444,0,0,.5],51:[0,.64444,0,0,.5],52:[0,.64444,0,0,.5],53:[0,.64444,0,0,.5],54:[0,.64444,0,0,.5],55:[0,.64444,0,0,.5],56:[0,.64444,0,0,.5],57:[0,.64444,0,0,.5],58:[0,.43056,0,0,.27778],59:[.19444,.43056,0,0,.27778],60:[.0391,.5391,0,0,.77778],61:[-.13313,.36687,0,0,.77778],62:[.0391,.5391,0,0,.77778],63:[0,.69444,0,0,.47222],64:[0,.69444,0,0,.77778],65:[0,.68333,0,0,.75],66:[0,.68333,0,0,.70834],67:[0,.68333,0,0,.72222],68:[0,.68333,0,0,.76389],69:[0,.68333,0,0,.68056],70:[0,.68333,0,0,.65278],71:[0,.68333,0,0,.78472],72:[0,.68333,0,0,.75],73:[0,.68333,0,0,.36111],74:[0,.68333,0,0,.51389],75:[0,.68333,0,0,.77778],76:[0,.68333,0,0,.625],77:[0,.68333,0,0,.91667],78:[0,.68333,0,0,.75],79:[0,.68333,0,0,.77778],80:[0,.68333,0,0,.68056],81:[.19444,.68333,0,0,.77778],82:[0,.68333,0,0,.73611],83:[0,.68333,0,0,.55556],84:[0,.68333,0,0,.72222],85:[0,.68333,0,0,.75],86:[0,.68333,.01389,0,.75],87:[0,.68333,.01389,0,1.02778],88:[0,.68333,0,0,.75],89:[0,.68333,.025,0,.75],90:[0,.68333,0,0,.61111],91:[.25,.75,0,0,.27778],92:[.25,.75,0,0,.5],93:[.25,.75,0,0,.27778],94:[0,.69444,0,0,.5],95:[.31,.12056,.02778,0,.5],97:[0,.43056,0,0,.5],98:[0,.69444,0,0,.55556],99:[0,.43056,0,0,.44445],100:[0,.69444,0,0,.55556],101:[0,.43056,0,0,.44445],102:[0,.69444,.07778,0,.30556],103:[.19444,.43056,.01389,0,.5],104:[0,.69444,0,0,.55556],105:[0,.66786,0,0,.27778],106:[.19444,.66786,0,0,.30556],107:[0,.69444,0,0,.52778],108:[0,.69444,0,0,.27778],109:[0,.43056,0,0,.83334],110:[0,.43056,0,0,.55556],111:[0,.43056,0,0,.5],112:[.19444,.43056,0,0,.55556],113:[.19444,.43056,0,0,.52778],114:[0,.43056,0,0,.39167],115:[0,.43056,0,0,.39445],116:[0,.61508,0,0,.38889],117:[0,.43056,0,0,.55556],118:[0,.43056,.01389,0,.52778],119:[0,.43056,.01389,0,.72222],120:[0,.43056,0,0,.52778],121:[.19444,.43056,.01389,0,.52778],122:[0,.43056,0,0,.44445],123:[.25,.75,0,0,.5],124:[.25,.75,0,0,.27778],125:[.25,.75,0,0,.5],126:[.35,.31786,0,0,.5],160:[0,0,0,0,.25],163:[0,.69444,0,0,.76909],167:[.19444,.69444,0,0,.44445],168:[0,.66786,0,0,.5],172:[0,.43056,0,0,.66667],176:[0,.69444,0,0,.75],177:[.08333,.58333,0,0,.77778],182:[.19444,.69444,0,0,.61111],184:[.17014,0,0,0,.44445],198:[0,.68333,0,0,.90278],215:[.08333,.58333,0,0,.77778],216:[.04861,.73194,0,0,.77778],223:[0,.69444,0,0,.5],230:[0,.43056,0,0,.72222],247:[.08333,.58333,0,0,.77778],248:[.09722,.52778,0,0,.5],305:[0,.43056,0,0,.27778],338:[0,.68333,0,0,1.01389],339:[0,.43056,0,0,.77778],567:[.19444,.43056,0,0,.30556],710:[0,.69444,0,0,.5],711:[0,.62847,0,0,.5],713:[0,.56778,0,0,.5],714:[0,.69444,0,0,.5],715:[0,.69444,0,0,.5],728:[0,.69444,0,0,.5],729:[0,.66786,0,0,.27778],730:[0,.69444,0,0,.75],732:[0,.66786,0,0,.5],733:[0,.69444,0,0,.5],915:[0,.68333,0,0,.625],916:[0,.68333,0,0,.83334],920:[0,.68333,0,0,.77778],923:[0,.68333,0,0,.69445],926:[0,.68333,0,0,.66667],928:[0,.68333,0,0,.75],931:[0,.68333,0,0,.72222],933:[0,.68333,0,0,.77778],934:[0,.68333,0,0,.72222],936:[0,.68333,0,0,.77778],937:[0,.68333,0,0,.72222],8211:[0,.43056,.02778,0,.5],8212:[0,.43056,.02778,0,1],8216:[0,.69444,0,0,.27778],8217:[0,.69444,0,0,.27778],8220:[0,.69444,0,0,.5],8221:[0,.69444,0,0,.5],8224:[.19444,.69444,0,0,.44445],8225:[.19444,.69444,0,0,.44445],8230:[0,.123,0,0,1.172],8242:[0,.55556,0,0,.275],8407:[0,.71444,.15382,0,.5],8463:[0,.68889,0,0,.54028],8465:[0,.69444,0,0,.72222],8467:[0,.69444,0,.11111,.41667],8472:[.19444,.43056,0,.11111,.63646],8476:[0,.69444,0,0,.72222],8501:[0,.69444,0,0,.61111],8592:[-.13313,.36687,0,0,1],8593:[.19444,.69444,0,0,.5],8594:[-.13313,.36687,0,0,1],8595:[.19444,.69444,0,0,.5],8596:[-.13313,.36687,0,0,1],8597:[.25,.75,0,0,.5],8598:[.19444,.69444,0,0,1],8599:[.19444,.69444,0,0,1],8600:[.19444,.69444,0,0,1],8601:[.19444,.69444,0,0,1],8614:[.011,.511,0,0,1],8617:[.011,.511,0,0,1.126],8618:[.011,.511,0,0,1.126],8636:[-.13313,.36687,0,0,1],8637:[-.13313,.36687,0,0,1],8640:[-.13313,.36687,0,0,1],8641:[-.13313,.36687,0,0,1],8652:[.011,.671,0,0,1],8656:[-.13313,.36687,0,0,1],8657:[.19444,.69444,0,0,.61111],8658:[-.13313,.36687,0,0,1],8659:[.19444,.69444,0,0,.61111],8660:[-.13313,.36687,0,0,1],8661:[.25,.75,0,0,.61111],8704:[0,.69444,0,0,.55556],8706:[0,.69444,.05556,.08334,.5309],8707:[0,.69444,0,0,.55556],8709:[.05556,.75,0,0,.5],8711:[0,.68333,0,0,.83334],8712:[.0391,.5391,0,0,.66667],8715:[.0391,.5391,0,0,.66667],8722:[.08333,.58333,0,0,.77778],8723:[.08333,.58333,0,0,.77778],8725:[.25,.75,0,0,.5],8726:[.25,.75,0,0,.5],8727:[-.03472,.46528,0,0,.5],8728:[-.05555,.44445,0,0,.5],8729:[-.05555,.44445,0,0,.5],8730:[.2,.8,0,0,.83334],8733:[0,.43056,0,0,.77778],8734:[0,.43056,0,0,1],8736:[0,.69224,0,0,.72222],8739:[.25,.75,0,0,.27778],8741:[.25,.75,0,0,.5],8743:[0,.55556,0,0,.66667],8744:[0,.55556,0,0,.66667],8745:[0,.55556,0,0,.66667],8746:[0,.55556,0,0,.66667],8747:[.19444,.69444,.11111,0,.41667],8764:[-.13313,.36687,0,0,.77778],8768:[.19444,.69444,0,0,.27778],8771:[-.03625,.46375,0,0,.77778],8773:[-.022,.589,0,0,.778],8776:[-.01688,.48312,0,0,.77778],8781:[-.03625,.46375,0,0,.77778],8784:[-.133,.673,0,0,.778],8801:[-.03625,.46375,0,0,.77778],8804:[.13597,.63597,0,0,.77778],8805:[.13597,.63597,0,0,.77778],8810:[.0391,.5391,0,0,1],8811:[.0391,.5391,0,0,1],8826:[.0391,.5391,0,0,.77778],8827:[.0391,.5391,0,0,.77778],8834:[.0391,.5391,0,0,.77778],8835:[.0391,.5391,0,0,.77778],8838:[.13597,.63597,0,0,.77778],8839:[.13597,.63597,0,0,.77778],8846:[0,.55556,0,0,.66667],8849:[.13597,.63597,0,0,.77778],8850:[.13597,.63597,0,0,.77778],8851:[0,.55556,0,0,.66667],8852:[0,.55556,0,0,.66667],8853:[.08333,.58333,0,0,.77778],8854:[.08333,.58333,0,0,.77778],8855:[.08333,.58333,0,0,.77778],8856:[.08333,.58333,0,0,.77778],8857:[.08333,.58333,0,0,.77778],8866:[0,.69444,0,0,.61111],8867:[0,.69444,0,0,.61111],8868:[0,.69444,0,0,.77778],8869:[0,.69444,0,0,.77778],8872:[.249,.75,0,0,.867],8900:[-.05555,.44445,0,0,.5],8901:[-.05555,.44445,0,0,.27778],8902:[-.03472,.46528,0,0,.5],8904:[.005,.505,0,0,.9],8942:[.03,.903,0,0,.278],8943:[-.19,.313,0,0,1.172],8945:[-.1,.823,0,0,1.282],8968:[.25,.75,0,0,.44445],8969:[.25,.75,0,0,.44445],8970:[.25,.75,0,0,.44445],8971:[.25,.75,0,0,.44445],8994:[-.14236,.35764,0,0,1],8995:[-.14236,.35764,0,0,1],9136:[.244,.744,0,0,.412],9137:[.244,.745,0,0,.412],9651:[.19444,.69444,0,0,.88889],9657:[-.03472,.46528,0,0,.5],9661:[.19444,.69444,0,0,.88889],9667:[-.03472,.46528,0,0,.5],9711:[.19444,.69444,0,0,1],9824:[.12963,.69444,0,0,.77778],9825:[.12963,.69444,0,0,.77778],9826:[.12963,.69444,0,0,.77778],9827:[.12963,.69444,0,0,.77778],9837:[0,.75,0,0,.38889],9838:[.19444,.69444,0,0,.38889],9839:[.19444,.69444,0,0,.38889],10216:[.25,.75,0,0,.38889],10217:[.25,.75,0,0,.38889],10222:[.244,.744,0,0,.412],10223:[.244,.745,0,0,.412],10229:[.011,.511,0,0,1.609],10230:[.011,.511,0,0,1.638],10231:[.011,.511,0,0,1.859],10232:[.024,.525,0,0,1.609],10233:[.024,.525,0,0,1.638],10234:[.024,.525,0,0,1.858],10236:[.011,.511,0,0,1.638],10815:[0,.68333,0,0,.75],10927:[.13597,.63597,0,0,.77778],10928:[.13597,.63597,0,0,.77778],57376:[.19444,.69444,0,0,0]},"Math-BoldItalic":{32:[0,0,0,0,.25],48:[0,.44444,0,0,.575],49:[0,.44444,0,0,.575],50:[0,.44444,0,0,.575],51:[.19444,.44444,0,0,.575],52:[.19444,.44444,0,0,.575],53:[.19444,.44444,0,0,.575],54:[0,.64444,0,0,.575],55:[.19444,.44444,0,0,.575],56:[0,.64444,0,0,.575],57:[.19444,.44444,0,0,.575],65:[0,.68611,0,0,.86944],66:[0,.68611,.04835,0,.8664],67:[0,.68611,.06979,0,.81694],68:[0,.68611,.03194,0,.93812],69:[0,.68611,.05451,0,.81007],70:[0,.68611,.15972,0,.68889],71:[0,.68611,0,0,.88673],72:[0,.68611,.08229,0,.98229],73:[0,.68611,.07778,0,.51111],74:[0,.68611,.10069,0,.63125],75:[0,.68611,.06979,0,.97118],76:[0,.68611,0,0,.75555],77:[0,.68611,.11424,0,1.14201],78:[0,.68611,.11424,0,.95034],79:[0,.68611,.03194,0,.83666],80:[0,.68611,.15972,0,.72309],81:[.19444,.68611,0,0,.86861],82:[0,.68611,.00421,0,.87235],83:[0,.68611,.05382,0,.69271],84:[0,.68611,.15972,0,.63663],85:[0,.68611,.11424,0,.80027],86:[0,.68611,.25555,0,.67778],87:[0,.68611,.15972,0,1.09305],88:[0,.68611,.07778,0,.94722],89:[0,.68611,.25555,0,.67458],90:[0,.68611,.06979,0,.77257],97:[0,.44444,0,0,.63287],98:[0,.69444,0,0,.52083],99:[0,.44444,0,0,.51342],100:[0,.69444,0,0,.60972],101:[0,.44444,0,0,.55361],102:[.19444,.69444,.11042,0,.56806],103:[.19444,.44444,.03704,0,.5449],104:[0,.69444,0,0,.66759],105:[0,.69326,0,0,.4048],106:[.19444,.69326,.0622,0,.47083],107:[0,.69444,.01852,0,.6037],108:[0,.69444,.0088,0,.34815],109:[0,.44444,0,0,1.0324],110:[0,.44444,0,0,.71296],111:[0,.44444,0,0,.58472],112:[.19444,.44444,0,0,.60092],113:[.19444,.44444,.03704,0,.54213],114:[0,.44444,.03194,0,.5287],115:[0,.44444,0,0,.53125],116:[0,.63492,0,0,.41528],117:[0,.44444,0,0,.68102],118:[0,.44444,.03704,0,.56666],119:[0,.44444,.02778,0,.83148],120:[0,.44444,0,0,.65903],121:[.19444,.44444,.03704,0,.59028],122:[0,.44444,.04213,0,.55509],160:[0,0,0,0,.25],915:[0,.68611,.15972,0,.65694],916:[0,.68611,0,0,.95833],920:[0,.68611,.03194,0,.86722],923:[0,.68611,0,0,.80555],926:[0,.68611,.07458,0,.84125],928:[0,.68611,.08229,0,.98229],931:[0,.68611,.05451,0,.88507],933:[0,.68611,.15972,0,.67083],934:[0,.68611,0,0,.76666],936:[0,.68611,.11653,0,.71402],937:[0,.68611,.04835,0,.8789],945:[0,.44444,0,0,.76064],946:[.19444,.69444,.03403,0,.65972],947:[.19444,.44444,.06389,0,.59003],948:[0,.69444,.03819,0,.52222],949:[0,.44444,0,0,.52882],950:[.19444,.69444,.06215,0,.50833],951:[.19444,.44444,.03704,0,.6],952:[0,.69444,.03194,0,.5618],953:[0,.44444,0,0,.41204],954:[0,.44444,0,0,.66759],955:[0,.69444,0,0,.67083],956:[.19444,.44444,0,0,.70787],957:[0,.44444,.06898,0,.57685],958:[.19444,.69444,.03021,0,.50833],959:[0,.44444,0,0,.58472],960:[0,.44444,.03704,0,.68241],961:[.19444,.44444,0,0,.6118],962:[.09722,.44444,.07917,0,.42361],963:[0,.44444,.03704,0,.68588],964:[0,.44444,.13472,0,.52083],965:[0,.44444,.03704,0,.63055],966:[.19444,.44444,0,0,.74722],967:[.19444,.44444,0,0,.71805],968:[.19444,.69444,.03704,0,.75833],969:[0,.44444,.03704,0,.71782],977:[0,.69444,0,0,.69155],981:[.19444,.69444,0,0,.7125],982:[0,.44444,.03194,0,.975],1009:[.19444,.44444,0,0,.6118],1013:[0,.44444,0,0,.48333],57649:[0,.44444,0,0,.39352],57911:[.19444,.44444,0,0,.43889]},"Math-Italic":{32:[0,0,0,0,.25],48:[0,.43056,0,0,.5],49:[0,.43056,0,0,.5],50:[0,.43056,0,0,.5],51:[.19444,.43056,0,0,.5],52:[.19444,.43056,0,0,.5],53:[.19444,.43056,0,0,.5],54:[0,.64444,0,0,.5],55:[.19444,.43056,0,0,.5],56:[0,.64444,0,0,.5],57:[.19444,.43056,0,0,.5],65:[0,.68333,0,.13889,.75],66:[0,.68333,.05017,.08334,.75851],67:[0,.68333,.07153,.08334,.71472],68:[0,.68333,.02778,.05556,.82792],69:[0,.68333,.05764,.08334,.7382],70:[0,.68333,.13889,.08334,.64306],71:[0,.68333,0,.08334,.78625],72:[0,.68333,.08125,.05556,.83125],73:[0,.68333,.07847,.11111,.43958],74:[0,.68333,.09618,.16667,.55451],75:[0,.68333,.07153,.05556,.84931],76:[0,.68333,0,.02778,.68056],77:[0,.68333,.10903,.08334,.97014],78:[0,.68333,.10903,.08334,.80347],79:[0,.68333,.02778,.08334,.76278],80:[0,.68333,.13889,.08334,.64201],81:[.19444,.68333,0,.08334,.79056],82:[0,.68333,.00773,.08334,.75929],83:[0,.68333,.05764,.08334,.6132],84:[0,.68333,.13889,.08334,.58438],85:[0,.68333,.10903,.02778,.68278],86:[0,.68333,.22222,0,.58333],87:[0,.68333,.13889,0,.94445],88:[0,.68333,.07847,.08334,.82847],89:[0,.68333,.22222,0,.58056],90:[0,.68333,.07153,.08334,.68264],97:[0,.43056,0,0,.52859],98:[0,.69444,0,0,.42917],99:[0,.43056,0,.05556,.43276],100:[0,.69444,0,.16667,.52049],101:[0,.43056,0,.05556,.46563],102:[.19444,.69444,.10764,.16667,.48959],103:[.19444,.43056,.03588,.02778,.47697],104:[0,.69444,0,0,.57616],105:[0,.65952,0,0,.34451],106:[.19444,.65952,.05724,0,.41181],107:[0,.69444,.03148,0,.5206],108:[0,.69444,.01968,.08334,.29838],109:[0,.43056,0,0,.87801],110:[0,.43056,0,0,.60023],111:[0,.43056,0,.05556,.48472],112:[.19444,.43056,0,.08334,.50313],113:[.19444,.43056,.03588,.08334,.44641],114:[0,.43056,.02778,.05556,.45116],115:[0,.43056,0,.05556,.46875],116:[0,.61508,0,.08334,.36111],117:[0,.43056,0,.02778,.57246],118:[0,.43056,.03588,.02778,.48472],119:[0,.43056,.02691,.08334,.71592],120:[0,.43056,0,.02778,.57153],121:[.19444,.43056,.03588,.05556,.49028],122:[0,.43056,.04398,.05556,.46505],160:[0,0,0,0,.25],915:[0,.68333,.13889,.08334,.61528],916:[0,.68333,0,.16667,.83334],920:[0,.68333,.02778,.08334,.76278],923:[0,.68333,0,.16667,.69445],926:[0,.68333,.07569,.08334,.74236],928:[0,.68333,.08125,.05556,.83125],931:[0,.68333,.05764,.08334,.77986],933:[0,.68333,.13889,.05556,.58333],934:[0,.68333,0,.08334,.66667],936:[0,.68333,.11,.05556,.61222],937:[0,.68333,.05017,.08334,.7724],945:[0,.43056,.0037,.02778,.6397],946:[.19444,.69444,.05278,.08334,.56563],947:[.19444,.43056,.05556,0,.51773],948:[0,.69444,.03785,.05556,.44444],949:[0,.43056,0,.08334,.46632],950:[.19444,.69444,.07378,.08334,.4375],951:[.19444,.43056,.03588,.05556,.49653],952:[0,.69444,.02778,.08334,.46944],953:[0,.43056,0,.05556,.35394],954:[0,.43056,0,0,.57616],955:[0,.69444,0,0,.58334],956:[.19444,.43056,0,.02778,.60255],957:[0,.43056,.06366,.02778,.49398],958:[.19444,.69444,.04601,.11111,.4375],959:[0,.43056,0,.05556,.48472],960:[0,.43056,.03588,0,.57003],961:[.19444,.43056,0,.08334,.51702],962:[.09722,.43056,.07986,.08334,.36285],963:[0,.43056,.03588,0,.57141],964:[0,.43056,.1132,.02778,.43715],965:[0,.43056,.03588,.02778,.54028],966:[.19444,.43056,0,.08334,.65417],967:[.19444,.43056,0,.05556,.62569],968:[.19444,.69444,.03588,.11111,.65139],969:[0,.43056,.03588,0,.62245],977:[0,.69444,0,.08334,.59144],981:[.19444,.69444,0,.08334,.59583],982:[0,.43056,.02778,0,.82813],1009:[.19444,.43056,0,.08334,.51702],1013:[0,.43056,0,.05556,.4059],57649:[0,.43056,0,.02778,.32246],57911:[.19444,.43056,0,.08334,.38403]},"SansSerif-Bold":{32:[0,0,0,0,.25],33:[0,.69444,0,0,.36667],34:[0,.69444,0,0,.55834],35:[.19444,.69444,0,0,.91667],36:[.05556,.75,0,0,.55],37:[.05556,.75,0,0,1.02912],38:[0,.69444,0,0,.83056],39:[0,.69444,0,0,.30556],40:[.25,.75,0,0,.42778],41:[.25,.75,0,0,.42778],42:[0,.75,0,0,.55],43:[.11667,.61667,0,0,.85556],44:[.10556,.13056,0,0,.30556],45:[0,.45833,0,0,.36667],46:[0,.13056,0,0,.30556],47:[.25,.75,0,0,.55],48:[0,.69444,0,0,.55],49:[0,.69444,0,0,.55],50:[0,.69444,0,0,.55],51:[0,.69444,0,0,.55],52:[0,.69444,0,0,.55],53:[0,.69444,0,0,.55],54:[0,.69444,0,0,.55],55:[0,.69444,0,0,.55],56:[0,.69444,0,0,.55],57:[0,.69444,0,0,.55],58:[0,.45833,0,0,.30556],59:[.10556,.45833,0,0,.30556],61:[-.09375,.40625,0,0,.85556],63:[0,.69444,0,0,.51945],64:[0,.69444,0,0,.73334],65:[0,.69444,0,0,.73334],66:[0,.69444,0,0,.73334],67:[0,.69444,0,0,.70278],68:[0,.69444,0,0,.79445],69:[0,.69444,0,0,.64167],70:[0,.69444,0,0,.61111],71:[0,.69444,0,0,.73334],72:[0,.69444,0,0,.79445],73:[0,.69444,0,0,.33056],74:[0,.69444,0,0,.51945],75:[0,.69444,0,0,.76389],76:[0,.69444,0,0,.58056],77:[0,.69444,0,0,.97778],78:[0,.69444,0,0,.79445],79:[0,.69444,0,0,.79445],80:[0,.69444,0,0,.70278],81:[.10556,.69444,0,0,.79445],82:[0,.69444,0,0,.70278],83:[0,.69444,0,0,.61111],84:[0,.69444,0,0,.73334],85:[0,.69444,0,0,.76389],86:[0,.69444,.01528,0,.73334],87:[0,.69444,.01528,0,1.03889],88:[0,.69444,0,0,.73334],89:[0,.69444,.0275,0,.73334],90:[0,.69444,0,0,.67223],91:[.25,.75,0,0,.34306],93:[.25,.75,0,0,.34306],94:[0,.69444,0,0,.55],95:[.35,.10833,.03056,0,.55],97:[0,.45833,0,0,.525],98:[0,.69444,0,0,.56111],99:[0,.45833,0,0,.48889],100:[0,.69444,0,0,.56111],101:[0,.45833,0,0,.51111],102:[0,.69444,.07639,0,.33611],103:[.19444,.45833,.01528,0,.55],104:[0,.69444,0,0,.56111],105:[0,.69444,0,0,.25556],106:[.19444,.69444,0,0,.28611],107:[0,.69444,0,0,.53056],108:[0,.69444,0,0,.25556],109:[0,.45833,0,0,.86667],110:[0,.45833,0,0,.56111],111:[0,.45833,0,0,.55],112:[.19444,.45833,0,0,.56111],113:[.19444,.45833,0,0,.56111],114:[0,.45833,.01528,0,.37222],115:[0,.45833,0,0,.42167],116:[0,.58929,0,0,.40417],117:[0,.45833,0,0,.56111],118:[0,.45833,.01528,0,.5],119:[0,.45833,.01528,0,.74445],120:[0,.45833,0,0,.5],121:[.19444,.45833,.01528,0,.5],122:[0,.45833,0,0,.47639],126:[.35,.34444,0,0,.55],160:[0,0,0,0,.25],168:[0,.69444,0,0,.55],176:[0,.69444,0,0,.73334],180:[0,.69444,0,0,.55],184:[.17014,0,0,0,.48889],305:[0,.45833,0,0,.25556],567:[.19444,.45833,0,0,.28611],710:[0,.69444,0,0,.55],711:[0,.63542,0,0,.55],713:[0,.63778,0,0,.55],728:[0,.69444,0,0,.55],729:[0,.69444,0,0,.30556],730:[0,.69444,0,0,.73334],732:[0,.69444,0,0,.55],733:[0,.69444,0,0,.55],915:[0,.69444,0,0,.58056],916:[0,.69444,0,0,.91667],920:[0,.69444,0,0,.85556],923:[0,.69444,0,0,.67223],926:[0,.69444,0,0,.73334],928:[0,.69444,0,0,.79445],931:[0,.69444,0,0,.79445],933:[0,.69444,0,0,.85556],934:[0,.69444,0,0,.79445],936:[0,.69444,0,0,.85556],937:[0,.69444,0,0,.79445],8211:[0,.45833,.03056,0,.55],8212:[0,.45833,.03056,0,1.10001],8216:[0,.69444,0,0,.30556],8217:[0,.69444,0,0,.30556],8220:[0,.69444,0,0,.55834],8221:[0,.69444,0,0,.55834]},"SansSerif-Italic":{32:[0,0,0,0,.25],33:[0,.69444,.05733,0,.31945],34:[0,.69444,.00316,0,.5],35:[.19444,.69444,.05087,0,.83334],36:[.05556,.75,.11156,0,.5],37:[.05556,.75,.03126,0,.83334],38:[0,.69444,.03058,0,.75834],39:[0,.69444,.07816,0,.27778],40:[.25,.75,.13164,0,.38889],41:[.25,.75,.02536,0,.38889],42:[0,.75,.11775,0,.5],43:[.08333,.58333,.02536,0,.77778],44:[.125,.08333,0,0,.27778],45:[0,.44444,.01946,0,.33333],46:[0,.08333,0,0,.27778],47:[.25,.75,.13164,0,.5],48:[0,.65556,.11156,0,.5],49:[0,.65556,.11156,0,.5],50:[0,.65556,.11156,0,.5],51:[0,.65556,.11156,0,.5],52:[0,.65556,.11156,0,.5],53:[0,.65556,.11156,0,.5],54:[0,.65556,.11156,0,.5],55:[0,.65556,.11156,0,.5],56:[0,.65556,.11156,0,.5],57:[0,.65556,.11156,0,.5],58:[0,.44444,.02502,0,.27778],59:[.125,.44444,.02502,0,.27778],61:[-.13,.37,.05087,0,.77778],63:[0,.69444,.11809,0,.47222],64:[0,.69444,.07555,0,.66667],65:[0,.69444,0,0,.66667],66:[0,.69444,.08293,0,.66667],67:[0,.69444,.11983,0,.63889],68:[0,.69444,.07555,0,.72223],69:[0,.69444,.11983,0,.59722],70:[0,.69444,.13372,0,.56945],71:[0,.69444,.11983,0,.66667],72:[0,.69444,.08094,0,.70834],73:[0,.69444,.13372,0,.27778],74:[0,.69444,.08094,0,.47222],75:[0,.69444,.11983,0,.69445],76:[0,.69444,0,0,.54167],77:[0,.69444,.08094,0,.875],78:[0,.69444,.08094,0,.70834],79:[0,.69444,.07555,0,.73611],80:[0,.69444,.08293,0,.63889],81:[.125,.69444,.07555,0,.73611],82:[0,.69444,.08293,0,.64584],83:[0,.69444,.09205,0,.55556],84:[0,.69444,.13372,0,.68056],85:[0,.69444,.08094,0,.6875],86:[0,.69444,.1615,0,.66667],87:[0,.69444,.1615,0,.94445],88:[0,.69444,.13372,0,.66667],89:[0,.69444,.17261,0,.66667],90:[0,.69444,.11983,0,.61111],91:[.25,.75,.15942,0,.28889],93:[.25,.75,.08719,0,.28889],94:[0,.69444,.0799,0,.5],95:[.35,.09444,.08616,0,.5],97:[0,.44444,.00981,0,.48056],98:[0,.69444,.03057,0,.51667],99:[0,.44444,.08336,0,.44445],100:[0,.69444,.09483,0,.51667],101:[0,.44444,.06778,0,.44445],102:[0,.69444,.21705,0,.30556],103:[.19444,.44444,.10836,0,.5],104:[0,.69444,.01778,0,.51667],105:[0,.67937,.09718,0,.23889],106:[.19444,.67937,.09162,0,.26667],107:[0,.69444,.08336,0,.48889],108:[0,.69444,.09483,0,.23889],109:[0,.44444,.01778,0,.79445],110:[0,.44444,.01778,0,.51667],111:[0,.44444,.06613,0,.5],112:[.19444,.44444,.0389,0,.51667],113:[.19444,.44444,.04169,0,.51667],114:[0,.44444,.10836,0,.34167],115:[0,.44444,.0778,0,.38333],116:[0,.57143,.07225,0,.36111],117:[0,.44444,.04169,0,.51667],118:[0,.44444,.10836,0,.46111],119:[0,.44444,.10836,0,.68334],120:[0,.44444,.09169,0,.46111],121:[.19444,.44444,.10836,0,.46111],122:[0,.44444,.08752,0,.43472],126:[.35,.32659,.08826,0,.5],160:[0,0,0,0,.25],168:[0,.67937,.06385,0,.5],176:[0,.69444,0,0,.73752],184:[.17014,0,0,0,.44445],305:[0,.44444,.04169,0,.23889],567:[.19444,.44444,.04169,0,.26667],710:[0,.69444,.0799,0,.5],711:[0,.63194,.08432,0,.5],713:[0,.60889,.08776,0,.5],714:[0,.69444,.09205,0,.5],715:[0,.69444,0,0,.5],728:[0,.69444,.09483,0,.5],729:[0,.67937,.07774,0,.27778],730:[0,.69444,0,0,.73752],732:[0,.67659,.08826,0,.5],733:[0,.69444,.09205,0,.5],915:[0,.69444,.13372,0,.54167],916:[0,.69444,0,0,.83334],920:[0,.69444,.07555,0,.77778],923:[0,.69444,0,0,.61111],926:[0,.69444,.12816,0,.66667],928:[0,.69444,.08094,0,.70834],931:[0,.69444,.11983,0,.72222],933:[0,.69444,.09031,0,.77778],934:[0,.69444,.04603,0,.72222],936:[0,.69444,.09031,0,.77778],937:[0,.69444,.08293,0,.72222],8211:[0,.44444,.08616,0,.5],8212:[0,.44444,.08616,0,1],8216:[0,.69444,.07816,0,.27778],8217:[0,.69444,.07816,0,.27778],8220:[0,.69444,.14205,0,.5],8221:[0,.69444,.00316,0,.5]},"SansSerif-Regular":{32:[0,0,0,0,.25],33:[0,.69444,0,0,.31945],34:[0,.69444,0,0,.5],35:[.19444,.69444,0,0,.83334],36:[.05556,.75,0,0,.5],37:[.05556,.75,0,0,.83334],38:[0,.69444,0,0,.75834],39:[0,.69444,0,0,.27778],40:[.25,.75,0,0,.38889],41:[.25,.75,0,0,.38889],42:[0,.75,0,0,.5],43:[.08333,.58333,0,0,.77778],44:[.125,.08333,0,0,.27778],45:[0,.44444,0,0,.33333],46:[0,.08333,0,0,.27778],47:[.25,.75,0,0,.5],48:[0,.65556,0,0,.5],49:[0,.65556,0,0,.5],50:[0,.65556,0,0,.5],51:[0,.65556,0,0,.5],52:[0,.65556,0,0,.5],53:[0,.65556,0,0,.5],54:[0,.65556,0,0,.5],55:[0,.65556,0,0,.5],56:[0,.65556,0,0,.5],57:[0,.65556,0,0,.5],58:[0,.44444,0,0,.27778],59:[.125,.44444,0,0,.27778],61:[-.13,.37,0,0,.77778],63:[0,.69444,0,0,.47222],64:[0,.69444,0,0,.66667],65:[0,.69444,0,0,.66667],66:[0,.69444,0,0,.66667],67:[0,.69444,0,0,.63889],68:[0,.69444,0,0,.72223],69:[0,.69444,0,0,.59722],70:[0,.69444,0,0,.56945],71:[0,.69444,0,0,.66667],72:[0,.69444,0,0,.70834],73:[0,.69444,0,0,.27778],74:[0,.69444,0,0,.47222],75:[0,.69444,0,0,.69445],76:[0,.69444,0,0,.54167],77:[0,.69444,0,0,.875],78:[0,.69444,0,0,.70834],79:[0,.69444,0,0,.73611],80:[0,.69444,0,0,.63889],81:[.125,.69444,0,0,.73611],82:[0,.69444,0,0,.64584],83:[0,.69444,0,0,.55556],84:[0,.69444,0,0,.68056],85:[0,.69444,0,0,.6875],86:[0,.69444,.01389,0,.66667],87:[0,.69444,.01389,0,.94445],88:[0,.69444,0,0,.66667],89:[0,.69444,.025,0,.66667],90:[0,.69444,0,0,.61111],91:[.25,.75,0,0,.28889],93:[.25,.75,0,0,.28889],94:[0,.69444,0,0,.5],95:[.35,.09444,.02778,0,.5],97:[0,.44444,0,0,.48056],98:[0,.69444,0,0,.51667],99:[0,.44444,0,0,.44445],100:[0,.69444,0,0,.51667],101:[0,.44444,0,0,.44445],102:[0,.69444,.06944,0,.30556],103:[.19444,.44444,.01389,0,.5],104:[0,.69444,0,0,.51667],105:[0,.67937,0,0,.23889],106:[.19444,.67937,0,0,.26667],107:[0,.69444,0,0,.48889],108:[0,.69444,0,0,.23889],109:[0,.44444,0,0,.79445],110:[0,.44444,0,0,.51667],111:[0,.44444,0,0,.5],112:[.19444,.44444,0,0,.51667],113:[.19444,.44444,0,0,.51667],114:[0,.44444,.01389,0,.34167],115:[0,.44444,0,0,.38333],116:[0,.57143,0,0,.36111],117:[0,.44444,0,0,.51667],118:[0,.44444,.01389,0,.46111],119:[0,.44444,.01389,0,.68334],120:[0,.44444,0,0,.46111],121:[.19444,.44444,.01389,0,.46111],122:[0,.44444,0,0,.43472],126:[.35,.32659,0,0,.5],160:[0,0,0,0,.25],168:[0,.67937,0,0,.5],176:[0,.69444,0,0,.66667],184:[.17014,0,0,0,.44445],305:[0,.44444,0,0,.23889],567:[.19444,.44444,0,0,.26667],710:[0,.69444,0,0,.5],711:[0,.63194,0,0,.5],713:[0,.60889,0,0,.5],714:[0,.69444,0,0,.5],715:[0,.69444,0,0,.5],728:[0,.69444,0,0,.5],729:[0,.67937,0,0,.27778],730:[0,.69444,0,0,.66667],732:[0,.67659,0,0,.5],733:[0,.69444,0,0,.5],915:[0,.69444,0,0,.54167],916:[0,.69444,0,0,.83334],920:[0,.69444,0,0,.77778],923:[0,.69444,0,0,.61111],926:[0,.69444,0,0,.66667],928:[0,.69444,0,0,.70834],931:[0,.69444,0,0,.72222],933:[0,.69444,0,0,.77778],934:[0,.69444,0,0,.72222],936:[0,.69444,0,0,.77778],937:[0,.69444,0,0,.72222],8211:[0,.44444,.02778,0,.5],8212:[0,.44444,.02778,0,1],8216:[0,.69444,0,0,.27778],8217:[0,.69444,0,0,.27778],8220:[0,.69444,0,0,.5],8221:[0,.69444,0,0,.5]},"Script-Regular":{32:[0,0,0,0,.25],65:[0,.7,.22925,0,.80253],66:[0,.7,.04087,0,.90757],67:[0,.7,.1689,0,.66619],68:[0,.7,.09371,0,.77443],69:[0,.7,.18583,0,.56162],70:[0,.7,.13634,0,.89544],71:[0,.7,.17322,0,.60961],72:[0,.7,.29694,0,.96919],73:[0,.7,.19189,0,.80907],74:[.27778,.7,.19189,0,1.05159],75:[0,.7,.31259,0,.91364],76:[0,.7,.19189,0,.87373],77:[0,.7,.15981,0,1.08031],78:[0,.7,.3525,0,.9015],79:[0,.7,.08078,0,.73787],80:[0,.7,.08078,0,1.01262],81:[0,.7,.03305,0,.88282],82:[0,.7,.06259,0,.85],83:[0,.7,.19189,0,.86767],84:[0,.7,.29087,0,.74697],85:[0,.7,.25815,0,.79996],86:[0,.7,.27523,0,.62204],87:[0,.7,.27523,0,.80532],88:[0,.7,.26006,0,.94445],89:[0,.7,.2939,0,.70961],90:[0,.7,.24037,0,.8212],160:[0,0,0,0,.25]},"Size1-Regular":{32:[0,0,0,0,.25],40:[.35001,.85,0,0,.45834],41:[.35001,.85,0,0,.45834],47:[.35001,.85,0,0,.57778],91:[.35001,.85,0,0,.41667],92:[.35001,.85,0,0,.57778],93:[.35001,.85,0,0,.41667],123:[.35001,.85,0,0,.58334],125:[.35001,.85,0,0,.58334],160:[0,0,0,0,.25],710:[0,.72222,0,0,.55556],732:[0,.72222,0,0,.55556],770:[0,.72222,0,0,.55556],771:[0,.72222,0,0,.55556],8214:[-99e-5,.601,0,0,.77778],8593:[1e-5,.6,0,0,.66667],8595:[1e-5,.6,0,0,.66667],8657:[1e-5,.6,0,0,.77778],8659:[1e-5,.6,0,0,.77778],8719:[.25001,.75,0,0,.94445],8720:[.25001,.75,0,0,.94445],8721:[.25001,.75,0,0,1.05556],8730:[.35001,.85,0,0,1],8739:[-.00599,.606,0,0,.33333],8741:[-.00599,.606,0,0,.55556],8747:[.30612,.805,.19445,0,.47222],8748:[.306,.805,.19445,0,.47222],8749:[.306,.805,.19445,0,.47222],8750:[.30612,.805,.19445,0,.47222],8896:[.25001,.75,0,0,.83334],8897:[.25001,.75,0,0,.83334],8898:[.25001,.75,0,0,.83334],8899:[.25001,.75,0,0,.83334],8968:[.35001,.85,0,0,.47222],8969:[.35001,.85,0,0,.47222],8970:[.35001,.85,0,0,.47222],8971:[.35001,.85,0,0,.47222],9168:[-99e-5,.601,0,0,.66667],10216:[.35001,.85,0,0,.47222],10217:[.35001,.85,0,0,.47222],10752:[.25001,.75,0,0,1.11111],10753:[.25001,.75,0,0,1.11111],10754:[.25001,.75,0,0,1.11111],10756:[.25001,.75,0,0,.83334],10758:[.25001,.75,0,0,.83334]},"Size2-Regular":{32:[0,0,0,0,.25],40:[.65002,1.15,0,0,.59722],41:[.65002,1.15,0,0,.59722],47:[.65002,1.15,0,0,.81111],91:[.65002,1.15,0,0,.47222],92:[.65002,1.15,0,0,.81111],93:[.65002,1.15,0,0,.47222],123:[.65002,1.15,0,0,.66667],125:[.65002,1.15,0,0,.66667],160:[0,0,0,0,.25],710:[0,.75,0,0,1],732:[0,.75,0,0,1],770:[0,.75,0,0,1],771:[0,.75,0,0,1],8719:[.55001,1.05,0,0,1.27778],8720:[.55001,1.05,0,0,1.27778],8721:[.55001,1.05,0,0,1.44445],8730:[.65002,1.15,0,0,1],8747:[.86225,1.36,.44445,0,.55556],8748:[.862,1.36,.44445,0,.55556],8749:[.862,1.36,.44445,0,.55556],8750:[.86225,1.36,.44445,0,.55556],8896:[.55001,1.05,0,0,1.11111],8897:[.55001,1.05,0,0,1.11111],8898:[.55001,1.05,0,0,1.11111],8899:[.55001,1.05,0,0,1.11111],8968:[.65002,1.15,0,0,.52778],8969:[.65002,1.15,0,0,.52778],8970:[.65002,1.15,0,0,.52778],8971:[.65002,1.15,0,0,.52778],10216:[.65002,1.15,0,0,.61111],10217:[.65002,1.15,0,0,.61111],10752:[.55001,1.05,0,0,1.51112],10753:[.55001,1.05,0,0,1.51112],10754:[.55001,1.05,0,0,1.51112],10756:[.55001,1.05,0,0,1.11111],10758:[.55001,1.05,0,0,1.11111]},"Size3-Regular":{32:[0,0,0,0,.25],40:[.95003,1.45,0,0,.73611],41:[.95003,1.45,0,0,.73611],47:[.95003,1.45,0,0,1.04445],91:[.95003,1.45,0,0,.52778],92:[.95003,1.45,0,0,1.04445],93:[.95003,1.45,0,0,.52778],123:[.95003,1.45,0,0,.75],125:[.95003,1.45,0,0,.75],160:[0,0,0,0,.25],710:[0,.75,0,0,1.44445],732:[0,.75,0,0,1.44445],770:[0,.75,0,0,1.44445],771:[0,.75,0,0,1.44445],8730:[.95003,1.45,0,0,1],8968:[.95003,1.45,0,0,.58334],8969:[.95003,1.45,0,0,.58334],8970:[.95003,1.45,0,0,.58334],8971:[.95003,1.45,0,0,.58334],10216:[.95003,1.45,0,0,.75],10217:[.95003,1.45,0,0,.75]},"Size4-Regular":{32:[0,0,0,0,.25],40:[1.25003,1.75,0,0,.79167],41:[1.25003,1.75,0,0,.79167],47:[1.25003,1.75,0,0,1.27778],91:[1.25003,1.75,0,0,.58334],92:[1.25003,1.75,0,0,1.27778],93:[1.25003,1.75,0,0,.58334],123:[1.25003,1.75,0,0,.80556],125:[1.25003,1.75,0,0,.80556],160:[0,0,0,0,.25],710:[0,.825,0,0,1.8889],732:[0,.825,0,0,1.8889],770:[0,.825,0,0,1.8889],771:[0,.825,0,0,1.8889],8730:[1.25003,1.75,0,0,1],8968:[1.25003,1.75,0,0,.63889],8969:[1.25003,1.75,0,0,.63889],8970:[1.25003,1.75,0,0,.63889],8971:[1.25003,1.75,0,0,.63889],9115:[.64502,1.155,0,0,.875],9116:[1e-5,.6,0,0,.875],9117:[.64502,1.155,0,0,.875],9118:[.64502,1.155,0,0,.875],9119:[1e-5,.6,0,0,.875],9120:[.64502,1.155,0,0,.875],9121:[.64502,1.155,0,0,.66667],9122:[-99e-5,.601,0,0,.66667],9123:[.64502,1.155,0,0,.66667],9124:[.64502,1.155,0,0,.66667],9125:[-99e-5,.601,0,0,.66667],9126:[.64502,1.155,0,0,.66667],9127:[1e-5,.9,0,0,.88889],9128:[.65002,1.15,0,0,.88889],9129:[.90001,0,0,0,.88889],9130:[0,.3,0,0,.88889],9131:[1e-5,.9,0,0,.88889],9132:[.65002,1.15,0,0,.88889],9133:[.90001,0,0,0,.88889],9143:[.88502,.915,0,0,1.05556],10216:[1.25003,1.75,0,0,.80556],10217:[1.25003,1.75,0,0,.80556],57344:[-.00499,.605,0,0,1.05556],57345:[-.00499,.605,0,0,1.05556],57680:[0,.12,0,0,.45],57681:[0,.12,0,0,.45],57682:[0,.12,0,0,.45],57683:[0,.12,0,0,.45]},"Typewriter-Regular":{32:[0,0,0,0,.525],33:[0,.61111,0,0,.525],34:[0,.61111,0,0,.525],35:[0,.61111,0,0,.525],36:[.08333,.69444,0,0,.525],37:[.08333,.69444,0,0,.525],38:[0,.61111,0,0,.525],39:[0,.61111,0,0,.525],40:[.08333,.69444,0,0,.525],41:[.08333,.69444,0,0,.525],42:[0,.52083,0,0,.525],43:[-.08056,.53055,0,0,.525],44:[.13889,.125,0,0,.525],45:[-.08056,.53055,0,0,.525],46:[0,.125,0,0,.525],47:[.08333,.69444,0,0,.525],48:[0,.61111,0,0,.525],49:[0,.61111,0,0,.525],50:[0,.61111,0,0,.525],51:[0,.61111,0,0,.525],52:[0,.61111,0,0,.525],53:[0,.61111,0,0,.525],54:[0,.61111,0,0,.525],55:[0,.61111,0,0,.525],56:[0,.61111,0,0,.525],57:[0,.61111,0,0,.525],58:[0,.43056,0,0,.525],59:[.13889,.43056,0,0,.525],60:[-.05556,.55556,0,0,.525],61:[-.19549,.41562,0,0,.525],62:[-.05556,.55556,0,0,.525],63:[0,.61111,0,0,.525],64:[0,.61111,0,0,.525],65:[0,.61111,0,0,.525],66:[0,.61111,0,0,.525],67:[0,.61111,0,0,.525],68:[0,.61111,0,0,.525],69:[0,.61111,0,0,.525],70:[0,.61111,0,0,.525],71:[0,.61111,0,0,.525],72:[0,.61111,0,0,.525],73:[0,.61111,0,0,.525],74:[0,.61111,0,0,.525],75:[0,.61111,0,0,.525],76:[0,.61111,0,0,.525],77:[0,.61111,0,0,.525],78:[0,.61111,0,0,.525],79:[0,.61111,0,0,.525],80:[0,.61111,0,0,.525],81:[.13889,.61111,0,0,.525],82:[0,.61111,0,0,.525],83:[0,.61111,0,0,.525],84:[0,.61111,0,0,.525],85:[0,.61111,0,0,.525],86:[0,.61111,0,0,.525],87:[0,.61111,0,0,.525],88:[0,.61111,0,0,.525],89:[0,.61111,0,0,.525],90:[0,.61111,0,0,.525],91:[.08333,.69444,0,0,.525],92:[.08333,.69444,0,0,.525],93:[.08333,.69444,0,0,.525],94:[0,.61111,0,0,.525],95:[.09514,0,0,0,.525],96:[0,.61111,0,0,.525],97:[0,.43056,0,0,.525],98:[0,.61111,0,0,.525],99:[0,.43056,0,0,.525],100:[0,.61111,0,0,.525],101:[0,.43056,0,0,.525],102:[0,.61111,0,0,.525],103:[.22222,.43056,0,0,.525],104:[0,.61111,0,0,.525],105:[0,.61111,0,0,.525],106:[.22222,.61111,0,0,.525],107:[0,.61111,0,0,.525],108:[0,.61111,0,0,.525],109:[0,.43056,0,0,.525],110:[0,.43056,0,0,.525],111:[0,.43056,0,0,.525],112:[.22222,.43056,0,0,.525],113:[.22222,.43056,0,0,.525],114:[0,.43056,0,0,.525],115:[0,.43056,0,0,.525],116:[0,.55358,0,0,.525],117:[0,.43056,0,0,.525],118:[0,.43056,0,0,.525],119:[0,.43056,0,0,.525],120:[0,.43056,0,0,.525],121:[.22222,.43056,0,0,.525],122:[0,.43056,0,0,.525],123:[.08333,.69444,0,0,.525],124:[.08333,.69444,0,0,.525],125:[.08333,.69444,0,0,.525],126:[0,.61111,0,0,.525],127:[0,.61111,0,0,.525],160:[0,0,0,0,.525],176:[0,.61111,0,0,.525],184:[.19445,0,0,0,.525],305:[0,.43056,0,0,.525],567:[.22222,.43056,0,0,.525],711:[0,.56597,0,0,.525],713:[0,.56555,0,0,.525],714:[0,.61111,0,0,.525],715:[0,.61111,0,0,.525],728:[0,.61111,0,0,.525],730:[0,.61111,0,0,.525],770:[0,.61111,0,0,.525],771:[0,.61111,0,0,.525],776:[0,.61111,0,0,.525],915:[0,.61111,0,0,.525],916:[0,.61111,0,0,.525],920:[0,.61111,0,0,.525],923:[0,.61111,0,0,.525],926:[0,.61111,0,0,.525],928:[0,.61111,0,0,.525],931:[0,.61111,0,0,.525],933:[0,.61111,0,0,.525],934:[0,.61111,0,0,.525],936:[0,.61111,0,0,.525],937:[0,.61111,0,0,.525],8216:[0,.61111,0,0,.525],8217:[0,.61111,0,0,.525],8242:[0,.61111,0,0,.525],9251:[.11111,.21944,0,0,.525]}};const B={slant:[.25,.25,.25],space:[0,0,0],stretch:[0,0,0],shrink:[0,0,0],xHeight:[.431,.431,.431],quad:[1,1.171,1.472],extraSpace:[0,0,0],num1:[.677,.732,.925],num2:[.394,.384,.387],num3:[.444,.471,.504],denom1:[.686,.752,1.025],denom2:[.345,.344,.532],sup1:[.413,.503,.504],sup2:[.363,.431,.404],sup3:[.289,.286,.294],sub1:[.15,.143,.2],sub2:[.247,.286,.4],supDrop:[.386,.353,.494],subDrop:[.05,.071,.1],delim1:[2.39,1.7,1.98],delim2:[1.01,1.157,1.42],axisHeight:[.25,.25,.25],defaultRuleThickness:[.04,.049,.049],bigOpSpacing1:[.111,.111,.111],bigOpSpacing2:[.166,.166,.166],bigOpSpacing3:[.2,.2,.2],bigOpSpacing4:[.6,.611,.611],bigOpSpacing5:[.1,.143,.143],sqrtRuleThickness:[.04,.04,.04],ptPerEm:[10,10,10],doubleRuleSep:[.2,.2,.2],arrayRuleWidth:[.04,.04,.04],fboxsep:[.3,.3,.3],fboxrule:[.04,.04,.04]},C={"\xc5":"A","\xd0":"D","\xde":"o","\xe5":"a","\xf0":"d","\xfe":"o","\u0410":"A","\u0411":"B","\u0412":"B","\u0413":"F","\u0414":"A","\u0415":"E","\u0416":"K","\u0417":"3","\u0418":"N","\u0419":"N","\u041a":"K","\u041b":"N","\u041c":"M","\u041d":"H","\u041e":"O","\u041f":"N","\u0420":"P","\u0421":"C","\u0422":"T","\u0423":"y","\u0424":"O","\u0425":"X","\u0426":"U","\u0427":"h","\u0428":"W","\u0429":"W","\u042a":"B","\u042b":"X","\u042c":"B","\u042d":"3","\u042e":"X","\u042f":"R","\u0430":"a","\u0431":"b","\u0432":"a","\u0433":"r","\u0434":"y","\u0435":"e","\u0436":"m","\u0437":"e","\u0438":"n","\u0439":"n","\u043a":"n","\u043b":"n","\u043c":"m","\u043d":"n","\u043e":"o","\u043f":"n","\u0440":"p","\u0441":"c","\u0442":"o","\u0443":"y","\u0444":"b","\u0445":"x","\u0446":"n","\u0447":"n","\u0448":"w","\u0449":"w","\u044a":"a","\u044b":"m","\u044c":"a","\u044d":"e","\u044e":"m","\u044f":"r"};function N(e,t,r){if(!T[t])throw new Error("Font metrics not found for font: "+t+".");let n=e.charCodeAt(0),o=T[t][n];if(!o&&e[0]in C&&(n=C[e[0]].charCodeAt(0),o=T[t][n]),o||"text"!==r||S(n)&&(o=T[t][77]),o)return{depth:o[0],height:o[1],italic:o[2],skew:o[3],width:o[4]}}const q={};const I=[[1,1,1],[2,1,1],[3,1,1],[4,2,1],[5,2,1],[6,3,1],[7,4,2],[8,6,3],[9,7,6],[10,8,7],[11,10,9]],R=[.5,.6,.7,.8,.9,1,1.2,1.44,1.728,2.074,2.488],H=function(e,t){return t.size<2?e:I[e-1][t.size-1]};class O{constructor(e){this.style=void 0,this.color=void 0,this.size=void 0,this.textSize=void 0,this.phantom=void 0,this.font=void 0,this.fontFamily=void 0,this.fontWeight=void 0,this.fontShape=void 0,this.sizeMultiplier=void 0,this.maxSize=void 0,this.minRuleThickness=void 0,this._fontMetrics=void 0,this.style=e.style,this.color=e.color,this.size=e.size||O.BASESIZE,this.textSize=e.textSize||this.size,this.phantom=!!e.phantom,this.font=e.font||"",this.fontFamily=e.fontFamily||"",this.fontWeight=e.fontWeight||"",this.fontShape=e.fontShape||"",this.sizeMultiplier=R[this.size-1],this.maxSize=e.maxSize,this.minRuleThickness=e.minRuleThickness,this._fontMetrics=void 0}extend(e){const t={style:this.style,size:this.size,textSize:this.textSize,color:this.color,phantom:this.phantom,font:this.font,fontFamily:this.fontFamily,fontWeight:this.fontWeight,fontShape:this.fontShape,maxSize:this.maxSize,minRuleThickness:this.minRuleThickness};for(const r in e)e.hasOwnProperty(r)&&(t[r]=e[r]);return new O(t)}havingStyle(e){return this.style===e?this:this.extend({style:e,size:H(this.textSize,e)})}havingCrampedStyle(){return this.havingStyle(this.style.cramp())}havingSize(e){return this.size===e&&this.textSize===e?this:this.extend({style:this.style.text(),size:e,textSize:e,sizeMultiplier:R[e-1]})}havingBaseStyle(e){e=e||this.style.text();const t=H(O.BASESIZE,e);return this.size===t&&this.textSize===O.BASESIZE&&this.style===e?this:this.extend({style:e,size:t})}havingBaseSizing(){let e;switch(this.style.id){case 4:case 5:e=3;break;case 6:case 7:e=1;break;default:e=6}return this.extend({style:this.style.text(),size:e})}withColor(e){return this.extend({color:e})}withPhantom(){return this.extend({phantom:!0})}withFont(e){return this.extend({font:e})}withTextFontFamily(e){return this.extend({fontFamily:e,font:""})}withTextFontWeight(e){return this.extend({fontWeight:e,font:""})}withTextFontShape(e){return this.extend({fontShape:e,font:""})}sizingClasses(e){return e.size!==this.size?["sizing","reset-size"+e.size,"size"+this.size]:[]}baseSizingClasses(){return this.size!==O.BASESIZE?["sizing","reset-size"+this.size,"size"+O.BASESIZE]:[]}fontMetrics(){return this._fontMetrics||(this._fontMetrics=function(e){let t;if(t=e>=5?0:e>=3?1:2,!q[t]){const e=q[t]={cssEmPerMu:B.quad[t]/18};for(const r in B)B.hasOwnProperty(r)&&(e[r]=B[r][t])}return q[t]}(this.size)),this._fontMetrics}getColor(){return this.phantom?"transparent":this.color}}O.BASESIZE=6;var E=O;const L={pt:1,mm:7227/2540,cm:7227/254,in:72.27,bp:1.00375,pc:12,dd:1238/1157,cc:14856/1157,nd:685/642,nc:1370/107,sp:1/65536,px:1.00375},D={ex:!0,em:!0,mu:!0},V=function(e){return"string"!=typeof e&&(e=e.unit),e in L||e in D||"ex"===e},P=function(e,t){let r;if(e.unit in L)r=L[e.unit]/t.fontMetrics().ptPerEm/t.sizeMultiplier;else if("mu"===e.unit)r=t.fontMetrics().cssEmPerMu;else{let o;if(o=t.style.isTight()?t.havingStyle(t.style.text()):t,"ex"===e.unit)r=o.fontMetrics().xHeight;else{if("em"!==e.unit)throw new n("Invalid unit: '"+e.unit+"'");r=o.fontMetrics().quad}o!==t&&(r*=o.sizeMultiplier/t.sizeMultiplier)}return Math.min(e.number*r,t.maxSize)},F=function(e){return+e.toFixed(4)+"em"},G=function(e){return e.filter((e=>e)).join(" ")},U=function(e,t,r){if(this.classes=e||[],this.attributes={},this.height=0,this.depth=0,this.maxFontSize=0,this.style=r||{},t){t.style.isTight()&&this.classes.push("mtight");const e=t.getColor();e&&(this.style.color=e)}},Y=function(e){const t=document.createElement(e);t.className=G(this.classes);for(const e in this.style)this.style.hasOwnProperty(e)&&(t.style[e]=this.style[e]);for(const e in this.attributes)this.attributes.hasOwnProperty(e)&&t.setAttribute(e,this.attributes[e]);for(let e=0;e<this.children.length;e++)t.appendChild(this.children[e].toNode());return t},X=function(e){let t="<"+e;this.classes.length&&(t+=' class="'+l.escape(G(this.classes))+'"');let r="";for(const e in this.style)this.style.hasOwnProperty(e)&&(r+=l.hyphenate(e)+":"+this.style[e]+";");r&&(t+=' style="'+l.escape(r)+'"');for(const e in this.attributes)this.attributes.hasOwnProperty(e)&&(t+=" "+e+'="'+l.escape(this.attributes[e])+'"');t+=">";for(let e=0;e<this.children.length;e++)t+=this.children[e].toMarkup();return t+="</"+e+">",t};class W{constructor(e,t,r,n){this.children=void 0,this.attributes=void 0,this.classes=void 0,this.height=void 0,this.depth=void 0,this.width=void 0,this.maxFontSize=void 0,this.style=void 0,U.call(this,e,r,n),this.children=t||[]}setAttribute(e,t){this.attributes[e]=t}hasClass(e){return l.contains(this.classes,e)}toNode(){return Y.call(this,"span")}toMarkup(){return X.call(this,"span")}}class _{constructor(e,t,r,n){this.children=void 0,this.attributes=void 0,this.classes=void 0,this.height=void 0,this.depth=void 0,this.maxFontSize=void 0,this.style=void 0,U.call(this,t,n),this.children=r||[],this.setAttribute("href",e)}setAttribute(e,t){this.attributes[e]=t}hasClass(e){return l.contains(this.classes,e)}toNode(){return Y.call(this,"a")}toMarkup(){return X.call(this,"a")}}class j{constructor(e,t,r){this.src=void 0,this.alt=void 0,this.classes=void 0,this.height=void 0,this.depth=void 0,this.maxFontSize=void 0,this.style=void 0,this.alt=t,this.src=e,this.classes=["mord"],this.style=r}hasClass(e){return l.contains(this.classes,e)}toNode(){const e=document.createElement("img");e.src=this.src,e.alt=this.alt,e.className="mord";for(const t in this.style)this.style.hasOwnProperty(t)&&(e.style[t]=this.style[t]);return e}toMarkup(){let e='<img src="'+l.escape(this.src)+'" alt="'+l.escape(this.alt)+'"',t="";for(const e in this.style)this.style.hasOwnProperty(e)&&(t+=l.hyphenate(e)+":"+this.style[e]+";");return t&&(e+=' style="'+l.escape(t)+'"'),e+="'/>",e}}const $={"\xee":"\u0131\u0302","\xef":"\u0131\u0308","\xed":"\u0131\u0301","\xec":"\u0131\u0300"};class Z{constructor(e,t,r,n,o,s,i,a){this.text=void 0,this.height=void 0,this.depth=void 0,this.italic=void 0,this.skew=void 0,this.width=void 0,this.maxFontSize=void 0,this.classes=void 0,this.style=void 0,this.text=e,this.height=t||0,this.depth=r||0,this.italic=n||0,this.skew=o||0,this.width=s||0,this.classes=i||[],this.style=a||{},this.maxFontSize=0;const l=function(e){for(let t=0;t<v.length;t++){const r=v[t];for(let t=0;t<r.blocks.length;t++){const n=r.blocks[t];if(e>=n[0]&&e<=n[1])return r.name}}return null}(this.text.charCodeAt(0));l&&this.classes.push(l+"_fallback"),/[\xee\xef\xed\xec]/.test(this.text)&&(this.text=$[this.text])}hasClass(e){return l.contains(this.classes,e)}toNode(){const e=document.createTextNode(this.text);let t=null;this.italic>0&&(t=document.createElement("span"),t.style.marginRight=F(this.italic)),this.classes.length>0&&(t=t||document.createElement("span"),t.className=G(this.classes));for(const e in this.style)this.style.hasOwnProperty(e)&&(t=t||document.createElement("span"),t.style[e]=this.style[e]);return t?(t.appendChild(e),t):e}toMarkup(){let e=!1,t="<span";this.classes.length&&(e=!0,t+=' class="',t+=l.escape(G(this.classes)),t+='"');let r="";this.italic>0&&(r+="margin-right:"+this.italic+"em;");for(const e in this.style)this.style.hasOwnProperty(e)&&(r+=l.hyphenate(e)+":"+this.style[e]+";");r&&(e=!0,t+=' style="'+l.escape(r)+'"');const n=l.escape(this.text);return e?(t+=">",t+=n,t+="</span>",t):n}}class K{constructor(e,t){this.children=void 0,this.attributes=void 0,this.children=e||[],this.attributes=t||{}}toNode(){const e=document.createElementNS("http://www.w3.org/2000/svg","svg");for(const t in this.attributes)Object.prototype.hasOwnProperty.call(this.attributes,t)&&e.setAttribute(t,this.attributes[t]);for(let t=0;t<this.children.length;t++)e.appendChild(this.children[t].toNode());return e}toMarkup(){let e='<svg xmlns="http://www.w3.org/2000/svg"';for(const t in this.attributes)Object.prototype.hasOwnProperty.call(this.attributes,t)&&(e+=" "+t+'="'+l.escape(this.attributes[t])+'"');e+=">";for(let t=0;t<this.children.length;t++)e+=this.children[t].toMarkup();return e+="</svg>",e}}class J{constructor(e,t){this.pathName=void 0,this.alternate=void 0,this.pathName=e,this.alternate=t}toNode(){const e=document.createElementNS("http://www.w3.org/2000/svg","path");return this.alternate?e.setAttribute("d",this.alternate):e.setAttribute("d",z[this.pathName]),e}toMarkup(){return this.alternate?'<path d="'+l.escape(this.alternate)+'"/>':'<path d="'+l.escape(z[this.pathName])+'"/>'}}class Q{constructor(e){this.attributes=void 0,this.attributes=e||{}}toNode(){const e=document.createElementNS("http://www.w3.org/2000/svg","line");for(const t in this.attributes)Object.prototype.hasOwnProperty.call(this.attributes,t)&&e.setAttribute(t,this.attributes[t]);return e}toMarkup(){let e="<line";for(const t in this.attributes)Object.prototype.hasOwnProperty.call(this.attributes,t)&&(e+=" "+t+'="'+l.escape(this.attributes[t])+'"');return e+="/>",e}}function ee(e){if(e instanceof Z)return e;throw new Error("Expected symbolNode but got "+String(e)+".")}const te={bin:1,close:1,inner:1,open:1,punct:1,rel:1},re={"accent-token":1,mathord:1,"op-token":1,spacing:1,textord:1},ne={math:{},text:{}};var oe=ne;function se(e,t,r,n,o,s){ne[e][o]={font:t,group:r,replace:n},s&&n&&(ne[e][n]=ne[e][o])}const ie="math",ae="text",le="main",he="ams",ce="accent-token",me="bin",pe="close",ue="inner",de="mathord",ge="op-token",fe="open",be="punct",ye="rel",xe="spacing",we="textord";se(ie,le,ye,"\u2261","\\equiv",!0),se(ie,le,ye,"\u227a","\\prec",!0),se(ie,le,ye,"\u227b","\\succ",!0),se(ie,le,ye,"\u223c","\\sim",!0),se(ie,le,ye,"\u22a5","\\perp"),se(ie,le,ye,"\u2aaf","\\preceq",!0),se(ie,le,ye,"\u2ab0","\\succeq",!0),se(ie,le,ye,"\u2243","\\simeq",!0),se(ie,le,ye,"\u2223","\\mid",!0),se(ie,le,ye,"\u226a","\\ll",!0),se(ie,le,ye,"\u226b","\\gg",!0),se(ie,le,ye,"\u224d","\\asymp",!0),se(ie,le,ye,"\u2225","\\parallel"),se(ie,le,ye,"\u22c8","\\bowtie",!0),se(ie,le,ye,"\u2323","\\smile",!0),se(ie,le,ye,"\u2291","\\sqsubseteq",!0),se(ie,le,ye,"\u2292","\\sqsupseteq",!0),se(ie,le,ye,"\u2250","\\doteq",!0),se(ie,le,ye,"\u2322","\\frown",!0),se(ie,le,ye,"\u220b","\\ni",!0),se(ie,le,ye,"\u221d","\\propto",!0),se(ie,le,ye,"\u22a2","\\vdash",!0),se(ie,le,ye,"\u22a3","\\dashv",!0),se(ie,le,ye,"\u220b","\\owns"),se(ie,le,be,".","\\ldotp"),se(ie,le,be,"\u22c5","\\cdotp"),se(ie,le,we,"#","\\#"),se(ae,le,we,"#","\\#"),se(ie,le,we,"&","\\&"),se(ae,le,we,"&","\\&"),se(ie,le,we,"\u2135","\\aleph",!0),se(ie,le,we,"\u2200","\\forall",!0),se(ie,le,we,"\u210f","\\hbar",!0),se(ie,le,we,"\u2203","\\exists",!0),se(ie,le,we,"\u2207","\\nabla",!0),se(ie,le,we,"\u266d","\\flat",!0),se(ie,le,we,"\u2113","\\ell",!0),se(ie,le,we,"\u266e","\\natural",!0),se(ie,le,we,"\u2663","\\clubsuit",!0),se(ie,le,we,"\u2118","\\wp",!0),se(ie,le,we,"\u266f","\\sharp",!0),se(ie,le,we,"\u2662","\\diamondsuit",!0),se(ie,le,we,"\u211c","\\Re",!0),se(ie,le,we,"\u2661","\\heartsuit",!0),se(ie,le,we,"\u2111","\\Im",!0),se(ie,le,we,"\u2660","\\spadesuit",!0),se(ie,le,we,"\xa7","\\S",!0),se(ae,le,we,"\xa7","\\S"),se(ie,le,we,"\xb6","\\P",!0),se(ae,le,we,"\xb6","\\P"),se(ie,le,we,"\u2020","\\dag"),se(ae,le,we,"\u2020","\\dag"),se(ae,le,we,"\u2020","\\textdagger"),se(ie,le,we,"\u2021","\\ddag"),se(ae,le,we,"\u2021","\\ddag"),se(ae,le,we,"\u2021","\\textdaggerdbl"),se(ie,le,pe,"\u23b1","\\rmoustache",!0),se(ie,le,fe,"\u23b0","\\lmoustache",!0),se(ie,le,pe,"\u27ef","\\rgroup",!0),se(ie,le,fe,"\u27ee","\\lgroup",!0),se(ie,le,me,"\u2213","\\mp",!0),se(ie,le,me,"\u2296","\\ominus",!0),se(ie,le,me,"\u228e","\\uplus",!0),se(ie,le,me,"\u2293","\\sqcap",!0),se(ie,le,me,"\u2217","\\ast"),se(ie,le,me,"\u2294","\\sqcup",!0),se(ie,le,me,"\u25ef","\\bigcirc",!0),se(ie,le,me,"\u2219","\\bullet",!0),se(ie,le,me,"\u2021","\\ddagger"),se(ie,le,me,"\u2240","\\wr",!0),se(ie,le,me,"\u2a3f","\\amalg"),se(ie,le,me,"&","\\And"),se(ie,le,ye,"\u27f5","\\longleftarrow",!0),se(ie,le,ye,"\u21d0","\\Leftarrow",!0),se(ie,le,ye,"\u27f8","\\Longleftarrow",!0),se(ie,le,ye,"\u27f6","\\longrightarrow",!0),se(ie,le,ye,"\u21d2","\\Rightarrow",!0),se(ie,le,ye,"\u27f9","\\Longrightarrow",!0),se(ie,le,ye,"\u2194","\\leftrightarrow",!0),se(ie,le,ye,"\u27f7","\\longleftrightarrow",!0),se(ie,le,ye,"\u21d4","\\Leftrightarrow",!0),se(ie,le,ye,"\u27fa","\\Longleftrightarrow",!0),se(ie,le,ye,"\u21a6","\\mapsto",!0),se(ie,le,ye,"\u27fc","\\longmapsto",!0),se(ie,le,ye,"\u2197","\\nearrow",!0),se(ie,le,ye,"\u21a9","\\hookleftarrow",!0),se(ie,le,ye,"\u21aa","\\hookrightarrow",!0),se(ie,le,ye,"\u2198","\\searrow",!0),se(ie,le,ye,"\u21bc","\\leftharpoonup",!0),se(ie,le,ye,"\u21c0","\\rightharpoonup",!0),se(ie,le,ye,"\u2199","\\swarrow",!0),se(ie,le,ye,"\u21bd","\\leftharpoondown",!0),se(ie,le,ye,"\u21c1","\\rightharpoondown",!0),se(ie,le,ye,"\u2196","\\nwarrow",!0),se(ie,le,ye,"\u21cc","\\rightleftharpoons",!0),se(ie,he,ye,"\u226e","\\nless",!0),se(ie,he,ye,"\ue010","\\@nleqslant"),se(ie,he,ye,"\ue011","\\@nleqq"),se(ie,he,ye,"\u2a87","\\lneq",!0),se(ie,he,ye,"\u2268","\\lneqq",!0),se(ie,he,ye,"\ue00c","\\@lvertneqq"),se(ie,he,ye,"\u22e6","\\lnsim",!0),se(ie,he,ye,"\u2a89","\\lnapprox",!0),se(ie,he,ye,"\u2280","\\nprec",!0),se(ie,he,ye,"\u22e0","\\npreceq",!0),se(ie,he,ye,"\u22e8","\\precnsim",!0),se(ie,he,ye,"\u2ab9","\\precnapprox",!0),se(ie,he,ye,"\u2241","\\nsim",!0),se(ie,he,ye,"\ue006","\\@nshortmid"),se(ie,he,ye,"\u2224","\\nmid",!0),se(ie,he,ye,"\u22ac","\\nvdash",!0),se(ie,he,ye,"\u22ad","\\nvDash",!0),se(ie,he,ye,"\u22ea","\\ntriangleleft"),se(ie,he,ye,"\u22ec","\\ntrianglelefteq",!0),se(ie,he,ye,"\u228a","\\subsetneq",!0),se(ie,he,ye,"\ue01a","\\@varsubsetneq"),se(ie,he,ye,"\u2acb","\\subsetneqq",!0),se(ie,he,ye,"\ue017","\\@varsubsetneqq"),se(ie,he,ye,"\u226f","\\ngtr",!0),se(ie,he,ye,"\ue00f","\\@ngeqslant"),se(ie,he,ye,"\ue00e","\\@ngeqq"),se(ie,he,ye,"\u2a88","\\gneq",!0),se(ie,he,ye,"\u2269","\\gneqq",!0),se(ie,he,ye,"\ue00d","\\@gvertneqq"),se(ie,he,ye,"\u22e7","\\gnsim",!0),se(ie,he,ye,"\u2a8a","\\gnapprox",!0),se(ie,he,ye,"\u2281","\\nsucc",!0),se(ie,he,ye,"\u22e1","\\nsucceq",!0),se(ie,he,ye,"\u22e9","\\succnsim",!0),se(ie,he,ye,"\u2aba","\\succnapprox",!0),se(ie,he,ye,"\u2246","\\ncong",!0),se(ie,he,ye,"\ue007","\\@nshortparallel"),se(ie,he,ye,"\u2226","\\nparallel",!0),se(ie,he,ye,"\u22af","\\nVDash",!0),se(ie,he,ye,"\u22eb","\\ntriangleright"),se(ie,he,ye,"\u22ed","\\ntrianglerighteq",!0),se(ie,he,ye,"\ue018","\\@nsupseteqq"),se(ie,he,ye,"\u228b","\\supsetneq",!0),se(ie,he,ye,"\ue01b","\\@varsupsetneq"),se(ie,he,ye,"\u2acc","\\supsetneqq",!0),se(ie,he,ye,"\ue019","\\@varsupsetneqq"),se(ie,he,ye,"\u22ae","\\nVdash",!0),se(ie,he,ye,"\u2ab5","\\precneqq",!0),se(ie,he,ye,"\u2ab6","\\succneqq",!0),se(ie,he,ye,"\ue016","\\@nsubseteqq"),se(ie,he,me,"\u22b4","\\unlhd"),se(ie,he,me,"\u22b5","\\unrhd"),se(ie,he,ye,"\u219a","\\nleftarrow",!0),se(ie,he,ye,"\u219b","\\nrightarrow",!0),se(ie,he,ye,"\u21cd","\\nLeftarrow",!0),se(ie,he,ye,"\u21cf","\\nRightarrow",!0),se(ie,he,ye,"\u21ae","\\nleftrightarrow",!0),se(ie,he,ye,"\u21ce","\\nLeftrightarrow",!0),se(ie,he,ye,"\u25b3","\\vartriangle"),se(ie,he,we,"\u210f","\\hslash"),se(ie,he,we,"\u25bd","\\triangledown"),se(ie,he,we,"\u25ca","\\lozenge"),se(ie,he,we,"\u24c8","\\circledS"),se(ie,he,we,"\xae","\\circledR"),se(ae,he,we,"\xae","\\circledR"),se(ie,he,we,"\u2221","\\measuredangle",!0),se(ie,he,we,"\u2204","\\nexists"),se(ie,he,we,"\u2127","\\mho"),se(ie,he,we,"\u2132","\\Finv",!0),se(ie,he,we,"\u2141","\\Game",!0),se(ie,he,we,"\u2035","\\backprime"),se(ie,he,we,"\u25b2","\\blacktriangle"),se(ie,he,we,"\u25bc","\\blacktriangledown"),se(ie,he,we,"\u25a0","\\blacksquare"),se(ie,he,we,"\u29eb","\\blacklozenge"),se(ie,he,we,"\u2605","\\bigstar"),se(ie,he,we,"\u2222","\\sphericalangle",!0),se(ie,he,we,"\u2201","\\complement",!0),se(ie,he,we,"\xf0","\\eth",!0),se(ae,le,we,"\xf0","\xf0"),se(ie,he,we,"\u2571","\\diagup"),se(ie,he,we,"\u2572","\\diagdown"),se(ie,he,we,"\u25a1","\\square"),se(ie,he,we,"\u25a1","\\Box"),se(ie,he,we,"\u25ca","\\Diamond"),se(ie,he,we,"\xa5","\\yen",!0),se(ae,he,we,"\xa5","\\yen",!0),se(ie,he,we,"\u2713","\\checkmark",!0),se(ae,he,we,"\u2713","\\checkmark"),se(ie,he,we,"\u2136","\\beth",!0),se(ie,he,we,"\u2138","\\daleth",!0),se(ie,he,we,"\u2137","\\gimel",!0),se(ie,he,we,"\u03dd","\\digamma",!0),se(ie,he,we,"\u03f0","\\varkappa"),se(ie,he,fe,"\u250c","\\@ulcorner",!0),se(ie,he,pe,"\u2510","\\@urcorner",!0),se(ie,he,fe,"\u2514","\\@llcorner",!0),se(ie,he,pe,"\u2518","\\@lrcorner",!0),se(ie,he,ye,"\u2266","\\leqq",!0),se(ie,he,ye,"\u2a7d","\\leqslant",!0),se(ie,he,ye,"\u2a95","\\eqslantless",!0),se(ie,he,ye,"\u2272","\\lesssim",!0),se(ie,he,ye,"\u2a85","\\lessapprox",!0),se(ie,he,ye,"\u224a","\\approxeq",!0),se(ie,he,me,"\u22d6","\\lessdot"),se(ie,he,ye,"\u22d8","\\lll",!0),se(ie,he,ye,"\u2276","\\lessgtr",!0),se(ie,he,ye,"\u22da","\\lesseqgtr",!0),se(ie,he,ye,"\u2a8b","\\lesseqqgtr",!0),se(ie,he,ye,"\u2251","\\doteqdot"),se(ie,he,ye,"\u2253","\\risingdotseq",!0),se(ie,he,ye,"\u2252","\\fallingdotseq",!0),se(ie,he,ye,"\u223d","\\backsim",!0),se(ie,he,ye,"\u22cd","\\backsimeq",!0),se(ie,he,ye,"\u2ac5","\\subseteqq",!0),se(ie,he,ye,"\u22d0","\\Subset",!0),se(ie,he,ye,"\u228f","\\sqsubset",!0),se(ie,he,ye,"\u227c","\\preccurlyeq",!0),se(ie,he,ye,"\u22de","\\curlyeqprec",!0),se(ie,he,ye,"\u227e","\\precsim",!0),se(ie,he,ye,"\u2ab7","\\precapprox",!0),se(ie,he,ye,"\u22b2","\\vartriangleleft"),se(ie,he,ye,"\u22b4","\\trianglelefteq"),se(ie,he,ye,"\u22a8","\\vDash",!0),se(ie,he,ye,"\u22aa","\\Vvdash",!0),se(ie,he,ye,"\u2323","\\smallsmile"),se(ie,he,ye,"\u2322","\\smallfrown"),se(ie,he,ye,"\u224f","\\bumpeq",!0),se(ie,he,ye,"\u224e","\\Bumpeq",!0),se(ie,he,ye,"\u2267","\\geqq",!0),se(ie,he,ye,"\u2a7e","\\geqslant",!0),se(ie,he,ye,"\u2a96","\\eqslantgtr",!0),se(ie,he,ye,"\u2273","\\gtrsim",!0),se(ie,he,ye,"\u2a86","\\gtrapprox",!0),se(ie,he,me,"\u22d7","\\gtrdot"),se(ie,he,ye,"\u22d9","\\ggg",!0),se(ie,he,ye,"\u2277","\\gtrless",!0),se(ie,he,ye,"\u22db","\\gtreqless",!0),se(ie,he,ye,"\u2a8c","\\gtreqqless",!0),se(ie,he,ye,"\u2256","\\eqcirc",!0),se(ie,he,ye,"\u2257","\\circeq",!0),se(ie,he,ye,"\u225c","\\triangleq",!0),se(ie,he,ye,"\u223c","\\thicksim"),se(ie,he,ye,"\u2248","\\thickapprox"),se(ie,he,ye,"\u2ac6","\\supseteqq",!0),se(ie,he,ye,"\u22d1","\\Supset",!0),se(ie,he,ye,"\u2290","\\sqsupset",!0),se(ie,he,ye,"\u227d","\\succcurlyeq",!0),se(ie,he,ye,"\u22df","\\curlyeqsucc",!0),se(ie,he,ye,"\u227f","\\succsim",!0),se(ie,he,ye,"\u2ab8","\\succapprox",!0),se(ie,he,ye,"\u22b3","\\vartriangleright"),se(ie,he,ye,"\u22b5","\\trianglerighteq"),se(ie,he,ye,"\u22a9","\\Vdash",!0),se(ie,he,ye,"\u2223","\\shortmid"),se(ie,he,ye,"\u2225","\\shortparallel"),se(ie,he,ye,"\u226c","\\between",!0),se(ie,he,ye,"\u22d4","\\pitchfork",!0),se(ie,he,ye,"\u221d","\\varpropto"),se(ie,he,ye,"\u25c0","\\blacktriangleleft"),se(ie,he,ye,"\u2234","\\therefore",!0),se(ie,he,ye,"\u220d","\\backepsilon"),se(ie,he,ye,"\u25b6","\\blacktriangleright"),se(ie,he,ye,"\u2235","\\because",!0),se(ie,he,ye,"\u22d8","\\llless"),se(ie,he,ye,"\u22d9","\\gggtr"),se(ie,he,me,"\u22b2","\\lhd"),se(ie,he,me,"\u22b3","\\rhd"),se(ie,he,ye,"\u2242","\\eqsim",!0),se(ie,le,ye,"\u22c8","\\Join"),se(ie,he,ye,"\u2251","\\Doteq",!0),se(ie,he,me,"\u2214","\\dotplus",!0),se(ie,he,me,"\u2216","\\smallsetminus"),se(ie,he,me,"\u22d2","\\Cap",!0),se(ie,he,me,"\u22d3","\\Cup",!0),se(ie,he,me,"\u2a5e","\\doublebarwedge",!0),se(ie,he,me,"\u229f","\\boxminus",!0),se(ie,he,me,"\u229e","\\boxplus",!0),se(ie,he,me,"\u22c7","\\divideontimes",!0),se(ie,he,me,"\u22c9","\\ltimes",!0),se(ie,he,me,"\u22ca","\\rtimes",!0),se(ie,he,me,"\u22cb","\\leftthreetimes",!0),se(ie,he,me,"\u22cc","\\rightthreetimes",!0),se(ie,he,me,"\u22cf","\\curlywedge",!0),se(ie,he,me,"\u22ce","\\curlyvee",!0),se(ie,he,me,"\u229d","\\circleddash",!0),se(ie,he,me,"\u229b","\\circledast",!0),se(ie,he,me,"\u22c5","\\centerdot"),se(ie,he,me,"\u22ba","\\intercal",!0),se(ie,he,me,"\u22d2","\\doublecap"),se(ie,he,me,"\u22d3","\\doublecup"),se(ie,he,me,"\u22a0","\\boxtimes",!0),se(ie,he,ye,"\u21e2","\\dashrightarrow",!0),se(ie,he,ye,"\u21e0","\\dashleftarrow",!0),se(ie,he,ye,"\u21c7","\\leftleftarrows",!0),se(ie,he,ye,"\u21c6","\\leftrightarrows",!0),se(ie,he,ye,"\u21da","\\Lleftarrow",!0),se(ie,he,ye,"\u219e","\\twoheadleftarrow",!0),se(ie,he,ye,"\u21a2","\\leftarrowtail",!0),se(ie,he,ye,"\u21ab","\\looparrowleft",!0),se(ie,he,ye,"\u21cb","\\leftrightharpoons",!0),se(ie,he,ye,"\u21b6","\\curvearrowleft",!0),se(ie,he,ye,"\u21ba","\\circlearrowleft",!0),se(ie,he,ye,"\u21b0","\\Lsh",!0),se(ie,he,ye,"\u21c8","\\upuparrows",!0),se(ie,he,ye,"\u21bf","\\upharpoonleft",!0),se(ie,he,ye,"\u21c3","\\downharpoonleft",!0),se(ie,le,ye,"\u22b6","\\origof",!0),se(ie,le,ye,"\u22b7","\\imageof",!0),se(ie,he,ye,"\u22b8","\\multimap",!0),se(ie,he,ye,"\u21ad","\\leftrightsquigarrow",!0),se(ie,he,ye,"\u21c9","\\rightrightarrows",!0),se(ie,he,ye,"\u21c4","\\rightleftarrows",!0),se(ie,he,ye,"\u21a0","\\twoheadrightarrow",!0),se(ie,he,ye,"\u21a3","\\rightarrowtail",!0),se(ie,he,ye,"\u21ac","\\looparrowright",!0),se(ie,he,ye,"\u21b7","\\curvearrowright",!0),se(ie,he,ye,"\u21bb","\\circlearrowright",!0),se(ie,he,ye,"\u21b1","\\Rsh",!0),se(ie,he,ye,"\u21ca","\\downdownarrows",!0),se(ie,he,ye,"\u21be","\\upharpoonright",!0),se(ie,he,ye,"\u21c2","\\downharpoonright",!0),se(ie,he,ye,"\u21dd","\\rightsquigarrow",!0),se(ie,he,ye,"\u21dd","\\leadsto"),se(ie,he,ye,"\u21db","\\Rrightarrow",!0),se(ie,he,ye,"\u21be","\\restriction"),se(ie,le,we,"\u2018","`"),se(ie,le,we,"$","\\$"),se(ae,le,we,"$","\\$"),se(ae,le,we,"$","\\textdollar"),se(ie,le,we,"%","\\%"),se(ae,le,we,"%","\\%"),se(ie,le,we,"_","\\_"),se(ae,le,we,"_","\\_"),se(ae,le,we,"_","\\textunderscore"),se(ie,le,we,"\u2220","\\angle",!0),se(ie,le,we,"\u221e","\\infty",!0),se(ie,le,we,"\u2032","\\prime"),se(ie,le,we,"\u25b3","\\triangle"),se(ie,le,we,"\u0393","\\Gamma",!0),se(ie,le,we,"\u0394","\\Delta",!0),se(ie,le,we,"\u0398","\\Theta",!0),se(ie,le,we,"\u039b","\\Lambda",!0),se(ie,le,we,"\u039e","\\Xi",!0),se(ie,le,we,"\u03a0","\\Pi",!0),se(ie,le,we,"\u03a3","\\Sigma",!0),se(ie,le,we,"\u03a5","\\Upsilon",!0),se(ie,le,we,"\u03a6","\\Phi",!0),se(ie,le,we,"\u03a8","\\Psi",!0),se(ie,le,we,"\u03a9","\\Omega",!0),se(ie,le,we,"A","\u0391"),se(ie,le,we,"B","\u0392"),se(ie,le,we,"E","\u0395"),se(ie,le,we,"Z","\u0396"),se(ie,le,we,"H","\u0397"),se(ie,le,we,"I","\u0399"),se(ie,le,we,"K","\u039a"),se(ie,le,we,"M","\u039c"),se(ie,le,we,"N","\u039d"),se(ie,le,we,"O","\u039f"),se(ie,le,we,"P","\u03a1"),se(ie,le,we,"T","\u03a4"),se(ie,le,we,"X","\u03a7"),se(ie,le,we,"\xac","\\neg",!0),se(ie,le,we,"\xac","\\lnot"),se(ie,le,we,"\u22a4","\\top"),se(ie,le,we,"\u22a5","\\bot"),se(ie,le,we,"\u2205","\\emptyset"),se(ie,he,we,"\u2205","\\varnothing"),se(ie,le,de,"\u03b1","\\alpha",!0),se(ie,le,de,"\u03b2","\\beta",!0),se(ie,le,de,"\u03b3","\\gamma",!0),se(ie,le,de,"\u03b4","\\delta",!0),se(ie,le,de,"\u03f5","\\epsilon",!0),se(ie,le,de,"\u03b6","\\zeta",!0),se(ie,le,de,"\u03b7","\\eta",!0),se(ie,le,de,"\u03b8","\\theta",!0),se(ie,le,de,"\u03b9","\\iota",!0),se(ie,le,de,"\u03ba","\\kappa",!0),se(ie,le,de,"\u03bb","\\lambda",!0),se(ie,le,de,"\u03bc","\\mu",!0),se(ie,le,de,"\u03bd","\\nu",!0),se(ie,le,de,"\u03be","\\xi",!0),se(ie,le,de,"\u03bf","\\omicron",!0),se(ie,le,de,"\u03c0","\\pi",!0),se(ie,le,de,"\u03c1","\\rho",!0),se(ie,le,de,"\u03c3","\\sigma",!0),se(ie,le,de,"\u03c4","\\tau",!0),se(ie,le,de,"\u03c5","\\upsilon",!0),se(ie,le,de,"\u03d5","\\phi",!0),se(ie,le,de,"\u03c7","\\chi",!0),se(ie,le,de,"\u03c8","\\psi",!0),se(ie,le,de,"\u03c9","\\omega",!0),se(ie,le,de,"\u03b5","\\varepsilon",!0),se(ie,le,de,"\u03d1","\\vartheta",!0),se(ie,le,de,"\u03d6","\\varpi",!0),se(ie,le,de,"\u03f1","\\varrho",!0),se(ie,le,de,"\u03c2","\\varsigma",!0),se(ie,le,de,"\u03c6","\\varphi",!0),se(ie,le,me,"\u2217","*",!0),se(ie,le,me,"+","+"),se(ie,le,me,"\u2212","-",!0),se(ie,le,me,"\u22c5","\\cdot",!0),se(ie,le,me,"\u2218","\\circ",!0),se(ie,le,me,"\xf7","\\div",!0),se(ie,le,me,"\xb1","\\pm",!0),se(ie,le,me,"\xd7","\\times",!0),se(ie,le,me,"\u2229","\\cap",!0),se(ie,le,me,"\u222a","\\cup",!0),se(ie,le,me,"\u2216","\\setminus",!0),se(ie,le,me,"\u2227","\\land"),se(ie,le,me,"\u2228","\\lor"),se(ie,le,me,"\u2227","\\wedge",!0),se(ie,le,me,"\u2228","\\vee",!0),se(ie,le,we,"\u221a","\\surd"),se(ie,le,fe,"\u27e8","\\langle",!0),se(ie,le,fe,"\u2223","\\lvert"),se(ie,le,fe,"\u2225","\\lVert"),se(ie,le,pe,"?","?"),se(ie,le,pe,"!","!"),se(ie,le,pe,"\u27e9","\\rangle",!0),se(ie,le,pe,"\u2223","\\rvert"),se(ie,le,pe,"\u2225","\\rVert"),se(ie,le,ye,"=","="),se(ie,le,ye,":",":"),se(ie,le,ye,"\u2248","\\approx",!0),se(ie,le,ye,"\u2245","\\cong",!0),se(ie,le,ye,"\u2265","\\ge"),se(ie,le,ye,"\u2265","\\geq",!0),se(ie,le,ye,"\u2190","\\gets"),se(ie,le,ye,">","\\gt",!0),se(ie,le,ye,"\u2208","\\in",!0),se(ie,le,ye,"\ue020","\\@not"),se(ie,le,ye,"\u2282","\\subset",!0),se(ie,le,ye,"\u2283","\\supset",!0),se(ie,le,ye,"\u2286","\\subseteq",!0),se(ie,le,ye,"\u2287","\\supseteq",!0),se(ie,he,ye,"\u2288","\\nsubseteq",!0),se(ie,he,ye,"\u2289","\\nsupseteq",!0),se(ie,le,ye,"\u22a8","\\models"),se(ie,le,ye,"\u2190","\\leftarrow",!0),se(ie,le,ye,"\u2264","\\le"),se(ie,le,ye,"\u2264","\\leq",!0),se(ie,le,ye,"<","\\lt",!0),se(ie,le,ye,"\u2192","\\rightarrow",!0),se(ie,le,ye,"\u2192","\\to"),se(ie,he,ye,"\u2271","\\ngeq",!0),se(ie,he,ye,"\u2270","\\nleq",!0),se(ie,le,xe,"\xa0","\\ "),se(ie,le,xe,"\xa0","\\space"),se(ie,le,xe,"\xa0","\\nobreakspace"),se(ae,le,xe,"\xa0","\\ "),se(ae,le,xe,"\xa0"," "),se(ae,le,xe,"\xa0","\\space"),se(ae,le,xe,"\xa0","\\nobreakspace"),se(ie,le,xe,null,"\\nobreak"),se(ie,le,xe,null,"\\allowbreak"),se(ie,le,be,",",","),se(ie,le,be,";",";"),se(ie,he,me,"\u22bc","\\barwedge",!0),se(ie,he,me,"\u22bb","\\veebar",!0),se(ie,le,me,"\u2299","\\odot",!0),se(ie,le,me,"\u2295","\\oplus",!0),se(ie,le,me,"\u2297","\\otimes",!0),se(ie,le,we,"\u2202","\\partial",!0),se(ie,le,me,"\u2298","\\oslash",!0),se(ie,he,me,"\u229a","\\circledcirc",!0),se(ie,he,me,"\u22a1","\\boxdot",!0),se(ie,le,me,"\u25b3","\\bigtriangleup"),se(ie,le,me,"\u25bd","\\bigtriangledown"),se(ie,le,me,"\u2020","\\dagger"),se(ie,le,me,"\u22c4","\\diamond"),se(ie,le,me,"\u22c6","\\star"),se(ie,le,me,"\u25c3","\\triangleleft"),se(ie,le,me,"\u25b9","\\triangleright"),se(ie,le,fe,"{","\\{"),se(ae,le,we,"{","\\{"),se(ae,le,we,"{","\\textbraceleft"),se(ie,le,pe,"}","\\}"),se(ae,le,we,"}","\\}"),se(ae,le,we,"}","\\textbraceright"),se(ie,le,fe,"{","\\lbrace"),se(ie,le,pe,"}","\\rbrace"),se(ie,le,fe,"[","\\lbrack",!0),se(ae,le,we,"[","\\lbrack",!0),se(ie,le,pe,"]","\\rbrack",!0),se(ae,le,we,"]","\\rbrack",!0),se(ie,le,fe,"(","\\lparen",!0),se(ie,le,pe,")","\\rparen",!0),se(ae,le,we,"<","\\textless",!0),se(ae,le,we,">","\\textgreater",!0),se(ie,le,fe,"\u230a","\\lfloor",!0),se(ie,le,pe,"\u230b","\\rfloor",!0),se(ie,le,fe,"\u2308","\\lceil",!0),se(ie,le,pe,"\u2309","\\rceil",!0),se(ie,le,we,"\\","\\backslash"),se(ie,le,we,"\u2223","|"),se(ie,le,we,"\u2223","\\vert"),se(ae,le,we,"|","\\textbar",!0),se(ie,le,we,"\u2225","\\|"),se(ie,le,we,"\u2225","\\Vert"),se(ae,le,we,"\u2225","\\textbardbl"),se(ae,le,we,"~","\\textasciitilde"),se(ae,le,we,"\\","\\textbackslash"),se(ae,le,we,"^","\\textasciicircum"),se(ie,le,ye,"\u2191","\\uparrow",!0),se(ie,le,ye,"\u21d1","\\Uparrow",!0),se(ie,le,ye,"\u2193","\\downarrow",!0),se(ie,le,ye,"\u21d3","\\Downarrow",!0),se(ie,le,ye,"\u2195","\\updownarrow",!0),se(ie,le,ye,"\u21d5","\\Updownarrow",!0),se(ie,le,ge,"\u2210","\\coprod"),se(ie,le,ge,"\u22c1","\\bigvee"),se(ie,le,ge,"\u22c0","\\bigwedge"),se(ie,le,ge,"\u2a04","\\biguplus"),se(ie,le,ge,"\u22c2","\\bigcap"),se(ie,le,ge,"\u22c3","\\bigcup"),se(ie,le,ge,"\u222b","\\int"),se(ie,le,ge,"\u222b","\\intop"),se(ie,le,ge,"\u222c","\\iint"),se(ie,le,ge,"\u222d","\\iiint"),se(ie,le,ge,"\u220f","\\prod"),se(ie,le,ge,"\u2211","\\sum"),se(ie,le,ge,"\u2a02","\\bigotimes"),se(ie,le,ge,"\u2a01","\\bigoplus"),se(ie,le,ge,"\u2a00","\\bigodot"),se(ie,le,ge,"\u222e","\\oint"),se(ie,le,ge,"\u222f","\\oiint"),se(ie,le,ge,"\u2230","\\oiiint"),se(ie,le,ge,"\u2a06","\\bigsqcup"),se(ie,le,ge,"\u222b","\\smallint"),se(ae,le,ue,"\u2026","\\textellipsis"),se(ie,le,ue,"\u2026","\\mathellipsis"),se(ae,le,ue,"\u2026","\\ldots",!0),se(ie,le,ue,"\u2026","\\ldots",!0),se(ie,le,ue,"\u22ef","\\@cdots",!0),se(ie,le,ue,"\u22f1","\\ddots",!0),se(ie,le,we,"\u22ee","\\varvdots"),se(ie,le,ce,"\u02ca","\\acute"),se(ie,le,ce,"\u02cb","\\grave"),se(ie,le,ce,"\xa8","\\ddot"),se(ie,le,ce,"~","\\tilde"),se(ie,le,ce,"\u02c9","\\bar"),se(ie,le,ce,"\u02d8","\\breve"),se(ie,le,ce,"\u02c7","\\check"),se(ie,le,ce,"^","\\hat"),se(ie,le,ce,"\u20d7","\\vec"),se(ie,le,ce,"\u02d9","\\dot"),se(ie,le,ce,"\u02da","\\mathring"),se(ie,le,de,"\ue131","\\@imath"),se(ie,le,de,"\ue237","\\@jmath"),se(ie,le,we,"\u0131","\u0131"),se(ie,le,we,"\u0237","\u0237"),se(ae,le,we,"\u0131","\\i",!0),se(ae,le,we,"\u0237","\\j",!0),se(ae,le,we,"\xdf","\\ss",!0),se(ae,le,we,"\xe6","\\ae",!0),se(ae,le,we,"\u0153","\\oe",!0),se(ae,le,we,"\xf8","\\o",!0),se(ae,le,we,"\xc6","\\AE",!0),se(ae,le,we,"\u0152","\\OE",!0),se(ae,le,we,"\xd8","\\O",!0),se(ae,le,ce,"\u02ca","\\'"),se(ae,le,ce,"\u02cb","\\`"),se(ae,le,ce,"\u02c6","\\^"),se(ae,le,ce,"\u02dc","\\~"),se(ae,le,ce,"\u02c9","\\="),se(ae,le,ce,"\u02d8","\\u"),se(ae,le,ce,"\u02d9","\\."),se(ae,le,ce,"\xb8","\\c"),se(ae,le,ce,"\u02da","\\r"),se(ae,le,ce,"\u02c7","\\v"),se(ae,le,ce,"\xa8",'\\"'),se(ae,le,ce,"\u02dd","\\H"),se(ae,le,ce,"\u25ef","\\textcircled");const ve={"--":!0,"---":!0,"``":!0,"''":!0};se(ae,le,we,"\u2013","--",!0),se(ae,le,we,"\u2013","\\textendash"),se(ae,le,we,"\u2014","---",!0),se(ae,le,we,"\u2014","\\textemdash"),se(ae,le,we,"\u2018","`",!0),se(ae,le,we,"\u2018","\\textquoteleft"),se(ae,le,we,"\u2019","'",!0),se(ae,le,we,"\u2019","\\textquoteright"),se(ae,le,we,"\u201c","``",!0),se(ae,le,we,"\u201c","\\textquotedblleft"),se(ae,le,we,"\u201d","''",!0),se(ae,le,we,"\u201d","\\textquotedblright"),se(ie,le,we,"\xb0","\\degree",!0),se(ae,le,we,"\xb0","\\degree"),se(ae,le,we,"\xb0","\\textdegree",!0),se(ie,le,we,"\xa3","\\pounds"),se(ie,le,we,"\xa3","\\mathsterling",!0),se(ae,le,we,"\xa3","\\pounds"),se(ae,le,we,"\xa3","\\textsterling",!0),se(ie,he,we,"\u2720","\\maltese"),se(ae,he,we,"\u2720","\\maltese");const ke='0123456789/@."';for(let e=0;e<ke.length;e++){const t=ke.charAt(e);se(ie,le,we,t,t)}const Se='0123456789!@*()-=+";:?/.,';for(let e=0;e<Se.length;e++){const t=Se.charAt(e);se(ae,le,we,t,t)}const Me="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";for(let e=0;e<Me.length;e++){const t=Me.charAt(e);se(ie,le,de,t,t),se(ae,le,we,t,t)}se(ie,he,we,"C","\u2102"),se(ae,he,we,"C","\u2102"),se(ie,he,we,"H","\u210d"),se(ae,he,we,"H","\u210d"),se(ie,he,we,"N","\u2115"),se(ae,he,we,"N","\u2115"),se(ie,he,we,"P","\u2119"),se(ae,he,we,"P","\u2119"),se(ie,he,we,"Q","\u211a"),se(ae,he,we,"Q","\u211a"),se(ie,he,we,"R","\u211d"),se(ae,he,we,"R","\u211d"),se(ie,he,we,"Z","\u2124"),se(ae,he,we,"Z","\u2124"),se(ie,le,de,"h","\u210e"),se(ae,le,de,"h","\u210e");let ze="";for(let e=0;e<Me.length;e++){const t=Me.charAt(e);ze=String.fromCharCode(55349,56320+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze),ze=String.fromCharCode(55349,56372+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze),ze=String.fromCharCode(55349,56424+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze),ze=String.fromCharCode(55349,56580+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze),ze=String.fromCharCode(55349,56684+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze),ze=String.fromCharCode(55349,56736+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze),ze=String.fromCharCode(55349,56788+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze),ze=String.fromCharCode(55349,56840+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze),ze=String.fromCharCode(55349,56944+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze),e<26&&(ze=String.fromCharCode(55349,56632+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze),ze=String.fromCharCode(55349,56476+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze))}ze=String.fromCharCode(55349,56668),se(ie,le,de,"k",ze),se(ae,le,we,"k",ze);for(let e=0;e<10;e++){const t=e.toString();ze=String.fromCharCode(55349,57294+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze),ze=String.fromCharCode(55349,57314+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze),ze=String.fromCharCode(55349,57324+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze),ze=String.fromCharCode(55349,57334+e),se(ie,le,de,t,ze),se(ae,le,we,t,ze)}const Ae="\xd0\xde\xfe";for(let e=0;e<Ae.length;e++){const t=Ae.charAt(e);se(ie,le,de,t,t),se(ae,le,we,t,t)}const Te=[["mathbf","textbf","Main-Bold"],["mathbf","textbf","Main-Bold"],["mathnormal","textit","Math-Italic"],["mathnormal","textit","Math-Italic"],["boldsymbol","boldsymbol","Main-BoldItalic"],["boldsymbol","boldsymbol","Main-BoldItalic"],["mathscr","textscr","Script-Regular"],["","",""],["","",""],["","",""],["mathfrak","textfrak","Fraktur-Regular"],["mathfrak","textfrak","Fraktur-Regular"],["mathbb","textbb","AMS-Regular"],["mathbb","textbb","AMS-Regular"],["mathboldfrak","textboldfrak","Fraktur-Regular"],["mathboldfrak","textboldfrak","Fraktur-Regular"],["mathsf","textsf","SansSerif-Regular"],["mathsf","textsf","SansSerif-Regular"],["mathboldsf","textboldsf","SansSerif-Bold"],["mathboldsf","textboldsf","SansSerif-Bold"],["mathitsf","textitsf","SansSerif-Italic"],["mathitsf","textitsf","SansSerif-Italic"],["","",""],["","",""],["mathtt","texttt","Typewriter-Regular"],["mathtt","texttt","Typewriter-Regular"]],Be=[["mathbf","textbf","Main-Bold"],["","",""],["mathsf","textsf","SansSerif-Regular"],["mathboldsf","textboldsf","SansSerif-Bold"],["mathtt","texttt","Typewriter-Regular"]],Ce=function(e,t,r){return oe[r][e]&&oe[r][e].replace&&(e=oe[r][e].replace),{value:e,metrics:N(e,t,r)}},Ne=function(e,t,r,n,o){const s=Ce(e,t,r),i=s.metrics;let a;if(e=s.value,i){let t=i.italic;("text"===r||n&&"mathit"===n.font)&&(t=0),a=new Z(e,i.height,i.depth,t,i.skew,i.width,o)}else"undefined"!=typeof console&&console.warn("No character metrics for '"+e+"' in style '"+t+"' and mode '"+r+"'"),a=new Z(e,0,0,0,0,0,o);if(n){a.maxFontSize=n.sizeMultiplier,n.style.isTight()&&a.classes.push("mtight");const e=n.getColor();e&&(a.style.color=e)}return a},qe=(e,t)=>{if(G(e.classes)!==G(t.classes)||e.skew!==t.skew||e.maxFontSize!==t.maxFontSize)return!1;if(1===e.classes.length){const t=e.classes[0];if("mbin"===t||"mord"===t)return!1}for(const r in e.style)if(e.style.hasOwnProperty(r)&&e.style[r]!==t.style[r])return!1;for(const r in t.style)if(t.style.hasOwnProperty(r)&&e.style[r]!==t.style[r])return!1;return!0},Ie=function(e){let t=0,r=0,n=0;for(let o=0;o<e.children.length;o++){const s=e.children[o];s.height>t&&(t=s.height),s.depth>r&&(r=s.depth),s.maxFontSize>n&&(n=s.maxFontSize)}e.height=t,e.depth=r,e.maxFontSize=n},Re=function(e,t,r,n){const o=new W(e,t,r,n);return Ie(o),o},He=(e,t,r,n)=>new W(e,t,r,n),Oe=function(e){const t=new A(e);return Ie(t),t},Ee=function(e,t,r){let n,o="";switch(e){case"amsrm":o="AMS";break;case"textrm":o="Main";break;case"textsf":o="SansSerif";break;case"texttt":o="Typewriter";break;default:o=e}return n="textbf"===t&&"textit"===r?"BoldItalic":"textbf"===t?"Bold":"textit"===t?"Italic":"Regular",o+"-"+n},Le={mathbf:{variant:"bold",fontName:"Main-Bold"},mathrm:{variant:"normal",fontName:"Main-Regular"},textit:{variant:"italic",fontName:"Main-Italic"},mathit:{variant:"italic",fontName:"Main-Italic"},mathnormal:{variant:"italic",fontName:"Math-Italic"},mathbb:{variant:"double-struck",fontName:"AMS-Regular"},mathcal:{variant:"script",fontName:"Caligraphic-Regular"},mathfrak:{variant:"fraktur",fontName:"Fraktur-Regular"},mathscr:{variant:"script",fontName:"Script-Regular"},mathsf:{variant:"sans-serif",fontName:"SansSerif-Regular"},mathtt:{variant:"monospace",fontName:"Typewriter-Regular"}},De={vec:["vec",.471,.714],oiintSize1:["oiintSize1",.957,.499],oiintSize2:["oiintSize2",1.472,.659],oiiintSize1:["oiiintSize1",1.304,.499],oiiintSize2:["oiiintSize2",1.98,.659]};var Ve={fontMap:Le,makeSymbol:Ne,mathsym:function(e,t,r,n){return void 0===n&&(n=[]),"boldsymbol"===r.font&&Ce(e,"Main-Bold",t).metrics?Ne(e,"Main-Bold",t,r,n.concat(["mathbf"])):"\\"===e||"main"===oe[t][e].font?Ne(e,"Main-Regular",t,r,n):Ne(e,"AMS-Regular",t,r,n.concat(["amsrm"]))},makeSpan:Re,makeSvgSpan:He,makeLineSpan:function(e,t,r){const n=Re([e],[],t);return n.height=Math.max(r||t.fontMetrics().defaultRuleThickness,t.minRuleThickness),n.style.borderBottomWidth=F(n.height),n.maxFontSize=1,n},makeAnchor:function(e,t,r,n){const o=new _(e,t,r,n);return Ie(o),o},makeFragment:Oe,wrapFragment:function(e,t){return e instanceof A?Re([],[e],t):e},makeVList:function(e,t){const{children:r,depth:n}=function(e){if("individualShift"===e.positionType){const t=e.children,r=[t[0]],n=-t[0].shift-t[0].elem.depth;let o=n;for(let e=1;e<t.length;e++){const n=-t[e].shift-o-t[e].elem.depth,s=n-(t[e-1].elem.height+t[e-1].elem.depth);o+=n,r.push({type:"kern",size:s}),r.push(t[e])}return{children:r,depth:n}}let t;if("top"===e.positionType){let r=e.positionData;for(let t=0;t<e.children.length;t++){const n=e.children[t];r-="kern"===n.type?n.size:n.elem.height+n.elem.depth}t=r}else if("bottom"===e.positionType)t=-e.positionData;else{const r=e.children[0];if("elem"!==r.type)throw new Error('First child must have type "elem".');if("shift"===e.positionType)t=-r.elem.depth-e.positionData;else{if("firstBaseline"!==e.positionType)throw new Error("Invalid positionType "+e.positionType+".");t=-r.elem.depth}}return{children:e.children,depth:t}}(e);let o=0;for(let e=0;e<r.length;e++){const t=r[e];if("elem"===t.type){const e=t.elem;o=Math.max(o,e.maxFontSize,e.height)}}o+=2;const s=Re(["pstrut"],[]);s.style.height=F(o);const i=[];let a=n,l=n,h=n;for(let e=0;e<r.length;e++){const t=r[e];if("kern"===t.type)h+=t.size;else{const e=t.elem,r=t.wrapperClasses||[],n=t.wrapperStyle||{},a=Re(r,[s,e],void 0,n);a.style.top=F(-o-h-e.depth),t.marginLeft&&(a.style.marginLeft=t.marginLeft),t.marginRight&&(a.style.marginRight=t.marginRight),i.push(a),h+=e.height+e.depth}a=Math.min(a,h),l=Math.max(l,h)}const c=Re(["vlist"],i);let m;if(c.style.height=F(l),a<0){const e=Re([],[]),t=Re(["vlist"],[e]);t.style.height=F(-a);const r=Re(["vlist-s"],[new Z("\u200b")]);m=[Re(["vlist-r"],[c,r]),Re(["vlist-r"],[t])]}else m=[Re(["vlist-r"],[c])];const p=Re(["vlist-t"],m);return 2===m.length&&p.classes.push("vlist-t2"),p.height=l,p.depth=-a,p},makeOrd:function(e,t,r){const o=e.mode,s=e.text,i=["mord"],a="math"===o||"text"===o&&t.font,l=a?t.font:t.fontFamily;let h="",c="";if(55349===s.charCodeAt(0)&&([h,c]=function(e,t){const r=1024*(e.charCodeAt(0)-55296)+(e.charCodeAt(1)-56320)+65536,o="math"===t?0:1;if(119808<=r&&r<120484){const e=Math.floor((r-119808)/26);return[Te[e][2],Te[e][o]]}if(120782<=r&&r<=120831){const e=Math.floor((r-120782)/10);return[Be[e][2],Be[e][o]]}if(120485===r||120486===r)return[Te[0][2],Te[0][o]];if(120486<r&&r<120782)return["",""];throw new n("Unsupported character: "+e)}(s,o)),h.length>0)return Ne(s,h,o,t,i.concat(c));if(l){let e,n;if("boldsymbol"===l){const t=function(e,t,r,n,o){return"textord"!==o&&Ce(e,"Math-BoldItalic",t).metrics?{fontName:"Math-BoldItalic",fontClass:"boldsymbol"}:{fontName:"Main-Bold",fontClass:"mathbf"}}(s,o,0,0,r);e=t.fontName,n=[t.fontClass]}else a?(e=Le[l].fontName,n=[l]):(e=Ee(l,t.fontWeight,t.fontShape),n=[l,t.fontWeight,t.fontShape]);if(Ce(s,e,o).metrics)return Ne(s,e,o,t,i.concat(n));if(ve.hasOwnProperty(s)&&"Typewriter"===e.slice(0,10)){const r=[];for(let a=0;a<s.length;a++)r.push(Ne(s[a],e,o,t,i.concat(n)));return Oe(r)}}if("mathord"===r)return Ne(s,"Math-Italic",o,t,i.concat(["mathnormal"]));if("textord"===r){const e=oe[o][s]&&oe[o][s].font;if("ams"===e){const e=Ee("amsrm",t.fontWeight,t.fontShape);return Ne(s,e,o,t,i.concat("amsrm",t.fontWeight,t.fontShape))}if("main"!==e&&e){const r=Ee(e,t.fontWeight,t.fontShape);return Ne(s,r,o,t,i.concat(r,t.fontWeight,t.fontShape))}{const e=Ee("textrm",t.fontWeight,t.fontShape);return Ne(s,e,o,t,i.concat(t.fontWeight,t.fontShape))}}throw new Error("unexpected type: "+r+" in makeOrd")},makeGlue:(e,t)=>{const r=Re(["mspace"],[],t),n=P(e,t);return r.style.marginRight=F(n),r},staticSvg:function(e,t){const[r,n,o]=De[e],s=new J(r),i=new K([s],{width:F(n),height:F(o),style:"width:"+F(n),viewBox:"0 0 "+1e3*n+" "+1e3*o,preserveAspectRatio:"xMinYMin"}),a=He(["overlay"],[i],t);return a.height=o,a.style.height=F(o),a.style.width=F(n),a},svgData:De,tryCombineChars:e=>{for(let t=0;t<e.length-1;t++){const r=e[t],n=e[t+1];r instanceof Z&&n instanceof Z&&qe(r,n)&&(r.text+=n.text,r.height=Math.max(r.height,n.height),r.depth=Math.max(r.depth,n.depth),r.italic=n.italic,e.splice(t+1,1),t--)}return e}};const Pe={number:3,unit:"mu"},Fe={number:4,unit:"mu"},Ge={number:5,unit:"mu"},Ue={mord:{mop:Pe,mbin:Fe,mrel:Ge,minner:Pe},mop:{mord:Pe,mop:Pe,mrel:Ge,minner:Pe},mbin:{mord:Fe,mop:Fe,mopen:Fe,minner:Fe},mrel:{mord:Ge,mop:Ge,mopen:Ge,minner:Ge},mopen:{},mclose:{mop:Pe,mbin:Fe,mrel:Ge,minner:Pe},mpunct:{mord:Pe,mop:Pe,mrel:Ge,mopen:Pe,mclose:Pe,mpunct:Pe,minner:Pe},minner:{mord:Pe,mop:Pe,mbin:Fe,mrel:Ge,mopen:Pe,mpunct:Pe,minner:Pe}},Ye={mord:{mop:Pe},mop:{mord:Pe,mop:Pe},mbin:{},mrel:{},mopen:{},mclose:{mop:Pe},mpunct:{},minner:{mop:Pe}},Xe={},We={},_e={};function je(e){let{type:t,names:r,props:n,handler:o,htmlBuilder:s,mathmlBuilder:i}=e;const a={type:t,numArgs:n.numArgs,argTypes:n.argTypes,allowedInArgument:!!n.allowedInArgument,allowedInText:!!n.allowedInText,allowedInMath:void 0===n.allowedInMath||n.allowedInMath,numOptionalArgs:n.numOptionalArgs||0,infix:!!n.infix,primitive:!!n.primitive,handler:o};for(let e=0;e<r.length;++e)Xe[r[e]]=a;t&&(s&&(We[t]=s),i&&(_e[t]=i))}function $e(e){let{type:t,htmlBuilder:r,mathmlBuilder:n}=e;je({type:t,names:[],props:{numArgs:0},handler(){throw new Error("Should never be called.")},htmlBuilder:r,mathmlBuilder:n})}const Ze=function(e){return"ordgroup"===e.type&&1===e.body.length?e.body[0]:e},Ke=function(e){return"ordgroup"===e.type?e.body:[e]},Je=Ve.makeSpan,Qe=["leftmost","mbin","mopen","mrel","mop","mpunct"],et=["rightmost","mrel","mclose","mpunct"],tt={display:w.DISPLAY,text:w.TEXT,script:w.SCRIPT,scriptscript:w.SCRIPTSCRIPT},rt={mord:"mord",mop:"mop",mbin:"mbin",mrel:"mrel",mopen:"mopen",mclose:"mclose",mpunct:"mpunct",minner:"minner"},nt=function(e,t,r,n){void 0===n&&(n=[null,null]);const o=[];for(let r=0;r<e.length;r++){const n=ht(e[r],t);if(n instanceof A){const e=n.children;o.push(...e)}else o.push(n)}if(Ve.tryCombineChars(o),!r)return o;let s=t;if(1===e.length){const r=e[0];"sizing"===r.type?s=t.havingSize(r.size):"styling"===r.type&&(s=t.havingStyle(tt[r.style]))}const i=Je([n[0]||"leftmost"],[],t),a=Je([n[1]||"rightmost"],[],t),h="root"===r;return ot(o,((e,t)=>{const r=t.classes[0],n=e.classes[0];"mbin"===r&&l.contains(et,n)?t.classes[0]="mord":"mbin"===n&&l.contains(Qe,r)&&(e.classes[0]="mord")}),{node:i},a,h),ot(o,((e,t)=>{const r=at(t),n=at(e),o=r&&n?e.hasClass("mtight")?Ye[r][n]:Ue[r][n]:null;if(o)return Ve.makeGlue(o,s)}),{node:i},a,h),o},ot=function(e,t,r,n,o){n&&e.push(n);let s=0;for(;s<e.length;s++){const n=e[s],i=st(n);if(i){ot(i.children,t,r,null,o);continue}const a=!n.hasClass("mspace");if(a){const o=t(n,r.node);o&&(r.insertAfter?r.insertAfter(o):(e.unshift(o),s++))}a?r.node=n:o&&n.hasClass("newline")&&(r.node=Je(["leftmost"])),r.insertAfter=(t=>r=>{e.splice(t+1,0,r),s++})(s)}n&&e.pop()},st=function(e){return e instanceof A||e instanceof _||e instanceof W&&e.hasClass("enclosing")?e:null},it=function(e,t){const r=st(e);if(r){const e=r.children;if(e.length){if("right"===t)return it(e[e.length-1],"right");if("left"===t)return it(e[0],"left")}}return e},at=function(e,t){return e?(t&&(e=it(e,t)),rt[e.classes[0]]||null):null},lt=function(e,t){const r=["nulldelimiter"].concat(e.baseSizingClasses());return Je(t.concat(r))},ht=function(e,t,r){if(!e)return Je();if(We[e.type]){let n=We[e.type](e,t);if(r&&t.size!==r.size){n=Je(t.sizingClasses(r),[n],t);const e=t.sizeMultiplier/r.sizeMultiplier;n.height*=e,n.depth*=e}return n}throw new n("Got group of unknown type: '"+e.type+"'")};function ct(e,t){const r=Je(["base"],e,t),n=Je(["strut"]);return n.style.height=F(r.height+r.depth),r.depth&&(n.style.verticalAlign=F(-r.depth)),r.children.unshift(n),r}function mt(e,t){let r=null;1===e.length&&"tag"===e[0].type&&(r=e[0].tag,e=e[0].body);const n=nt(e,t,"root");let o;2===n.length&&n[1].hasClass("tag")&&(o=n.pop());const s=[];let i,a=[];for(let e=0;e<n.length;e++)if(a.push(n[e]),n[e].hasClass("mbin")||n[e].hasClass("mrel")||n[e].hasClass("allowbreak")){let r=!1;for(;e<n.length-1&&n[e+1].hasClass("mspace")&&!n[e+1].hasClass("newline");)e++,a.push(n[e]),n[e].hasClass("nobreak")&&(r=!0);r||(s.push(ct(a,t)),a=[])}else n[e].hasClass("newline")&&(a.pop(),a.length>0&&(s.push(ct(a,t)),a=[]),s.push(n[e]));a.length>0&&s.push(ct(a,t)),r?(i=ct(nt(r,t,!0)),i.classes=["tag"],s.push(i)):o&&s.push(o);const l=Je(["katex-html"],s);if(l.setAttribute("aria-hidden","true"),i){const e=i.children[0];e.style.height=F(l.height+l.depth),l.depth&&(e.style.verticalAlign=F(-l.depth))}return l}function pt(e){return new A(e)}class ut{constructor(e,t,r){this.type=void 0,this.attributes=void 0,this.children=void 0,this.classes=void 0,this.type=e,this.attributes={},this.children=t||[],this.classes=r||[]}setAttribute(e,t){this.attributes[e]=t}getAttribute(e){return this.attributes[e]}toNode(){const e=document.createElementNS("http://www.w3.org/1998/Math/MathML",this.type);for(const t in this.attributes)Object.prototype.hasOwnProperty.call(this.attributes,t)&&e.setAttribute(t,this.attributes[t]);this.classes.length>0&&(e.className=G(this.classes));for(let t=0;t<this.children.length;t++)e.appendChild(this.children[t].toNode());return e}toMarkup(){let e="<"+this.type;for(const t in this.attributes)Object.prototype.hasOwnProperty.call(this.attributes,t)&&(e+=" "+t+'="',e+=l.escape(this.attributes[t]),e+='"');this.classes.length>0&&(e+=' class ="'+l.escape(G(this.classes))+'"'),e+=">";for(let t=0;t<this.children.length;t++)e+=this.children[t].toMarkup();return e+="</"+this.type+">",e}toText(){return this.children.map((e=>e.toText())).join("")}}class dt{constructor(e){this.text=void 0,this.text=e}toNode(){return document.createTextNode(this.text)}toMarkup(){return l.escape(this.toText())}toText(){return this.text}}var gt={MathNode:ut,TextNode:dt,SpaceNode:class{constructor(e){this.width=void 0,this.character=void 0,this.width=e,this.character=e>=.05555&&e<=.05556?"\u200a":e>=.1666&&e<=.1667?"\u2009":e>=.2222&&e<=.2223?"\u2005":e>=.2777&&e<=.2778?"\u2005\u200a":e>=-.05556&&e<=-.05555?"\u200a\u2063":e>=-.1667&&e<=-.1666?"\u2009\u2063":e>=-.2223&&e<=-.2222?"\u205f\u2063":e>=-.2778&&e<=-.2777?"\u2005\u2063":null}toNode(){if(this.character)return document.createTextNode(this.character);{const e=document.createElementNS("http://www.w3.org/1998/Math/MathML","mspace");return e.setAttribute("width",F(this.width)),e}}toMarkup(){return this.character?"<mtext>"+this.character+"</mtext>":'<mspace width="'+F(this.width)+'"/>'}toText(){return this.character?this.character:" "}},newDocumentFragment:pt};const ft=function(e,t,r){return!oe[t][e]||!oe[t][e].replace||55349===e.charCodeAt(0)||ve.hasOwnProperty(e)&&r&&(r.fontFamily&&"tt"===r.fontFamily.slice(4,6)||r.font&&"tt"===r.font.slice(4,6))||(e=oe[t][e].replace),new gt.TextNode(e)},bt=function(e){return 1===e.length?e[0]:new gt.MathNode("mrow",e)},yt=function(e,t){if("texttt"===t.fontFamily)return"monospace";if("textsf"===t.fontFamily)return"textit"===t.fontShape&&"textbf"===t.fontWeight?"sans-serif-bold-italic":"textit"===t.fontShape?"sans-serif-italic":"textbf"===t.fontWeight?"bold-sans-serif":"sans-serif";if("textit"===t.fontShape&&"textbf"===t.fontWeight)return"bold-italic";if("textit"===t.fontShape)return"italic";if("textbf"===t.fontWeight)return"bold";const r=t.font;if(!r||"mathnormal"===r)return null;const n=e.mode;if("mathit"===r)return"italic";if("boldsymbol"===r)return"textord"===e.type?"bold":"bold-italic";if("mathbf"===r)return"bold";if("mathbb"===r)return"double-struck";if("mathfrak"===r)return"fraktur";if("mathscr"===r||"mathcal"===r)return"script";if("mathsf"===r)return"sans-serif";if("mathtt"===r)return"monospace";let o=e.text;if(l.contains(["\\imath","\\jmath"],o))return null;oe[n][o]&&oe[n][o].replace&&(o=oe[n][o].replace);return N(o,Ve.fontMap[r].fontName,n)?Ve.fontMap[r].variant:null},xt=function(e,t,r){if(1===e.length){const n=vt(e[0],t);return r&&n instanceof ut&&"mo"===n.type&&(n.setAttribute("lspace","0em"),n.setAttribute("rspace","0em")),[n]}const n=[];let o;for(let r=0;r<e.length;r++){const s=vt(e[r],t);if(s instanceof ut&&o instanceof ut){if("mtext"===s.type&&"mtext"===o.type&&s.getAttribute("mathvariant")===o.getAttribute("mathvariant")){o.children.push(...s.children);continue}if("mn"===s.type&&"mn"===o.type){o.children.push(...s.children);continue}if("mi"===s.type&&1===s.children.length&&"mn"===o.type){const e=s.children[0];if(e instanceof dt&&"."===e.text){o.children.push(...s.children);continue}}else if("mi"===o.type&&1===o.children.length){const e=o.children[0];if(e instanceof dt&&"\u0338"===e.text&&("mo"===s.type||"mi"===s.type||"mn"===s.type)){const e=s.children[0];e instanceof dt&&e.text.length>0&&(e.text=e.text.slice(0,1)+"\u0338"+e.text.slice(1),n.pop())}}}n.push(s),o=s}return n},wt=function(e,t,r){return bt(xt(e,t,r))},vt=function(e,t){if(!e)return new gt.MathNode("mrow");if(_e[e.type]){return _e[e.type](e,t)}throw new n("Got group of unknown type: '"+e.type+"'")};function kt(e,t,r,n,o){const s=xt(e,r);let i;i=1===s.length&&s[0]instanceof ut&&l.contains(["mrow","mtable"],s[0].type)?s[0]:new gt.MathNode("mrow",s);const a=new gt.MathNode("annotation",[new gt.TextNode(t)]);a.setAttribute("encoding","application/x-tex");const h=new gt.MathNode("semantics",[i,a]),c=new gt.MathNode("math",[h]);c.setAttribute("xmlns","http://www.w3.org/1998/Math/MathML"),n&&c.setAttribute("display","block");const m=o?"katex":"katex-mathml";return Ve.makeSpan([m],[c])}const St=function(e){return new E({style:e.displayMode?w.DISPLAY:w.TEXT,maxSize:e.maxSize,minRuleThickness:e.minRuleThickness})},Mt=function(e,t){if(t.displayMode){const r=["katex-display"];t.leqno&&r.push("leqno"),t.fleqn&&r.push("fleqn"),e=Ve.makeSpan(r,[e])}return e},zt=function(e,t,r){const n=St(r);let o;if("mathml"===r.output)return kt(e,t,n,r.displayMode,!0);if("html"===r.output){const t=mt(e,n);o=Ve.makeSpan(["katex"],[t])}else{const s=kt(e,t,n,r.displayMode,!1),i=mt(e,n);o=Ve.makeSpan(["katex"],[s,i])}return Mt(o,r)};const At={widehat:"^",widecheck:"\u02c7",widetilde:"~",utilde:"~",overleftarrow:"\u2190",underleftarrow:"\u2190",xleftarrow:"\u2190",overrightarrow:"\u2192",underrightarrow:"\u2192",xrightarrow:"\u2192",underbrace:"\u23df",overbrace:"\u23de",overgroup:"\u23e0",undergroup:"\u23e1",overleftrightarrow:"\u2194",underleftrightarrow:"\u2194",xleftrightarrow:"\u2194",Overrightarrow:"\u21d2",xRightarrow:"\u21d2",overleftharpoon:"\u21bc",xleftharpoonup:"\u21bc",overrightharpoon:"\u21c0",xrightharpoonup:"\u21c0",xLeftarrow:"\u21d0",xLeftrightarrow:"\u21d4",xhookleftarrow:"\u21a9",xhookrightarrow:"\u21aa",xmapsto:"\u21a6",xrightharpoondown:"\u21c1",xleftharpoondown:"\u21bd",xrightleftharpoons:"\u21cc",xleftrightharpoons:"\u21cb",xtwoheadleftarrow:"\u219e",xtwoheadrightarrow:"\u21a0",xlongequal:"=",xtofrom:"\u21c4",xrightleftarrows:"\u21c4",xrightequilibrium:"\u21cc",xleftequilibrium:"\u21cb","\\cdrightarrow":"\u2192","\\cdleftarrow":"\u2190","\\cdlongequal":"="},Tt={overrightarrow:[["rightarrow"],.888,522,"xMaxYMin"],overleftarrow:[["leftarrow"],.888,522,"xMinYMin"],underrightarrow:[["rightarrow"],.888,522,"xMaxYMin"],underleftarrow:[["leftarrow"],.888,522,"xMinYMin"],xrightarrow:[["rightarrow"],1.469,522,"xMaxYMin"],"\\cdrightarrow":[["rightarrow"],3,522,"xMaxYMin"],xleftarrow:[["leftarrow"],1.469,522,"xMinYMin"],"\\cdleftarrow":[["leftarrow"],3,522,"xMinYMin"],Overrightarrow:[["doublerightarrow"],.888,560,"xMaxYMin"],xRightarrow:[["doublerightarrow"],1.526,560,"xMaxYMin"],xLeftarrow:[["doubleleftarrow"],1.526,560,"xMinYMin"],overleftharpoon:[["leftharpoon"],.888,522,"xMinYMin"],xleftharpoonup:[["leftharpoon"],.888,522,"xMinYMin"],xleftharpoondown:[["leftharpoondown"],.888,522,"xMinYMin"],overrightharpoon:[["rightharpoon"],.888,522,"xMaxYMin"],xrightharpoonup:[["rightharpoon"],.888,522,"xMaxYMin"],xrightharpoondown:[["rightharpoondown"],.888,522,"xMaxYMin"],xlongequal:[["longequal"],.888,334,"xMinYMin"],"\\cdlongequal":[["longequal"],3,334,"xMinYMin"],xtwoheadleftarrow:[["twoheadleftarrow"],.888,334,"xMinYMin"],xtwoheadrightarrow:[["twoheadrightarrow"],.888,334,"xMaxYMin"],overleftrightarrow:[["leftarrow","rightarrow"],.888,522],overbrace:[["leftbrace","midbrace","rightbrace"],1.6,548],underbrace:[["leftbraceunder","midbraceunder","rightbraceunder"],1.6,548],underleftrightarrow:[["leftarrow","rightarrow"],.888,522],xleftrightarrow:[["leftarrow","rightarrow"],1.75,522],xLeftrightarrow:[["doubleleftarrow","doublerightarrow"],1.75,560],xrightleftharpoons:[["leftharpoondownplus","rightharpoonplus"],1.75,716],xleftrightharpoons:[["leftharpoonplus","rightharpoondownplus"],1.75,716],xhookleftarrow:[["leftarrow","righthook"],1.08,522],xhookrightarrow:[["lefthook","rightarrow"],1.08,522],overlinesegment:[["leftlinesegment","rightlinesegment"],.888,522],underlinesegment:[["leftlinesegment","rightlinesegment"],.888,522],overgroup:[["leftgroup","rightgroup"],.888,342],undergroup:[["leftgroupunder","rightgroupunder"],.888,342],xmapsto:[["leftmapsto","rightarrow"],1.5,522],xtofrom:[["leftToFrom","rightToFrom"],1.75,528],xrightleftarrows:[["baraboveleftarrow","rightarrowabovebar"],1.75,901],xrightequilibrium:[["baraboveshortleftharpoon","rightharpoonaboveshortbar"],1.75,716],xleftequilibrium:[["shortbaraboveleftharpoon","shortrightharpoonabovebar"],1.75,716]};var Bt=function(e,t,r,n,o){let s;const i=e.height+e.depth+r+n;if(/fbox|color|angl/.test(t)){if(s=Ve.makeSpan(["stretchy",t],[],o),"fbox"===t){const e=o.color&&o.getColor();e&&(s.style.borderColor=e)}}else{const e=[];/^[bx]cancel$/.test(t)&&e.push(new Q({x1:"0",y1:"0",x2:"100%",y2:"100%","stroke-width":"0.046em"})),/^x?cancel$/.test(t)&&e.push(new Q({x1:"0",y1:"100%",x2:"100%",y2:"0","stroke-width":"0.046em"}));const r=new K(e,{width:"100%",height:F(i)});s=Ve.makeSvgSpan([],[r],o)}return s.height=i,s.style.height=F(i),s},Ct=function(e){const t=new gt.MathNode("mo",[new gt.TextNode(At[e.replace(/^\\/,"")])]);return t.setAttribute("stretchy","true"),t},Nt=function(e,t){const{span:r,minWidth:n,height:o}=function(){let r=4e5;const n=e.label.slice(1);if(l.contains(["widehat","widecheck","widetilde","utilde"],n)){const s="ordgroup"===(o=e.base).type?o.body.length:1;let i,a,l;if(s>5)"widehat"===n||"widecheck"===n?(i=420,r=2364,l=.42,a=n+"4"):(i=312,r=2340,l=.34,a="tilde4");else{const e=[1,1,2,2,3,3][s];"widehat"===n||"widecheck"===n?(r=[0,1062,2364,2364,2364][e],i=[0,239,300,360,420][e],l=[0,.24,.3,.3,.36,.42][e],a=n+e):(r=[0,600,1033,2339,2340][e],i=[0,260,286,306,312][e],l=[0,.26,.286,.3,.306,.34][e],a="tilde"+e)}const h=new J(a),c=new K([h],{width:"100%",height:F(l),viewBox:"0 0 "+r+" "+i,preserveAspectRatio:"none"});return{span:Ve.makeSvgSpan([],[c],t),minWidth:0,height:l}}{const e=[],o=Tt[n],[s,i,a]=o,l=a/1e3,h=s.length;let c,m;if(1===h){c=["hide-tail"],m=[o[3]]}else if(2===h)c=["halfarrow-left","halfarrow-right"],m=["xMinYMin","xMaxYMin"];else{if(3!==h)throw new Error("Correct katexImagesData or update code here to support\n                    "+h+" children.");c=["brace-left","brace-center","brace-right"],m=["xMinYMin","xMidYMin","xMaxYMin"]}for(let n=0;n<h;n++){const o=new J(s[n]),p=new K([o],{width:"400em",height:F(l),viewBox:"0 0 "+r+" "+a,preserveAspectRatio:m[n]+" slice"}),u=Ve.makeSvgSpan([c[n]],[p],t);if(1===h)return{span:u,minWidth:i,height:l};u.style.height=F(l),e.push(u)}return{span:Ve.makeSpan(["stretchy"],e,t),minWidth:i,height:l}}var o}();return r.height=o,r.style.height=F(o),n>0&&(r.style.minWidth=F(n)),r};function qt(e,t){if(!e||e.type!==t)throw new Error("Expected node of type "+t+", but got "+(e?"node of type "+e.type:String(e)));return e}function It(e){const t=Rt(e);if(!t)throw new Error("Expected node of symbol group type, but got "+(e?"node of type "+e.type:String(e)));return t}function Rt(e){return e&&("atom"===e.type||re.hasOwnProperty(e.type))?e:null}const Ht=(e,t)=>{let r,n,o;e&&"supsub"===e.type?(n=qt(e.base,"accent"),r=n.base,e.base=r,o=function(e){if(e instanceof W)return e;throw new Error("Expected span<HtmlDomNode> but got "+String(e)+".")}(ht(e,t)),e.base=n):(n=qt(e,"accent"),r=n.base);const s=ht(r,t.havingCrampedStyle());let i=0;if(n.isShifty&&l.isCharacterBox(r)){const e=l.getBaseElem(r);i=ee(ht(e,t.havingCrampedStyle())).skew}const a="\\c"===n.label;let h,c=a?s.height+s.depth:Math.min(s.height,t.fontMetrics().xHeight);if(n.isStretchy)h=Nt(n,t),h=Ve.makeVList({positionType:"firstBaseline",children:[{type:"elem",elem:s},{type:"elem",elem:h,wrapperClasses:["svg-align"],wrapperStyle:i>0?{width:"calc(100% - "+F(2*i)+")",marginLeft:F(2*i)}:void 0}]},t);else{let e,r;"\\vec"===n.label?(e=Ve.staticSvg("vec",t),r=Ve.svgData.vec[1]):(e=Ve.makeOrd({mode:n.mode,text:n.label},t,"textord"),e=ee(e),e.italic=0,r=e.width,a&&(c+=e.depth)),h=Ve.makeSpan(["accent-body"],[e]);const o="\\textcircled"===n.label;o&&(h.classes.push("accent-full"),c=s.height);let l=i;o||(l-=r/2),h.style.left=F(l),"\\textcircled"===n.label&&(h.style.top=".2em"),h=Ve.makeVList({positionType:"firstBaseline",children:[{type:"elem",elem:s},{type:"kern",size:-c},{type:"elem",elem:h}]},t)}const m=Ve.makeSpan(["mord","accent"],[h],t);return o?(o.children[0]=m,o.height=Math.max(m.height,o.height),o.classes[0]="mord",o):m},Ot=(e,t)=>{const r=e.isStretchy?Ct(e.label):new gt.MathNode("mo",[ft(e.label,e.mode)]),n=new gt.MathNode("mover",[vt(e.base,t),r]);return n.setAttribute("accent","true"),n},Et=new RegExp(["\\acute","\\grave","\\ddot","\\tilde","\\bar","\\breve","\\check","\\hat","\\vec","\\dot","\\mathring"].map((e=>"\\"+e)).join("|"));je({type:"accent",names:["\\acute","\\grave","\\ddot","\\tilde","\\bar","\\breve","\\check","\\hat","\\vec","\\dot","\\mathring","\\widecheck","\\widehat","\\widetilde","\\overrightarrow","\\overleftarrow","\\Overrightarrow","\\overleftrightarrow","\\overgroup","\\overlinesegment","\\overleftharpoon","\\overrightharpoon"],props:{numArgs:1},handler:(e,t)=>{const r=Ze(t[0]),n=!Et.test(e.funcName),o=!n||"\\widehat"===e.funcName||"\\widetilde"===e.funcName||"\\widecheck"===e.funcName;return{type:"accent",mode:e.parser.mode,label:e.funcName,isStretchy:n,isShifty:o,base:r}},htmlBuilder:Ht,mathmlBuilder:Ot}),je({type:"accent",names:["\\'","\\`","\\^","\\~","\\=","\\u","\\.",'\\"',"\\c","\\r","\\H","\\v","\\textcircled"],props:{numArgs:1,allowedInText:!0,allowedInMath:!0,argTypes:["primitive"]},handler:(e,t)=>{const r=t[0];let n=e.parser.mode;return"math"===n&&(e.parser.settings.reportNonstrict("mathVsTextAccents","LaTeX's accent "+e.funcName+" works only in text mode"),n="text"),{type:"accent",mode:n,label:e.funcName,isStretchy:!1,isShifty:!0,base:r}},htmlBuilder:Ht,mathmlBuilder:Ot}),je({type:"accentUnder",names:["\\underleftarrow","\\underrightarrow","\\underleftrightarrow","\\undergroup","\\underlinesegment","\\utilde"],props:{numArgs:1},handler:(e,t)=>{let{parser:r,funcName:n}=e;const o=t[0];return{type:"accentUnder",mode:r.mode,label:n,base:o}},htmlBuilder:(e,t)=>{const r=ht(e.base,t),n=Nt(e,t),o="\\utilde"===e.label?.12:0,s=Ve.makeVList({positionType:"top",positionData:r.height,children:[{type:"elem",elem:n,wrapperClasses:["svg-align"]},{type:"kern",size:o},{type:"elem",elem:r}]},t);return Ve.makeSpan(["mord","accentunder"],[s],t)},mathmlBuilder:(e,t)=>{const r=Ct(e.label),n=new gt.MathNode("munder",[vt(e.base,t),r]);return n.setAttribute("accentunder","true"),n}});const Lt=e=>{const t=new gt.MathNode("mpadded",e?[e]:[]);return t.setAttribute("width","+0.6em"),t.setAttribute("lspace","0.3em"),t};je({type:"xArrow",names:["\\xleftarrow","\\xrightarrow","\\xLeftarrow","\\xRightarrow","\\xleftrightarrow","\\xLeftrightarrow","\\xhookleftarrow","\\xhookrightarrow","\\xmapsto","\\xrightharpoondown","\\xrightharpoonup","\\xleftharpoondown","\\xleftharpoonup","\\xrightleftharpoons","\\xleftrightharpoons","\\xlongequal","\\xtwoheadrightarrow","\\xtwoheadleftarrow","\\xtofrom","\\xrightleftarrows","\\xrightequilibrium","\\xleftequilibrium","\\\\cdrightarrow","\\\\cdleftarrow","\\\\cdlongequal"],props:{numArgs:1,numOptionalArgs:1},handler(e,t,r){let{parser:n,funcName:o}=e;return{type:"xArrow",mode:n.mode,label:o,body:t[0],below:r[0]}},htmlBuilder(e,t){const r=t.style;let n=t.havingStyle(r.sup());const o=Ve.wrapFragment(ht(e.body,n,t),t),s="\\x"===e.label.slice(0,2)?"x":"cd";let i;o.classes.push(s+"-arrow-pad"),e.below&&(n=t.havingStyle(r.sub()),i=Ve.wrapFragment(ht(e.below,n,t),t),i.classes.push(s+"-arrow-pad"));const a=Nt(e,t),l=-t.fontMetrics().axisHeight+.5*a.height;let h,c=-t.fontMetrics().axisHeight-.5*a.height-.111;if((o.depth>.25||"\\xleftequilibrium"===e.label)&&(c-=o.depth),i){const e=-t.fontMetrics().axisHeight+i.height+.5*a.height+.111;h=Ve.makeVList({positionType:"individualShift",children:[{type:"elem",elem:o,shift:c},{type:"elem",elem:a,shift:l},{type:"elem",elem:i,shift:e}]},t)}else h=Ve.makeVList({positionType:"individualShift",children:[{type:"elem",elem:o,shift:c},{type:"elem",elem:a,shift:l}]},t);return h.children[0].children[0].children[1].classes.push("svg-align"),Ve.makeSpan(["mrel","x-arrow"],[h],t)},mathmlBuilder(e,t){const r=Ct(e.label);let n;if(r.setAttribute("minsize","x"===e.label.charAt(0)?"1.75em":"3.0em"),e.body){const o=Lt(vt(e.body,t));if(e.below){const s=Lt(vt(e.below,t));n=new gt.MathNode("munderover",[r,s,o])}else n=new gt.MathNode("mover",[r,o])}else if(e.below){const o=Lt(vt(e.below,t));n=new gt.MathNode("munder",[r,o])}else n=Lt(),n=new gt.MathNode("mover",[r,n]);return n}});const Dt=Ve.makeSpan;function Vt(e,t){const r=nt(e.body,t,!0);return Dt([e.mclass],r,t)}function Pt(e,t){let r;const n=xt(e.body,t);return"minner"===e.mclass?r=new gt.MathNode("mpadded",n):"mord"===e.mclass?e.isCharacterBox?(r=n[0],r.type="mi"):r=new gt.MathNode("mi",n):(e.isCharacterBox?(r=n[0],r.type="mo"):r=new gt.MathNode("mo",n),"mbin"===e.mclass?(r.attributes.lspace="0.22em",r.attributes.rspace="0.22em"):"mpunct"===e.mclass?(r.attributes.lspace="0em",r.attributes.rspace="0.17em"):"mopen"===e.mclass||"mclose"===e.mclass?(r.attributes.lspace="0em",r.attributes.rspace="0em"):"minner"===e.mclass&&(r.attributes.lspace="0.0556em",r.attributes.width="+0.1111em")),r}je({type:"mclass",names:["\\mathord","\\mathbin","\\mathrel","\\mathopen","\\mathclose","\\mathpunct","\\mathinner"],props:{numArgs:1,primitive:!0},handler(e,t){let{parser:r,funcName:n}=e;const o=t[0];return{type:"mclass",mode:r.mode,mclass:"m"+n.slice(5),body:Ke(o),isCharacterBox:l.isCharacterBox(o)}},htmlBuilder:Vt,mathmlBuilder:Pt});const Ft=e=>{const t="ordgroup"===e.type&&e.body.length?e.body[0]:e;return"atom"!==t.type||"bin"!==t.family&&"rel"!==t.family?"mord":"m"+t.family};je({type:"mclass",names:["\\@binrel"],props:{numArgs:2},handler(e,t){let{parser:r}=e;return{type:"mclass",mode:r.mode,mclass:Ft(t[0]),body:Ke(t[1]),isCharacterBox:l.isCharacterBox(t[1])}}}),je({type:"mclass",names:["\\stackrel","\\overset","\\underset"],props:{numArgs:2},handler(e,t){let{parser:r,funcName:n}=e;const o=t[1],s=t[0];let i;i="\\stackrel"!==n?Ft(o):"mrel";const a={type:"op",mode:o.mode,limits:!0,alwaysHandleSupSub:!0,parentIsSupSub:!1,symbol:!1,suppressBaseShift:"\\stackrel"!==n,body:Ke(o)},h={type:"supsub",mode:s.mode,base:a,sup:"\\underset"===n?null:s,sub:"\\underset"===n?s:null};return{type:"mclass",mode:r.mode,mclass:i,body:[h],isCharacterBox:l.isCharacterBox(h)}},htmlBuilder:Vt,mathmlBuilder:Pt}),je({type:"pmb",names:["\\pmb"],props:{numArgs:1,allowedInText:!0},handler(e,t){let{parser:r}=e;return{type:"pmb",mode:r.mode,mclass:Ft(t[0]),body:Ke(t[0])}},htmlBuilder(e,t){const r=nt(e.body,t,!0),n=Ve.makeSpan([e.mclass],r,t);return n.style.textShadow="0.02em 0.01em 0.04px",n},mathmlBuilder(e,t){const r=xt(e.body,t),n=new gt.MathNode("mstyle",r);return n.setAttribute("style","text-shadow: 0.02em 0.01em 0.04px"),n}});const Gt={">":"\\\\cdrightarrow","<":"\\\\cdleftarrow","=":"\\\\cdlongequal",A:"\\uparrow",V:"\\downarrow","|":"\\Vert",".":"no arrow"},Ut=e=>"textord"===e.type&&"@"===e.text;function Yt(e,t,r){const n=Gt[e];switch(n){case"\\\\cdrightarrow":case"\\\\cdleftarrow":return r.callFunction(n,[t[0]],[t[1]]);case"\\uparrow":case"\\downarrow":{const e={type:"atom",text:n,mode:"math",family:"rel"},o={type:"ordgroup",mode:"math",body:[r.callFunction("\\\\cdleft",[t[0]],[]),r.callFunction("\\Big",[e],[]),r.callFunction("\\\\cdright",[t[1]],[])]};return r.callFunction("\\\\cdparent",[o],[])}case"\\\\cdlongequal":return r.callFunction("\\\\cdlongequal",[],[]);case"\\Vert":{const e={type:"textord",text:"\\Vert",mode:"math"};return r.callFunction("\\Big",[e],[])}default:return{type:"textord",text:" ",mode:"math"}}}je({type:"cdlabel",names:["\\\\cdleft","\\\\cdright"],props:{numArgs:1},handler(e,t){let{parser:r,funcName:n}=e;return{type:"cdlabel",mode:r.mode,side:n.slice(4),label:t[0]}},htmlBuilder(e,t){const r=t.havingStyle(t.style.sup()),n=Ve.wrapFragment(ht(e.label,r,t),t);return n.classes.push("cd-label-"+e.side),n.style.bottom=F(.8-n.depth),n.height=0,n.depth=0,n},mathmlBuilder(e,t){let r=new gt.MathNode("mrow",[vt(e.label,t)]);return r=new gt.MathNode("mpadded",[r]),r.setAttribute("width","0"),"left"===e.side&&r.setAttribute("lspace","-1width"),r.setAttribute("voffset","0.7em"),r=new gt.MathNode("mstyle",[r]),r.setAttribute("displaystyle","false"),r.setAttribute("scriptlevel","1"),r}}),je({type:"cdlabelparent",names:["\\\\cdparent"],props:{numArgs:1},handler(e,t){let{parser:r}=e;return{type:"cdlabelparent",mode:r.mode,fragment:t[0]}},htmlBuilder(e,t){const r=Ve.wrapFragment(ht(e.fragment,t),t);return r.classes.push("cd-vert-arrow"),r},mathmlBuilder(e,t){return new gt.MathNode("mrow",[vt(e.fragment,t)])}}),je({type:"textord",names:["\\@char"],props:{numArgs:1,allowedInText:!0},handler(e,t){let{parser:r}=e;const o=qt(t[0],"ordgroup").body;let s="";for(let e=0;e<o.length;e++){s+=qt(o[e],"textord").text}let i,a=parseInt(s);if(isNaN(a))throw new n("\\@char has non-numeric argument "+s);if(a<0||a>=1114111)throw new n("\\@char with invalid code point "+s);return a<=65535?i=String.fromCharCode(a):(a-=65536,i=String.fromCharCode(55296+(a>>10),56320+(1023&a))),{type:"textord",mode:r.mode,text:i}}});const Xt=(e,t)=>{const r=nt(e.body,t.withColor(e.color),!1);return Ve.makeFragment(r)},Wt=(e,t)=>{const r=xt(e.body,t.withColor(e.color)),n=new gt.MathNode("mstyle",r);return n.setAttribute("mathcolor",e.color),n};je({type:"color",names:["\\textcolor"],props:{numArgs:2,allowedInText:!0,argTypes:["color","original"]},handler(e,t){let{parser:r}=e;const n=qt(t[0],"color-token").color,o=t[1];return{type:"color",mode:r.mode,color:n,body:Ke(o)}},htmlBuilder:Xt,mathmlBuilder:Wt}),je({type:"color",names:["\\color"],props:{numArgs:1,allowedInText:!0,argTypes:["color"]},handler(e,t){let{parser:r,breakOnTokenText:n}=e;const o=qt(t[0],"color-token").color;r.gullet.macros.set("\\current@color",o);const s=r.parseExpression(!0,n);return{type:"color",mode:r.mode,color:o,body:s}},htmlBuilder:Xt,mathmlBuilder:Wt}),je({type:"cr",names:["\\\\"],props:{numArgs:0,numOptionalArgs:0,allowedInText:!0},handler(e,t,r){let{parser:n}=e;const o="["===n.gullet.future().text?n.parseSizeGroup(!0):null,s=!n.settings.displayMode||!n.settings.useStrictBehavior("newLineInDisplayMode","In LaTeX, \\\\ or \\newline does nothing in display mode");return{type:"cr",mode:n.mode,newLine:s,size:o&&qt(o,"size").value}},htmlBuilder(e,t){const r=Ve.makeSpan(["mspace"],[],t);return e.newLine&&(r.classes.push("newline"),e.size&&(r.style.marginTop=F(P(e.size,t)))),r},mathmlBuilder(e,t){const r=new gt.MathNode("mspace");return e.newLine&&(r.setAttribute("linebreak","newline"),e.size&&r.setAttribute("height",F(P(e.size,t)))),r}});const _t={"\\global":"\\global","\\long":"\\\\globallong","\\\\globallong":"\\\\globallong","\\def":"\\gdef","\\gdef":"\\gdef","\\edef":"\\xdef","\\xdef":"\\xdef","\\let":"\\\\globallet","\\futurelet":"\\\\globalfuture"},jt=e=>{const t=e.text;if(/^(?:[\\{}$&#^_]|EOF)$/.test(t))throw new n("Expected a control sequence",e);return t},$t=(e,t,r,n)=>{let o=e.gullet.macros.get(r.text);null==o&&(r.noexpand=!0,o={tokens:[r],numArgs:0,unexpandable:!e.gullet.isExpandable(r.text)}),e.gullet.macros.set(t,o,n)};je({type:"internal",names:["\\global","\\long","\\\\globallong"],props:{numArgs:0,allowedInText:!0},handler(e){let{parser:t,funcName:r}=e;t.consumeSpaces();const o=t.fetch();if(_t[o.text])return"\\global"!==r&&"\\\\globallong"!==r||(o.text=_t[o.text]),qt(t.parseFunction(),"internal");throw new n("Invalid token after macro prefix",o)}}),je({type:"internal",names:["\\def","\\gdef","\\edef","\\xdef"],props:{numArgs:0,allowedInText:!0,primitive:!0},handler(e){let{parser:t,funcName:r}=e,o=t.gullet.popToken();const s=o.text;if(/^(?:[\\{}$&#^_]|EOF)$/.test(s))throw new n("Expected a control sequence",o);let i,a=0;const l=[[]];for(;"{"!==t.gullet.future().text;)if(o=t.gullet.popToken(),"#"===o.text){if("{"===t.gullet.future().text){i=t.gullet.future(),l[a].push("{");break}if(o=t.gullet.popToken(),!/^[1-9]$/.test(o.text))throw new n('Invalid argument number "'+o.text+'"');if(parseInt(o.text)!==a+1)throw new n('Argument number "'+o.text+'" out of order');a++,l.push([])}else{if("EOF"===o.text)throw new n("Expected a macro definition");l[a].push(o.text)}let{tokens:h}=t.gullet.consumeArg();return i&&h.unshift(i),"\\edef"!==r&&"\\xdef"!==r||(h=t.gullet.expandTokens(h),h.reverse()),t.gullet.macros.set(s,{tokens:h,numArgs:a,delimiters:l},r===_t[r]),{type:"internal",mode:t.mode}}}),je({type:"internal",names:["\\let","\\\\globallet"],props:{numArgs:0,allowedInText:!0,primitive:!0},handler(e){let{parser:t,funcName:r}=e;const n=jt(t.gullet.popToken());t.gullet.consumeSpaces();const o=(e=>{let t=e.gullet.popToken();return"="===t.text&&(t=e.gullet.popToken()," "===t.text&&(t=e.gullet.popToken())),t})(t);return $t(t,n,o,"\\\\globallet"===r),{type:"internal",mode:t.mode}}}),je({type:"internal",names:["\\futurelet","\\\\globalfuture"],props:{numArgs:0,allowedInText:!0,primitive:!0},handler(e){let{parser:t,funcName:r}=e;const n=jt(t.gullet.popToken()),o=t.gullet.popToken(),s=t.gullet.popToken();return $t(t,n,s,"\\\\globalfuture"===r),t.gullet.pushToken(s),t.gullet.pushToken(o),{type:"internal",mode:t.mode}}});const Zt=function(e,t,r){const n=N(oe.math[e]&&oe.math[e].replace||e,t,r);if(!n)throw new Error("Unsupported symbol "+e+" and font size "+t+".");return n},Kt=function(e,t,r,n){const o=r.havingBaseStyle(t),s=Ve.makeSpan(n.concat(o.sizingClasses(r)),[e],r),i=o.sizeMultiplier/r.sizeMultiplier;return s.height*=i,s.depth*=i,s.maxFontSize=o.sizeMultiplier,s},Jt=function(e,t,r){const n=t.havingBaseStyle(r),o=(1-t.sizeMultiplier/n.sizeMultiplier)*t.fontMetrics().axisHeight;e.classes.push("delimcenter"),e.style.top=F(o),e.height-=o,e.depth+=o},Qt=function(e,t,r,n,o,s){const i=function(e,t,r,n){return Ve.makeSymbol(e,"Size"+t+"-Regular",r,n)}(e,t,o,n),a=Kt(Ve.makeSpan(["delimsizing","size"+t],[i],n),w.TEXT,n,s);return r&&Jt(a,n,w.TEXT),a},er=function(e,t,r){let n;n="Size1-Regular"===t?"delim-size1":"delim-size4";return{type:"elem",elem:Ve.makeSpan(["delimsizinginner",n],[Ve.makeSpan([],[Ve.makeSymbol(e,t,r)])])}},tr=function(e,t,r){const n=T["Size4-Regular"][e.charCodeAt(0)]?T["Size4-Regular"][e.charCodeAt(0)][4]:T["Size1-Regular"][e.charCodeAt(0)][4],o=new J("inner",function(e,t){switch(e){case"\u239c":return"M291 0 H417 V"+t+" H291z M291 0 H417 V"+t+" H291z";case"\u2223":return"M145 0 H188 V"+t+" H145z M145 0 H188 V"+t+" H145z";case"\u2225":return"M145 0 H188 V"+t+" H145z M145 0 H188 V"+t+" H145zM367 0 H410 V"+t+" H367z M367 0 H410 V"+t+" H367z";case"\u239f":return"M457 0 H583 V"+t+" H457z M457 0 H583 V"+t+" H457z";case"\u23a2":return"M319 0 H403 V"+t+" H319z M319 0 H403 V"+t+" H319z";case"\u23a5":return"M263 0 H347 V"+t+" H263z M263 0 H347 V"+t+" H263z";case"\u23aa":return"M384 0 H504 V"+t+" H384z M384 0 H504 V"+t+" H384z";case"\u23d0":return"M312 0 H355 V"+t+" H312z M312 0 H355 V"+t+" H312z";case"\u2016":return"M257 0 H300 V"+t+" H257z M257 0 H300 V"+t+" H257zM478 0 H521 V"+t+" H478z M478 0 H521 V"+t+" H478z";default:return""}}(e,Math.round(1e3*t))),s=new K([o],{width:F(n),height:F(t),style:"width:"+F(n),viewBox:"0 0 "+1e3*n+" "+Math.round(1e3*t),preserveAspectRatio:"xMinYMin"}),i=Ve.makeSvgSpan([],[s],r);return i.height=t,i.style.height=F(t),i.style.width=F(n),{type:"elem",elem:i}},rr={type:"kern",size:-.008},nr=["|","\\lvert","\\rvert","\\vert"],or=["\\|","\\lVert","\\rVert","\\Vert"],sr=function(e,t,r,n,o,s){let i,a,h,c,m="",p=0;i=h=c=e,a=null;let u="Size1-Regular";"\\uparrow"===e?h=c="\u23d0":"\\Uparrow"===e?h=c="\u2016":"\\downarrow"===e?i=h="\u23d0":"\\Downarrow"===e?i=h="\u2016":"\\updownarrow"===e?(i="\\uparrow",h="\u23d0",c="\\downarrow"):"\\Updownarrow"===e?(i="\\Uparrow",h="\u2016",c="\\Downarrow"):l.contains(nr,e)?(h="\u2223",m="vert",p=333):l.contains(or,e)?(h="\u2225",m="doublevert",p=556):"["===e||"\\lbrack"===e?(i="\u23a1",h="\u23a2",c="\u23a3",u="Size4-Regular",m="lbrack",p=667):"]"===e||"\\rbrack"===e?(i="\u23a4",h="\u23a5",c="\u23a6",u="Size4-Regular",m="rbrack",p=667):"\\lfloor"===e||"\u230a"===e?(h=i="\u23a2",c="\u23a3",u="Size4-Regular",m="lfloor",p=667):"\\lceil"===e||"\u2308"===e?(i="\u23a1",h=c="\u23a2",u="Size4-Regular",m="lceil",p=667):"\\rfloor"===e||"\u230b"===e?(h=i="\u23a5",c="\u23a6",u="Size4-Regular",m="rfloor",p=667):"\\rceil"===e||"\u2309"===e?(i="\u23a4",h=c="\u23a5",u="Size4-Regular",m="rceil",p=667):"("===e||"\\lparen"===e?(i="\u239b",h="\u239c",c="\u239d",u="Size4-Regular",m="lparen",p=875):")"===e||"\\rparen"===e?(i="\u239e",h="\u239f",c="\u23a0",u="Size4-Regular",m="rparen",p=875):"\\{"===e||"\\lbrace"===e?(i="\u23a7",a="\u23a8",c="\u23a9",h="\u23aa",u="Size4-Regular"):"\\}"===e||"\\rbrace"===e?(i="\u23ab",a="\u23ac",c="\u23ad",h="\u23aa",u="Size4-Regular"):"\\lgroup"===e||"\u27ee"===e?(i="\u23a7",c="\u23a9",h="\u23aa",u="Size4-Regular"):"\\rgroup"===e||"\u27ef"===e?(i="\u23ab",c="\u23ad",h="\u23aa",u="Size4-Regular"):"\\lmoustache"===e||"\u23b0"===e?(i="\u23a7",c="\u23ad",h="\u23aa",u="Size4-Regular"):"\\rmoustache"!==e&&"\u23b1"!==e||(i="\u23ab",c="\u23a9",h="\u23aa",u="Size4-Regular");const d=Zt(i,u,o),g=d.height+d.depth,f=Zt(h,u,o),b=f.height+f.depth,y=Zt(c,u,o),x=y.height+y.depth;let v=0,k=1;if(null!==a){const e=Zt(a,u,o);v=e.height+e.depth,k=2}const S=g+x+v,M=S+Math.max(0,Math.ceil((t-S)/(k*b)))*k*b;let z=n.fontMetrics().axisHeight;r&&(z*=n.sizeMultiplier);const A=M/2-z,T=[];if(m.length>0){const e=M-g-x,t=Math.round(1e3*M),r=function(e,t){switch(e){case"lbrack":return"M403 1759 V84 H666 V0 H319 V1759 v"+t+" v1759 h347 v-84\nH403z M403 1759 V0 H319 V1759 v"+t+" v1759 h84z";case"rbrack":return"M347 1759 V0 H0 V84 H263 V1759 v"+t+" v1759 H0 v84 H347z\nM347 1759 V0 H263 V1759 v"+t+" v1759 h84z";case"vert":return"M145 15 v585 v"+t+" v585 c2.667,10,9.667,15,21,15\nc10,0,16.667,-5,20,-15 v-585 v"+-t+" v-585 c-2.667,-10,-9.667,-15,-21,-15\nc-10,0,-16.667,5,-20,15z M188 15 H145 v585 v"+t+" v585 h43z";case"doublevert":return"M145 15 v585 v"+t+" v585 c2.667,10,9.667,15,21,15\nc10,0,16.667,-5,20,-15 v-585 v"+-t+" v-585 c-2.667,-10,-9.667,-15,-21,-15\nc-10,0,-16.667,5,-20,15z M188 15 H145 v585 v"+t+" v585 h43z\nM367 15 v585 v"+t+" v585 c2.667,10,9.667,15,21,15\nc10,0,16.667,-5,20,-15 v-585 v"+-t+" v-585 c-2.667,-10,-9.667,-15,-21,-15\nc-10,0,-16.667,5,-20,15z M410 15 H367 v585 v"+t+" v585 h43z";case"lfloor":return"M319 602 V0 H403 V602 v"+t+" v1715 h263 v84 H319z\nMM319 602 V0 H403 V602 v"+t+" v1715 H319z";case"rfloor":return"M319 602 V0 H403 V602 v"+t+" v1799 H0 v-84 H319z\nMM319 602 V0 H403 V602 v"+t+" v1715 H319z";case"lceil":return"M403 1759 V84 H666 V0 H319 V1759 v"+t+" v602 h84z\nM403 1759 V0 H319 V1759 v"+t+" v602 h84z";case"rceil":return"M347 1759 V0 H0 V84 H263 V1759 v"+t+" v602 h84z\nM347 1759 V0 h-84 V1759 v"+t+" v602 h84z";case"lparen":return"M863,9c0,-2,-2,-5,-6,-9c0,0,-17,0,-17,0c-12.7,0,-19.3,0.3,-20,1\nc-5.3,5.3,-10.3,11,-15,17c-242.7,294.7,-395.3,682,-458,1162c-21.3,163.3,-33.3,349,\n-36,557 l0,"+(t+84)+"c0.2,6,0,26,0,60c2,159.3,10,310.7,24,454c53.3,528,210,\n949.7,470,1265c4.7,6,9.7,11.7,15,17c0.7,0.7,7,1,19,1c0,0,18,0,18,0c4,-4,6,-7,6,-9\nc0,-2.7,-3.3,-8.7,-10,-18c-135.3,-192.7,-235.5,-414.3,-300.5,-665c-65,-250.7,-102.5,\n-544.7,-112.5,-882c-2,-104,-3,-167,-3,-189\nl0,-"+(t+92)+"c0,-162.7,5.7,-314,17,-454c20.7,-272,63.7,-513,129,-723c65.3,\n-210,155.3,-396.3,270,-559c6.7,-9.3,10,-15.3,10,-18z";case"rparen":return"M76,0c-16.7,0,-25,3,-25,9c0,2,2,6.3,6,13c21.3,28.7,42.3,60.3,\n63,95c96.7,156.7,172.8,332.5,228.5,527.5c55.7,195,92.8,416.5,111.5,664.5\nc11.3,139.3,17,290.7,17,454c0,28,1.7,43,3.3,45l0,"+(t+9)+"\nc-3,4,-3.3,16.7,-3.3,38c0,162,-5.7,313.7,-17,455c-18.7,248,-55.8,469.3,-111.5,664\nc-55.7,194.7,-131.8,370.3,-228.5,527c-20.7,34.7,-41.7,66.3,-63,95c-2,3.3,-4,7,-6,11\nc0,7.3,5.7,11,17,11c0,0,11,0,11,0c9.3,0,14.3,-0.3,15,-1c5.3,-5.3,10.3,-11,15,-17\nc242.7,-294.7,395.3,-681.7,458,-1161c21.3,-164.7,33.3,-350.7,36,-558\nl0,-"+(t+144)+"c-2,-159.3,-10,-310.7,-24,-454c-53.3,-528,-210,-949.7,\n-470,-1265c-4.7,-6,-9.7,-11.7,-15,-17c-0.7,-0.7,-6.7,-1,-18,-1z";default:throw new Error("Unknown stretchy delimiter.")}}(m,Math.round(1e3*e)),o=new J(m,r),s=(p/1e3).toFixed(3)+"em",i=(t/1e3).toFixed(3)+"em",a=new K([o],{width:s,height:i,viewBox:"0 0 "+p+" "+t}),l=Ve.makeSvgSpan([],[a],n);l.height=t/1e3,l.style.width=s,l.style.height=i,T.push({type:"elem",elem:l})}else{if(T.push(er(c,u,o)),T.push(rr),null===a){const e=M-g-x+.016;T.push(tr(h,e,n))}else{const e=(M-g-x-v)/2+.016;T.push(tr(h,e,n)),T.push(rr),T.push(er(a,u,o)),T.push(rr),T.push(tr(h,e,n))}T.push(rr),T.push(er(i,u,o))}const B=n.havingBaseStyle(w.TEXT),C=Ve.makeVList({positionType:"bottom",positionData:A,children:T},B);return Kt(Ve.makeSpan(["delimsizing","mult"],[C],B),w.TEXT,n,s)},ir=.08,ar=function(e,t,r,n,o){const s=function(e,t,r){t*=1e3;let n="";switch(e){case"sqrtMain":n=function(e,t){return"M95,"+(622+e+t)+"\nc-2.7,0,-7.17,-2.7,-13.5,-8c-5.8,-5.3,-9.5,-10,-9.5,-14\nc0,-2,0.3,-3.3,1,-4c1.3,-2.7,23.83,-20.7,67.5,-54\nc44.2,-33.3,65.8,-50.3,66.5,-51c1.3,-1.3,3,-2,5,-2c4.7,0,8.7,3.3,12,10\ns173,378,173,378c0.7,0,35.3,-71,104,-213c68.7,-142,137.5,-285,206.5,-429\nc69,-144,104.5,-217.7,106.5,-221\nl"+e/2.075+" -"+e+"\nc5.3,-9.3,12,-14,20,-14\nH400000v"+(40+e)+"H845.2724\ns-225.272,467,-225.272,467s-235,486,-235,486c-2.7,4.7,-9,7,-19,7\nc-6,0,-10,-1,-12,-3s-194,-422,-194,-422s-65,47,-65,47z\nM"+(834+e)+" "+t+"h400000v"+(40+e)+"h-400000z"}(t,M);break;case"sqrtSize1":n=function(e,t){return"M263,"+(601+e+t)+"c0.7,0,18,39.7,52,119\nc34,79.3,68.167,158.7,102.5,238c34.3,79.3,51.8,119.3,52.5,120\nc340,-704.7,510.7,-1060.3,512,-1067\nl"+e/2.084+" -"+e+"\nc4.7,-7.3,11,-11,19,-11\nH40000v"+(40+e)+"H1012.3\ns-271.3,567,-271.3,567c-38.7,80.7,-84,175,-136,283c-52,108,-89.167,185.3,-111.5,232\nc-22.3,46.7,-33.8,70.3,-34.5,71c-4.7,4.7,-12.3,7,-23,7s-12,-1,-12,-1\ns-109,-253,-109,-253c-72.7,-168,-109.3,-252,-110,-252c-10.7,8,-22,16.7,-34,26\nc-22,17.3,-33.3,26,-34,26s-26,-26,-26,-26s76,-59,76,-59s76,-60,76,-60z\nM"+(1001+e)+" "+t+"h400000v"+(40+e)+"h-400000z"}(t,M);break;case"sqrtSize2":n=function(e,t){return"M983 "+(10+e+t)+"\nl"+e/3.13+" -"+e+"\nc4,-6.7,10,-10,18,-10 H400000v"+(40+e)+"\nH1013.1s-83.4,268,-264.1,840c-180.7,572,-277,876.3,-289,913c-4.7,4.7,-12.7,7,-24,7\ns-12,0,-12,0c-1.3,-3.3,-3.7,-11.7,-7,-25c-35.3,-125.3,-106.7,-373.3,-214,-744\nc-10,12,-21,25,-33,39s-32,39,-32,39c-6,-5.3,-15,-14,-27,-26s25,-30,25,-30\nc26.7,-32.7,52,-63,76,-91s52,-60,52,-60s208,722,208,722\nc56,-175.3,126.3,-397.3,211,-666c84.7,-268.7,153.8,-488.2,207.5,-658.5\nc53.7,-170.3,84.5,-266.8,92.5,-289.5z\nM"+(1001+e)+" "+t+"h400000v"+(40+e)+"h-400000z"}(t,M);break;case"sqrtSize3":n=function(e,t){return"M424,"+(2398+e+t)+"\nc-1.3,-0.7,-38.5,-172,-111.5,-514c-73,-342,-109.8,-513.3,-110.5,-514\nc0,-2,-10.7,14.3,-32,49c-4.7,7.3,-9.8,15.7,-15.5,25c-5.7,9.3,-9.8,16,-12.5,20\ns-5,7,-5,7c-4,-3.3,-8.3,-7.7,-13,-13s-13,-13,-13,-13s76,-122,76,-122s77,-121,77,-121\ns209,968,209,968c0,-2,84.7,-361.7,254,-1079c169.3,-717.3,254.7,-1077.7,256,-1081\nl"+e/4.223+" -"+e+"c4,-6.7,10,-10,18,-10 H400000\nv"+(40+e)+"H1014.6\ns-87.3,378.7,-272.6,1166c-185.3,787.3,-279.3,1182.3,-282,1185\nc-2,6,-10,9,-24,9\nc-8,0,-12,-0.7,-12,-2z M"+(1001+e)+" "+t+"\nh400000v"+(40+e)+"h-400000z"}(t,M);break;case"sqrtSize4":n=function(e,t){return"M473,"+(2713+e+t)+"\nc339.3,-1799.3,509.3,-2700,510,-2702 l"+e/5.298+" -"+e+"\nc3.3,-7.3,9.3,-11,18,-11 H400000v"+(40+e)+"H1017.7\ns-90.5,478,-276.2,1466c-185.7,988,-279.5,1483,-281.5,1485c-2,6,-10,9,-24,9\nc-8,0,-12,-0.7,-12,-2c0,-1.3,-5.3,-32,-16,-92c-50.7,-293.3,-119.7,-693.3,-207,-1200\nc0,-1.3,-5.3,8.7,-16,30c-10.7,21.3,-21.3,42.7,-32,64s-16,33,-16,33s-26,-26,-26,-26\ns76,-153,76,-153s77,-151,77,-151c0.7,0.7,35.7,202,105,604c67.3,400.7,102,602.7,104,\n606zM"+(1001+e)+" "+t+"h400000v"+(40+e)+"H1017.7z"}(t,M);break;case"sqrtTall":n=function(e,t,r){return"M702 "+(e+t)+"H400000"+(40+e)+"\nH742v"+(r-54-t-e)+"l-4 4-4 4c-.667.7 -2 1.5-4 2.5s-4.167 1.833-6.5 2.5-5.5 1-9.5 1\nh-12l-28-84c-16.667-52-96.667 -294.333-240-727l-212 -643 -85 170\nc-4-3.333-8.333-7.667-13 -13l-13-13l77-155 77-156c66 199.333 139 419.667\n219 661 l218 661zM702 "+t+"H400000v"+(40+e)+"H742z"}(t,M,r)}return n}(e,n,r),i=new J(e,s),a=new K([i],{width:"400em",height:F(t),viewBox:"0 0 400000 "+r,preserveAspectRatio:"xMinYMin slice"});return Ve.makeSvgSpan(["hide-tail"],[a],o)},lr=["(","\\lparen",")","\\rparen","[","\\lbrack","]","\\rbrack","\\{","\\lbrace","\\}","\\rbrace","\\lfloor","\\rfloor","\u230a","\u230b","\\lceil","\\rceil","\u2308","\u2309","\\surd"],hr=["\\uparrow","\\downarrow","\\updownarrow","\\Uparrow","\\Downarrow","\\Updownarrow","|","\\|","\\vert","\\Vert","\\lvert","\\rvert","\\lVert","\\rVert","\\lgroup","\\rgroup","\u27ee","\u27ef","\\lmoustache","\\rmoustache","\u23b0","\u23b1"],cr=["<",">","\\langle","\\rangle","/","\\backslash","\\lt","\\gt"],mr=[0,1.2,1.8,2.4,3],pr=[{type:"small",style:w.SCRIPTSCRIPT},{type:"small",style:w.SCRIPT},{type:"small",style:w.TEXT},{type:"large",size:1},{type:"large",size:2},{type:"large",size:3},{type:"large",size:4}],ur=[{type:"small",style:w.SCRIPTSCRIPT},{type:"small",style:w.SCRIPT},{type:"small",style:w.TEXT},{type:"stack"}],dr=[{type:"small",style:w.SCRIPTSCRIPT},{type:"small",style:w.SCRIPT},{type:"small",style:w.TEXT},{type:"large",size:1},{type:"large",size:2},{type:"large",size:3},{type:"large",size:4},{type:"stack"}],gr=function(e){if("small"===e.type)return"Main-Regular";if("large"===e.type)return"Size"+e.size+"-Regular";if("stack"===e.type)return"Size4-Regular";throw new Error("Add support for delim type '"+e.type+"' here.")},fr=function(e,t,r,n){for(let o=Math.min(2,3-n.style.size);o<r.length&&"stack"!==r[o].type;o++){const s=Zt(e,gr(r[o]),"math");let i=s.height+s.depth;if("small"===r[o].type){i*=n.havingBaseStyle(r[o].style).sizeMultiplier}if(i>t)return r[o]}return r[r.length-1]},br=function(e,t,r,n,o,s){let i;"<"===e||"\\lt"===e||"\u27e8"===e?e="\\langle":">"!==e&&"\\gt"!==e&&"\u27e9"!==e||(e="\\rangle"),i=l.contains(cr,e)?pr:l.contains(lr,e)?dr:ur;const a=fr(e,t,i,n);return"small"===a.type?function(e,t,r,n,o,s){const i=Ve.makeSymbol(e,"Main-Regular",o,n),a=Kt(i,t,n,s);return r&&Jt(a,n,t),a}(e,a.style,r,n,o,s):"large"===a.type?Qt(e,a.size,r,n,o,s):sr(e,t,r,n,o,s)};var yr={sqrtImage:function(e,t){const r=t.havingBaseSizing(),n=fr("\\surd",e*r.sizeMultiplier,dr,r);let o=r.sizeMultiplier;const s=Math.max(0,t.minRuleThickness-t.fontMetrics().sqrtRuleThickness);let i,a,l=0,h=0,c=0;return"small"===n.type?(c=1e3+1e3*s+80,e<1?o=1:e<1.4&&(o=.7),l=(1+s+ir)/o,h=(1+s)/o,i=ar("sqrtMain",l,c,s,t),i.style.minWidth="0.853em",a=.833/o):"large"===n.type?(c=1080*mr[n.size],h=(mr[n.size]+s)/o,l=(mr[n.size]+s+ir)/o,i=ar("sqrtSize"+n.size,l,c,s,t),i.style.minWidth="1.02em",a=1/o):(l=e+s+ir,h=e+s,c=Math.floor(1e3*e+s)+80,i=ar("sqrtTall",l,c,s,t),i.style.minWidth="0.742em",a=1.056),i.height=h,i.style.height=F(l),{span:i,advanceWidth:a,ruleWidth:(t.fontMetrics().sqrtRuleThickness+s)*o}},sizedDelim:function(e,t,r,o,s){if("<"===e||"\\lt"===e||"\u27e8"===e?e="\\langle":">"!==e&&"\\gt"!==e&&"\u27e9"!==e||(e="\\rangle"),l.contains(lr,e)||l.contains(cr,e))return Qt(e,t,!1,r,o,s);if(l.contains(hr,e))return sr(e,mr[t],!1,r,o,s);throw new n("Illegal delimiter: '"+e+"'")},sizeToMaxHeight:mr,customSizedDelim:br,leftRightDelim:function(e,t,r,n,o,s){const i=n.fontMetrics().axisHeight*n.sizeMultiplier,a=5/n.fontMetrics().ptPerEm,l=Math.max(t-i,r+i),h=Math.max(l/500*901,2*l-a);return br(e,h,!0,n,o,s)}};const xr={"\\bigl":{mclass:"mopen",size:1},"\\Bigl":{mclass:"mopen",size:2},"\\biggl":{mclass:"mopen",size:3},"\\Biggl":{mclass:"mopen",size:4},"\\bigr":{mclass:"mclose",size:1},"\\Bigr":{mclass:"mclose",size:2},"\\biggr":{mclass:"mclose",size:3},"\\Biggr":{mclass:"mclose",size:4},"\\bigm":{mclass:"mrel",size:1},"\\Bigm":{mclass:"mrel",size:2},"\\biggm":{mclass:"mrel",size:3},"\\Biggm":{mclass:"mrel",size:4},"\\big":{mclass:"mord",size:1},"\\Big":{mclass:"mord",size:2},"\\bigg":{mclass:"mord",size:3},"\\Bigg":{mclass:"mord",size:4}},wr=["(","\\lparen",")","\\rparen","[","\\lbrack","]","\\rbrack","\\{","\\lbrace","\\}","\\rbrace","\\lfloor","\\rfloor","\u230a","\u230b","\\lceil","\\rceil","\u2308","\u2309","<",">","\\langle","\u27e8","\\rangle","\u27e9","\\lt","\\gt","\\lvert","\\rvert","\\lVert","\\rVert","\\lgroup","\\rgroup","\u27ee","\u27ef","\\lmoustache","\\rmoustache","\u23b0","\u23b1","/","\\backslash","|","\\vert","\\|","\\Vert","\\uparrow","\\Uparrow","\\downarrow","\\Downarrow","\\updownarrow","\\Updownarrow","."];function vr(e,t){const r=Rt(e);if(r&&l.contains(wr,r.text))return r;throw new n(r?"Invalid delimiter '"+r.text+"' after '"+t.funcName+"'":"Invalid delimiter type '"+e.type+"'",e)}function kr(e){if(!e.body)throw new Error("Bug: The leftright ParseNode wasn't fully parsed.")}je({type:"delimsizing",names:["\\bigl","\\Bigl","\\biggl","\\Biggl","\\bigr","\\Bigr","\\biggr","\\Biggr","\\bigm","\\Bigm","\\biggm","\\Biggm","\\big","\\Big","\\bigg","\\Bigg"],props:{numArgs:1,argTypes:["primitive"]},handler:(e,t)=>{const r=vr(t[0],e);return{type:"delimsizing",mode:e.parser.mode,size:xr[e.funcName].size,mclass:xr[e.funcName].mclass,delim:r.text}},htmlBuilder:(e,t)=>"."===e.delim?Ve.makeSpan([e.mclass]):yr.sizedDelim(e.delim,e.size,t,e.mode,[e.mclass]),mathmlBuilder:e=>{const t=[];"."!==e.delim&&t.push(ft(e.delim,e.mode));const r=new gt.MathNode("mo",t);"mopen"===e.mclass||"mclose"===e.mclass?r.setAttribute("fence","true"):r.setAttribute("fence","false"),r.setAttribute("stretchy","true");const n=F(yr.sizeToMaxHeight[e.size]);return r.setAttribute("minsize",n),r.setAttribute("maxsize",n),r}}),je({type:"leftright-right",names:["\\right"],props:{numArgs:1,primitive:!0},handler:(e,t)=>{const r=e.parser.gullet.macros.get("\\current@color");if(r&&"string"!=typeof r)throw new n("\\current@color set to non-string in \\right");return{type:"leftright-right",mode:e.parser.mode,delim:vr(t[0],e).text,color:r}}}),je({type:"leftright",names:["\\left"],props:{numArgs:1,primitive:!0},handler:(e,t)=>{const r=vr(t[0],e),n=e.parser;++n.leftrightDepth;const o=n.parseExpression(!1);--n.leftrightDepth,n.expect("\\right",!1);const s=qt(n.parseFunction(),"leftright-right");return{type:"leftright",mode:n.mode,body:o,left:r.text,right:s.delim,rightColor:s.color}},htmlBuilder:(e,t)=>{kr(e);const r=nt(e.body,t,!0,["mopen","mclose"]);let n,o,s=0,i=0,a=!1;for(let e=0;e<r.length;e++)r[e].isMiddle?a=!0:(s=Math.max(r[e].height,s),i=Math.max(r[e].depth,i));if(s*=t.sizeMultiplier,i*=t.sizeMultiplier,n="."===e.left?lt(t,["mopen"]):yr.leftRightDelim(e.left,s,i,t,e.mode,["mopen"]),r.unshift(n),a)for(let t=1;t<r.length;t++){const n=r[t].isMiddle;n&&(r[t]=yr.leftRightDelim(n.delim,s,i,n.options,e.mode,[]))}if("."===e.right)o=lt(t,["mclose"]);else{const r=e.rightColor?t.withColor(e.rightColor):t;o=yr.leftRightDelim(e.right,s,i,r,e.mode,["mclose"])}return r.push(o),Ve.makeSpan(["minner"],r,t)},mathmlBuilder:(e,t)=>{kr(e);const r=xt(e.body,t);if("."!==e.left){const t=new gt.MathNode("mo",[ft(e.left,e.mode)]);t.setAttribute("fence","true"),r.unshift(t)}if("."!==e.right){const t=new gt.MathNode("mo",[ft(e.right,e.mode)]);t.setAttribute("fence","true"),e.rightColor&&t.setAttribute("mathcolor",e.rightColor),r.push(t)}return bt(r)}}),je({type:"middle",names:["\\middle"],props:{numArgs:1,primitive:!0},handler:(e,t)=>{const r=vr(t[0],e);if(!e.parser.leftrightDepth)throw new n("\\middle without preceding \\left",r);return{type:"middle",mode:e.parser.mode,delim:r.text}},htmlBuilder:(e,t)=>{let r;if("."===e.delim)r=lt(t,[]);else{r=yr.sizedDelim(e.delim,1,t,e.mode,[]);const n={delim:e.delim,options:t};r.isMiddle=n}return r},mathmlBuilder:(e,t)=>{const r="\\vert"===e.delim||"|"===e.delim?ft("|","text"):ft(e.delim,e.mode),n=new gt.MathNode("mo",[r]);return n.setAttribute("fence","true"),n.setAttribute("lspace","0.05em"),n.setAttribute("rspace","0.05em"),n}});const Sr=(e,t)=>{const r=Ve.wrapFragment(ht(e.body,t),t),n=e.label.slice(1);let o,s=t.sizeMultiplier,i=0;const a=l.isCharacterBox(e.body);if("sout"===n)o=Ve.makeSpan(["stretchy","sout"]),o.height=t.fontMetrics().defaultRuleThickness/s,i=-.5*t.fontMetrics().xHeight;else if("phase"===n){const e=P({number:.6,unit:"pt"},t),n=P({number:.35,unit:"ex"},t);s/=t.havingBaseSizing().sizeMultiplier;const a=r.height+r.depth+e+n;r.style.paddingLeft=F(a/2+e);const l=Math.floor(1e3*a*s),c="M400000 "+(h=l)+" H0 L"+h/2+" 0 l65 45 L145 "+(h-80)+" H400000z",m=new K([new J("phase",c)],{width:"400em",height:F(l/1e3),viewBox:"0 0 400000 "+l,preserveAspectRatio:"xMinYMin slice"});o=Ve.makeSvgSpan(["hide-tail"],[m],t),o.style.height=F(a),i=r.depth+e+n}else{/cancel/.test(n)?a||r.classes.push("cancel-pad"):"angl"===n?r.classes.push("anglpad"):r.classes.push("boxpad");let s=0,l=0,h=0;/box/.test(n)?(h=Math.max(t.fontMetrics().fboxrule,t.minRuleThickness),s=t.fontMetrics().fboxsep+("colorbox"===n?0:h),l=s):"angl"===n?(h=Math.max(t.fontMetrics().defaultRuleThickness,t.minRuleThickness),s=4*h,l=Math.max(0,.25-r.depth)):(s=a?.2:0,l=s),o=Bt(r,n,s,l,t),/fbox|boxed|fcolorbox/.test(n)?(o.style.borderStyle="solid",o.style.borderWidth=F(h)):"angl"===n&&.049!==h&&(o.style.borderTopWidth=F(h),o.style.borderRightWidth=F(h)),i=r.depth+l,e.backgroundColor&&(o.style.backgroundColor=e.backgroundColor,e.borderColor&&(o.style.borderColor=e.borderColor))}var h;let c;if(e.backgroundColor)c=Ve.makeVList({positionType:"individualShift",children:[{type:"elem",elem:o,shift:i},{type:"elem",elem:r,shift:0}]},t);else{const e=/cancel|phase/.test(n)?["svg-align"]:[];c=Ve.makeVList({positionType:"individualShift",children:[{type:"elem",elem:r,shift:0},{type:"elem",elem:o,shift:i,wrapperClasses:e}]},t)}return/cancel/.test(n)&&(c.height=r.height,c.depth=r.depth),/cancel/.test(n)&&!a?Ve.makeSpan(["mord","cancel-lap"],[c],t):Ve.makeSpan(["mord"],[c],t)},Mr=(e,t)=>{let r=0;const n=new gt.MathNode(e.label.indexOf("colorbox")>-1?"mpadded":"menclose",[vt(e.body,t)]);switch(e.label){case"\\cancel":n.setAttribute("notation","updiagonalstrike");break;case"\\bcancel":n.setAttribute("notation","downdiagonalstrike");break;case"\\phase":n.setAttribute("notation","phasorangle");break;case"\\sout":n.setAttribute("notation","horizontalstrike");break;case"\\fbox":n.setAttribute("notation","box");break;case"\\angl":n.setAttribute("notation","actuarial");break;case"\\fcolorbox":case"\\colorbox":if(r=t.fontMetrics().fboxsep*t.fontMetrics().ptPerEm,n.setAttribute("width","+"+2*r+"pt"),n.setAttribute("height","+"+2*r+"pt"),n.setAttribute("lspace",r+"pt"),n.setAttribute("voffset",r+"pt"),"\\fcolorbox"===e.label){const r=Math.max(t.fontMetrics().fboxrule,t.minRuleThickness);n.setAttribute("style","border: "+r+"em solid "+String(e.borderColor))}break;case"\\xcancel":n.setAttribute("notation","updiagonalstrike downdiagonalstrike")}return e.backgroundColor&&n.setAttribute("mathbackground",e.backgroundColor),n};je({type:"enclose",names:["\\colorbox"],props:{numArgs:2,allowedInText:!0,argTypes:["color","text"]},handler(e,t,r){let{parser:n,funcName:o}=e;const s=qt(t[0],"color-token").color,i=t[1];return{type:"enclose",mode:n.mode,label:o,backgroundColor:s,body:i}},htmlBuilder:Sr,mathmlBuilder:Mr}),je({type:"enclose",names:["\\fcolorbox"],props:{numArgs:3,allowedInText:!0,argTypes:["color","color","text"]},handler(e,t,r){let{parser:n,funcName:o}=e;const s=qt(t[0],"color-token").color,i=qt(t[1],"color-token").color,a=t[2];return{type:"enclose",mode:n.mode,label:o,backgroundColor:i,borderColor:s,body:a}},htmlBuilder:Sr,mathmlBuilder:Mr}),je({type:"enclose",names:["\\fbox"],props:{numArgs:1,argTypes:["hbox"],allowedInText:!0},handler(e,t){let{parser:r}=e;return{type:"enclose",mode:r.mode,label:"\\fbox",body:t[0]}}}),je({type:"enclose",names:["\\cancel","\\bcancel","\\xcancel","\\sout","\\phase"],props:{numArgs:1},handler(e,t){let{parser:r,funcName:n}=e;const o=t[0];return{type:"enclose",mode:r.mode,label:n,body:o}},htmlBuilder:Sr,mathmlBuilder:Mr}),je({type:"enclose",names:["\\angl"],props:{numArgs:1,argTypes:["hbox"],allowedInText:!1},handler(e,t){let{parser:r}=e;return{type:"enclose",mode:r.mode,label:"\\angl",body:t[0]}}});const zr={};function Ar(e){let{type:t,names:r,props:n,handler:o,htmlBuilder:s,mathmlBuilder:i}=e;const a={type:t,numArgs:n.numArgs||0,allowedInText:!1,numOptionalArgs:0,handler:o};for(let e=0;e<r.length;++e)zr[r[e]]=a;s&&(We[t]=s),i&&(_e[t]=i)}const Tr={};function Br(e,t){Tr[e]=t}class Cr{constructor(e,t,r){this.lexer=void 0,this.start=void 0,this.end=void 0,this.lexer=e,this.start=t,this.end=r}static range(e,t){return t?e&&e.loc&&t.loc&&e.loc.lexer===t.loc.lexer?new Cr(e.loc.lexer,e.loc.start,t.loc.end):null:e&&e.loc}}class Nr{constructor(e,t){this.text=void 0,this.loc=void 0,this.noexpand=void 0,this.treatAsRelax=void 0,this.text=e,this.loc=t}range(e,t){return new Nr(t,Cr.range(this,e))}}function qr(e){const t=[];e.consumeSpaces();let r=e.fetch().text;for("\\relax"===r&&(e.consume(),e.consumeSpaces(),r=e.fetch().text);"\\hline"===r||"\\hdashline"===r;)e.consume(),t.push("\\hdashline"===r),e.consumeSpaces(),r=e.fetch().text;return t}const Ir=e=>{if(!e.parser.settings.displayMode)throw new n("{"+e.envName+"} can be used only in display mode.")};function Rr(e){if(-1===e.indexOf("ed"))return-1===e.indexOf("*")}function Hr(e,t,r){let{hskipBeforeAndAfter:o,addJot:s,cols:i,arraystretch:a,colSeparationType:l,autoTag:h,singleRow:c,emptySingleRow:m,maxNumCols:p,leqno:u}=t;if(e.gullet.beginGroup(),c||e.gullet.macros.set("\\cr","\\\\\\relax"),!a){const t=e.gullet.expandMacroAsText("\\arraystretch");if(null==t)a=1;else if(a=parseFloat(t),!a||a<0)throw new n("Invalid \\arraystretch: "+t)}e.gullet.beginGroup();let d=[];const g=[d],f=[],b=[],y=null!=h?[]:void 0;function x(){h&&e.gullet.macros.set("\\@eqnsw","1",!0)}function w(){y&&(e.gullet.macros.get("\\df@tag")?(y.push(e.subparse([new Nr("\\df@tag")])),e.gullet.macros.set("\\df@tag",void 0,!0)):y.push(Boolean(h)&&"1"===e.gullet.macros.get("\\@eqnsw")))}for(x(),b.push(qr(e));;){let t=e.parseExpression(!1,c?"\\end":"\\\\");e.gullet.endGroup(),e.gullet.beginGroup(),t={type:"ordgroup",mode:e.mode,body:t},r&&(t={type:"styling",mode:e.mode,style:r,body:[t]}),d.push(t);const o=e.fetch().text;if("&"===o){if(p&&d.length===p){if(c||l)throw new n("Too many tab characters: &",e.nextToken);e.settings.reportNonstrict("textEnv","Too few columns specified in the {array} column argument.")}e.consume()}else{if("\\end"===o){w(),1===d.length&&"styling"===t.type&&0===t.body[0].body.length&&(g.length>1||!m)&&g.pop(),b.length<g.length+1&&b.push([]);break}if("\\\\"!==o)throw new n("Expected & or \\\\ or \\cr or \\end",e.nextToken);{let t;e.consume()," "!==e.gullet.future().text&&(t=e.parseSizeGroup(!0)),f.push(t?t.value:null),w(),b.push(qr(e)),d=[],g.push(d),x()}}}return e.gullet.endGroup(),e.gullet.endGroup(),{type:"array",mode:e.mode,addJot:s,arraystretch:a,body:g,cols:i,rowGaps:f,hskipBeforeAndAfter:o,hLinesBeforeRow:b,colSeparationType:l,tags:y,leqno:u}}function Or(e){return"d"===e.slice(0,1)?"display":"text"}const Er=function(e,t){let r,o;const s=e.body.length,i=e.hLinesBeforeRow;let a=0,h=new Array(s);const c=[],m=Math.max(t.fontMetrics().arrayRuleWidth,t.minRuleThickness),p=1/t.fontMetrics().ptPerEm;let u=5*p;if(e.colSeparationType&&"small"===e.colSeparationType){u=t.havingStyle(w.SCRIPT).sizeMultiplier/t.sizeMultiplier*.2778}const d="CD"===e.colSeparationType?P({number:3,unit:"ex"},t):12*p,g=3*p,f=e.arraystretch*d,b=.7*f,y=.3*f;let x=0;function v(e){for(let t=0;t<e.length;++t)t>0&&(x+=.25),c.push({pos:x,isDashed:e[t]})}for(v(i[0]),r=0;r<e.body.length;++r){const n=e.body[r];let s=b,l=y;a<n.length&&(a=n.length);const c=new Array(n.length);for(o=0;o<n.length;++o){const e=ht(n[o],t);l<e.depth&&(l=e.depth),s<e.height&&(s=e.height),c[o]=e}const m=e.rowGaps[r];let p=0;m&&(p=P(m,t),p>0&&(p+=y,l<p&&(l=p),p=0)),e.addJot&&(l+=g),c.height=s,c.depth=l,x+=s,c.pos=x,x+=l+p,h[r]=c,v(i[r+1])}const k=x/2+t.fontMetrics().axisHeight,S=e.cols||[],M=[];let z,A;const T=[];if(e.tags&&e.tags.some((e=>e)))for(r=0;r<s;++r){const n=h[r],o=n.pos-k,s=e.tags[r];let i;i=!0===s?Ve.makeSpan(["eqn-num"],[],t):!1===s?Ve.makeSpan([],[],t):Ve.makeSpan([],nt(s,t,!0),t),i.depth=n.depth,i.height=n.height,T.push({type:"elem",elem:i,shift:o})}for(o=0,A=0;o<a||A<S.length;++o,++A){let i,c=S[A]||{},p=!0;for(;"separator"===c.type;){if(p||(z=Ve.makeSpan(["arraycolsep"],[]),z.style.width=F(t.fontMetrics().doubleRuleSep),M.push(z)),"|"!==c.separator&&":"!==c.separator)throw new n("Invalid separator type: "+c.separator);{const e="|"===c.separator?"solid":"dashed",r=Ve.makeSpan(["vertical-separator"],[],t);r.style.height=F(x),r.style.borderRightWidth=F(m),r.style.borderRightStyle=e,r.style.margin="0 "+F(-m/2);const n=x-k;n&&(r.style.verticalAlign=F(-n)),M.push(r)}A++,c=S[A]||{},p=!1}if(o>=a)continue;(o>0||e.hskipBeforeAndAfter)&&(i=l.deflt(c.pregap,u),0!==i&&(z=Ve.makeSpan(["arraycolsep"],[]),z.style.width=F(i),M.push(z)));let d=[];for(r=0;r<s;++r){const e=h[r],t=e[o];if(!t)continue;const n=e.pos-k;t.depth=e.depth,t.height=e.height,d.push({type:"elem",elem:t,shift:n})}d=Ve.makeVList({positionType:"individualShift",children:d},t),d=Ve.makeSpan(["col-align-"+(c.align||"c")],[d]),M.push(d),(o<a-1||e.hskipBeforeAndAfter)&&(i=l.deflt(c.postgap,u),0!==i&&(z=Ve.makeSpan(["arraycolsep"],[]),z.style.width=F(i),M.push(z)))}if(h=Ve.makeSpan(["mtable"],M),c.length>0){const e=Ve.makeLineSpan("hline",t,m),r=Ve.makeLineSpan("hdashline",t,m),n=[{type:"elem",elem:h,shift:0}];for(;c.length>0;){const t=c.pop(),o=t.pos-k;t.isDashed?n.push({type:"elem",elem:r,shift:o}):n.push({type:"elem",elem:e,shift:o})}h=Ve.makeVList({positionType:"individualShift",children:n},t)}if(0===T.length)return Ve.makeSpan(["mord"],[h],t);{let e=Ve.makeVList({positionType:"individualShift",children:T},t);return e=Ve.makeSpan(["tag"],[e],t),Ve.makeFragment([h,e])}},Lr={c:"center ",l:"left ",r:"right "},Dr=function(e,t){const r=[],n=new gt.MathNode("mtd",[],["mtr-glue"]),o=new gt.MathNode("mtd",[],["mml-eqn-num"]);for(let s=0;s<e.body.length;s++){const i=e.body[s],a=[];for(let e=0;e<i.length;e++)a.push(new gt.MathNode("mtd",[vt(i[e],t)]));e.tags&&e.tags[s]&&(a.unshift(n),a.push(n),e.leqno?a.unshift(o):a.push(o)),r.push(new gt.MathNode("mtr",a))}let s=new gt.MathNode("mtable",r);const i=.5===e.arraystretch?.1:.16+e.arraystretch-1+(e.addJot?.09:0);s.setAttribute("rowspacing",F(i));let a="",l="";if(e.cols&&e.cols.length>0){const t=e.cols;let r="",n=!1,o=0,i=t.length;"separator"===t[0].type&&(a+="top ",o=1),"separator"===t[t.length-1].type&&(a+="bottom ",i-=1);for(let e=o;e<i;e++)"align"===t[e].type?(l+=Lr[t[e].align],n&&(r+="none "),n=!0):"separator"===t[e].type&&n&&(r+="|"===t[e].separator?"solid ":"dashed ",n=!1);s.setAttribute("columnalign",l.trim()),/[sd]/.test(r)&&s.setAttribute("columnlines",r.trim())}if("align"===e.colSeparationType){const t=e.cols||[];let r="";for(let e=1;e<t.length;e++)r+=e%2?"0em ":"1em ";s.setAttribute("columnspacing",r.trim())}else"alignat"===e.colSeparationType||"gather"===e.colSeparationType?s.setAttribute("columnspacing","0em"):"small"===e.colSeparationType?s.setAttribute("columnspacing","0.2778em"):"CD"===e.colSeparationType?s.setAttribute("columnspacing","0.5em"):s.setAttribute("columnspacing","1em");let h="";const c=e.hLinesBeforeRow;a+=c[0].length>0?"left ":"",a+=c[c.length-1].length>0?"right ":"";for(let e=1;e<c.length-1;e++)h+=0===c[e].length?"none ":c[e][0]?"dashed ":"solid ";return/[sd]/.test(h)&&s.setAttribute("rowlines",h.trim()),""!==a&&(s=new gt.MathNode("menclose",[s]),s.setAttribute("notation",a.trim())),e.arraystretch&&e.arraystretch<1&&(s=new gt.MathNode("mstyle",[s]),s.setAttribute("scriptlevel","1")),s},Vr=function(e,t){-1===e.envName.indexOf("ed")&&Ir(e);const r=[],o=e.envName.indexOf("at")>-1?"alignat":"align",s="split"===e.envName,i=Hr(e.parser,{cols:r,addJot:!0,autoTag:s?void 0:Rr(e.envName),emptySingleRow:!0,colSeparationType:o,maxNumCols:s?2:void 0,leqno:e.parser.settings.leqno},"display");let a,l=0;const h={type:"ordgroup",mode:e.mode,body:[]};if(t[0]&&"ordgroup"===t[0].type){let e="";for(let r=0;r<t[0].body.length;r++){e+=qt(t[0].body[r],"textord").text}a=Number(e),l=2*a}const c=!l;i.body.forEach((function(e){for(let t=1;t<e.length;t+=2){const r=qt(e[t],"styling");qt(r.body[0],"ordgroup").body.unshift(h)}if(c)l<e.length&&(l=e.length);else{const t=e.length/2;if(a<t)throw new n("Too many math in a row: expected "+a+", but got "+t,e[0])}}));for(let e=0;e<l;++e){let t="r",n=0;e%2==1?t="l":e>0&&c&&(n=1),r[e]={type:"align",align:t,pregap:n,postgap:0}}return i.colSeparationType=c?"align":"alignat",i};Ar({type:"array",names:["array","darray"],props:{numArgs:1},handler(e,t){const r=(Rt(t[0])?[t[0]]:qt(t[0],"ordgroup").body).map((function(e){const t=It(e).text;if(-1!=="lcr".indexOf(t))return{type:"align",align:t};if("|"===t)return{type:"separator",separator:"|"};if(":"===t)return{type:"separator",separator:":"};throw new n("Unknown column alignment: "+t,e)})),o={cols:r,hskipBeforeAndAfter:!0,maxNumCols:r.length};return Hr(e.parser,o,Or(e.envName))},htmlBuilder:Er,mathmlBuilder:Dr}),Ar({type:"array",names:["matrix","pmatrix","bmatrix","Bmatrix","vmatrix","Vmatrix","matrix*","pmatrix*","bmatrix*","Bmatrix*","vmatrix*","Vmatrix*"],props:{numArgs:0},handler(e){const t={matrix:null,pmatrix:["(",")"],bmatrix:["[","]"],Bmatrix:["\\{","\\}"],vmatrix:["|","|"],Vmatrix:["\\Vert","\\Vert"]}[e.envName.replace("*","")];let r="c";const o={hskipBeforeAndAfter:!1,cols:[{type:"align",align:r}]};if("*"===e.envName.charAt(e.envName.length-1)){const t=e.parser;if(t.consumeSpaces(),"["===t.fetch().text){if(t.consume(),t.consumeSpaces(),r=t.fetch().text,-1==="lcr".indexOf(r))throw new n("Expected l or c or r",t.nextToken);t.consume(),t.consumeSpaces(),t.expect("]"),t.consume(),o.cols=[{type:"align",align:r}]}}const s=Hr(e.parser,o,Or(e.envName)),i=Math.max(0,...s.body.map((e=>e.length)));return s.cols=new Array(i).fill({type:"align",align:r}),t?{type:"leftright",mode:e.mode,body:[s],left:t[0],right:t[1],rightColor:void 0}:s},htmlBuilder:Er,mathmlBuilder:Dr}),Ar({type:"array",names:["smallmatrix"],props:{numArgs:0},handler(e){const t=Hr(e.parser,{arraystretch:.5},"script");return t.colSeparationType="small",t},htmlBuilder:Er,mathmlBuilder:Dr}),Ar({type:"array",names:["subarray"],props:{numArgs:1},handler(e,t){const r=(Rt(t[0])?[t[0]]:qt(t[0],"ordgroup").body).map((function(e){const t=It(e).text;if(-1!=="lc".indexOf(t))return{type:"align",align:t};throw new n("Unknown column alignment: "+t,e)}));if(r.length>1)throw new n("{subarray} can contain only one column");let o={cols:r,hskipBeforeAndAfter:!1,arraystretch:.5};if(o=Hr(e.parser,o,"script"),o.body.length>0&&o.body[0].length>1)throw new n("{subarray} can contain only one column");return o},htmlBuilder:Er,mathmlBuilder:Dr}),Ar({type:"array",names:["cases","dcases","rcases","drcases"],props:{numArgs:0},handler(e){const t=Hr(e.parser,{arraystretch:1.2,cols:[{type:"align",align:"l",pregap:0,postgap:1},{type:"align",align:"l",pregap:0,postgap:0}]},Or(e.envName));return{type:"leftright",mode:e.mode,body:[t],left:e.envName.indexOf("r")>-1?".":"\\{",right:e.envName.indexOf("r")>-1?"\\}":".",rightColor:void 0}},htmlBuilder:Er,mathmlBuilder:Dr}),Ar({type:"array",names:["align","align*","aligned","split"],props:{numArgs:0},handler:Vr,htmlBuilder:Er,mathmlBuilder:Dr}),Ar({type:"array",names:["gathered","gather","gather*"],props:{numArgs:0},handler(e){l.contains(["gather","gather*"],e.envName)&&Ir(e);const t={cols:[{type:"align",align:"c"}],addJot:!0,colSeparationType:"gather",autoTag:Rr(e.envName),emptySingleRow:!0,leqno:e.parser.settings.leqno};return Hr(e.parser,t,"display")},htmlBuilder:Er,mathmlBuilder:Dr}),Ar({type:"array",names:["alignat","alignat*","alignedat"],props:{numArgs:1},handler:Vr,htmlBuilder:Er,mathmlBuilder:Dr}),Ar({type:"array",names:["equation","equation*"],props:{numArgs:0},handler(e){Ir(e);const t={autoTag:Rr(e.envName),emptySingleRow:!0,singleRow:!0,maxNumCols:1,leqno:e.parser.settings.leqno};return Hr(e.parser,t,"display")},htmlBuilder:Er,mathmlBuilder:Dr}),Ar({type:"array",names:["CD"],props:{numArgs:0},handler(e){return Ir(e),function(e){const t=[];for(e.gullet.beginGroup(),e.gullet.macros.set("\\cr","\\\\\\relax"),e.gullet.beginGroup();;){t.push(e.parseExpression(!1,"\\\\")),e.gullet.endGroup(),e.gullet.beginGroup();const r=e.fetch().text;if("&"!==r&&"\\\\"!==r){if("\\end"===r){0===t[t.length-1].length&&t.pop();break}throw new n("Expected \\\\ or \\cr or \\end",e.nextToken)}e.consume()}let r=[];const o=[r];for(let a=0;a<t.length;a++){const l=t[a];let h={type:"styling",body:[],mode:"math",style:"display"};for(let t=0;t<l.length;t++)if(Ut(l[t])){r.push(h),t+=1;const o=It(l[t]).text,a=new Array(2);if(a[0]={type:"ordgroup",mode:"math",body:[]},a[1]={type:"ordgroup",mode:"math",body:[]},"=|.".indexOf(o)>-1);else{if(!("<>AV".indexOf(o)>-1))throw new n('Expected one of "<>AV=|." after @',l[t]);for(let e=0;e<2;e++){let r=!0;for(let h=t+1;h<l.length;h++){if(i=o,("mathord"===(s=l[h]).type||"atom"===s.type)&&s.text===i){r=!1,t=h;break}if(Ut(l[h]))throw new n("Missing a "+o+" character to complete a CD arrow.",l[h]);a[e].body.push(l[h])}if(r)throw new n("Missing a "+o+" character to complete a CD arrow.",l[t])}}const c={type:"styling",body:[Yt(o,a,e)],mode:"math",style:"display"};r.push(c),h={type:"styling",body:[],mode:"math",style:"display"}}else h.body.push(l[t]);a%2==0?r.push(h):r.shift(),r=[],o.push(r)}var s,i;return e.gullet.endGroup(),e.gullet.endGroup(),{type:"array",mode:"math",body:o,arraystretch:1,addJot:!0,rowGaps:[null],cols:new Array(o[0].length).fill({type:"align",align:"c",pregap:.25,postgap:.25}),colSeparationType:"CD",hLinesBeforeRow:new Array(o.length+1).fill([])}}(e.parser)},htmlBuilder:Er,mathmlBuilder:Dr}),Br("\\nonumber","\\gdef\\@eqnsw{0}"),Br("\\notag","\\nonumber"),je({type:"text",names:["\\hline","\\hdashline"],props:{numArgs:0,allowedInText:!0,allowedInMath:!0},handler(e,t){throw new n(e.funcName+" valid only within array environment")}});var Pr=zr;je({type:"environment",names:["\\begin","\\end"],props:{numArgs:1,argTypes:["text"]},handler(e,t){let{parser:r,funcName:o}=e;const s=t[0];if("ordgroup"!==s.type)throw new n("Invalid environment name",s);let i="";for(let e=0;e<s.body.length;++e)i+=qt(s.body[e],"textord").text;if("\\begin"===o){if(!Pr.hasOwnProperty(i))throw new n("No such environment: "+i,s);const e=Pr[i],{args:t,optArgs:o}=r.parseArguments("\\begin{"+i+"}",e),a={mode:r.mode,envName:i,parser:r},l=e.handler(a,t,o);r.expect("\\end",!1);const h=r.nextToken,c=qt(r.parseFunction(),"environment");if(c.name!==i)throw new n("Mismatch: \\begin{"+i+"} matched by \\end{"+c.name+"}",h);return l}return{type:"environment",mode:r.mode,name:i,nameGroup:s}}});const Fr=(e,t)=>{const r=e.font,n=t.withFont(r);return ht(e.body,n)},Gr=(e,t)=>{const r=e.font,n=t.withFont(r);return vt(e.body,n)},Ur={"\\Bbb":"\\mathbb","\\bold":"\\mathbf","\\frak":"\\mathfrak","\\bm":"\\boldsymbol"};je({type:"font",names:["\\mathrm","\\mathit","\\mathbf","\\mathnormal","\\mathbb","\\mathcal","\\mathfrak","\\mathscr","\\mathsf","\\mathtt","\\Bbb","\\bold","\\frak"],props:{numArgs:1,allowedInArgument:!0},handler:(e,t)=>{let{parser:r,funcName:n}=e;const o=Ze(t[0]);let s=n;return s in Ur&&(s=Ur[s]),{type:"font",mode:r.mode,font:s.slice(1),body:o}},htmlBuilder:Fr,mathmlBuilder:Gr}),je({type:"mclass",names:["\\boldsymbol","\\bm"],props:{numArgs:1},handler:(e,t)=>{let{parser:r}=e;const n=t[0],o=l.isCharacterBox(n);return{type:"mclass",mode:r.mode,mclass:Ft(n),body:[{type:"font",mode:r.mode,font:"boldsymbol",body:n}],isCharacterBox:o}}}),je({type:"font",names:["\\rm","\\sf","\\tt","\\bf","\\it","\\cal"],props:{numArgs:0,allowedInText:!0},handler:(e,t)=>{let{parser:r,funcName:n,breakOnTokenText:o}=e;const{mode:s}=r,i=r.parseExpression(!0,o);return{type:"font",mode:s,font:"math"+n.slice(1),body:{type:"ordgroup",mode:r.mode,body:i}}},htmlBuilder:Fr,mathmlBuilder:Gr});const Yr=(e,t)=>{let r=t;return"display"===e?r=r.id>=w.SCRIPT.id?r.text():w.DISPLAY:"text"===e&&r.size===w.DISPLAY.size?r=w.TEXT:"script"===e?r=w.SCRIPT:"scriptscript"===e&&(r=w.SCRIPTSCRIPT),r},Xr=(e,t)=>{const r=Yr(e.size,t.style),n=r.fracNum(),o=r.fracDen();let s;s=t.havingStyle(n);const i=ht(e.numer,s,t);if(e.continued){const e=8.5/t.fontMetrics().ptPerEm,r=3.5/t.fontMetrics().ptPerEm;i.height=i.height<e?e:i.height,i.depth=i.depth<r?r:i.depth}s=t.havingStyle(o);const a=ht(e.denom,s,t);let l,h,c,m,p,u,d,g,f,b;if(e.hasBarLine?(e.barSize?(h=P(e.barSize,t),l=Ve.makeLineSpan("frac-line",t,h)):l=Ve.makeLineSpan("frac-line",t),h=l.height,c=l.height):(l=null,h=0,c=t.fontMetrics().defaultRuleThickness),r.size===w.DISPLAY.size||"display"===e.size?(m=t.fontMetrics().num1,p=h>0?3*c:7*c,u=t.fontMetrics().denom1):(h>0?(m=t.fontMetrics().num2,p=c):(m=t.fontMetrics().num3,p=3*c),u=t.fontMetrics().denom2),l){const e=t.fontMetrics().axisHeight;m-i.depth-(e+.5*h)<p&&(m+=p-(m-i.depth-(e+.5*h))),e-.5*h-(a.height-u)<p&&(u+=p-(e-.5*h-(a.height-u)));const r=-(e-.5*h);d=Ve.makeVList({positionType:"individualShift",children:[{type:"elem",elem:a,shift:u},{type:"elem",elem:l,shift:r},{type:"elem",elem:i,shift:-m}]},t)}else{const e=m-i.depth-(a.height-u);e<p&&(m+=.5*(p-e),u+=.5*(p-e)),d=Ve.makeVList({positionType:"individualShift",children:[{type:"elem",elem:a,shift:u},{type:"elem",elem:i,shift:-m}]},t)}return s=t.havingStyle(r),d.height*=s.sizeMultiplier/t.sizeMultiplier,d.depth*=s.sizeMultiplier/t.sizeMultiplier,g=r.size===w.DISPLAY.size?t.fontMetrics().delim1:r.size===w.SCRIPTSCRIPT.size?t.havingStyle(w.SCRIPT).fontMetrics().delim2:t.fontMetrics().delim2,f=null==e.leftDelim?lt(t,["mopen"]):yr.customSizedDelim(e.leftDelim,g,!0,t.havingStyle(r),e.mode,["mopen"]),b=e.continued?Ve.makeSpan([]):null==e.rightDelim?lt(t,["mclose"]):yr.customSizedDelim(e.rightDelim,g,!0,t.havingStyle(r),e.mode,["mclose"]),Ve.makeSpan(["mord"].concat(s.sizingClasses(t)),[f,Ve.makeSpan(["mfrac"],[d]),b],t)},Wr=(e,t)=>{let r=new gt.MathNode("mfrac",[vt(e.numer,t),vt(e.denom,t)]);if(e.hasBarLine){if(e.barSize){const n=P(e.barSize,t);r.setAttribute("linethickness",F(n))}}else r.setAttribute("linethickness","0px");const n=Yr(e.size,t.style);if(n.size!==t.style.size){r=new gt.MathNode("mstyle",[r]);const e=n.size===w.DISPLAY.size?"true":"false";r.setAttribute("displaystyle",e),r.setAttribute("scriptlevel","0")}if(null!=e.leftDelim||null!=e.rightDelim){const t=[];if(null!=e.leftDelim){const r=new gt.MathNode("mo",[new gt.TextNode(e.leftDelim.replace("\\",""))]);r.setAttribute("fence","true"),t.push(r)}if(t.push(r),null!=e.rightDelim){const r=new gt.MathNode("mo",[new gt.TextNode(e.rightDelim.replace("\\",""))]);r.setAttribute("fence","true"),t.push(r)}return bt(t)}return r};je({type:"genfrac",names:["\\dfrac","\\frac","\\tfrac","\\dbinom","\\binom","\\tbinom","\\\\atopfrac","\\\\bracefrac","\\\\brackfrac"],props:{numArgs:2,allowedInArgument:!0},handler:(e,t)=>{let{parser:r,funcName:n}=e;const o=t[0],s=t[1];let i,a=null,l=null,h="auto";switch(n){case"\\dfrac":case"\\frac":case"\\tfrac":i=!0;break;case"\\\\atopfrac":i=!1;break;case"\\dbinom":case"\\binom":case"\\tbinom":i=!1,a="(",l=")";break;case"\\\\bracefrac":i=!1,a="\\{",l="\\}";break;case"\\\\brackfrac":i=!1,a="[",l="]";break;default:throw new Error("Unrecognized genfrac command")}switch(n){case"\\dfrac":case"\\dbinom":h="display";break;case"\\tfrac":case"\\tbinom":h="text"}return{type:"genfrac",mode:r.mode,continued:!1,numer:o,denom:s,hasBarLine:i,leftDelim:a,rightDelim:l,size:h,barSize:null}},htmlBuilder:Xr,mathmlBuilder:Wr}),je({type:"genfrac",names:["\\cfrac"],props:{numArgs:2},handler:(e,t)=>{let{parser:r,funcName:n}=e;const o=t[0],s=t[1];return{type:"genfrac",mode:r.mode,continued:!0,numer:o,denom:s,hasBarLine:!0,leftDelim:null,rightDelim:null,size:"display",barSize:null}}}),je({type:"infix",names:["\\over","\\choose","\\atop","\\brace","\\brack"],props:{numArgs:0,infix:!0},handler(e){let t,{parser:r,funcName:n,token:o}=e;switch(n){case"\\over":t="\\frac";break;case"\\choose":t="\\binom";break;case"\\atop":t="\\\\atopfrac";break;case"\\brace":t="\\\\bracefrac";break;case"\\brack":t="\\\\brackfrac";break;default:throw new Error("Unrecognized infix genfrac command")}return{type:"infix",mode:r.mode,replaceWith:t,token:o}}});const _r=["display","text","script","scriptscript"],jr=function(e){let t=null;return e.length>0&&(t=e,t="."===t?null:t),t};je({type:"genfrac",names:["\\genfrac"],props:{numArgs:6,allowedInArgument:!0,argTypes:["math","math","size","text","math","math"]},handler(e,t){let{parser:r}=e;const n=t[4],o=t[5],s=Ze(t[0]),i="atom"===s.type&&"open"===s.family?jr(s.text):null,a=Ze(t[1]),l="atom"===a.type&&"close"===a.family?jr(a.text):null,h=qt(t[2],"size");let c,m=null;h.isBlank?c=!0:(m=h.value,c=m.number>0);let p="auto",u=t[3];if("ordgroup"===u.type){if(u.body.length>0){const e=qt(u.body[0],"textord");p=_r[Number(e.text)]}}else u=qt(u,"textord"),p=_r[Number(u.text)];return{type:"genfrac",mode:r.mode,numer:n,denom:o,continued:!1,hasBarLine:c,barSize:m,leftDelim:i,rightDelim:l,size:p}},htmlBuilder:Xr,mathmlBuilder:Wr}),je({type:"infix",names:["\\above"],props:{numArgs:1,argTypes:["size"],infix:!0},handler(e,t){let{parser:r,funcName:n,token:o}=e;return{type:"infix",mode:r.mode,replaceWith:"\\\\abovefrac",size:qt(t[0],"size").value,token:o}}}),je({type:"genfrac",names:["\\\\abovefrac"],props:{numArgs:3,argTypes:["math","size","math"]},handler:(e,t)=>{let{parser:r,funcName:n}=e;const o=t[0],s=function(e){if(!e)throw new Error("Expected non-null, but got "+String(e));return e}(qt(t[1],"infix").size),i=t[2],a=s.number>0;return{type:"genfrac",mode:r.mode,numer:o,denom:i,continued:!1,hasBarLine:a,barSize:s,leftDelim:null,rightDelim:null,size:"auto"}},htmlBuilder:Xr,mathmlBuilder:Wr});const $r=(e,t)=>{const r=t.style;let n,o;"supsub"===e.type?(n=e.sup?ht(e.sup,t.havingStyle(r.sup()),t):ht(e.sub,t.havingStyle(r.sub()),t),o=qt(e.base,"horizBrace")):o=qt(e,"horizBrace");const s=ht(o.base,t.havingBaseStyle(w.DISPLAY)),i=Nt(o,t);let a;if(o.isOver?(a=Ve.makeVList({positionType:"firstBaseline",children:[{type:"elem",elem:s},{type:"kern",size:.1},{type:"elem",elem:i}]},t),a.children[0].children[0].children[1].classes.push("svg-align")):(a=Ve.makeVList({positionType:"bottom",positionData:s.depth+.1+i.height,children:[{type:"elem",elem:i},{type:"kern",size:.1},{type:"elem",elem:s}]},t),a.children[0].children[0].children[0].classes.push("svg-align")),n){const e=Ve.makeSpan(["mord",o.isOver?"mover":"munder"],[a],t);a=o.isOver?Ve.makeVList({positionType:"firstBaseline",children:[{type:"elem",elem:e},{type:"kern",size:.2},{type:"elem",elem:n}]},t):Ve.makeVList({positionType:"bottom",positionData:e.depth+.2+n.height+n.depth,children:[{type:"elem",elem:n},{type:"kern",size:.2},{type:"elem",elem:e}]},t)}return Ve.makeSpan(["mord",o.isOver?"mover":"munder"],[a],t)};je({type:"horizBrace",names:["\\overbrace","\\underbrace"],props:{numArgs:1},handler(e,t){let{parser:r,funcName:n}=e;return{type:"horizBrace",mode:r.mode,label:n,isOver:/^\\over/.test(n),base:t[0]}},htmlBuilder:$r,mathmlBuilder:(e,t)=>{const r=Ct(e.label);return new gt.MathNode(e.isOver?"mover":"munder",[vt(e.base,t),r])}}),je({type:"href",names:["\\href"],props:{numArgs:2,argTypes:["url","original"],allowedInText:!0},handler:(e,t)=>{let{parser:r}=e;const n=t[1],o=qt(t[0],"url").url;return r.settings.isTrusted({command:"\\href",url:o})?{type:"href",mode:r.mode,href:o,body:Ke(n)}:r.formatUnsupportedCmd("\\href")},htmlBuilder:(e,t)=>{const r=nt(e.body,t,!1);return Ve.makeAnchor(e.href,[],r,t)},mathmlBuilder:(e,t)=>{let r=wt(e.body,t);return r instanceof ut||(r=new ut("mrow",[r])),r.setAttribute("href",e.href),r}}),je({type:"href",names:["\\url"],props:{numArgs:1,argTypes:["url"],allowedInText:!0},handler:(e,t)=>{let{parser:r}=e;const n=qt(t[0],"url").url;if(!r.settings.isTrusted({command:"\\url",url:n}))return r.formatUnsupportedCmd("\\url");const o=[];for(let e=0;e<n.length;e++){let t=n[e];"~"===t&&(t="\\textasciitilde"),o.push({type:"textord",mode:"text",text:t})}const s={type:"text",mode:r.mode,font:"\\texttt",body:o};return{type:"href",mode:r.mode,href:n,body:Ke(s)}}}),je({type:"hbox",names:["\\hbox"],props:{numArgs:1,argTypes:["text"],allowedInText:!0,primitive:!0},handler(e,t){let{parser:r}=e;return{type:"hbox",mode:r.mode,body:Ke(t[0])}},htmlBuilder(e,t){const r=nt(e.body,t,!1);return Ve.makeFragment(r)},mathmlBuilder(e,t){return new gt.MathNode("mrow",xt(e.body,t))}}),je({type:"html",names:["\\htmlClass","\\htmlId","\\htmlStyle","\\htmlData"],props:{numArgs:2,argTypes:["raw","original"],allowedInText:!0},handler:(e,t)=>{let{parser:r,funcName:o,token:s}=e;const i=qt(t[0],"raw").string,a=t[1];let l;r.settings.strict&&r.settings.reportNonstrict("htmlExtension","HTML extension is disabled on strict mode");const h={};switch(o){case"\\htmlClass":h.class=i,l={command:"\\htmlClass",class:i};break;case"\\htmlId":h.id=i,l={command:"\\htmlId",id:i};break;case"\\htmlStyle":h.style=i,l={command:"\\htmlStyle",style:i};break;case"\\htmlData":{const e=i.split(",");for(let t=0;t<e.length;t++){const r=e[t].split("=");if(2!==r.length)throw new n("Error parsing key-value for \\htmlData");h["data-"+r[0].trim()]=r[1].trim()}l={command:"\\htmlData",attributes:h};break}default:throw new Error("Unrecognized html command")}return r.settings.isTrusted(l)?{type:"html",mode:r.mode,attributes:h,body:Ke(a)}:r.formatUnsupportedCmd(o)},htmlBuilder:(e,t)=>{const r=nt(e.body,t,!1),n=["enclosing"];e.attributes.class&&n.push(...e.attributes.class.trim().split(/\s+/));const o=Ve.makeSpan(n,r,t);for(const t in e.attributes)"class"!==t&&e.attributes.hasOwnProperty(t)&&o.setAttribute(t,e.attributes[t]);return o},mathmlBuilder:(e,t)=>wt(e.body,t)}),je({type:"htmlmathml",names:["\\html@mathml"],props:{numArgs:2,allowedInText:!0},handler:(e,t)=>{let{parser:r}=e;return{type:"htmlmathml",mode:r.mode,html:Ke(t[0]),mathml:Ke(t[1])}},htmlBuilder:(e,t)=>{const r=nt(e.html,t,!1);return Ve.makeFragment(r)},mathmlBuilder:(e,t)=>wt(e.mathml,t)});const Zr=function(e){if(/^[-+]? *(\d+(\.\d*)?|\.\d+)$/.test(e))return{number:+e,unit:"bp"};{const t=/([-+]?) *(\d+(?:\.\d*)?|\.\d+) *([a-z]{2})/.exec(e);if(!t)throw new n("Invalid size: '"+e+"' in \\includegraphics");const r={number:+(t[1]+t[2]),unit:t[3]};if(!V(r))throw new n("Invalid unit: '"+r.unit+"' in \\includegraphics.");return r}};je({type:"includegraphics",names:["\\includegraphics"],props:{numArgs:1,numOptionalArgs:1,argTypes:["raw","url"],allowedInText:!1},handler:(e,t,r)=>{let{parser:o}=e,s={number:0,unit:"em"},i={number:.9,unit:"em"},a={number:0,unit:"em"},l="";if(r[0]){const e=qt(r[0],"raw").string.split(",");for(let t=0;t<e.length;t++){const r=e[t].split("=");if(2===r.length){const e=r[1].trim();switch(r[0].trim()){case"alt":l=e;break;case"width":s=Zr(e);break;case"height":i=Zr(e);break;case"totalheight":a=Zr(e);break;default:throw new n("Invalid key: '"+r[0]+"' in \\includegraphics.")}}}}const h=qt(t[0],"url").url;return""===l&&(l=h,l=l.replace(/^.*[\\/]/,""),l=l.substring(0,l.lastIndexOf("."))),o.settings.isTrusted({command:"\\includegraphics",url:h})?{type:"includegraphics",mode:o.mode,alt:l,width:s,height:i,totalheight:a,src:h}:o.formatUnsupportedCmd("\\includegraphics")},htmlBuilder:(e,t)=>{const r=P(e.height,t);let n=0;e.totalheight.number>0&&(n=P(e.totalheight,t)-r);let o=0;e.width.number>0&&(o=P(e.width,t));const s={height:F(r+n)};o>0&&(s.width=F(o)),n>0&&(s.verticalAlign=F(-n));const i=new j(e.src,e.alt,s);return i.height=r,i.depth=n,i},mathmlBuilder:(e,t)=>{const r=new gt.MathNode("mglyph",[]);r.setAttribute("alt",e.alt);const n=P(e.height,t);let o=0;if(e.totalheight.number>0&&(o=P(e.totalheight,t)-n,r.setAttribute("valign",F(-o))),r.setAttribute("height",F(n+o)),e.width.number>0){const n=P(e.width,t);r.setAttribute("width",F(n))}return r.setAttribute("src",e.src),r}}),je({type:"kern",names:["\\kern","\\mkern","\\hskip","\\mskip"],props:{numArgs:1,argTypes:["size"],primitive:!0,allowedInText:!0},handler(e,t){let{parser:r,funcName:n}=e;const o=qt(t[0],"size");if(r.settings.strict){const e="m"===n[1],t="mu"===o.value.unit;e?(t||r.settings.reportNonstrict("mathVsTextUnits","LaTeX's "+n+" supports only mu units, not "+o.value.unit+" units"),"math"!==r.mode&&r.settings.reportNonstrict("mathVsTextUnits","LaTeX's "+n+" works only in math mode")):t&&r.settings.reportNonstrict("mathVsTextUnits","LaTeX's "+n+" doesn't support mu units")}return{type:"kern",mode:r.mode,dimension:o.value}},htmlBuilder(e,t){return Ve.makeGlue(e.dimension,t)},mathmlBuilder(e,t){const r=P(e.dimension,t);return new gt.SpaceNode(r)}}),je({type:"lap",names:["\\mathllap","\\mathrlap","\\mathclap"],props:{numArgs:1,allowedInText:!0},handler:(e,t)=>{let{parser:r,funcName:n}=e;const o=t[0];return{type:"lap",mode:r.mode,alignment:n.slice(5),body:o}},htmlBuilder:(e,t)=>{let r;"clap"===e.alignment?(r=Ve.makeSpan([],[ht(e.body,t)]),r=Ve.makeSpan(["inner"],[r],t)):r=Ve.makeSpan(["inner"],[ht(e.body,t)]);const n=Ve.makeSpan(["fix"],[]);let o=Ve.makeSpan([e.alignment],[r,n],t);const s=Ve.makeSpan(["strut"]);return s.style.height=F(o.height+o.depth),o.depth&&(s.style.verticalAlign=F(-o.depth)),o.children.unshift(s),o=Ve.makeSpan(["thinbox"],[o],t),Ve.makeSpan(["mord","vbox"],[o],t)},mathmlBuilder:(e,t)=>{const r=new gt.MathNode("mpadded",[vt(e.body,t)]);if("rlap"!==e.alignment){const t="llap"===e.alignment?"-1":"-0.5";r.setAttribute("lspace",t+"width")}return r.setAttribute("width","0px"),r}}),je({type:"styling",names:["\\(","$"],props:{numArgs:0,allowedInText:!0,allowedInMath:!1},handler(e,t){let{funcName:r,parser:n}=e;const o=n.mode;n.switchMode("math");const s="\\("===r?"\\)":"$",i=n.parseExpression(!1,s);return n.expect(s),n.switchMode(o),{type:"styling",mode:n.mode,style:"text",body:i}}}),je({type:"text",names:["\\)","\\]"],props:{numArgs:0,allowedInText:!0,allowedInMath:!1},handler(e,t){throw new n("Mismatched "+e.funcName)}});const Kr=(e,t)=>{switch(t.style.size){case w.DISPLAY.size:return e.display;case w.TEXT.size:return e.text;case w.SCRIPT.size:return e.script;case w.SCRIPTSCRIPT.size:return e.scriptscript;default:return e.text}};je({type:"mathchoice",names:["\\mathchoice"],props:{numArgs:4,primitive:!0},handler:(e,t)=>{let{parser:r}=e;return{type:"mathchoice",mode:r.mode,display:Ke(t[0]),text:Ke(t[1]),script:Ke(t[2]),scriptscript:Ke(t[3])}},htmlBuilder:(e,t)=>{const r=Kr(e,t),n=nt(r,t,!1);return Ve.makeFragment(n)},mathmlBuilder:(e,t)=>{const r=Kr(e,t);return wt(r,t)}});const Jr=(e,t,r,n,o,s,i)=>{e=Ve.makeSpan([],[e]);const a=r&&l.isCharacterBox(r);let h,c,m;if(t){const e=ht(t,n.havingStyle(o.sup()),n);c={elem:e,kern:Math.max(n.fontMetrics().bigOpSpacing1,n.fontMetrics().bigOpSpacing3-e.depth)}}if(r){const e=ht(r,n.havingStyle(o.sub()),n);h={elem:e,kern:Math.max(n.fontMetrics().bigOpSpacing2,n.fontMetrics().bigOpSpacing4-e.height)}}if(c&&h){const t=n.fontMetrics().bigOpSpacing5+h.elem.height+h.elem.depth+h.kern+e.depth+i;m=Ve.makeVList({positionType:"bottom",positionData:t,children:[{type:"kern",size:n.fontMetrics().bigOpSpacing5},{type:"elem",elem:h.elem,marginLeft:F(-s)},{type:"kern",size:h.kern},{type:"elem",elem:e},{type:"kern",size:c.kern},{type:"elem",elem:c.elem,marginLeft:F(s)},{type:"kern",size:n.fontMetrics().bigOpSpacing5}]},n)}else if(h){const t=e.height-i;m=Ve.makeVList({positionType:"top",positionData:t,children:[{type:"kern",size:n.fontMetrics().bigOpSpacing5},{type:"elem",elem:h.elem,marginLeft:F(-s)},{type:"kern",size:h.kern},{type:"elem",elem:e}]},n)}else{if(!c)return e;{const t=e.depth+i;m=Ve.makeVList({positionType:"bottom",positionData:t,children:[{type:"elem",elem:e},{type:"kern",size:c.kern},{type:"elem",elem:c.elem,marginLeft:F(s)},{type:"kern",size:n.fontMetrics().bigOpSpacing5}]},n)}}const p=[m];if(h&&0!==s&&!a){const e=Ve.makeSpan(["mspace"],[],n);e.style.marginRight=F(s),p.unshift(e)}return Ve.makeSpan(["mop","op-limits"],p,n)},Qr=["\\smallint"],en=(e,t)=>{let r,n,o,s=!1;"supsub"===e.type?(r=e.sup,n=e.sub,o=qt(e.base,"op"),s=!0):o=qt(e,"op");const i=t.style;let a,h=!1;if(i.size===w.DISPLAY.size&&o.symbol&&!l.contains(Qr,o.name)&&(h=!0),o.symbol){const e=h?"Size2-Regular":"Size1-Regular";let r="";if("\\oiint"!==o.name&&"\\oiiint"!==o.name||(r=o.name.slice(1),o.name="oiint"===r?"\\iint":"\\iiint"),a=Ve.makeSymbol(o.name,e,"math",t,["mop","op-symbol",h?"large-op":"small-op"]),r.length>0){const e=a.italic,n=Ve.staticSvg(r+"Size"+(h?"2":"1"),t);a=Ve.makeVList({positionType:"individualShift",children:[{type:"elem",elem:a,shift:0},{type:"elem",elem:n,shift:h?.08:0}]},t),o.name="\\"+r,a.classes.unshift("mop"),a.italic=e}}else if(o.body){const e=nt(o.body,t,!0);1===e.length&&e[0]instanceof Z?(a=e[0],a.classes[0]="mop"):a=Ve.makeSpan(["mop"],e,t)}else{const e=[];for(let r=1;r<o.name.length;r++)e.push(Ve.mathsym(o.name[r],o.mode,t));a=Ve.makeSpan(["mop"],e,t)}let c=0,m=0;return(a instanceof Z||"\\oiint"===o.name||"\\oiiint"===o.name)&&!o.suppressBaseShift&&(c=(a.height-a.depth)/2-t.fontMetrics().axisHeight,m=a.italic),s?Jr(a,r,n,t,i,m,c):(c&&(a.style.position="relative",a.style.top=F(c)),a)},tn=(e,t)=>{let r;if(e.symbol)r=new ut("mo",[ft(e.name,e.mode)]),l.contains(Qr,e.name)&&r.setAttribute("largeop","false");else if(e.body)r=new ut("mo",xt(e.body,t));else{r=new ut("mi",[new dt(e.name.slice(1))]);const t=new ut("mo",[ft("\u2061","text")]);r=e.parentIsSupSub?new ut("mrow",[r,t]):pt([r,t])}return r},rn={"\u220f":"\\prod","\u2210":"\\coprod","\u2211":"\\sum","\u22c0":"\\bigwedge","\u22c1":"\\bigvee","\u22c2":"\\bigcap","\u22c3":"\\bigcup","\u2a00":"\\bigodot","\u2a01":"\\bigoplus","\u2a02":"\\bigotimes","\u2a04":"\\biguplus","\u2a06":"\\bigsqcup"};je({type:"op",names:["\\coprod","\\bigvee","\\bigwedge","\\biguplus","\\bigcap","\\bigcup","\\intop","\\prod","\\sum","\\bigotimes","\\bigoplus","\\bigodot","\\bigsqcup","\\smallint","\u220f","\u2210","\u2211","\u22c0","\u22c1","\u22c2","\u22c3","\u2a00","\u2a01","\u2a02","\u2a04","\u2a06"],props:{numArgs:0},handler:(e,t)=>{let{parser:r,funcName:n}=e,o=n;return 1===o.length&&(o=rn[o]),{type:"op",mode:r.mode,limits:!0,parentIsSupSub:!1,symbol:!0,name:o}},htmlBuilder:en,mathmlBuilder:tn}),je({type:"op",names:["\\mathop"],props:{numArgs:1,primitive:!0},handler:(e,t)=>{let{parser:r}=e;const n=t[0];return{type:"op",mode:r.mode,limits:!1,parentIsSupSub:!1,symbol:!1,body:Ke(n)}},htmlBuilder:en,mathmlBuilder:tn});const nn={"\u222b":"\\int","\u222c":"\\iint","\u222d":"\\iiint","\u222e":"\\oint","\u222f":"\\oiint","\u2230":"\\oiiint"};je({type:"op",names:["\\arcsin","\\arccos","\\arctan","\\arctg","\\arcctg","\\arg","\\ch","\\cos","\\cosec","\\cosh","\\cot","\\cotg","\\coth","\\csc","\\ctg","\\cth","\\deg","\\dim","\\exp","\\hom","\\ker","\\lg","\\ln","\\log","\\sec","\\sin","\\sinh","\\sh","\\tan","\\tanh","\\tg","\\th"],props:{numArgs:0},handler(e){let{parser:t,funcName:r}=e;return{type:"op",mode:t.mode,limits:!1,parentIsSupSub:!1,symbol:!1,name:r}},htmlBuilder:en,mathmlBuilder:tn}),je({type:"op",names:["\\det","\\gcd","\\inf","\\lim","\\max","\\min","\\Pr","\\sup"],props:{numArgs:0},handler(e){let{parser:t,funcName:r}=e;return{type:"op",mode:t.mode,limits:!0,parentIsSupSub:!1,symbol:!1,name:r}},htmlBuilder:en,mathmlBuilder:tn}),je({type:"op",names:["\\int","\\iint","\\iiint","\\oint","\\oiint","\\oiiint","\u222b","\u222c","\u222d","\u222e","\u222f","\u2230"],props:{numArgs:0},handler(e){let{parser:t,funcName:r}=e,n=r;return 1===n.length&&(n=nn[n]),{type:"op",mode:t.mode,limits:!1,parentIsSupSub:!1,symbol:!0,name:n}},htmlBuilder:en,mathmlBuilder:tn});const on=(e,t)=>{let r,n,o,s,i=!1;if("supsub"===e.type?(r=e.sup,n=e.sub,o=qt(e.base,"operatorname"),i=!0):o=qt(e,"operatorname"),o.body.length>0){const e=o.body.map((e=>{const t=e.text;return"string"==typeof t?{type:"textord",mode:e.mode,text:t}:e})),r=nt(e,t.withFont("mathrm"),!0);for(let e=0;e<r.length;e++){const t=r[e];t instanceof Z&&(t.text=t.text.replace(/\u2212/,"-").replace(/\u2217/,"*"))}s=Ve.makeSpan(["mop"],r,t)}else s=Ve.makeSpan(["mop"],[],t);return i?Jr(s,r,n,t,t.style,0,0):s};function sn(e,t,r){const n=nt(e,t,!1),o=t.sizeMultiplier/r.sizeMultiplier;for(let e=0;e<n.length;e++){const s=n[e].classes.indexOf("sizing");s<0?Array.prototype.push.apply(n[e].classes,t.sizingClasses(r)):n[e].classes[s+1]==="reset-size"+t.size&&(n[e].classes[s+1]="reset-size"+r.size),n[e].height*=o,n[e].depth*=o}return Ve.makeFragment(n)}je({type:"operatorname",names:["\\operatorname@","\\operatornamewithlimits"],props:{numArgs:1},handler:(e,t)=>{let{parser:r,funcName:n}=e;const o=t[0];return{type:"operatorname",mode:r.mode,body:Ke(o),alwaysHandleSupSub:"\\operatornamewithlimits"===n,limits:!1,parentIsSupSub:!1}},htmlBuilder:on,mathmlBuilder:(e,t)=>{let r=xt(e.body,t.withFont("mathrm")),n=!0;for(let e=0;e<r.length;e++){const t=r[e];if(t instanceof gt.SpaceNode);else if(t instanceof gt.MathNode)switch(t.type){case"mi":case"mn":case"ms":case"mspace":case"mtext":break;case"mo":{const e=t.children[0];1===t.children.length&&e instanceof gt.TextNode?e.text=e.text.replace(/\u2212/,"-").replace(/\u2217/,"*"):n=!1;break}default:n=!1}else n=!1}if(n){const e=r.map((e=>e.toText())).join("");r=[new gt.TextNode(e)]}const o=new gt.MathNode("mi",r);o.setAttribute("mathvariant","normal");const s=new gt.MathNode("mo",[ft("\u2061","text")]);return e.parentIsSupSub?new gt.MathNode("mrow",[o,s]):gt.newDocumentFragment([o,s])}}),Br("\\operatorname","\\@ifstar\\operatornamewithlimits\\operatorname@"),$e({type:"ordgroup",htmlBuilder(e,t){return e.semisimple?Ve.makeFragment(nt(e.body,t,!1)):Ve.makeSpan(["mord"],nt(e.body,t,!0),t)},mathmlBuilder(e,t){return wt(e.body,t,!0)}}),je({type:"overline",names:["\\overline"],props:{numArgs:1},handler(e,t){let{parser:r}=e;const n=t[0];return{type:"overline",mode:r.mode,body:n}},htmlBuilder(e,t){const r=ht(e.body,t.havingCrampedStyle()),n=Ve.makeLineSpan("overline-line",t),o=t.fontMetrics().defaultRuleThickness,s=Ve.makeVList({positionType:"firstBaseline",children:[{type:"elem",elem:r},{type:"kern",size:3*o},{type:"elem",elem:n},{type:"kern",size:o}]},t);return Ve.makeSpan(["mord","overline"],[s],t)},mathmlBuilder(e,t){const r=new gt.MathNode("mo",[new gt.TextNode("\u203e")]);r.setAttribute("stretchy","true");const n=new gt.MathNode("mover",[vt(e.body,t),r]);return n.setAttribute("accent","true"),n}}),je({type:"phantom",names:["\\phantom"],props:{numArgs:1,allowedInText:!0},handler:(e,t)=>{let{parser:r}=e;const n=t[0];return{type:"phantom",mode:r.mode,body:Ke(n)}},htmlBuilder:(e,t)=>{const r=nt(e.body,t.withPhantom(),!1);return Ve.makeFragment(r)},mathmlBuilder:(e,t)=>{const r=xt(e.body,t);return new gt.MathNode("mphantom",r)}}),je({type:"hphantom",names:["\\hphantom"],props:{numArgs:1,allowedInText:!0},handler:(e,t)=>{let{parser:r}=e;const n=t[0];return{type:"hphantom",mode:r.mode,body:n}},htmlBuilder:(e,t)=>{let r=Ve.makeSpan([],[ht(e.body,t.withPhantom())]);if(r.height=0,r.depth=0,r.children)for(let e=0;e<r.children.length;e++)r.children[e].height=0,r.children[e].depth=0;return r=Ve.makeVList({positionType:"firstBaseline",children:[{type:"elem",elem:r}]},t),Ve.makeSpan(["mord"],[r],t)},mathmlBuilder:(e,t)=>{const r=xt(Ke(e.body),t),n=new gt.MathNode("mphantom",r),o=new gt.MathNode("mpadded",[n]);return o.setAttribute("height","0px"),o.setAttribute("depth","0px"),o}}),je({type:"vphantom",names:["\\vphantom"],props:{numArgs:1,allowedInText:!0},handler:(e,t)=>{let{parser:r}=e;const n=t[0];return{type:"vphantom",mode:r.mode,body:n}},htmlBuilder:(e,t)=>{const r=Ve.makeSpan(["inner"],[ht(e.body,t.withPhantom())]),n=Ve.makeSpan(["fix"],[]);return Ve.makeSpan(["mord","rlap"],[r,n],t)},mathmlBuilder:(e,t)=>{const r=xt(Ke(e.body),t),n=new gt.MathNode("mphantom",r),o=new gt.MathNode("mpadded",[n]);return o.setAttribute("width","0px"),o}}),je({type:"raisebox",names:["\\raisebox"],props:{numArgs:2,argTypes:["size","hbox"],allowedInText:!0},handler(e,t){let{parser:r}=e;const n=qt(t[0],"size").value,o=t[1];return{type:"raisebox",mode:r.mode,dy:n,body:o}},htmlBuilder(e,t){const r=ht(e.body,t),n=P(e.dy,t);return Ve.makeVList({positionType:"shift",positionData:-n,children:[{type:"elem",elem:r}]},t)},mathmlBuilder(e,t){const r=new gt.MathNode("mpadded",[vt(e.body,t)]),n=e.dy.number+e.dy.unit;return r.setAttribute("voffset",n),r}}),je({type:"internal",names:["\\relax"],props:{numArgs:0,allowedInText:!0},handler(e){let{parser:t}=e;return{type:"internal",mode:t.mode}}}),je({type:"rule",names:["\\rule"],props:{numArgs:2,numOptionalArgs:1,argTypes:["size","size","size"]},handler(e,t,r){let{parser:n}=e;const o=r[0],s=qt(t[0],"size"),i=qt(t[1],"size");return{type:"rule",mode:n.mode,shift:o&&qt(o,"size").value,width:s.value,height:i.value}},htmlBuilder(e,t){const r=Ve.makeSpan(["mord","rule"],[],t),n=P(e.width,t),o=P(e.height,t),s=e.shift?P(e.shift,t):0;return r.style.borderRightWidth=F(n),r.style.borderTopWidth=F(o),r.style.bottom=F(s),r.width=n,r.height=o+s,r.depth=-s,r.maxFontSize=1.125*o*t.sizeMultiplier,r},mathmlBuilder(e,t){const r=P(e.width,t),n=P(e.height,t),o=e.shift?P(e.shift,t):0,s=t.color&&t.getColor()||"black",i=new gt.MathNode("mspace");i.setAttribute("mathbackground",s),i.setAttribute("width",F(r)),i.setAttribute("height",F(n));const a=new gt.MathNode("mpadded",[i]);return o>=0?a.setAttribute("height",F(o)):(a.setAttribute("height",F(o)),a.setAttribute("depth",F(-o))),a.setAttribute("voffset",F(o)),a}});const an=["\\tiny","\\sixptsize","\\scriptsize","\\footnotesize","\\small","\\normalsize","\\large","\\Large","\\LARGE","\\huge","\\Huge"];je({type:"sizing",names:an,props:{numArgs:0,allowedInText:!0},handler:(e,t)=>{let{breakOnTokenText:r,funcName:n,parser:o}=e;const s=o.parseExpression(!1,r);return{type:"sizing",mode:o.mode,size:an.indexOf(n)+1,body:s}},htmlBuilder:(e,t)=>{const r=t.havingSize(e.size);return sn(e.body,r,t)},mathmlBuilder:(e,t)=>{const r=t.havingSize(e.size),n=xt(e.body,r),o=new gt.MathNode("mstyle",n);return o.setAttribute("mathsize",F(r.sizeMultiplier)),o}}),je({type:"smash",names:["\\smash"],props:{numArgs:1,numOptionalArgs:1,allowedInText:!0},handler:(e,t,r)=>{let{parser:n}=e,o=!1,s=!1;const i=r[0]&&qt(r[0],"ordgroup");if(i){let e="";for(let t=0;t<i.body.length;++t){if(e=i.body[t].text,"t"===e)o=!0;else{if("b"!==e){o=!1,s=!1;break}s=!0}}}else o=!0,s=!0;const a=t[0];return{type:"smash",mode:n.mode,body:a,smashHeight:o,smashDepth:s}},htmlBuilder:(e,t)=>{const r=Ve.makeSpan([],[ht(e.body,t)]);if(!e.smashHeight&&!e.smashDepth)return r;if(e.smashHeight&&(r.height=0,r.children))for(let e=0;e<r.children.length;e++)r.children[e].height=0;if(e.smashDepth&&(r.depth=0,r.children))for(let e=0;e<r.children.length;e++)r.children[e].depth=0;const n=Ve.makeVList({positionType:"firstBaseline",children:[{type:"elem",elem:r}]},t);return Ve.makeSpan(["mord"],[n],t)},mathmlBuilder:(e,t)=>{const r=new gt.MathNode("mpadded",[vt(e.body,t)]);return e.smashHeight&&r.setAttribute("height","0px"),e.smashDepth&&r.setAttribute("depth","0px"),r}}),je({type:"sqrt",names:["\\sqrt"],props:{numArgs:1,numOptionalArgs:1},handler(e,t,r){let{parser:n}=e;const o=r[0],s=t[0];return{type:"sqrt",mode:n.mode,body:s,index:o}},htmlBuilder(e,t){let r=ht(e.body,t.havingCrampedStyle());0===r.height&&(r.height=t.fontMetrics().xHeight),r=Ve.wrapFragment(r,t);const n=t.fontMetrics().defaultRuleThickness;let o=n;t.style.id<w.TEXT.id&&(o=t.fontMetrics().xHeight);let s=n+o/4;const i=r.height+r.depth+s+n,{span:a,ruleWidth:l,advanceWidth:h}=yr.sqrtImage(i,t),c=a.height-l;c>r.height+r.depth+s&&(s=(s+c-r.height-r.depth)/2);const m=a.height-r.height-s-l;r.style.paddingLeft=F(h);const p=Ve.makeVList({positionType:"firstBaseline",children:[{type:"elem",elem:r,wrapperClasses:["svg-align"]},{type:"kern",size:-(r.height+m)},{type:"elem",elem:a},{type:"kern",size:l}]},t);if(e.index){const r=t.havingStyle(w.SCRIPTSCRIPT),n=ht(e.index,r,t),o=.6*(p.height-p.depth),s=Ve.makeVList({positionType:"shift",positionData:-o,children:[{type:"elem",elem:n}]},t),i=Ve.makeSpan(["root"],[s]);return Ve.makeSpan(["mord","sqrt"],[i,p],t)}return Ve.makeSpan(["mord","sqrt"],[p],t)},mathmlBuilder(e,t){const{body:r,index:n}=e;return n?new gt.MathNode("mroot",[vt(r,t),vt(n,t)]):new gt.MathNode("msqrt",[vt(r,t)])}});const ln={display:w.DISPLAY,text:w.TEXT,script:w.SCRIPT,scriptscript:w.SCRIPTSCRIPT};je({type:"styling",names:["\\displaystyle","\\textstyle","\\scriptstyle","\\scriptscriptstyle"],props:{numArgs:0,allowedInText:!0,primitive:!0},handler(e,t){let{breakOnTokenText:r,funcName:n,parser:o}=e;const s=o.parseExpression(!0,r),i=n.slice(1,n.length-5);return{type:"styling",mode:o.mode,style:i,body:s}},htmlBuilder(e,t){const r=ln[e.style],n=t.havingStyle(r).withFont("");return sn(e.body,n,t)},mathmlBuilder(e,t){const r=ln[e.style],n=t.havingStyle(r),o=xt(e.body,n),s=new gt.MathNode("mstyle",o),i={display:["0","true"],text:["0","false"],script:["1","false"],scriptscript:["2","false"]}[e.style];return s.setAttribute("scriptlevel",i[0]),s.setAttribute("displaystyle",i[1]),s}});$e({type:"supsub",htmlBuilder(e,t){const r=function(e,t){const r=e.base;if(r)return"op"===r.type?r.limits&&(t.style.size===w.DISPLAY.size||r.alwaysHandleSupSub)?en:null:"operatorname"===r.type?r.alwaysHandleSupSub&&(t.style.size===w.DISPLAY.size||r.limits)?on:null:"accent"===r.type?l.isCharacterBox(r.base)?Ht:null:"horizBrace"===r.type&&!e.sub===r.isOver?$r:null;return null}(e,t);if(r)return r(e,t);const{base:n,sup:o,sub:s}=e,i=ht(n,t);let a,h;const c=t.fontMetrics();let m=0,p=0;const u=n&&l.isCharacterBox(n);if(o){const e=t.havingStyle(t.style.sup());a=ht(o,e,t),u||(m=i.height-e.fontMetrics().supDrop*e.sizeMultiplier/t.sizeMultiplier)}if(s){const e=t.havingStyle(t.style.sub());h=ht(s,e,t),u||(p=i.depth+e.fontMetrics().subDrop*e.sizeMultiplier/t.sizeMultiplier)}let d;d=t.style===w.DISPLAY?c.sup1:t.style.cramped?c.sup3:c.sup2;const g=t.sizeMultiplier,f=F(.5/c.ptPerEm/g);let b,y=null;if(h){const t=e.base&&"op"===e.base.type&&e.base.name&&("\\oiint"===e.base.name||"\\oiiint"===e.base.name);(i instanceof Z||t)&&(y=F(-i.italic))}if(a&&h){m=Math.max(m,d,a.depth+.25*c.xHeight),p=Math.max(p,c.sub2);const e=4*c.defaultRuleThickness;if(m-a.depth-(h.height-p)<e){p=e-(m-a.depth)+h.height;const t=.8*c.xHeight-(m-a.depth);t>0&&(m+=t,p-=t)}const r=[{type:"elem",elem:h,shift:p,marginRight:f,marginLeft:y},{type:"elem",elem:a,shift:-m,marginRight:f}];b=Ve.makeVList({positionType:"individualShift",children:r},t)}else if(h){p=Math.max(p,c.sub1,h.height-.8*c.xHeight);const e=[{type:"elem",elem:h,marginLeft:y,marginRight:f}];b=Ve.makeVList({positionType:"shift",positionData:p,children:e},t)}else{if(!a)throw new Error("supsub must have either sup or sub.");m=Math.max(m,d,a.depth+.25*c.xHeight),b=Ve.makeVList({positionType:"shift",positionData:-m,children:[{type:"elem",elem:a,marginRight:f}]},t)}const x=at(i,"right")||"mord";return Ve.makeSpan([x],[i,Ve.makeSpan(["msupsub"],[b])],t)},mathmlBuilder(e,t){let r,n,o=!1;e.base&&"horizBrace"===e.base.type&&(n=!!e.sup,n===e.base.isOver&&(o=!0,r=e.base.isOver)),!e.base||"op"!==e.base.type&&"operatorname"!==e.base.type||(e.base.parentIsSupSub=!0);const s=[vt(e.base,t)];let i;if(e.sub&&s.push(vt(e.sub,t)),e.sup&&s.push(vt(e.sup,t)),o)i=r?"mover":"munder";else if(e.sub)if(e.sup){const r=e.base;i=r&&"op"===r.type&&r.limits&&t.style===w.DISPLAY||r&&"operatorname"===r.type&&r.alwaysHandleSupSub&&(t.style===w.DISPLAY||r.limits)?"munderover":"msubsup"}else{const r=e.base;i=r&&"op"===r.type&&r.limits&&(t.style===w.DISPLAY||r.alwaysHandleSupSub)||r&&"operatorname"===r.type&&r.alwaysHandleSupSub&&(r.limits||t.style===w.DISPLAY)?"munder":"msub"}else{const r=e.base;i=r&&"op"===r.type&&r.limits&&(t.style===w.DISPLAY||r.alwaysHandleSupSub)||r&&"operatorname"===r.type&&r.alwaysHandleSupSub&&(r.limits||t.style===w.DISPLAY)?"mover":"msup"}return new gt.MathNode(i,s)}}),$e({type:"atom",htmlBuilder(e,t){return Ve.mathsym(e.text,e.mode,t,["m"+e.family])},mathmlBuilder(e,t){const r=new gt.MathNode("mo",[ft(e.text,e.mode)]);if("bin"===e.family){const n=yt(e,t);"bold-italic"===n&&r.setAttribute("mathvariant",n)}else"punct"===e.family?r.setAttribute("separator","true"):"open"!==e.family&&"close"!==e.family||r.setAttribute("stretchy","false");return r}});const hn={mi:"italic",mn:"normal",mtext:"normal"};$e({type:"mathord",htmlBuilder(e,t){return Ve.makeOrd(e,t,"mathord")},mathmlBuilder(e,t){const r=new gt.MathNode("mi",[ft(e.text,e.mode,t)]),n=yt(e,t)||"italic";return n!==hn[r.type]&&r.setAttribute("mathvariant",n),r}}),$e({type:"textord",htmlBuilder(e,t){return Ve.makeOrd(e,t,"textord")},mathmlBuilder(e,t){const r=ft(e.text,e.mode,t),n=yt(e,t)||"normal";let o;return o="text"===e.mode?new gt.MathNode("mtext",[r]):/[0-9]/.test(e.text)?new gt.MathNode("mn",[r]):"\\prime"===e.text?new gt.MathNode("mo",[r]):new gt.MathNode("mi",[r]),n!==hn[o.type]&&o.setAttribute("mathvariant",n),o}});const cn={"\\nobreak":"nobreak","\\allowbreak":"allowbreak"},mn={" ":{},"\\ ":{},"~":{className:"nobreak"},"\\space":{},"\\nobreakspace":{className:"nobreak"}};$e({type:"spacing",htmlBuilder(e,t){if(mn.hasOwnProperty(e.text)){const r=mn[e.text].className||"";if("text"===e.mode){const n=Ve.makeOrd(e,t,"textord");return n.classes.push(r),n}return Ve.makeSpan(["mspace",r],[Ve.mathsym(e.text,e.mode,t)],t)}if(cn.hasOwnProperty(e.text))return Ve.makeSpan(["mspace",cn[e.text]],[],t);throw new n('Unknown type of space "'+e.text+'"')},mathmlBuilder(e,t){let r;if(!mn.hasOwnProperty(e.text)){if(cn.hasOwnProperty(e.text))return new gt.MathNode("mspace");throw new n('Unknown type of space "'+e.text+'"')}return r=new gt.MathNode("mtext",[new gt.TextNode("\xa0")]),r}});const pn=()=>{const e=new gt.MathNode("mtd",[]);return e.setAttribute("width","50%"),e};$e({type:"tag",mathmlBuilder(e,t){const r=new gt.MathNode("mtable",[new gt.MathNode("mtr",[pn(),new gt.MathNode("mtd",[wt(e.body,t)]),pn(),new gt.MathNode("mtd",[wt(e.tag,t)])])]);return r.setAttribute("width","100%"),r}});const un={"\\text":void 0,"\\textrm":"textrm","\\textsf":"textsf","\\texttt":"texttt","\\textnormal":"textrm"},dn={"\\textbf":"textbf","\\textmd":"textmd"},gn={"\\textit":"textit","\\textup":"textup"},fn=(e,t)=>{const r=e.font;return r?un[r]?t.withTextFontFamily(un[r]):dn[r]?t.withTextFontWeight(dn[r]):"\\emph"===r?"textit"===t.fontShape?t.withTextFontShape("textup"):t.withTextFontShape("textit"):t.withTextFontShape(gn[r]):t};je({type:"text",names:["\\text","\\textrm","\\textsf","\\texttt","\\textnormal","\\textbf","\\textmd","\\textit","\\textup","\\emph"],props:{numArgs:1,argTypes:["text"],allowedInArgument:!0,allowedInText:!0},handler(e,t){let{parser:r,funcName:n}=e;const o=t[0];return{type:"text",mode:r.mode,body:Ke(o),font:n}},htmlBuilder(e,t){const r=fn(e,t),n=nt(e.body,r,!0);return Ve.makeSpan(["mord","text"],n,r)},mathmlBuilder(e,t){const r=fn(e,t);return wt(e.body,r)}}),je({type:"underline",names:["\\underline"],props:{numArgs:1,allowedInText:!0},handler(e,t){let{parser:r}=e;return{type:"underline",mode:r.mode,body:t[0]}},htmlBuilder(e,t){const r=ht(e.body,t),n=Ve.makeLineSpan("underline-line",t),o=t.fontMetrics().defaultRuleThickness,s=Ve.makeVList({positionType:"top",positionData:r.height,children:[{type:"kern",size:o},{type:"elem",elem:n},{type:"kern",size:3*o},{type:"elem",elem:r}]},t);return Ve.makeSpan(["mord","underline"],[s],t)},mathmlBuilder(e,t){const r=new gt.MathNode("mo",[new gt.TextNode("\u203e")]);r.setAttribute("stretchy","true");const n=new gt.MathNode("munder",[vt(e.body,t),r]);return n.setAttribute("accentunder","true"),n}}),je({type:"vcenter",names:["\\vcenter"],props:{numArgs:1,argTypes:["original"],allowedInText:!1},handler(e,t){let{parser:r}=e;return{type:"vcenter",mode:r.mode,body:t[0]}},htmlBuilder(e,t){const r=ht(e.body,t),n=t.fontMetrics().axisHeight,o=.5*(r.height-n-(r.depth+n));return Ve.makeVList({positionType:"shift",positionData:o,children:[{type:"elem",elem:r}]},t)},mathmlBuilder(e,t){return new gt.MathNode("mpadded",[vt(e.body,t)],["vcenter"])}}),je({type:"verb",names:["\\verb"],props:{numArgs:0,allowedInText:!0},handler(e,t,r){throw new n("\\verb ended by end of line instead of matching delimiter")},htmlBuilder(e,t){const r=bn(e),n=[],o=t.havingStyle(t.style.text());for(let t=0;t<r.length;t++){let s=r[t];"~"===s&&(s="\\textasciitilde"),n.push(Ve.makeSymbol(s,"Typewriter-Regular",e.mode,o,["mord","texttt"]))}return Ve.makeSpan(["mord","text"].concat(o.sizingClasses(t)),Ve.tryCombineChars(n),o)},mathmlBuilder(e,t){const r=new gt.TextNode(bn(e)),n=new gt.MathNode("mtext",[r]);return n.setAttribute("mathvariant","monospace"),n}});const bn=e=>e.body.replace(/ /g,e.star?"\u2423":"\xa0");var yn=Xe;const xn="[ \r\n\t]",wn="(\\\\[a-zA-Z@]+)"+xn+"*",vn="[\u0300-\u036f]",kn=new RegExp(vn+"+$"),Sn="("+xn+"+)|\\\\(\n|[ \r\t]+\n?)[ \r\t]*|([!-\\[\\]-\u2027\u202a-\ud7ff\uf900-\uffff]"+vn+"*|[\ud800-\udbff][\udc00-\udfff]"+vn+"*|\\\\verb\\*([^]).*?\\4|\\\\verb([^*a-zA-Z]).*?\\5|"+wn+"|\\\\[^\ud800-\udfff])";class Mn{constructor(e,t){this.input=void 0,this.settings=void 0,this.tokenRegex=void 0,this.catcodes=void 0,this.input=e,this.settings=t,this.tokenRegex=new RegExp(Sn,"g"),this.catcodes={"%":14,"~":13}}setCatcode(e,t){this.catcodes[e]=t}lex(){const e=this.input,t=this.tokenRegex.lastIndex;if(t===e.length)return new Nr("EOF",new Cr(this,t,t));const r=this.tokenRegex.exec(e);if(null===r||r.index!==t)throw new n("Unexpected character: '"+e[t]+"'",new Nr(e[t],new Cr(this,t,t+1)));const o=r[6]||r[3]||(r[2]?"\\ ":" ");if(14===this.catcodes[o]){const t=e.indexOf("\n",this.tokenRegex.lastIndex);return-1===t?(this.tokenRegex.lastIndex=e.length,this.settings.reportNonstrict("commentAtEnd","% comment has no terminating newline; LaTeX would fail because of commenting the end of math mode (e.g. $)")):this.tokenRegex.lastIndex=t+1,this.lex()}return new Nr(o,new Cr(this,t,this.tokenRegex.lastIndex))}}class zn{constructor(e,t){void 0===e&&(e={}),void 0===t&&(t={}),this.current=void 0,this.builtins=void 0,this.undefStack=void 0,this.current=t,this.builtins=e,this.undefStack=[]}beginGroup(){this.undefStack.push({})}endGroup(){if(0===this.undefStack.length)throw new n("Unbalanced namespace destruction: attempt to pop global namespace; please report this as a bug");const e=this.undefStack.pop();for(const t in e)e.hasOwnProperty(t)&&(null==e[t]?delete this.current[t]:this.current[t]=e[t])}endGroups(){for(;this.undefStack.length>0;)this.endGroup()}has(e){return this.current.hasOwnProperty(e)||this.builtins.hasOwnProperty(e)}get(e){return this.current.hasOwnProperty(e)?this.current[e]:this.builtins[e]}set(e,t,r){if(void 0===r&&(r=!1),r){for(let t=0;t<this.undefStack.length;t++)delete this.undefStack[t][e];this.undefStack.length>0&&(this.undefStack[this.undefStack.length-1][e]=t)}else{const t=this.undefStack[this.undefStack.length-1];t&&!t.hasOwnProperty(e)&&(t[e]=this.current[e])}null==t?delete this.current[e]:this.current[e]=t}}var An=Tr;Br("\\noexpand",(function(e){const t=e.popToken();return e.isExpandable(t.text)&&(t.noexpand=!0,t.treatAsRelax=!0),{tokens:[t],numArgs:0}})),Br("\\expandafter",(function(e){const t=e.popToken();return e.expandOnce(!0),{tokens:[t],numArgs:0}})),Br("\\@firstoftwo",(function(e){return{tokens:e.consumeArgs(2)[0],numArgs:0}})),Br("\\@secondoftwo",(function(e){return{tokens:e.consumeArgs(2)[1],numArgs:0}})),Br("\\@ifnextchar",(function(e){const t=e.consumeArgs(3);e.consumeSpaces();const r=e.future();return 1===t[0].length&&t[0][0].text===r.text?{tokens:t[1],numArgs:0}:{tokens:t[2],numArgs:0}})),Br("\\@ifstar","\\@ifnextchar *{\\@firstoftwo{#1}}"),Br("\\TextOrMath",(function(e){const t=e.consumeArgs(2);return"text"===e.mode?{tokens:t[0],numArgs:0}:{tokens:t[1],numArgs:0}}));const Tn={0:0,1:1,2:2,3:3,4:4,5:5,6:6,7:7,8:8,9:9,a:10,A:10,b:11,B:11,c:12,C:12,d:13,D:13,e:14,E:14,f:15,F:15};Br("\\char",(function(e){let t,r=e.popToken(),o="";if("'"===r.text)t=8,r=e.popToken();else if('"'===r.text)t=16,r=e.popToken();else if("`"===r.text)if(r=e.popToken(),"\\"===r.text[0])o=r.text.charCodeAt(1);else{if("EOF"===r.text)throw new n("\\char` missing argument");o=r.text.charCodeAt(0)}else t=10;if(t){if(o=Tn[r.text],null==o||o>=t)throw new n("Invalid base-"+t+" digit "+r.text);let s;for(;null!=(s=Tn[e.future().text])&&s<t;)o*=t,o+=s,e.popToken()}return"\\@char{"+o+"}"}));const Bn=(e,t,r)=>{let o=e.consumeArg().tokens;if(1!==o.length)throw new n("\\newcommand's first argument must be a macro name");const s=o[0].text,i=e.isDefined(s);if(i&&!t)throw new n("\\newcommand{"+s+"} attempting to redefine "+s+"; use \\renewcommand");if(!i&&!r)throw new n("\\renewcommand{"+s+"} when command "+s+" does not yet exist; use \\newcommand");let a=0;if(o=e.consumeArg().tokens,1===o.length&&"["===o[0].text){let t="",r=e.expandNextToken();for(;"]"!==r.text&&"EOF"!==r.text;)t+=r.text,r=e.expandNextToken();if(!t.match(/^\s*[0-9]+\s*$/))throw new n("Invalid number of arguments: "+t);a=parseInt(t),o=e.consumeArg().tokens}return e.macros.set(s,{tokens:o,numArgs:a}),""};Br("\\newcommand",(e=>Bn(e,!1,!0))),Br("\\renewcommand",(e=>Bn(e,!0,!1))),Br("\\providecommand",(e=>Bn(e,!0,!0))),Br("\\message",(e=>{const t=e.consumeArgs(1)[0];return console.log(t.reverse().map((e=>e.text)).join("")),""})),Br("\\errmessage",(e=>{const t=e.consumeArgs(1)[0];return console.error(t.reverse().map((e=>e.text)).join("")),""})),Br("\\show",(e=>{const t=e.popToken(),r=t.text;return console.log(t,e.macros.get(r),yn[r],oe.math[r],oe.text[r]),""})),Br("\\bgroup","{"),Br("\\egroup","}"),Br("~","\\nobreakspace"),Br("\\lq","`"),Br("\\rq","'"),Br("\\aa","\\r a"),Br("\\AA","\\r A"),Br("\\textcopyright","\\html@mathml{\\textcircled{c}}{\\char`\xa9}"),Br("\\copyright","\\TextOrMath{\\textcopyright}{\\text{\\textcopyright}}"),Br("\\textregistered","\\html@mathml{\\textcircled{\\scriptsize R}}{\\char`\xae}"),Br("\u212c","\\mathscr{B}"),Br("\u2130","\\mathscr{E}"),Br("\u2131","\\mathscr{F}"),Br("\u210b","\\mathscr{H}"),Br("\u2110","\\mathscr{I}"),Br("\u2112","\\mathscr{L}"),Br("\u2133","\\mathscr{M}"),Br("\u211b","\\mathscr{R}"),Br("\u212d","\\mathfrak{C}"),Br("\u210c","\\mathfrak{H}"),Br("\u2128","\\mathfrak{Z}"),Br("\\Bbbk","\\Bbb{k}"),Br("\xb7","\\cdotp"),Br("\\llap","\\mathllap{\\textrm{#1}}"),Br("\\rlap","\\mathrlap{\\textrm{#1}}"),Br("\\clap","\\mathclap{\\textrm{#1}}"),Br("\\mathstrut","\\vphantom{(}"),Br("\\underbar","\\underline{\\text{#1}}"),Br("\\not",'\\html@mathml{\\mathrel{\\mathrlap\\@not}}{\\char"338}'),Br("\\neq","\\html@mathml{\\mathrel{\\not=}}{\\mathrel{\\char`\u2260}}"),Br("\\ne","\\neq"),Br("\u2260","\\neq"),Br("\\notin","\\html@mathml{\\mathrel{{\\in}\\mathllap{/\\mskip1mu}}}{\\mathrel{\\char`\u2209}}"),Br("\u2209","\\notin"),Br("\u2258","\\html@mathml{\\mathrel{=\\kern{-1em}\\raisebox{0.4em}{$\\scriptsize\\frown$}}}{\\mathrel{\\char`\u2258}}"),Br("\u2259","\\html@mathml{\\stackrel{\\tiny\\wedge}{=}}{\\mathrel{\\char`\u2258}}"),Br("\u225a","\\html@mathml{\\stackrel{\\tiny\\vee}{=}}{\\mathrel{\\char`\u225a}}"),Br("\u225b","\\html@mathml{\\stackrel{\\scriptsize\\star}{=}}{\\mathrel{\\char`\u225b}}"),Br("\u225d","\\html@mathml{\\stackrel{\\tiny\\mathrm{def}}{=}}{\\mathrel{\\char`\u225d}}"),Br("\u225e","\\html@mathml{\\stackrel{\\tiny\\mathrm{m}}{=}}{\\mathrel{\\char`\u225e}}"),Br("\u225f","\\html@mathml{\\stackrel{\\tiny?}{=}}{\\mathrel{\\char`\u225f}}"),Br("\u27c2","\\perp"),Br("\u203c","\\mathclose{!\\mkern-0.8mu!}"),Br("\u220c","\\notni"),Br("\u231c","\\ulcorner"),Br("\u231d","\\urcorner"),Br("\u231e","\\llcorner"),Br("\u231f","\\lrcorner"),Br("\xa9","\\copyright"),Br("\xae","\\textregistered"),Br("\ufe0f","\\textregistered"),Br("\\ulcorner",'\\html@mathml{\\@ulcorner}{\\mathop{\\char"231c}}'),Br("\\urcorner",'\\html@mathml{\\@urcorner}{\\mathop{\\char"231d}}'),Br("\\llcorner",'\\html@mathml{\\@llcorner}{\\mathop{\\char"231e}}'),Br("\\lrcorner",'\\html@mathml{\\@lrcorner}{\\mathop{\\char"231f}}'),Br("\\vdots","\\mathord{\\varvdots\\rule{0pt}{15pt}}"),Br("\u22ee","\\vdots"),Br("\\varGamma","\\mathit{\\Gamma}"),Br("\\varDelta","\\mathit{\\Delta}"),Br("\\varTheta","\\mathit{\\Theta}"),Br("\\varLambda","\\mathit{\\Lambda}"),Br("\\varXi","\\mathit{\\Xi}"),Br("\\varPi","\\mathit{\\Pi}"),Br("\\varSigma","\\mathit{\\Sigma}"),Br("\\varUpsilon","\\mathit{\\Upsilon}"),Br("\\varPhi","\\mathit{\\Phi}"),Br("\\varPsi","\\mathit{\\Psi}"),Br("\\varOmega","\\mathit{\\Omega}"),Br("\\substack","\\begin{subarray}{c}#1\\end{subarray}"),Br("\\colon","\\nobreak\\mskip2mu\\mathpunct{}\\mathchoice{\\mkern-3mu}{\\mkern-3mu}{}{}{:}\\mskip6mu\\relax"),Br("\\boxed","\\fbox{$\\displaystyle{#1}$}"),Br("\\iff","\\DOTSB\\;\\Longleftrightarrow\\;"),Br("\\implies","\\DOTSB\\;\\Longrightarrow\\;"),Br("\\impliedby","\\DOTSB\\;\\Longleftarrow\\;");const Cn={",":"\\dotsc","\\not":"\\dotsb","+":"\\dotsb","=":"\\dotsb","<":"\\dotsb",">":"\\dotsb","-":"\\dotsb","*":"\\dotsb",":":"\\dotsb","\\DOTSB":"\\dotsb","\\coprod":"\\dotsb","\\bigvee":"\\dotsb","\\bigwedge":"\\dotsb","\\biguplus":"\\dotsb","\\bigcap":"\\dotsb","\\bigcup":"\\dotsb","\\prod":"\\dotsb","\\sum":"\\dotsb","\\bigotimes":"\\dotsb","\\bigoplus":"\\dotsb","\\bigodot":"\\dotsb","\\bigsqcup":"\\dotsb","\\And":"\\dotsb","\\longrightarrow":"\\dotsb","\\Longrightarrow":"\\dotsb","\\longleftarrow":"\\dotsb","\\Longleftarrow":"\\dotsb","\\longleftrightarrow":"\\dotsb","\\Longleftrightarrow":"\\dotsb","\\mapsto":"\\dotsb","\\longmapsto":"\\dotsb","\\hookrightarrow":"\\dotsb","\\doteq":"\\dotsb","\\mathbin":"\\dotsb","\\mathrel":"\\dotsb","\\relbar":"\\dotsb","\\Relbar":"\\dotsb","\\xrightarrow":"\\dotsb","\\xleftarrow":"\\dotsb","\\DOTSI":"\\dotsi","\\int":"\\dotsi","\\oint":"\\dotsi","\\iint":"\\dotsi","\\iiint":"\\dotsi","\\iiiint":"\\dotsi","\\idotsint":"\\dotsi","\\DOTSX":"\\dotsx"};Br("\\dots",(function(e){let t="\\dotso";const r=e.expandAfterFuture().text;return r in Cn?t=Cn[r]:("\\not"===r.slice(0,4)||r in oe.math&&l.contains(["bin","rel"],oe.math[r].group))&&(t="\\dotsb"),t}));const Nn={")":!0,"]":!0,"\\rbrack":!0,"\\}":!0,"\\rbrace":!0,"\\rangle":!0,"\\rceil":!0,"\\rfloor":!0,"\\rgroup":!0,"\\rmoustache":!0,"\\right":!0,"\\bigr":!0,"\\biggr":!0,"\\Bigr":!0,"\\Biggr":!0,$:!0,";":!0,".":!0,",":!0};Br("\\dotso",(function(e){return e.future().text in Nn?"\\ldots\\,":"\\ldots"})),Br("\\dotsc",(function(e){const t=e.future().text;return t in Nn&&","!==t?"\\ldots\\,":"\\ldots"})),Br("\\cdots",(function(e){return e.future().text in Nn?"\\@cdots\\,":"\\@cdots"})),Br("\\dotsb","\\cdots"),Br("\\dotsm","\\cdots"),Br("\\dotsi","\\!\\cdots"),Br("\\dotsx","\\ldots\\,"),Br("\\DOTSI","\\relax"),Br("\\DOTSB","\\relax"),Br("\\DOTSX","\\relax"),Br("\\tmspace","\\TextOrMath{\\kern#1#3}{\\mskip#1#2}\\relax"),Br("\\,","\\tmspace+{3mu}{.1667em}"),Br("\\thinspace","\\,"),Br("\\>","\\mskip{4mu}"),Br("\\:","\\tmspace+{4mu}{.2222em}"),Br("\\medspace","\\:"),Br("\\;","\\tmspace+{5mu}{.2777em}"),Br("\\thickspace","\\;"),Br("\\!","\\tmspace-{3mu}{.1667em}"),Br("\\negthinspace","\\!"),Br("\\negmedspace","\\tmspace-{4mu}{.2222em}"),Br("\\negthickspace","\\tmspace-{5mu}{.277em}"),Br("\\enspace","\\kern.5em "),Br("\\enskip","\\hskip.5em\\relax"),Br("\\quad","\\hskip1em\\relax"),Br("\\qquad","\\hskip2em\\relax"),Br("\\tag","\\@ifstar\\tag@literal\\tag@paren"),Br("\\tag@paren","\\tag@literal{({#1})}"),Br("\\tag@literal",(e=>{if(e.macros.get("\\df@tag"))throw new n("Multiple \\tag");return"\\gdef\\df@tag{\\text{#1}}"})),Br("\\bmod","\\mathchoice{\\mskip1mu}{\\mskip1mu}{\\mskip5mu}{\\mskip5mu}\\mathbin{\\rm mod}\\mathchoice{\\mskip1mu}{\\mskip1mu}{\\mskip5mu}{\\mskip5mu}"),Br("\\pod","\\allowbreak\\mathchoice{\\mkern18mu}{\\mkern8mu}{\\mkern8mu}{\\mkern8mu}(#1)"),Br("\\pmod","\\pod{{\\rm mod}\\mkern6mu#1}"),Br("\\mod","\\allowbreak\\mathchoice{\\mkern18mu}{\\mkern12mu}{\\mkern12mu}{\\mkern12mu}{\\rm mod}\\,\\,#1"),Br("\\newline","\\\\\\relax"),Br("\\TeX","\\textrm{\\html@mathml{T\\kern-.1667em\\raisebox{-.5ex}{E}\\kern-.125emX}{TeX}}");const qn=F(T["Main-Regular"]["T".charCodeAt(0)][1]-.7*T["Main-Regular"]["A".charCodeAt(0)][1]);Br("\\LaTeX","\\textrm{\\html@mathml{L\\kern-.36em\\raisebox{"+qn+"}{\\scriptstyle A}\\kern-.15em\\TeX}{LaTeX}}"),Br("\\KaTeX","\\textrm{\\html@mathml{K\\kern-.17em\\raisebox{"+qn+"}{\\scriptstyle A}\\kern-.15em\\TeX}{KaTeX}}"),Br("\\hspace","\\@ifstar\\@hspacer\\@hspace"),Br("\\@hspace","\\hskip #1\\relax"),Br("\\@hspacer","\\rule{0pt}{0pt}\\hskip #1\\relax"),Br("\\ordinarycolon",":"),Br("\\vcentcolon","\\mathrel{\\mathop\\ordinarycolon}"),Br("\\dblcolon",'\\html@mathml{\\mathrel{\\vcentcolon\\mathrel{\\mkern-.9mu}\\vcentcolon}}{\\mathop{\\char"2237}}'),Br("\\coloneqq",'\\html@mathml{\\mathrel{\\vcentcolon\\mathrel{\\mkern-1.2mu}=}}{\\mathop{\\char"2254}}'),Br("\\Coloneqq",'\\html@mathml{\\mathrel{\\dblcolon\\mathrel{\\mkern-1.2mu}=}}{\\mathop{\\char"2237\\char"3d}}'),Br("\\coloneq",'\\html@mathml{\\mathrel{\\vcentcolon\\mathrel{\\mkern-1.2mu}\\mathrel{-}}}{\\mathop{\\char"3a\\char"2212}}'),Br("\\Coloneq",'\\html@mathml{\\mathrel{\\dblcolon\\mathrel{\\mkern-1.2mu}\\mathrel{-}}}{\\mathop{\\char"2237\\char"2212}}'),Br("\\eqqcolon",'\\html@mathml{\\mathrel{=\\mathrel{\\mkern-1.2mu}\\vcentcolon}}{\\mathop{\\char"2255}}'),Br("\\Eqqcolon",'\\html@mathml{\\mathrel{=\\mathrel{\\mkern-1.2mu}\\dblcolon}}{\\mathop{\\char"3d\\char"2237}}'),Br("\\eqcolon",'\\html@mathml{\\mathrel{\\mathrel{-}\\mathrel{\\mkern-1.2mu}\\vcentcolon}}{\\mathop{\\char"2239}}'),Br("\\Eqcolon",'\\html@mathml{\\mathrel{\\mathrel{-}\\mathrel{\\mkern-1.2mu}\\dblcolon}}{\\mathop{\\char"2212\\char"2237}}'),Br("\\colonapprox",'\\html@mathml{\\mathrel{\\vcentcolon\\mathrel{\\mkern-1.2mu}\\approx}}{\\mathop{\\char"3a\\char"2248}}'),Br("\\Colonapprox",'\\html@mathml{\\mathrel{\\dblcolon\\mathrel{\\mkern-1.2mu}\\approx}}{\\mathop{\\char"2237\\char"2248}}'),Br("\\colonsim",'\\html@mathml{\\mathrel{\\vcentcolon\\mathrel{\\mkern-1.2mu}\\sim}}{\\mathop{\\char"3a\\char"223c}}'),Br("\\Colonsim",'\\html@mathml{\\mathrel{\\dblcolon\\mathrel{\\mkern-1.2mu}\\sim}}{\\mathop{\\char"2237\\char"223c}}'),Br("\u2237","\\dblcolon"),Br("\u2239","\\eqcolon"),Br("\u2254","\\coloneqq"),Br("\u2255","\\eqqcolon"),Br("\u2a74","\\Coloneqq"),Br("\\ratio","\\vcentcolon"),Br("\\coloncolon","\\dblcolon"),Br("\\colonequals","\\coloneqq"),Br("\\coloncolonequals","\\Coloneqq"),Br("\\equalscolon","\\eqqcolon"),Br("\\equalscoloncolon","\\Eqqcolon"),Br("\\colonminus","\\coloneq"),Br("\\coloncolonminus","\\Coloneq"),Br("\\minuscolon","\\eqcolon"),Br("\\minuscoloncolon","\\Eqcolon"),Br("\\coloncolonapprox","\\Colonapprox"),Br("\\coloncolonsim","\\Colonsim"),Br("\\simcolon","\\mathrel{\\sim\\mathrel{\\mkern-1.2mu}\\vcentcolon}"),Br("\\simcoloncolon","\\mathrel{\\sim\\mathrel{\\mkern-1.2mu}\\dblcolon}"),Br("\\approxcolon","\\mathrel{\\approx\\mathrel{\\mkern-1.2mu}\\vcentcolon}"),Br("\\approxcoloncolon","\\mathrel{\\approx\\mathrel{\\mkern-1.2mu}\\dblcolon}"),Br("\\notni","\\html@mathml{\\not\\ni}{\\mathrel{\\char`\u220c}}"),Br("\\limsup","\\DOTSB\\operatorname*{lim\\,sup}"),Br("\\liminf","\\DOTSB\\operatorname*{lim\\,inf}"),Br("\\injlim","\\DOTSB\\operatorname*{inj\\,lim}"),Br("\\projlim","\\DOTSB\\operatorname*{proj\\,lim}"),Br("\\varlimsup","\\DOTSB\\operatorname*{\\overline{lim}}"),Br("\\varliminf","\\DOTSB\\operatorname*{\\underline{lim}}"),Br("\\varinjlim","\\DOTSB\\operatorname*{\\underrightarrow{lim}}"),Br("\\varprojlim","\\DOTSB\\operatorname*{\\underleftarrow{lim}}"),Br("\\gvertneqq","\\html@mathml{\\@gvertneqq}{\u2269}"),Br("\\lvertneqq","\\html@mathml{\\@lvertneqq}{\u2268}"),Br("\\ngeqq","\\html@mathml{\\@ngeqq}{\u2271}"),Br("\\ngeqslant","\\html@mathml{\\@ngeqslant}{\u2271}"),Br("\\nleqq","\\html@mathml{\\@nleqq}{\u2270}"),Br("\\nleqslant","\\html@mathml{\\@nleqslant}{\u2270}"),Br("\\nshortmid","\\html@mathml{\\@nshortmid}{\u2224}"),Br("\\nshortparallel","\\html@mathml{\\@nshortparallel}{\u2226}"),Br("\\nsubseteqq","\\html@mathml{\\@nsubseteqq}{\u2288}"),Br("\\nsupseteqq","\\html@mathml{\\@nsupseteqq}{\u2289}"),Br("\\varsubsetneq","\\html@mathml{\\@varsubsetneq}{\u228a}"),Br("\\varsubsetneqq","\\html@mathml{\\@varsubsetneqq}{\u2acb}"),Br("\\varsupsetneq","\\html@mathml{\\@varsupsetneq}{\u228b}"),Br("\\varsupsetneqq","\\html@mathml{\\@varsupsetneqq}{\u2acc}"),Br("\\imath","\\html@mathml{\\@imath}{\u0131}"),Br("\\jmath","\\html@mathml{\\@jmath}{\u0237}"),Br("\\llbracket","\\html@mathml{\\mathopen{[\\mkern-3.2mu[}}{\\mathopen{\\char`\u27e6}}"),Br("\\rrbracket","\\html@mathml{\\mathclose{]\\mkern-3.2mu]}}{\\mathclose{\\char`\u27e7}}"),Br("\u27e6","\\llbracket"),Br("\u27e7","\\rrbracket"),Br("\\lBrace","\\html@mathml{\\mathopen{\\{\\mkern-3.2mu[}}{\\mathopen{\\char`\u2983}}"),Br("\\rBrace","\\html@mathml{\\mathclose{]\\mkern-3.2mu\\}}}{\\mathclose{\\char`\u2984}}"),Br("\u2983","\\lBrace"),Br("\u2984","\\rBrace"),Br("\\minuso","\\mathbin{\\html@mathml{{\\mathrlap{\\mathchoice{\\kern{0.145em}}{\\kern{0.145em}}{\\kern{0.1015em}}{\\kern{0.0725em}}\\circ}{-}}}{\\char`\u29b5}}"),Br("\u29b5","\\minuso"),Br("\\darr","\\downarrow"),Br("\\dArr","\\Downarrow"),Br("\\Darr","\\Downarrow"),Br("\\lang","\\langle"),Br("\\rang","\\rangle"),Br("\\uarr","\\uparrow"),Br("\\uArr","\\Uparrow"),Br("\\Uarr","\\Uparrow"),Br("\\N","\\mathbb{N}"),Br("\\R","\\mathbb{R}"),Br("\\Z","\\mathbb{Z}"),Br("\\alef","\\aleph"),Br("\\alefsym","\\aleph"),Br("\\Alpha","\\mathrm{A}"),Br("\\Beta","\\mathrm{B}"),Br("\\bull","\\bullet"),Br("\\Chi","\\mathrm{X}"),Br("\\clubs","\\clubsuit"),Br("\\cnums","\\mathbb{C}"),Br("\\Complex","\\mathbb{C}"),Br("\\Dagger","\\ddagger"),Br("\\diamonds","\\diamondsuit"),Br("\\empty","\\emptyset"),Br("\\Epsilon","\\mathrm{E}"),Br("\\Eta","\\mathrm{H}"),Br("\\exist","\\exists"),Br("\\harr","\\leftrightarrow"),Br("\\hArr","\\Leftrightarrow"),Br("\\Harr","\\Leftrightarrow"),Br("\\hearts","\\heartsuit"),Br("\\image","\\Im"),Br("\\infin","\\infty"),Br("\\Iota","\\mathrm{I}"),Br("\\isin","\\in"),Br("\\Kappa","\\mathrm{K}"),Br("\\larr","\\leftarrow"),Br("\\lArr","\\Leftarrow"),Br("\\Larr","\\Leftarrow"),Br("\\lrarr","\\leftrightarrow"),Br("\\lrArr","\\Leftrightarrow"),Br("\\Lrarr","\\Leftrightarrow"),Br("\\Mu","\\mathrm{M}"),Br("\\natnums","\\mathbb{N}"),Br("\\Nu","\\mathrm{N}"),Br("\\Omicron","\\mathrm{O}"),Br("\\plusmn","\\pm"),Br("\\rarr","\\rightarrow"),Br("\\rArr","\\Rightarrow"),Br("\\Rarr","\\Rightarrow"),Br("\\real","\\Re"),Br("\\reals","\\mathbb{R}"),Br("\\Reals","\\mathbb{R}"),Br("\\Rho","\\mathrm{P}"),Br("\\sdot","\\cdot"),Br("\\sect","\\S"),Br("\\spades","\\spadesuit"),Br("\\sub","\\subset"),Br("\\sube","\\subseteq"),Br("\\supe","\\supseteq"),Br("\\Tau","\\mathrm{T}"),Br("\\thetasym","\\vartheta"),Br("\\weierp","\\wp"),Br("\\Zeta","\\mathrm{Z}"),Br("\\argmin","\\DOTSB\\operatorname*{arg\\,min}"),Br("\\argmax","\\DOTSB\\operatorname*{arg\\,max}"),Br("\\plim","\\DOTSB\\mathop{\\operatorname{plim}}\\limits"),Br("\\bra","\\mathinner{\\langle{#1}|}"),Br("\\ket","\\mathinner{|{#1}\\rangle}"),Br("\\braket","\\mathinner{\\langle{#1}\\rangle}"),Br("\\Bra","\\left\\langle#1\\right|"),Br("\\Ket","\\left|#1\\right\\rangle");const In=e=>t=>{const r=t.consumeArg().tokens,n=t.consumeArg().tokens,o=t.consumeArg().tokens,s=t.consumeArg().tokens,i=t.macros.get("|"),a=t.macros.get("\\|");t.macros.beginGroup();const l=t=>r=>{e&&(r.macros.set("|",i),o.length&&r.macros.set("\\|",a));let s=t;if(!t&&o.length){"|"===r.future().text&&(r.popToken(),s=!0)}return{tokens:s?o:n,numArgs:0}};t.macros.set("|",l(!1)),o.length&&t.macros.set("\\|",l(!0));const h=t.consumeArg().tokens,c=t.expandTokens([...s,...h,...r]);return t.macros.endGroup(),{tokens:c.reverse(),numArgs:0}};Br("\\bra@ket",In(!1)),Br("\\bra@set",In(!0)),Br("\\Braket","\\bra@ket{\\left\\langle}{\\,\\middle\\vert\\,}{\\,\\middle\\vert\\,}{\\right\\rangle}"),Br("\\Set","\\bra@set{\\left\\{\\:}{\\;\\middle\\vert\\;}{\\;\\middle\\Vert\\;}{\\:\\right\\}}"),Br("\\set","\\bra@set{\\{\\,}{\\mid}{}{\\,\\}}"),Br("\\angln","{\\angl n}"),Br("\\blue","\\textcolor{##6495ed}{#1}"),Br("\\orange","\\textcolor{##ffa500}{#1}"),Br("\\pink","\\textcolor{##ff00af}{#1}"),Br("\\red","\\textcolor{##df0030}{#1}"),Br("\\green","\\textcolor{##28ae7b}{#1}"),Br("\\gray","\\textcolor{gray}{#1}"),Br("\\purple","\\textcolor{##9d38bd}{#1}"),Br("\\blueA","\\textcolor{##ccfaff}{#1}"),Br("\\blueB","\\textcolor{##80f6ff}{#1}"),Br("\\blueC","\\textcolor{##63d9ea}{#1}"),Br("\\blueD","\\textcolor{##11accd}{#1}"),Br("\\blueE","\\textcolor{##0c7f99}{#1}"),Br("\\tealA","\\textcolor{##94fff5}{#1}"),Br("\\tealB","\\textcolor{##26edd5}{#1}"),Br("\\tealC","\\textcolor{##01d1c1}{#1}"),Br("\\tealD","\\textcolor{##01a995}{#1}"),Br("\\tealE","\\textcolor{##208170}{#1}"),Br("\\greenA","\\textcolor{##b6ffb0}{#1}"),Br("\\greenB","\\textcolor{##8af281}{#1}"),Br("\\greenC","\\textcolor{##74cf70}{#1}"),Br("\\greenD","\\textcolor{##1fab54}{#1}"),Br("\\greenE","\\textcolor{##0d923f}{#1}"),Br("\\goldA","\\textcolor{##ffd0a9}{#1}"),Br("\\goldB","\\textcolor{##ffbb71}{#1}"),Br("\\goldC","\\textcolor{##ff9c39}{#1}"),Br("\\goldD","\\textcolor{##e07d10}{#1}"),Br("\\goldE","\\textcolor{##a75a05}{#1}"),Br("\\redA","\\textcolor{##fca9a9}{#1}"),Br("\\redB","\\textcolor{##ff8482}{#1}"),Br("\\redC","\\textcolor{##f9685d}{#1}"),Br("\\redD","\\textcolor{##e84d39}{#1}"),Br("\\redE","\\textcolor{##bc2612}{#1}"),Br("\\maroonA","\\textcolor{##ffbde0}{#1}"),Br("\\maroonB","\\textcolor{##ff92c6}{#1}"),Br("\\maroonC","\\textcolor{##ed5fa6}{#1}"),Br("\\maroonD","\\textcolor{##ca337c}{#1}"),Br("\\maroonE","\\textcolor{##9e034e}{#1}"),Br("\\purpleA","\\textcolor{##ddd7ff}{#1}"),Br("\\purpleB","\\textcolor{##c6b9fc}{#1}"),Br("\\purpleC","\\textcolor{##aa87ff}{#1}"),Br("\\purpleD","\\textcolor{##7854ab}{#1}"),Br("\\purpleE","\\textcolor{##543b78}{#1}"),Br("\\mintA","\\textcolor{##f5f9e8}{#1}"),Br("\\mintB","\\textcolor{##edf2df}{#1}"),Br("\\mintC","\\textcolor{##e0e5cc}{#1}"),Br("\\grayA","\\textcolor{##f6f7f7}{#1}"),Br("\\grayB","\\textcolor{##f0f1f2}{#1}"),Br("\\grayC","\\textcolor{##e3e5e6}{#1}"),Br("\\grayD","\\textcolor{##d6d8da}{#1}"),Br("\\grayE","\\textcolor{##babec2}{#1}"),Br("\\grayF","\\textcolor{##888d93}{#1}"),Br("\\grayG","\\textcolor{##626569}{#1}"),Br("\\grayH","\\textcolor{##3b3e40}{#1}"),Br("\\grayI","\\textcolor{##21242c}{#1}"),Br("\\kaBlue","\\textcolor{##314453}{#1}"),Br("\\kaGreen","\\textcolor{##71B307}{#1}");const Rn={"^":!0,_:!0,"\\limits":!0,"\\nolimits":!0};class Hn{constructor(e,t,r){this.settings=void 0,this.expansionCount=void 0,this.lexer=void 0,this.macros=void 0,this.stack=void 0,this.mode=void 0,this.settings=t,this.expansionCount=0,this.feed(e),this.macros=new zn(An,t.macros),this.mode=r,this.stack=[]}feed(e){this.lexer=new Mn(e,this.settings)}switchMode(e){this.mode=e}beginGroup(){this.macros.beginGroup()}endGroup(){this.macros.endGroup()}endGroups(){this.macros.endGroups()}future(){return 0===this.stack.length&&this.pushToken(this.lexer.lex()),this.stack[this.stack.length-1]}popToken(){return this.future(),this.stack.pop()}pushToken(e){this.stack.push(e)}pushTokens(e){this.stack.push(...e)}scanArgument(e){let t,r,n;if(e){if(this.consumeSpaces(),"["!==this.future().text)return null;t=this.popToken(),({tokens:n,end:r}=this.consumeArg(["]"]))}else({tokens:n,start:t,end:r}=this.consumeArg());return this.pushToken(new Nr("EOF",r.loc)),this.pushTokens(n),t.range(r,"")}consumeSpaces(){for(;;){if(" "!==this.future().text)break;this.stack.pop()}}consumeArg(e){const t=[],r=e&&e.length>0;r||this.consumeSpaces();const o=this.future();let s,i=0,a=0;do{if(s=this.popToken(),t.push(s),"{"===s.text)++i;else if("}"===s.text){if(--i,-1===i)throw new n("Extra }",s)}else if("EOF"===s.text)throw new n("Unexpected end of input in a macro argument, expected '"+(e&&r?e[a]:"}")+"'",s);if(e&&r)if((0===i||1===i&&"{"===e[a])&&s.text===e[a]){if(++a,a===e.length){t.splice(-a,a);break}}else a=0}while(0!==i||r);return"{"===o.text&&"}"===t[t.length-1].text&&(t.pop(),t.shift()),t.reverse(),{tokens:t,start:o,end:s}}consumeArgs(e,t){if(t){if(t.length!==e+1)throw new n("The length of delimiters doesn't match the number of args!");const r=t[0];for(let e=0;e<r.length;e++){const t=this.popToken();if(r[e]!==t.text)throw new n("Use of the macro doesn't match its definition",t)}}const r=[];for(let n=0;n<e;n++)r.push(this.consumeArg(t&&t[n+1]).tokens);return r}countExpansion(e){if(this.expansionCount+=e,this.expansionCount>this.settings.maxExpand)throw new n("Too many expansions: infinite loop or need to increase maxExpand setting")}expandOnce(e){const t=this.popToken(),r=t.text,o=t.noexpand?null:this._getExpansion(r);if(null==o||e&&o.unexpandable){if(e&&null==o&&"\\"===r[0]&&!this.isDefined(r))throw new n("Undefined control sequence: "+r);return this.pushToken(t),!1}this.countExpansion(1);let s=o.tokens;const i=this.consumeArgs(o.numArgs,o.delimiters);if(o.numArgs){s=s.slice();for(let e=s.length-1;e>=0;--e){let t=s[e];if("#"===t.text){if(0===e)throw new n("Incomplete placeholder at end of macro body",t);if(t=s[--e],"#"===t.text)s.splice(e+1,1);else{if(!/^[1-9]$/.test(t.text))throw new n("Not a valid argument number",t);s.splice(e,2,...i[+t.text-1])}}}}return this.pushTokens(s),s.length}expandAfterFuture(){return this.expandOnce(),this.future()}expandNextToken(){for(;;)if(!1===this.expandOnce()){const e=this.stack.pop();return e.treatAsRelax&&(e.text="\\relax"),e}throw new Error}expandMacro(e){return this.macros.has(e)?this.expandTokens([new Nr(e)]):void 0}expandTokens(e){const t=[],r=this.stack.length;for(this.pushTokens(e);this.stack.length>r;)if(!1===this.expandOnce(!0)){const e=this.stack.pop();e.treatAsRelax&&(e.noexpand=!1,e.treatAsRelax=!1),t.push(e)}return this.countExpansion(t.length),t}expandMacroAsText(e){const t=this.expandMacro(e);return t?t.map((e=>e.text)).join(""):t}_getExpansion(e){const t=this.macros.get(e);if(null==t)return t;if(1===e.length){const t=this.lexer.catcodes[e];if(null!=t&&13!==t)return}const r="function"==typeof t?t(this):t;if("string"==typeof r){let e=0;if(-1!==r.indexOf("#")){const t=r.replace(/##/g,"");for(;-1!==t.indexOf("#"+(e+1));)++e}const t=new Mn(r,this.settings),n=[];let o=t.lex();for(;"EOF"!==o.text;)n.push(o),o=t.lex();n.reverse();return{tokens:n,numArgs:e}}return r}isDefined(e){return this.macros.has(e)||yn.hasOwnProperty(e)||oe.math.hasOwnProperty(e)||oe.text.hasOwnProperty(e)||Rn.hasOwnProperty(e)}isExpandable(e){const t=this.macros.get(e);return null!=t?"string"==typeof t||"function"==typeof t||!t.unexpandable:yn.hasOwnProperty(e)&&!yn[e].primitive}}const On=/^[\u208a\u208b\u208c\u208d\u208e\u2080\u2081\u2082\u2083\u2084\u2085\u2086\u2087\u2088\u2089\u2090\u2091\u2095\u1d62\u2c7c\u2096\u2097\u2098\u2099\u2092\u209a\u1d63\u209b\u209c\u1d64\u1d65\u2093\u1d66\u1d67\u1d68\u1d69\u1d6a]/,En=Object.freeze({"\u208a":"+","\u208b":"-","\u208c":"=","\u208d":"(","\u208e":")","\u2080":"0","\u2081":"1","\u2082":"2","\u2083":"3","\u2084":"4","\u2085":"5","\u2086":"6","\u2087":"7","\u2088":"8","\u2089":"9","\u2090":"a","\u2091":"e","\u2095":"h","\u1d62":"i","\u2c7c":"j","\u2096":"k","\u2097":"l","\u2098":"m","\u2099":"n","\u2092":"o","\u209a":"p","\u1d63":"r","\u209b":"s","\u209c":"t","\u1d64":"u","\u1d65":"v","\u2093":"x","\u1d66":"\u03b2","\u1d67":"\u03b3","\u1d68":"\u03c1","\u1d69":"\u03d5","\u1d6a":"\u03c7","\u207a":"+","\u207b":"-","\u207c":"=","\u207d":"(","\u207e":")","\u2070":"0","\xb9":"1","\xb2":"2","\xb3":"3","\u2074":"4","\u2075":"5","\u2076":"6","\u2077":"7","\u2078":"8","\u2079":"9","\u1d2c":"A","\u1d2e":"B","\u1d30":"D","\u1d31":"E","\u1d33":"G","\u1d34":"H","\u1d35":"I","\u1d36":"J","\u1d37":"K","\u1d38":"L","\u1d39":"M","\u1d3a":"N","\u1d3c":"O","\u1d3e":"P","\u1d3f":"R","\u1d40":"T","\u1d41":"U","\u2c7d":"V","\u1d42":"W","\u1d43":"a","\u1d47":"b","\u1d9c":"c","\u1d48":"d","\u1d49":"e","\u1da0":"f","\u1d4d":"g","\u02b0":"h","\u2071":"i","\u02b2":"j","\u1d4f":"k","\u02e1":"l","\u1d50":"m","\u207f":"n","\u1d52":"o","\u1d56":"p","\u02b3":"r","\u02e2":"s","\u1d57":"t","\u1d58":"u","\u1d5b":"v","\u02b7":"w","\u02e3":"x","\u02b8":"y","\u1dbb":"z","\u1d5d":"\u03b2","\u1d5e":"\u03b3","\u1d5f":"\u03b4","\u1d60":"\u03d5","\u1d61":"\u03c7","\u1dbf":"\u03b8"}),Ln={"\u0301":{text:"\\'",math:"\\acute"},"\u0300":{text:"\\`",math:"\\grave"},"\u0308":{text:'\\"',math:"\\ddot"},"\u0303":{text:"\\~",math:"\\tilde"},"\u0304":{text:"\\=",math:"\\bar"},"\u0306":{text:"\\u",math:"\\breve"},"\u030c":{text:"\\v",math:"\\check"},"\u0302":{text:"\\^",math:"\\hat"},"\u0307":{text:"\\.",math:"\\dot"},"\u030a":{text:"\\r",math:"\\mathring"},"\u030b":{text:"\\H"},"\u0327":{text:"\\c"}},Dn={"\xe1":"a\u0301","\xe0":"a\u0300","\xe4":"a\u0308","\u01df":"a\u0308\u0304","\xe3":"a\u0303","\u0101":"a\u0304","\u0103":"a\u0306","\u1eaf":"a\u0306\u0301","\u1eb1":"a\u0306\u0300","\u1eb5":"a\u0306\u0303","\u01ce":"a\u030c","\xe2":"a\u0302","\u1ea5":"a\u0302\u0301","\u1ea7":"a\u0302\u0300","\u1eab":"a\u0302\u0303","\u0227":"a\u0307","\u01e1":"a\u0307\u0304","\xe5":"a\u030a","\u01fb":"a\u030a\u0301","\u1e03":"b\u0307","\u0107":"c\u0301","\u1e09":"c\u0327\u0301","\u010d":"c\u030c","\u0109":"c\u0302","\u010b":"c\u0307","\xe7":"c\u0327","\u010f":"d\u030c","\u1e0b":"d\u0307","\u1e11":"d\u0327","\xe9":"e\u0301","\xe8":"e\u0300","\xeb":"e\u0308","\u1ebd":"e\u0303","\u0113":"e\u0304","\u1e17":"e\u0304\u0301","\u1e15":"e\u0304\u0300","\u0115":"e\u0306","\u1e1d":"e\u0327\u0306","\u011b":"e\u030c","\xea":"e\u0302","\u1ebf":"e\u0302\u0301","\u1ec1":"e\u0302\u0300","\u1ec5":"e\u0302\u0303","\u0117":"e\u0307","\u0229":"e\u0327","\u1e1f":"f\u0307","\u01f5":"g\u0301","\u1e21":"g\u0304","\u011f":"g\u0306","\u01e7":"g\u030c","\u011d":"g\u0302","\u0121":"g\u0307","\u0123":"g\u0327","\u1e27":"h\u0308","\u021f":"h\u030c","\u0125":"h\u0302","\u1e23":"h\u0307","\u1e29":"h\u0327","\xed":"i\u0301","\xec":"i\u0300","\xef":"i\u0308","\u1e2f":"i\u0308\u0301","\u0129":"i\u0303","\u012b":"i\u0304","\u012d":"i\u0306","\u01d0":"i\u030c","\xee":"i\u0302","\u01f0":"j\u030c","\u0135":"j\u0302","\u1e31":"k\u0301","\u01e9":"k\u030c","\u0137":"k\u0327","\u013a":"l\u0301","\u013e":"l\u030c","\u013c":"l\u0327","\u1e3f":"m\u0301","\u1e41":"m\u0307","\u0144":"n\u0301","\u01f9":"n\u0300","\xf1":"n\u0303","\u0148":"n\u030c","\u1e45":"n\u0307","\u0146":"n\u0327","\xf3":"o\u0301","\xf2":"o\u0300","\xf6":"o\u0308","\u022b":"o\u0308\u0304","\xf5":"o\u0303","\u1e4d":"o\u0303\u0301","\u1e4f":"o\u0303\u0308","\u022d":"o\u0303\u0304","\u014d":"o\u0304","\u1e53":"o\u0304\u0301","\u1e51":"o\u0304\u0300","\u014f":"o\u0306","\u01d2":"o\u030c","\xf4":"o\u0302","\u1ed1":"o\u0302\u0301","\u1ed3":"o\u0302\u0300","\u1ed7":"o\u0302\u0303","\u022f":"o\u0307","\u0231":"o\u0307\u0304","\u0151":"o\u030b","\u1e55":"p\u0301","\u1e57":"p\u0307","\u0155":"r\u0301","\u0159":"r\u030c","\u1e59":"r\u0307","\u0157":"r\u0327","\u015b":"s\u0301","\u1e65":"s\u0301\u0307","\u0161":"s\u030c","\u1e67":"s\u030c\u0307","\u015d":"s\u0302","\u1e61":"s\u0307","\u015f":"s\u0327","\u1e97":"t\u0308","\u0165":"t\u030c","\u1e6b":"t\u0307","\u0163":"t\u0327","\xfa":"u\u0301","\xf9":"u\u0300","\xfc":"u\u0308","\u01d8":"u\u0308\u0301","\u01dc":"u\u0308\u0300","\u01d6":"u\u0308\u0304","\u01da":"u\u0308\u030c","\u0169":"u\u0303","\u1e79":"u\u0303\u0301","\u016b":"u\u0304","\u1e7b":"u\u0304\u0308","\u016d":"u\u0306","\u01d4":"u\u030c","\xfb":"u\u0302","\u016f":"u\u030a","\u0171":"u\u030b","\u1e7d":"v\u0303","\u1e83":"w\u0301","\u1e81":"w\u0300","\u1e85":"w\u0308","\u0175":"w\u0302","\u1e87":"w\u0307","\u1e98":"w\u030a","\u1e8d":"x\u0308","\u1e8b":"x\u0307","\xfd":"y\u0301","\u1ef3":"y\u0300","\xff":"y\u0308","\u1ef9":"y\u0303","\u0233":"y\u0304","\u0177":"y\u0302","\u1e8f":"y\u0307","\u1e99":"y\u030a","\u017a":"z\u0301","\u017e":"z\u030c","\u1e91":"z\u0302","\u017c":"z\u0307","\xc1":"A\u0301","\xc0":"A\u0300","\xc4":"A\u0308","\u01de":"A\u0308\u0304","\xc3":"A\u0303","\u0100":"A\u0304","\u0102":"A\u0306","\u1eae":"A\u0306\u0301","\u1eb0":"A\u0306\u0300","\u1eb4":"A\u0306\u0303","\u01cd":"A\u030c","\xc2":"A\u0302","\u1ea4":"A\u0302\u0301","\u1ea6":"A\u0302\u0300","\u1eaa":"A\u0302\u0303","\u0226":"A\u0307","\u01e0":"A\u0307\u0304","\xc5":"A\u030a","\u01fa":"A\u030a\u0301","\u1e02":"B\u0307","\u0106":"C\u0301","\u1e08":"C\u0327\u0301","\u010c":"C\u030c","\u0108":"C\u0302","\u010a":"C\u0307","\xc7":"C\u0327","\u010e":"D\u030c","\u1e0a":"D\u0307","\u1e10":"D\u0327","\xc9":"E\u0301","\xc8":"E\u0300","\xcb":"E\u0308","\u1ebc":"E\u0303","\u0112":"E\u0304","\u1e16":"E\u0304\u0301","\u1e14":"E\u0304\u0300","\u0114":"E\u0306","\u1e1c":"E\u0327\u0306","\u011a":"E\u030c","\xca":"E\u0302","\u1ebe":"E\u0302\u0301","\u1ec0":"E\u0302\u0300","\u1ec4":"E\u0302\u0303","\u0116":"E\u0307","\u0228":"E\u0327","\u1e1e":"F\u0307","\u01f4":"G\u0301","\u1e20":"G\u0304","\u011e":"G\u0306","\u01e6":"G\u030c","\u011c":"G\u0302","\u0120":"G\u0307","\u0122":"G\u0327","\u1e26":"H\u0308","\u021e":"H\u030c","\u0124":"H\u0302","\u1e22":"H\u0307","\u1e28":"H\u0327","\xcd":"I\u0301","\xcc":"I\u0300","\xcf":"I\u0308","\u1e2e":"I\u0308\u0301","\u0128":"I\u0303","\u012a":"I\u0304","\u012c":"I\u0306","\u01cf":"I\u030c","\xce":"I\u0302","\u0130":"I\u0307","\u0134":"J\u0302","\u1e30":"K\u0301","\u01e8":"K\u030c","\u0136":"K\u0327","\u0139":"L\u0301","\u013d":"L\u030c","\u013b":"L\u0327","\u1e3e":"M\u0301","\u1e40":"M\u0307","\u0143":"N\u0301","\u01f8":"N\u0300","\xd1":"N\u0303","\u0147":"N\u030c","\u1e44":"N\u0307","\u0145":"N\u0327","\xd3":"O\u0301","\xd2":"O\u0300","\xd6":"O\u0308","\u022a":"O\u0308\u0304","\xd5":"O\u0303","\u1e4c":"O\u0303\u0301","\u1e4e":"O\u0303\u0308","\u022c":"O\u0303\u0304","\u014c":"O\u0304","\u1e52":"O\u0304\u0301","\u1e50":"O\u0304\u0300","\u014e":"O\u0306","\u01d1":"O\u030c","\xd4":"O\u0302","\u1ed0":"O\u0302\u0301","\u1ed2":"O\u0302\u0300","\u1ed6":"O\u0302\u0303","\u022e":"O\u0307","\u0230":"O\u0307\u0304","\u0150":"O\u030b","\u1e54":"P\u0301","\u1e56":"P\u0307","\u0154":"R\u0301","\u0158":"R\u030c","\u1e58":"R\u0307","\u0156":"R\u0327","\u015a":"S\u0301","\u1e64":"S\u0301\u0307","\u0160":"S\u030c","\u1e66":"S\u030c\u0307","\u015c":"S\u0302","\u1e60":"S\u0307","\u015e":"S\u0327","\u0164":"T\u030c","\u1e6a":"T\u0307","\u0162":"T\u0327","\xda":"U\u0301","\xd9":"U\u0300","\xdc":"U\u0308","\u01d7":"U\u0308\u0301","\u01db":"U\u0308\u0300","\u01d5":"U\u0308\u0304","\u01d9":"U\u0308\u030c","\u0168":"U\u0303","\u1e78":"U\u0303\u0301","\u016a":"U\u0304","\u1e7a":"U\u0304\u0308","\u016c":"U\u0306","\u01d3":"U\u030c","\xdb":"U\u0302","\u016e":"U\u030a","\u0170":"U\u030b","\u1e7c":"V\u0303","\u1e82":"W\u0301","\u1e80":"W\u0300","\u1e84":"W\u0308","\u0174":"W\u0302","\u1e86":"W\u0307","\u1e8c":"X\u0308","\u1e8a":"X\u0307","\xdd":"Y\u0301","\u1ef2":"Y\u0300","\u0178":"Y\u0308","\u1ef8":"Y\u0303","\u0232":"Y\u0304","\u0176":"Y\u0302","\u1e8e":"Y\u0307","\u0179":"Z\u0301","\u017d":"Z\u030c","\u1e90":"Z\u0302","\u017b":"Z\u0307","\u03ac":"\u03b1\u0301","\u1f70":"\u03b1\u0300","\u1fb1":"\u03b1\u0304","\u1fb0":"\u03b1\u0306","\u03ad":"\u03b5\u0301","\u1f72":"\u03b5\u0300","\u03ae":"\u03b7\u0301","\u1f74":"\u03b7\u0300","\u03af":"\u03b9\u0301","\u1f76":"\u03b9\u0300","\u03ca":"\u03b9\u0308","\u0390":"\u03b9\u0308\u0301","\u1fd2":"\u03b9\u0308\u0300","\u1fd1":"\u03b9\u0304","\u1fd0":"\u03b9\u0306","\u03cc":"\u03bf\u0301","\u1f78":"\u03bf\u0300","\u03cd":"\u03c5\u0301","\u1f7a":"\u03c5\u0300","\u03cb":"\u03c5\u0308","\u03b0":"\u03c5\u0308\u0301","\u1fe2":"\u03c5\u0308\u0300","\u1fe1":"\u03c5\u0304","\u1fe0":"\u03c5\u0306","\u03ce":"\u03c9\u0301","\u1f7c":"\u03c9\u0300","\u038e":"\u03a5\u0301","\u1fea":"\u03a5\u0300","\u03ab":"\u03a5\u0308","\u1fe9":"\u03a5\u0304","\u1fe8":"\u03a5\u0306","\u038f":"\u03a9\u0301","\u1ffa":"\u03a9\u0300"};class Vn{constructor(e,t){this.mode=void 0,this.gullet=void 0,this.settings=void 0,this.leftrightDepth=void 0,this.nextToken=void 0,this.mode="math",this.gullet=new Hn(e,t,this.mode),this.settings=t,this.leftrightDepth=0}expect(e,t){if(void 0===t&&(t=!0),this.fetch().text!==e)throw new n("Expected '"+e+"', got '"+this.fetch().text+"'",this.fetch());t&&this.consume()}consume(){this.nextToken=null}fetch(){return null==this.nextToken&&(this.nextToken=this.gullet.expandNextToken()),this.nextToken}switchMode(e){this.mode=e,this.gullet.switchMode(e)}parse(){this.settings.globalGroup||this.gullet.beginGroup(),this.settings.colorIsTextColor&&this.gullet.macros.set("\\color","\\textcolor");try{const e=this.parseExpression(!1);return this.expect("EOF"),this.settings.globalGroup||this.gullet.endGroup(),e}finally{this.gullet.endGroups()}}subparse(e){const t=this.nextToken;this.consume(),this.gullet.pushToken(new Nr("}")),this.gullet.pushTokens(e);const r=this.parseExpression(!1);return this.expect("}"),this.nextToken=t,r}parseExpression(e,t){const r=[];for(;;){"math"===this.mode&&this.consumeSpaces();const n=this.fetch();if(-1!==Vn.endOfExpression.indexOf(n.text))break;if(t&&n.text===t)break;if(e&&yn[n.text]&&yn[n.text].infix)break;const o=this.parseAtom(t);if(!o)break;"internal"!==o.type&&r.push(o)}return"text"===this.mode&&this.formLigatures(r),this.handleInfixNodes(r)}handleInfixNodes(e){let t,r=-1;for(let o=0;o<e.length;o++)if("infix"===e[o].type){if(-1!==r)throw new n("only one infix operator per group",e[o].token);r=o,t=e[o].replaceWith}if(-1!==r&&t){let n,o;const s=e.slice(0,r),i=e.slice(r+1);let a;return n=1===s.length&&"ordgroup"===s[0].type?s[0]:{type:"ordgroup",mode:this.mode,body:s},o=1===i.length&&"ordgroup"===i[0].type?i[0]:{type:"ordgroup",mode:this.mode,body:i},a="\\\\abovefrac"===t?this.callFunction(t,[n,e[r],o],[]):this.callFunction(t,[n,o],[]),[a]}return e}handleSupSubscript(e){const t=this.fetch(),r=t.text;this.consume(),this.consumeSpaces();const o=this.parseGroup(e);if(!o)throw new n("Expected group after '"+r+"'",t);return o}formatUnsupportedCmd(e){const t=[];for(let r=0;r<e.length;r++)t.push({type:"textord",mode:"text",text:e[r]});const r={type:"text",mode:this.mode,body:t};return{type:"color",mode:this.mode,color:this.settings.errorColor,body:[r]}}parseAtom(e){const t=this.parseGroup("atom",e);if("text"===this.mode)return t;let r,o;for(;;){this.consumeSpaces();const e=this.fetch();if("\\limits"===e.text||"\\nolimits"===e.text){if(t&&"op"===t.type){const r="\\limits"===e.text;t.limits=r,t.alwaysHandleSupSub=!0}else{if(!t||"operatorname"!==t.type)throw new n("Limit controls must follow a math operator",e);t.alwaysHandleSupSub&&(t.limits="\\limits"===e.text)}this.consume()}else if("^"===e.text){if(r)throw new n("Double superscript",e);r=this.handleSupSubscript("superscript")}else if("_"===e.text){if(o)throw new n("Double subscript",e);o=this.handleSupSubscript("subscript")}else if("'"===e.text){if(r)throw new n("Double superscript",e);const t={type:"textord",mode:this.mode,text:"\\prime"},o=[t];for(this.consume();"'"===this.fetch().text;)o.push(t),this.consume();"^"===this.fetch().text&&o.push(this.handleSupSubscript("superscript")),r={type:"ordgroup",mode:this.mode,body:o}}else{if(!En[e.text])break;{const t=On.test(e.text),n=[];for(n.push(new Nr(En[e.text])),this.consume();;){const e=this.fetch().text;if(!En[e])break;if(On.test(e)!==t)break;n.unshift(new Nr(En[e])),this.consume()}const s=this.subparse(n);t?o={type:"ordgroup",mode:"math",body:s}:r={type:"ordgroup",mode:"math",body:s}}}}return r||o?{type:"supsub",mode:this.mode,base:t,sup:r,sub:o}:t}parseFunction(e,t){const r=this.fetch(),o=r.text,s=yn[o];if(!s)return null;if(this.consume(),t&&"atom"!==t&&!s.allowedInArgument)throw new n("Got function '"+o+"' with no arguments"+(t?" as "+t:""),r);if("text"===this.mode&&!s.allowedInText)throw new n("Can't use function '"+o+"' in text mode",r);if("math"===this.mode&&!1===s.allowedInMath)throw new n("Can't use function '"+o+"' in math mode",r);const{args:i,optArgs:a}=this.parseArguments(o,s);return this.callFunction(o,i,a,r,e)}callFunction(e,t,r,o,s){const i={funcName:e,parser:this,token:o,breakOnTokenText:s},a=yn[e];if(a&&a.handler)return a.handler(i,t,r);throw new n("No function handler for "+e)}parseArguments(e,t){const r=t.numArgs+t.numOptionalArgs;if(0===r)return{args:[],optArgs:[]};const o=[],s=[];for(let i=0;i<r;i++){let r=t.argTypes&&t.argTypes[i];const a=i<t.numOptionalArgs;(t.primitive&&null==r||"sqrt"===t.type&&1===i&&null==s[0])&&(r="primitive");const l=this.parseGroupOfType("argument to '"+e+"'",r,a);if(a)s.push(l);else{if(null==l)throw new n("Null argument, please report this as a bug");o.push(l)}}return{args:o,optArgs:s}}parseGroupOfType(e,t,r){switch(t){case"color":return this.parseColorGroup(r);case"size":return this.parseSizeGroup(r);case"url":return this.parseUrlGroup(r);case"math":case"text":return this.parseArgumentGroup(r,t);case"hbox":{const e=this.parseArgumentGroup(r,"text");return null!=e?{type:"styling",mode:e.mode,body:[e],style:"text"}:null}case"raw":{const e=this.parseStringGroup("raw",r);return null!=e?{type:"raw",mode:"text",string:e.text}:null}case"primitive":{if(r)throw new n("A primitive argument cannot be optional");const t=this.parseGroup(e);if(null==t)throw new n("Expected group as "+e,this.fetch());return t}case"original":case null:case void 0:return this.parseArgumentGroup(r);default:throw new n("Unknown group type as "+e,this.fetch())}}consumeSpaces(){for(;" "===this.fetch().text;)this.consume()}parseStringGroup(e,t){const r=this.gullet.scanArgument(t);if(null==r)return null;let n,o="";for(;"EOF"!==(n=this.fetch()).text;)o+=n.text,this.consume();return this.consume(),r.text=o,r}parseRegexGroup(e,t){const r=this.fetch();let o,s=r,i="";for(;"EOF"!==(o=this.fetch()).text&&e.test(i+o.text);)s=o,i+=s.text,this.consume();if(""===i)throw new n("Invalid "+t+": '"+r.text+"'",r);return r.range(s,i)}parseColorGroup(e){const t=this.parseStringGroup("color",e);if(null==t)return null;const r=/^(#[a-f0-9]{3}|#?[a-f0-9]{6}|[a-z]+)$/i.exec(t.text);if(!r)throw new n("Invalid color: '"+t.text+"'",t);let o=r[0];return/^[0-9a-f]{6}$/i.test(o)&&(o="#"+o),{type:"color-token",mode:this.mode,color:o}}parseSizeGroup(e){let t,r=!1;if(this.gullet.consumeSpaces(),t=e||"{"===this.gullet.future().text?this.parseStringGroup("size",e):this.parseRegexGroup(/^[-+]? *(?:$|\d+|\d+\.\d*|\.\d*) *[a-z]{0,2} *$/,"size"),!t)return null;e||0!==t.text.length||(t.text="0pt",r=!0);const o=/([-+]?) *(\d+(?:\.\d*)?|\.\d+) *([a-z]{2})/.exec(t.text);if(!o)throw new n("Invalid size: '"+t.text+"'",t);const s={number:+(o[1]+o[2]),unit:o[3]};if(!V(s))throw new n("Invalid unit: '"+s.unit+"'",t);return{type:"size",mode:this.mode,value:s,isBlank:r}}parseUrlGroup(e){this.gullet.lexer.setCatcode("%",13),this.gullet.lexer.setCatcode("~",12);const t=this.parseStringGroup("url",e);if(this.gullet.lexer.setCatcode("%",14),this.gullet.lexer.setCatcode("~",13),null==t)return null;const r=t.text.replace(/\\([#$%&~_^{}])/g,"$1");return{type:"url",mode:this.mode,url:r}}parseArgumentGroup(e,t){const r=this.gullet.scanArgument(e);if(null==r)return null;const n=this.mode;t&&this.switchMode(t),this.gullet.beginGroup();const o=this.parseExpression(!1,"EOF");this.expect("EOF"),this.gullet.endGroup();const s={type:"ordgroup",mode:this.mode,loc:r.loc,body:o};return t&&this.switchMode(n),s}parseGroup(e,t){const r=this.fetch(),o=r.text;let s;if("{"===o||"\\begingroup"===o){this.consume();const e="{"===o?"}":"\\endgroup";this.gullet.beginGroup();const t=this.parseExpression(!1,e),n=this.fetch();this.expect(e),this.gullet.endGroup(),s={type:"ordgroup",mode:this.mode,loc:Cr.range(r,n),body:t,semisimple:"\\begingroup"===o||void 0}}else if(s=this.parseFunction(t,e)||this.parseSymbol(),null==s&&"\\"===o[0]&&!Rn.hasOwnProperty(o)){if(this.settings.throwOnError)throw new n("Undefined control sequence: "+o,r);s=this.formatUnsupportedCmd(o),this.consume()}return s}formLigatures(e){let t=e.length-1;for(let r=0;r<t;++r){const n=e[r],o=n.text;"-"===o&&"-"===e[r+1].text&&(r+1<t&&"-"===e[r+2].text?(e.splice(r,3,{type:"textord",mode:"text",loc:Cr.range(n,e[r+2]),text:"---"}),t-=2):(e.splice(r,2,{type:"textord",mode:"text",loc:Cr.range(n,e[r+1]),text:"--"}),t-=1)),"'"!==o&&"`"!==o||e[r+1].text!==o||(e.splice(r,2,{type:"textord",mode:"text",loc:Cr.range(n,e[r+1]),text:o+o}),t-=1)}}parseSymbol(){const e=this.fetch();let t=e.text;if(/^\\verb[^a-zA-Z]/.test(t)){this.consume();let e=t.slice(5);const r="*"===e.charAt(0);if(r&&(e=e.slice(1)),e.length<2||e.charAt(0)!==e.slice(-1))throw new n("\\verb assertion failed --\n                    please report what input caused this bug");return e=e.slice(1,-1),{type:"verb",mode:"text",body:e,star:r}}Dn.hasOwnProperty(t[0])&&!oe[this.mode][t[0]]&&(this.settings.strict&&"math"===this.mode&&this.settings.reportNonstrict("unicodeTextInMathMode",'Accented Unicode text character "'+t[0]+'" used in math mode',e),t=Dn[t[0]]+t.slice(1));const r=kn.exec(t);let o;if(r&&(t=t.substring(0,r.index),"i"===t?t="\u0131":"j"===t&&(t="\u0237")),oe[this.mode][t]){this.settings.strict&&"math"===this.mode&&Ae.indexOf(t)>=0&&this.settings.reportNonstrict("unicodeTextInMathMode",'Latin-1/Unicode text character "'+t[0]+'" used in math mode',e);const r=oe[this.mode][t].group,n=Cr.range(e);let s;if(te.hasOwnProperty(r)){const e=r;s={type:"atom",mode:this.mode,family:e,loc:n,text:t}}else s={type:r,mode:this.mode,loc:n,text:t};o=s}else{if(!(t.charCodeAt(0)>=128))return null;this.settings.strict&&(S(t.charCodeAt(0))?"math"===this.mode&&this.settings.reportNonstrict("unicodeTextInMathMode",'Unicode text character "'+t[0]+'" used in math mode',e):this.settings.reportNonstrict("unknownSymbol",'Unrecognized Unicode character "'+t[0]+'" ('+t.charCodeAt(0)+")",e)),o={type:"textord",mode:"text",loc:Cr.range(e),text:t}}if(this.consume(),r)for(let t=0;t<r[0].length;t++){const s=r[0][t];if(!Ln[s])throw new n("Unknown accent ' "+s+"'",e);const i=Ln[s][this.mode]||Ln[s].text;if(!i)throw new n("Accent "+s+" unsupported in "+this.mode+" mode",e);o={type:"accent",mode:this.mode,loc:Cr.range(e),label:i,isStretchy:!1,isShifty:!0,base:o}}return o}}Vn.endOfExpression=["}","\\endgroup","\\end","\\right","&"];var Pn=function(e,t){if(!("string"==typeof e||e instanceof String))throw new TypeError("KaTeX can only parse string typed expression");const r=new Vn(e,t);delete r.gullet.macros.current["\\df@tag"];let o=r.parse();if(delete r.gullet.macros.current["\\current@color"],delete r.gullet.macros.current["\\color"],r.gullet.macros.get("\\df@tag")){if(!t.displayMode)throw new n("\\tag works only in display equations");o=[{type:"tag",mode:"text",body:o,tag:r.subparse([new Nr("\\df@tag")])}]}return o};let Fn=function(e,t,r){t.textContent="";const n=Un(e,r).toNode();t.appendChild(n)};"undefined"!=typeof document&&"CSS1Compat"!==document.compatMode&&("undefined"!=typeof console&&console.warn("Warning: KaTeX doesn't work in quirks mode. Make sure your website has a suitable doctype."),Fn=function(){throw new n("KaTeX doesn't work in quirks mode.")});const Gn=function(e,t,r){if(r.throwOnError||!(e instanceof n))throw e;const o=Ve.makeSpan(["katex-error"],[new Z(t)]);return o.setAttribute("title",e.toString()),o.setAttribute("style","color:"+r.errorColor),o},Un=function(e,t){const r=new m(t);try{const t=Pn(e,r);return zt(t,e,r)}catch(t){return Gn(t,e,r)}};var Yn={version:"0.16.11",render:Fn,renderToString:function(e,t){return Un(e,t).toMarkup()},ParseError:n,SETTINGS_SCHEMA:h,__parse:function(e,t){const r=new m(t);return Pn(e,r)},__renderToDomTree:Un,__renderToHTMLTree:function(e,t){const r=new m(t);try{return function(e,t,r){const n=mt(e,St(r)),o=Ve.makeSpan(["katex"],[n]);return Mt(o,r)}(Pn(e,r),0,r)}catch(t){return Gn(t,e,r)}},__setFontMetrics:function(e,t){T[e]=t},__defineSymbol:se,__defineFunction:je,__defineMacro:Br,__domTree:{Span:W,Anchor:_,SymbolNode:Z,SvgNode:K,PathNode:J,LineNode:Q}};return t=t.default}()}));
}, {}],
"public/js/render.js": [function (module, exports, require, __dirname, __filename) {
/* Hiển thị Markdown rút gọn + LaTeX (KaTeX). Dùng chung cho trình duyệt và máy chủ (trang in).
   Mọi HTML trong nội dung đều bị escape; chỉ KaTeX và thẻ do bộ render này tạo ra mới được xuất. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.MDRender = factory(root.katex);
})(typeof self !== 'undefined' ? self : this, function (katex) {
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };

  function math(tex, display) {
    if (!katex) return '<code>' + esc(tex) + '</code>';
    try { return katex.renderToString(tex, { displayMode: display, throwOnError: false, trust: false, strict: 'ignore', maxSize: 20, maxExpand: 500 }); }
    catch (e) { return '<code>' + esc(tex) + '</code>'; }
  }
  function inline(s) {
    return s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>').replace(/`([^`]+)`/g, '<code>$1</code>');
  }
  function render(src) {
    src = String(src == null ? '' : src);
    var store = [];
    // bảo vệ công thức trước khi xử lý markdown
    src = src.replace(/\$\$([\s\S]+?)\$\$/g, function (_, t) { store.push(math(t, true)); return '\u0000' + (store.length - 1) + '\u0000'; });
    src = src.replace(/\$([^$\n]+?)\$/g, function (_, t) { store.push(math(t, false)); return '\u0000' + (store.length - 1) + '\u0000'; });
    var lines = esc(src).split('\n'); var out = []; var i = 0;
    while (i < lines.length) {
      var ln = lines[i];
      if (/^\s*\|.*\|\s*$/.test(ln) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
        var cells = function (l) { return l.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); }); };
        var head = cells(ln); i += 2; var rows = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
        out.push('<div class="tbl-wrap"><table><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>');
        continue;
      }
      if (/^\s*[-*]\s+/.test(ln)) { var it = []; while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { it.push('<li>' + inline(lines[i].replace(/^\s*[-*]\s+/, '')) + '</li>'); i++; } out.push('<ul>' + it.join('') + '</ul>'); continue; }
      if (/^\s*\d+[.)]\s+/.test(ln)) { var it2 = []; while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { it2.push('<li>' + inline(lines[i].replace(/^\s*\d+[.)]\s+/, '')) + '</li>'); i++; } out.push('<ol>' + it2.join('') + '</ol>'); continue; }
      if (/^\s*>\s?/.test(ln)) { out.push('<blockquote>' + inline(ln.replace(/^\s*>\s?/, '')) + '</blockquote>'); i++; continue; }
      if (ln.trim() === '') { i++; continue; }
      var para = [];
      while (i < lines.length && lines[i].trim() !== '' && !/^\s*[-*]\s+/.test(lines[i]) && !/^\s*\d+[.)]\s+/.test(lines[i]) && !/^\s*\|.*\|\s*$/.test(lines[i])) { para.push(inline(lines[i])); i++; }
      out.push('<p>' + para.join('<br>') + '</p>');
    }
    return out.join('').replace(/\u0000(\d+)\u0000/g, function (_, n) { return store[+n]; });
  }
  render.escape = esc;
  return render;
});

}, {}],
};
var cache = {};
function load(id) {
  if (cache[id]) return cache[id].exports;
  var d = defs[id]; if (!d) throw new Error('Thiếu module ' + id);
  var module = cache[id] = { exports: {} };
  d[0].call(module.exports, module, module.exports, function (s) { return load(d[1][s]); }, '', id);
  return module.exports;
}
return load("src/static/entry.js");
})();
