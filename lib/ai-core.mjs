// Lõi cổng AI cho MathTutor — dùng GOOGLE GEMINI. Chạy trong Vercel Function (api/ai.js).
//
// MÔ HÌNH QUYỀN
//  - Khóa Gemini nằm ở phía máy chủ Vercel (Redis hoặc Environment Variable), KHÔNG bao giờ gửi xuống trình duyệt.
//  - ADMIN dán khóa Gemini ở trang Quản trị → AI. Admin xác thực với máy chủ bằng ADMIN_TOKEN (Secret do bạn đặt).
//  - NGƯỜI DÙNG chỉ dùng được AI khi có "mã truy cập" do admin cấp (có thể thu hồi, có hạn mức mỗi ngày).
//
// CẤU HÌNH TRÊN VERCEL (Project → Settings → Environment Variables) — xem DEPLOY.md
//  - ADMIN_TOKEN (≥ 20 ký tự), GEMINI_API_KEY hoặc dán khóa ở trang Quản trị.
//  - Lưu trữ mã truy cập: Storage → Upstash Redis (Marketplace) → tự thêm KV_REST_API_URL / KV_REST_API_TOKEN.
//  - Cách nhanh không cần Redis: GEMINI_API_KEY + ACCESS_CODES (các mã cách nhau dấu phẩy).
const CONFIG = {
  GEMINI_API_KEY: '',                  // để trống; đặt bằng Secret hoặc dán ở trang Quản trị
  GEMINI_MODEL: 'gemini-flash-latest', // có thể đổi ở trang Quản trị (lưu trong KV)
  GEMINI_FALLBACK_MODEL: 'gemini-3.5-flash-lite', // tự dùng khi model chính báo 500/503 (để trống = tắt). Xem tên model khả dụng ở Quản trị → AI
  ADMIN_TOKEN: '',                     // đặt bằng Secret, KHÔNG điền vào tệp
  AI_OPEN: '',                         // "1" = không cần mã truy cập (chỉ nên dùng khi thử nghiệm)
  ACCESS_CODES: '',                    // CÁCH NHANH không cần KV: các mã do bạn tự đặt, cách nhau dấu phẩy, ví dụ 'LOP12A-2026,MINH-ABC123' (nên đặt bằng Secret)
  ALLOWED_ORIGINS: '',
  MAX_OUTPUT_TOKENS: 8192,             // Gemini 2.5+ tính cả token "suy nghĩ" vào giới hạn này — đủ cho đề 22 câu kèm lời giải
  TEMPERATURE: 0.3,
  PER_IP_PER_MINUTE: 10,
  PER_IP_PER_DAY: 150,
  GLOBAL_PER_DAY: 3000,
  DEFAULT_CODE_DAILY_LIMIT: 40,
};
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';

function clientIp(request) {
  const h = request.headers;
  return h.get('x-vercel-forwarded-for') || (h.get('x-forwarded-for') || '').split(',')[0].trim() || h.get('x-real-ip') || h.get('cf-connecting-ip') || 'local';
}
const hits = new Map(); // bộ đếm trong bộ nhớ (best-effort, mỗi instance một bộ)
function limited(key, limit, windowMs) {
  const t = Date.now(); const a = (hits.get(key) || []).filter((x) => t - x < windowMs);
  if (a.length >= limit) { hits.set(key, a); return true; }
  a.push(t); hits.set(key, a);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || t - v[v.length - 1] > 86400000) hits.delete(k);
  return false;
}
const J = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function sha256(s) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(String(s)))); }
async function safeEqual(a, b) { const x = await sha256(a), y = await sha256(b); let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i); return d === 0; }
const dayKey = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
function newCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; const r = crypto.getRandomValues(new Uint8Array(12)); const s = [...r].map((x) => A[x % A.length]).join(''); return 'MT-' + s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8, 12); }
const normCode = (c) => String(c || '').trim().toUpperCase();

// ---- Chuyển đổi định dạng sang Gemini generateContent (xuất ra để kiểm thử) ----
export function toGeminiContent(role, text, imgs) {
  const parts = (imgs || []).map((im) => ({ inline_data: { mime_type: im.mime, data: im.base64 } }));
  parts.push({ text });
  return { role: role === 'assistant' ? 'model' : 'user', parts };
}
export function buildGeminiBody(system, contents, maxTokens, temperature) {
  return { system_instruction: { parts: [{ text: system }] }, contents, generationConfig: { maxOutputTokens: maxTokens, temperature: Number.isFinite(temperature) ? temperature : 0.3 } };
}
export function parseGeminiResponse(data) {
  const pf = data && data.promptFeedback; if (pf && pf.blockReason) return { blocked: pf.blockReason };
  const c = data && data.candidates && data.candidates[0]; if (!c) return {};
  const text = ((c.content && c.content.parts) || []).filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join('').trim();
  if (!text && (c.finishReason === 'SAFETY' || c.finishReason === 'PROHIBITED_CONTENT' || c.finishReason === 'BLOCKLIST')) return { blocked: c.finishReason };
  return { text, truncated: c.finishReason === 'MAX_TOKENS' };
}

// ---- Kho cấu hình (KV) ----
async function getSecrets(cfg, kv) {
  let key = cfg.GEMINI_API_KEY, model = cfg.GEMINI_MODEL;
  if (kv) { const k = await kv.get('cfg:gemini_key'); if (k) key = k; const m = await kv.get('cfg:model'); if (m) model = m; }
  return { key, model };
}
async function lookupCode(kv, code, cfg) {
  if (!code) return null; const n = normCode(code); const h = await sha256(n);
  if (kv) { const rec = await kv.get('code:' + h, 'json'); if (rec) return { ...rec, id: h.slice(0, 10), hash: h }; }
  const fixed = String((cfg && cfg.ACCESS_CODES) || '').split(',').map(normCode).filter((x) => x.length >= 6);
  for (const f of fixed) if (await safeEqual(n, f)) return { label: 'Mã cố định', dailyLimit: Number(cfg.DEFAULT_CODE_DAILY_LIMIT) || 40, disabled: false, id: 'fixed', hash: h, fixed: true };
  return null;
}

// ---- Quản trị (cần ADMIN_TOKEN) ----
async function handleAdmin(request, env, cfg, kv, url, cors, ip, fetchImpl = fetch) {
  if (!cfg.ADMIN_TOKEN || cfg.ADMIN_TOKEN.length < 20) return J({ error: 'Chưa đặt biến môi trường ADMIN_TOKEN (≥ 20 ký tự) trên Vercel.', code: 'ADMIN_NOT_CONFIGURED' }, 503, cors);
  if (limited('admfail:' + ip, 8, 600000)) return J({ error: 'Thử sai quá nhiều lần, hãy chờ 10 phút.' }, 429, cors);
  const tok = request.headers.get('x-admin-token') || '';
  if (!tok || !(await safeEqual(tok, cfg.ADMIN_TOKEN))) { limited('admfail:' + ip, 8, 600000); return J({ error: 'Sai ADMIN_TOKEN.', code: 'ADMIN_DENIED' }, 401, cors); }
  hits.delete('admfail:' + ip);
  const sub = url.pathname.replace(/^\/ai\/admin\/?/, '').replace(/\/+$/, '');
  if (!kv) return J({ error: 'Chưa gắn cơ sở dữ liệu Upstash Redis (biến KV_REST_API_URL / KV_REST_API_TOKEN) vào project Vercel.', code: 'KV_MISSING' }, 503, cors);
  const m = request.method;
  if (sub === 'status' && m === 'GET') {
    const s = await getSecrets(cfg, kv); const list = await kv.list({ prefix: 'code:' }); const day = dayKey(); const codes = [];
    for (const k of list.keys) { const rec = await kv.get(k.name, 'json'); if (!rec) continue; const id = k.name.slice(5, 15); /* INCR nguyên tử có thể đếm cả lượt bị từ chối → chặn trần để hiển thị */ const used = Math.min(Number(await kv.get('use:' + id + ':' + day)) || 0, rec.dailyLimit || Infinity); codes.push({ id, label: rec.label, dailyLimit: rec.dailyLimit, disabled: !!rec.disabled, created: rec.created, usedToday: used }); }
    codes.sort((a, b) => (b.created || 0) - (a.created || 0));
    return J({ hasKey: !!s.key, keyHint: s.key ? '…' + s.key.slice(-4) : null, keySource: (await kv.get('cfg:gemini_key')) ? 'kv' : (s.key ? 'secret' : null), model: s.model, open: cfg.AI_OPEN === '1', codes }, 200, cors);
  }
  if (sub === 'models' && m === 'GET') { // liệt kê model mà khóa Gemini hiện tại dùng được với generateContent
    const s2 = await getSecrets(cfg, kv); if (!s2.key) return J({ error: 'Chưa có khóa Gemini.', code: 'AI_NOT_CONFIGURED' }, 503, cors);
    try {
      const names = []; let tok = '';
      for (let i = 0; i < 5; i++) {
        const r = await fetchImpl(GEMINI_BASE.replace(/\/$/, '') + '?pageSize=100' + (tok ? '&pageToken=' + encodeURIComponent(tok) : ''), { headers: { 'x-goog-api-key': s2.key } });
        if (!r.ok) return J({ error: 'Google trả về lỗi ' + r.status + ' khi liệt kê model (khóa có thể sai).', code: 'AI_PROVIDER_ERROR' }, 502, cors);
        const j = await r.json(); for (const mo of (j.models || [])) if ((mo.supportedGenerationMethods || []).includes('generateContent')) names.push(String(mo.name || '').replace(/^models\//, ''));
        tok = j.nextPageToken || ''; if (!tok) break;
      }
      return J({ models: names.filter((n) => /^gemini/.test(n)).sort(), current: s2.model }, 200, cors);
    } catch (_) { return J({ error: 'Không kết nối được Google.', code: 'AI_NETWORK' }, 502, cors); }
  }
  if (sub === 'key' && m === 'POST') {
    let b; try { b = await request.json(); } catch (_) { return J({ error: 'JSON không hợp lệ.' }, 400, cors); }
    const key = String((b && b.key) || '').trim(); const model = String((b && b.model) || '').trim();
    if (key) { if (key.length < 20 || key.length > 300 || /\s/.test(key)) return J({ error: 'Khóa không đúng định dạng (không có khoảng trắng, dài ≥ 20 ký tự).' }, 400, cors); await kv.put('cfg:gemini_key', key); }
    if (model) { if (!/^[A-Za-z0-9._-]{3,80}$/.test(model)) return J({ error: 'Tên model không hợp lệ.' }, 400, cors); await kv.put('cfg:model', model); }
    if (!key && !model) return J({ error: 'Chưa nhập khóa hoặc model.' }, 400, cors);
    return J({ ok: true, keyHint: key ? '…' + key.slice(-4) : undefined }, 200, cors);
  }
  if (sub === 'key' && m === 'DELETE') { await kv.delete('cfg:gemini_key'); return J({ ok: true }, 200, cors); }
  if (sub === 'codes' && m === 'POST') {
    let b; try { b = await request.json(); } catch (_) { return J({ error: 'JSON không hợp lệ.' }, 400, cors); }
    const label = String((b && b.label) || '').trim().slice(0, 60); if (!label) return J({ error: 'Hãy nhập tên người được cấp (để nhận biết).' }, 400, cors);
    const lim = Math.max(1, Math.min(1000, Number(b.dailyLimit) || Number(cfg.DEFAULT_CODE_DAILY_LIMIT)));
    const code = newCode(); const h = await sha256(code);
    await kv.put('code:' + h, JSON.stringify({ label, dailyLimit: lim, created: Date.now(), disabled: false }));
    return J({ ok: true, code, id: h.slice(0, 10), label, dailyLimit: lim, note: 'Mã chỉ hiện MỘT lần. Hãy gửi cho người dùng ngay.' }, 200, cors);
  }
  const mm = /^codes\/([0-9a-f]{10})$/.exec(sub);
  if (mm) {
    const list = await kv.list({ prefix: 'code:' + mm[1] }); const k = list.keys[0]; if (!k) return J({ error: 'Không tìm thấy mã.' }, 404, cors);
    if (m === 'DELETE') { await kv.delete(k.name); return J({ ok: true }, 200, cors); }
    if (m === 'PATCH') { let b; try { b = await request.json(); } catch (_) { return J({ error: 'JSON không hợp lệ.' }, 400, cors); } const rec = await kv.get(k.name, 'json'); if (typeof b.disabled === 'boolean') rec.disabled = b.disabled; if (b.dailyLimit) rec.dailyLimit = Math.max(1, Math.min(1000, Number(b.dailyLimit) || rec.dailyLimit)); await kv.put(k.name, JSON.stringify(rec)); return J({ ok: true }, 200, cors); }
  }
  return J({ error: 'Không có chức năng này.' }, 404, cors);
}

export async function handleAi(request, env = {}, fetchImpl = fetch) {
  const cfg = { ...CONFIG, ...Object.fromEntries(Object.entries(env || {}).filter(([k, v]) => k in CONFIG && typeof v === 'string' && v !== '')) };
  const kv = env && env.MT_KV; const ip = clientIp(request);
  const url = new URL(request.url); const origin = request.headers.get('origin');
  const allowed = String(cfg.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  let originHost = '';
  try { if (origin && origin !== 'null') originHost = new URL(origin).host; } catch (_) {}
  const isWebViewOrigin = !!(origin && /^(?:tauri:\/\/localhost|https?:\/\/tauri\.localhost|capacitor:\/\/localhost)$/i.test(origin));
  const originOk = !origin || origin === 'null' || (originHost && originHost === url.host) || isWebViewOrigin || allowed.includes(origin);
  const cors = origin && origin !== 'null' && originOk && originHost !== url.host ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type, x-access-code, x-admin-token', 'access-control-allow-methods': 'POST, GET, PATCH, DELETE, OPTIONS', vary: 'origin' } : {};
  if (request.method === 'OPTIONS') return new Response(null, { status: originOk ? 204 : 403, headers: cors });
  if (!originOk) return J({ error: 'Nguồn gọi không được phép.' }, 403, cors);
  if (/^\/ai\/admin(\/|$)/.test(url.pathname)) return handleAdmin(request, env, cfg, kv, url, cors, ip, fetchImpl);

  const sec = await getSecrets(cfg, kv); const key = sec.key; const open = cfg.AI_OPEN === '1';
  const requireCode = !open;
  const codeHdr = request.headers.get('x-access-code') || '';
  if (request.method === 'GET') {
    const out = { ok: true, ready: !!key, requireCode };
    if (requireCode && codeHdr) { const rec = await lookupCode(kv, codeHdr, cfg); out.valid = !!(rec && !rec.disabled); if (out.valid) out.label = rec.label; } else if (!requireCode) out.valid = true;
    return J(out, 200, cors);
  }
  if (request.method !== 'POST') return J({ error: 'Phương thức không hỗ trợ.' }, 405, cors);
  if (!key) return J({ error: 'AI chưa được cấu hình ở máy chủ.', code: 'AI_NOT_CONFIGURED' }, 503, cors);

  let rec = null;
  if (requireCode) {
    if (limited('codefail:' + ip, 20, 600000)) return J({ error: 'Nhập mã sai quá nhiều lần, hãy thử lại sau.', code: 'AI_PROVIDER_RATE' }, 429, cors);
    rec = await lookupCode(kv, codeHdr, cfg);
    if (!rec) { limited('codefail:' + ip, 20, 600000); return J({ error: 'Bạn chưa có mã truy cập AI hợp lệ. Hãy liên hệ quản trị viên để được cấp.', code: 'AI_NO_ACCESS' }, 403, cors); }
    if (rec.disabled) return J({ error: 'Mã truy cập của bạn đã bị thu hồi.', code: 'AI_NO_ACCESS' }, 403, cors);
  }
  if (limited('m:' + ip, cfg.PER_IP_PER_MINUTE, 60000) || limited('d:' + ip, cfg.PER_IP_PER_DAY, 86400000) || limited('g', cfg.GLOBAL_PER_DAY, 86400000)) return J({ error: 'Bạn đã dùng AI quá nhiều, hãy thử lại sau.', code: 'AI_PROVIDER_RATE' }, 429, cors);

  let b; try { const raw = await request.text(); if (raw.length > 4_400_000) return J({ error: 'Dữ liệu quá lớn.' }, 413, cors); b = JSON.parse(raw); } catch (_) { return J({ error: 'JSON không hợp lệ.' }, 400, cors); }
  if (!b || typeof b.system !== 'string' || b.system.length > 20000 || !Array.isArray(b.messages) || !b.messages.length || b.messages.length > 30) return J({ error: 'Yêu cầu không hợp lệ.' }, 400, cors);
  const contents = [];
  for (const m of b.messages) {
    if (!m || !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string' || m.content.length > 30000) return J({ error: 'Tin nhắn không hợp lệ.' }, 400, cors);
    const imgs = Array.isArray(m.images) ? m.images.slice(0, 2) : [];
    for (const im of imgs) if (!im || !['image/png', 'image/jpeg', 'image/webp'].includes(im.mime) || typeof im.base64 !== 'string' || im.base64.length > 3_800_000 || !/^[A-Za-z0-9+/=]+$/.test(im.base64)) return J({ error: 'Ảnh không hợp lệ.' }, 400, cors);
    contents.push(toGeminiContent(m.role, m.content, imgs));
  }
  // Hạn mức theo mã (đọc-rồi-ghi trên KV, không nguyên tử: có thể vượt vài lượt nếu gửi song song)
  if (rec && kv && !rec.fixed) {
    const uk = 'use:' + rec.id + ':' + dayKey(); const lim = rec.dailyLimit || cfg.DEFAULT_CODE_DAILY_LIMIT;
    let used;
    if (typeof kv.incr === 'function') used = await kv.incr(uk, 172800); // nguyên tử (Redis INCR)
    else { used = (Number(await kv.get(uk)) || 0) + 1; await kv.put(uk, String(used), { expirationTtl: 172800 }); }
    if (used > lim) return J({ error: 'Mã của bạn đã hết ' + lim + ' lượt hỏi AI hôm nay. Hãy quay lại ngày mai.', code: 'AI_PROVIDER_RATE' }, 429, cors);
  }
  const maxTokens = Math.max(1, Math.min(Number(b.maxTokens) || cfg.MAX_OUTPUT_TOKENS, Number(cfg.MAX_OUTPUT_TOKENS)));
  const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 50000);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const gbody = JSON.stringify(buildGeminiBody(b.system, contents, maxTokens, Number(cfg.TEMPERATURE)));
  const call = (model) => fetchImpl(GEMINI_BASE + encodeURIComponent(model) + ':generateContent', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: gbody });
  const transient = (st) => st === 500 || st === 502 || st === 503 || st === 504;
  try {
    // Thử model chính (tối đa 2 lần nếu Google báo quá tải/tạm lỗi), rồi model dự phòng.
    const fb = String(cfg.GEMINI_FALLBACK_MODEL || '').trim();
    const plan = [sec.model, sec.model]; if (fb && fb !== sec.model) plan.push(fb);
    let r = null, usedModel = sec.model, firstTransient = null;
    const detailOf = async (resp) => { let d = ''; try { const ej = await resp.json(); d = String((ej && ej.error && (ej.error.message || ej.error.status)) || '').replace(/\s+/g, ' ').slice(0, 160); } catch (_) {} return d.split(key).join('***'); };
    for (let i = 0; i < plan.length; i++) {
      usedModel = plan[i]; r = await call(usedModel);
      if (r.ok) break;
      if (!transient(r.status)) { if (i > 0 && firstTransient) { r = null; } break; }
      if (!firstTransient) firstTransient = { status: r.status, model: usedModel, detail: await detailOf(r) };
      if (i === plan.length - 1) { r = null; break; }
      await sleep(i === 0 ? 1200 : 300);
    }
    if (!r || !r.ok) {
      // Nếu model dự phòng sai tên (404/400) thì báo lỗi gốc (quá tải) của model chính, kèm gợi ý.
      const st = r ? r.status : firstTransient.status; const detail = r ? await detailOf(r) : firstTransient.detail; const md = r ? usedModel : firstTransient.model;
      const hint = st === 400 || st === 401 || st === 403 ? ' (khóa Gemini có thể sai hoặc hết hạn — báo quản trị viên)' : st === 404 ? ' (tên model "' + md + '" không dùng được với khóa này — quản trị viên hãy chọn model khác ở Quản trị → AI)' : transient(st) ? ' (Google đang quá tải, hãy thử lại sau ít phút)' : '';
      return J({ error: 'Dịch vụ AI trả về lỗi ' + st + hint + (detail ? ' — ' + detail : '') + '.', code: st === 429 ? 'AI_PROVIDER_RATE' : 'AI_PROVIDER_ERROR', model: md }, 502, cors);
    }
    const data = await r.json(); const parsed = parseGeminiResponse(data);
    if (parsed.blocked) return J({ error: 'AI từ chối trả lời nội dung này (' + parsed.blocked + '). Hãy diễn đạt lại đề bài.', code: 'AI_BLOCKED' }, 422, cors);
    if (!parsed.text) return J({ error: 'AI không trả về nội dung.', code: 'AI_BAD_RESPONSE' }, 502, cors);
    return J({ text: parsed.text, model: usedModel, truncated: parsed.truncated }, 200, cors);
  } catch (e) { return J({ error: e && e.name === 'AbortError' ? 'AI phản hồi quá lâu.' : 'Không kết nối được dịch vụ AI.', code: e && e.name === 'AbortError' ? 'AI_TIMEOUT' : 'AI_NETWORK' }, 502, cors); } finally { clearTimeout(timer); }
}
