const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME }); const p = await b.newPage({ viewport: { width: 390, height: 900 } }); const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8123/#/tutor'); await p.waitForSelector('.quick button', { timeout: 15000 });
  const btn = await p.$$eval('.quick button', a => a.map(x => x.textContent));
  const okB = ['Gợi ý từng bước', 'Giải thích khái niệm', 'Đọc đề từ ảnh'].every(x => btn.includes(x));
  await p.goto('http://localhost:8123/#/settings'); await p.waitForSelector('h1', { timeout: 15000 }); await p.waitForTimeout(500);
  const okS = !/Khóa API/.test(await p.evaluate(() => document.getElementById('main').innerText));
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(okB ? 'PASS' : 'FAIL', 'nút gia sư mới', btn.length); console.log(okS ? 'PASS' : 'FAIL', 'Cài đặt không còn ô nhập khóa AI'); console.log(ov <= 0 ? 'PASS' : 'FAIL', 'không tràn ngang'); console.log(errs.length ? 'JS ERRORS ' + errs : 'PASS không lỗi JS');
  await b.close(); process.exit(okB && okS && ov <= 0 && !errs.length ? 0 : 1);
})();
