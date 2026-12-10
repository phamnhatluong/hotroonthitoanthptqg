// Vercel Function: cổng tải file Android (.apk), hồ sơ iOS Web App + DNS (.mobileconfig) & manifest OTA (.plist).
export default async function handler(req, res) {
  const origin = req.headers.origin;
  try {
    const { handleAppDownloadRequest } = await import('../lib/mobile-download-core.mjs');
    const { loadServerEnv } = await import('../lib/server-secrets.mjs');
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    }
    const rawUrl = String(req.url || '/app-download');
    const reqPath = rawUrl.startsWith('/') ? rawUrl : '/' + rawUrl;
    const request = new Request(`${proto}://${host}${reqPath}`, {
      method: req.method,
      headers,
    });
    const env = await loadServerEnv(process.env);
    const r = await handleAppDownloadRequest(request, env);
    res.statusCode = r.status;
    r.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.error('api/app-download', (e && e.stack) || e);
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    if (origin) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'origin');
    }
    res.end(JSON.stringify({ error: 'Lỗi cổng tải ứng dụng: ' + String((e && e.message) || e).slice(0, 120), code: 'APP_DOWNLOAD_ERROR' }));
  }
}
