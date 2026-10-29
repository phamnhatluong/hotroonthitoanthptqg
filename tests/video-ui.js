// Giao diện "Quản trị → Phân tích video" trong Chromium: video WebM thật 8 s (tests/fixtures/test8s.webm) + bộ nhận diện GIẢ
// (thay vision_bundle.mjs; báo "cúi" khi video.currentTime ∈ [2, 7]). Chạy: python3 -m http.server 8123 rồi CHROME=... node tests/video-ui.js
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const BASE = 'http://localhost:8123/'; let pass = 0, fail = 0; const ok = (c, n, x) => { c ? (pass++, console.log('PASS', n)) : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
const STUB = `
const L = (x, y, v) => ({ x, y, visibility: v });
const pose = (bow) => { const a = Array.from({ length: 33 }, () => L(0, 0, 0)); a[11] = L(0.35, 0.6, 0.95); a[12] = L(0.65, 0.6, 0.95);
  a[0] = bow ? L(0.5, 0.66, 0.95) : L(0.5, 0.45, 0.95); a[7] = L(0.44, bow ? 0.55 : 0.43, 0.9); a[8] = L(0.56, bow ? 0.55 : 0.43, 0.9); return a; };
export const FilesetResolver = { forVisionTasks: async () => ({}) };
export const PoseLandmarker = { createFromOptions: async (fs, o) => { window.__opts = { n: o.numPoses, d: o.baseOptions.delegate }; window.__ts = []; return {
  detectForVideo: (v, ts) => { window.__ts.push(ts); return { landmarks: [pose(v.currentTime >= 2 && v.currentTime <= 7)] }; }, close: () => { window.__closed = true; } }; } };`;
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME }); const ctx = await br.newContext({ viewport: { width: 1000, height: 900 }, acceptDownloads: true }); const pg = await ctx.newPage(); const errs = []; const posts = [];
  pg.on('pageerror', e => errs.push(String(e))); pg.on('request', r => { if (r.method() === 'POST') posts.push(r.url()); });
  await pg.route('**/vendor/mediapipe/vision_bundle.mjs', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: STUB }));
  await pg.goto(BASE + '#/'); await pg.waitForFunction(() => window.App && App.state && App.state.user, null, { timeout: 15000 });
  await pg.goto(BASE + '#/admin/video'); await pg.waitForSelector('input[type=file]', { timeout: 15000 });
  const txt0 = await pg.innerText('#main'); ok(/hoàn toàn trên trình duyệt/.test(txt0) && /không được tải lên/i.test(txt0), 'trang nói rõ: chạy trong trình duyệt, không tải video lên');
  await pg.click('button.btn.pri:text-is("Phân tích")'); ok(/chọn một tệp video/i.test(await pg.evaluate(() => document.body.innerText)), 'chưa chọn tệp → nhắc chọn tệp');

  await pg.setInputFiles('input[type=file]', path.join(__dirname, 'fixtures/test8s.webm')); await pg.click('button.btn.pri:text-is("Phân tích")');
  await pg.waitForSelector('text=Tải CSV', { timeout: 90000 }); ok(true, 'phân tích xong và hiện báo cáo');
  const rows = await pg.$$eval('table.t tbody tr', trs => trs.map(t => [...t.children].map(c => c.innerText.trim())));
  ok(rows.length === 2 && rows[0][0] === '00:02' && rows[1][0] === '00:05' && rows.every(r => r[2] === 'cúi xuống'), 'đúng 2 mốc "cúi xuống" lúc 00:02 và 00:05 (cooldown 3 s)', rows);
  ok(await pg.$$eval('table.t tbody img', im => im.length === 2 && im.every(i => /^data:image\/jpeg/.test(i.src) && i.naturalWidth > 100)), 'mỗi mốc có ảnh minh chứng (data URL, chỉ trong trang)');
  const info = await pg.evaluate(() => ({ o: window.__opts, ts: window.__ts, closed: window.__closed }));
  ok(info.o.n === 8 && info.o.d === 'CPU', 'tối đa 8 người, chạy CPU', info.o);
  ok(info.ts.length >= 45 && info.ts.length <= 50 && info.ts.every((t, i) => i === 0 || t > info.ts[i - 1]), '~6 khung/giây (8 s → ~49 mẫu), mốc thời gian tăng dần như MediaPipe yêu cầu', info.ts.length);
  ok(info.closed === true, 'đóng bộ nhận diện sau khi xong');
  const stats = await pg.innerText('#main'); ok(/00:08/.test(stats) && /Mốc nghi vấn\s*\n?\s*2/.test(stats), 'thẻ thống kê: thời lượng 00:08, 2 mốc nghi vấn');
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('button:has-text("Tải CSV")')]); const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok(/00:02/.test(csv) && /cúi xuống/.test(csv) && !/data:image/.test(csv), 'tải CSV được, có mốc, không chứa ảnh');
  ok(posts.filter(u => !/localhost:8123/.test(u)).length === 0 && !posts.some(u => /upload|analy|video/i.test(new URL(u).pathname)), 'không có request POST nào ra ngoài / gửi video đi', posts);

  // tệp hỏng
  await pg.setInputFiles('input[type=file]', '/tmp/fake.mp4'); await pg.click('button.btn.pri:text-is("Phân tích")'); await pg.waitForSelector('text=Không phân tích được', { timeout: 30000 });
  ok(true, 'tệp không phải video → báo lỗi dễ hiểu, không treo'); ok(await pg.$eval('button.btn.pri:text-is("Phân tích")', b => !b.disabled), 'nút Phân tích được bật lại sau lỗi');

  // dừng giữa chừng
  await pg.setInputFiles('input[type=file]', path.join(__dirname, 'fixtures/test8s.webm')); await pg.click('button.btn.pri:text-is("Phân tích")'); await pg.click('button.btn:text-is("Dừng")'); await pg.waitForSelector('text=Đã dừng', { timeout: 20000 });
  ok(await pg.evaluate(() => window.__closed === true), 'bấm Dừng → dừng và đóng bộ nhận diện'); ok(errs.length === 0, 'không có lỗi JS', errs);
  console.log(`\n${pass} PASS / ${fail} FAIL`); await br.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
