/* PakePlus Custom JS Injection cho Android & iOS (dán hoặc nạp vào mục Custom JS trong PakePlus) */
(function () {
  'use strict';
  window.MT_PAKEPLUS = true;
  if (document.documentElement) {
    document.documentElement.setAttribute('data-app-shell', 'pakeplus');
  }

  // Ngăn double-tap zoom vô ý trên WebView khi bấm nhanh nút toán học / điều khiển 3D
  var lastTouchEnd = 0;
  document.addEventListener('touchend', function (e) {
    var now = Date.now();
    var target = e.target;
    var tag = target && target.tagName ? target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      lastTouchEnd = now;
      return;
    }
    if (now - lastTouchEnd <= 280) {
      e.preventDefault();
    }
    lastTouchEnd = now;
  }, { passive: false });

  // Mở liên kết ngoài (OAuth, Spotify, tài liệu ngoài) an toàn trên WebView di động
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || a.target !== '_blank') return;
    var href = a.getAttribute('href') || '';
    if (!/^https?:\/\//i.test(href)) return;
    try {
      var u = new URL(href, location.href);
      if (u.origin !== location.origin) {
        a.setAttribute('rel', 'noopener noreferrer');
      }
    } catch (_) {}
  }, true);
})();
