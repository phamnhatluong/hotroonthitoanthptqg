// Bộ điều hợp "KV" dựa trên Upstash Redis (REST) — không cần cài thư viện nào.
// Tạo trong Vercel: Project → Storage → Create → Upstash Redis (Marketplace). Vercel tự thêm biến
// KV_REST_API_URL + KV_REST_API_TOKEN (hoặc UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN). Nếu chỉ có REDIS_URL (rediss://...) thì dùng kết nối TCP/TLS tự cài (không cần gói npm).
// Giao diện giống Cloudflare KV: get(key,'json'), put(key,val,{expirationTtl}), delete(key), list({prefix}) + incr(key,ttl) nguyên tử.
function makeKv(cmd) {
  return {
    async get(k, type) { const v = await cmd(['GET', k]); if (v === null || v === undefined) return null; return type === 'json' ? JSON.parse(v) : v; },
    async put(k, v, opt) { const a = ['SET', k, String(v)]; if (opt && opt.expirationTtl) a.push('EX', String(opt.expirationTtl)); await cmd(a); },
    async delete(k) { await cmd(['DEL', k]); },
    async list(o) {
      const prefix = (o && o.prefix) || ''; const keys = []; let cur = '0';
      do { const r = await cmd(['SCAN', cur, 'MATCH', prefix.replace(/[\\*?\[\]]/g, '\\$&') + '*', 'COUNT', '200']); cur = String(r[0]); for (const n of r[1]) keys.push({ name: String(n) }); } while (cur !== '0' && keys.length < 5000);
      return { keys };
    },
    async incr(k, ttl) { const n = Number(await cmd(['INCR', k])); if (n === 1 && ttl) await cmd(['EXPIRE', k, String(ttl)]); return n; },
  };
}

// Redis qua giao thức TCP/TLS (biến REDIS_URL = redis:// hoặc rediss://). Tự cài đặt RESP2 tối giản bằng node:net/node:tls,
// KHÔNG cần gói npm nào. Mỗi lệnh mở một kết nối ngắn (AUTH + lệnh), phù hợp serverless.
import net from 'node:net';
import tls from 'node:tls';
function parseResp(b, o) {
  if (o >= b.length) return null;
  const t = String.fromCharCode(b[o]); const e = b.indexOf('\r\n', o); if (e < 0) return null; const line = b.toString('utf8', o + 1, e);
  if (t === '+') return [line, e + 2];
  if (t === '-') return [new Error(line), e + 2];
  if (t === ':') return [Number(line), e + 2];
  if (t === '$') { const n = Number(line); if (n < 0) return [null, e + 2]; if (b.length < e + 2 + n + 2) return null; return [b.toString('utf8', e + 2, e + 2 + n), e + 2 + n + 2]; }
  if (t === '*') { const n = Number(line); if (n < 0) return [null, e + 2]; const arr = []; let p = e + 2; for (let k = 0; k < n; k++) { const r = parseResp(b, p); if (!r) return null; arr.push(r[0]); p = r[1]; } return [arr, p]; }
  return [new Error('RESP không hợp lệ'), b.length];
}
const encodeCmd = (a) => Buffer.concat([Buffer.from('*' + a.length + '\r\n'), ...a.map((x) => { const v = Buffer.from(String(x)); return Buffer.concat([Buffer.from('$' + v.length + '\r\n'), v, Buffer.from('\r\n')]); })]);
function tcpCmd(urlStr, args, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr); const secure = u.protocol === 'rediss:'; const port = Number(u.port) || 6379;
    const pass = decodeURIComponent(u.password || ''), user = decodeURIComponent(u.username || '');
    const cmds = []; if (pass) cmds.push(user ? ['AUTH', user, pass] : ['AUTH', pass]); cmds.push(args);
    const sock = secure ? tls.connect({ host: u.hostname, port, servername: u.hostname }) : net.connect({ host: u.hostname, port });
    let buf = Buffer.alloc(0), got = 0, done = false;
    const fin = (err, val) => { if (done) return; done = true; clearTimeout(timer); sock.destroy(); err ? reject(err) : resolve(val); };
    const timer = setTimeout(() => fin(new Error('Redis: quá thời gian kết nối')), timeoutMs);
    sock.on('error', (e) => fin(new Error('Redis: ' + e.message)));
    sock.on('close', () => fin(new Error('Redis: kết nối bị đóng')));
    sock.on(secure ? 'secureConnect' : 'connect', () => sock.write(Buffer.concat(cmds.map(encodeCmd))));
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      for (;;) { const r = parseResp(buf, 0); if (!r) return; buf = buf.subarray(r[1]); got++;
        if (r[0] instanceof Error) return fin(r[0]);
        if (got === cmds.length) return fin(null, r[0]); }
    });
  });
}

export function redisFromEnv(env, fetchImpl = fetch) {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || '';
  if (url && token) {
    return makeKv(async (args) => {
      const r = await fetchImpl(url, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(args) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) throw new Error('Redis: ' + (j.error || r.status));
      return j.result;
    });
  }
  const tcp = env.REDIS_URL || env.KV_URL || '';
  if (/^rediss?:\/\//.test(tcp)) return makeKv((args) => tcpCmd(tcp, args));
  return null;
}
