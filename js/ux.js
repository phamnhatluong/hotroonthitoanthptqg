/* ux.js – chi tiết nhỏ cho nâng cấp UI/UX (đi cùng css/ux.css). Không đổi dữ liệu, API hay luồng chính.
   1) Số liệu thẻ KPI và % vòng tiến độ chạy từ 0 lên giá trị thật (bỏ qua nếu bật "giảm chuyển động").
   2) Header đổ bóng nhẹ khi trang đã cuộn.
   Xóa thẻ <script> này là mọi thứ về như cũ. */
(function () {
  'use strict';
  var rm = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var ease = function (t) { return 1 - Math.pow(1 - t, 3); };

  function countUp(el) {
    var txt = (el.textContent || '').trim();
    var m = /^(\d+)(?:,(\d+))?(%?)$/.exec(txt); // 12 · 7,5 · 62%
    if (!m || rm.matches) return;
    var dec = m[2] ? m[2].length : 0, to = parseFloat(m[1] + (m[2] ? '.' + m[2] : '')), suf = m[3] || '';
    if (!(to > 0)) return;
    // Người dùng đọc màn hình nghe giá trị cuối, không nghe các số trung gian.
    if (el.classList.contains('stat')) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', txt); }
    var dur = Math.min(900, 420 + to * 6), t0 = null;
    el.textContent = (0).toFixed(dec).replace('.', ',') + suf;
    (function step(ts) {
      if (!el.isConnected) return;
      if (t0 === null) t0 = ts;
      var k = Math.min(1, (ts - t0) / dur);
      el.textContent = (to * ease(k)).toFixed(dec).replace('.', ',') + suf;
      if (k < 1) requestAnimationFrame(step); else el.textContent = txt;
    })(performance.now());
  }

  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); countUp(e.target); } });
  }, { threshold: 0.4 }) : null;

  var queued = false;
  function scan() {
    queued = false;
    var main = document.getElementById('main'); if (!main) return;
    main.querySelectorAll('.kpi .stat, .ring b').forEach(function (el) {
      if (el.dataset.ux) return; el.dataset.ux = '1';
      if (io) io.observe(el); else countUp(el);
    });
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(scan); } }

  var main = document.getElementById('main');
  if (main && 'MutationObserver' in window) new MutationObserver(queue).observe(main, { childList: true, subtree: true });
  queue();

  var hdr = document.querySelector('.hdr');
  function onScroll() { if (hdr) hdr.classList.toggle('is-scrolled', (window.scrollY || 0) > 4); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();
