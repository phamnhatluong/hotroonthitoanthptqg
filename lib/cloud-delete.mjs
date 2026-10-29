// Xóa ảnh minh chứng trên Cloudinary CHO ĐÚNG CHỦ TÀI KHOẢN FIREBASE (chạy ở máy chủ vì cần API Secret của Cloudinary).
// Luồng: web gửi {idToken, publicIds[]} → xác thực idToken với Firebase (accounts:lookup) → chỉ cho xóa public_id nằm trong
// "<folder>/<uid>/cheat/…" của chính uid đó → gọi Cloudinary Admin API (xóa theo public_ids, kèm invalidate CDN).
// Biến môi trường (Vercel → Settings → Environment Variables): FIREBASE_API_KEY, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY,
//   CLOUDINARY_API_SECRET, [CLOUDINARY_FOLDER=mathtutor], [ALLOWED_ORIGINS=https://a.com,https://b.com]
const J = (status, obj, extra) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(extra || {}) } });

export function folderRoot(env) { const f = String(env.CLOUDINARY_FOLDER || 'mathtutor').replace(/[^A-Za-z0-9_\-\/]/g, '').replace(/^\/+|\/+$/g, ''); return f || 'mathtutor'; }
export function idAllowed(id, uid, folder) { const pre = folder + '/' + uid + '/cheat/'; return typeof id === 'string' && /^[A-Za-z0-9_\-]{6,128}$/.test(uid) && id.startsWith(pre) && /^[A-Za-z0-9_\-]{4,100}$/.test(id.slice(pre.length)); }  // đúng 1 đoạn tên sau thư mục, không '/', '..' hay rỗng

export async function handleCloudDelete(request, env, fetchImpl = fetch) {
  const url = new URL(request.url), origin = request.headers.get('origin');
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const cors = {};
  if (origin) {
    let oh = ''; try { oh = new URL(origin).host; } catch (_) {}
    if (oh !== url.host && !allowed.includes(origin)) return J(403, { error: 'Nguồn gốc (Origin) không được phép.', code: 'ORIGIN' });
    cors['access-control-allow-origin'] = origin; cors['vary'] = 'Origin'; cors['access-control-allow-headers'] = 'content-type'; cors['access-control-allow-methods'] = 'POST, OPTIONS';
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return J(405, { error: 'Chỉ nhận POST.', code: 'METHOD' }, cors);
  if (!env.FIREBASE_API_KEY || !env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) return J(503, { error: 'Máy chủ chưa cấu hình xóa ảnh Cloudinary.', code: 'NOT_CONFIGURED' }, cors);

  let body; try { body = JSON.parse(await request.text()); } catch (_) { return J(400, { error: 'JSON không hợp lệ.', code: 'BAD_JSON' }, cors); }
  const ids = Array.isArray(body && body.publicIds) ? body.publicIds : null, tok = body && body.idToken;
  if (!ids || !ids.length || ids.length > 100 || typeof tok !== 'string' || tok.length < 20 || tok.length > 4096) return J(400, { error: 'Thiếu idToken hoặc publicIds (tối đa 100).', code: 'BAD_INPUT' }, cors);

  // 1) xác thực người dùng bằng Firebase
  let uid;
  try {
    const r = await fetchImpl('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(env.FIREBASE_API_KEY), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: tok }) });
    const j = await r.json().catch(() => ({}));
    uid = r.ok && j.users && j.users[0] && j.users[0].localId;
  } catch (_) { return J(502, { error: 'Không xác thực được với Firebase.', code: 'AUTH_UNREACHABLE' }, cors); }
  if (!uid) return J(401, { error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', code: 'UNAUTHENTICATED' }, cors);

  // 2) chỉ được xóa ảnh của chính mình
  const folder = folderRoot(env);
  if (!ids.every((id) => idAllowed(id, uid, folder))) return J(403, { error: 'Có ảnh không thuộc tài khoản của bạn.', code: 'FORBIDDEN_ID' }, cors);

  // 3) xóa trên Cloudinary (Admin API, Basic auth)
  const qs = ids.map((i) => 'public_ids[]=' + encodeURIComponent(i)).join('&') + '&invalidate=true';
  try {
    const auth = typeof btoa === 'function' ? btoa(env.CLOUDINARY_API_KEY + ':' + env.CLOUDINARY_API_SECRET) : Buffer.from(env.CLOUDINARY_API_KEY + ':' + env.CLOUDINARY_API_SECRET).toString('base64');
    const r = await fetchImpl('https://api.cloudinary.com/v1_1/' + encodeURIComponent(env.CLOUDINARY_CLOUD_NAME) + '/resources/image/upload?' + qs, { method: 'DELETE', headers: { authorization: 'Basic ' + auth } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return J(502, { error: 'Cloudinary từ chối: ' + String(j.error && j.error.message || r.status).slice(0, 120), code: 'CLOUDINARY' }, cors);
    const del = j.deleted || {}; return J(200, { deleted: Object.keys(del).filter((k) => del[k] === 'deleted'), not_found: Object.keys(del).filter((k) => del[k] === 'not_found') }, cors);
  } catch (_) { return J(502, { error: 'Không kết nối được Cloudinary.', code: 'CLOUDINARY_UNREACHABLE' }, cors); }
}
