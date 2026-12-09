// Vercel Function: POST /api/cloud-delete — xóa ảnh minh chứng Cloudinary của chính chủ tài khoản Firebase (xem lib/cloud-delete.mjs).
async function readBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return undefined;
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 200_000) break; chunks.push(c); }
  if (chunks.length) return Buffer.concat(chunks);
  const b = req.body; if (b === undefined || b === null) return undefined;
  return typeof b === 'string' || Buffer.isBuffer(b) ? b : JSON.stringify(b);
}
export default async function handler(req, res) {
  try {
    const { handleCloudDelete } = await import('../lib/cloud-delete.mjs');
    const { loadServerEnv } = await import('../lib/server-secrets.mjs');
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    const request = new Request(proto + '://' + host + '/api/cloud-delete', { method: req.method, headers, body: await readBody(req) });
    const env = await loadServerEnv(process.env);
    const r = await handleCloudDelete(request, env);
    res.statusCode = r.status; r.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.error('api/cloud-delete', e && e.stack || e);
    res.statusCode = 500; res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Lỗi máy chủ.', code: 'SERVER_ERROR' }));
  }
}
