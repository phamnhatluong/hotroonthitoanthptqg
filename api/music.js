// Vercel Function: cổng nhạc học tập /music (Zing MP3 v2 · NhacCuaTui · Spotify Web API).
export default async function handler(req, res) {
  const origin = req.headers.origin;
  try {
    const { handleMusicRequest } = await import('../lib/music-core.mjs');
    const { loadServerEnv } = await import('../lib/server-secrets.mjs');
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    }
    const rawUrl = String(req.url || '/music');
    const reqPath = rawUrl.startsWith('/') ? rawUrl : '/' + rawUrl;
    const request = new Request(`${proto}://${host}${reqPath}`, {
      method: req.method,
      headers,
    });
    const env = await loadServerEnv(process.env);
    const r = await handleMusicRequest(request, env);
    res.statusCode = r.status;
    r.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.error('api/music', (e && e.stack) || e);
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    if (origin) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'origin');
    }
    res.end(JSON.stringify({ error: 'Lỗi máy chủ nhạc: ' + String((e && e.message) || e).slice(0, 120), code: 'MUSIC_SERVER_ERROR' }));
  }
}
