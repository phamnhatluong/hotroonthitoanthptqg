// Kiểm thử lớp Vercel (api/ai.js + lib/redis-kv.mjs) với req/res giả và Redis REST giả — không cần mạng.
const path = require('path'), { pathToFileURL } = require('url');
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? (pass++, console.log('PASS', n)) : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
(async () => {
  // Redis REST giả (Upstash): POST url với mảng lệnh
  const store = new Map(), ttl = new Map();
  const realFetch = global.fetch;
  global.fetch = async (u, init) => {
    if (String(u).startsWith('https://redis.test')) {
      const a = JSON.parse(init.body); const c = a[0]; let result = null;
      if (init.headers.authorization !== 'Bearer TOK') return new Response('{"error":"unauthorized"}', { status: 401 });
      if (c === 'GET') result = store.has(a[1]) ? store.get(a[1]) : null;
      else if (c === 'SET') { store.set(a[1], a[2]); result = 'OK'; }
      else if (c === 'DEL') { result = store.delete(a[1]) ? 1 : 0; }
      else if (c === 'INCR') { const n = (Number(store.get(a[1])) || 0) + 1; store.set(a[1], String(n)); result = n; }
      else if (c === 'EXPIRE') { ttl.set(a[1], a[2]); result = 1; }
      else if (c === 'SCAN') { const m = a[3].replace(/\\(.)/g, '$1').replace(/\*$/, ''); result = ['0', [...store.keys()].filter((k) => k.startsWith(m))]; }
      return new Response(JSON.stringify({ result }), { status: 200 });
    }
    if (String(u).startsWith('https://generativelanguage.googleapis.com')) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Đáp án $2$' }] }, finishReason: 'STOP' }] }), { status: 200 });
    return realFetch(u, init);
  };
  process.env.KV_REST_API_URL = 'https://redis.test'; process.env.KV_REST_API_TOKEN = 'TOK';
  process.env.ADMIN_TOKEN = 'admin-token-0123456789abcdef'; process.env.GEMINI_API_KEY = ''; delete process.env.AI_OPEN;
  const { default: handler } = await import(pathToFileURL(path.join(__dirname, '..', 'api', 'ai.js')).href);
  const call = (method, url, headers, body) => new Promise((resolve) => {
    const { Readable } = require('stream');
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []); req.method = method; req.url = url; req.headers = { host: 'mt.vercel.app', 'x-forwarded-for': '1.1.1.' + Math.floor(Math.random() * 250), ...(body ? { 'content-type': 'application/json' } : {}), ...(headers || {}) };
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, json: b && b.length ? JSON.parse(String(b)) : null, headers: this.headers }); } };
    handler(req, res);
  });
  const A = { 'x-admin-token': process.env.ADMIN_TOKEN };
  let r = await call('GET', '/api/ai'); ok(r.status === 200 && r.json.ready === false && r.json.requireCode === true, 'GET /ai khi chưa có khóa → ready=false', r);
  r = await call('GET', '/api/ai?sub=status', { 'x-admin-token': 'sai-sai-sai-sai-sai-sai' }); ok(r.status === 401, 'sai ADMIN_TOKEN → 401', r);
  r = await call('POST', '/api/ai?sub=key', A, { key: 'AIzaFAKEKEYFAKEKEYFAKEKEY', model: 'gemini-test' }); ok(r.status === 200 && r.json.ok, 'admin dán khóa → lưu vào Redis', r);
  ok(store.get('cfg:gemini_key') === 'AIzaFAKEKEYFAKEKEYFAKEKEY', 'khóa nằm trong Redis');
  r = await call('POST', '/api/ai?sub=codes', A, { label: 'Minh', dailyLimit: 2 }); const code = r.json && r.json.code; ok(r.status === 200 && /^MT-/.test(code), 'tạo mã truy cập', r);
  ok(![...store.keys()].some((k) => k.includes(code)) && [...store.keys()].some((k) => k.startsWith('code:')), 'mã chỉ lưu dạng băm');
  r = await call('GET', '/api/ai', { 'x-access-code': code }); ok(r.json.ready === true && r.json.valid === true && r.json.label === 'Minh', 'GET với mã hợp lệ', r);
  const body = { system: 'S', messages: [{ role: 'user', content: 'Q' }] };
  r = await call('POST', '/api/ai', {}, body); ok(r.status === 403, 'không có mã → 403', r);
  r = await call('POST', '/api/ai', { 'x-access-code': code }, body); ok(r.status === 200 && r.json.text === 'Đáp án $2$' && r.json.model === 'gemini-test', 'có mã → gọi Gemini OK', r);
  await call('POST', '/api/ai', { 'x-access-code': code }, body);
  r = await call('POST', '/api/ai', { 'x-access-code': code }, body); ok(r.status === 429, 'vượt hạn mức 2 lượt/ngày → 429', r);
  r = await call('GET', '/api/ai?sub=status', A); ok(r.status === 200 && r.json.hasKey && r.json.codes.length === 1 && r.json.codes[0].usedToday === 2 && !JSON.stringify(r.json).includes('FAKEKEYFAKE'), 'status: có mã, đếm lượt, không lộ khóa', r);
  r = await call('PATCH', '/api/ai?sub=codes/' + r.json.codes[0].id, A, { disabled: true }); ok(r.status === 200, 'thu hồi mã');
  r = await call('POST', '/api/ai', { 'x-access-code': code }, body); ok(r.status === 403, 'mã bị thu hồi → 403', r);
  r = await call('POST', '/api/ai', { origin: 'https://evil.example', 'x-access-code': code }, body); ok(r.status === 403, 'origin lạ → 403', r);
  r = await call('OPTIONS', '/api/ai', { origin: 'https://mt.vercel.app' }); ok(r.status === 204, 'OPTIONS cùng origin → 204', r);
  console.log('TỔNG', pass, 'PASS', fail, 'FAIL'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
