// Kiểm thử trình duyệt thật cho 6 bài học viết lại: không lỗi JS, không lỗi KaTeX, không tràn ngang.
// Chạy: python3 -m http.server 8123 (trong thư mục site) rồi: NODE_PATH=<playwright> node tests/lessons-v2-browser.js
const { chromium } = require('playwright');
const base = process.env.BASE || 'http://localhost:8123/';
const codes = ['g09-phan-so','g09-pt-bac-nhat','g09-hang-dang-thuc','g09-can-bac-hai','g10-pt-bac-hai','g10-ham-bac-hai'];
const shots = process.env.SHOTS;
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  let pass = 0, fail = 0;
  for (const w of [390, 1280]) {
    const ctx = await br.newContext({ viewport: { width: w, height: 900 } });
    const pg = await ctx.newPage(); const errs = [];
    // 404 của /ai là bình thường khi chạy bằng http.server (cổng AI chỉ có trên Cloudflare Pages)
    pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
    for (const c of codes) {
      await pg.goto(base + '#/lesson/' + c); await pg.waitForSelector('h1', { timeout: 15000 }); await pg.waitForTimeout(800);
      const r = await pg.evaluate(() => ({
        secs: [...document.querySelectorAll('.lsec h2')].map(h => h.textContent),
        katexErr: document.querySelectorAll('.katex-error').length,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        details: document.querySelectorAll('details').length }));
      const need = ['Kiến thức cần biết trước khi học','Ý nghĩa các ký hiệu','Các dạng bài thường gặp','Lỗi sai thường gặp (và cách tránh)','Bài tập theo tầng – có đáp án','Tự đánh giá mức độ hiểu bài'];
      const miss = need.filter(n => !r.secs.some(s => s.startsWith(n.slice(0, 20))));
      const ok = !miss.length && r.katexErr === 0 && r.overflow <= 0;
      ok ? pass++ : fail++;
      console.log((ok ? 'PASS' : 'FAIL'), w, c, JSON.stringify({ miss, katexErr: r.katexErr, overflow: r.overflow, details: r.details }));
      if (shots && c === 'g10-pt-bac-hai') await pg.screenshot({ path: shots + '/lesson-' + w + '.png', fullPage: false });
    }
    console.log(errs.length ? 'JS ERRORS: ' + errs.slice(0, 5).join(' | ') : 'no JS errors @' + w);
    if (errs.length) fail++;
    await ctx.close();
  }
  await br.close(); console.log('TỔNG', pass, 'PASS', fail, 'FAIL'); process.exit(fail ? 1 : 0);
})();
