// Vercel Function: cổng AI /ai và quản trị /ai/admin/* (xem vercel.json để biết các rewrite).
// Các module được nạp trong try/catch để nếu file lib/* bị hỏng, lỗi thật hiện ra dạng JSON thay vì 500 FUNCTION_INVOCATION_FAILED.

async function readBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return undefined;
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 5_000_000) break; chunks.push(c); }
  if (chunks.length) return Buffer.concat(chunks);
  const b = req.body; if (b === undefined || b === null) return undefined;
  return typeof b === 'string' || Buffer.isBuffer(b) ? b : JSON.stringify(b);
}

export default async function handler(req, res) {
  try {
    const { handleAi } = await import('../lib/ai-core.mjs');
    const { redisFromEnv } = await import('../lib/redis-kv.mjs');
    const { loadServerEnv } = await import('../lib/server-secrets.mjs');
    const baseEnv = await loadServerEnv(process.env);
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    const q = new URL(req.url, 'https://x').searchParams;
    const path = q.has('sub') ? '/ai/admin/' + q.get('sub') : '/ai';
    const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    const request = new Request(proto + '://' + host + path, { method: req.method, headers, body: await readBody(req) });
    const env = { ...baseEnv, MT_KV: redisFromEnv(baseEnv) || undefined };
    const r = await handleAi(request, env);
    res.statusCode = r.status; r.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.error('api/ai', e && e.stack || e);
    res.statusCode = 500; res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Lỗi máy chủ AI: ' + String((e && e.message) || e).slice(0, 120), code: 'AI_SERVER_ERROR' }));
  }
}
