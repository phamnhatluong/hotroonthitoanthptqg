// Bộ điều hợp "KV" dựa trên Upstash Redis (REST) — không cần cài thư viện nào.
// Tạo trong Vercel: Project → Storage → Create → Upstash Redis (Marketplace). Vercel tự thêm biến
// KV_REST_API_URL + KV_REST_API_TOKEN (hoặc UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN).
// Giao diện giống Cloudflare KV: get(key,'json'), put(key,val,{expirationTtl}), delete(key), list({prefix}) + incr(key,ttl) nguyên tử.
export function redisFromEnv(env, fetchImpl = fetch) {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || '';
  if (!url || !token) return null;
  async function cmd(args) {
    const r = await fetchImpl(url, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(args) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error('Redis: ' + (j.error || r.status));
    return j.result;
  }
  return {
    async get(k, type) { const v = await cmd(['GET', k]); if (v === null || v === undefined) return null; return type === 'json' ? JSON.parse(v) : v; },
    async put(k, v, opt) { const a = ['SET', k, String(v)]; if (opt && opt.expirationTtl) a.push('EX', String(opt.expirationTtl)); await cmd(a); },
    async delete(k) { await cmd(['DEL', k]); },
    async list(o) {
      const prefix = (o && o.prefix) || ''; const keys = []; let cur = '0';
      do { const r = await cmd(['SCAN', cur, 'MATCH', prefix.replace(/[\\*?\[\]]/g, '\\$&') + '*', 'COUNT', '200']); cur = String(r[0]); for (const n of r[1]) keys.push({ name: n }); } while (cur !== '0' && keys.length < 5000);
      return { keys };
    },
    async incr(k, ttl) { const n = Number(await cmd(['INCR', k])); if (n === 1 && ttl) await cmd(['EXPIRE', k, String(ttl)]); return n; },
  };
}
