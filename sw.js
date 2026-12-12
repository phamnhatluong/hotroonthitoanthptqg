/* Service Worker cho PWA / Mobile WebView — ưu tiên bản mới nhất từ mạng khi có kết nối (auto-update sau commit) & giữ cache khi ngoại tuyến */
const CACHE_NAME = 'mathtutor-shell-v2';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './config.js',
  './cloud-config.js',
  './css/app.css',
  './css/mobile.css',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mathtutor-shell-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (!data) return;
  if (data === 'SKIP_WAITING' || data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'MT_CLEAR_RUNTIME_CACHE') {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('mathtutor-shell-')).map((k) => caches.delete(k)))
      )
    );
  }
});

function isBypassPath(pathname) {
  return /^\/(?:ai|music|cloud-delete|api|app-download|downloads)(?:\/|$)/.test(pathname);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;
  if (isBypassPath(url.pathname)) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Mã nguồn ứng dụng (/css/, /js/, /img/, config.js): Network-First để máy người dùng nhận ngay bản commit mới
  if (/^\/(?:css|js|img)\/|^\/(?:config|cloud-config)\.js$/.test(url.pathname)) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Tài nguyên tĩnh lớn ít đổi (/vendor/, /seed.db): Cache-First + cập nhật nền
  if (/^\/vendor\/|^\/seed\.db$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const netPromise = fetch(req)
          .then((resp) => {
            if (resp && resp.ok) {
              const copy = resp.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
            }
            return resp;
          })
          .catch(() => cached);
        return cached || netPromise;
      })
    );
  }
});
