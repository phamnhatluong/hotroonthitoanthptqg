// Kiểm thử bộ điều hợp REDIS_URL (TCP) với redis-server thật, dùng client RESP tối giản thay cho gói "redis".
// Chạy: redis-server --port 6399 --daemonize yes && node tests/redis-tcp.js
const net = require('net'), path = require('path'), { pathToFileURL } = require('url');
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? (pass++, console.log('PASS', n)) : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
function resp(sock) { // parser RESP2 đơn giản, trả lời tuần tự
  let buf = Buffer.alloc(0); const q = [];
  function parse(b, o) { const t = String.fromCharCode(b[o]); const e = b.indexOf('\r\n', o); if (e < 0) return null; const line = b.toString('utf8', o + 1, e);
    if (t === '+') return [line, e + 2]; if (t === '-') return [new Error(line), e + 2]; if (t === ':') return [Number(line), e + 2];
    if (t === '$') { const n = Number(line); if (n < 0) return [null, e + 2]; if (b.length < e + 2 + n + 2) return null; return [b.toString('utf8', e + 2, e + 2 + n), e + 2 + n + 2]; }
    if (t === '*') { const n = Number(line); const arr = []; let p = e + 2; for (let i = 0; i < n; i++) { const r = parse(b, p); if (!r) return null; arr.push(r[0]); p = r[1]; } return [arr, p]; } }
  sock.on('data', (d) => { buf = Buffer.concat([buf, d]); for (;;) { if (!buf.length) break; const r = parse(buf, 0); if (!r) break; buf = buf.subarray(r[1]); const w = q.shift(); r[0] instanceof Error ? w.rej(r[0]) : w.res(r[0]); } });
  return (args) => new Promise((res, rej) => { q.push({ res, rej }); sock.write('*' + args.length + '\r\n' + args.map((a) => '$' + Buffer.byteLength(a) + '\r\n' + a + '\r\n').join('')); });
}
const factory = ({ url }) => { const u = new URL(url); const sock = net.connect(Number(u.port), u.hostname); const send = resp(sock);
  return { on() {}, connect: () => new Promise((r) => sock.once('connect', r)), sendCommand: send, disconnect: () => sock.destroy() }; };
(async () => {
  const { redisFromEnv } = await import(pathToFileURL(path.join(__dirname, '..', 'lib', 'redis-kv.mjs')).href);
  ok(redisFromEnv({}) === null, 'không có biến → null');
  ok(redisFromEnv({ REDIS_URL: 'http://x' }) === null, 'REDIS_URL sai dạng → null');
  const kv = redisFromEnv({ REDIS_URL: 'redis://127.0.0.1:6399' }, undefined, factory);
  await kv.put('code:abc', JSON.stringify({ label: 'A', dailyLimit: 5 })); await kv.put('code:abd', JSON.stringify({ label: 'B' })); await kv.put('cfg:gemini_key', 'AIzaX');
  ok((await kv.get('code:abc', 'json')).label === 'A' && (await kv.get('cfg:gemini_key')) === 'AIzaX' && (await kv.get('nope')) === null, 'put/get/json/null');
  const l = await kv.list({ prefix: 'code:' }); ok(l.keys.map((k) => k.name).sort().join() === 'code:abc,code:abd', 'list theo prefix', l);
  ok((await kv.incr('use:x', 100)) === 1 && (await kv.incr('use:x', 100)) === 2, 'incr nguyên tử');
  await kv.put('t', '1', { expirationTtl: 50 }); await kv.delete('code:abc'); ok((await kv.get('code:abc')) === null, 'delete');
  console.log('TỔNG', pass, 'PASS', fail, 'FAIL'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
