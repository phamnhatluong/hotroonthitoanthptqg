// Kiểm thử cổng Gemini (lib/ai-core.mjs) và nhà cung cấp 'gemini' trong backend bằng fetch GIẢ LẬP (không gọi Google thật, không cần khóa).
// Chứng minh: định dạng yêu cầu/giải mã phản hồi đúng theo tài liệu generateContent, khóa chỉ ở header, tự sửa khi máy tính lại thấy sai.
const fs = require('fs'), os = require('os'), path = require('path');
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? (pass++, console.log('PASS', n)) : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
(async () => {
  const tmp = path.join(os.tmpdir(), 'worker-test-' + process.pid + '.mjs'); fs.writeFileSync(tmp, fs.readFileSync(path.join(__dirname, '..', 'lib', 'ai-core.mjs'), 'utf8'));
  const W = await import(tmp);
  const mk = (body, extra) => new Request('https://site.example/ai', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '1.2.3.' + Math.floor(Math.random() * 250), ...(extra || {}) }, body: JSON.stringify(body) });
  const gem = (text, extra) => async (url, init) => { gem.calls.push({ url: String(url), init }); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP', ...(extra || {}) }] }), { status: 200 }); };
  gem.calls = [];
  // Worker
  let j2; let r = await W.handleAi(new Request('https://site.example/ai'), { AI_OPEN: '1' }); ok((await r.json()).ready === false, 'GET khi chưa có khóa → ready=false');
  r = await W.handleAi(mk({ system: 's', messages: [{ role: 'user', content: 'hi' }] }), { AI_OPEN: '1' }); ok(r.status === 503, 'chưa có khóa → 503 AI_NOT_CONFIGURED');
  const env = { GEMINI_API_KEY: 'TESTKEY123', GEMINI_MODEL: 'gemini-test', AI_OPEN: '1' };
  r = await W.handleAi(new Request('https://site.example/ai'), env); ok((await r.json()).ready === true, 'có khóa → ready=true');
  const body = { system: 'SYS', messages: [{ role: 'user', content: 'Q1' }, { role: 'assistant', content: 'A1' }, { role: 'user', content: 'Q2', images: [{ mime: 'image/png', base64: 'AAAA' }] }], maxTokens: 999999 };
  r = await W.handleAi(mk(body), env, gem('Xin chào $x$'));
  const j = await r.json(); const c = gem.calls[0]; const sent = JSON.parse(c.init.body);
  ok(r.status === 200 && j.text === 'Xin chào $x$' && j.model === 'gemini-test', 'trả về văn bản + model', j);
  ok(c.url === 'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent', 'URL generateContent đúng', c.url);
  ok(c.init.headers['x-goog-api-key'] === 'TESTKEY123' && !c.url.includes('TESTKEY123') && !('authorization' in c.init.headers), 'khóa chỉ ở header x-goog-api-key, không nằm trong URL');
  ok(sent.system_instruction.parts[0].text === 'SYS', 'system_instruction');
  ok(sent.contents.map(x => x.role).join() === 'user,model,user', 'vai trò assistant → model', sent.contents.map(x => x.role));
  ok(sent.contents[2].parts[0].inline_data.mime_type === 'image/png' && sent.contents[2].parts[1].text === 'Q2', 'ảnh gửi dạng inline_data trước phần chữ');
  ok(sent.generationConfig.maxOutputTokens === 4000 && sent.generationConfig.temperature === 0.3, 'giới hạn token bị chặn trần theo cấu hình, temperature thấp', sent.generationConfig);
  ok(!JSON.stringify(j).includes('TESTKEY123'), 'phản hồi không chứa khóa');
  r = await W.handleAi(mk(body), env, async () => new Response(JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } }), { status: 200 })); ok(r.status === 422 && (await r.json()).code === 'AI_BLOCKED', 'bị chặn an toàn → 422 AI_BLOCKED');
  r = await W.handleAi(mk(body), env, async () => new Response('{}', { status: 429 })); ok(r.status === 502 && (await r.json()).code === 'AI_PROVIDER_RATE', 'Google 429 → AI_PROVIDER_RATE');
  r = await W.handleAi(mk(body), env, async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'nghĩ…', thought: true }, { text: 'Đáp án' }] } }] }), { status: 200 })); ok((await r.json()).text === 'Đáp án', 'bỏ phần "thought", chỉ lấy câu trả lời');
  r = await W.handleAi(mk({ system: 's', messages: [{ role: 'user', content: 'x', images: [{ mime: 'image/gif', base64: 'AA' }] }] }), env, gem('x')); ok(r.status === 400, 'ảnh sai định dạng → 400');
  r = await W.handleAi(mk(body, { origin: 'https://evil.example' }), env, gem('x')); ok(r.status === 403, 'origin lạ → 403');
  let lim = 0; for (let i = 0; i < 12; i++) { const rr = await W.handleAi(mk(body, { 'cf-connecting-ip': '9.9.9.9' }), env, gem('x')); if (rr.status === 429) lim++; } ok(lim >= 2, 'giới hạn 10 lượt/phút/IP hoạt động', lim);

  // ---- Quyền: admin dán khóa, cấp mã, người dùng dùng mã ----
  class KV { constructor() { this.m = new Map(); } async get(k, t) { const v = this.m.get(k); if (v === undefined) return null; return t === 'json' ? JSON.parse(v) : v; } async put(k, v) { this.m.set(k, String(v)); } async delete(k) { this.m.delete(k); } async list(o) { return { keys: [...this.m.keys()].filter(k => k.startsWith((o && o.prefix) || '')).map(name => ({ name })) }; } }
  const kv = new KV(); const AT = 'admin-token-0123456789abcdef'; const E2 = { MT_KV: kv, ADMIN_TOKEN: AT };
  const adm = (method, p, body, tok, ip) => new Request('https://site.example/ai/admin/' + p, { method, headers: { 'content-type': 'application/json', 'x-admin-token': tok === undefined ? AT : tok, 'cf-connecting-ip': ip || '5.5.5.5' }, body: body ? JSON.stringify(body) : undefined });
  const ask = (code, ip) => new Request('https://site.example/ai', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip || ('7.7.7.' + Math.floor(Math.random() * 250)), ...(code ? { 'x-access-code': code } : {}) }, body: JSON.stringify({ system: 'S', messages: [{ role: 'user', content: 'Q' }] }) });
  r = await W.handleAi(adm('GET', 'status'), { MT_KV: kv }); ok(r.status === 503 && (await r.json()).code === 'ADMIN_NOT_CONFIGURED', 'chưa đặt ADMIN_TOKEN → 503');
  r = await W.handleAi(adm('GET', 'status'), { ADMIN_TOKEN: AT }); ok(r.status === 503 && (await r.json()).code === 'KV_MISSING', 'chưa gắn KV → 503 KV_MISSING');
  r = await W.handleAi(adm('GET', 'status', null, 'sai-token', '6.6.6.6'), E2); ok(r.status === 401, 'sai ADMIN_TOKEN → 401');
  let n429 = 0; for (let i = 0; i < 10; i++) { const x = await W.handleAi(adm('GET', 'status', null, 'sai', '8.8.8.8'), E2); if (x.status === 429) n429++; } ok(n429 >= 1, 'dò token sai nhiều lần bị khóa tạm', n429);
  r = await W.handleAi(adm('GET', 'status'), E2); let st = await r.json(); ok(r.status === 200 && st.hasKey === false && st.codes.length === 0, 'status ban đầu: chưa có khóa, chưa có mã', st);
  r = await W.handleAi(ask('MT-AAAA-BBBB-CCCC'), E2, gem('x')); ok(r.status === 503, 'chưa có khóa → AI_NOT_CONFIGURED dù có mã');
  r = await W.handleAi(adm('POST', 'key', { key: 'ngan' }), E2); ok(r.status === 400, 'khóa sai định dạng bị từ chối');
  const REAL = 'AQ.FAKEKEY_for_test_1234567890abcd';
  r = await W.handleAi(adm('POST', 'key', { key: REAL, model: 'gemini-flash-latest' }), E2); const kj = await r.json(); ok(r.status === 200 && !JSON.stringify(kj).includes(REAL) && kj.keyHint === '…abcd', 'lưu khóa; phản hồi không lộ khóa', kj);
  r = await W.handleAi(adm('GET', 'status'), E2); st = await r.json(); ok(st.hasKey && st.keyHint === '…abcd' && st.keySource === 'kv' && !JSON.stringify(st).includes(REAL), 'status hiện gợi ý 4 ký tự cuối, không lộ khóa', st);
  r = await W.handleAi(ask(null), E2, gem('x')); ok(r.status === 403 && (await r.json()).code === 'AI_NO_ACCESS', 'người dùng không có mã → 403');
  r = await W.handleAi(ask('MT-SAI'), E2, gem('x')); ok(r.status === 403, 'mã sai → 403');
  r = await W.handleAi(adm('POST', 'codes', { label: '' }), E2); ok(r.status === 400, 'cấp mã phải có tên');
  r = await W.handleAi(adm('POST', 'codes', { label: 'Minh 12A', dailyLimit: 2 }), E2); const cj = await r.json(); ok(r.status === 200 && /^MT-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(cj.code), 'tạo mã dạng MT-XXXX-XXXX-XXXX', cj);
  ok(![...kv.m.entries()].some(([k, v]) => k.includes(cj.code) || v.includes(cj.code)), 'KV chỉ lưu băm của mã, không lưu mã gốc');
  gem.calls.length = 0; r = await W.handleAi(ask(cj.code), E2, gem('Chào')); j2 = await r.json(); ok(r.status === 200 && j2.text === 'Chào', 'có mã hợp lệ → dùng được AI', j2);
  ok(gem.calls[0].init.headers['x-goog-api-key'] === REAL, 'worker dùng khóa admin đã dán (đọc từ KV) để gọi Google');
  r = await W.handleAi(new Request('https://site.example/ai', { headers: { 'x-access-code': cj.code.toLowerCase() } }), E2); let g = await r.json(); ok(g.valid === true && g.label === 'Minh 12A' && g.requireCode === true, 'GET kiểm tra mã (không phân biệt hoa/thường)', g);
  r = await W.handleAi(new Request('https://site.example/ai', { headers: { 'x-access-code': 'MT-SAI' } }), E2); g = await r.json(); ok(g.valid === false, 'GET mã sai → valid=false');
  r = await W.handleAi(ask(cj.code), E2, gem('2')); ok(r.status === 200, 'lượt thứ 2 trong hạn mức');
  r = await W.handleAi(ask(cj.code), E2, gem('3')); ok(r.status === 429, 'vượt hạn mức 2 lượt/ngày → 429');
  r = await W.handleAi(adm('GET', 'status'), E2); st = await r.json(); ok(st.codes.length === 1 && st.codes[0].usedToday === 2 && !JSON.stringify(st).includes(cj.code), 'status đếm lượt dùng, không lộ mã', st.codes);
  r = await W.handleAi(adm('PATCH', 'codes/' + cj.id, { disabled: true, dailyLimit: 50 }), E2); ok(r.status === 200, 'thu hồi mã');
  r = await W.handleAi(ask(cj.code), E2, gem('x')); ok(r.status === 403, 'mã đã thu hồi → 403');
  r = await W.handleAi(adm('PATCH', 'codes/' + cj.id, { disabled: false }), E2); r = await W.handleAi(ask(cj.code), E2, gem('ok')); ok(r.status === 200, 'cấp lại mã → dùng được (hạn mức mới 50)');
  r = await W.handleAi(adm('DELETE', 'codes/' + cj.id), E2); r = await W.handleAi(ask(cj.code), E2, gem('x')); ok(r.status === 403, 'xóa mã → 403');
  r = await W.handleAi(adm('DELETE', 'codes/' + 'f'.repeat(10)), E2); ok(r.status === 404, 'xóa mã không tồn tại → 404');
  r = await W.handleAi(adm('DELETE', 'key'), E2); r = await W.handleAi(adm('GET', 'status'), E2); st = await r.json(); ok(st.hasKey === false, 'xóa khóa → hasKey=false');
  r = await W.handleAi(adm('GET', 'status', null, undefined, '4.4.4.4'), { ...E2, GEMINI_API_KEY: 'SECRET_KEY_0123456789abc' }); st = await r.json(); ok(st.hasKey && st.keySource === 'secret', 'khóa đặt bằng Secret cũng được nhận');
  r = await W.handleAi(new Request('https://site.example/ai/admin/status', { headers: { 'x-admin-token': AT, origin: 'https://evil.example' } }), E2); ok(r.status === 403, 'quản trị từ origin lạ → 403');
  // Cách nhanh: ACCESS_CODES (không cần KV)
  const E3 = { GEMINI_API_KEY: 'K_0123456789012345678901', ACCESS_CODES: 'lop12a-2026, MINH-ABC123' };
  r = await W.handleAi(ask('LOP12A-2026'), E3, gem('ok')); ok(r.status === 200, 'ACCESS_CODES: mã cố định dùng được khi không có KV');
  r = await W.handleAi(ask('minh-abc123'), E3, gem('ok')); ok(r.status === 200, 'ACCESS_CODES: không phân biệt hoa/thường');
  r = await W.handleAi(ask('SAI-SAI-SAI'), E3, gem('ok')); ok(r.status === 403, 'ACCESS_CODES: mã sai vẫn bị từ chối');
  r = await W.handleAi(new Request('https://site.example/ai', { headers: { 'x-access-code': 'LOP12A-2026' } }), E3); g = await r.json(); ok(g.valid === true && g.requireCode === true, 'GET xác nhận mã cố định hợp lệ', g);
  r = await W.handleAi(ask('abc'), { ...E3, ACCESS_CODES: 'abc' }, gem('ok')); ok(r.status === 403, 'mã quá ngắn (<6) không được chấp nhận');
  fs.unlinkSync(tmp);

  // Backend: provider 'proxy' gửi mã truy cập; 'none' hiện lý do tùy chỉnh
  { const { boot: b2 } = require('./harness'); const real = global.fetch; let hdr = null;
    global.fetch = async (u, i) => { hdr = i.headers; return new Response(JSON.stringify({ text: 'Trả lời $1$' }), { status: 200 }); };
    const tp = await b2({ env: { AI_PROVIDER: 'proxy', AI_PROXY_URL: 'https://x.example/ai', AI_ACCESS_CODE: 'MT-TEST-TEST-TEST' } });
    const ap = await tp.call('POST', '/api/tutor/ask', { text: 'hi', action: 'free' }); ok(ap.status === 200 && hdr['x-access-code'] === 'MT-TEST-TEST-TEST', 'provider proxy gửi header x-access-code', hdr);
    global.fetch = real;
    const tn = await b2({ env: { AI_PROVIDER: 'none', AI_REASON: 'Cần mã truy cập.' } }); const sn = await tn.call('GET', '/api/status'); ok(sn.json.ai.ready === false && /mã truy cập/.test(sn.json.ai.reason), 'AI_REASON hiện khi chưa có quyền', sn.json.ai); }
  // Backend: provider 'gemini' + 'proxy' + tự sửa
  const { boot } = require('./harness');
  const calls = []; const realFetch = global.fetch;
  let script = [];
  global.fetch = async (url, init) => { calls.push({ url: String(url), init }); const t = script.shift() || 'ok'; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] }, finishReason: 'STOP' }] }), { status: 200 }); };
  const t = await boot({ env: { AI_PROVIDER: 'gemini', AI_API_KEY: 'K', AI_MODEL: '' } });
  const stg = await t.call('GET', '/api/status'); ok(stg.json.ai.ready === true && stg.json.ai.provider === 'gemini', 'provider gemini sẵn sàng khi có khóa (model mặc định)', stg.json.ai);
  script = ['Đáp án $x=5$.\n```check\n{"checks":[{"expr":"3*5+5","expect":20}]}\n```'];
  let a = await t.call('POST', '/api/tutor/ask', { text: 'Giải 3x+5=20', action: 'hint' });
  ok(a.status === 200 && a.json.meta.provider === 'gemini' && a.json.meta.verification.status === 'verified' && calls.length === 1, 'hỏi gia sư qua Gemini, máy tự kiểm tra đạt', a.json);
  ok(String(JSON.parse(calls[0].init.body).contents[0].parts.slice(-1)[0].text).includes('ĐƯA GỢI Ý, KHÔNG giải hết'), 'action "hint" được đưa vào lời nhắc');
  ok(calls[0].init.headers['x-goog-api-key'] === 'K' && !calls[0].url.includes('K&') && calls[0].url.includes('gemini-flash-latest'), 'header khóa + model mặc định');
  calls.length = 0; script = ['Sai: $x=4$.\n```check\n{"checks":[{"expr":"3*4+5","expect":20}]}\n```', 'Sửa: $x=5$.\n```check\n{"checks":[{"expr":"3*5+5","expect":20}]}\n```'];
  a = await t.call('POST', '/api/tutor/ask', { text: 'Giải 3x+5=20', action: 'standard' });
  ok(a.status === 200 && calls.length === 2 && a.json.meta.verification.status === 'verified' && a.json.meta.selfCorrected === true && /x=5/.test(a.json.answer), 'phép thử sai → tự sửa 1 lần → đạt', a.json);
  ok(JSON.stringify(JSON.parse(calls[1].init.body).contents).includes('tự tính lại và thấy'), 'lượt sửa có gửi kết quả tính lại cho AI');
  calls.length = 0; script = ['Sai.\n```check\n{"checks":[{"expr":"1+1","expect":3}]}\n```', 'Vẫn sai.\n```check\n{"checks":[{"expr":"1+1","expect":3}]}\n```'];
  a = await t.call('POST', '/api/tutor/ask', { text: 'x', action: 'free' });
  ok(calls.length === 2 && a.json.meta.verification.status === 'failed' && a.json.meta.selfCorrected === false, 'vẫn sai sau 1 lần sửa → giữ nhãn failed, không lặp vô hạn', a.json.meta);
  global.fetch = realFetch;
  console.log('TỔNG', pass, 'PASS', fail, 'FAIL'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('LỖI', e); process.exit(1); });
