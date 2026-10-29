// Hàm xóa ảnh Cloudinary (lib/cloud-delete.mjs + api/cloud-delete.js) với Firebase và Cloudinary GIẢ — không cần mạng.
const path = require('path'), { pathToFileURL } = require('url'); let pass = 0, fail = 0;
const ok = (c, n, x) => { c ? (pass++, console.log('PASS', n)) : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
(async () => {
  const { handleCloudDelete, idAllowed } = await import(pathToFileURL(path.join(__dirname, '..', 'lib', 'cloud-delete.mjs')).href);
  const ENV = { FIREBASE_API_KEY: 'fbkey', CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: 'ck', CLOUDINARY_API_SECRET: 'cs', CLOUDINARY_FOLDER: 'mathtutor' };
  const calls = []; let cloudStatus = 200;
  const fakeFetch = async (u, init) => {
    calls.push({ u: String(u), init });
    if (String(u).startsWith('https://identitytoolkit.googleapis.com/v1/accounts:lookup')) { const b = JSON.parse(init.body); return b.idToken === 'GOOD_TOKEN_FOR_alice123' ? new Response(JSON.stringify({ users: [{ localId: 'alice123' }] }), { status: 200 }) : new Response(JSON.stringify({ error: { message: 'INVALID_ID_TOKEN' } }), { status: 400 }); }
    if (String(u).startsWith('https://api.cloudinary.com/')) { if (cloudStatus !== 200) return new Response(JSON.stringify({ error: { message: 'Invalid credentials' } }), { status: cloudStatus }); const ids = [...new URL(u).searchParams.getAll('public_ids[]')]; return new Response(JSON.stringify({ deleted: Object.fromEntries(ids.map((i) => [i, i.endsWith('gone') ? 'not_found' : 'deleted'])) }), { status: 200 }); }
    throw new Error('URL lạ: ' + u);
  };
  const req = (body, o = {}) => new Request('https://mt.vercel.app/api/cloud-delete', { method: o.method || 'POST', headers: { 'content-type': 'application/json', ...(o.headers || {}) }, body: o.method === 'GET' || o.method === 'OPTIONS' ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
  const run = async (body, o, env = ENV) => { const r = await handleCloudDelete(req(body, o), env, fakeFetch); let j = null; try { j = await r.clone().json(); } catch (_) {} return { status: r.status, json: j, headers: r.headers }; };
  const mine = ['mathtutor/alice123/cheat/aaa111', 'mathtutor/alice123/cheat/bbb222'];

  let r = await run({ idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: mine }); ok(r.status === 200 && r.json.deleted.length === 2, 'xóa ảnh của chính mình → 200', r);
  const cl = calls.find((c) => c.u.startsWith('https://api.cloudinary.com/')); ok(cl.init.method === 'DELETE' && cl.init.headers.authorization === 'Basic ' + Buffer.from('ck:cs').toString('base64') && /resources\/image\/upload\?public_ids\[\]=mathtutor%2Falice123%2Fcheat%2Faaa111/.test(cl.u) && /invalidate=true/.test(cl.u), 'gọi Cloudinary Admin API đúng: DELETE + Basic auth + public_ids[] + invalidate', cl);
  ok(!JSON.stringify(r.json).includes('cs') && r.headers.get('cache-control') === 'no-store', 'phản hồi không lộ secret, không cache');
  r = await run({ idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: ['mathtutor/alice123/cheat/xx-gone', mine[0]] }); ok(r.status === 200 && r.json.not_found.length === 1 && r.json.deleted.length === 1, 'ảnh đã mất ở Cloudinary được báo not_found, không lỗi');

  const before = calls.length;
  r = await run({ idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: ['mathtutor/bob99999/cheat/aaa111'] }); ok(r.status === 403 && r.json.code === 'FORBIDDEN_ID' && !calls.slice(before).some((c) => c.u.startsWith('https://api.cloudinary.com/')), 'xóa ảnh của NGƯỜI KHÁC → 403, không gọi Cloudinary');
  r = await run({ idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: [mine[0], 'mathtutor/bob99999/cheat/x'] }); ok(r.status === 403, 'chỉ cần 1 ảnh không thuộc mình là từ chối cả lô');
  for (const bad of ['mathtutor/alice123/cheat/../../bob99999/cheat/x', 'mathtutor/alice123/other/x', 'evil/alice123/cheat/x', 'mathtutor/alice123/cheat/', 'mathtutor/alice123/cheat/a b', '../mathtutor/alice123/cheat/x', 'mathtutor//alice123/cheat/x', 123]) { r = await run({ idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: [bad] }); if (r.status !== 403) ok(false, 'phải từ chối public_id: ' + bad, r); }
  ok(true, 'các public_id rỗng / đi lùi thư mục / sai thư mục / có ký tự lạ đều bị từ chối (403)');
  r = await run({ idToken: 'BAD_TOKEN_XXXXXXXXXXXXXXXX', publicIds: mine }); ok(r.status === 401 && r.json.code === 'UNAUTHENTICATED', 'idToken sai/hết hạn → 401');
  r = await run({ publicIds: mine }); ok(r.status === 400, 'thiếu idToken → 400'); r = await run({ idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: [] }); ok(r.status === 400, 'publicIds rỗng → 400');
  r = await run({ idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: Array.from({ length: 101 }, (_, i) => 'mathtutor/alice123/cheat/a' + i) }); ok(r.status === 400, 'quá 100 ảnh/lần → 400');
  r = await run('không phải json'); ok(r.status === 400 && r.json.code === 'BAD_JSON', 'JSON hỏng → 400');
  r = await run({}, { method: 'GET' }); ok(r.status === 405, 'GET → 405');
  r = await run({ idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: mine }, { headers: { origin: 'https://evil.com' } }); ok(r.status === 403 && r.json.code === 'ORIGIN', 'Origin lạ → 403');
  r = await run({ idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: mine }, { headers: { origin: 'https://mt.vercel.app' } }); ok(r.status === 200 && r.headers.get('access-control-allow-origin') === 'https://mt.vercel.app', 'cùng Origin → được phép');
  r = await run({ idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: mine }, { headers: { origin: 'https://school.edu.vn' } }, { ...ENV, ALLOWED_ORIGINS: 'https://school.edu.vn' }); ok(r.status === 200, 'Origin trong ALLOWED_ORIGINS → được phép');
  r = await run({}, { method: 'OPTIONS', headers: { origin: 'https://mt.vercel.app' } }); ok(r.status === 204, 'OPTIONS preflight → 204');
  for (const k of ['FIREBASE_API_KEY', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) { const e = { ...ENV }; delete e[k]; r = await run({ idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: mine }, {}, e); if (r.status !== 503) ok(false, 'thiếu ' + k + ' phải 503', r); }
  ok(true, 'thiếu bất kỳ biến môi trường nào → 503 NOT_CONFIGURED (không lỗi 500)');
  cloudStatus = 401; r = await run({ idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: mine }); ok(r.status === 502 && r.json.code === 'CLOUDINARY' && !JSON.stringify(r.json).includes('cs'), 'Cloudinary từ chối (key sai) → 502, không lộ secret'); cloudStatus = 200;
  ok(idAllowed('mathtutor/alice123/cheat/abcd1234', 'alice123', 'mathtutor') && !idAllowed('mathtutor/alice123/cheat/abcd1234', 'ali', 'mathtutor') && !idAllowed('mathtutor/alice123/cheat/abcd1234', 'alice123', 'other'), 'idAllowed: uid và thư mục gốc phải khớp');
  r = await run({ idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: ['custom/alice123/cheat/a1b2c3'] }, {}, { ...ENV, CLOUDINARY_FOLDER: 'custom' }); ok(r.status === 200, 'CLOUDINARY_FOLDER tùy chỉnh được tôn trọng');

  // lớp Vercel (req/res giả)
  process.env.FIREBASE_API_KEY = 'fbkey'; process.env.CLOUDINARY_CLOUD_NAME = 'demo'; process.env.CLOUDINARY_API_KEY = 'ck'; process.env.CLOUDINARY_API_SECRET = 'cs';
  const realFetch = global.fetch; global.fetch = fakeFetch;
  const { default: handler } = await import(pathToFileURL(path.join(__dirname, '..', 'api', 'cloud-delete.js')).href);
  const call = (method, body) => new Promise((resolve) => { const { Readable } = require('stream'); const rq = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []); rq.method = method; rq.url = '/api/cloud-delete'; rq.headers = { host: 'mt.vercel.app', 'content-type': 'application/json', 'x-forwarded-proto': 'https' }; const rs = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, json: b && b.length ? JSON.parse(String(b)) : null }); } }; handler(rq, rs); });
  let v = await call('POST', { idToken: 'GOOD_TOKEN_FOR_alice123', publicIds: mine }); ok(v.status === 200 && v.json.deleted.length === 2, 'qua lớp Vercel (api/cloud-delete.js) → 200');
  v = await call('POST', { idToken: 'BAD_TOKEN_XXXXXXXXXXXXXXXX', publicIds: mine }); ok(v.status === 401, 'qua lớp Vercel: token sai → 401'); v = await call('GET'); ok(v.status === 405, 'qua lớp Vercel: GET → 405');
  global.fetch = realFetch;
  console.log(`\n${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
