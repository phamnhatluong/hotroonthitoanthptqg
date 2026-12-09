// Vercel Function: cổng nhạc học tập /music (Zing MP3 v2 · NhacCuaTui · Spotify Web API).
export default async function handler(req, res) {
  try {
    const { handleMusicRequest } = await import('../lib/music-core.mjs');
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    }
    const request = new Request(`${proto}://${host}${req.url || '/api/music'}`, {
      method: req.method,
      headers,
    });
    const r = await handleMusicRequest(request, process.env);
    res.statusCode = r.status;
    r.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.error('api/music', (e && e.stack) || e);
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Lỗi máy chủ nhạc: ' + String((e && e.message) || e).slice(0, 120), code: 'MUSIC_SERVER_ERROR' }));
  }
}
